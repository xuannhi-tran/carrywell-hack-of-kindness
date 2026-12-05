import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/session";
import { searchProtocols } from "@/lib/cases/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_Q = 100;

/** Title search for the Ctrl+K quick switcher. */
export async function GET(req: Request) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, MAX_Q);
  if (!q) return NextResponse.json({ results: [] });
  return NextResponse.json({ results: await searchProtocols(q) });
}
