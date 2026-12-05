import "server-only";
import { Client } from "langsmith";
import { getCurrentRunTree, traceable } from "langsmith/traceable";
import { env } from "@/lib/config/env";

// LangSmith tracing (spec §12). Only scrubbed text ever reaches a trace.

export type RunType = "chain" | "llm" | "retriever" | "tool" | "embedding" | "parser";

let client: Client | undefined;

export function tracingEnabled(): boolean {
  const e = env();
  return e.LANGSMITH_TRACING && Boolean(e.LANGSMITH_API_KEY);
}

/** Shared client; undefined when tracing is off (no key, or LANGSMITH_TRACING=false). */
export function lsClient(): Client | undefined {
  if (!tracingEnabled()) return undefined;
  const e = env();
  client ??= new Client({ apiKey: e.LANGSMITH_API_KEY, apiUrl: e.LANGSMITH_ENDPOINT });
  return client;
}

/** Wraps `fn` as a child run named `name`; a plain call when tracing is off. */
export function traced<A extends unknown[], R>(
  name: string,
  runType: RunType,
  fn: (...args: A) => Promise<R>,
): (...args: A) => Promise<R> {
  const c = lsClient();
  if (!c) return fn;
  return traceable(fn, {
    name,
    run_type: runType,
    client: c,
    project_name: env().LANGSMITH_PROJECT,
  }) as unknown as (...args: A) => Promise<R>;
}

export async function flushTraces(): Promise<void> {
  await client?.awaitPendingTraceBatches();
}

/** Id of the LangSmith run currently executing (inside a traced function), if any. */
export function currentRunId(): string | undefined {
  try {
    return getCurrentRunTree(true)?.id;
  } catch {
    return undefined;
  }
}
