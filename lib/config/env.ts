import "server-only";
import { z } from "zod";

const boolString = z
  .enum(["true", "false"])
  .transform((v) => v === "true");

// API keys are optional at boot so everything up to the first model call runs
// locally without them; each client throws a clear error when its key is missing.
const optionalKey = z.string().trim().optional().transform((v) => (v ? v : undefined));

const EnvSchema = z.object({
  DATABASE_URL: z.string().url(),
  DATABASE_URL_DIRECT: z.string().url().optional(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  OPENAI_API_KEY: optionalKey,
  TYPESAFE_API_KEY: optionalKey,
  LANGSMITH_TRACING: boolString.default(false),
  LANGSMITH_API_KEY: optionalKey,
  LANGSMITH_ENDPOINT: optionalKey,
  LANGSMITH_PROJECT: z.string().default("carrywell-protocols-dev"),
  SUPABASE_URL: optionalKey,
  SUPABASE_SERVICE_ROLE_KEY: optionalKey,
  ANSWERS_ENABLED: boolString.default(true),
  // Off sends every question to the full-text backup (used to bench the outage path).
  PICKER_ENABLED: boolString.default(true),
  CONFIG_VERSION: z.string().regex(/^v\d+$/).default("v2"),
  HOSPITAL_NAME: z.string().default("Wattle Creek District Hospital"),
  STORAGE_MODE: z.enum(["local", "supabase"]).default("local"),
});

export type Env = z.infer<typeof EnvSchema>;

export function getEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment: ${problems.join("; ")}`);
  }
  return parsed.data;
}

let cached: Env | undefined;

/** Process-wide env, parsed once. */
export function env(): Env {
  cached ??= getEnv();
  return cached;
}
