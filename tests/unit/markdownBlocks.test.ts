import { describe, expect, it } from "vitest";
import { markdownBlocks } from "@/components/protocols/markdownBlocks";

describe("markdownBlocks", () => {
  it("splits headings, paragraphs and tables", () => {
    expect(markdownBlocks("### Fluids\nBolus 10 mL/kg.\n\n| Dose | Route |\n|---|---|\n| 10 mL/kg | IV |")).toEqual([
      { kind: "heading", text: "Fluids" },
      { kind: "paragraph", text: "Bolus 10 mL/kg." },
      { kind: "table", head: ["Dose", "Route"], rows: [["10 mL/kg", "IV"]] },
    ]);
  });

  it("reads bullet lists", () => {
    expect(markdownBlocks("- one\n- two")).toEqual([{ kind: "list", items: ["one", "two"] }]);
  });

  it("keeps a line with a stray pipe as a paragraph", () => {
    expect(markdownBlocks("a | b without a table")).toEqual([{ kind: "paragraph", text: "a | b without a table" }]);
  });

  it("keeps markup-looking text as plain text", () => {
    expect(markdownBlocks("<img src=x onerror=alert(1)>")).toEqual([{ kind: "paragraph", text: "<img src=x onerror=alert(1)>" }]);
  });

  it("strips emphasis markers and joins wrapped lines", () => {
    expect(markdownBlocks("Give **10 mL/kg**\nover _5 minutes_.")).toEqual([{ kind: "paragraph", text: "Give 10 mL/kg over 5 minutes." }]);
  });

  it("returns nothing for empty text", () => {
    expect(markdownBlocks("")).toEqual([]);
  });
});
