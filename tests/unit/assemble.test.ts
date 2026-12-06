import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { assemble, formatContext, isAnswerable, type AssembleDeps } from "@/lib/protocols/assemble";
import type { Chunk, Ranked } from "@/lib/protocols/types";
import { testCtx } from "../helpers/openai";
import { makeChunk } from "../helpers/chunks";

const JEV = "https://api.typesafe.ai/v1/systemone";
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const ranked = (chunk: Chunk, relevance: number): Ranked => ({ chunk, rrfScore: 0.01, bm25Rank: 1, vecRank: 1, relevance });

/** Deps backed by an in-memory corpus: chunks grouped by section, tables by version. */
function depsFor(all: Chunk[]): AssembleDeps {
  return {
    async loadSectionChunks(sectionIds) {
      const m = new Map<string, Chunk[]>();
      for (const id of sectionIds) m.set(id, all.filter((c) => c.sectionId === id));
      return m;
    },
    async loadTableChunks(versionIds) {
      return all.filter((c) => c.isTable && versionIds.includes(c.versionId));
    },
  };
}

describe("assemble", () => {
  it("expands three chunks of one section into one context section", async () => {
    const s = { sectionId: "s1", versionId: "v1" };
    const chunks = ["a", "b", "c"].map((id) => makeChunk(id, s));
    const out = await assemble(chunks.map((c, i) => ranked(c, 0.9 - i / 10)), testCtx(), depsFor(chunks));
    expect(out.sections).toHaveLength(1);
    expect(out.sections[0].chunks.map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect([...out.allowedChunks.keys()].sort()).toEqual(["a", "b", "c"]);
  });

  it("includes the whole parent section, not only the kept chunk", async () => {
    const kept = makeChunk("k", { sectionId: "s1", versionId: "v1" });
    const sibling = makeChunk("sib", { sectionId: "s1", versionId: "v1" });
    const out = await assemble([ranked(kept, 0.9)], testCtx(), depsFor([kept, sibling]));
    expect(out.allowedChunks.has("sib")).toBe(true);
  });

  it("drops the lowest-ranked section first when over the token budget", async () => {
    const big = "word ".repeat(7000); // ~8,750 tokens at 4 chars/token
    const top = makeChunk("top", { sectionId: "s1", versionId: "v1", sourceText: big, displayMd: "" });
    const low = makeChunk("low", { sectionId: "s2", versionId: "v2", sourceText: big, displayMd: "" });
    const out = await assemble([ranked(top, 0.9), ranked(low, 0.6)], testCtx(), depsFor([top, low]));
    expect(out.sections.map((s) => s.sectionId)).toEqual(["s1"]);
    expect(out.tokenCount).toBeLessThanOrEqual(12000);
  });

  it("pulls in the full dosing table of a high-alert protocol", async () => {
    const insulin = makeChunk("ins", { sectionId: "s1", versionId: "dka", highAlert: true, drugs: ["insulin"], sourceText: "insulin infusion 0.05 units/kg/hour" });
    const table = makeChunk("tbl", { sectionId: "s9", versionId: "dka", isTable: true, highAlert: true, drugs: ["insulin"] });
    const out = await assemble([ranked(insulin, 0.9)], testCtx(), depsFor([insulin, table]));
    expect(out.highAlertTables.map((c) => c.id)).toEqual(["tbl"]);
    expect(out.allowedChunks.has("tbl")).toBe(true);
  });

  it("leaves out the protocol's other tables, such as its document details", async () => {
    const insulin = makeChunk("ins", { sectionId: "s1", versionId: "dka", highAlert: true, drugs: ["insulin"] });
    const details = makeChunk("meta", { sectionId: "s0", versionId: "dka", isTable: true, highAlert: false, drugs: [], sourceText: "Document number WCDH-PAED-021 Version 1.4" });
    const dosing = makeChunk("tbl", { sectionId: "s9", versionId: "dka", isTable: true, highAlert: true, drugs: ["insulin"] });
    const out = await assemble([ranked(insulin, 0.9)], testCtx(), depsFor([insulin, details, dosing]));
    expect(out.highAlertTables.map((c) => c.id)).toEqual(["tbl"]);
  });

  it("flags a possible conflict between two protocols", async () => {
    const sepsis = makeChunk("sep", { sectionId: "s1", versionId: "sepsis-paeds", drugs: ["sodium chloride"], population: ["paediatric"], sourceText: "bolus sodium chloride 0.9% 10 mL/kg" });
    const fluids = makeChunk("flu", { sectionId: "s2", versionId: "fluids-paeds", drugs: ["sodium chloride"], population: ["paediatric"], sourceText: "bolus sodium chloride 0.9% 20 mL/kg" });
    const out = await assemble([ranked(sepsis, 0.9), ranked(fluids, 0.8)], testCtx(), depsFor([sepsis, fluids]));
    expect(out.possibleConflict).toBe(true);
  });
});

describe("formatContext", () => {
  it("lists every chunk with its id, page and both texts", () => {
    const c = makeChunk("a", { title: "Anaphylaxis", version: "3.2", pageStart: 2, displayMd: "**Give** 0.5 mg", sourceText: "Give 0.5 mg" });
    const json = JSON.parse(formatContext([{ sectionId: "s", versionId: "v", title: "Anaphylaxis", version: "3.2", heading: "3", pageStart: 2, pageEnd: 2, rank: 0, chunks: [c] }]));
    expect(json).toEqual([{ chunk_id: "a", title: "Anaphylaxis", version: "3.2", page: 2, text: "**Give** 0.5 mg", source_text: "Give 0.5 mg" }]);
  });
});

describe("isAnswerable", () => {
  it("is false below the answerability threshold", async () => {
    server.use(http.post(JEV, () => HttpResponse.json({ model: "jev-1.14.0", answers: { q: { noul: 0.2 } } })));
    await expect(isAnswerable("q", "[]", testCtx())).resolves.toEqual({ answerable: false, skipped: false, p: 0.2 });
  });

  it("lets the answer through, marked skipped, when Jev is unavailable", async () => {
    server.use(http.post(JEV, () => new HttpResponse(null, { status: 503 })));
    await expect(isAnswerable("q", "[]", testCtx())).resolves.toEqual({ answerable: true, skipped: true });
  });
});
