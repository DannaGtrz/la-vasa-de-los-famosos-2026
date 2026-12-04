import { NextResponse } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { isDemoMode } from "@/lib/app-mode";
import { seedDemoDatabase } from "@/lib/db/demo-seed";
import { getDbAdapter } from "@/lib/db/client";
import { recordAuditLog } from "@/lib/db/repositories";
import { getRealtimeBus } from "@/lib/realtime/bus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  if (!isDemoMode()) {
    return NextResponse.json(
      {
        error:
          "El restablecimiento de demostración solo está disponible en modo pruebas.",
      },
      { status: 403 }
    );
  }

  const adapter = await getDbAdapter();
  const seeded = await seedDemoDatabase(adapter, { forceReset: true });
  await recordAuditLog({
    adminId: session.adminId,
    actorUsername: session.username,
    actorName: session.displayName,
    action: "DEMO_RESET",
    entityType: "system",
    entityId: "demo",
    details: {
      candidatesCount: seeded.candidatesCount,
      guestsCount: seeded.guestsCount,
    },
  });

  const now = new Date().toISOString();
  const bus = getRealtimeBus();

  bus.emitEvent("public:poll-changed", {
    pollId: seeded.pollId,
    reason: "demo-reset",
    at: now,
  });
  if (seeded.pollId) {
    bus.emitEvent("admin:results-updated", {
      pollId: seeded.pollId,
      reason: "demo-reset",
      at: now,
    });
  }

  return NextResponse.json({
    ok: true,
    message: "Entorno de pruebas restablecido.",
    ...seeded,
  });
}
