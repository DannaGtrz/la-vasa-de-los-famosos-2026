export type LogLevel = "info" | "warn" | "error";

interface LogPayload {
  level: LogLevel;
  scope: string;
  message: string;
  at: string;
  meta?: Record<string, unknown>;
}

const SENSITIVE_KEYS = new Set([
  "password",
  "password_hash",
  "passwordHash",
  "secret",
  "auth_secret",
  "database_url",
  "databaseUrl",
  "token",
  "cookie",
]);

function sanitizeMeta(
  meta?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      clean[k] = "[REDACTED]";
    } else if (v instanceof Error) {
      clean[k] = { name: v.name, message: v.message };
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

function writeLog(
  level: LogLevel,
  scope: string,
  message: string,
  meta?: Record<string, unknown>
) {
  const payload: LogPayload = {
    level,
    scope,
    message,
    at: new Date().toISOString(),
    meta: sanitizeMeta(meta),
  };

  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else if (process.env.VASADA_VERBOSE_LOGS === "true") {
    console.log(line);
  }
}

export function logInfo(
  scope: string,
  message: string,
  meta?: Record<string, unknown>
) {
  writeLog("info", scope, message, meta);
}

export function logWarn(
  scope: string,
  message: string,
  meta?: Record<string, unknown>
) {
  writeLog("warn", scope, message, meta);
}

export function logError(
  scope: string,
  message: string,
  meta?: Record<string, unknown>
) {
  writeLog("error", scope, message, meta);
}
