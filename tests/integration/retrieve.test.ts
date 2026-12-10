import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "@/lib/db/client";
import { fallbackRewrite, type Rewrite } from "@/lib/protocols/rewrite";
import { retrieve, toCandidates } from "@/lib/protocols/retrieve";
import { loadTreeSections, renderTree, type RenderedTree } from "@/lib/protocols/tree";
import { testCtx } from "../helpers/openai";
import { resetCorpus, seedChunk } from "../helpers/corpus";

afterAll(async () => {
  await resetCorpus();
  await sql.end();
});
beforeEach(async () => {
  await resetCorpus();
});

function rw(overrides: Partial<Rewrite> = {}): Rewrite {
  return { ...fallbackRewrite("adrenaline anaphylaxis"), fallback: false, ...overrides };
}

async function tree(): Promise<RenderedTree> {
  return renderTree(await loadTreeSections(), {});
}
const refOf = (t: RenderedTree, title: string) => [...t.byRef.values()].find((s) => s.title === title)!.ref;

describe("retrieve: picker path", () => {
  it("returns the picked sections in the model's order, with their chunks and reasons", async () => {
    const a = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "adrenaline IM" });
    const s = await seedChunk({ docNumber: "S", title: "Snakebite", text: "antivenom" });
    const t = await tree();
    const r = await retrieve(rw({ sections: [{ ref: refOf(t, "Snakebite"), reason: "antivenom" }, { ref: refOf(t, "Anaphylaxis"), reason: "adrenaline" }] }), t, testCtx());
    expect(r.path).toBe("picker");
    expect(r.sections.map((x) => [x.sectionId, x.reason])).toEqual([
      [s.sectionId, "antivenom"],
      [a.sectionId, "adrenaline"],
    ]);
    expect(r.sections[0].chunks.map((c) => c.id)).toEqual([s.chunkId]);
    expect(r.sections[0].ref).toBe(refOf(t, "Snakebite"));
  });

  it("passes refine options from other-group picks through", async () => {
    await seedChunk({ docNumber: "A", title: "Anaphylaxis (Adult)", text: "adrenaline", population: ["adult"] });
    const child = await seedChunk({ docNumber: "P", title: "Anaphylaxis (Paediatric)", text: "adrenaline", population: ["paediatric"] });
    const t = await tree();
    const r = await retrieve(
      rw({
        sections: [{ ref: refOf(t, "Anaphylaxis (Adult)"), reason: "dose" }],
        other_groups: [{ population: "paediatric", refs: [refOf(t, "Anaphylaxis (Paediatric)")] }],
      }),
      t,
      testCtx(),
    );
    expect(r.refineOptions).toEqual([{ population: "paediatric", label: "Child", versionIds: [child.versionId] }]);
  });
});

