import "server-only";
import { getConfig } from "@/lib/config/config";
import type { EmbeddingCache } from "@/lib/ai/openai";
import { sql, toVector } from "./client";

/** embedding_cache table, keyed by sha256 of the text and the model@dims. */
export function dbEmbeddingCache(): EmbeddingCache {
  const { model, dimensions } = getConfig().models.embedding;
  const modelKey = `${model}@${dimensions}`;
  return {
    async get(keys) {
      if (keys.length === 0) return new Map();
      const rows = await sql<{ text_sha256: string; embedding: string }[]>`
        select text_sha256, embedding::text as embedding from embedding_cache
        where model = ${modelKey} and text_sha256 = any(${keys})`;
      return new Map(rows.map((r) => [r.text_sha256, JSON.parse(r.embedding) as number[]]));
    },
    async set(entries) {
      for (const e of entries) {
        await sql`
          insert into embedding_cache (text_sha256, model, embedding)
          values (${e.key}, ${modelKey}, ${toVector(e.embedding)}::vector)
          on conflict (text_sha256, model) do nothing`;
      }
    },
  };
}
