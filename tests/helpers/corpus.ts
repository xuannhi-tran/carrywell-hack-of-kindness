// Seeds corpus rows directly for integration tests.
import { sql, toVector } from "@/lib/db/client";
import type { Population } from "@/lib/protocols/types";

export const DIMS = 1536;

/** Unit vector along one axis, optionally blended with a second axis. */
export function axis(i: number, j?: number): number[] {
  const v = new Array(DIMS).fill(0);
  if (j === undefined) v[i] = 1;
  else {
    v[i] = Math.SQRT1_2;
    v[j] = Math.SQRT1_2;
  }
  return v;
}

export async function resetCorpus(): Promise<void> {
  await sql`truncate documents, retrieval_cache restart identity cascade`;
  // A new updated_at marks a new corpus, so caches keyed on corpus_state don't carry over between tests.
  await sql`insert into corpus_state (id, corpus_version, updated_at) values (1, 1, clock_timestamp())
            on conflict (id) do update set corpus_version = 1, updated_at = clock_timestamp()`;
}

export interface SeedChunk {
  docNumber: string;
  title: string;
  version?: string;
  status?: "current" | "superseded" | "quarantined";
  heading?: string;
  text: string;
  header?: string;
  embedding: number[];
  population?: Population[];
  drugs?: string[];
  highAlert?: boolean;
  isTable?: boolean;
  derived?: boolean;
  summary?: string;
  page?: number;
}

export async function seedChunk(c: SeedChunk): Promise<{ chunkId: string; versionId: string; sectionId: string }> {
  const [doc] = await sql<{ id: string }[]>`
    insert into documents (doc_number, title, department, population)
    values (${c.docNumber}, ${c.title}, 'emergency', ${c.population ?? []})
    on conflict (doc_number) do update set title = excluded.title
    returning id`;
  const version = c.version ?? "1.0";
  const status = c.status ?? "current";
  const [ver] = await sql<{ id: string }[]>`
    insert into document_versions (document_id, version, status, approved_on, review_due, file_path, sha256, page_count)
    values (${doc.id}, ${version}, ${status}, '2026-01-01', '2028-01-01', 'x.pdf', ${`${c.docNumber}-${version}`}, 4)
    on conflict (document_id, version) do update set status = excluded.status
    returning id`;
  const [sec] = await sql<{ id: string }[]>`
    insert into sections (version_id, ord, heading_path, page_start, page_end, markdown, summary)
    values (${ver.id}, 1, ${c.heading ?? "3. Management"}, ${c.page ?? 1}, ${c.page ?? 1}, ${c.text}, ${c.summary ?? ""})
    returning id`;
  const [chunk] = await sql<{ id: string }[]>`
    insert into chunks (section_id, version_id, ord, page_start, page_end, display_md, source_text, context_header,
                        is_table, derived, high_alert, drugs, population, embedding, embed_model)
    values (${sec.id}, ${ver.id}, 1, ${c.page ?? 1}, ${c.page ?? 1}, ${c.text}, ${c.text},
            ${c.header ?? `${c.title} v${version}`}, ${c.isTable ?? false}, ${c.derived ?? false}, ${c.highAlert ?? false},
            ${c.drugs ?? []}, ${c.population ?? []}, ${toVector(c.embedding)}::vector, 'text-embedding-3-large@1536')
    returning id`;
  return { chunkId: chunk.id, versionId: ver.id, sectionId: sec.id };
}
