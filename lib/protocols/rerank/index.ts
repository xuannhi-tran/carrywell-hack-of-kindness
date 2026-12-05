import "server-only";
import { log } from "@/lib/log";
import type { Candidate, Ctx, Ranked } from "../types";
import { jevReranker } from "./jev";
import { llmReranker } from "./llm";

export interface Reranker {
  rank(question: string, cands: Candidate[]): Promise<Ranked[]>;
}

export type RerankUsed = "jev" | "llm" | "rrf";

/** Jev first; gpt-5-mini if Jev fails; plain RRF order if both fail (spec §8.4, §8.10). */
export async function rerankWithFallback(
  question: string,
  cands: Candidate[],
  ctx: Ctx,
): Promise<{ ranked: Ranked[]; used: RerankUsed }> {
  if (cands.length === 0) return { ranked: [], used: "jev" };
  try {
    return { ranked: await ctx.trace("jev_rerank", "chain", () => jevReranker(ctx).rank(question, cands))(), used: "jev" };
  } catch (err) {
    log.warn("jev_rerank_failed", { reason: err instanceof Error ? err.name : "unknown" });
  }
  try {
    return { ranked: await ctx.trace("llm_rerank", "llm", () => llmReranker(ctx).rank(question, cands))(), used: "llm" };
  } catch (err) {
    log.warn("llm_rerank_failed", { reason: err instanceof Error ? err.name : "unknown" });
  }
  const ranked = cands.slice(0, ctx.cfg.retrieval.keep).map((c) => ({ ...c, relevance: c.rrfScore }));
  return { ranked, used: "rrf" };
}
