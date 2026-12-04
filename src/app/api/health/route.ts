import { NextResponse } from "next/server";
import { getDbAdapter } from "@/lib/db/client";
import { isDemoMode } from "@/lib/app-mode";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const adapter = await getDbAdapter();
    const health = await adapter.healthCheck();
    const migrations = await adapter.query<{ version: string }>(
      "SELECT version FROM schema_migrations ORDER BY version ASC"
    );

    return NextResponse.json({
      ok: health.ok,
      dialect: health.dialect,
      latencyMs: health.latencyMs,
      mode: isDemoMode() ? "demo" : "production",
      migrationsApplied: migrations.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logError("health", "Database health check failed", { error });
    return NextResponse.json(
      { ok: false, error: "Database unavailable" },
      { status: 503 }
    );
  }
}
