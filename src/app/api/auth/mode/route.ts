import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/app-mode";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ isDemoMode: isDemoMode() });
}
