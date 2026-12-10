import { describe, expect, it } from "vitest";
import { renderTree, type TreeSection } from "@/lib/protocols/tree";

const section = (ref: string, o: Partial<TreeSection> = {}): TreeSection => ({
  ref,
  sectionId: `sec-${ref}`,
  versionId: "ver-1",
  title: "Anaphylaxis Management (Adult)",
  version: "3.2",
  population: ["adult"],
  headingPath: `Heading ${ref}`,
  pageStart: 1,
  pageEnd: 2,
  summary: `Summary of ${ref}`,
  table: false,
  highAlert: false,
  flowchart: false,
  ...o,
});

describe("renderTree", () => {
  it("lists sections in the given order, under one line per protocol", () => {
    const { text } = renderTree([section("S1"), section("S2")], {});
    expect(text.indexOf("Anaphylaxis Management (Adult) v3.2")).toBeLessThan(text.indexOf("S1 "));
    expect(text.indexOf("S1 ")).toBeLessThan(text.indexOf("S2 "));
    expect(text.match(/Anaphylaxis Management \(Adult\) v3\.2/g)).toHaveLength(1);
  });

  it("shows pages, summary and flags on the section line", () => {
    const { text } = renderTree([section("S1", { table: true, highAlert: true, flowchart: true, pageStart: 3, pageEnd: 4 })], {});
    const line = text.split("\n").find((l) => l.includes("S1 "))!;
    expect(line).toContain("Heading S1");
    expect(line).toContain("p3-4");
    expect(line).toContain("[table]");
    expect(line).toContain("[high-alert]");
    expect(line).toContain("[flowchart]");
    expect(line).toContain("Summary of S1");
  });

  it("falls back to the heading when a section has no summary", () => {
    const { text } = renderTree([section("S1", { summary: "", headingPath: "5. Management" })], {});
    const line = text.split("\n").find((l) => l.includes("S1 "))!;
    expect(line.match(/5\. Management/g)).toHaveLength(2);
  });

  it("with a population, keeps that group's protocols and all-groups protocols only", () => {
    const adult = section("S1", { versionId: "a", title: "Adult only", population: ["adult"] });
    const child = section("S2", { versionId: "c", title: "Child only", population: ["paediatric"] });
    const all = section("S3", { versionId: "x", title: "Retrieval and transfer", population: [] });
    const { text, byRef } = renderTree([adult, child, all], { population: "paediatric" });
    expect(text).not.toContain("Adult only");
    expect([...byRef.keys()]).toEqual(["S2", "S3"]);
  });

  it("indexes exactly the rendered sections by ref and by section id", () => {
    const { byRef, bySectionId } = renderTree([section("S1"), section("S2")], {});
    expect(byRef.get("S2")?.sectionId).toBe("sec-S2");
    expect(bySectionId.get("sec-S1")?.ref).toBe("S1");
    expect(byRef.size).toBe(2);
  });
});
