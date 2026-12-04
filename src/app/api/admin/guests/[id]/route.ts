import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { recordAuditLog, updateGuestStatus } from "@/lib/db/repositories";
import { guestStatusUpdateSchema } from "@/lib/validation/schemas";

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
    const parsed = guestStatusUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Estado inválido" },
        { status: 400 }
      );
    }

    const updated = await updateGuestStatus(id, parsed.data.status);
    if (!updated) {
      return NextResponse.json(
        { error: "Invitado no encontrado" },
        { status: 404 }
      );
    }

    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action:
        parsed.data.status === "REVOKED" ? "GUEST_REVOKE" : "GUEST_REACTIVATE",
      entityType: "guest",
      entityId: updated.id,
      details: { code: updated.code, status: updated.status },
    });

    return NextResponse.json({ guest: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "No se pudo actualizar el código.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
