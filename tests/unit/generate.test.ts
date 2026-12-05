import { describe, expect, it } from "vitest";
import { assertNoNewNumbers, buildManifest } from "@/lib/corpus/generate";
import type { FactSheet } from "@/lib/corpus/factSheet";

const sheet = (over: Partial<FactSheet> = {}): FactSheet => ({
  id: "anaphylaxis-adult",
  doc_number: "WCDH-CLIN-014",
  title: "Anaphylaxis Management (Adult)",
  version: "3.2",
  approved_on: "2026-03-02",
  review_due: "2028-03-02",
  population: ["adult"],
  department: "emergency",
  tier: "main",
  sources: [{ title: "Handbook", url: "https://example.org" }],
  trap_labels: [],
  facts: [{ key: "dose", statement: "Give 0.5 mg IM every 5 minutes.", quantities: ["0.5 mg", "5 minutes"], source_url: "https://example.org", source_section: "x" }],
  ...over,
});

describe("assertNoNewNumbers", () => {
  it("accepts text whose quantities all come from the sheet", () => {
    expect(assertNoNewNumbers("## 3. Management\nGive 0.5 mg IM, repeat every 5 minutes.", sheet())).toEqual([]);
  });

  it("lists a quantity the sheet does not contain", () => {
    expect(assertNoNewNumbers("Give 1 mg IM.", sheet())).toEqual(["1 mg"]);
  });

  it("treats mcg and mg as different", () => {
    expect(assertNoNewNumbers("Give 0.5 mcg IM.", sheet())).toEqual(["0.5 mcg"]);
  });
});

describe("buildManifest", () => {
  it("marks superseded versions and lists trap labels and files", () => {
    const m = buildManifest([sheet(), sheet({ id: "anaphylaxis-adult-v3-1", version: "3.1", superseded_by: "anaphylaxis-adult", trap_labels: ["superseded"] })]);
    expect(m.find((e) => e.id === "anaphylaxis-adult")).toMatchObject({ status: "current", file: "anaphylaxis-adult-v3.2.pdf" });
    expect(m.find((e) => e.id === "anaphylaxis-adult-v3-1")).toMatchObject({ status: "superseded", trap_labels: ["superseded"] });
  });
});
