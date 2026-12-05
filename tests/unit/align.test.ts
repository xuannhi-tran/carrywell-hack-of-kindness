import { describe, expect, it } from "vitest";
import { alignSourceText } from "@/lib/ingest/align";
import { quoteInSource } from "@/lib/safety/quotes";

describe("alignSourceText", () => {
  const pageText = "4. Dosing Medicine Dose Route Insulin 0.1 units/kg/hour IV infusion Potassium chloride 40 mmol/L IV fluid Notes follow here.";

  it("returns the page-text span that a markdown table row came from", () => {
    const src = alignSourceText("| Insulin | 0.1 units/kg/hour | IV infusion |", [pageText]);
    expect(quoteInSource("Insulin 0.1 units/kg/hour IV infusion", src)).toBe(true);
    expect(src.length).toBeLessThan(pageText.length);
  });

  it("falls back to the whole page text when it cannot anchor", () => {
    expect(alignSourceText("Completely different words entirely here", [pageText])).toBe(pageText);
  });
});
