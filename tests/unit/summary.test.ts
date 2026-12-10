import { describe, expect, it } from "vitest";
import { cleanSummary } from "@/lib/ingest/summary";

// Section summaries steer the picker only; a number in one could leak a dose (spec 2026-12-11 §5.1).

describe("cleanSummary", () => {
  it("keeps a plain one-line summary, trimmed", () => {
    expect(cleanSummary("  Covers insulin infusion rate for children with DKA  ", 160)).toBe(
      "Covers insulin infusion rate for children with DKA",
    );
  });

  it("keeps only the first line", () => {
    expect(cleanSummary("Covers adrenaline for anaphylaxis\nSecond line", 160)).toBe("Covers adrenaline for anaphylaxis");
  });

  it("rejects a summary containing a digit", () => {
    expect(cleanSummary("Give 0.1 units/kg/h", 160)).toBeNull();
  });

  it("rejects an empty summary", () => {
    expect(cleanSummary("   ", 160)).toBeNull();
  });

  it("cuts a long line at a word boundary within the limit", () => {
    const long = "word ".repeat(60).trim(); // 299 chars
    const out = cleanSummary(long, 160)!;
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith("word")).toBe(true);
  });
});
