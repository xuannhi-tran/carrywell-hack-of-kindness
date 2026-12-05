import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { SESSION_COOKIE, clientIp, createSessionCookie, sessionCookieOptions } from "@/lib/auth/session";
import { appConfig } from "@/lib/config/config";
import { env } from "@/lib/config/env";
import { sql } from "@/lib/db/client";
import { DEMO_USER_NAME } from "@/lib/db/schema";
import { hitRateLimit, peekRateLimit } from "@/lib/http/rateLimit";

export const runtime = "nodejs";

const Body = z.object({ passcode: z.string().min(1).max(200) });

function sameSecret(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "passcode_invalid" }, { status: 400 });

  // Only wrong attempts count towards the limit, so a correct passcode is never locked out by its own use.
  const { max, window_s } = appConfig().limits.passcode;
  const key = `passcode:${clientIp(req)}`;
  const current = await peekRateLimit(key, max, window_s);
  if (!current.ok) {
    return NextResponse.json({ error: "rate_limited", retry_after_s: current.retryAfterS }, { status: 429 });
  }

  if (!sameSecret(parsed.data.passcode, env().DEMO_PASSCODE)) {
    await hitRateLimit(key, max, window_s);
    return NextResponse.json({ error: "wrong_passcode" }, { status: 401 });
  }

  const [user] = await sql<{ id: string }[]>`
    select id from users where display_name = ${DEMO_USER_NAME} order by created_at limit 1`;
  if (!user) return NextResponse.json({ error: "not_seeded" }, { status: 500 });

  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(SESSION_COOKIE, await createSessionCookie(user.id), sessionCookieOptions());
  return res;
}
