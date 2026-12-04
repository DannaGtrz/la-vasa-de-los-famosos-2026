import os from "node:os";
import type { NextRequest } from "next/server";
import { getSetting } from "@/lib/db/repositories";

export function getClientIp(request: NextRequest | Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function getShortUserAgent(request: NextRequest | Request): string {
  const ua = request.headers.get("user-agent") || "unknown";
  return ua.slice(0, 140);
}

export function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const addresses: string[] = [];
  for (const iface of Object.values(nets)) {
    if (!iface) continue;
    for (const info of iface) {
      if (info.family === "IPv4" && !info.internal) {
        addresses.push(info.address);
      }
    }
  }
  return Array.from(new Set(addresses));
}

export async function resolvePublicBaseUrl(
  request: NextRequest
): Promise<string> {
  const saved = await getSetting("public_base_url");
  if (saved && saved.trim().length > 0) {
    return saved.trim().replace(/\/+$/, "");
  }

  const proto =
    request.headers.get("x-forwarded-proto") ||
    request.nextUrl.protocol.replace(":", "") ||
    "http";
  const host =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.host;

  // If Producción opened the panel via localhost/127.0.0.1, automatically
  // substitute the machine's LAN IP so mobile phones can scan the QR over Wi-Fi.
  const [hostname, port] = host.split(":");
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    const lanIps = getLanIpv4Addresses();
    if (lanIps.length > 0) {
      const targetHost = port ? `${lanIps[0]}:${port}` : lanIps[0];
      return `${proto}://${targetHost}`.replace(/\/+$/, "");
    }
  }

  return `${proto}://${host}`.replace(/\/+$/, "");
}
