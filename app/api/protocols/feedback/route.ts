import { NextResponse } from "next/server";
import { z } from "zod";
import { readSession } from "@/lib/auth/session";
import { recordFeedback } from "@/lib/cases/repo";

export const runtime = "nodejs";

const Body = z.object({ query_id: z.string().uuid(), value: z.enum(["up", "down"]) });

export async function POST(req: Request) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "body_invalid" }, { status: 400 });
  const ok = await recordFeedback(session.userId, parsed.data.query_id, parsed.data.value);
  return ok ? new Response(null, { status: 204 }) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
