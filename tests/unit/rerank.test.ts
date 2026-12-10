import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { rerankSections, sectionState } from "@/lib/protocols/rerank";
import type { PickedSection } from "@/lib/protocols/retrieve";
import { testCtx } from "../helpers/openai";
import { makeChunk } from "../helpers/chunks";

const JEV = "https://api.typesafe.ai/v1/systemone";
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

/** Jev answers by looking for the section's marker text in the state; counts calls. */
function jevScores(scores: Record<string, number>) {
  let calls = 0;
  server.use(
    http.post(JEV, async ({ request }) => {
      calls += 1;
      const body = (await request.json()) as { state: string };
      const id = Object.keys(scores).find((k) => body.state.includes(`text ${k}1`))!;
      return HttpResponse.json({ model: "jev-1.14.0", answers: { q: { noul: scores[id] } } });
    }),
  );
  return () => calls;
}

const jevDown = () => server.use(http.post(JEV, () => new HttpResponse(null, { status: 503 })));

/** Section `id` with two chunks, `${id}1` and `${id}2`. */
const sec = (id: string): PickedSection => ({
  sectionId: `sec-${id}`,
  ref: `S-${id}`,
  reason: `reason ${id}`,
  chunks: [makeChunk(`${id}1`, { sectionId: `sec-${id}` }), makeChunk(`${id}2`, { sectionId: `sec-${id}` })],
});

describe("rerankSections", () => {
  it("keeps sections Jev scores at or above the threshold, best first, with all their chunks", async () => {
    jevScores({ a: 0.6, b: 0.2, c: 0.9 });
    const { ranked, kept, used } = await rerankSections("q", [sec("a"), sec("b"), sec("c")], testCtx());
    expect(used).toBe("jev");
    expect(kept.map((s) => s.sectionId)).toEqual(["sec-c", "sec-a"]);
    expect(ranked.map((r) => [r.chunk.id, r.relevance, r.sectionRank])).toEqual([
      ["c1", 0.9, 0],
      ["c2", 0.9, 0],
      ["a1", 0.6, 1],
      ["a2", 0.6, 1],
    ]);
  });

  it("trusts the picker's order when Jev is unavailable", async () => {
    jevDown();
    const { ranked, kept, used } = await rerankSections("q", [sec("a"), sec("b")], testCtx());
    expect(used).toBe("order");
    expect(kept.map((s) => s.sectionId)).toEqual(["sec-a", "sec-b"]);
    expect(ranked.map((r) => r.chunk.id)).toEqual(["a1", "a2", "b1", "b2"]);
    expect(ranked.every((r) => r.relevance === null)).toBe(true);
  });

  it("makes no Jev call for no sections", async () => {
    const calls = jevScores({});
    expect(await rerankSections("q", [], testCtx())).toEqual({ ranked: [], kept: [], used: "jev" });
    expect(calls()).toBe(0);
  });
});

describe("sectionState", () => {
  it("is the question, then the section's place in its protocol, then its full text", () => {
    const s = sec("a");
    const state = sectionState("adrenaline dose?", s);
    const c = s.chunks[0];
    expect(state).toBe(`adrenaline dose?\n\n${c.title} v${c.version} › ${c.sectionHeading}\n${s.chunks[0].sourceText}\n${s.chunks[1].sourceText}`);
  });
});
