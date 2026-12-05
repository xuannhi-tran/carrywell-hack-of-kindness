import "server-only";
import { createHash } from "node:crypto";
import OpenAI from "openai";
import { wrapOpenAI } from "langsmith/wrappers";
import { getConfig } from "@/lib/config/config";
import { env } from "@/lib/config/env";
import { lsClient } from "@/lib/tracing/langsmith";
import { RetryableError, isRetryableStatus, retryOnce, withTimeout } from "./timeout";

let instance: OpenAI | undefined;

/** OpenAI client, traced in LangSmith when tracing is on. SDK retries are off: we retry once inside each stage budget. */
export function openai(): OpenAI {
  if (instance) return instance;
  const key = env().OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");
  const base = new OpenAI({ apiKey: key, maxRetries: 0 });
  const ls = lsClient();
  instance = ls ? wrapOpenAI(base, { client: ls }) : base;
  return instance;
}

/** Maps SDK errors with a retryable status to RetryableError for retryOnce. */
export async function asRetryable<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof OpenAI.APIError && typeof err.status === "number" && isRetryableStatus(err.status)) {
      throw new RetryableError(err.message, err.status);
    }
    throw err;
  }
}

/** Concatenated output_text parts of a Responses API result. */
export function responseText(res: { output?: unknown[] }): string {
  const parts: string[] = [];
  for (const item of res.output ?? []) {
    const it = item as { type?: string; content?: { type?: string; text?: string }[] };
    if (it.type !== "message") continue;
    for (const c of it.content ?? []) if (c.type === "output_text" && typeof c.text === "string") parts.push(c.text);
  }
  return parts.join("");
}

export interface EmbeddingCache {
  get(keys: string[]): Promise<Map<string, number[]>>;
  set(entries: { key: string; embedding: number[] }[]): Promise<void>;
}

export function memoryEmbeddingCache(): EmbeddingCache {
  const store = new Map<string, number[]>();
  return {
    async get(keys) {
      return new Map(keys.filter((k) => store.has(k)).map((k) => [k, store.get(k)!]));
    },
    async set(entries) {
      for (const e of entries) store.set(e.key, e.embedding);
    },
  };
}

let defaultCache: EmbeddingCache = memoryEmbeddingCache();

/** Lets the DB layer install the persistent embedding_cache. */
export function setDefaultEmbeddingCache(cache: EmbeddingCache): void {
  defaultCache = cache;
}

export function embeddingKey(text: string): string {
  const { model, dimensions } = getConfig().models.embedding;
  return createHash("sha256").update(`${model}@${dimensions}\n${text}`).digest("hex");
}

/** Embeds texts with text-embedding-3-large at 1536 dims, reusing cached vectors. */
export async function embed(texts: string[], opts: { cache?: EmbeddingCache; timeoutMs?: number } = {}): Promise<number[][]> {
  const cfg = getConfig();
  const cache = opts.cache ?? defaultCache;
  const keys = texts.map(embeddingKey);
  const hits = await cache.get(keys);

  const missing = [...new Set(keys.filter((k) => !hits.has(k)))];
  if (missing.length > 0) {
    const missingTexts = missing.map((k) => texts[keys.indexOf(k)]);
    const res = await withTimeout(
      retryOnce(() =>
        asRetryable(() =>
          openai().embeddings.create({
            model: cfg.models.embedding.model,
            dimensions: cfg.models.embedding.dimensions,
            input: missingTexts,
          }),
        ),
      ),
      opts.timeoutMs ?? cfg.timeouts_ms.embed,
      "embed",
    );
    const fresh = res.data
      .sort((a, b) => a.index - b.index)
      .map((d, i) => ({ key: missing[i], embedding: d.embedding }));
    for (const f of fresh) hits.set(f.key, f.embedding);
    await cache.set(fresh);
  }
  return keys.map((k) => hits.get(k)!);
}
