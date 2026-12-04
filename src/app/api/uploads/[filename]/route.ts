import fs from "node:fs";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getUploadsDir } from "@/lib/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_FILENAME_RE = /^[a-f0-9-]+\.(jpg|jpeg|png|webp)$/i;

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!SAFE_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "Archivo inválido" }, { status: 400 });
  }

  const uploadsDir = getUploadsDir();
  const fullPath = path.resolve(uploadsDir, filename);
  if (!fullPath.startsWith(uploadsDir + path.sep)) {
    return NextResponse.json({ error: "Acceso denegado" }, { status: 403 });
  }

  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME_MAP[ext] || "application/octet-stream";
  const fileBuffer = fs.readFileSync(fullPath);

  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
