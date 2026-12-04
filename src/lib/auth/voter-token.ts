import { createHmac, createHash, randomUUID, timingSafeEqual } from "node:crypto";

export const VOTER_COOKIE_NAME = "vasada_voter_token";
export const VOTER_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function getSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    "vasada-2026-fallback-secret-change-in-env-9b111e-d4af37"
  );
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createSignedVoterToken(): string {
  const rawId = randomUUID();
  const sig = createHmac("sha256", getSecret())
    .update(rawId)
    .digest("hex")
    .slice(0, 32);
  return `${rawId}.${sig}`;
}

export function verifySignedVoterToken(
  cookieValue: string | undefined | null
): string | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 2) return null;
  const [rawId, sig] = parts;
  if (!rawId || !sig || sig.length !== 32) return null;

  const expected = createHmac("sha256", getSecret())
    .update(rawId)
    .digest("hex")
    .slice(0, 32);

  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length) return null;
  if (!timingSafeEqual(bufA, bufB)) return null;

  return rawId;
}
