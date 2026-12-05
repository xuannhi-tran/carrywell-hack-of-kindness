import { describe, expect, it } from "vitest";
import { SentenceStream } from "@/lib/protocols/sentenceStream";

const json = JSON.stringify({
  status: "answered",
  sentences: [
    { text: "Give adrenaline 0.5 mg IM.", citations: [{ chunk_id: "a", quote: "adrenaline 0.5 mg IM" }] },
    { text: "Repeat every 5 minutes.", citations: [{ chunk_id: "a", quote: "every 5 minutes" }] },
  ],
  show_full_table_chunk_ids: [],
});

describe("SentenceStream", () => {
  it("knows the status as soon as it is parsed", () => {
    const s = new SentenceStream();
    s.push(json.slice(0, 15));
    expect(s.status()).toBeUndefined();
    s.push(json.slice(15, 30));
    expect(s.status()).toBe("answered");
  });

  it("releases a sentence only once the next one has started or the JSON closes", () => {
    const s = new SentenceStream();
    const cut = json.indexOf("IM.") + 2; // mid-sentence
    expect(s.push(json.slice(0, cut))).toEqual([]);
    const second = json.indexOf('{"text":"Repeat');
    expect(s.push(json.slice(cut, second + 3)).map((x) => x.text)).toEqual(["Give adrenaline 0.5 mg IM."]);
    expect(s.push(json.slice(second + 3)).map((x) => x.text)).toEqual(["Repeat every 5 minutes."]);
    expect(s.draft()?.status).toBe("answered");
  });

  it("returns each sentence once even when fed one character at a time", () => {
    const s = new SentenceStream();
    const out = [...json].flatMap((ch) => s.push(ch));
    expect(out.map((x) => x.text)).toEqual(["Give adrenaline 0.5 mg IM.", "Repeat every 5 minutes."]);
  });
});
