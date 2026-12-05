// Stage budgets and the single retry every model call gets (spec §8.10, §8.14).

export class TimeoutError extends Error {
  constructor(public readonly label: string, public readonly ms: number) {
    super(`${label} timed out after ${ms} ms`);
    this.name = "TimeoutError";
  }
}

export function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(label, ms)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

export class RetryableError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "RetryableError";
  }
}

/** 429 and 5xx are worth one more try; other statuses are not. */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs `fn`, and once more after a short jittered pause if it throws a RetryableError. */
export async function retryOnce<T>(fn: () => Promise<T>, baseDelayMs = 100): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!(err instanceof RetryableError)) throw err;
    await sleep(baseDelayMs + Math.random() * baseDelayMs);
    return fn();
  }
}
