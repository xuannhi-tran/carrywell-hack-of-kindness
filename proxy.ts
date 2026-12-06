import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, createSessionCookie, sessionCookieOptions, verifySessionToken } from "@/lib/auth/session";

// Open demo (Next.js 16 proxy, Node runtime): no access code. A browser without a valid
// session gets a signed guest cookie with a new random user id. The cookie is also put on
// the incoming request, so this very first page or API call already has a session. The
// guest's users row is created only when they first ask (lib/protocols/pipeline.ts).
export async function proxy(request: NextRequest) {
  if (await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  const token = await createSessionCookie(crypto.randomUUID());
  request.cookies.set(SESSION_COOKIE, token);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.svg|.*\\.(?:svg|png|jpg|ico|webp|woff2?|pdf)$).*)"],
};
