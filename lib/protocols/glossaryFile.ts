// Reads the glossary seed file. Used by scripts/seed.ts and tests only (keeps fs out of the request path).
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { GlossaryEntry } from "./glossary";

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
