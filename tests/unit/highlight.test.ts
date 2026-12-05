import { describe, expect, it } from "vitest";
import { findQuoteRanges, highlightItem } from "@/components/protocols/highlight";

describe("findQuoteRanges", () => {
  it("returns one range per PDF.js text item the quote spans", () => {
    const items = [{ str: "4.2 Fluids. Commence at " }, { str: "0.5–1 mL/kg/hour" }, { str: " and review hourly." }];
    expect(findQuoteRanges(items, "Commence at 0.5-1 mL/kg/hour and review")).toEqual([
      { itemIndex: 0, start: 12, end: 24 },
      { itemIndex: 1, start: 0, end: 16 },
      { itemIndex: 2, start: 0, end: 11 },
    ]);
  });

  it("matches across case and spacing differences", () => {
    expect(findQuoteRanges([{ str: "Give  ADRENALINE 0.5 mg" }], "give adrenaline 0.5 mg")).toEqual([{ itemIndex: 0, start: 0, end: 23 }]);
  });

  it("returns nothing when the quote is not on the page", () => {
    expect(findQuoteRanges([{ str: "Give adrenaline 0.5 mg" }], "Give adrenaline 5 mg IV")).toEqual([]);
  });
});

describe("highlightItem", () => {
  it("wraps the matched span in a mark and escapes PDF text", () => {
    expect(highlightItem("a <b> c", [{ itemIndex: 0, start: 2, end: 5 }], 0)).toBe("a <mark>&lt;b&gt;</mark> c");
    expect(highlightItem("<x>", [], 0)).toBe("&lt;x&gt;");
  });
});
