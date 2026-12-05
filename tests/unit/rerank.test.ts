import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { rerankWithFallback } from "@/lib/protocols/rerank";
import { RESPONSES_URL, responsesBody, testCtx } from "../helpers/openai";
import { makeCandidate } from "../helpers/chunks";

const JEV = "https://api.typesafe.ai/v1/systemone";
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

/** Jev answers by looking for the chunk's marker text in the state. */
function jevScores(scores: Record<string, number>) {
  server.use(
    http.post(JEV, async ({ request }) => {
      const body = (await request.json()) as { state: string };
      const id = Object.keys(scores).find((k) => body.state.includes(`text ${k}`))!;
      return HttpResponse.json({ model: "jev-1.14.0", answers: { q: { noul: scores[id] } } });
    }),
  );
}

const jevDown = () => server.use(http.post(JEV, () => new HttpResponse(null, { status: 503 })));

const cands = () => [makeCandidate("a", 0.03), makeCandidate("b", 0.02), makeCandidate("c", 0.01)];

describe("rerankWithFallback", () => {
  it("keeps Jev scores at or above the threshold, best first", async () => {
    jevScores({ a: 0.9, b: 0.2, c: 0.7 });
    const { ranked, used } = await rerankWithFallback("adrenaline dose", cands(), testCtx());
    expect(used).toBe("jev");
    expect(ranked.map((r) => r.chunk.id)).toEqual(["a", "c"]);
    expect(ranked.map((r) => r.relevance)).toEqual([0.9, 0.7]);
  });

  it("keeps nothing when every passage is below the threshold", async () => {
    jevScores({ a: 0.1, b: 0.2, c: 0.3 });
    const { ranked, used } = await rerankWithFallback("q", cands(), testCtx());
    expect(used).toBe("jev");
    expect(ranked).toEqual([]);
  });

  it("falls back to the gpt-5-mini reranker when Jev is unavailable", async () => {
    jevDown();
    server.use(
      http.post(RESPONSES_URL, () =>
        HttpResponse.json(
          responsesBody({
            scores: [
              { id: "p1", score: 1, reason: "off topic" },
              { id: "p2", score: 3, reason: "dose table" },
              { id: "p3", score: 2, reason: "related" },
            ],
          }),
        ),
      ),
    );
    const { ranked, used } = await rerankWithFallback("q", cands(), testCtx());
    expect(used).toBe("llm");
    expect(ranked.map((r) => r.chunk.id)).toEqual(["b", "c"]);
  });

  it("falls back to RRF order, first 8, when both rerankers fail", async () => {
    jevDown();
    server.use(http.post(RESPONSES_URL, () => new HttpResponse(null, { status: 500 })));
    const many = Array.from({ length: 10 }, (_, i) => makeCandidate(`x${i}`, 1 - i / 100));
    const { ranked, used } = await rerankWithFallback("q", many, testCtx());
    expect(used).toBe("rrf");
    expect(ranked.map((r) => r.chunk.id)).toEqual(many.slice(0, 8).map((c) => c.chunk.id));
  });
});
