// Local glossary matching (spec §8.2): dangerous abbreviations stop and ask,
// ordinary abbreviations become a "Read as…" line, synonyms widen the search.
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export const GlossaryEntrySchema = z.object({
  term: z.string().min(1),
  kind: z.enum(["abbreviation", "synonym", "drug"]),
  expansions: z.array(z.string()),
  isDangerousAmbiguous: z.boolean(),
  isHighAlertDrug: z.boolean(),
  source: z.string(),
});
export type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>;

const FileSchema = z.object({
  entries: z.array(
    z.object({
      term: z.string().min(1),
      kind: z.enum(["abbreviation", "synonym", "drug"]),
      expansions: z.array(z.string()),
      is_dangerous_ambiguous: z.boolean().default(false),
      is_high_alert_drug: z.boolean().default(false),
      source: z.string(),
    }),
  ),
});

export interface GlossaryMatch {
  dangerous: { term: string; options: string[] }[];
  expansions: { term: string; readAs: string; alternatives: string[] }[];
  synonyms: string[];
}

/** Reads data/protocols/glossary.json (the seed source). */
export function readGlossaryFile(
  file = path.join(process.cwd(), "data", "protocols", "glossary.json"),
): GlossaryEntry[] {
  const parsed = FileSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  return parsed.entries.map((e) => ({
    term: e.term,
    kind: e.kind,
    expansions: e.expansions,
    isDangerousAmbiguous: e.is_dangerous_ambiguous,
    isHighAlertDrug: e.is_high_alert_drug,
    source: e.source,
  }));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word, case-insensitive: "MS" matches "ms dose" but not "MSc". */
export function containsTerm(text: string, term: string): boolean {
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(term)}(?![A-Za-z0-9])`, "i");
  return re.test(text);
}

export function matchGlossary(question: string, entries: GlossaryEntry[]): GlossaryMatch {
  const match: GlossaryMatch = { dangerous: [], expansions: [], synonyms: [] };
  for (const e of entries) {
    if (e.kind === "drug" || !containsTerm(question, e.term)) continue;
    if (e.isDangerousAmbiguous) {
      match.dangerous.push({ term: e.term, options: [...e.expansions] });
    } else if (e.kind === "abbreviation" && e.expansions.length > 0) {
      const [readAs, ...alternatives] = e.expansions;
      match.expansions.push({ term: e.term, readAs, alternatives });
    } else if (e.kind === "synonym") {
      for (const s of e.expansions) if (!match.synonyms.includes(s)) match.synonyms.push(s);
    }
  }
  return match;
}
