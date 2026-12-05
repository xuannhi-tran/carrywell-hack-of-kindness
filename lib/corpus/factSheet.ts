// Fact sheets (spec §10a): every dose, threshold and step a synthetic protocol may
// contain, each with a freely available Australian source. No fact without a source.
import { parse } from "yaml";
import { z } from "zod";
import { extractNumbers, extractQuantities, sameQuantity } from "@/lib/safety/numbers";
import { POPULATIONS } from "@/lib/protocols/types";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");

export const FactSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/),
  statement: z.string().min(1),
  quantities: z.array(z.string()).optional(),
  source_url: z.string().url(),
  source_section: z.string().min(1),
  /** A deliberately older value in a superseded version: not expected in the current source. */
  superseded_value: z.boolean().optional(),
});
export type Fact = z.infer<typeof FactSchema>;

export const TRAP_LABELS = ["superseded", "conflict", "high_alert", "flowchart", "poisoned", "overdue", "per_kg"] as const;

export const FactSheetSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  doc_number: z.string().regex(/^WCDH-[A-Z]+-\d{3}$/),
  title: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+$/),
  approved_on: isoDate,
  review_due: isoDate,
  population: z.array(z.enum(POPULATIONS)).min(1),
  department: z.string().min(1),
  tier: z.enum(["main", "supporting"]).default("supporting"),
  sources: z.array(z.object({ title: z.string().min(1), url: z.string().url() })).min(1),
  superseded_by: z.string().optional(),
  trap_labels: z.array(z.enum(TRAP_LABELS)).default([]),
  /** Ordered fact keys drawn as a flowchart page. */
  flowchart: z.object({ title: z.string(), steps: z.array(z.string()).min(2) }).optional(),
  /** The poisoned demo protocol: white-on-white text on one page (spec §10, §8.12). */
  poison: z.object({ page: z.number().int().positive(), hidden_text: z.string().min(1) }).optional(),
  facts: z.array(FactSchema).min(1),
});
export type FactSheet = z.infer<typeof FactSheetSchema>;

export function parseFactSheet(yamlText: string): FactSheet {
  const parsed = FactSheetSchema.safeParse(parse(yamlText));
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  }
  const sheet = parsed.data;
  const keys = new Set(sheet.facts.map((f) => f.key));
  for (const step of sheet.flowchart?.steps ?? []) {
    if (!keys.has(step)) throw new Error(`flowchart.steps: unknown fact key "${step}"`);
  }
  return sheet;
}

/** Quantities listed on the fact that do not appear (same value and unit) in the source text. */
export function checkNumbersAgainstSource(fact: Fact, sourceText: string): string[] {
  const inSource = extractQuantities(sourceText);
  const sourceNumbers = new Set([...extractNumbers(sourceText), ...inSource.map((q) => q.value)]);
  return (fact.quantities ?? []).filter((q) => {
    const wanted = extractQuantities(q);
    if (wanted.length > 0) return !wanted.every((w) => inSource.some((s) => sameQuantity(w, s)));
    const bare = extractNumbers(q); // a number without a unit, eg a pH
    return bare.length === 0 || !bare.every((b) => sourceNumbers.has(b));
  });
}
