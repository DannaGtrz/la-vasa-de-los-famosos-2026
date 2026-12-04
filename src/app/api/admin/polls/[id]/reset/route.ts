import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { recordAuditLog, resetPollVotes } from "@/lib/db/repositories";
import { pollResetSchema } from "@/lib/validation/schemas";
import { getRealtimeBus } from "@/lib/realtime/bus";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = pollResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            'Debes confirmar escribiendo exactamente "REINICIAR" para archivar los votos actuales e iniciar nueva ronda.',
        },
        { status: 400 }
      );
    }

    const result = await resetPollVotes(id, session.adminId, session.displayName);
    if (!result) {
      return NextResponse.json(
        { error: "Encuesta no encontrada" },
        { status: 404 }
      );
    }

    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "POLL_RESET",
      entityType: "poll",
      entityId: result.poll.id,
      details: {
        title: result.poll.title,
        previousTotalVotes: result.previousTotalVotes,
        archivedVotesCount: result.archivedVotesCount,
      },
    });

    const now = new Date().toISOString();
    const bus = getRealtimeBus();
    bus.emitEvent("public:poll-changed", {
      pollId: result.poll.id,
      reason: "poll-reset",
      at: now,
    });
    bus.emitEvent("admin:results-updated", {
      pollId: result.poll.id,
      reason: "poll-reset",
      at: now,
    });

    return NextResponse.json({
      ok: true,
      poll: result.poll,
      previousTotalVotes: result.previousTotalVotes,
      archivedVotesCount: result.archivedVotesCount,
    });
  } catch (error) {
    logError("admin-poll-reset", "Failed to reset poll", { id, error });
    return NextResponse.json(
      { error: "No se pudo reiniciar la votación." },
      { status: 500 }
    );
  }
}
