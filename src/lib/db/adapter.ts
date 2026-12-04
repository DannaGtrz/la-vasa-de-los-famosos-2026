import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { Pool, type PoolClient } from "pg";
import { withDbRetry } from "@/lib/db/retry";

export type DbDialect = "sqlite" | "postgres";

export interface DbExecutor {
  readonly dialect: DbDialect;
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  execScript(sql: string): Promise<void>;
}

export interface DbAdapter extends DbExecutor {
  readonly locationLabel: string;
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  healthCheck(): Promise<{
    ok: boolean;
    dialect: DbDialect;
    latencyMs: number;
  }>;
  getRawSqlite?(): DatabaseSync;
  close(): Promise<void>;
}

/**
 * Converts `?` positional placeholders to PostgreSQL `$1, $2, ...`
 * while skipping single-quoted SQL string literals.
 */
export function convertPlaceholdersToPg(sql: string): string {
  let out = "";
  let paramIndex = 1;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (ch === "?" && !inSingleQuote) {
      out += `$${paramIndex++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizeSqliteParams(params: unknown[]): SQLInputValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    if (
      typeof p === "string" ||
      typeof p === "number" ||
      typeof p === "bigint" ||
      p instanceof Uint8Array
    ) {
      return p;
    }
    return String(p);
  });
}

export class SqliteAdapter implements DbAdapter {
  readonly dialect: DbDialect = "sqlite";
  readonly locationLabel: string;
  private readonly db: DatabaseSync;
  private txTail: Promise<void> = Promise.resolve();

  constructor(dbPath: string) {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.locationLabel = path.basename(dbPath);

    // Hardened durability & concurrency PRAGMAs
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA busy_timeout = 10000;
      PRAGMA foreign_keys = ON;
      PRAGMA cache_size = -16000;
      PRAGMA temp_store = MEMORY;
    `);
  }

  getRawSqlite(): DatabaseSync {
    return this.db;
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...normalizeSqliteParams(params));
    return rows as unknown as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...normalizeSqliteParams(params));
    return (row as unknown as T) ?? null;
  }

  async execute(
    sql: string,
    params: unknown[] = []
  ): Promise<{ changes: number }> {
    const stmt = this.db.prepare(sql);
    const res = stmt.run(...normalizeSqliteParams(params));
    return { changes: Number(res.changes ?? 0) };
  }

  async execScript(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    // Serialize in-process async transactions on the single SQLite connection
    const prev = this.txTail;
    let release!: () => void;
    this.txTail = new Promise<void>((resolve) => {
      release = resolve;
    });

    await prev;
    try {
      return await withDbRetry(async () => {
        this.db.exec("BEGIN IMMEDIATE");
        try {
          const result = await fn(this);
          this.db.exec("COMMIT");
          return result;
        } catch (err) {
          try {
            this.db.exec("ROLLBACK");
          } catch {
            // already rolled back
          }
          throw err;
        }
      }, 5, "sqlite-tx");
    } finally {
      release();
    }
  }

  async healthCheck(): Promise<{
    ok: boolean;
    dialect: DbDialect;
    latencyMs: number;
  }> {
    const start = performance.now();
    await this.queryOne("SELECT 1 as ok");
    return {
      ok: true,
      dialect: "sqlite",
      latencyMs: Number((performance.now() - start).toFixed(2)),
    };
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PgClientExecutor implements DbExecutor {
  readonly dialect: DbDialect = "postgres";
  constructor(private readonly client: PoolClient) {}

  async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> {
    const pgSql = convertPlaceholdersToPg(sql);
    const res = await this.client.query(pgSql, params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(
    sql: string,
    params: unknown[] = []
  ): Promise<{ changes: number }> {
    const pgSql = convertPlaceholdersToPg(sql);
    const res = await this.client.query(pgSql, params);
    return { changes: res.rowCount ?? 0 };
  }

  async execScript(sql: string): Promise<void> {
    await this.client.query(sql);
  }
}

export class PostgresAdapter implements DbAdapter {
  readonly dialect: DbDialect = "postgres";
  readonly locationLabel: string;
  private readonly pool: Pool;

  constructor(connectionString: string) {
    const parsedUrl = new URL(connectionString);
    this.locationLabel = `${parsedUrl.hostname}${parsedUrl.pathname}`;

    const requireSsl =
      process.env.DATABASE_SSL === "true" ||
      parsedUrl.searchParams.get("sslmode") === "require" ||
      parsedUrl.hostname.includes("neon.tech") ||
      parsedUrl.hostname.includes("supabase.co");

    const maxConnections = Number(process.env.DATABASE_POOL_MAX || 20);

    this.pool = new Pool({
      connectionString,
      max: Number.isFinite(maxConnections) ? maxConnections : 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: requireSsl ? { rejectUnauthorized: false } : undefined,
    });
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> {
    const pgSql = convertPlaceholdersToPg(sql);
    const res = await this.pool.query(pgSql, params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(
    sql: string,
    params: unknown[] = []
  ): Promise<{ changes: number }> {
    const pgSql = convertPlaceholdersToPg(sql);
    const res = await this.pool.query(pgSql, params);
    return { changes: res.rowCount ?? 0 };
  }

  async execScript(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    return withDbRetry(async () => {
      const client = await this.pool.connect();
      const executor = new PgClientExecutor(client);
      try {
        await client.query("BEGIN");
        const result = await fn(executor);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // ignore
        }
        throw err;
      } finally {
        client.release();
      }
    }, 5, "postgres-tx");
  }

  async healthCheck(): Promise<{
    ok: boolean;
    dialect: DbDialect;
    latencyMs: number;
  }> {
    const start = performance.now();
    await this.queryOne("SELECT 1 as ok");
    return {
      ok: true,
      dialect: "postgres",
      latencyMs: Number((performance.now() - start).toFixed(2)),
    };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
