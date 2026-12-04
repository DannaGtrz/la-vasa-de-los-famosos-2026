import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE } from "@/lib/auth/edge-session";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { recordAuditLog } from "@/lib/db/repositories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await requireApiAdminSession();
  if (session) {
    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "LOGOUT",
      entityType: "admin",
      entityId: session.adminId,
    });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
