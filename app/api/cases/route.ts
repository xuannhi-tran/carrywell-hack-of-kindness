import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/session";
import { deleteAllCases, listCases } from "@/lib/cases/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  return NextResponse.json({ cases: await listCases(session.userId) });
}

export async function DELETE(req: Request) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  await deleteAllCases(session.userId);
  return new Response(null, { status: 204 });
}
