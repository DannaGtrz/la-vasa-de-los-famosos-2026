import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
  type AdminSessionPayload,
} from "@/lib/auth/edge-session";
import { findAdminById } from "@/lib/db/repositories";

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const payload = await verifySessionToken(raw);
  if (!payload) return null;

  const admin = await findAdminById(payload.adminId);
  if (!admin || admin.is_active !== 1) return null;

  return {
    adminId: admin.id,
    username: admin.username,
    displayName: admin.display_name,
    exp: payload.exp,
  };
}

export async function requireAdminSession(): Promise<AdminSessionPayload> {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  return session;
}

export async function requireApiAdminSession(): Promise<AdminSessionPayload | null> {
  return getAdminSession();
}

export async function buildAdminCookieHeader(admin: {
  id: string;
  username: string;
  display_name: string;
}): Promise<{
  name: string;
  value: string;
  options: {
    httpOnly: boolean;
    sameSite: "lax";
    path: string;
    maxAge: number;
    secure: boolean;
  };
}> {
  const token = await signSessionToken({
    adminId: admin.id,
    username: admin.username,
    displayName: admin.display_name,
  });

  return {
    name: ADMIN_SESSION_COOKIE,
    value: token,
    options: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
      secure: process.env.COOKIE_SECURE === "true",
    },
  };
}
