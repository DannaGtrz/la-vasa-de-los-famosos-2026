export const DEFAULT_PUBLIC_SITE_URL =
  "https://la-vasa-de-los-famosos-2026.netlify.app";

export function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local")
  ) {
    return true;
  }

  // RFC1918 private network ranges (LAN Wi-Fi IPs)
  if (
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(lower) ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(lower) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(lower)
  ) {
    return true;
  }

  return false;
}

function normalizePublicUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (isLocalHostname(parsed.hostname)) {
      return null;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function resolvePublicSiteBaseUrl(): string {
  const configured = normalizePublicUrl(process.env.NEXT_PUBLIC_SITE_URL);
  if (configured) {
    return configured;
  }

  if (typeof window !== "undefined") {
    const current = normalizePublicUrl(window.location.origin);
    if (current) {
      return current;
    }
  }

  return DEFAULT_PUBLIC_SITE_URL;
}

export function getPublicVoteUrl(): string {
  return `${resolvePublicSiteBaseUrl()}/votar`;
}
