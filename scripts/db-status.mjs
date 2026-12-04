import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";

const { Pool } = pg;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnvLocal();

const TABLES = [
  "schema_migrations",
  "admins",
  "candidates",
  "polls",
  "poll_candidates",
  "guests",
  "votes",
  "archived_votes",
  "poll_resets_log",
  "audit_logs",
  "app_settings",
];

async function main() {
  const dbUrl = process.env.DATABASE_URL?.trim();
  const isPg =
    dbUrl && (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://"));

  console.log("\n=== ESTADO DE BASE DE DATOS — LA VASA DE LOS FAMOSOS 2026 ===");

  if (isPg) {
    const parsed = new URL(dbUrl);
    console.log(`Motor     : PostgreSQL (${parsed.hostname}${parsed.pathname})`);
    const requireSsl =
      process.env.DATABASE_SSL === "true" ||
      parsed.searchParams.get("sslmode") === "require" ||
      parsed.hostname.includes("neon.tech") ||
      parsed.hostname.includes("supabase.co");

    const pool = new Pool({
      connectionString: dbUrl,
      ssl: requireSsl ? { rejectUnauthorized: false } : undefined,
    });
    try {
      for (const t of TABLES) {
        try {
          const r = await pool.query(`SELECT COUNT(*) as c FROM ${t}`);
          console.log(`  - ${t.padEnd(20)}: ${r.rows[0].c}`);
        } catch {
          console.log(`  - ${t.padEnd(20)}: (no creada aún)`);
        }
      }
    } finally {
      await pool.end();
    }
  } else {
    const dbFile = process.env.VASADA_DB_PATH
      ? path.basename(process.env.VASADA_DB_PATH)
      : process.env.VASADA_MODE === "demo"
        ? "vasada-demo.db"
        : "vasada.db";
    const dbPath = path.resolve(process.cwd(), "data", dbFile);
    console.log(`Motor     : SQLite WAL (data/${dbFile})`);
    if (!fs.existsSync(dbPath)) {
      console.log("Archivo no existe aún. Se creará al iniciar la aplicación.");
      return;
    }

    const db = new DatabaseSync(dbPath);
    try {
      const mode = db.prepare("PRAGMA journal_mode").get();
      console.log(`Journal   : ${Object.values(mode)[0]}`);
      for (const t of TABLES) {
        try {
          const r = db.prepare(`SELECT COUNT(*) as c FROM "${t}"`).get();
          console.log(`  - ${t.padEnd(20)}: ${r.c}`);
        } catch {
          console.log(`  - ${t.padEnd(20)}: (no creada aún)`);
        }
      }
    } finally {
      db.close();
    }
  }

  const backupsDir = path.resolve(process.cwd(), "backups");
  if (fs.existsSync(backupsDir)) {
    const files = fs
      .readdirSync(backupsDir)
      .filter((f) => f.endsWith(".db") || f.endsWith(".backup.json"))
      .sort()
      .reverse();
    console.log(`Respaldos : ${files.length} archivo(s) en backups/`);
    if (files[0]) console.log(`Último    : backups/${files[0]}`);
  } else {
    console.log("Respaldos : 0 (usa 'npm run db:backup' para crear uno)");
  }
  console.log("");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
