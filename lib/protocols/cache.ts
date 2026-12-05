import "server-only";
import { createHash } from "node:crypto";
import { sql } from "@/lib/db/client";
import type { Population } from "./types";

// Retrieval-results cache (spec §8.13): ranked chunk ids, never answers.
// Keyed on the standalone question + filters + boosts, valid for one corpus_version.

export interface CachedRef {
  id: string;
  rrfScore: number;
  bm25Rank: number | null;
  vecRank: number | null;
}

export interface CachedRetrieval {
  refs: CachedRef[];
  refineOptions: { population: Population; label: string; versionIds: string[] }[];
}

export async function getCorpusVersion(): Promise<number> {
  const [row] = await sql<{ v: number }[]>`select corpus_version as v from corpus_state where id = 1`;
  return row?.v ?? 1;
}

export function retrievalCacheKey(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export async function readRetrievalCache(key: string, corpusVersion: number): Promise<CachedRetrieval | null> {
  const rows = await sql<{ results: CachedRetrieval }[]>`
    select results from retrieval_cache where key = ${key} and corpus_version = ${corpusVersion}`;
  return rows[0]?.results ?? null;
}

export async function writeRetrievalCache(key: string, corpusVersion: number, results: CachedRetrieval): Promise<void> {
  await sql`
    insert into retrieval_cache (key, corpus_version, results) values (${key}, ${corpusVersion}, ${JSON.stringify(results)}::text::jsonb)
    on conflict (key) do update set corpus_version = excluded.corpus_version, results = excluded.results, created_at = now()`;
}
