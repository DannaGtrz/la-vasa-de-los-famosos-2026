import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { applyPollStatusAction, recordAuditLog } from "@/lib/db/repositories";
import { pollStatusActionSchema } from "@/lib/validation/schemas";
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
    const parsed = pollStatusActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Acción inválida" },
        { status: 400 }
      );
    }

    const updated = await applyPollStatusAction(id, parsed.data.action);
    if (!updated) {
      return NextResponse.json(
        { error: "Encuesta no encontrada" },
        { status: 404 }
      );
    }

    const actionCode = `POLL_${parsed.data.action.toUpperCase().replace(/-/g, "_")}`;
    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: actionCode,
      entityType: "poll",
      entityId: updated.id,
      details: {
        title: updated.title,
        status: updated.status,
        resultsRevealed: updated.resultsRevealed,
      },
    });

    const now = new Date().toISOString();
    const bus = getRealtimeBus();
    bus.emitEvent("public:poll-changed", {
      pollId: updated.id,
      reason: `status-${parsed.data.action}`,
      at: now,
    });
    bus.emitEvent("admin:results-updated", {
      pollId: updated.id,
      reason: `status-${parsed.data.action}`,
      at: now,
    });

    return NextResponse.json({ poll: updated });
  } catch (error) {
    logError("admin-poll-status", "Failed to update poll status", { id, error });
    return NextResponse.json(
      { error: "No se pudo cambiar el estado de la encuesta." },
      { status: 500 }
    );
  }
}
