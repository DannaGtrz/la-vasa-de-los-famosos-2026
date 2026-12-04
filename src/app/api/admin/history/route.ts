import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { getHistorySummary } from "@/lib/db/repositories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const page = Number(sp.get("page") || "1") || 1;
  const pageSize = Number(sp.get("pageSize") || "12") || 12;
  const auditPage = Number(sp.get("auditPage") || "1") || 1;
  const auditPageSize = Number(sp.get("auditPageSize") || "25") || 25;

  const history = await getHistorySummary({
    page,
    pageSize,
    auditPage,
    auditPageSize,
  });

  return NextResponse.json(history);
}
