import { NextResponse, type NextRequest } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import {
  createCandidate,
  listCandidates,
  recordAuditLog,
} from "@/lib/db/repositories";
import { candidateSchema } from "@/lib/validation/schemas";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const includeArchived = sp.get("includeArchived") === "1";
  const all = sp.get("all") === "1";
  const search = sp.get("search") || "";
  const page = Number(sp.get("page") || "1") || 1;
  const pageSize = Number(sp.get("pageSize") || "24") || 24;

  const result = await listCandidates({
    includeArchived,
    includeInactive: true,
    search,
    page,
    pageSize,
    all,
  });

  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = candidateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const candidate = await createCandidate(parsed.data);
    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "CANDIDATE_CREATE",
      entityType: "candidate",
      entityId: candidate.id,
      details: { name: candidate.name },
    });

    return NextResponse.json({ candidate }, { status: 201 });
  } catch (error) {
    logError("admin-candidates", "Failed to create candidate", { error });
    return NextResponse.json(
      { error: "No se pudo crear el participante." },
      { status: 500 }
    );
  }
}
