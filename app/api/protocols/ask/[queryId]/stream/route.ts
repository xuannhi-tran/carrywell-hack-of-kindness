import { NextResponse } from "next/server";
import { z } from "zod";
import { readSession } from "@/lib/auth/session";
import { queryBelongsTo } from "@/lib/http/idempotency";
import { SSE_HEADERS, sseChunk, tailEvents } from "@/lib/http/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Resume: replays events after Last-Event-ID, then follows the live query until `done`. */
export async function GET(req: Request, { params }: { params: Promise<{ queryId: string }> }) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const { queryId } = await params;
  if (!z.string().uuid().safeParse(queryId).success || !(await queryBelongsTo(queryId, session.userId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const raw = req.headers.get("last-event-id") ?? new URL(req.url).searchParams.get("last_event_id") ?? "0";
  const afterSeq = Math.max(0, Number.parseInt(raw, 10) || 0);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      void tailEvents(queryId, afterSeq, (seq, type, data) => {
        if (!open) return;
        try {
          controller.enqueue(sseChunk(seq, type, data));
        } catch {
          open = false;
        }
      }).finally(() => {
        if (open) controller.close();
      });
    },
  });
  return new Response(stream, { headers: SSE_HEADERS });
}
