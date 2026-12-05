import { describe, expect, it } from "vitest";
import { verifySentence, type ChunkLike } from "@/lib/safety/verify";

const chunk = (id: string, sourceText: string): [string, ChunkLike] => [id, { id, sourceText }];

describe("verifySentence", () => {
  const allowed = new Map<string, ChunkLike>([
    chunk("c1", "Give adrenaline 0.5 mg IM into the lateral thigh. Repeat every 5 minutes."),
    chunk("c2", "Insulin infusion: 0.05 units/kg/hour."),
  ]);

  it("passes a sentence whose numbers are all in its quote", () => {
    const s = { text: "Give adrenaline 0.5 mg IM.", citations: [{ chunk_id: "c1", quote: "Give adrenaline 0.5 mg IM" }] };
    expect(verifySentence(s, allowed)).toEqual({ ok: true });
  });

  it("rejects mcg when the quote says mg", () => {
    const s = { text: "Give 0.5 mcg.", citations: [{ chunk_id: "c1", quote: "Give adrenaline 0.5 mg IM" }] };
    expect(verifySentence(s, allowed)).toEqual({ ok: false, reason: "number_not_in_quote" });
  });

  it("rejects a computed dose", () => {
    const s = {
      text: "For an 18 kg child that is 0.9 units/hour.",
      citations: [{ chunk_id: "c2", quote: "0.05 units/kg/hour" }],
    };
    expect(verifySentence(s, allowed)).toEqual({ ok: false, reason: "number_not_in_quote" });
  });

  it("rejects a citation to a chunk outside the allow-list", () => {
    const s = { text: "Give it.", citations: [{ chunk_id: "c9", quote: "Give it" }] };
    expect(verifySentence(s, allowed)).toEqual({ ok: false, reason: "unknown_chunk" });
  });

  it("rejects a sentence with no citations", () => {
    expect(verifySentence({ text: "Give it.", citations: [] }, allowed)).toEqual({ ok: false, reason: "no_citation" });
  });

  it("rejects a quote that is not in the chunk", () => {
    const s = { text: "Give 5 mg IV.", citations: [{ chunk_id: "c1", quote: "Give adrenaline 5 mg IV" }] };
    expect(verifySentence(s, allowed)).toEqual({ ok: false, reason: "quote_not_found" });
  });

  it("rejects a bare number that is not in the quote", () => {
    const s = { text: "Repeat 3 times.", citations: [{ chunk_id: "c1", quote: "Repeat every 5 minutes" }] };
    expect(verifySentence(s, allowed)).toEqual({ ok: false, reason: "number_not_in_quote" });
  });
});
