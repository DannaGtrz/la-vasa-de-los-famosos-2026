import type { DbAdapter } from "@/lib/db/adapter";
import { logInfo } from "@/lib/logger";

interface MigrationDef {
  version: string;
  name: string;
  run: (adapter: DbAdapter) => Promise<void>;
}

async function sqliteHasColumn(
  adapter: DbAdapter,
  table: string,
  column: string
): Promise<boolean> {
  const rows = await adapter.query<{ name: string }>(
    `PRAGMA table_info("${table}")`
  );
  return rows.some((r) => r.name === column);
}

async function addColumnIfMissing(
  adapter: DbAdapter,
  table: string,
  column: string,
  sqliteDef: string,
  pgDef: string
): Promise<void> {
  if (adapter.dialect === "postgres") {
    await adapter.execScript(
      `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${pgDef};`
    );
    return;
  }

  const exists = await sqliteHasColumn(adapter, table, column);
  if (!exists) {
    await adapter.execScript(
      `ALTER TABLE "${table}" ADD COLUMN "${column}" ${sqliteDef};`
    );
  }
}

const MIGRATIONS: MigrationDef[] = [
  {
    version: "001",
    name: "create_core_relational_tables",
    async run(adapter) {
      await adapter.execScript(`
        CREATE TABLE IF NOT EXISTS admins (
          id TEXT PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          display_name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'PRODUCCION',
          is_active INTEGER NOT NULL DEFAULT 1,
          last_login_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS candidates (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          subtitle TEXT NOT NULL DEFAULT '',
          bio TEXT NOT NULL DEFAULT '',
          photo_url TEXT NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          is_archived INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS polls (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          finalists_count INTEGER NOT NULL DEFAULT 4,
          max_votes_per_guest INTEGER NOT NULL DEFAULT 1,
          require_guest_code INTEGER NOT NULL DEFAULT 0,
          results_revealed INTEGER NOT NULL DEFAULT 0,
          revealed_at TEXT,
          status TEXT NOT NULL CHECK(status IN ('DRAFT','ACTIVE','PAUSED','CLOSED')),
          is_current INTEGER NOT NULL DEFAULT 0,
          reset_version TEXT NOT NULL DEFAULT '1',
          opened_at TEXT,
          closed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS poll_candidates (
          poll_id TEXT NOT NULL,
          candidate_id TEXT NOT NULL,
          display_order INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (poll_id, candidate_id),
          FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE,
          FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS guests (
          id TEXT PRIMARY KEY,
          code TEXT UNIQUE NOT NULL,
          guest_name TEXT NOT NULL DEFAULT '',
          table_label TEXT NOT NULL DEFAULT '',
          poll_id TEXT,
          status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','USED','REVOKED')),
          vote_id TEXT,
          created_at TEXT NOT NULL,
          used_at TEXT,
          FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS votes (
          id TEXT PRIMARY KEY,
          poll_id TEXT NOT NULL,
          candidate_id TEXT NOT NULL,
          guest_id TEXT,
          voter_cookie_hash TEXT NOT NULL,
          device_fingerprint_hash TEXT NOT NULL,
          dedup_key TEXT NOT NULL DEFAULT '',
          ip_hash TEXT NOT NULL,
          user_agent_short TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE,
          FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
          FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS poll_resets_log (
          id TEXT PRIMARY KEY,
          poll_id TEXT NOT NULL,
          poll_title TEXT NOT NULL,
          previous_total_votes INTEGER NOT NULL,
          snapshot_json TEXT NOT NULL,
          reset_by_admin_id TEXT,
          reset_by_name TEXT,
          reset_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS archived_votes (
          id TEXT PRIMARY KEY,
          reset_log_id TEXT NOT NULL,
          original_vote_id TEXT NOT NULL,
          poll_id TEXT NOT NULL,
          candidate_id TEXT NOT NULL,
          guest_id TEXT,
          voter_cookie_hash TEXT NOT NULL,
          device_fingerprint_hash TEXT NOT NULL,
          original_created_at TEXT NOT NULL,
          archived_at TEXT NOT NULL,
          FOREIGN KEY (reset_log_id) REFERENCES poll_resets_log(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          admin_id TEXT,
          actor_username TEXT NOT NULL,
          actor_name TEXT NOT NULL,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL DEFAULT '',
          entity_id TEXT NOT NULL DEFAULT '',
          details_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: "002",
    name: "non_destructive_upgrade_and_indexes",
    async run(adapter) {
      // Safely add new columns to pre-existing databases without data loss
      await addColumnIfMissing(
        adapter,
        "admins",
        "role",
        "TEXT NOT NULL DEFAULT 'PRODUCCION'",
        "TEXT NOT NULL DEFAULT 'PRODUCCION'"
      );
      await addColumnIfMissing(
        adapter,
        "admins",
        "is_active",
        "INTEGER NOT NULL DEFAULT 1",
        "INTEGER NOT NULL DEFAULT 1"
      );
      await addColumnIfMissing(
        adapter,
        "admins",
        "last_login_at",
        "TEXT",
        "TEXT"
      );

      await addColumnIfMissing(
        adapter,
        "candidates",
        "is_active",
        "INTEGER NOT NULL DEFAULT 1",
        "INTEGER NOT NULL DEFAULT 1"
      );

      await addColumnIfMissing(
        adapter,
        "polls",
        "max_votes_per_guest",
        "INTEGER NOT NULL DEFAULT 1",
        "INTEGER NOT NULL DEFAULT 1"
      );
      await addColumnIfMissing(
        adapter,
        "polls",
        "require_guest_code",
        "INTEGER NOT NULL DEFAULT 0",
        "INTEGER NOT NULL DEFAULT 0"
      );
      await addColumnIfMissing(
        adapter,
        "polls",
        "results_revealed",
        "INTEGER NOT NULL DEFAULT 0",
        "INTEGER NOT NULL DEFAULT 0"
      );
      await addColumnIfMissing(
        adapter,
        "polls",
        "revealed_at",
        "TEXT",
        "TEXT"
      );

      await addColumnIfMissing(adapter, "votes", "guest_id", "TEXT", "TEXT");
      await addColumnIfMissing(
        adapter,
        "votes",
        "dedup_key",
        "TEXT NOT NULL DEFAULT ''",
        "TEXT NOT NULL DEFAULT ''"
      );

      // Backfill dedup_key on any legacy votes rows
      await adapter.execute(
        `UPDATE votes
         SET dedup_key = CASE
           WHEN guest_id IS NOT NULL THEN 'guest:' || guest_id
           ELSE 'cookie:' || voter_cookie_hash
         END
         WHERE dedup_key = '' OR dedup_key IS NULL`
      );

      // In legacy SQLite DBs created before v002, votes had table-level UNIQUE(poll_id, voter_cookie_hash)
      // which would block two different guests using unique codes on a shared device.
      // Rebuild votes table non-destructively if those legacy constraints exist.
      if (adapter.dialect === "sqlite") {
        const schemaRow = await adapter.queryOne<{ sql: string }>(
          "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'votes'"
        );
        if (
          schemaRow?.sql &&
          schemaRow.sql.includes("UNIQUE(poll_id, voter_cookie_hash)")
        ) {
          await adapter.execScript(`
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
      }

      // Create all integrity & performance indexes
      await adapter.execScript(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_guests_code_unique ON guests(code);
        CREATE INDEX IF NOT EXISTS idx_guests_status_created ON guests(status, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_guests_poll_status ON guests(poll_id, status);

        CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_poll_dedup_unique ON votes(poll_id, dedup_key);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_poll_guest_unique ON votes(poll_id, guest_id) WHERE guest_id IS NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_poll_cookie_open ON votes(poll_id, voter_cookie_hash) WHERE guest_id IS NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_poll_fp_open ON votes(poll_id, device_fingerprint_hash) WHERE guest_id IS NULL;
        CREATE INDEX IF NOT EXISTS idx_votes_poll_candidate ON votes(poll_id, candidate_id);
        CREATE INDEX IF NOT EXISTS idx_votes_poll_created ON votes(poll_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_votes_guest ON votes(guest_id);

        CREATE INDEX IF NOT EXISTS idx_polls_current ON polls(is_current);
        CREATE INDEX IF NOT EXISTS idx_candidates_active_order ON candidates(is_active, is_archived, sort_order);
        CREATE INDEX IF NOT EXISTS idx_archived_votes_poll ON archived_votes(poll_id, archived_at DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action, created_at DESC);
      `);
    },
  },
];

export async function runMigrations(adapter: DbAdapter): Promise<string[]> {
  await adapter.execScript(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await adapter.query<{ version: string }>(
    "SELECT version FROM schema_migrations"
  );
  const appliedSet = new Set(appliedRows.map((r) => r.version));
  const newlyApplied: string[] = [];

  for (const migration of MIGRATIONS) {
    if (appliedSet.has(migration.version)) {
      continue;
    }
    await migration.run(adapter);
    await adapter.execute(
      "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
      [migration.version, migration.name, new Date().toISOString()]
    );
    newlyApplied.push(`${migration.version}_${migration.name}`);
    logInfo("db-migrations", "Applied migration", {
      dialect: adapter.dialect,
      version: migration.version,
      name: migration.name,
    });
  }

  return newlyApplied;
}
