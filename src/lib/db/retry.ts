import { logWarn } from "@/lib/logger";

export function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string };
  const code = String(err.code || "").toUpperCase();
  const message = String(err.message || "").toUpperCase();

  // PostgreSQL serialization / deadlock / connection hiccups
  if (code === "40001" || code === "40P01" || code === "53300") {
    return true;
  }

  // SQLite busy / locked
  if (
    code === "SQLITE_BUSY" ||
    code === "SQLITE_LOCKED" ||
    message.includes("SQLITE_BUSY") ||
    message.includes("DATABASE IS LOCKED") ||
    message.includes("DATABASE TABLE IS LOCKED")
  ) {
    return true;
  }

  return false;
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string };
  const code = String(err.code || "");
  const message = String(err.message || "");
  return (
    code === "23505" ||
    code === "SQLITE_CONSTRAINT_UNIQUE" ||
    message.includes("UNIQUE constraint failed") ||
    message.includes("duplicate key value violates unique constraint") ||
    message.includes("SQLITE_CONSTRAINT")
  );
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 5,
  scope = "db"
): Promise<T> {
  let attempt = 0;
  while (true) {
    attempt++;
    try {
      return await operation();
    } catch (error) {
      if (!isTransientDbError(error) || attempt >= maxAttempts) {
        throw error;
      }
      const baseDelay = Math.min(25 * Math.pow(2, attempt - 1), 400);
      const jitter = Math.floor(Math.random() * 25);
      logWarn(scope, "Transient DB contention detected, retrying transaction", {
        attempt,
        maxAttempts,
        delayMs: baseDelay + jitter,
      });
      await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
    }
  }
}
