import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

// Demo passcode gate (Next.js 16 proxy, Node runtime). Everything except the
// passcode page, its API and static assets needs a valid signed session cookie.
const PUBLIC_PATHS = ["/passcode", "/api/auth/"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p))) return NextResponse.next();

  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (session) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/passcode", request.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.svg|.*\\.(?:svg|png|jpg|ico|webp|woff2?|pdf)$).*)"],
};
