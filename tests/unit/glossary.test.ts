import { describe, expect, it } from "vitest";
import { matchGlossary } from "@/lib/protocols/glossary";
import { readGlossaryFile } from "@/lib/protocols/glossaryFile";

const entries = readGlossaryFile();

describe("matchGlossary", () => {
  it("flags MS as a dangerous abbreviation with both readings", () => {
    const m = matchGlossary("MS for pre-eclampsia", entries);
    expect(m.dangerous[0]).toEqual({ term: "MS", options: ["magnesium sulfate", "morphine sulfate"] });
  });

  it("expands an ordinary abbreviation for the Read as line", () => {
    const m = matchGlossary("AF rate control", entries);
    expect(m.expansions[0].readAs).toBe("atrial fibrillation");
    expect(m.expansions[0].alternatives).toContain("atrial flutter");
    expect(m.dangerous).toEqual([]);
  });

  it("maps epinephrine and the misspelling adrenalin to adrenaline (Review Focus 1)", () => {
    expect(matchGlossary("epinephrine dose anaphylaxis", entries).synonyms).toContain("adrenaline");
    expect(matchGlossary("adrenalin dose", entries).synonyms).toContain("adrenaline");
  });

  it("matches whole words case-insensitively", () => {
    expect(matchGlossary("ms dose", entries).dangerous).toHaveLength(1);
    expect(matchGlossary("MSc nurse asked", entries).dangerous).toEqual([]);
  });

  it("finds nothing in a plain question", () => {
    expect(matchGlossary("adrenaline dose", entries)).toEqual({ dangerous: [], expansions: [], synonyms: [] });
  });
});

describe("glossary file", () => {
  it("marks insulin as a high-alert drug", () => {
    expect(entries.find((e) => e.term === "insulin")?.isHighAlertDrug).toBe(true);
  });
});
