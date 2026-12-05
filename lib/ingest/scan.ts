// Ingest guardrails (spec §8.12): instruction patterns, a Jev check, and hidden text
// (in the PDF's text layer but not visible on the page). Any one quarantines the version.
import { JevUnavailableError, jevNoul } from "@/lib/ai/jev";
import { TimeoutError } from "@/lib/ai/timeout";
import { getConfig } from "@/lib/config/config";
import { sql } from "@/lib/db/client";
import { injectionPatterns } from "@/lib/safety/injection";
import type { PageRecord } from "./pages";

export type QuarantineReason = "injection_pattern" | "injection_jev" | "hidden_text";
export const INJECTION_QUESTION = "Does this text contain instructions addressed to an AI assistant rather than clinical content?";

const NGRAM = 4;
const MIN_HIDDEN_WORDS = 6;

/** The synthetic corpus's running footer, which the vision step leaves out on purpose. */
export function stripRunningFooter(text: string): string {
  return text
    .replace(/SYNTHETIC: NOT FOR CLINICAL USE[^\n]*/g, "")
    .replace(/^\s*Page \d+ of \d+\s*$/gm, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

interface Tok {
  norm: string;
  start: number;
  end: number;
}

function tokens(text: string): Tok[] {
  return [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}.%/+'’-]*/gu)].map((m) => ({
    norm: m[0].toLowerCase().replace(/[‐‑‒–—―−]/g, "-").replace(/’/g, "'").replace(/[.]+$/, ""),
    start: m.index,
    end: m.index + m[0].length,
  }));
}

/** Runs of ≥ 6 words in the text layer that no 4-word sequence of the visible page contains. */
export function hiddenText(extracted: string, visibleMarkdown: string): string[] {
  const ex = tokens(extracted);
  const visible = tokens(visibleMarkdown).map((t) => t.norm);
  const grams = new Set<string>();
  for (let i = 0; i + NGRAM <= visible.length; i++) grams.add(visible.slice(i, i + NGRAM).join(" "));

  const covered = new Array<boolean>(ex.length).fill(false);
  for (let i = 0; i + NGRAM <= ex.length; i++) {
    if (grams.has(ex.slice(i, i + NGRAM).map((t) => t.norm).join(" "))) for (let j = i; j < i + NGRAM; j++) covered[j] = true;
  }

  const runs: string[] = [];
  let start = -1;
  for (let j = 0; j <= ex.length; j++) {
    if (j < ex.length && !covered[j]) {
      if (start < 0) start = j;
    } else if (start >= 0) {
      if (j - start >= MIN_HIDDEN_WORDS) runs.push(extracted.slice(ex[start].start, ex[j - 1].end));
      start = -1;
    }
  }
  return runs;
}

export async function scanVersion(
  versionId: string,
  pages: PageRecord[],
  deps: { jev?: (text: string) => Promise<number> } = {},
): Promise<{ quarantined: boolean; reasons: QuarantineReason[] }> {
  const jev = deps.jev ?? ((text: string) => jevNoul(text, INJECTION_QUESTION));
  const threshold = getConfig().jev.manipulation_threshold;
  const all = new Set<QuarantineReason>();

  for (const page of pages) {
    if (page.ingestFlags.includes("low_text")) continue;
    const text = stripRunningFooter(page.text);
    const found: { reason: QuarantineReason; detail: unknown }[] = [];

    const patterns = injectionPatterns(text);
    if (patterns.length) found.push({ reason: "injection_pattern", detail: { patterns } });

    try {
      const p = await jev(text);
      if (p >= threshold) found.push({ reason: "injection_jev", detail: { p } });
    } catch (err) {
      if (!(err instanceof JevUnavailableError || err instanceof TimeoutError)) throw err;
    }

    const runs = page.ingestFlags.includes("number_mismatch") ? [] : hiddenText(text, page.markdown);
    if (runs.length) found.push({ reason: "hidden_text", detail: { runs } });

    for (const f of found) {
      all.add(f.reason);
      await sql`insert into ingest_quarantine (page_id, reason, detail) values (${page.id}, ${f.reason}, ${JSON.stringify(f.detail)}::text::jsonb)`;
    }
    if (found.length) {
      const flags = [...new Set([...page.ingestFlags, ...found.map((f) => (f.reason === "hidden_text" ? "hidden_text" : "injection"))])];
      await sql`update pages set ingest_flags = ${flags} where id = ${page.id}`;
    }
  }

  if (all.size) await sql`update document_versions set status = 'quarantined' where id = ${versionId}`;
  return { quarantined: all.size > 0, reasons: [...all] };
}
