// Deterministic per-sentence verification (spec §8.7, §8.12). The Jev support
// check runs after this, in the answer stage.
import { extractNumbers, extractQuantities, sameQuantity } from "./numbers";
import { quoteInSource } from "./quotes";

export interface ChunkLike {
  id: string;
  sourceText: string;
}

/** Structural shape of an answer sentence; lib/protocols/types.ts AnswerSentence matches it. */
export interface AnswerSentenceLike {
  text: string;
  citations: { chunk_id: string; quote: string }[];
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: "unknown_chunk" | "quote_not_found" | "number_not_in_quote" | "no_citation" };

export function verifySentence(s: AnswerSentenceLike, allowed: Map<string, ChunkLike>): VerifyResult {
  if (s.citations.length === 0) return { ok: false, reason: "no_citation" };

  for (const c of s.citations) {
    const chunk = allowed.get(c.chunk_id);
    if (!chunk) return { ok: false, reason: "unknown_chunk" };
    if (!quoteInSource(c.quote, chunk.sourceText)) return { ok: false, reason: "quote_not_found" };
  }

  // Every number in the sentence must appear, with the same unit, in one of its quotes.
  // This also enforces "never calculate": a computed dose is in no quote.
  const quoteText = s.citations.map((c) => c.quote).join("\n");
  const quoteQuantities = extractQuantities(quoteText);
  const quoteNumbers = new Set([
    ...extractNumbers(quoteText),
    ...quoteQuantities.map((q) => q.value),
  ]);

  for (const q of extractQuantities(s.text)) {
    if (!quoteQuantities.some((qq) => sameQuantity(q, qq))) {
      return { ok: false, reason: "number_not_in_quote" };
    }
  }
  for (const n of extractNumbers(s.text)) {
    if (!quoteNumbers.has(n)) return { ok: false, reason: "number_not_in_quote" };
  }
  return { ok: true };
}
