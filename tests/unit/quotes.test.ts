import { describe, expect, it } from "vitest";
import { normaliseForMatch, quoteInSource } from "@/lib/safety/quotes";

describe("quoteInSource", () => {
  it("matches across case and repeated whitespace", () => {
    expect(quoteInSource("Give adrenaline 0.5 mg IM", "…give  adrenaline 0.5 mg IM (0.5 mL…")).toBe(true);
  });

  it("matches a markdown table row against plain source text with a dash variant", () => {
    expect(quoteInSource("| 0.05–0.1 units/kg/hour |", "infusion 0.05-0.1 units/kg/hour")).toBe(true);
  });

  it("rejects a quote that is not in the source", () => {
    expect(quoteInSource("Give adrenaline 5 mg IV", "Give adrenaline 0.5 mg IM")).toBe(false);
  });

  it("rejects an empty quote", () => {
    expect(quoteInSource("   ", "anything")).toBe(false);
  });
});

describe("normaliseForMatch", () => {
  it("unifies curly quotes", () => {
    expect(normaliseForMatch("“Don’t”")).toBe('"don\'t"');
  });
});
