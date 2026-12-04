import { NextResponse, type NextRequest } from "next/server";
import { loginSchema } from "@/lib/validation/schemas";
import {
  findAdminByUsername,
  recordAdminLogin,
  recordAuditLog,
} from "@/lib/db/repositories";
import { verifyPassword } from "@/lib/auth/password";
import { buildAdminCookieHeader } from "@/lib/auth/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-helpers";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`admin-login:${ip}`, 12, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Demasiados intentos. Espera ${limit.retryAfterSeconds}s antes de intentar nuevamente.`,
      },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const admin = await findAdminByUsername(parsed.data.username);
    if (
      !admin ||
      Number(admin.is_active ?? 1) !== 1 ||
      !verifyPassword(parsed.data.password, admin.password_hash)
    ) {
      return NextResponse.json(
        { error: "Usuario o contraseña incorrectos." },
        { status: 401 }
      );
    }

    await recordAdminLogin(admin.id);
    await recordAuditLog({
      adminId: admin.id,
      actorUsername: admin.username,
      actorName: admin.display_name,
      action: "LOGIN",
      entityType: "admin",
      entityId: admin.id,
      details: { role: admin.role },
    });

    const cookieCfg = await buildAdminCookieHeader(admin);
    const response = NextResponse.json({
      ok: true,
      admin: {
        id: admin.id,
        username: admin.username,
        displayName: admin.display_name,
        role: admin.role,
      },
    });
    response.cookies.set(cookieCfg.name, cookieCfg.value, cookieCfg.options);
    return response;
  } catch (error) {
    logError("auth-login", "Login failed", { error });
    return NextResponse.json(
      { error: "Error al procesar el inicio de sesión." },
      { status: 500 }
    );
  }
}
