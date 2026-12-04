import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { getCurrentPollRow, getPollResults } from "@/lib/db/repositories";
import { getRealtimeBus } from "@/lib/realtime/bus";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await requireApiAdminSession();
  if (!session) {
    return new Response(JSON.stringify({ error: "No autorizado" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const url = new URL(request.url);
  const pollIdFilter = url.searchParams.get("pollId");
  const encoder = new TextEncoder();

  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let throttleTimer: ReturnType<typeof setTimeout> | null = null;
      let pendingReason: string | null = null;
      let inFlight = false;

      const sendEvent = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closed = true;
        }
      };

      const pushSnapshot = async (reason: string) => {
        if (closed) return;
        if (inFlight) {
          pendingReason = reason;
          return;
        }
        inFlight = true;
        try {
          const targetId =
            pollIdFilter || (await getCurrentPollRow())?.id || null;
          const results = targetId ? await getPollResults(targetId) : null;
          sendEvent("results", {
            reason,
            at: new Date().toISOString(),
            results,
          });
        } catch (error) {
          logError("admin-stream", "Failed to push SSE snapshot", { error });
        } finally {
          inFlight = false;
          if (pendingReason && !closed) {
            const nextReason = pendingReason;
            pendingReason = null;
            schedulePush(nextReason);
          }
        }
      };

      // Coalesce burst updates (e.g. 500 votes/sec) to at most 1 DB read per 250ms per stream
      const schedulePush = (reason: string) => {
        if (closed) return;
        pendingReason = reason;
        if (throttleTimer) return;
        throttleTimer = setTimeout(() => {
          throttleTimer = null;
          const r = pendingReason || "update";
          pendingReason = null;
          void pushSnapshot(r);
        }, 250);
      };

      void pushSnapshot("connected");

      const bus = getRealtimeBus();
      const unsubscribe = bus.onEvent("admin:results-updated", (payload) => {
        if (!pollIdFilter || payload.pollId === pollIdFilter) {
          schedulePush(payload.reason);
        }
      });

      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
        }
      }, 15_000);

      cleanup = () => {
        closed = true;
        if (throttleTimer) clearTimeout(throttleTimer);
        clearInterval(heartbeat);
        unsubscribe();
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