describe("retrieve: full-text search", () => {
  it("runs as a second opinion when the picker picks nothing", async () => {
    await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "adrenaline IM" });
    const s = await seedChunk({ docNumber: "S", title: "Snakebite", text: "give antivenom for envenomation" });
    const r = await retrieve(rw({ sections: [], keyword_query: "antivenom" }), await tree(), testCtx());
    expect(r.path).toBe("picker_empty_fts");
    expect(r.sections.map((x) => x.sectionId)).toEqual([s.sectionId]);
    expect(r.sections[0]).toMatchObject({ ref: null, reason: null });
    expect(r.refineOptions).toEqual([]);
  });

  // A warm instance can still hold the tree from before a re-ingest superseded the picked version.
  it("runs as a second opinion when every picked section has been superseded since the tree was read", async () => {
    const old = await seedChunk({ docNumber: "S", title: "Snakebite", version: "1.0", text: "give antivenom" });
    const t = await tree();
    await sql`update document_versions set status = 'superseded' where id = ${old.versionId}`;
    const fresh = await seedChunk({ docNumber: "S", title: "Snakebite", version: "2.0", text: "give antivenom early" });
    const r = await retrieve(rw({ sections: [{ ref: refOf(t, "Snakebite"), reason: "antivenom" }], keyword_query: "antivenom" }), t, testCtx());
    expect(r.path).toBe("picker_empty_fts");
    expect(r.sections.map((x) => x.sectionId)).toEqual([fresh.sectionId]);
  });

  it("is the backup when the rewrite fell back", async () => {
    const s = await seedChunk({ docNumber: "S", title: "Snakebite", text: "give antivenom" });
    const r = await retrieve({ ...fallbackRewrite("antivenom"), fallback: true }, await tree(), testCtx());
    expect(r.path).toBe("fts_backup");
    expect(r.sections.map((x) => x.sectionId)).toEqual([s.sectionId]);
  });

  it("is the backup when there is no tree (picker switched off)", async () => {
    await seedChunk({ docNumber: "S", title: "Snakebite", text: "give antivenom" });
    const r = await retrieve(rw({ keyword_query: "antivenom", sections: [{ ref: "S1", reason: "x" }] }), null, testCtx());
    expect(r.path).toBe("fts_backup");
    expect(r.sections).toHaveLength(1);
  });

  it("never returns a superseded version", async () => {
    await seedChunk({ docNumber: "D1", title: "Anaphylaxis", version: "3.1", status: "superseded", text: "adrenaline anaphylaxis old" });
    const current = await seedChunk({ docNumber: "D1", title: "Anaphylaxis", version: "3.2", text: "adrenaline anaphylaxis new" });
    const r = await retrieve(rw({ keyword_query: "adrenaline anaphylaxis" }), null, testCtx());
    expect(r.sections.map((x) => x.sectionId)).toEqual([current.sectionId]);
  });

  it("searches sub-questions too, ranking sections by their best chunk", async () => {
    const a = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "adrenaline adrenaline anaphylaxis" });
    const s = await seedChunk({ docNumber: "S", title: "Snakebite", text: "antivenom" });
    const r = await retrieve(rw({ keyword_query: "adrenaline anaphylaxis", sub_questions: ["antivenom"] }), null, testCtx());
    expect(r.sections.map((x) => x.sectionId)).toEqual([a.sectionId, s.sectionId]);
  });

  it("filters by a population the doctor chose, without re-searching", async () => {
    await seedChunk({ docNumber: "A", title: "Anaphylaxis (Adult)", text: "adrenaline", population: ["adult"] });
    const child = await seedChunk({ docNumber: "P", title: "Anaphylaxis (Paediatric)", text: "adrenaline", population: ["paediatric"] });
    const r = await retrieve(rw({ keyword_query: "adrenaline" }), null, testCtx(), "paediatric");
    expect(r.sections.map((x) => x.sectionId)).toEqual([child.sectionId]);
  });

  it("stops at the section limit", async () => {
    for (const n of ["A", "B", "C", "D", "E", "F", "G"]) {
      await seedChunk({ docNumber: n, title: `Protocol ${n}`, text: "adrenaline" });
    }
    const r = await retrieve(rw({ keyword_query: "adrenaline" }), null, testCtx());
    expect(r.sections).toHaveLength(testCtx().cfg.retrieval.max_sections);
  });
});

describe("toCandidates", () => {
  it("lists chunks in section order, with each section's rank", async () => {
    const a = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "adrenaline" });
    const s = await seedChunk({ docNumber: "S", title: "Snakebite", text: "antivenom" });
    const t = await tree();
    const r = await retrieve(rw({ sections: [{ ref: refOf(t, "Snakebite"), reason: "" }, { ref: refOf(t, "Anaphylaxis"), reason: "" }] }), t, testCtx());
    expect(toCandidates(r.sections).map((c) => [c.chunk.id, c.sectionRank])).toEqual([
      [s.chunkId, 0],
      [a.chunkId, 1],
    ]);
  });
});
