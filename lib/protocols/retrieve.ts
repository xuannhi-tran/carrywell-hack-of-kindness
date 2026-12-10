import "server-only";
import { sql } from "@/lib/db/client";
import { loadSectionChunks } from "./chunkRepo";
import { pickSections, type RefineOption } from "./picker";
import type { Rewrite } from "./rewrite";
import type { RenderedTree } from "./tree";
import type { Candidate, Chunk, Ctx, Population } from "./types";

// Section retrieval (spec 2026-12-11 §5.3, §5.5): the rewrite call has already read the contents
// tree and picked sections. Postgres full-text search runs only when it picked nothing (a second
// opinion) or couldn't run at all (the outage backup). No vectors.

export type RetrievalPath = "picker" | "picker_empty_fts" | "fts_backup";

export interface PickedSection {
  sectionId: string;
  /** Tree ref and the picker's reason; null when full-text search found the section. */
  ref: string | null;
  reason: string | null;
  chunks: Chunk[];
}

export interface RetrieveResult {
  path: RetrievalPath;
  sections: PickedSection[];
  refineOptions: RefineOption[];
}

/** Words joined with OR so synonyms widen recall; ts_rank_cd still favours passages matching more of them. */
export function orQuery(keywords: string): string {
  const words = keywords
    .toLowerCase()
    .split(/[^\p{L}\p{N}.%/-]+/u)
    .filter((w) => w.length > 1 && w !== "or" && w !== "and");
  return [...new Set(words)].join(" or ");
}

/** Sections of current versions ranked by their best full-text chunk (header weighted above body). */
export async function ftsSectionIds(keywords: string, population: Population | null, ctx: Ctx): Promise<string[]> {
  const rows = await sql<{ section_id: string }[]>`
    with q as (select websearch_to_tsquery('english', ${orQuery(keywords)}) as tsq),
    kw as (
      select c.section_id, ts_rank_cd(c.tsv, q.tsq) as rank
      from chunks c join document_versions v on v.id = c.version_id, q
      where v.status = 'current' and c.tsv @@ q.tsq
        and (${population}::text is null or ${population}::text = any (c.population))
      order by rank desc
      limit ${ctx.cfg.retrieval.fts_k}
    )
    select section_id from kw group by section_id order by max(rank) desc, section_id
    limit ${ctx.cfg.retrieval.max_sections}`;
  return rows.map((r) => r.section_id);
}

/** Chunks of each section in section order; `sectionRank` is the section's position. */
export function toCandidates(sections: PickedSection[]): Candidate[] {
  return sections.flatMap((s, sectionRank) => s.chunks.map((chunk) => ({ chunk, sectionRank })));
}

async function withChunks(picks: Omit<PickedSection, "chunks">[]): Promise<PickedSection[]> {
  const chunks = await loadSectionChunks(picks.map((p) => p.sectionId));
  return picks.map((p) => ({ ...p, chunks: chunks.get(p.sectionId) ?? [] })).filter((p) => p.chunks.length > 0);
}

/**
 * `tree` is null when the picker is switched off. `hardPopulation` is a patient group the doctor
 * chose (a refine chip); the tree is already filtered by it, and full-text search is too.
 */
export async function retrieve(rw: Rewrite, tree: RenderedTree | null, ctx: Ctx, hardPopulation: Population | null = null): Promise<RetrieveResult> {
  let path: RetrievalPath = "fts_backup";
  if (tree && !rw.fallback) {
    const answered = rw.filters.population ?? rw.interpretation.assumed_population ?? "adult";
    const { picked, refineOptions } = pickSections(rw, tree, ctx.cfg.retrieval.max_sections, answered);
    // A pick whose sections are no longer current (a re-ingest after this tree was read) counts as empty.
    const sections = picked.length
      ? await withChunks(picked.map((p) => ({ sectionId: p.section.sectionId, ref: p.section.ref, reason: p.reason })))
      : [];
    if (sections.length > 0) return { path: "picker", sections, refineOptions };
    path = "picker_empty_fts";
  }
  const keywords = [rw.keyword_query, ...rw.sub_questions].join(" ");
  const ids = await ftsSectionIds(keywords, hardPopulation, ctx);
  const sections = await withChunks(ids.map((sectionId) => ({ sectionId, ref: null, reason: null })));
  return { path, sections, refineOptions: [] };
}
