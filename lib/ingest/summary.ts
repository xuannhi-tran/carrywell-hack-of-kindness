// One-line section summary for the contents tree (spec 2026-12-11 §5.1). The picker reads it to
// choose sections; it is never shown, cited or given to the answer model, and it never holds a number.
import { asRetryable, openai, responseText } from "@/lib/ai/openai";
import { retryOnce } from "@/lib/ai/timeout";
import { getConfig, loadPrompt } from "@/lib/config/config";

export interface SummaryInput {
  title: string;
  version: string;
  headingPath: string;
  markdown: string;
}

export type SectionSummaryFn = (o: SummaryInput) => Promise<string>;

const SECTION_CHARS = 4000;

/** First line, trimmed and cut to `maxChars` at a word boundary; null if empty or it holds a digit. */
export function cleanSummary(raw: string, maxChars: number): string | null {
  let line = raw.split("\n")[0].trim();
  if (!line || /\d/.test(line)) return null;
  if (line.length > maxChars) {
    const cut = line.slice(0, maxChars + 1);
    const space = cut.lastIndexOf(" ");
    line = (space > 0 ? cut.slice(0, space) : line.slice(0, maxChars)).trim();
  }
  return line;
}

/** gpt-5-mini summary; one retry on a rejected line, then "" so the tree falls back to the heading. */
export const modelSectionSummary: SectionSummaryFn = async (o) => {
  const cfg = getConfig();
  const ask = async () => {
    const res = await retryOnce(() =>
      asRetryable(() =>
        openai().responses.create({
          model: cfg.models.small,
          reasoning: { effort: cfg.models.small_effort },
          instructions: loadPrompt("section-summary"),
          input: JSON.stringify({ title: o.title, version: o.version, heading: o.headingPath, section: o.markdown.slice(0, SECTION_CHARS) }),
        }),
      ),
    );
    return cleanSummary(responseText(res), cfg.ingest.summary_max_chars);
  };
  try {
    return (await ask()) ?? (await ask()) ?? "";
  } catch {
    return "";
  }
};
