import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  PostgresAdapter,
  SqliteAdapter,
  type DbAdapter,
} from "@/lib/db/adapter";
import { runMigrations } from "@/lib/db/migrations";
import { hashPassword } from "@/lib/auth/password";
import { isDemoMode } from "@/lib/app-mode";
import { seedDemoDatabase } from "@/lib/db/demo-seed";

const globalForDb = globalThis as unknown as {
  __vasadaAdapter?: DbAdapter;
  __vasadaAdapterKey?: string;
  __vasadaInitPromise?: Promise<DbAdapter>;
};

export function getDataDir(): string {
  return path.resolve(process.cwd(), "data");
}

export function getBackupsDir(): string {
  const dir = path.resolve(process.cwd(), "backups");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getUploadsDir(): string {
  const dir = path.join(getDataDir(), "uploads");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL?.trim();
  if (url && (url.startsWith("postgres://") || url.startsWith("postgresql://"))) {
    return url;
  }
  return null;
}

export function resolveDbPath(): string {
  if (process.env.VASADA_DB_PATH) {
    return path.join(getDataDir(), path.basename(process.env.VASADA_DB_PATH));
  }
  return path.join(getDataDir(), isDemoMode() ? "vasada-demo.db" : "vasada.db");
}

function getAdapterCacheKey(): string {
  const pgUrl = getDatabaseUrl();
  if (pgUrl) return `pg:${pgUrl}`;
  return `sqlite:${resolveDbPath()}`;
}

async function bootstrapAdminAndDemo(adapter: DbAdapter): Promise<void> {
  if (isDemoMode()) {
    const demoUser = (process.env.ADMIN_USERNAME || "produccion_prueba").trim();
    const demoPass = process.env.ADMIN_PASSWORD || "Prueba2026!";
    const demoName = (
      process.env.ADMIN_DISPLAY_NAME || "Producción (Modo Pruebas)"
    ).trim();

    const existingDemoAdmin = await adapter.queryOne<{ id: string }>(
      "SELECT id FROM admins WHERE LOWER(username) = LOWER(?)",
      [demoUser]
    );

    if (!existingDemoAdmin) {
      await adapter.execute(
        `INSERT INTO admins (id, username, password_hash, display_name, role, is_active, created_at)
         VALUES (?, ?, ?, ?, 'PRODUCCION', 1, ?)`,
        [
          randomUUID(),
          demoUser,
          hashPassword(demoPass),
          demoName,
          new Date().toISOString(),
        ]
      );
    }

    await seedDemoDatabase(adapter, { forceReset: false });
  } else {
    const countRow = await adapter.queryOne<{ total: number | string }>(
      "SELECT COUNT(*) as total FROM admins"
    );
    const total = Number(countRow?.total ?? 0);

    if (total === 0) {
      const username = (process.env.ADMIN_USERNAME || "produccion").trim();
      const password = process.env.ADMIN_PASSWORD || "Vasada2026!";
      const displayName = (
        process.env.ADMIN_DISPLAY_NAME || "Equipo de Producción"
      ).trim();

      await adapter.execute(
        `INSERT INTO admins (id, username, password_hash, display_name, role, is_active, created_at)
         VALUES (?, ?, ?, ?, 'PRODUCCION', 1, ?)`,
        [
          randomUUID(),
          username,
          hashPassword(password),
          displayName,
          new Date().toISOString(),
        ]
      );
    }
  }
}

export async function getDbAdapter(): Promise<DbAdapter> {
  const key = getAdapterCacheKey();
  if (globalForDb.__vasadaAdapter && globalForDb.__vasadaAdapterKey === key) {
    return globalForDb.__vasadaAdapter;
  }

  if (globalForDb.__vasadaInitPromise && globalForDb.__vasadaAdapterKey === key) {
    return globalForDb.__vasadaInitPromise;
  }

  globalForDb.__vasadaAdapterKey = key;
  globalForDb.__vasadaInitPromise = (async () => {
    const pgUrl = getDatabaseUrl();
    let adapter: DbAdapter;
    if (pgUrl) {
      adapter = new PostgresAdapter(pgUrl);
    } else {
      getUploadsDir();
      adapter = new SqliteAdapter(resolveDbPath());
    }

    await runMigrations(adapter);
    await bootstrapAdminAndDemo(adapter);

    globalForDb.__vasadaAdapter = adapter;
    return adapter;
  })();

  try {
    return await globalForDb.__vasadaInitPromise;
  } catch (err) {
    globalForDb.__vasadaInitPromise = undefined;
    throw err;
  }
}
