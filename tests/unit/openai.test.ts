import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { CreditExhaustedError, isPaused } from "@/lib/ai/breaker";
import { asRetryable, openai } from "@/lib/ai/openai";
import { retryOnce } from "@/lib/ai/timeout";
import { RESPONSES_URL } from "../helpers/openai";

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

/** One small model call, wrapped the way every stage wraps its calls. */
const call = () => retryOnce(() => asRetryable(() => openai().responses.create({ model: "gpt-5-mini", input: "x" })));
const openaiError = (status: number, code: string, type: string) =>
  HttpResponse.json({ error: { message: `${code} (test)`, type, code, param: null } }, { status });

describe("out of OpenAI credit", () => {
  it("pauses OpenAI on an out-of-credit 429 and stops calling it", async () => {
    let calls = 0;
    server.use(
      http.post(RESPONSES_URL, () => {
        calls += 1;
        return openaiError(429, "credit_balance_exhausted", "insufficient_quota");
      }),
    );
    await expect(call()).rejects.toBeInstanceOf(CreditExhaustedError);
    expect(calls).toBe(1);
    await expect(call()).rejects.toBeInstanceOf(CreditExhaustedError);
    expect(calls).toBe(1);
  });

  it("treats a spend limit the same way", async () => {
    server.use(http.post(RESPONSES_URL, () => openaiError(429, "project_spend_limit_exceeded", "insufficient_quota")));
    await expect(call()).rejects.toBeInstanceOf(CreditExhaustedError);
  });

  it("still retries an ordinary rate limit once, without pausing", async () => {
    let calls = 0;
    server.use(
      http.post(RESPONSES_URL, () => {
        calls += 1;
        return openaiError(429, "rate_limit_exceeded", "requests");
      }),
    );
    await expect(call()).rejects.not.toBeInstanceOf(CreditExhaustedError);
    expect(calls).toBe(2);
    expect(isPaused("openai")).toBe(false);
  });
});
