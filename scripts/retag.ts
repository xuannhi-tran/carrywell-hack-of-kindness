// pnpm exec tsx --conditions=react-server --env-file-if-exists=.env.local scripts/retag.ts [--apply]
// Recomputes every chunk's drug tags and high-alert flag with the current rule (section heading plus
// the chunk's own text, lib/ingest/chunk.ts tagDraft), without re-running vision or embeddings.
// Prints the chunks that would change; --apply writes them.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "@/lib/db/client";
import { tagDraft } from "@/lib/ingest/chunk";
import { readGlossaryFile } from "@/lib/protocols/glossaryFile";

const APPLY = process.argv.includes("--apply");

async function main() {
  const glossary = readGlossaryFile();
  const highAlert = JSON.parse(await readFile(path.join(process.cwd(), "data", "protocols", "high-alert.json"), "utf8")) as string[];
  const rows = await sql<{ id: string; title: string; page_start: number; is_table: boolean; heading_path: string; display_md: string; source_text: string; drugs: string[]; high_alert: boolean }[]>`
    select c.id, d.title, c.page_start, c.is_table, s.heading_path, c.display_md, c.source_text, c.drugs, c.high_alert
    from chunks c join sections s on s.id = c.section_id
    join document_versions v on v.id = c.version_id join documents d on d.id = v.document_id
    order by d.title, c.ord`;
  let changed = 0;
  for (const r of rows) {
    const t = tagDraft({ heading: r.heading_path, displayMd: r.display_md, sourceText: r.source_text }, glossary, highAlert);
    const same = t.highAlert === r.high_alert && t.drugs.join() === [...r.drugs].sort().join();
    if (same) continue;
    changed += 1;
    console.log(`${r.title} p${r.page_start}${r.is_table ? " [table]" : ""} "${r.heading_path}": ${JSON.stringify(r.drugs)}${r.high_alert ? " HA" : ""} -> ${JSON.stringify(t.drugs)}${t.highAlert ? " HA" : ""}`);
    if (APPLY) await sql`update chunks set drugs = ${t.drugs}, high_alert = ${t.highAlert} where id = ${r.id}`;
  }
  console.log(`${changed} of ${rows.length} chunks ${APPLY ? "updated" : "would change (dry run; pass --apply to write)"}`);
}

void main().finally(() => sql.end());
