// pnpm corpus:check [id ...] [--no-meaning]
// Verifies every fact sheet against its cited public source (spec §10a step 2):
// 1. every number + unit on a fact appears in the source text;
// 2. gpt-5 confirms the statement matches the source passage in meaning (cached).
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { openai, responseText } from "@/lib/ai/openai";
import { getConfig, loadPrompt } from "@/lib/config/config";
import { checkNumbersAgainstSource, parseFactSheet, type Fact, type FactSheet } from "@/lib/corpus/factSheet";
import { fetchSourceText } from "@/lib/corpus/sources";
import { extractQuantities } from "@/lib/safety/numbers";

const FACTS_DIR = path.join(process.cwd(), "data", "protocols", "facts");
const MEANING_CACHE = path.join(process.cwd(), ".cache", "meaning");
const PASSAGE_CHARS = 2400;
const STEP = 300;

const Verdict = z.object({ consistent: z.boolean(), why: z.string() });
type Verdict = z.infer<typeof Verdict>;

export async function loadFactSheets(ids: string[] = []): Promise<FactSheet[]> {
  const files = (await readdir(FACTS_DIR)).filter((f) => f.endsWith(".yaml")).sort();
  const sheets: FactSheet[] = [];
  for (const f of files) {
    const sheet = parseFactSheet(await readFile(path.join(FACTS_DIR, f), "utf8"));
    if (`${sheet.id}.yaml` !== f) throw new Error(`${f}: id "${sheet.id}" must match the file name`);
    if (ids.length === 0 || ids.includes(sheet.id)) sheets.push(sheet);
  }
  return sheets;
}

/** The window of the source that best matches the fact: its words, numbers and cited section. */
function passageFor(fact: Fact, source: string): string {
  const words = new Set((fact.statement + " " + fact.source_section).toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const values = extractQuantities((fact.quantities ?? []).join(" ")).map((q) => q.value);
  const section = fact.source_section.toLowerCase();
  const lower = source.toLowerCase();
  let best = 0;
  let bestScore = -1;
  for (let start = 0; start < Math.max(1, lower.length - PASSAGE_CHARS / 2); start += STEP) {
    const win = lower.slice(start, start + PASSAGE_CHARS);
    let score = 0;
    for (const w of words) if (win.includes(w)) score += 1;
    for (const v of values) if (win.includes(v)) score += 3;
    if (win.includes(section)) score += 5;
    if (score > bestScore) {
      bestScore = score;
      best = start;
    }
  }
  return source.slice(best, best + PASSAGE_CHARS);
}

async function meaningCheck(fact: Fact, source: string): Promise<Verdict> {
  const passage = passageFor(fact, source);
  const key = createHash("sha256").update(`${fact.statement}\n${passage}`).digest("hex").slice(0, 32);
  const file = path.join(MEANING_CACHE, `${key}.json`);
  try {
    return Verdict.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    // not cached
  }
  const res = await openai().responses.create({
    model: getConfig().models.answer.model,
    reasoning: { effort: "low" },
    instructions: loadPrompt("fact-meaning-check"),
    input: JSON.stringify({ fact: fact.statement, passage }),
    text: {
      format: {
        type: "json_schema",
        name: "verdict",
        strict: true,
        schema: {
          type: "object",
          properties: { consistent: { type: "boolean" }, why: { type: "string" } },
          required: ["consistent", "why"],
          additionalProperties: false,
        },
      },
    },
  });
  const verdict = Verdict.parse(JSON.parse(responseText(res)));
  await mkdir(MEANING_CACHE, { recursive: true });
  await writeFile(file, JSON.stringify(verdict), "utf8");
  return verdict;
}

async function main() {
  const args = process.argv.slice(2);
  const withMeaning = !args.includes("--no-meaning");
  const sheets = await loadFactSheets(args.filter((a) => !a.startsWith("--")));
  const ids = new Set((await loadFactSheets()).map((s) => s.id));
  const problems: string[] = [];

  for (const sheet of sheets) {
    if (sheet.superseded_by && !ids.has(sheet.superseded_by)) problems.push(`${sheet.id}: superseded_by "${sheet.superseded_by}" has no fact sheet`);
    for (const fact of sheet.facts) {
      let source: string;
      try {
        source = await fetchSourceText(fact.source_url);
      } catch (err) {
        problems.push(`${sheet.id}/${fact.key}: source unavailable (${(err as Error).message})`);
        continue;
      }
      if (!fact.superseded_value) {
        for (const q of checkNumbersAgainstSource(fact, source)) problems.push(`${sheet.id}/${fact.key}: missing "${q}" in ${fact.source_url}`);
      }
      if (withMeaning && !fact.superseded_value) {
        const v = await meaningCheck(fact, source);
        if (!v.consistent) problems.push(`${sheet.id}/${fact.key}: meaning: ${v.why}`);
      }
    }
    console.log(`checked ${sheet.id} (${sheet.facts.length} facts)`);
  }

  for (const p of problems) console.log(p);
  console.log(`${problems.length} mismatches`);
  process.exitCode = problems.length ? 1 : 0;
}

if (process.argv[1]?.includes("check-facts")) void main();
