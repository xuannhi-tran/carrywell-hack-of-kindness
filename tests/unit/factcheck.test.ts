import { describe, expect, it } from "vitest";
import { checkNumbersAgainstSource, parseFactSheet, type Fact } from "@/lib/corpus/factSheet";
import { htmlToText } from "@/lib/corpus/sources";

const fact = (quantities: string[]): Fact => ({
  key: "adrenaline_im_adult",
  statement: "Give adrenaline 0.5 mg IM.",
  quantities,
  source_url: "https://example.org/anaphylaxis",
  source_section: "Acute management",
});

const SHEET = `
id: anaphylaxis-adult
doc_number: WCDH-CLIN-014
title: Anaphylaxis Management (Adult)
version: "3.2"
approved_on: 2026-03-01
review_due: 2028-03-01
population: [adult]
department: emergency
sources:
  - title: ASCIA Acute management of anaphylaxis
    url: https://example.org/anaphylaxis
trap_labels: []
facts:
  - key: adrenaline_im_adult
    statement: Give adrenaline 0.5 mg IM into the outer mid-thigh.
    quantities: ["0.5 mg"]
    source_url: https://example.org/anaphylaxis
    source_section: Acute management
`;

describe("checkNumbersAgainstSource", () => {
  it("passes when every quantity appears in the source", () => {
    expect(checkNumbersAgainstSource(fact(["0.5 mg"]), "Adult dose: adrenaline 0.5 mg IM")).toEqual([]);
  });

  it("returns the quantities missing from the source", () => {
    expect(checkNumbersAgainstSource(fact(["0.5 mg"]), "Adult dose: adrenaline 0.3 mg IM")).toEqual(["0.5 mg"]);
  });

  it("checks a bare number (no unit) against the numbers in the source", () => {
    expect(checkNumbersAgainstSource(fact(["7.3"]), "Venous pH <7.3 or bicarbonate <18 mmol/L")).toEqual([]);
    expect(checkNumbersAgainstSource(fact(["7.2"]), "Venous pH <7.3")).toEqual(["7.2"]);
  });

  it("never treats mcg as mg", () => {
    expect(checkNumbersAgainstSource(fact(["500 mcg"]), "500 mg")).toEqual(["500 mcg"]);
    expect(checkNumbersAgainstSource(fact(["500 mcg"]), "500 micrograms")).toEqual([]);
  });
});

describe("parseFactSheet", () => {
  it("parses a valid sheet", () => {
    const s = parseFactSheet(SHEET);
    expect(s.id).toBe("anaphylaxis-adult");
    expect(s.version).toBe("3.2");
    expect(s.facts[0].quantities).toEqual(["0.5 mg"]);
  });

  it("rejects a fact without a source_url", () => {
    expect(() => parseFactSheet(SHEET.replace("    source_url: https://example.org/anaphylaxis\n", ""))).toThrow(/source_url/);
  });
});

describe("htmlToText", () => {
  it("drops scripts and tags and decodes entities", () => {
    expect(htmlToText("<p>Give&nbsp;0.5&nbsp;mg</p><script>var x=1</script><td>IM &amp; IV</td>")).toBe("Give 0.5 mg IM & IV");
  });
});
