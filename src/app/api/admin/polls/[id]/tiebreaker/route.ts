import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { createTiebreakerPoll, recordAuditLog } from "@/lib/db/repositories";
import { getRealtimeBus } from "@/lib/realtime/bus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const poll = await createTiebreakerPoll(id);
    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "TIEBREAKER_CREATE",
      entityType: "poll",
      entityId: poll.id,
      details: { sourcePollId: id, title: poll.title },
    });

    getRealtimeBus().emitEvent("admin:results-updated", {
      pollId: poll.id,
      reason: "tiebreaker-created",
      at: new Date().toISOString(),
    });
    return NextResponse.json({ poll }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo crear la ronda de desempate.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
