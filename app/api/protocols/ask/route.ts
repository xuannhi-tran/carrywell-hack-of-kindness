import { after, NextResponse } from "next/server";
import { z } from "zod";
import { readSession } from "@/lib/auth/session";
import { appConfig } from "@/lib/config/config";
import { findQueryByRequestId, isDuplicateRequest } from "@/lib/http/idempotency";
import { SSE_HEADERS, sseChunk, tailEvents } from "@/lib/http/sse";
import { log } from "@/lib/log";
import { CapExceededError, overCap } from "@/lib/protocols/cap";
import { runAsk } from "@/lib/protocols/pipeline";
import { POPULATIONS } from "@/lib/protocols/types";
import { flushTraces } from "@/lib/tracing/langsmith";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function bodySchema(maxChars: number) {
  return z.object({
    client_request_id: z.string().uuid(),
    session_id: z.string().uuid().optional(),
    question: z.string().trim().min(1).max(maxChars),
    clarification: z.object({ term: z.string().min(1).max(40), choice: z.string().min(1).max(120) }).optional(),
    override: z
      .object({
        term: z.string().max(40).optional(),
        choice: z.string().max(120).optional(),
        population: z.enum(POPULATIONS).optional(),
      })
      .optional(),
    refines_query_id: z.string().uuid().optional(),
  });
}

/** `after()` keeps the function alive for the pipeline and trace flush; it only exists inside a request. */
function safeAfter(task: () => Promise<unknown>): void {
  try {
    after(task);
  } catch {
    void task();
  }
}

export async function POST(req: Request) {
  const session = await readSession(req);
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const parsed = bodySchema(appConfig().limits.question_max_chars).safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const questionBad = parsed.error.issues.some((i) => i.path[0] === "question");
    return NextResponse.json({ error: questionBad ? "question_invalid" : "body_invalid" }, { status: 400 });
  }
  const b = parsed.data;

  // Open-demo cost guard, before any model call. A resend of a question already recorded
  // (same client_request_id, e.g. after a dropped connection) is not a new question.
  const limits = appConfig().limits;
  if (!(await findQueryByRequestId(b.client_request_id, session.userId))) {
    const cap = await overCap(session.userId, { perVisitorHour: limits.questions_per_visitor_per_hour, perSiteDay: limits.questions_per_site_per_day });
    if (cap) return NextResponse.json({ error: `rate_limited_${cap}` }, { status: 429 });
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const send = (seq: number, type: string, data: unknown) => {
        if (!open) return;
        try {
          controller.enqueue(sseChunk(seq, type, data));
        } catch {
          open = false; // client went away; the pipeline keeps running and storing events
        }
      };
      const close = () => {
        if (!open) return;
        open = false;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      const work = (async () => {
        const existing = await findQueryByRequestId(b.client_request_id, session.userId);
        if (existing) return tailEvents(existing.queryId, 0, send);
        try {
          await runAsk(
            {
              clientRequestId: b.client_request_id,
              sessionId: b.session_id,
              question: b.question,
              clarification: b.clarification,
              override: b.override,
              refinesQueryId: b.refines_query_id,
            },
            { userId: session.userId, emit: (e, seq) => send(seq, e.type, e.data) },
          );
        } catch (err) {
          // Lost the race for the last slot under the cap: nothing was recorded, so say so in the stream.
          if (err instanceof CapExceededError) return send(1, "rate_limited", { scope: err.scope });
          if (!isDuplicateRequest(err)) throw err;
          const winner = await findQueryByRequestId(b.client_request_id, session.userId);
          if (winner) await tailEvents(winner.queryId, 0, send);
        }
      })()
        .catch((err) => log.error("ask_route_error", { reason: err instanceof Error ? err.message : "unknown" }))
        .finally(close);

      safeAfter(async () => {
        await work;
        await flushTraces();
      });
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
