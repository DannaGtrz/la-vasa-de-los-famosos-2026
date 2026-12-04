import QRCode from "qrcode";
import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { resolvePublicBaseUrl } from "@/lib/request-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const overrideBase = request.nextUrl.searchParams.get("baseUrl")?.trim();
  const baseUrl =
    overrideBase &&
    (overrideBase.startsWith("http://") || overrideBase.startsWith("https://"))
      ? overrideBase.replace(/\/+$/, "")
      : await resolvePublicBaseUrl(request);

  const voteUrl = `${baseUrl}/votar`;
  const download = request.nextUrl.searchParams.get("download") === "1";

  const qrOptions: QRCode.QRCodeToBufferOptions = {
    type: "png",
    width: 1024,
    margin: 2,
    errorCorrectionLevel: "H",
    color: {
      dark: "#09090D",
      light: "#FFFFFF",
    },
  };

  if (download) {
    const buffer = await QRCode.toBuffer(voteUrl, qrOptions);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": 'attachment; filename="qr-la-vasa-2026.png"',
        "Cache-Control": "no-store",
      },
    });
  }

  const dataUrl = await QRCode.toDataURL(voteUrl, {
    width: 640,
    margin: 2,
    errorCorrectionLevel: "H",
    color: {
      dark: "#09090D",
      light: "#FFFFFF",
    },
  });

  return NextResponse.json({
    voteUrl,
    dataUrl,
  });
}
