import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { CreditExhaustedError, isPaused } from "@/lib/ai/breaker";
import { embed, memoryEmbeddingCache } from "@/lib/ai/openai";

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("embed", () => {
  it("requests 1536-dim text-embedding-3-large vectors and caches them", async () => {
    const bodies: { model: string; dimensions: number; input: string[] }[] = [];
    server.use(
      http.post("https://api.openai.com/v1/embeddings", async ({ request }) => {
        const body = (await request.json()) as { model: string; dimensions: number; input: string[] };
        bodies.push(body);
        return HttpResponse.json({
          object: "list",
          model: body.model,
          data: body.input.map((_, index) => ({ object: "embedding", index, embedding: Array(1536).fill(0.01) })),
          usage: { prompt_tokens: 1, total_tokens: 1 },
        });
      }),
    );
    const cache = memoryEmbeddingCache();
    const first = await embed(["adrenaline dose"], { cache });
    expect(first[0]).toHaveLength(1536);
    expect(bodies[0]).toMatchObject({ model: "text-embedding-3-large", dimensions: 1536 });

    const second = await embed(["adrenaline dose", "insulin rate"], { cache });
    expect(second).toHaveLength(2);
    expect(bodies[1].input).toEqual(["insulin rate"]);
  });
});

const EMBEDDINGS = "https://api.openai.com/v1/embeddings";
const openaiError = (status: number, code: string, type: string) =>
  HttpResponse.json({ error: { message: `${code} (test)`, type, code, param: null } }, { status });

describe("out of OpenAI credit", () => {
  it("pauses OpenAI on an out-of-credit 429 and stops calling it", async () => {
    let calls = 0;
    server.use(
      http.post(EMBEDDINGS, () => {
        calls += 1;
        return openaiError(429, "credit_balance_exhausted", "insufficient_quota");
      }),
    );
    await expect(embed(["a"], { cache: memoryEmbeddingCache() })).rejects.toBeInstanceOf(CreditExhaustedError);
    expect(calls).toBe(1);
    await expect(embed(["b"], { cache: memoryEmbeddingCache() })).rejects.toBeInstanceOf(CreditExhaustedError);
    expect(calls).toBe(1);
  });

  it("treats a spend limit the same way", async () => {
    server.use(http.post(EMBEDDINGS, () => openaiError(429, "project_spend_limit_exceeded", "insufficient_quota")));
    await expect(embed(["a"], { cache: memoryEmbeddingCache() })).rejects.toBeInstanceOf(CreditExhaustedError);
  });

  it("still retries an ordinary rate limit once, without pausing", async () => {
    let calls = 0;
    server.use(
      http.post(EMBEDDINGS, () => {
        calls += 1;
        return openaiError(429, "rate_limit_exceeded", "requests");
      }),
    );
    await expect(embed(["a"], { cache: memoryEmbeddingCache() })).rejects.not.toBeInstanceOf(CreditExhaustedError);
    expect(calls).toBe(2);
    expect(isPaused("openai")).toBe(false);
  });
});
