import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { listAllGuestsForExport } from "@/lib/db/repositories";
import { resolvePublicBaseUrl } from "@/lib/request-helpers";
import type { GuestStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(val: string | null | undefined): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const rawStatus = (
    request.nextUrl.searchParams.get("status") || "ALL"
  ).toUpperCase();
  const status: GuestStatus | "ALL" =
    rawStatus === "ACTIVE" || rawStatus === "USED" || rawStatus === "REVOKED"
      ? rawStatus
      : "ALL";

  const guests = await listAllGuestsForExport(status);
  const baseUrl = await resolvePublicBaseUrl(request);

  const lines = [
    ["Codigo", "Invitado", "Mesa", "Estado", "URL_QR_Personal", "Generado", "Usado"].join(","),
    ...guests.map((g) =>
      [
        csvCell(g.code),
        csvCell(g.guestName),
        csvCell(g.tableLabel),
        csvCell(g.status),
        csvCell(`${baseUrl}/votar?codigo=${encodeURIComponent(g.code)}`),
        csvCell(g.createdAt),
        csvCell(g.usedAt || ""),
      ].join(",")
    ),
  ];

  // UTF-8 BOM for seamless Excel compatibility in Spanish
  const csvBody = "\uFEFF" + lines.join("\r\n");

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="invitados-la-vasa-2026.csv"',
      "Cache-Control": "no-store",
    },
  });
}
