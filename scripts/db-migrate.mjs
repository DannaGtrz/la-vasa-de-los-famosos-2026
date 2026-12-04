import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";

const { Pool } = pg;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnvLocal();

function sqliteAddColumnIfMissing(db, table, col, def) {
  const cols = db.prepare(`PRAGMA table_info("${table}")`).all();
  if (!cols.some((c) => c.name === col)) {
    db.exec(`ALTER TABLE "${table}" ADD COLUMN "${col}" ${def};`);
  }
}

const dbUrl = process.env.DATABASE_URL?.trim();
const isPg =
  dbUrl && (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://"));

async function main() {
  if (isPg) {
    const sqlPath = path.resolve(
      process.cwd(),
      "migrations/postgres/001_robust_schema.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    const parsed = new URL(dbUrl);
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
      await pool.query(sql);
      const now = new Date().toISOString();
      await pool.query(
        `INSERT INTO schema_migrations (version, name, applied_at)
         VALUES ('001', 'create_core_relational_tables', $1)
         ON CONFLICT (version) DO NOTHING`,
        [now]
      );
      await pool.query(
        `INSERT INTO schema_migrations (version, name, applied_at)
         VALUES ('002', 'non_destructive_upgrade_and_indexes', $1)
         ON CONFLICT (version) DO NOTHING`,
        [now]
      );
      console.log(
        `✓ Migraciones PostgreSQL aplicadas en ${parsed.hostname}${parsed.pathname}`
      );
    } finally {
      await pool.end();
    }
    return;
  }

  const dbFile = process.env.VASADA_DB_PATH
    ? path.basename(process.env.VASADA_DB_PATH)
    : process.env.VASADA_MODE === "demo"
      ? "vasada-demo.db"
      : "vasada.db";
  const dbPath = path.resolve(process.cwd(), "data", dbFile);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA busy_timeout = 10000;
      PRAGMA foreign_keys = ON;
    `);

    const sqlPath = path.resolve(
      process.cwd(),
      "migrations/sqlite/001_robust_schema.sql"
    );
    const fullSql = fs.readFileSync(sqlPath, "utf8");
    // Run table creations first (split before indexes section)
    const [tablesSql, indexesSql] = fullSql.split("-- Índices de integridad");
    db.exec(tablesSql);

    // Non-destructive column upgrades for legacy SQLite files
    sqliteAddColumnIfMissing(db, "admins", "role", "TEXT NOT NULL DEFAULT 'PRODUCCION'");
    sqliteAddColumnIfMissing(db, "admins", "is_active", "INTEGER NOT NULL DEFAULT 1");
    sqliteAddColumnIfMissing(db, "admins", "last_login_at", "TEXT");
    sqliteAddColumnIfMissing(db, "candidates", "is_active", "INTEGER NOT NULL DEFAULT 1");
    sqliteAddColumnIfMissing(db, "polls", "max_votes_per_guest", "INTEGER NOT NULL DEFAULT 1");
    sqliteAddColumnIfMissing(db, "polls", "require_guest_code", "INTEGER NOT NULL DEFAULT 0");
    sqliteAddColumnIfMissing(db, "polls", "results_revealed", "INTEGER NOT NULL DEFAULT 0");
    sqliteAddColumnIfMissing(db, "polls", "revealed_at", "TEXT");
    sqliteAddColumnIfMissing(db, "votes", "guest_id", "TEXT");
    sqliteAddColumnIfMissing(db, "votes", "dedup_key", "TEXT NOT NULL DEFAULT ''");

    db.exec(`
      UPDATE votes
      SET dedup_key = CASE
        WHEN guest_id IS NOT NULL THEN 'guest:' || guest_id
        ELSE 'cookie:' || voter_cookie_hash
      END
      WHERE dedup_key = '' OR dedup_key IS NULL;
    `);

    const schemaRow = db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'votes'")
      .get();
    if (schemaRow?.sql?.includes("UNIQUE(poll_id, voter_cookie_hash)")) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        BEGIN IMMEDIATE;
        CREATE TABLE votes_v2 (
          id TEXT PRIMARY KEY,
          poll_id TEXT NOT NULL,
          candidate_id TEXT NOT NULL,
          guest_id TEXT,
          voter_cookie_hash TEXT NOT NULL,
          device_fingerprint_hash TEXT NOT NULL,
          dedup_key TEXT NOT NULL,
          ip_hash TEXT NOT NULL,
          user_agent_short TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE,
          FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
          FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE SET NULL
        );
        INSERT INTO votes_v2 (
          id, poll_id, candidate_id, guest_id, voter_cookie_hash,
          device_fingerprint_hash, dedup_key, ip_hash, user_agent_short, created_at
        )
        SELECT
          id, poll_id, candidate_id, guest_id, voter_cookie_hash,
          device_fingerprint_hash,
          CASE WHEN dedup_key = '' OR dedup_key IS NULL THEN 'cookie:' || voter_cookie_hash ELSE dedup_key END,
          ip_hash, user_agent_short, created_at
        FROM votes;
        DROP TABLE votes;
        ALTER TABLE votes_v2 RENAME TO votes;
        COMMIT;
        PRAGMA foreign_keys = ON;
      `);
    }

    if (indexesSql) {
      db.exec("-- " + indexesSql);
    }

    const now = new Date().toISOString();
    db.prepare(
      "INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)"
    ).run("001", "create_core_relational_tables", now);
    db.prepare(
      "INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)"
    ).run("002", "non_destructive_upgrade_and_indexes", now);

    console.log(`✓ Migraciones SQLite aplicadas en data/${dbFile}`);
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error("Error ejecutando migraciones:", err);
  process.exit(1);
});
