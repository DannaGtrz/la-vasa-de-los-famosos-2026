import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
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

async function main() {
  const backupsDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(backupsDir, { recursive: true });

  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .replace("T", "_")
    .slice(0, 19);

  const dbUrl = process.env.DATABASE_URL?.trim();
  const isPg =
    dbUrl && (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://"));

  if (isPg) {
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
    const tables = [
      "admins",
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
    try {
      const client = await pool.connect();
      try {
        await client.query("BEGIN TRANSACTION READ ONLY");
        const snapshot = {};
        for (const t of tables) {
          snapshot[t] = (await client.query(`SELECT * FROM ${t}`)).rows;
        }
        await client.query("COMMIT");

        const filename = `vasa-pg-${stamp}.backup.json`;
        const target = path.join(backupsDir, filename);
        const content = JSON.stringify(
          {
            version: "1.0",
            dialect: "postgres",
            createdAt: new Date().toISOString(),
            tables: snapshot,
          },
          null,
          2
        );
        fs.writeFileSync(target, content, "utf8");
        const sha256 = createHash("sha256").update(content).digest("hex");
        fs.writeFileSync(
          `${target}.sha256`,
          `${sha256}  ${filename}\n`,
          "utf8"
        );
        console.log(`✓ Respaldo PostgreSQL creado: backups/${filename}`);
        console.log(`  SHA-256: ${sha256}`);
      } finally {
        client.release();
      }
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
  const sourcePath = path.resolve(process.cwd(), "data", dbFile);
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`No se encontró la base de datos origen: ${sourcePath}`);
  }

  const baseName = dbFile.replace(/\.db$/i, "");
  const filename = `${baseName}-backup-${stamp}.db`;
  const targetPath = path.join(backupsDir, filename);

  const db = new DatabaseSync(sourcePath);
  try {
    db.exec("PRAGMA busy_timeout = 10000;");
    const escaped = targetPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
  } finally {
    db.close();
  }

  const bytes = fs.readFileSync(targetPath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const meta = {
    filename,
    sourceDb: dbFile,
    dialect: "sqlite",
    sizeBytes: bytes.length,
    sha256,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(`${targetPath}.json`, JSON.stringify(meta, null, 2), "utf8");

  console.log(`✓ Respaldo SQLite en caliente creado: backups/${filename}`);
  console.log(`  Tamaño : ${bytes.length} bytes`);
  console.log(`  SHA-256: ${sha256}`);
}

main().catch((err) => {
  console.error("Error al crear respaldo:", err);
  process.exit(1);
});
