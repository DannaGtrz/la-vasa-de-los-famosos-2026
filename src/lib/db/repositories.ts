import { randomBytes, randomUUID } from "node:crypto";
import { getDbAdapter } from "@/lib/db/client";
import { isUniqueConstraintError } from "@/lib/db/retry";
import { computePollRanking } from "@/lib/voting/ranking";
import type {
  AuditLogEntry,
  Candidate,
  Guest,
  GuestStatsSummary,
  GuestStatus,
  PaginationMeta,
  Poll,
  PollRankingResult,
  PollResetLog,
  PollStatus,
  PollSummary,
  PublicCandidate,
  PublicPollState,
} from "@/lib/types";

interface AdminRow {
  id: string;
  username: string;
  password_hash: string;
  display_name: string;
  role: string;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
}

interface CandidateRow {
  id: string;
  name: string;
  subtitle: string;
  bio: string;
  photo_url: string;
  sort_order: number;
  is_active: number;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

interface PollRow {
  id: string;
  title: string;
  description: string;
  finalists_count: number;
  max_votes_per_guest: number;
  require_guest_code: number;
  results_revealed: number;
  revealed_at: string | null;
  status: PollStatus;
  is_current: number;
  reset_version: string;
  opened_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface GuestRow {
  id: string;
  code: string;
  guest_name: string;
  table_label: string;
  poll_id: string | null;
  status: GuestStatus;
  vote_id: string | null;
  created_at: string;
  used_at: string | null;
}

interface AuditRow {
  id: string;
  admin_id: string | null;
  actor_username: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details_json: string;
  created_at: string;
}

function buildPagination(
  page: number,
  pageSize: number,
  total: number
): PaginationMeta {
  const safePageSize = Math.max(1, Math.min(pageSize, 500));
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  return {
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages,
  };
}

function mapCandidate(row: CandidateRow): Candidate {
  return {
    id: row.id,
    name: row.name,
    subtitle: row.subtitle,
    bio: row.bio,
    photoUrl: row.photo_url,
    sortOrder: Number(row.sort_order ?? 0),
    isActive: Number(row.is_active ?? 1) === 1,
    isArchived: Number(row.is_archived ?? 0) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPoll(row: PollRow): Poll {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    finalistsCount: Number(row.finalists_count ?? 4),
    maxVotesPerGuest: Number(row.max_votes_per_guest ?? 1),
    requireGuestCode: Number(row.require_guest_code ?? 0) === 1,
    resultsRevealed: Number(row.results_revealed ?? 0) === 1,
    revealedAt: row.revealed_at ?? null,
    status: row.status,
    isCurrent: Number(row.is_current ?? 0) === 1,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapGuest(row: GuestRow): Guest {
  return {
    id: row.id,
    code: row.code,
    guestName: row.guest_name,
    tableLabel: row.table_label,
    pollId: row.poll_id,
    status: row.status,
    voteId: row.vote_id,
    createdAt: row.created_at,
    usedAt: row.used_at,
  };
}

function mapAudit(row: AuditRow): AuditLogEntry {
  let details: Record<string, unknown> = {};
  try {
    details = JSON.parse(row.details_json || "{}") as Record<string, unknown>;
  } catch {
    details = {};
  }
  return {
    id: row.id,
    adminId: row.admin_id,
    actorUsername: row.actor_username,
    actorName: row.actor_name,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    details,
    createdAt: row.created_at,
  };
}

// ==========================================
// Admins
// ==========================================

export async function findAdminByUsername(
  username: string
): Promise<AdminRow | null> {
  const db = await getDbAdapter();
  return db.queryOne<AdminRow>(
    "SELECT * FROM admins WHERE LOWER(username) = LOWER(?)",
    [username.trim()]
  );
}

export async function findAdminById(id: string): Promise<AdminRow | null> {
  const db = await getDbAdapter();
  return db.queryOne<AdminRow>("SELECT * FROM admins WHERE id = ?", [id]);
}

export async function recordAdminLogin(id: string): Promise<void> {
  const db = await getDbAdapter();
  await db.execute("UPDATE admins SET last_login_at = ? WHERE id = ?", [
    new Date().toISOString(),
    id,
  ]);
}

// ==========================================
// Audit Logs
// ==========================================

export async function recordAuditLog(input: {
  adminId?: string | null;
  actorUsername: string;
  actorName: string;
  action: string;
  entityType?: string;
  entityId?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  const db = await getDbAdapter();
  await db.execute(
    `INSERT INTO audit_logs (
       id, admin_id, actor_username, actor_name, action, entity_type, entity_id, details_json, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      randomUUID(),
      input.adminId ?? null,
      input.actorUsername,
      input.actorName,
      input.action,
      input.entityType ?? "",
      input.entityId ?? "",
      JSON.stringify(input.details ?? {}),
      new Date().toISOString(),
    ]
  );
}

export async function listAuditLogs(options: {
  page?: number;
  pageSize?: number;
  action?: string;
} = {}): Promise<{ items: AuditLogEntry[]; pagination: PaginationMeta }> {
  const db = await getDbAdapter();
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.max(1, Math.min(options.pageSize ?? 25, 200));

  const whereParts: string[] = [];
  const params: unknown[] = [];

  if (options.action && options.action !== "ALL") {
    whereParts.push("action = ?");
    params.push(options.action);
  }

  const whereSql =
    whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

  const countRow = await db.queryOne<{ total: number | string }>(
    `SELECT COUNT(*) as total FROM audit_logs ${whereSql}`,
    params
  );
  const total = Number(countRow?.total ?? 0);
  const pagination = buildPagination(page, pageSize, total);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const rows = await db.query<AuditRow>(
    `SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, pagination.pageSize, offset]
  );

  return {
    items: rows.map(mapAudit),
    pagination,
  };
}

// ==========================================
// Candidates (with Pagination & Active Flag)
// ==========================================

export async function listCandidates(options: {
  includeArchived?: boolean;
  includeInactive?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
  all?: boolean;
} = {}): Promise<{ candidates: Candidate[]; pagination: PaginationMeta }> {
  const db = await getDbAdapter();
  const whereParts: string[] = [];
  const params: unknown[] = [];

  if (!options.includeArchived) {
    whereParts.push("is_archived = 0");
  }
  if (options.includeInactive === false) {
    whereParts.push("is_active = 1");
  }
  if (options.search && options.search.trim().length > 0) {
    const pattern = `%${options.search.trim().toLowerCase()}%`;
    whereParts.push(
      "(LOWER(name) LIKE ? OR LOWER(subtitle) LIKE ? OR LOWER(bio) LIKE ?)"
    );
    params.push(pattern, pattern, pattern);
  }

  const whereSql =
    whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

  const countRow = await db.queryOne<{ total: number | string }>(
    `SELECT COUNT(*) as total FROM candidates ${whereSql}`,
    params
  );
  const total = Number(countRow?.total ?? 0);

  if (options.all) {
    const rows = await db.query<CandidateRow>(
      `SELECT * FROM candidates ${whereSql} ORDER BY is_archived ASC, is_active DESC, sort_order ASC, name ASC`,
      params
    );
    return {
      candidates: rows.map(mapCandidate),
      pagination: {
        page: 1,
        pageSize: Math.max(1, total),
        total,
        totalPages: 1,
      },
    };
  }

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.max(1, Math.min(options.pageSize ?? 24, 200));
  const pagination = buildPagination(page, pageSize, total);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const rows = await db.query<CandidateRow>(
    `SELECT * FROM candidates ${whereSql}
     ORDER BY is_archived ASC, is_active DESC, sort_order ASC, name ASC
     LIMIT ? OFFSET ?`,
    [...params, pagination.pageSize, offset]
  );

  return {
    candidates: rows.map(mapCandidate),
    pagination,
  };
}

export async function getCandidateById(id: string): Promise<Candidate | null> {
  const db = await getDbAdapter();
  const row = await db.queryOne<CandidateRow>(
    "SELECT * FROM candidates WHERE id = ?",
    [id]
  );
  return row ? mapCandidate(row) : null;
}

export async function createCandidate(input: {
  name: string;
  subtitle?: string;
  bio?: string;
  photoUrl: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<Candidate> {
  const db = await getDbAdapter();
  const now = new Date().toISOString();
  const id = randomUUID();
  const activeInt = input.isActive === false ? 0 : 1;

  await db.execute(
    `INSERT INTO candidates (id, name, subtitle, bio, photo_url, sort_order, is_active, is_archived, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      id,
      input.name.trim(),
      (input.subtitle ?? "").trim(),
      (input.bio ?? "").trim(),
      input.photoUrl.trim(),
      input.sortOrder ?? 0,
      activeInt,
      now,
      now,
    ]
  );

  return (await getCandidateById(id))!;
}

export async function updateCandidate(
  id: string,
  input: Partial<{
    name: string;
    subtitle: string;
    bio: string;
    photoUrl: string;
    sortOrder: number;
    isActive: boolean;
    isArchived: boolean;
  }>
): Promise<Candidate | null> {
  const existing = await getCandidateById(id);
  if (!existing) return null;

  const db = await getDbAdapter();
  const now = new Date().toISOString();

  await db.execute(
    `UPDATE candidates
     SET name = ?, subtitle = ?, bio = ?, photo_url = ?, sort_order = ?, is_active = ?, is_archived = ?, updated_at = ?
     WHERE id = ?`,
    [
      input.name !== undefined ? input.name.trim() : existing.name,
      input.subtitle !== undefined ? input.subtitle.trim() : existing.subtitle,
      input.bio !== undefined ? input.bio.trim() : existing.bio,
      input.photoUrl !== undefined ? input.photoUrl.trim() : existing.photoUrl,
      input.sortOrder !== undefined ? input.sortOrder : existing.sortOrder,
      input.isActive !== undefined
        ? input.isActive
          ? 1
          : 0
        : existing.isActive
          ? 1
          : 0,
      input.isArchived !== undefined
        ? input.isArchived
          ? 1
          : 0
        : existing.isArchived
          ? 1
          : 0,
      now,
      id,
    ]
  );

  return getCandidateById(id);
}

export async function deleteCandidate(
  id: string
): Promise<{ deleted: boolean; archived: boolean }> {
  const existing = await getCandidateById(id);
  if (!existing) return { deleted: false, archived: false };

  const db = await getDbAdapter();
  const voteRef = await db.queryOne<{ total: number | string }>(
    "SELECT COUNT(*) as total FROM votes WHERE candidate_id = ?",
    [id]
  );
  const archivedRef = await db.queryOne<{ total: number | string }>(
    "SELECT COUNT(*) as total FROM archived_votes WHERE candidate_id = ?",
    [id]
  );

  if (Number(voteRef?.total ?? 0) > 0 || Number(archivedRef?.total ?? 0) > 0) {
    await db.execute(
      "UPDATE candidates SET is_active = 0, is_archived = 1, updated_at = ? WHERE id = ?",
      [new Date().toISOString(), id]
    );
    return { deleted: false, archived: true };
  }

  await db.execute("DELETE FROM candidates WHERE id = ?", [id]);
  return { deleted: true, archived: false };
}

// ==========================================
// Guests & Unique Guest Codes
// ==========================================

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRandomSuffix(length = 6): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export async function generateGuestCodes(input: {
  count: number;
  prefix?: string;
  tableLabel?: string;
  pollId?: string | null;
  guestNames?: string[];
}): Promise<{ created: Guest[]; count: number }> {
  const db = await getDbAdapter();
  const prefix = (input.prefix || "VASA")
    .trim()
    .toUpperCase()
    .replace(/-+$/, "");
  const now = new Date().toISOString();
  const pollId = input.pollId?.trim() || null;
  const tableLabel = (input.tableLabel || "").trim();

  const existingRows = await db.query<{ code: string }>(
    "SELECT code FROM guests"
  );
  const usedCodes = new Set(existingRows.map((r) => r.code.toUpperCase()));

  const toInsert: Guest[] = [];
  for (let i = 0; i < input.count; i++) {
    let code = "";
    let attempts = 0;
    do {
      code = `${prefix}-${generateRandomSuffix(6)}`;
      attempts++;
      if (attempts > 30) {
        code = `${prefix}-${generateRandomSuffix(8)}`;
      }
    } while (usedCodes.has(code));

    usedCodes.add(code);
    const guestName = (input.guestNames?.[i] || "").trim();
    toInsert.push({
      id: randomUUID(),
      code,
      guestName,
      tableLabel,
      pollId,
      status: "ACTIVE",
      voteId: null,
      createdAt: now,
      usedAt: null,
    });
  }

  await db.transaction(async (tx) => {
    for (const g of toInsert) {
      await tx.execute(
        `INSERT INTO guests (id, code, guest_name, table_label, poll_id, status, vote_id, created_at, used_at)
         VALUES (?, ?, ?, ?, ?, 'ACTIVE', NULL, ?, NULL)`,
        [g.id, g.code, g.guestName, g.tableLabel, g.pollId, g.createdAt]
      );
    }
  });

  return { created: toInsert, count: toInsert.length };
}

export async function listGuests(options: {
  page?: number;
  pageSize?: number;
  status?: GuestStatus | "ALL";
  search?: string;
  pollId?: string;
} = {}): Promise<{
  guests: Guest[];
  pagination: PaginationMeta;
  stats: GuestStatsSummary;
}> {
  const db = await getDbAdapter();

  const statsRows = await db.query<{
    status: GuestStatus;
    total: number | string;
  }>("SELECT status, COUNT(*) as total FROM guests GROUP BY status");

  const stats: GuestStatsSummary = { total: 0, active: 0, used: 0, revoked: 0 };
  for (const row of statsRows) {
    const n = Number(row.total ?? 0);
    stats.total += n;
    if (row.status === "ACTIVE") stats.active = n;
    if (row.status === "USED") stats.used = n;
    if (row.status === "REVOKED") stats.revoked = n;
  }

  const whereParts: string[] = [];
  const params: unknown[] = [];

  if (options.status && options.status !== "ALL") {
    whereParts.push("status = ?");
    params.push(options.status);
  }
  if (options.pollId) {
    whereParts.push("poll_id = ?");
    params.push(options.pollId);
  }
  if (options.search && options.search.trim().length > 0) {
    const pattern = `%${options.search.trim().toLowerCase()}%`;
    whereParts.push(
      "(LOWER(code) LIKE ? OR LOWER(guest_name) LIKE ? OR LOWER(table_label) LIKE ?)"
    );
    params.push(pattern, pattern, pattern);
  }

  const whereSql =
    whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

  const countRow = await db.queryOne<{ total: number | string }>(
    `SELECT COUNT(*) as total FROM guests ${whereSql}`,
    params
  );
  const total = Number(countRow?.total ?? 0);
  const pagination = buildPagination(
    options.page ?? 1,
    options.pageSize ?? 50,
    total
  );
  const offset = (pagination.page - 1) * pagination.pageSize;

  const rows = await db.query<GuestRow>(
    `SELECT * FROM guests ${whereSql} ORDER BY created_at DESC, code ASC LIMIT ? OFFSET ?`,
    [...params, pagination.pageSize, offset]
  );

  return {
    guests: rows.map(mapGuest),
    pagination,
    stats,
  };
}

export async function listAllGuestsForExport(
  status?: GuestStatus | "ALL"
): Promise<Guest[]> {
  const db = await getDbAdapter();
  const hasFilter = status && status !== "ALL";
  const rows = await db.query<GuestRow>(
    hasFilter
      ? "SELECT * FROM guests WHERE status = ? ORDER BY created_at DESC, code ASC"
      : "SELECT * FROM guests ORDER BY created_at DESC, code ASC",
    hasFilter ? [status] : []
  );
  return rows.map(mapGuest);
}

export async function updateGuestStatus(
  id: string,
  status: "ACTIVE" | "REVOKED"
): Promise<Guest | null> {
  const db = await getDbAdapter();
  const existing = await db.queryOne<GuestRow>(
    "SELECT * FROM guests WHERE id = ?",
    [id]
  );
  if (!existing) return null;

  if (existing.status === "USED" && status === "ACTIVE") {
    // Only allow reactivating if not linked to an active vote
    const activeVote = await db.queryOne<{ id: string }>(
      "SELECT id FROM votes WHERE guest_id = ? LIMIT 1",
      [id]
    );
    if (activeVote) {
      throw new Error(
        "Este código ya registró un voto activo en la encuesta actual."
      );
    }
  }

  await db.execute(
    "UPDATE guests SET status = ?, used_at = CASE WHEN ? = 'ACTIVE' THEN NULL ELSE used_at END WHERE id = ?",
    [status, status, id]
  );

  const updated = await db.queryOne<GuestRow>(
    "SELECT * FROM guests WHERE id = ?",
    [id]
  );
  return updated ? mapGuest(updated) : null;
}

// ==========================================
// Polls
// ==========================================

export async function listPollsWithCounts(): Promise<PollSummary[]> {
  const db = await getDbAdapter();
  const polls = await db.query<PollRow>(
    "SELECT * FROM polls ORDER BY is_current DESC, created_at DESC"
  );
  if (polls.length === 0) return [];

  const voteCounts = await db.query<{
    poll_id: string;
    total: number | string;
  }>("SELECT poll_id, COUNT(*) as total FROM votes GROUP BY poll_id");
  const voteMap = new Map<string, number>();
  for (const v of voteCounts) {
    voteMap.set(v.poll_id, Number(v.total ?? 0));
  }

  const candRows = await db.query<{ poll_id: string; candidate_id: string }>(
    "SELECT poll_id, candidate_id FROM poll_candidates ORDER BY display_order ASC"
  );
  const candMap = new Map<string, string[]>();
  for (const r of candRows) {
    const arr = candMap.get(r.poll_id) ?? [];
    arr.push(r.candidate_id);
    candMap.set(r.poll_id, arr);
  }

  return polls.map((row) => {
    const cIds = candMap.get(row.id) ?? [];
    return {
      ...mapPoll(row),
      candidateCount: cIds.length,
      totalVotes: voteMap.get(row.id) ?? 0,
      candidateIds: cIds,
    };
  });
}

export async function getPollById(id: string): Promise<PollSummary | null> {
  const db = await getDbAdapter();
  const row = await db.queryOne<PollRow>("SELECT * FROM polls WHERE id = ?", [
    id,
  ]);
  if (!row) return null;

  const cRows = await db.query<{ candidate_id: string }>(
    "SELECT candidate_id FROM poll_candidates WHERE poll_id = ? ORDER BY display_order ASC",
    [id]
  );
  const vRow = await db.queryOne<{ total: number | string }>(
    "SELECT COUNT(*) as total FROM votes WHERE poll_id = ?",
    [id]
  );

  return {
    ...mapPoll(row),
    candidateCount: cRows.length,
    totalVotes: Number(vRow?.total ?? 0),
    candidateIds: cRows.map((c) => c.candidate_id),
  };
}

export async function getCurrentPollRow(): Promise<PollRow | null> {
  const db = await getDbAdapter();
  return db.queryOne<PollRow>(
    "SELECT * FROM polls WHERE is_current = 1 LIMIT 1"
  );
}

export async function createPoll(input: {
  title: string;
  description?: string;
  finalistsCount?: number;
  maxVotesPerGuest?: number;
  requireGuestCode?: boolean;
  candidateIds: string[];
  setAsCurrent?: boolean;
}): Promise<PollSummary> {
  const db = await getDbAdapter();
  const id = randomUUID();
  const now = new Date().toISOString();

  const uniqueIds = Array.from(new Set(input.candidateIds));
  const validIds: string[] = [];
  for (const cid of uniqueIds) {
    const found = await db.queryOne<{ id: string }>(
      "SELECT id FROM candidates WHERE id = ?",
      [cid]
    );
    if (found) validIds.push(cid);
  }

  if (validIds.length < 2) {
    throw new Error("Se requieren al menos 2 participantes válidos.");
  }

  await db.transaction(async (tx) => {
    if (input.setAsCurrent) {
      await tx.execute("UPDATE polls SET is_current = 0 WHERE is_current = 1");
    }

    await tx.execute(
      `INSERT INTO polls (
         id, title, description, finalists_count, max_votes_per_guest, require_guest_code,
         results_revealed, revealed_at, status, is_current, reset_version, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, 'DRAFT', ?, '1', ?, ?)`,
      [
        id,
        input.title.trim(),
        (input.description ?? "").trim(),
        input.finalistsCount ?? 4,
        input.maxVotesPerGuest ?? 1,
        input.requireGuestCode ? 1 : 0,
        input.setAsCurrent ? 1 : 0,
        now,
        now,
      ]
    );

    for (let idx = 0; idx < validIds.length; idx++) {
      await tx.execute(
        "INSERT INTO poll_candidates (poll_id, candidate_id, display_order) VALUES (?, ?, ?)",
        [id, validIds[idx], idx]
      );
    }
  });

  return (await getPollById(id))!;
}

export async function updatePoll(
  id: string,
  input: {
    title?: string;
    description?: string;
    finalistsCount?: number;
    maxVotesPerGuest?: number;
    requireGuestCode?: boolean;
    candidateIds?: string[];
  }
): Promise<PollSummary | null> {
  const existing = await getPollById(id);
  if (!existing) return null;

  const db = await getDbAdapter();
  const now = new Date().toISOString();

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE polls
       SET title = ?, description = ?, finalists_count = ?, max_votes_per_guest = ?, require_guest_code = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.title !== undefined ? input.title.trim() : existing.title,
        input.description !== undefined
          ? input.description.trim()
          : existing.description,
        input.finalistsCount !== undefined
          ? input.finalistsCount
          : existing.finalistsCount,
        input.maxVotesPerGuest !== undefined
          ? input.maxVotesPerGuest
          : existing.maxVotesPerGuest,
        input.requireGuestCode !== undefined
          ? input.requireGuestCode
            ? 1
            : 0
          : existing.requireGuestCode
            ? 1
            : 0,
        now,
        id,
      ]
    );

    if (input.candidateIds) {
      const uniqueIds = Array.from(new Set(input.candidateIds));
      await tx.execute("DELETE FROM poll_candidates WHERE poll_id = ?", [id]);
      for (let idx = 0; idx < uniqueIds.length; idx++) {
        await tx.execute(
          "INSERT INTO poll_candidates (poll_id, candidate_id, display_order) VALUES (?, ?, ?)",
          [id, uniqueIds[idx], idx]
        );
      }
    }
  });

  return getPollById(id);
}

export async function applyPollStatusAction(
  id: string,
  action:
    | "activate"
    | "pause"
    | "resume"
    | "close"
    | "set-current"
    | "reveal"
    | "hide-results"
): Promise<PollSummary | null> {
  const existing = await getPollById(id);
  if (!existing) return null;

  const db = await getDbAdapter();
  const now = new Date().toISOString();

  await db.transaction(async (tx) => {
    if (action === "set-current") {
      await tx.execute("UPDATE polls SET is_current = 0 WHERE is_current = 1");
      await tx.execute(
        "UPDATE polls SET is_current = 1, updated_at = ? WHERE id = ?",
        [now, id]
      );
    } else if (action === "activate" || action === "resume") {
      await tx.execute(
        "UPDATE polls SET status = 'PAUSED', updated_at = ? WHERE status = 'ACTIVE' AND id != ?",
        [now, id]
      );
      await tx.execute("UPDATE polls SET is_current = 0 WHERE is_current = 1");
      await tx.execute(
        `UPDATE polls
         SET status = 'ACTIVE',
             is_current = 1,
             opened_at = COALESCE(opened_at, ?),
             closed_at = NULL,
             updated_at = ?
         WHERE id = ?`,
        [now, now, id]
      );
    } else if (action === "pause") {
      await tx.execute(
        "UPDATE polls SET status = 'PAUSED', updated_at = ? WHERE id = ?",
        [now, id]
      );
    } else if (action === "close") {
      await tx.execute(
        "UPDATE polls SET status = 'CLOSED', closed_at = ?, updated_at = ? WHERE id = ?",
        [now, now, id]
      );
    } else if (action === "reveal") {
      await tx.execute(
        "UPDATE polls SET results_revealed = 1, revealed_at = ?, updated_at = ? WHERE id = ?",
        [now, now, id]
      );
    } else if (action === "hide-results") {
      await tx.execute(
        "UPDATE polls SET results_revealed = 0, revealed_at = NULL, updated_at = ? WHERE id = ?",
        [now, id]
      );
    }
  });

  return getPollById(id);
}

/**
 * Non-destructive poll reset: archives every single individual vote into
 * `archived_votes` + records aggregate snapshot in `poll_resets_log`
 * before clearing active-round rows in `votes` and reactivating guest codes.
 */
export async function resetPollVotes(
  pollId: string,
  adminId: string | null,
  adminName: string | null
): Promise<{
  poll: PollSummary;
  previousTotalVotes: number;
  archivedVotesCount: number;
} | null> {
  const existing = await getPollById(pollId);
  if (!existing) return null;

  const results = await getPollResults(pollId);
  const previousTotalVotes = results ? results.ranking.totalVotes : 0;
  const snapshotJson = JSON.stringify(results ? results.ranking.ranked : []);

  const db = await getDbAdapter();
  const now = new Date().toISOString();
  const resetLogId = randomUUID();
  const nextResetVersion = randomUUID();
  let archivedVotesCount = 0;

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO poll_resets_log (
         id, poll_id, poll_title, previous_total_votes, snapshot_json, reset_by_admin_id, reset_by_name, reset_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        resetLogId,
        pollId,
        existing.title,
        previousTotalVotes,
        snapshotJson,
        adminId,
        adminName,
        now,
      ]
    );

    const activeVotes = await tx.query<{
      id: string;
      poll_id: string;
      candidate_id: string;
      guest_id: string | null;
      voter_cookie_hash: string;
      device_fingerprint_hash: string;
      created_at: string;
    }>(
      `SELECT id, poll_id, candidate_id, guest_id, voter_cookie_hash, device_fingerprint_hash, created_at
       FROM votes WHERE poll_id = ?`,
      [pollId]
    );

    for (const v of activeVotes) {
      await tx.execute(
        `INSERT INTO archived_votes (
           id, reset_log_id, original_vote_id, poll_id, candidate_id, guest_id,
           voter_cookie_hash, device_fingerprint_hash, original_created_at, archived_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          randomUUID(),
          resetLogId,
          v.id,
          v.poll_id,
          v.candidate_id,
          v.guest_id,
          v.voter_cookie_hash,
          v.device_fingerprint_hash,
          v.created_at,
          now,
        ]
      );
      archivedVotesCount++;
    }

    // Reactivate guest codes that had voted in this reset poll so guests can participate again
    await tx.execute(
      `UPDATE guests
       SET status = 'ACTIVE', used_at = NULL, vote_id = NULL
       WHERE status = 'USED' AND vote_id IN (SELECT id FROM votes WHERE poll_id = ?)`,
      [pollId]
    );

    await tx.execute("DELETE FROM votes WHERE poll_id = ?", [pollId]);
    await tx.execute(
      "UPDATE polls SET reset_version = ?, updated_at = ? WHERE id = ?",
      [nextResetVersion, now, pollId]
    );
  });

  return {
    poll: (await getPollById(pollId))!,
    previousTotalVotes,
    archivedVotesCount,
  };
}

export async function deletePoll(id: string): Promise<boolean> {
  const db = await getDbAdapter();
  const res = await db.execute("DELETE FROM polls WHERE id = ?", [id]);
  return res.changes > 0;
}

export async function createTiebreakerPoll(
  sourcePollId: string
): Promise<PollSummary> {
  const details = await getPollResults(sourcePollId);
  if (!details) {
    throw new Error("Encuesta origen no encontrada.");
  }
  const { poll, ranking } = details;
  if (!ranking.hasTieAtCutoff || ranking.tiedAtCutoff.length < 2) {
    throw new Error(
      "No existe un empate en la posición de corte para generar un desempate."
    );
  }

  return createPoll({
    title: `Desempate — ${poll.title}`,
    description: `Ronda de desempate por ${
      ranking.slotsRemainingForTie === 1
        ? "el último lugar de finalista"
        : `los últimos ${ranking.slotsRemainingForTie} lugares de finalistas`
    }.`,
    finalistsCount: ranking.slotsRemainingForTie,
    maxVotesPerGuest: poll.maxVotesPerGuest,
    requireGuestCode: poll.requireGuestCode,
    candidateIds: ranking.tiedAtCutoff.map((c) => c.id),
    setAsCurrent: false,
  });
}

// ==========================================
// Results & History
// ==========================================

export async function getPollResults(pollId: string): Promise<{
  poll: PollSummary;
  ranking: PollRankingResult;
} | null> {
  const poll = await getPollById(pollId);
  if (!poll) return null;

  const db = await getDbAdapter();
  const rows = await db.query<{
    id: string;
    name: string;
    subtitle: string;
    bio: string;
    photo_url: string;
    display_order: number;
    votes: number | string;
  }>(
    `SELECT
       c.id,
       c.name,
       c.subtitle,
       c.bio,
       c.photo_url,
       pc.display_order,
       COUNT(v.id) as votes
     FROM poll_candidates pc
     INNER JOIN candidates c ON c.id = pc.candidate_id
     LEFT JOIN votes v ON v.poll_id = pc.poll_id AND v.candidate_id = c.id
     WHERE pc.poll_id = ?
     GROUP BY c.id, c.name, c.subtitle, c.bio, c.photo_url, pc.display_order
     ORDER BY votes DESC, pc.display_order ASC, c.name ASC`,
    [pollId]
  );

  const ranking = computePollRanking(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      subtitle: r.subtitle,
      bio: r.bio,
      photoUrl: r.photo_url,
      displayOrder: Number(r.display_order ?? 0),
      votes: Number(r.votes ?? 0),
    })),
    poll.finalistsCount
  );

