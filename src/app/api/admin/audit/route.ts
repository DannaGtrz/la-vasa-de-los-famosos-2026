import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { listAuditLogs } from "@/lib/db/repositories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const page = Number(sp.get("page") || "1") || 1;
  const pageSize = Number(sp.get("pageSize") || "25") || 25;
  const action = sp.get("action") || "ALL";

  const result = await listAuditLogs({ page, pageSize, action });
  return NextResponse.json(result);
}
