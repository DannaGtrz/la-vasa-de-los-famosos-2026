import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import {
  generateGuestCodes,
  listGuests,
  recordAuditLog,
} from "@/lib/db/repositories";
import { guestBatchCreateSchema } from "@/lib/validation/schemas";
import type { GuestStatus } from "@/lib/types";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const page = Number(sp.get("page") || "1") || 1;
  const pageSize = Number(sp.get("pageSize") || "50") || 50;
  const search = sp.get("search") || "";
  const pollId = sp.get("pollId") || undefined;
  const rawStatus = (sp.get("status") || "ALL").toUpperCase();
  const status: GuestStatus | "ALL" =
    rawStatus === "ACTIVE" || rawStatus === "USED" || rawStatus === "REVOKED"
      ? rawStatus
      : "ALL";

  const result = await listGuests({ page, pageSize, status, search, pollId });
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = guestBatchCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const result = await generateGuestCodes(parsed.data);
    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "GUESTS_GENERATE",
      entityType: "guest",
      entityId: parsed.data.pollId || "global",
      details: {
        count: result.count,
        prefix: parsed.data.prefix,
        tableLabel: parsed.data.tableLabel,
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    logError("admin-guests", "Failed to generate guest codes", { error });
    return NextResponse.json(
      { error: "No se pudieron generar los códigos de invitados." },
      { status: 500 }
    );
  }
}
