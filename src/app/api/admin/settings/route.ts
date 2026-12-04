import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { getSetting, recordAuditLog, setSetting } from "@/lib/db/repositories";
import { settingsUpdateSchema } from "@/lib/validation/schemas";
import {
  getLanIpv4Addresses,
  resolvePublicBaseUrl,
} from "@/lib/request-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const savedBaseUrl = (await getSetting("public_base_url")) || "";
  const effectiveBaseUrl = await resolvePublicBaseUrl(request);
  const lanIps = getLanIpv4Addresses();
  const port =
    request.nextUrl.port ||
    (request.headers.get("host")?.includes(":")
      ? request.headers.get("host")?.split(":")[1]
      : "") ||
    "3000";

  return NextResponse.json({
    publicBaseUrl: savedBaseUrl,
    effectiveBaseUrl,
    voteUrl: `${effectiveBaseUrl}/votar`,
    lanSuggestions: lanIps.map((ip) => `http://${ip}:${port}`),
  });
}

export async function PATCH(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = settingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "URL inválida" },
        { status: 400 }
      );
    }

    const cleanUrl = parsed.data.publicBaseUrl.trim().replace(/\/+$/, "");
    await setSetting("public_base_url", cleanUrl);
    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "SETTINGS_UPDATE",
      entityType: "settings",
      entityId: "public_base_url",
      details: { publicBaseUrl: cleanUrl },
    });

    const effectiveBaseUrl = await resolvePublicBaseUrl(request);
    return NextResponse.json({
      ok: true,
      publicBaseUrl: cleanUrl,
      effectiveBaseUrl,
      voteUrl: `${effectiveBaseUrl}/votar`,
    });
  } catch {
    return NextResponse.json(
      { error: "No se pudo guardar la configuración." },
      { status: 500 }
    );
  }
}
