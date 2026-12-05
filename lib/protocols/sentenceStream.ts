// Incremental parser for the streamed structured answer (spec §8.6). A sentence is
// released only once it is complete: the next one has started, or the JSON closed.
import { Allow, parse } from "partial-json";
import { z } from "zod";
import type { AnswerDraft, AnswerSentence } from "./types";

const NO_PARTIAL_STRINGS = Allow.ALL & ~Allow.STR;

const SentenceSchema = z.object({
  text: z.string(),
  citations: z.array(z.object({ chunk_id: z.string(), quote: z.string() })),
});

export const DraftSchema = z.object({
  status: z.enum(["answered", "not_covered", "conflict"]),
  sentences: z.array(SentenceSchema),
  show_full_table_chunk_ids: z.array(z.string()),
});

/** Malformed elements become sentences with no citations, so verification drops them. */
function toSentence(raw: unknown): AnswerSentence {
  const ok = SentenceSchema.safeParse(raw);
  if (ok.success) return ok.data;
  const text = typeof (raw as { text?: unknown })?.text === "string" ? (raw as { text: string }).text : "";
  return { text, citations: [] };
}

export class SentenceStream {
  private buf = "";
  private released = 0;
  private partialStatus: AnswerDraft["status"] | undefined;
  private complete: AnswerDraft | undefined;

  push(delta: string): AnswerSentence[] {
    this.buf += delta;
    let sentences: unknown[] = [];
    let ready = 0;

    let full: unknown;
    try {
      full = JSON.parse(this.buf);
    } catch {
      full = undefined;
    }
    if (full !== undefined) {
      const draft = DraftSchema.safeParse(full);
      if (draft.success) this.complete = draft.data;
      const raw = (full as { sentences?: unknown }).sentences;
      sentences = Array.isArray(raw) ? raw : [];
      ready = sentences.length;
      this.readStatus(full);
    } else {
      let partial: unknown;
      try {
        partial = parse(this.buf, NO_PARTIAL_STRINGS);
      } catch {
        return [];
      }
      this.readStatus(partial);
      const raw = (partial as { sentences?: unknown } | undefined)?.sentences;
      sentences = Array.isArray(raw) ? raw : [];
      ready = Math.max(0, sentences.length - 1);
    }

    const out = sentences.slice(this.released, ready).map(toSentence);
    this.released = Math.max(this.released, ready);
    return out;
  }

  private readStatus(obj: unknown): void {
    const s = (obj as { status?: unknown } | undefined)?.status;
    if (s === "answered" || s === "not_covered" || s === "conflict") this.partialStatus = s;
  }

  status(): AnswerDraft["status"] | undefined {
    return this.partialStatus;
  }

  /** The whole draft, once the JSON has closed and validated. */
  draft(): AnswerDraft | undefined {
    return this.complete;
  }
}
