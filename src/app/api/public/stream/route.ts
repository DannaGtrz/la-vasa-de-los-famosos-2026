import { getPublicPollState } from "@/lib/db/repositories";
import { getRealtimeBus } from "@/lib/realtime/bus";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let timer: ReturnType<typeof setTimeout> | null = null;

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

      const pushState = async (reason: string) => {
        if (closed) return;
        try {
          // Never expose vote counts or individual voter details on public stream
          const state = await getPublicPollState(null);
          sendEvent("poll-state", {
            reason,
            status: state.status,
            poll: state.poll,
            candidates: state.candidates,
          });
        } catch (error) {
          logError("public-stream", "Failed to push public poll state", {
            error,
          });
        }
      };

      void pushState("connected");

      const bus = getRealtimeBus();
      const unsubscribe = bus.onEvent("public:poll-changed", (payload) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          void pushState(payload.reason);
        }, 120);
      });

      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
        }
      }, 20_000);

      cleanup = () => {
        closed = true;
        if (timer) clearTimeout(timer);
        clearInterval(heartbeat);
        unsubscribe();
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
        try {
          controller.close();
        } catch {
          // closed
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
