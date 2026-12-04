import { NextResponse, type NextRequest } from "next/server";
import { voteSchema } from "@/lib/validation/schemas";
import { castVoteAtomic } from "@/lib/db/repositories";
import {
  createSignedVoterToken,
  sha256Hex,
  verifySignedVoterToken,
  VOTER_COOKIE_NAME,
  VOTER_COOKIE_MAX_AGE,
} from "@/lib/auth/voter-token";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp, getShortUserAgent } from "@/lib/request-helpers";
import { getRealtimeBus } from "@/lib/realtime/bus";
import { logError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const uaShort = getShortUserAgent(request);
  const ipHash = sha256Hex(ip);

  // Generous venue-wide Wi-Fi limit (supports 500–1,000+ simultaneous guests behind one router)
  const ipMaxPerMin = Number(process.env.RATE_LIMIT_VOTE_IP_PER_MIN || 2500);
  const ipBurst = checkRateLimit(
    `vote-ip:${ipHash}`,
    Number.isFinite(ipMaxPerMin) ? ipMaxPerMin : 2500,
    60_000
  );
  if (!ipBurst.allowed) {
    return NextResponse.json(
      {
        code: "RATE_LIMITED",
        error: "Demasiadas solicitudes en este momento. Intenta en unos segundos.",
      },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = voteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: parsed.error.issues[0]?.message || "Datos de voto inválidos.",
        },
        { status: 400 }
      );
    }

    const { pollId, candidateId, deviceFingerprint, guestCode } = parsed.data;
    const deviceFingerprintHash = sha256Hex(`${pollId}:${deviceFingerprint}`);
    const normalizedGuestCode = (guestCode || "").trim().toUpperCase();

    // Per-device or per-guest-code rate limit to deter scripted abuse
    const devMaxPerMin = Number(
      process.env.RATE_LIMIT_VOTE_DEVICE_PER_MIN || 15
    );
    const rateKey = normalizedGuestCode
      ? `vote-code:${pollId}:${normalizedGuestCode}`
      : `vote-dev:${deviceFingerprintHash}`;
    const deviceLimit = checkRateLimit(
      rateKey,
      Number.isFinite(devMaxPerMin) ? devMaxPerMin : 15,
      60_000
    );
    if (!deviceLimit.allowed) {
      return NextResponse.json(
        {
          code: "RATE_LIMITED",
          error: "Espera unos segundos antes de volver a intentarlo.",
        },
        { status: 429 }
      );
    }

    const existingCookie = request.cookies.get(VOTER_COOKIE_NAME)?.value;
    let tokenId = verifySignedVoterToken(existingCookie);
    let cookieToSet: string | null = null;

    if (!tokenId) {
      cookieToSet = createSignedVoterToken();
      tokenId = verifySignedVoterToken(cookieToSet)!;
    }

    const voterCookieHash = sha256Hex(tokenId);
    const result = await castVoteAtomic({
      pollId,
      candidateId,
      voterCookieHash,
      deviceFingerprintHash,
      ipHash,
      userAgentShort: uaShort,
      guestCode: normalizedGuestCode,
    });

    if (!result.ok) {
      const status =
        result.code === "CANDIDATE_NOT_IN_POLL" ||
        result.code === "GUEST_CODE_REQUIRED" ||
        result.code === "INVALID_GUEST_CODE"
          ? 400
          : result.code === "GUEST_CODE_REVOKED"
            ? 403
            : result.code === "POLL_NOT_FOUND"
              ? 404
              : 409;

      const errRes = NextResponse.json(
        {
          code: result.code,
          error: result.message,
        },
        { status }
      );
      if (cookieToSet) {
        errRes.cookies.set(VOTER_COOKIE_NAME, cookieToSet, {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          maxAge: VOTER_COOKIE_MAX_AGE,
          secure: process.env.COOKIE_SECURE === "true",
        });
      }
      return errRes;
    }

    getRealtimeBus().emitEvent("admin:results-updated", {
      pollId,
      reason: "vote-cast",
      at: result.createdAt,
    });

    const response = NextResponse.json(
      {
        ok: true,
        voteId: result.voteId,
        votedCandidateId: candidateId,
        votedAt: result.createdAt,
      },
      { status: 201 }
    );

    if (cookieToSet) {
      response.cookies.set(VOTER_COOKIE_NAME, cookieToSet, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: VOTER_COOKIE_MAX_AGE,
        secure: process.env.COOKIE_SECURE === "true",
      });
    }

    return response;
  } catch (error) {
    logError("public-vote", "Unexpected error casting vote", { error });
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "No se pudo registrar tu voto." },
      { status: 500 }
    );
  }
}
