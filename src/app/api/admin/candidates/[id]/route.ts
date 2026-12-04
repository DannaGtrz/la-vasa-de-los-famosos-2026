import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import {
  deleteCandidate,
  getCandidateById,
  recordAuditLog,
  updateCandidate,
} from "@/lib/db/repositories";
import { candidateSchema } from "@/lib/validation/schemas";
import { getRealtimeBus } from "@/lib/realtime/bus";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const parsed = candidateSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const updated = await updateCandidate(id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: "Participante no encontrado" },
        { status: 404 }
      );
    }

    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "CANDIDATE_UPDATE",
      entityType: "candidate",
      entityId: updated.id,
      details: { name: updated.name, isActive: updated.isActive },
    });

    getRealtimeBus().emitEvent("public:poll-changed", {
      pollId: null,
      reason: "candidate-updated",
      at: new Date().toISOString(),
    });

    return NextResponse.json({ candidate: updated });
  } catch (error) {
    logError("admin-candidates", "Failed to update candidate", { id, error });
    return NextResponse.json(
      { error: "No se pudo actualizar el participante." },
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
  const existing = await getCandidateById(id);
  if (!existing) {
    return NextResponse.json(
      { error: "Participante no encontrado" },
      { status: 404 }
    );
  }

  const result = await deleteCandidate(id);
  await recordAuditLog({
    adminId: session.adminId,
    actorUsername: session.username,
    actorName: session.displayName,
    action: result.archived ? "CANDIDATE_ARCHIVE" : "CANDIDATE_DELETE",
    entityType: "candidate",
    entityId: id,
    details: { name: existing.name },
  });

  getRealtimeBus().emitEvent("public:poll-changed", {
    pollId: null,
    reason: "candidate-removed",
    at: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, ...result });
}
