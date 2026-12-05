// pnpm corpus:generate [id ...] [--force] — gpt-5 writes data/protocols/src/<id>.md from each fact sheet.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateProtocolMarkdown } from "@/lib/corpus/generate";
import { loadFactSheets } from "./check-facts";

const SRC = path.join(process.cwd(), "data", "protocols", "src");

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  await mkdir(SRC, { recursive: true });
  for (const sheet of await loadFactSheets(args.filter((a) => !a.startsWith("--")))) {
    const file = path.join(SRC, `${sheet.id}.md`);
    if (!force && (await readFile(file, "utf8").catch(() => null))) {
      console.log(`skip ${sheet.id} (exists; --force to rewrite)`);
      continue;
    }
    const md = await generateProtocolMarkdown(sheet);
    await writeFile(file, md + "\n", "utf8");
    console.log(`wrote ${sheet.id} (${md.split(/\s+/).length} words)`);
  }
}

void main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
