import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readSession } from "@/lib/auth/session";
import { versionFile } from "@/lib/cases/repo";
import { env } from "@/lib/config/env";

export const runtime = "nodejs";

const BUCKET = "protocols";
const SIGNED_URL_S = 600;
const IMMUTABLE = "private, max-age=31536000, immutable";

/** A protocol version's PDF. Files are immutable per version id (spec §8.13). */
export async function GET(req: Request, { params }: { params: Promise<{ versionId: string }> }) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const { versionId } = await params;
  const key = z.string().uuid().safeParse(versionId).success ? await versionFile(versionId) : null;
  if (!key) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const e = env();
  if (e.STORAGE_MODE === "supabase") {
    if (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: "storage_not_configured" }, { status: 500 });
    }
    const supabase = createClient(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(key, SIGNED_URL_S);
    if (error || !data) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "cache-control": "private, max-age=300" } });
  }

  const root = path.join(process.cwd(), ".storage");
  const file = path.resolve(root, key);
  if (!file.startsWith(root + path.sep)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  try {
    const bytes = await readFile(file);
    return new Response(new Uint8Array(bytes), { headers: { "content-type": "application/pdf", "cache-control": IMMUTABLE } });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
