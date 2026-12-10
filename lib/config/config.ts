import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import v2 from "@/config/v2.json";
import { env } from "./env";

const unit = z.number().min(0).max(1);
const ms = z.number().int().positive();

const AppConfigSchema = z.object({
  version: z.string(),
  models: z.object({
    answer: z.object({
      model: z.string(),
      reasoning: z.object({
        effort: z.enum(["minimal", "low", "medium", "high"]),
        summary: z.enum(["auto", "concise", "detailed"]),
      }),
    }),
    small: z.string(),
    small_effort: z.enum(["minimal", "low", "medium", "high"]),
    vision_diagram: z.string(),
    embedding: z.object({ model: z.string(), dimensions: z.number().int().positive() }),
  }),
  jev: z.object({
    model: z.string().regex(/^jev-\d+\.\d+\.\d+$/, "Jev must be pinned to an exact version"),
    endpoint: z.string().url(),
    relevance_threshold: unit,
    answerable_threshold: unit,
    support_threshold: unit,
    manipulation_threshold: unit,
    max_in_flight: z.number().int().positive(),
  }),
  retrieval: z.object({
    k_each: z.number().int().positive(),
    rrf_k: z.number().int().positive(),
    keep: z.number().int().positive(),
    population_min_hits: z.number().int().positive(),
    /** Most sections the picker may choose (spec 2026-12-11 §5.3). */
    max_sections: z.number().int().positive(),
    /** Chunks the full-text backup ranks before grouping them into sections. */
    fts_k: z.number().int().positive(),
  }),
  context: z.object({ max_tokens: z.number().int().positive() }),
  memory: z.object({ turns: z.number().int().positive(), max_tokens: z.number().int().positive() }),
  answer: z.object({ max_output_tokens: z.number().int().positive() }),
  limits: z.object({
    question_max_chars: z.number().int().positive(),
    questions_per_visitor_per_hour: z.number().int().positive(),
    questions_per_visitor_per_day: z.number().int().positive(),
    questions_per_site_per_day: z.number().int().positive(),
  }),
  timeouts_ms: z.object({
    rewrite: ms,
    embed: ms,
    jev_rerank: ms,
    llm_rerank: ms,
    answerable: ms,
    backup_check: ms,
    answer: ms,
  }),
  // How long a provider that refused for credit (or kept failing) is skipped before trying it again.
  outage: z.object({ pause_ms: ms, failures_to_pause: z.number().int().positive() }),
  session: z.object({ idle_minutes: z.number().int().positive() }),
  ingest: z.object({
    low_text_chars: z.number().int().positive(),
    image_scale: z.number().positive(),
    diagram_max_chars: z.number().int().positive(),
    chunk_max_chars: z.number().int().positive(),
    summary_max_chars: z.number().int().positive(),
  }),
  skeleton: z.object({ show_after_ms: z.number().int().nonnegative() }),
});

export type AppConfig = z.infer<typeof AppConfigSchema>;

// Static imports so every version ships in the serverless bundle.
const VERSIONS: Record<string, unknown> = { v2 };

const cache = new Map<string, AppConfig>();

export function getConfig(version: string = process.env.CONFIG_VERSION ?? "v2"): AppConfig {
  const hit = cache.get(version);
  if (hit) return hit;
  const raw = VERSIONS[version];
  if (!raw) throw new Error(`Unknown CONFIG_VERSION "${version}"`);
  const parsed = AppConfigSchema.parse(raw);
  if (parsed.version !== version) {
    throw new Error(`config/${version}.json declares version "${parsed.version}"`);
  }
  cache.set(version, parsed);
  return parsed;
}

/** The config selected by the validated environment. */
export function appConfig(): AppConfig {
  return getConfig(env().CONFIG_VERSION);
}

const PROMPT_NAME = /^[a-z0-9-]+$/;

/** Reads config/prompts/<name>.md. Names are plain ids, never paths. */
export function loadPrompt(name: string): string {
  if (!PROMPT_NAME.test(name)) throw new Error(`Invalid prompt name "${name}"`);
  return readFileSync(path.join(process.cwd(), "config", "prompts", `${name}.md`), "utf8");
}
