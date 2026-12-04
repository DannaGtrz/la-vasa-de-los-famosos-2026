import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import {
  createPoll,
  getCurrentPollRow,
  getPollResults,
  listPollsWithCounts,
  recordAuditLog,
} from "@/lib/db/repositories";
import { pollCreateSchema } from "@/lib/validation/schemas";
import { getRealtimeBus } from "@/lib/realtime/bus";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const polls = await listPollsWithCounts();
  const currentRow = await getCurrentPollRow();
  const currentResults = currentRow ? await getPollResults(currentRow.id) : null;

  return NextResponse.json({
    polls,
    currentPollResults: currentResults,
  });
}

export async function POST(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = pollCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const poll = await createPoll(parsed.data);
    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "POLL_CREATE",
      entityType: "poll",
      entityId: poll.id,
      details: {
        title: poll.title,
        finalistsCount: poll.finalistsCount,
        requireGuestCode: poll.requireGuestCode,
        candidateCount: poll.candidateCount,
      },
    });

    const bus = getRealtimeBus();
    const now = new Date().toISOString();
    if (poll.isCurrent) {
      bus.emitEvent("public:poll-changed", {
        pollId: poll.id,
        reason: "poll-created-current",
        at: now,
      });
    }
    bus.emitEvent("admin:results-updated", {
      pollId: poll.id,
      reason: "poll-created",
      at: now,
    });

    return NextResponse.json({ poll }, { status: 201 });
  } catch (error) {
    logError("admin-polls", "Failed to create poll", { error });
    const message =
      error instanceof Error ? error.message : "No se pudo crear la encuesta.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
