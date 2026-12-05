// Protocol generation from fact sheets (spec §10a step 3): gpt-5 writes markdown,
// and the text is rejected if it contains any quantity the fact sheet does not.
import { z } from "zod";
import { openai, responseText } from "@/lib/ai/openai";
import { getConfig, loadPrompt } from "@/lib/config/config";
import { extractQuantities, sameQuantity, type Quantity } from "@/lib/safety/numbers";
import { TRAP_LABELS, type FactSheet } from "./factSheet";

const fmt = (q: Quantity) => `${q.value} ${q.unit}`;

function sheetQuantities(sheet: FactSheet): Quantity[] {
  return sheet.facts.flatMap((f) => extractQuantities([f.statement, ...(f.quantities ?? [])].join(" \n ")));
}

/** Quantities in the generated text that the fact sheet does not contain (value and unit). */
export function assertNoNewNumbers(markdown: string, sheet: FactSheet): string[] {
  const allowed = sheetQuantities(sheet);
  const extra = extractQuantities(markdown).filter((q) => !allowed.some((a) => sameQuantity(a, q)));
  return [...new Set(extra.map(fmt))];
}

export const ManifestEntrySchema = z.object({
  id: z.string(),
  doc_number: z.string(),
  title: z.string(),
  version: z.string(),
  status: z.enum(["current", "superseded"]),
  file: z.string().regex(/\.pdf$/),
  population: z.array(z.string()),
  department: z.string(),
  approved_on: z.string(),
  review_due: z.string(),
  tier: z.enum(["main", "supporting"]),
  trap_labels: z.array(z.enum(TRAP_LABELS)),
  sources: z.array(z.object({ title: z.string(), url: z.string().url() })),
});
export const ManifestSchema = z.array(ManifestEntrySchema);
export type ManifestEntry = z.infer<typeof ManifestEntrySchema>;

/** "anaphylaxis-adult-v3-1" (v3.1) → "anaphylaxis-adult-v3.1.pdf". */
export function pdfFileName(sheet: Pick<FactSheet, "id" | "version">): string {
  return `${sheet.id.replace(/-v\d+-\d+$/, "")}-v${sheet.version}.pdf`;
}

export function buildManifest(sheets: FactSheet[]): ManifestEntry[] {
  return sheets.map((s) => ({
    id: s.id,
    doc_number: s.doc_number,
    title: s.title,
    version: s.version,
    status: s.superseded_by ? "superseded" : "current",
    file: pdfFileName(s),
    population: s.population,
    department: s.department,
    approved_on: s.approved_on,
    review_due: s.review_due,
    tier: s.tier,
    trap_labels: s.trap_labels,
    sources: s.sources,
  }));
}

const MAX_RETRIES = 2;

/** Drops empty headings the model sometimes emits. */
export function tidyMarkdown(md: string): string {
  return md
    .split("\n")
    .filter((l) => !/^#{1,6}\s*$/.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** gpt-5 writes the protocol body; retried with feedback while it adds numbers. */
export async function generateProtocolMarkdown(sheet: FactSheet): Promise<string> {
  const input = {
    title: sheet.title,
    population: sheet.population,
    department: sheet.department,
    tier: sheet.tier,
    adapted_from: sheet.sources.map((s) => s.title),
    require_dosing_table: sheet.trap_labels.includes("high_alert"),
    facts: sheet.facts.map((f) => ({ key: f.key, statement: f.statement })),
  };
  let feedback = "";
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const res = await openai().responses.create({
      model: getConfig().models.answer.model,
      reasoning: { effort: "low" },
      instructions: loadPrompt("protocol-writer"),
      input: JSON.stringify(input) + feedback,
    });
    const md = tidyMarkdown(responseText(res));
    const extra = assertNoNewNumbers(md, sheet);
    if (extra.length === 0) return md;
    feedback = `\n\nYour previous draft added numbers that are not in the facts: ${extra.join(", ")}. Write it again using only the numbers in the facts.`;
  }
  throw new Error(`${sheet.id}: generated text kept adding numbers not in the fact sheet`);
}
