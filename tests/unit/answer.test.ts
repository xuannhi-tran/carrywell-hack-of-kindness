import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ContextSection } from "@/lib/protocols/assemble";
import { generateAnswer } from "@/lib/protocols/answer";
import type { Chunk, PipelineEvent } from "@/lib/protocols/types";
import type { ChunkLike } from "@/lib/safety/verify";
import { RESPONSES_URL, responsesBody, responsesStream, testCtx } from "../helpers/openai";
import { makeChunk } from "../helpers/chunks";

const JEV = "https://api.typesafe.ai/v1/systemone";
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const anaph = makeChunk("a", {
  title: "Anaphylaxis Management (Adult)",
  version: "3.2",
  pageStart: 2,
  sourceText: "Give adrenaline 0.5 mg IM into the lateral thigh. Repeat every 5 minutes if no improvement.",
});
const sections: ContextSection[] = [
  { sectionId: anaph.sectionId, versionId: anaph.versionId, title: anaph.title, version: anaph.version, heading: "3", pageStart: 2, pageEnd: 2, rank: 0, chunks: [anaph] },
];
const allowed = new Map<string, ChunkLike>([[anaph.id, { id: anaph.id, sourceText: anaph.sourceText }]]);

function jevSupport(p: number) {
  server.use(http.post(JEV, () => HttpResponse.json({ model: "jev-1.14.0", answers: { q: { noul: p } } })));
}

function modelSays(draft: unknown, reasoning?: string[]) {
  server.use(http.post(RESPONSES_URL, () => responsesStream({ output: JSON.stringify(draft), reasoning })));
}

const sentence = (text: string, quote: string, chunk_id = "a") => ({ text, citations: [{ chunk_id, quote }] });

async function run(possibleConflict = false, extra: Partial<Parameters<typeof generateAnswer>[0]> = {}) {
  const ctx = testCtx();
  const outcome = await generateAnswer({ question: "adrenaline dose", sections, memory: [], possibleConflict, nonce: "n1", ...extra }, allowed, ctx);
  return { outcome, events: ctx.events, types: ctx.events.map((e) => e.type) };
}

const sectionOf = (c: Chunk, rank: number): ContextSection => ({
  sectionId: c.sectionId, versionId: c.versionId, title: c.title, version: c.version, heading: "T", pageStart: c.pageStart, pageEnd: c.pageEnd, rank, chunks: [c],
});
const ownTable = makeChunk("own-tbl", { versionId: anaph.versionId, sectionId: "s-own", isTable: true, highAlert: true, sourceText: "Adrenaline 0.5 mg IM" });
const otherTable = makeChunk("other-tbl", { versionId: "hyperkalaemia-v2", sectionId: "s-other", title: "Hyperkalaemia (Paediatric)", isTable: true, highAlert: true, sourceText: "Insulin 0.1 unit/kg IV bolus" });
const withTables = [...sections, sectionOf(ownTable, 1), sectionOf(otherTable, 2)];
const fullTableIds = (events: PipelineEvent[]) =>
  events.filter((e): e is Extract<PipelineEvent, { type: "full_table" }> => e.type === "full_table").map((e) => e.data.chunk_id);

describe("full tables", () => {
  it("shows a full table only from a protocol that a shown sentence cites", async () => {
    jevSupport(0.9);
    modelSays({ status: "answered", sentences: [sentence("Give adrenaline 0.5 mg IM.", "Give adrenaline 0.5 mg IM")], show_full_table_chunk_ids: ["other-tbl"] });
    const { events } = await run(false, { sections: withTables, highAlertTableIds: ["own-tbl", "other-tbl"] });
    expect(fullTableIds(events)).toEqual(["own-tbl"]);
  });

  it("shows no full table when no sentence passed verification", async () => {
    jevSupport(0.9);
    modelSays({ status: "answered", sentences: [sentence("Give 0.9 mg.", "Give adrenaline 0.5 mg IM")], show_full_table_chunk_ids: [] });
    const { events, outcome } = await run(false, { sections: withTables, highAlertTableIds: ["own-tbl"] });
    expect(outcome.status).toBe("unverified");
    expect(fullTableIds(events)).toEqual([]);
  });
});

