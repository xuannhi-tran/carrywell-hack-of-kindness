import "server-only";
import { jevMany } from "@/lib/ai/jev";
import { withTimeout } from "@/lib/ai/timeout";
import type { Candidate, Ctx, Ranked } from "../types";
import type { Reranker } from "./index";

export const RELEVANCE_QUESTION = "Does this passage contain information that helps answer the doctor's question?";

export function candidateState(question: string, c: Candidate): string {
  return `${question}\n\n${c.chunk.contextHeader}\n${c.chunk.sourceText}`;
}

/** Jev noul relevance per candidate; keeps P(yes) ≥ threshold, best first, top `keep`. */
export function jevReranker(ctx: Ctx): Reranker {
  return {
    async rank(question, cands): Promise<Ranked[]> {
      const { relevance_threshold } = ctx.cfg.jev;
      const ms = ctx.cfg.timeouts_ms.jev_rerank;
      const scores = await withTimeout(
        jevMany(cands.map((c) => ({ state: candidateState(question, c) })), RELEVANCE_QUESTION, { timeoutMs: ms }),
        ms,
        "jev_rerank",
      );
      return cands
        .map((c, i) => ({ ...c, relevance: scores[i] }))
        .filter((r) => r.relevance >= relevance_threshold)
        .sort((a, b) => b.relevance - a.relevance)
        .slice(0, ctx.cfg.retrieval.keep);
    },
  };
}
