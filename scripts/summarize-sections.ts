// pnpm summaries — writes the contents-tree summary for every section of a current version that has
// none yet (spec 2026-12-11 §5.9). Re-ingest skips unchanged files by hash, so it can't do this.
// Additive only: the hybrid pipeline ignores sections.summary.
import { sql } from "@/lib/db/client";
import { modelSectionSummary } from "@/lib/ingest/summary";

async function main() {
  const rows = await sql<{ id: string; title: string; version: string; heading_path: string; markdown: string }[]>`
    select s.id, d.title, v.version, s.heading_path, s.markdown
    from sections s
    join document_versions v on v.id = s.version_id
    join documents d on d.id = v.document_id
    where v.status = 'current' and s.summary = ''
    order by d.title, s.ord`;
  let filled = 0;
  let empty = 0;
  for (const r of rows) {
    const summary = await modelSectionSummary({ title: r.title, version: r.version, headingPath: r.heading_path, markdown: r.markdown });
    if (!summary) {
      empty += 1;
      continue;
    }
    await sql`update sections set summary = ${summary} where id = ${r.id}`;
    filled += 1;
  }
  // The tree is cached per corpus_version; bump it so running apps rebuild theirs.
  if (filled > 0) await sql`update corpus_state set corpus_version = corpus_version + 1, updated_at = now() where id = 1`;
  console.log(JSON.stringify({ filled, empty }));
}

void main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
