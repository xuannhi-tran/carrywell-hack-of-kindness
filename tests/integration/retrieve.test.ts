import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "@/lib/db/client";
import { fallbackRewrite, type Rewrite } from "@/lib/protocols/rewrite";
import { retrieve } from "@/lib/protocols/retrieve";
import { testCtx } from "../helpers/openai";
import { axis, resetCorpus, seedChunk } from "../helpers/corpus";

afterAll(async () => {
  await sql.end();
});
beforeEach(async () => {
  await resetCorpus();
});

function rw(overrides: Partial<Rewrite> = {}): Rewrite {
  return { ...fallbackRewrite("adrenaline anaphylaxis"), fallback: false, ...overrides };
}

/** Embedder stub: always returns the same query vector, counts calls. */
function embedderFor(v: number[]) {
  const e = async (texts: string[]) => {
    e.calls += 1;
    return texts.map(() => v);
  };
  e.calls = 0;
  return e;
}

describe("retrieve", () => {
  it("never returns a chunk from a superseded version", async () => {
    await seedChunk({ docNumber: "D1", title: "Anaphylaxis (Adult)", version: "3.1", status: "superseded", text: "adrenaline anaphylaxis 0.3 mg", embedding: axis(1) });
    const current = await seedChunk({ docNumber: "D1", title: "Anaphylaxis (Adult)", version: "3.2", text: "adrenaline anaphylaxis 0.5 mg", embedding: axis(1) });
    const { candidates } = await retrieve(rw(), { boostSectionIds: [], embedder: embedderFor(axis(1)) }, testCtx());
    expect(candidates.map((c) => c.chunk.id)).toEqual([current.chunkId]);
    expect(candidates[0].chunk).toMatchObject({ title: "Anaphylaxis (Adult)", version: "3.2" });
  });

  it("fuses keyword-only and vector-only matches with RRF, both-match first", async () => {
    const both = await seedChunk({ docNumber: "B", title: "Both", text: "adrenaline anaphylaxis dose", embedding: axis(1) });
    const kwOnly = await seedChunk({ docNumber: "K", title: "Keyword", text: "adrenaline anaphylaxis infusion", embedding: axis(2) });
    const vecOnly = await seedChunk({ docNumber: "V", title: "Vector", text: "unrelated wording entirely", embedding: axis(1, 3) });
    const { candidates } = await retrieve(rw(), { boostSectionIds: [], embedder: embedderFor(axis(1)) }, testCtx());
    const ids = candidates.map((c) => c.chunk.id);
    expect(ids[0]).toBe(both.chunkId);
    expect(ids).toContain(kwOnly.chunkId);
    expect(ids).toContain(vecOnly.chunkId);
    const v = candidates.find((c) => c.chunk.id === vecOnly.chunkId)!;
    expect(v.bm25Rank).toBeNull();
    expect(v.vecRank).not.toBeNull();
  });

  it("re-runs without the population filter when it finds fewer than 5 chunks", async () => {
    await seedChunk({ docNumber: "P1", title: "Paeds", text: "adrenaline anaphylaxis child", embedding: axis(1), population: ["paediatric"] });
    const adult = await seedChunk({ docNumber: "A1", title: "Adult", text: "adrenaline anaphylaxis adult", embedding: axis(1), population: ["adult"] });
    const r = rw({ filters: { population: "paediatric", department: null } });
    const { candidates } = await retrieve(r, { boostSectionIds: [], embedder: embedderFor(axis(1)) }, testCtx());
    expect(candidates.map((c) => c.chunk.id)).toContain(adult.chunkId);
  });

  it("offers a refine option for another patient group found in the candidates", async () => {
    await seedChunk({ docNumber: "A1", title: "Anaphylaxis (Adult)", text: "adrenaline anaphylaxis adult 0.5 mg", embedding: axis(1), population: ["adult"] });
    const child = await seedChunk({ docNumber: "C1", title: "Anaphylaxis (Paediatric)", text: "adrenaline anaphylaxis child 0.01 mg/kg", embedding: axis(1), population: ["paediatric"] });
    const r = rw({ interpretation: { expansions: [], assumed_population: "adult", population_was_stated: false } });
    const { refineOptions } = await retrieve(r, { boostSectionIds: [], embedder: embedderFor(axis(1)) }, testCtx());
    expect(refineOptions).toEqual([{ population: "paediatric", label: "Child", versionIds: [child.versionId] }]);
  });

  it("boosts sections cited in the previous turn", async () => {
    const a = await seedChunk({ docNumber: "A", title: "A", text: "adrenaline anaphylaxis", embedding: axis(1) });
    const b = await seedChunk({ docNumber: "B", title: "B", text: "adrenaline anaphylaxis", embedding: axis(1) });
    const plain = await retrieve(rw(), { boostSectionIds: [], embedder: embedderFor(axis(1)) }, testCtx());
    const loser = plain.candidates[1].chunk.id === a.chunkId ? a : b;
    const boosted = await retrieve(rw(), { boostSectionIds: [loser.sectionId], embedder: embedderFor(axis(1)) }, testCtx());
    expect(boosted.candidates[0].chunk.id).toBe(loser.chunkId);
  });

  it("serves a repeated question from retrieval_cache until corpus_version changes", async () => {
    await seedChunk({ docNumber: "A", title: "A", text: "adrenaline anaphylaxis", embedding: axis(1) });
    const e = embedderFor(axis(1));
    const first = await retrieve(rw(), { boostSectionIds: [], embedder: e }, testCtx());
    const second = await retrieve(rw(), { boostSectionIds: [], embedder: e }, testCtx());
    expect(e.calls).toBe(1);
    expect(second.candidates.map((c) => c.chunk.id)).toEqual(first.candidates.map((c) => c.chunk.id));

    await sql`update corpus_state set corpus_version = corpus_version + 1`;
    await retrieve(rw(), { boostSectionIds: [], embedder: e }, testCtx());
    expect(e.calls).toBe(2);
  });

  it("falls back to keyword search when embedding fails", async () => {
    const a = await seedChunk({ docNumber: "A", title: "A", text: "adrenaline anaphylaxis", embedding: axis(1) });
    const failing = async () => {
      throw new Error("embed timed out");
    };
    const { candidates } = await retrieve(rw(), { boostSectionIds: [], embedder: failing }, testCtx());
    expect(candidates.map((c) => c.chunk.id)).toEqual([a.chunkId]);
    expect(candidates[0].vecRank).toBeNull();
  });
});
