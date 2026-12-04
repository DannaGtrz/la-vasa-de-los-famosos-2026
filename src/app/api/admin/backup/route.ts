import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAdminSession } from "@/lib/auth/server-auth";
import { getBackupsDir, getDbAdapter } from "@/lib/db/client";
import { recordAuditLog } from "@/lib/db/repositories";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await requireApiAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const adapter = await getDbAdapter();
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .replace("T", "_")
      .slice(0, 19);

    if (adapter.dialect === "sqlite" && adapter.getRawSqlite) {
      const backupsDir = getBackupsDir();
      const filename = `vasa-backup-${stamp}.db`;
      const targetPath = path.join(backupsDir, filename);
      const escaped = targetPath.replace(/'/g, "''");

      // Atomic online hot backup safe during concurrent WAL writes
      await adapter.execScript(`VACUUM INTO '${escaped}'`);

      const bytes = fs.readFileSync(targetPath);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      const metaFile = `${targetPath}.json`;
      const meta = {
        filename,
        dialect: "sqlite",
        sizeBytes: bytes.length,
        sha256,
        createdAt: new Date().toISOString(),
        createdBy: session.username,
      };
      fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));

      await recordAuditLog({
        adminId: session.adminId,
        actorUsername: session.username,
        actorName: session.displayName,
        action: "BACKUP_CREATED",
        entityType: "database",
        entityId: filename,
        details: { dialect: "sqlite", sizeBytes: bytes.length, sha256 },
      });

      return NextResponse.json({
        ok: true,
        backup: meta,
      });
    }

    // PostgreSQL / serverless JSON logical backup returned directly for download
    const tables = [
      "candidates",
      "polls",
      "poll_candidates",
      "guests",
      "votes",
      "poll_resets_log",
      "archived_votes",
      "audit_logs",
      "app_settings",
    ];
    const snapshot: Record<string, unknown[]> = {};
    for (const t of tables) {
      snapshot[t] = await adapter.query(`SELECT * FROM ${t}`);
    }

    const payloadText = JSON.stringify(
      {
        version: "1.0",
        dialect: adapter.dialect,
        createdAt: new Date().toISOString(),
        createdBy: session.username,
        tables: snapshot,
      },
      null,
      2
    );
    const sha256 = createHash("sha256").update(payloadText).digest("hex");

    await recordAuditLog({
      adminId: session.adminId,
      actorUsername: session.username,
      actorName: session.displayName,
      action: "BACKUP_CREATED",
      entityType: "database",
      entityId: `vasa-backup-${stamp}.json`,
      details: { dialect: adapter.dialect, sha256 },
    });

    return NextResponse.json({
      ok: true,
      backup: {
        filename: `vasa-backup-${stamp}.json`,
        dialect: adapter.dialect,
        sizeBytes: Buffer.byteLength(payloadText),
        sha256,
        createdAt: new Date().toISOString(),
      },
      snapshotJson: payloadText,
    });
  } catch (error) {
    logError("admin-backup", "Backup failed", { error });
    return NextResponse.json(
      { error: "No se pudo generar el respaldo de la base de datos." },
      { status: 500 }
    );
  }
}
