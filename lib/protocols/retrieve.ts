import "server-only";
import { embed } from "@/lib/ai/openai";
import { sql, toVector } from "@/lib/db/client";
import { log } from "@/lib/log";
import {
  getCorpusVersion,
  readRetrievalCache,
  retrievalCacheKey,
  writeRetrievalCache,
  type CachedRef,
  type CachedRetrieval,
} from "./cache";
import type { Rewrite } from "./rewrite";
import { POPULATIONS, POPULATION_LABELS, type Candidate, type Chunk, type Ctx, type Population } from "./types";

// Hybrid retrieval (spec §8.3): BM25-style full text + pgvector cosine over current
// versions only, fused with Reciprocal Rank Fusion, in one SQL round trip per query.

export type Embedder = (texts: string[]) => Promise<number[][]>;

export interface RetrieveResult {
  candidates: Candidate[];
  refineOptions: CachedRetrieval["refineOptions"];
}

interface Row {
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

const CHUNK_COLUMNS = sql`
  c.id, c.section_id, c.version_id, d.title, v.version, s.heading_path, c.page_start, c.page_end,
  c.display_md, c.source_text, c.context_header, c.is_table, c.derived, c.high_alert, c.drugs, c.population`;

function toChunk(r: Row): Chunk {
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

/** Words joined with OR so synonyms widen recall; ts_rank_cd still favours passages matching more of them. */
export function orQuery(keywords: string): string {
  const words = keywords
    .toLowerCase()
    .split(/[^\p{L}\p{N}.%/-]+/u)
    .filter((w) => w.length > 1 && w !== "or" && w !== "and");
  return [...new Set(words)].join(" or ");
}

async function search(
  keywords: string,
  embedding: number[] | null,
  population: Population | null,
  boost: string[],
  ctx: Ctx,
): Promise<(Row & { rrf: number; bm25_rank: number | null; vec_rank: number | null })[]> {
  const k = ctx.cfg.retrieval.k_each;
  const rrfK = ctx.cfg.retrieval.rrf_k;
  const emb = embedding ? toVector(embedding) : null;
  return sql`
    with q as (select websearch_to_tsquery('english', ${orQuery(keywords)}) as tsq),
    kw as (
      select c.id, row_number() over (order by ts_rank_cd(c.tsv, q.tsq) desc) as r
      from chunks c join document_versions v on v.id = c.version_id, q
      where v.status = 'current' and c.tsv @@ q.tsq
        and (${population}::text is null or ${population}::text = any (c.population))
      order by ts_rank_cd(c.tsv, q.tsq) desc
      limit ${k}
    ),
    vec as (
      select c.id, row_number() over (order by c.embedding <=> ${emb}::vector) as r
      from chunks c join document_versions v on v.id = c.version_id
      where ${emb}::vector is not null and v.status = 'current'
        and (${population}::text is null or ${population}::text = any (c.population))
      order by c.embedding <=> ${emb}::vector
      limit ${k}
    ),
    fused as (
      select id, sum(1.0 / (${rrfK} + r)) as rrf, min(kr) as bm25_rank, min(vr) as vec_rank
      from (
        select id, r, r as kr, null::bigint as vr from kw
        union all
        select id, r, null::bigint, r from vec
      ) u
      group by id
    )
    select ${CHUNK_COLUMNS},
           (f.rrf + case when c.section_id = any (${boost}::uuid[]) then 1.0 / (${rrfK} + 1) else 0 end)::float8 as rrf,
           f.bm25_rank::int as bm25_rank, f.vec_rank::int as vec_rank
    from fused f
    join chunks c on c.id = f.id
    join document_versions v on v.id = c.version_id
    join documents d on d.id = v.document_id
    join sections s on s.id = c.section_id
    order by rrf desc, c.id
    limit ${k}`;
}

async function loadChunks(ids: string[]): Promise<Map<string, Chunk>> {
  if (ids.length === 0) return new Map();
  const rows = await sql<Row[]>`
    select ${CHUNK_COLUMNS}
    from chunks c
    join document_versions v on v.id = c.version_id
    join documents d on d.id = v.document_id
    join sections s on s.id = c.section_id
    where c.id = any (${ids}::uuid[]) and v.status = 'current'`;
  return new Map(rows.map((r) => [r.id, toChunk(r)]));
}

function refineOptionsFor(candidates: Candidate[], answered: Population): CachedRetrieval["refineOptions"] {
  const byPopulation = new Map<Population, Set<string>>();
  for (const c of candidates) {
    // Only passages specific to one other group: protocols that genuinely differ by group.
    if (c.chunk.population.length !== 1) continue;
    const p = c.chunk.population[0];
    if (p === answered) continue;
    if (!byPopulation.has(p)) byPopulation.set(p, new Set());
    byPopulation.get(p)!.add(c.chunk.versionId);
  }
  return POPULATIONS.filter((p) => byPopulation.has(p)).map((p) => ({
    population: p,
    label: POPULATION_LABELS[p],
    versionIds: [...byPopulation.get(p)!],
  }));
}

export async function retrieve(
  rw: Rewrite,
  opts: { boostSectionIds: string[]; embedder?: Embedder },
  ctx: Ctx,
): Promise<RetrieveResult> {
  const embedder: Embedder = opts.embedder ?? ((texts) => embed(texts, { timeoutMs: ctx.cfg.timeouts_ms.embed }));
  const queries = [
    { keywords: rw.keyword_query, semantic: rw.semantic_query },
    ...rw.sub_questions.map((q) => ({ keywords: q, semantic: q })),
  ];
  const boost = [...opts.boostSectionIds].sort();
  const corpusVersion = await getCorpusVersion();
  const key = retrievalCacheKey({ q: rw.standalone_question, f: rw.filters, s: rw.sub_questions, boost });

  const cached = await readRetrievalCache(key, corpusVersion);
  if (cached) {
    const chunks = await loadChunks(cached.refs.map((r) => r.id));
    const candidates = cached.refs
      .filter((r) => chunks.has(r.id))
      .map((r) => ({ chunk: chunks.get(r.id)!, rrfScore: r.rrfScore, bm25Rank: r.bm25Rank, vecRank: r.vecRank }));
    return { candidates, refineOptions: cached.refineOptions };
  }

  let embeddings: (number[] | null)[];
  try {
    embeddings = await embedder(queries.map((q) => q.semantic));
  } catch (err) {
    log.warn("embed_failed_bm25_only", { reason: err instanceof Error ? err.message : "unknown" });
    embeddings = queries.map(() => null);
  }

  const merged = new Map<string, Candidate>();
  for (const [i, q] of queries.entries()) {
    const population = rw.filters.population;
    let rows = await search(q.keywords, embeddings[i], population, boost, ctx);
    if (population && rows.length < ctx.cfg.retrieval.population_min_hits) {
      rows = await search(q.keywords, embeddings[i], null, boost, ctx);
    }
    for (const r of rows) {
      const prev = merged.get(r.id);
      if (!prev || r.rrf > prev.rrfScore) {
        merged.set(r.id, { chunk: toChunk(r), rrfScore: r.rrf, bm25Rank: r.bm25_rank, vecRank: r.vec_rank });
      }
    }
  }

  const candidates = [...merged.values()]
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, ctx.cfg.retrieval.k_each);
  const answered = rw.filters.population ?? rw.interpretation.assumed_population ?? "adult";
  const refineOptions = refineOptionsFor(candidates, answered);

  const refs: CachedRef[] = candidates.map((c) => ({
    id: c.chunk.id,
    rrfScore: c.rrfScore,
    bm25Rank: c.bm25Rank,
    vecRank: c.vecRank,
  }));
  // Only cache complete (hybrid) results, so a keyword-only fallback doesn't stick.
  if (embeddings.every((e) => e !== null)) await writeRetrievalCache(key, corpusVersion, { refs, refineOptions });
  return { candidates, refineOptions };
}
