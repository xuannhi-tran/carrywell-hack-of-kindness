import "server-only";
import { asRetryable, openai, responseText } from "@/lib/ai/openai";
import { retryOnce, withTimeout } from "@/lib/ai/timeout";
import { loadPrompt } from "@/lib/config/config";
import { sql } from "@/lib/db/client";
import { log } from "@/lib/log";
import { estimateTokens } from "./assemble";
import type { Ctx, TurnMemory } from "./types";

// Conversation memory (spec §8.9, §8.12): only verified sentences, last N turns;
// older turns folded into a short "case so far" by gpt-5-mini.

interface Row {
  turn_no: number;
  scrubbed_question: string | null;
  standalone_question: string | null;
  answer: { sentences?: { text: string }[] } | null;
  cited: { section_id?: string }[];
}

function toMemory(r: Row): TurnMemory {
  return {
    question: r.scrubbed_question ?? "",
    standalone: r.standalone_question ?? r.scrubbed_question ?? "",
    sentences: (r.answer?.sentences ?? []).map((s) => s.text),
    citedSectionIds: [...new Set(r.cited.map((c) => c.section_id).filter((s): s is string => Boolean(s)))],
  };
}

async function summarise(turns: TurnMemory[], ctx: Ctx): Promise<TurnMemory | null> {
  try {
    const ms = ctx.cfg.timeouts_ms.rewrite;
    const res = await withTimeout(
      retryOnce(() =>
        asRetryable(() =>
          openai().responses.create(
            {
              model: ctx.cfg.models.small,
              reasoning: { effort: ctx.cfg.models.small_effort },
              instructions: loadPrompt("case-summary"),
              input: JSON.stringify(turns.map((t) => ({ question: t.standalone, answer: t.sentences }))),
            },
            { signal: AbortSignal.timeout(ms) },
          ),
        ),
      ),
      ms,
      "case_summary",
    );
    const text = responseText(res).trim();
    return text ? { question: "Case so far", standalone: "Case so far", sentences: [text], citedSectionIds: [] } : null;
  } catch (err) {
    log.warn("case_summary_failed", { reason: err instanceof Error ? err.name : "unknown" });
    return null;
  }
}

/** Earlier turns of a case (before `beforeTurn`), oldest first, within the memory budget. */
export async function loadMemory(sessionId: string, beforeTurn: number, ctx: Ctx): Promise<TurnMemory[]> {
  const rows = await sql<Row[]>`
    select turn_no, scrubbed_question, standalone_question, answer, cited
    from queries
    where session_id = ${sessionId} and turn_no < ${beforeTurn} and status in ('answered', 'conflict')
    order by turn_no`;
  const turns = rows.map(toMemory);
  const keep = ctx.cfg.memory.turns;
  let recent = turns.slice(-keep);
  const older = turns.slice(0, -keep);

  const summary = older.length ? await summarise(older, ctx) : null;
  const budget = ctx.cfg.memory.max_tokens;
  const size = (ts: TurnMemory[]) => ts.reduce((n, t) => n + estimateTokens(t.standalone + t.sentences.join(" ")), 0);
  while (recent.length > 1 && size(summary ? [summary, ...recent] : recent) > budget) recent = recent.slice(1);
  return summary ? [summary, ...recent] : recent;
}
