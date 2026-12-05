// Demo session: a passcode exchanged for a signed cookie (SEC-3). Used by proxy.ts
// and route handlers, so it reads SESSION_SECRET directly rather than via env().
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "cw_session";
export const SESSION_TTL_S = 12 * 60 * 60;

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode(s);
}

export async function createSessionCookie(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_S}s`)
    .sign(secret());
}

export async function verifySessionToken(token: string | undefined): Promise<{ userId: string } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return payload.sub ? { userId: payload.sub } : null;
  } catch {
    return null;
  }
}

function cookieValue(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export function readSession(req: Request): Promise<{ userId: string } | null> {
  return verifySessionToken(cookieValue(req.headers.get("cookie"), SESSION_COOKIE));
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_S,
  };
}

/** Client IP as seen by the platform (Vercel sets these; local dev may not). */
export function clientIp(req: Request): string {
  const h = req.headers;
  const forwarded = h.get("x-vercel-forwarded-for") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "local";
}
