import "server-only";
import { z } from "zod";
import { asRetryable, openai, responseText } from "@/lib/ai/openai";
import { retryOnce, withTimeout } from "@/lib/ai/timeout";
import { loadPrompt } from "@/lib/config/config";
import { log } from "@/lib/log";
import type { Ctx, Ranked } from "../types";
import type { Reranker } from "./index";

// Fallback reranker (spec §8.4): one batched gpt-5-mini call, scores 0–3, keep ≥ 2.
const KEEP_MIN_SCORE = 2;
const MAX_SCORE = 3;

const Scores = z.object({
  scores: z.array(z.object({ id: z.string(), score: z.number().int().min(0).max(MAX_SCORE), reason: z.string() })),
});

const JSON_SCHEMA = {
  type: "object",
  properties: {
    scores: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, score: { type: "integer", enum: [0, 1, 2, 3] }, reason: { type: "string" } },
        required: ["id", "score", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["scores"],
  additionalProperties: false,
};

export function llmReranker(ctx: Ctx): Reranker {
  return {
    async rank(question, cands): Promise<Ranked[]> {
      const ms = ctx.cfg.timeouts_ms.llm_rerank;
      const passages = cands.map((c, i) => ({ id: `p${i + 1}`, text: `${c.chunk.contextHeader}\n${c.chunk.sourceText}` }));
      const res = await withTimeout(
        retryOnce(() =>
          asRetryable(() =>
            openai().responses.create(
              {
                model: ctx.cfg.models.small,
                reasoning: { effort: ctx.cfg.models.small_effort },
                instructions: loadPrompt("rerank-fallback"),
                input: JSON.stringify({ question, passages }),
                text: { format: { type: "json_schema", name: "rerank", schema: JSON_SCHEMA, strict: true } },
              },
              { signal: AbortSignal.timeout(ms) },
            ),
          ),
        ),
        ms,
        "llm_rerank",
      );
      const { scores } = Scores.parse(JSON.parse(responseText(res)));
      log.info("llm_rerank_reasons", { reasons: scores.map((s) => `${s.id}:${s.score}:${s.reason}`) });
      const byId = new Map(scores.map((s) => [s.id, s.score]));
      return cands
        .map((c, i) => ({ ...c, relevance: (byId.get(`p${i + 1}`) ?? 0) / MAX_SCORE }))
        .filter((r) => r.relevance * MAX_SCORE >= KEEP_MIN_SCORE)
        .sort((a, b) => b.relevance - a.relevance)
        .slice(0, ctx.cfg.retrieval.keep);
    },
  };
}
