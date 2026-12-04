-- =====================================================================
-- LA VASA DE LOS FAMOSOS 2026 — Esquema Relacional SQLite (Modo WAL)
-- Migración de referencia: 001_robust_schema.sql
-- =====================================================================

PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;
PRAGMA busy_timeout = 10000;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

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
  dedup_key TEXT NOT NULL,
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

-- Índices de integridad (cero duplicados) y alto rendimiento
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