describe("support check without Jev", () => {
  /** Jev is down; the answer stream gives `draft`, and the backup checker says `verdict`. */
  function jevDownBackupSays(draft: unknown, verdict: "yes" | "no") {
    server.use(
      http.post(JEV, () => new HttpResponse(null, { status: 503 })),
      http.post(RESPONSES_URL, async ({ request }) => {
        const body = (await request.json()) as { stream?: boolean };
        return body.stream ? responsesStream({ output: JSON.stringify(draft) }) : HttpResponse.json(responsesBody({ verdict }));
      }),
    );
  }
  const draft = { status: "answered", sentences: [sentence("Give adrenaline 0.5 mg IM.", "Give adrenaline 0.5 mg IM")], show_full_table_chunk_ids: [] };

  it("drops a sentence the backup checker says the quote does not support", async () => {
    jevDownBackupSays(draft, "no");
    const { types, outcome } = await run();
    expect(types).toContain("unverified_sentence_dropped");
    expect(outcome.supportSkipped).toBe(0);
    expect(types).toContain("notice");
  });

  it("keeps a sentence the backup checker supports, and says a backup checked it", async () => {
    jevDownBackupSays(draft, "yes");
    const { types, outcome } = await run();
    expect(outcome.sentences).toHaveLength(1);
    expect(types.filter((t) => t === "notice")).toHaveLength(1);
  });
});