  return { poll, ranking };
}

export async function getHistorySummary(options: {
  page?: number;
  pageSize?: number;
  auditPage?: number;
  auditPageSize?: number;
} = {}): Promise<{
  polls: Array<{
    poll: PollSummary;
    ranking: PollRankingResult;
  }>;
  pollsPagination: PaginationMeta;
  resets: PollResetLog[];
  auditLogs: AuditLogEntry[];
  auditPagination: PaginationMeta;
  totalArchivedVotes: number;
}> {
  const db = await getDbAdapter();
  const allPolls = await listPollsWithCounts();
  const pollsPagination = buildPagination(
    options.page ?? 1,
    options.pageSize ?? 12,
    allPolls.length
  );
  const start = (pollsPagination.page - 1) * pollsPagination.pageSize;
  const pagePolls = allPolls.slice(start, start + pollsPagination.pageSize);

  const pollsWithRanking = (
    await Promise.all(pagePolls.map((p) => getPollResults(p.id)))
  ).filter((item): item is NonNullable<typeof item> => item !== null);

  const resetRows = await db.query<{
    id: string;
    poll_id: string;
    poll_title: string;
    previous_total_votes: number | string;
    snapshot_json: string;
    reset_by_admin_id: string | null;
    reset_by_name: string | null;
    reset_at: string;
    archived_count: number | string;
  }>(
    `SELECT
       r.*,
       COUNT(av.id) as archived_count
     FROM poll_resets_log r
     LEFT JOIN archived_votes av ON av.reset_log_id = r.id
     GROUP BY r.id, r.poll_id, r.poll_title, r.previous_total_votes, r.snapshot_json, r.reset_by_admin_id, r.reset_by_name, r.reset_at
     ORDER BY r.reset_at DESC
     LIMIT 50`
  );

  const resets: PollResetLog[] = resetRows.map((r) => ({
    id: r.id,
    pollId: r.poll_id,
    pollTitle: r.poll_title,
    previousTotalVotes: Number(r.previous_total_votes ?? 0),
    archivedVotesCount: Number(r.archived_count ?? 0),
    snapshotJson: r.snapshot_json,
    resetByAdminId: r.reset_by_admin_id,
    resetByName: r.reset_by_name,
    resetAt: r.reset_at,
  }));

  const archivedCountRow = await db.queryOne<{ total: number | string }>(
    "SELECT COUNT(*) as total FROM archived_votes"
  );

  const auditRes = await listAuditLogs({
    page: options.auditPage ?? 1,
    pageSize: options.auditPageSize ?? 25,
  });

  return {
    polls: pollsWithRanking,
    pollsPagination,
    resets,
    auditLogs: auditRes.items,
    auditPagination: auditRes.pagination,
    totalArchivedVotes: Number(archivedCountRow?.total ?? 0),
  };
}

// ==========================================
// Public Voting (Zero Vote Counts Exposed!)
// ==========================================

export async function getPublicPollState(
  voterCookieHash: string | null
): Promise<PublicPollState> {
  const current = await getCurrentPollRow();
  if (!current) {
    return {
      status: "NONE",
      poll: null,
      candidates: [],
      hasVoted: false,
      votedCandidateId: null,
    };
  }

  const db = await getDbAdapter();
  const candidatesRows = await db.query<{
    id: string;
    name: string;
    subtitle: string;
    bio: string;
    photo_url: string;
  }>(
    `SELECT c.id, c.name, c.subtitle, c.bio, c.photo_url
     FROM poll_candidates pc
     INNER JOIN candidates c ON c.id = pc.candidate_id
     WHERE pc.poll_id = ? AND c.is_active = 1 AND c.is_archived = 0
     ORDER BY pc.display_order ASC, c.sort_order ASC, c.name ASC`,
    [current.id]
  );

  const candidates: PublicCandidate[] = candidatesRows.map((c) => ({
    id: c.id,
    name: c.name,
    subtitle: c.subtitle,
    bio: c.bio,
    photoUrl: c.photo_url,
  }));

  let hasVoted = false;
  let votedCandidateId: string | null = null;
  if (voterCookieHash && Number(current.require_guest_code ?? 0) === 0) {
    const existingVote = await db.queryOne<{ candidate_id: string }>(
      "SELECT candidate_id FROM votes WHERE poll_id = ? AND voter_cookie_hash = ? AND guest_id IS NULL LIMIT 1",
      [current.id, voterCookieHash]
    );
    if (existingVote) {
      hasVoted = true;
      votedCandidateId = existingVote.candidate_id;
    }
  }

  return {
    status: current.status,
    poll: {
      id: current.id,
      title: current.title,
      description: current.description,
      finalistsCount: Number(current.finalists_count ?? 4),
      maxVotesPerGuest: Number(current.max_votes_per_guest ?? 1),
      requireGuestCode: Number(current.require_guest_code ?? 0) === 1,
      resultsRevealed: Number(current.results_revealed ?? 0) === 1,
      resetVersion: current.reset_version,
    },
    candidates,
    hasVoted,
    votedCandidateId,
  };
}

export type CastVoteResult =
  | { ok: true; voteId: string; createdAt: string; guestId: string | null }
  | {
      ok: false;
      code:
        | "POLL_NOT_FOUND"
        | "POLL_NOT_ACTIVE"
        | "CANDIDATE_NOT_IN_POLL"
        | "GUEST_CODE_REQUIRED"
        | "INVALID_GUEST_CODE"
        | "GUEST_CODE_REVOKED"
        | "GUEST_CODE_ALREADY_USED"
        | "ALREADY_VOTED";
      message: string;
    };

export async function castVoteAtomic(input: {
  pollId: string;
  candidateId: string;
  voterCookieHash: string;
  deviceFingerprintHash: string;
  ipHash: string;
  userAgentShort: string;
  guestCode?: string;
}): Promise<CastVoteResult> {
  const db = await getDbAdapter();
  const now = new Date().toISOString();
  const voteId = randomUUID();
  const normalizedCode = (input.guestCode || "").trim().toUpperCase();

  try {
    return await db.transaction(async (tx) => {
      const poll = await tx.queryOne<{
        id: string;
        status: PollStatus;
        require_guest_code: number;
      }>("SELECT id, status, require_guest_code FROM polls WHERE id = ?", [
        input.pollId,
      ]);

      if (!poll) {
        return {
          ok: false as const,
          code: "POLL_NOT_FOUND" as const,
          message: "La encuesta no existe.",
        };
      }

      if (poll.status !== "ACTIVE") {
        return {
          ok: false as const,
          code: "POLL_NOT_ACTIVE" as const,
          message: "La votación no está disponible en este momento.",
        };
      }

      const validCandidate = await tx.queryOne<{ ok: number }>(
        `SELECT 1 as ok
         FROM poll_candidates pc
         INNER JOIN candidates c ON c.id = pc.candidate_id
         WHERE pc.poll_id = ? AND pc.candidate_id = ? AND c.is_active = 1 AND c.is_archived = 0`,
        [input.pollId, input.candidateId]
      );

      if (!validCandidate) {
        return {
          ok: false as const,
          code: "CANDIDATE_NOT_IN_POLL" as const,
          message: "El participante seleccionado no forma parte de esta ronda.",
        };
      }

      const requiresCode = Number(poll.require_guest_code ?? 0) === 1;
      let guestId: string | null = null;

      if (requiresCode && !normalizedCode) {
        return {
          ok: false as const,
          code: "GUEST_CODE_REQUIRED" as const,
          message: "Ingresa tu código de invitado para emitir tu voto.",
        };
      }

      if (normalizedCode) {
        const selectGuestSql =
          tx.dialect === "postgres"
            ? "SELECT * FROM guests WHERE code = ? FOR UPDATE"
            : "SELECT * FROM guests WHERE code = ?";
        const guest = await tx.queryOne<GuestRow>(selectGuestSql, [
          normalizedCode,
        ]);

        if (!guest) {
          return {
            ok: false as const,
            code: "INVALID_GUEST_CODE" as const,
            message: "El código de invitado no es válido. Verifica que esté bien escrito.",
          };
        }

        if (guest.poll_id && guest.poll_id !== input.pollId) {
          return {
            ok: false as const,
            code: "INVALID_GUEST_CODE" as const,
            message: "Este código de invitado no corresponde a la votación actual.",
          };
        }

        if (guest.status === "REVOKED") {
          return {
            ok: false as const,
            code: "GUEST_CODE_REVOKED" as const,
            message: "Este código de invitado ha sido desactivado por Producción.",
          };
        }

        const existingGuestVote = await tx.queryOne<{ id: string }>(
          "SELECT id FROM votes WHERE poll_id = ? AND guest_id = ? LIMIT 1",
          [input.pollId, guest.id]
        );

        if (guest.status === "USED" || existingGuestVote) {
          return {
            ok: false as const,
            code: "GUEST_CODE_ALREADY_USED" as const,
            message: "Este código de invitado ya fue utilizado para votar.",
          };
        }

        guestId = guest.id;
      }

      const dedupKey = guestId
        ? `guest:${guestId}`
        : `cookie:${input.voterCookieHash}`;

      await tx.execute(
        `INSERT INTO votes (
           id, poll_id, candidate_id, guest_id, voter_cookie_hash,
           device_fingerprint_hash, dedup_key, ip_hash, user_agent_short, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          voteId,
          input.pollId,
          input.candidateId,
          guestId,
          input.voterCookieHash,
          input.deviceFingerprintHash,
          dedupKey,
          input.ipHash,
          input.userAgentShort,
          now,
        ]
      );

      if (guestId) {
        await tx.execute(
          "UPDATE guests SET status = 'USED', used_at = ?, vote_id = ? WHERE id = ?",
          [now, voteId, guestId]
        );
      }

      return { ok: true as const, voteId, createdAt: now, guestId };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      if (normalizedCode) {
        return {
          ok: false,
          code: "GUEST_CODE_ALREADY_USED",
          message: "Este código de invitado ya fue utilizado para votar.",
        };
      }
      return {
        ok: false,
        code: "ALREADY_VOTED",
        message: "Tu voto en esta ronda ya fue registrado anteriormente.",
      };
    }
    throw error;
  }
}

// ==========================================
// Settings
// ==========================================

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDbAdapter();
  const row = await db.queryOne<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = ?",
    [key]
  );
  return row ? row.value : null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDbAdapter();
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, now]
  );
}
