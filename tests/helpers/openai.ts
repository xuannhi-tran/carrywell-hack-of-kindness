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
