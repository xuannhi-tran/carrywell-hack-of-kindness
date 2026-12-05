import "server-only";
import { sql } from "@/lib/db/client";
import { POPULATIONS, type Chunk, type Population } from "./types";

// Chunk rows joined with their version, document and section, for display and citation.

export interface ChunkRow {
  id: string;
  section_id: string;
  version_id: string;
  title: string;
  version: string;
  heading_path: string;
  page_start: number;
  page_end: number;
  display_md: string;
  source_text: string;
  context_header: string;
  is_table: boolean;
  derived: boolean;
  high_alert: boolean;
  drugs: string[];
  population: string[];
}

export const CHUNK_COLUMNS = sql`
  c.id, c.section_id, c.version_id, d.title, v.version, s.heading_path, c.page_start, c.page_end,
  c.display_md, c.source_text, c.context_header, c.is_table, c.derived, c.high_alert, c.drugs, c.population`;

export const CHUNK_JOINS = sql`
  join document_versions v on v.id = c.version_id
  join documents d on d.id = v.document_id
  join sections s on s.id = c.section_id`;

export function toChunk(r: ChunkRow): Chunk {
  return {
    id: r.id,
    sectionId: r.section_id,
    versionId: r.version_id,
    title: r.title,
    version: r.version,
    sectionHeading: r.heading_path,
    pageStart: r.page_start,
    pageEnd: r.page_end,
    displayMd: r.display_md,
    sourceText: r.source_text,
    contextHeader: r.context_header,
    isTable: r.is_table,
    derived: r.derived,
    highAlert: r.high_alert,
    drugs: r.drugs,
    population: r.population.filter((p): p is Population => (POPULATIONS as readonly string[]).includes(p)),
  };
}

/** Current-version chunks by id. */
export async function loadChunks(ids: string[]): Promise<Map<string, Chunk>> {
  if (ids.length === 0) return new Map();
  const rows = await sql<ChunkRow[]>`
    select ${CHUNK_COLUMNS} from chunks c ${CHUNK_JOINS}
    where c.id = any (${ids}::uuid[]) and v.status = 'current'`;
  return new Map(rows.map((r) => [r.id, toChunk(r)]));
}

/** Every chunk of each section, in reading order. */
export async function loadSectionChunks(sectionIds: string[]): Promise<Map<string, Chunk[]>> {
  const out = new Map<string, Chunk[]>(sectionIds.map((id) => [id, []]));
  if (sectionIds.length === 0) return out;
  const rows = await sql<ChunkRow[]>`
    select ${CHUNK_COLUMNS} from chunks c ${CHUNK_JOINS}
    where c.section_id = any (${sectionIds}::uuid[]) and v.status = 'current'
    order by c.section_id, c.ord`;
  for (const r of rows) out.get(r.section_id)?.push(toChunk(r));
  return out;
}

/** Table chunks of the given versions (high-alert dosing tables). */
export async function loadTableChunks(versionIds: string[]): Promise<Chunk[]> {
  if (versionIds.length === 0) return [];
  const rows = await sql<ChunkRow[]>`
    select ${CHUNK_COLUMNS} from chunks c ${CHUNK_JOINS}
    where c.version_id = any (${versionIds}::uuid[]) and c.is_table and v.status = 'current'
    order by c.version_id, c.ord`;
  return rows.map(toChunk);
}
