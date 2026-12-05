// Test helpers: an OpenAI Responses API reply body, and a pipeline Ctx that records events.
import { getConfig } from "@/lib/config/config";
import type { Ctx, PipelineEvent, Tracer } from "@/lib/protocols/types";

export const RESPONSES_URL = "https://api.openai.com/v1/responses";

export function responsesBody(output: unknown) {
  return {
    id: "resp_test",
    object: "response",
    created_at: 0,
    status: "completed",
    model: "gpt-5-mini",
    output: [
      {
        id: "msg_test",
        type: "message",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: typeof output === "string" ? output : JSON.stringify(output), annotations: [] }],
      },
    ],
    usage: { input_tokens: 1, output_tokens: 1, total_tokens: 1 },
  };
}

const identityTracer: Tracer = (_name, _runType, fn) => fn;

export function testCtx(): Ctx & { events: PipelineEvent[] } {
  const events: PipelineEvent[] = [];
  return {
    cfg: getConfig(),
    events,
    async emit(e) {
      events.push(e);
    },
    trace: identityTracer,
    now: () => new Date("2026-12-05T03:00:00Z"),
  };
}

/** A streamed Responses API reply: reasoning summary deltas, then output text deltas split into pieces. */
export function responsesStream(opts: { reasoning?: string[]; output: string; chunkSize?: number }): Response {
  const events: { type: string; [k: string]: unknown }[] = [];
  let seq = 0;
  for (const delta of opts.reasoning ?? []) {
    events.push({ type: "response.reasoning_summary_text.delta", item_id: "rs_1", output_index: 0, summary_index: 0, delta, sequence_number: seq++ });
  }
  const size = opts.chunkSize ?? 7;
  for (let i = 0; i < opts.output.length; i += size) {
    events.push({ type: "response.output_text.delta", item_id: "msg_1", output_index: 1, content_index: 0, delta: opts.output.slice(i, i + size), logprobs: [], sequence_number: seq++ });
  }
  events.push({ type: "response.completed", response: responsesBody(opts.output), sequence_number: seq++ });
  const body = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}
