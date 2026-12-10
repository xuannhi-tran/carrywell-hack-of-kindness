import "server-only";
import { JevUnavailableError, jevMany } from "@/lib/ai/jev";
import { TimeoutError, withTimeout } from "@/lib/ai/timeout";
import { log } from "@/lib/log";
import type { PickedSection } from "../retrieve";
import type { Ctx, Ranked } from "../types";

// Relevance check on whole sections (spec 2026-12-11 §5.4): Jev, the one non-OpenAI model, checks
// the picker's choices. If Jev is down, the picker's order is trusted; a gpt-5-mini rerank would be
// the same model checking itself.

export const RELEVANCE_QUESTION = "Does this passage contain information that helps answer the doctor's question?";

export type RerankUsed = "jev" | "order";

export function sectionState(question: string, s: PickedSection): string {
  const c = s.chunks[0];
  return `${question}\n\n${c.title} v${c.version} › ${c.sectionHeading}\n${s.chunks.map((x) => x.sourceText).join("\n")}`;
}

function toRanked(kept: { s: PickedSection; relevance: number | null }[]): Ranked[] {
  return kept.flatMap(({ s, relevance }, sectionRank) => s.chunks.map((chunk) => ({ chunk, sectionRank, relevance })));
}

/** Keeps sections Jev scores at or above the threshold, best first; `ranked` lists their chunks. */
export async function rerankSections(
  question: string,
  sections: PickedSection[],
  ctx: Ctx,
): Promise<{ ranked: Ranked[]; kept: PickedSection[]; used: RerankUsed }> {
  if (sections.length === 0) return { ranked: [], kept: [], used: "jev" };
  const ms = ctx.cfg.timeouts_ms.jev_rerank;
  try {
    const scores = await ctx.trace("jev_rerank", "chain", () =>
      withTimeout(jevMany(sections.map((s) => ({ state: sectionState(question, s) })), RELEVANCE_QUESTION, { timeoutMs: ms }), ms, "jev_rerank"),
    )();
    const kept = sections
      .map((s, i) => ({ s, relevance: scores[i] }))
      .filter((k) => k.relevance >= ctx.cfg.jev.relevance_threshold)
      .sort((a, b) => b.relevance - a.relevance);
    return { ranked: toRanked(kept), kept: kept.map((k) => k.s), used: "jev" };
  } catch (err) {
    if (!(err instanceof JevUnavailableError || err instanceof TimeoutError)) throw err;
    log.warn("jev_rerank_failed", { reason: err.name });
    return { ranked: toRanked(sections.map((s) => ({ s, relevance: null }))), kept: sections, used: "order" };
  }
}
