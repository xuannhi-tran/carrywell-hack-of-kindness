import { NextResponse } from "next/server";
import { z } from "zod";
import { readSession } from "@/lib/auth/session";
import { deleteCase, getCase } from "@/lib/cases/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
const isUuid = (s: string) => z.string().uuid().safeParse(s).success;

export async function GET(req: Request, { params }: Params) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const c = isUuid(id) ? await getCase(session.userId, id) : null;
  return c ? NextResponse.json(c) : NextResponse.json({ error: "not_found" }, { status: 404 });
}

export async function DELETE(req: Request, { params }: Params) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const ok = isUuid(id) && (await deleteCase(session.userId, id));
  return ok ? new Response(null, { status: 204 }) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
