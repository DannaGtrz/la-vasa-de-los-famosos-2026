import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import {
  deletePoll,
  getPollById,
  recordAuditLog,
  updatePoll,
} from "@/lib/db/repositories";
import { pollUpdateSchema } from "@/lib/validation/schemas";
import { getRealtimeBus } from "@/lib/realtime/bus";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await context.params;
  const poll = await getPollById(id);
  if (!poll) {
    return NextResponse.json({ error: "Encuesta no encontrada" }, { status: 404 });
  }
  return NextResponse.json({ poll });
}

export async function PATCH(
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
    const parsed = pollUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const updated = await updatePoll(id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: "Encuesta no encontrada" },
        { status: 404 }
      );
    }

    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "POLL_UPDATE",
      entityType: "poll",
      entityId: updated.id,
      details: {
        title: updated.title,
        requireGuestCode: updated.requireGuestCode,
      },
    });

    const now = new Date().toISOString();
    const bus = getRealtimeBus();
    if (updated.isCurrent) {
      bus.emitEvent("public:poll-changed", {
        pollId: updated.id,
        reason: "poll-updated",
        at: now,
      });
    }
    bus.emitEvent("admin:results-updated", {
      pollId: updated.id,
      reason: "poll-updated",
      at: now,
    });

    return NextResponse.json({ poll: updated });
  } catch (error) {
    logError("admin-polls", "Failed to update poll", { id, error });
    return NextResponse.json(
      { error: "No se pudo actualizar la encuesta." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await getPollById(id);
  if (!existing) {
    return NextResponse.json(
      { error: "Encuesta no encontrada" },
      { status: 404 }
    );
  }

  const deleted = await deletePoll(id);
  if (!deleted) {
    return NextResponse.json(
      { error: "Encuesta no encontrada" },
      { status: 404 }
    );
  }

  await recordAuditLog({
    adminId: session.adminId,
    actorUsername: session.username,
    actorName: session.displayName,
    action: "POLL_DELETE",
    entityType: "poll",
    entityId: id,
    details: { title: existing.title },
  });

  const now = new Date().toISOString();
  getRealtimeBus().emitEvent("public:poll-changed", {
    pollId: id,
    reason: "poll-deleted",
    at: now,
  });

  return NextResponse.json({ ok: true });
}
