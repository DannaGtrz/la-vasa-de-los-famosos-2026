import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const argFile = process.argv[2];
if (!argFile) {
  console.error("Uso: npm run db:restore -- backups/<archivo.db>");
  process.exit(1);
}

const backupPath = path.resolve(process.cwd(), argFile);
if (!fs.existsSync(backupPath)) {
  console.error("Archivo de respaldo no encontrado:", backupPath);
  process.exit(1);
}

const metaPath = `${backupPath}.json`;
const bytes = fs.readFileSync(backupPath);
const actualHash = createHash("sha256").update(bytes).digest("hex");

if (fs.existsSync(metaPath)) {
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  if (meta.sha256 && meta.sha256 !== actualHash) {
    console.error("ERROR DE INTEGRIDAD: El hash SHA-256 no coincide.");
    console.error("Esperado:", meta.sha256);
    console.error("Actual  :", actualHash);
    process.exit(1);
  }
  console.log("✓ Integridad SHA-256 verificada:", actualHash);
}

// Verify SQLite integrity before replacing target
const checkDb = new DatabaseSync(backupPath, { readOnly: true });
try {
  const integrity = checkDb.prepare("PRAGMA integrity_check").get();
  const status = Object.values(integrity)[0];
  if (status !== "ok") {
    throw new Error(`El archivo de respaldo falló integrity_check: ${status}`);
  }
  console.log("✓ Verificación SQLite integrity_check: ok");
} finally {
  checkDb.close();
}

const targetFile = process.env.VASADA_DB_PATH
  ? path.basename(process.env.VASADA_DB_PATH)
  : process.env.VASADA_MODE === "demo"
    ? "vasada-demo.db"
    : "vasada.db";
const targetPath = path.resolve(process.cwd(), "data", targetFile);
fs.mkdirSync(path.dirname(targetPath), { recursive: true });

// Safety pre-restore snapshot if target exists
if (fs.existsSync(targetPath)) {
  const backupsDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(backupsDir, { recursive: true });
  const safetyName = `pre-restore-${Date.now()}-${targetFile}`;
  const safetyPath = path.join(backupsDir, safetyName);
  const curDb = new DatabaseSync(targetPath);
  try {
    curDb.exec(`VACUUM INTO '${safetyPath.replace(/'/g, "''")}'`);
    console.log("✓ Respaldo preventivo previo creado en:", `backups/${safetyName}`);
  } finally {
    curDb.close();
  }
}

// Remove stale WAL/SHM before copying clean vacuumed backup
for (const suffix of ["-wal", "-shm"]) {
  const p = `${targetPath}${suffix}`;
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

fs.copyFileSync(backupPath, targetPath);
console.log(`✓ Base de datos restaurada correctamente en data/${targetFile}`);
console.log("  Reinicia el servidor Next.js si estaba en ejecución.");