describe("generateAnswer", () => {
  it("streams verified sentences with full citations", async () => {
    jevSupport(0.9);
    modelSays({ status: "answered", sentences: [sentence("Give adrenaline 0.5 mg IM.", "Give adrenaline 0.5 mg IM")], show_full_table_chunk_ids: [] });
    const { outcome, events } = await run();
    const s = events.find((e) => e.type === "sentence") as Extract<PipelineEvent, { type: "sentence" }>;
    expect(s.data.text).toBe("Give adrenaline 0.5 mg IM.");
    expect(s.data.citations[0]).toEqual({
      chunk_id: "a", version_id: anaph.versionId, title: "Anaphylaxis Management (Adult)", version: "3.2", page_no: 2, quote: "Give adrenaline 0.5 mg IM", derived: false,
    });
    expect(outcome.status).toBe("answered");
  });

  it("buffers a conflict answer and emits one conflict event, no sentences", async () => {
    jevSupport(0.9);
    modelSays({ status: "conflict", sentences: [sentence("Give adrenaline 0.5 mg IM.", "Give adrenaline 0.5 mg IM")], show_full_table_chunk_ids: [] });
    const { outcome, types } = await run(true);
    expect(types.filter((t) => t === "sentence")).toHaveLength(0);
    expect(types.filter((t) => t === "conflict")).toHaveLength(1);
    expect(types.at(-1)).toBe("conflict");
    expect(outcome.status).toBe("conflict");
  });

  it("shows one passage per protocol in the conflict view", async () => {
    jevSupport(0.9);
    const second = makeChunk("a2", { versionId: anaph.versionId, title: anaph.title, version: anaph.version, sourceText: "Repeat every 5 minutes if no improvement." });
    const withSecond: ContextSection[] = [{ ...sections[0], chunks: [anaph, second] }];
    const allowed2 = new Map<string, ChunkLike>([...allowed, [second.id, { id: second.id, sourceText: second.sourceText }]]);
    modelSays({ status: "conflict", sentences: [sentence("Give adrenaline 0.5 mg IM.", "Give adrenaline 0.5 mg IM"), sentence("Repeat every 5 minutes.", "Repeat every 5 minutes", "a2")], show_full_table_chunk_ids: [] });
    const ctx = testCtx();
    await generateAnswer({ question: "q", sections: withSecond, memory: [], possibleConflict: true, nonce: "n" }, allowed2, ctx);
    const c = ctx.events.find((e) => e.type === "conflict") as Extract<PipelineEvent, { type: "conflict" }>;
    expect(c.data.passages.map((p) => p.version_id)).toEqual([anaph.versionId]);
  });

  it("drops a sentence that cites a chunk outside this turn's context", async () => {
    jevSupport(0.9);
    modelSays({ status: "answered", sentences: [sentence("Give adrenaline 0.5 mg IM.", "Give adrenaline 0.5 mg IM", "zzz"), sentence("Repeat every 5 minutes.", "Repeat every 5 minutes")], show_full_table_chunk_ids: [] });
    const { outcome, events } = await run();
    expect(events.find((e) => e.type === "unverified_sentence_dropped")).toEqual({ type: "unverified_sentence_dropped", data: { index: 0 } });
    expect(outcome.sentences.map((s) => s.text)).toEqual(["Repeat every 5 minutes."]);
    expect(outcome.dropped).toBe(1);
  });

  it("drops a sentence Jev says the quote does not support", async () => {
    jevSupport(0.2);
    modelSays({ status: "answered", sentences: [sentence("Also give steroids.", "Repeat every 5 minutes")], show_full_table_chunk_ids: [] });
    const { types } = await run();
    expect(types).toContain("unverified_sentence_dropped");
    expect(types).not.toContain("sentence");
  });

  it("reports unverified when every sentence is dropped", async () => {
    jevSupport(0.9);
    modelSays({ status: "answered", sentences: [sentence("Give 0.9 mg.", "Give adrenaline 0.5 mg IM")], show_full_table_chunk_ids: [] });
    const { outcome } = await run();
    expect(outcome.status).toBe("unverified");
  });

  it("streams the reasoning summary as thinking events, in order", async () => {
    jevSupport(0.9);
    modelSays({ status: "not_covered", sentences: [], show_full_table_chunk_ids: [] }, ["Looking at ", "section 3."]);
    const { events, outcome } = await run();
    const thinking = events.filter((e) => e.type === "thinking").map((e) => (e as Extract<PipelineEvent, { type: "thinking" }>).data.delta);
    expect(thinking).toEqual(["Looking at ", "section 3."]);
    expect(outcome.thinking).toBe("Looking at section 3.");
    expect(outcome.status).toBe("not_covered");
  });

  it("emits model text containing markup verbatim as a string", async () => {
    jevSupport(0.9);
    const text = "Give adrenaline 0.5 mg IM <script>alert('x')</script>.";
    modelSays({ status: "answered", sentences: [sentence(text, "Give adrenaline 0.5 mg IM")], show_full_table_chunk_ids: [] });
    const { events } = await run();
    const s = events.find((e) => e.type === "sentence") as Extract<PipelineEvent, { type: "sentence" }>;
    expect(s.data.text).toBe(text);
  });

  it("emits the full dosing table for requested high-alert tables", async () => {
    jevSupport(0.9);
    const table: Chunk = makeChunk("t", { versionId: anaph.versionId, isTable: true, highAlert: true, displayMd: "| Weight | Rate |", pageStart: 4 });
    const withTable: ContextSection[] = [...sections, { ...sections[0], sectionId: "st", chunks: [table] }];
    modelSays({ status: "answered", sentences: [sentence("Give adrenaline 0.5 mg IM.", "Give adrenaline 0.5 mg IM")], show_full_table_chunk_ids: ["t"] });
    const { events } = await run(false, { sections: withTable });
    expect(events.find((e) => e.type === "full_table")).toEqual({
      type: "full_table", data: { chunk_id: "t", version_id: table.versionId, page_no: 4, markdown: "| Weight | Rate |" },
    });
  });
});
