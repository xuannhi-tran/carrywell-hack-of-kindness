import "server-only";
import pLimit from "p-limit";
import { z } from "zod";
import { getConfig } from "@/lib/config/config";
import { env } from "@/lib/config/env";
import { log } from "@/lib/log";
import { CreditExhaustedError, isPaused, noteFailure, noteSuccess, pauseProvider } from "./breaker";
import { RetryableError, isRetryableStatus, retryOnce } from "./timeout";

// TypeSafe Jev decision model, pinned (spec §8.4). Every failure surfaces as
// JevUnavailableError so callers can fall back (trust picker order, skip the gate).

export class JevUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "JevUnavailableError";
  }
}

const ResponseSchema = z.object({
  model: z.string(),
  answers: z.object({ q: z.object({ noul: z.number().min(0).max(1) }) }),
});

// One process-wide cap on concurrent Jev requests (spec §8.14).
const limit = pLimit(getConfig().jev.max_in_flight);

async function callOnce(state: string, question: string, timeoutMs: number): Promise<number> {
  const cfg = getConfig().jev;
  const key = env().TYPESAFE_API_KEY;
  if (!key) throw new JevUnavailableError("TYPESAFE_API_KEY is not set");

  let res: Response;
  try {
    res = await fetch(cfg.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: cfg.model,
        state,
        questions: { q: { type: "noul", instructions: question } },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new JevUnavailableError("Jev request failed", { cause: err });
  }

  // Jev doesn't document an out-of-credit error; a refused key (401/402/403) is treated as one.
  if (res.status === 401 || res.status === 402 || res.status === 403) {
    pauseProvider("jev", `HTTP ${res.status}`);
    throw new JevUnavailableError(`Jev HTTP ${res.status}`, { cause: new CreditExhaustedError("jev", `HTTP ${res.status}`) });
  }
  if (isRetryableStatus(res.status)) throw new RetryableError(`Jev HTTP ${res.status}`, res.status);
  if (!res.ok) throw new JevUnavailableError(`Jev HTTP ${res.status}`);

  const parsed = ResponseSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new JevUnavailableError("Jev returned an unexpected response");
  if (parsed.data.model !== cfg.model) log.warn("jev_model_mismatch", { model: parsed.data.model });
  return parsed.data.answers.q.noul;
}

/**
 * Probability (0–1) that `question` holds for `state`. While Jev is paused (out of credit, or after
 * repeated failures) this throws at once instead of calling it.
 */
export async function jevNoul(state: string, question: string, opts: { timeoutMs?: number } = {}): Promise<number> {
  if (isPaused("jev")) throw new JevUnavailableError("Jev is paused", { cause: new CreditExhaustedError("jev", "paused") });
  const timeoutMs = opts.timeoutMs ?? getConfig().timeouts_ms.jev_rerank;
  return limit(async () => {
    try {
      const p = await retryOnce(() => callOnce(state, question, timeoutMs));
      noteSuccess("jev");
      return p;
    } catch (err) {
      if (!isPaused("jev")) noteFailure("jev");
      if (err instanceof JevUnavailableError) throw err;
      throw new JevUnavailableError("Jev unavailable after retry", { cause: err });
    }
  });
}

/** Same question over many states, at most `jev.max_in_flight` at once. */
export function jevMany(items: { state: string }[], question: string, opts?: { timeoutMs?: number }): Promise<number[]> {
  return Promise.all(items.map((it) => jevNoul(it.state, question, opts)));
}
