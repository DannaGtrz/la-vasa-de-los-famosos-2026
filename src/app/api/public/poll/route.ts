import { NextResponse, type NextRequest } from "next/server";
import { getPublicPollState } from "@/lib/db/repositories";
import {
  sha256Hex,
  verifySignedVoterToken,
  VOTER_COOKIE_NAME,
} from "@/lib/auth/voter-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const rawCookie = request.cookies.get(VOTER_COOKIE_NAME)?.value;
  const verifiedTokenId = verifySignedVoterToken(rawCookie);
  const voterCookieHash = verifiedTokenId ? sha256Hex(verifiedTokenId) : null;

  const state = await getPublicPollState(voterCookieHash);
  return NextResponse.json(state, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
