// pnpm corpus:render — renders data/protocols/src/*.md to PDFs and writes manifest.json + high-alert.json.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { assertNoNewNumbers, buildManifest, pdfFileName } from "@/lib/corpus/generate";
import { renderPdf } from "@/lib/corpus/render";
import { readGlossaryFile } from "@/lib/protocols/glossaryFile";
import { loadFactSheets } from "./check-facts";

const ROOT = path.join(process.cwd(), "data", "protocols");

async function main() {
  const sheets = await loadFactSheets();
  await mkdir(path.join(ROOT, "pdf"), { recursive: true });
  const browser = await chromium.launch();
  const rendered = [];
  try {
    for (const sheet of sheets) {
      const md = await readFile(path.join(ROOT, "src", `${sheet.id}.md`), "utf8").catch(() => null);
      if (!md) {
        console.log(`skip ${sheet.id} (no generated text; run corpus:generate)`);
        continue;
      }
      const extra = assertNoNewNumbers(md, sheet);
      if (extra.length) throw new Error(`${sheet.id}: text has numbers not in the fact sheet: ${extra.join(", ")}`);
      await writeFile(path.join(ROOT, "pdf", pdfFileName(sheet)), await renderPdf(md, sheet, browser));
      rendered.push(sheet);
      console.log(`rendered ${pdfFileName(sheet)}`);
    }
  } finally {
    await browser.close();
  }
  await writeFile(path.join(ROOT, "manifest.json"), JSON.stringify(buildManifest(rendered), null, 2) + "\n");
  const highAlert = readGlossaryFile().filter((e) => e.isHighAlertDrug).map((e) => e.term);
  await writeFile(path.join(ROOT, "high-alert.json"), JSON.stringify(highAlert, null, 2) + "\n");
  console.log(`manifest: ${rendered.length} protocols`);
}

void main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
