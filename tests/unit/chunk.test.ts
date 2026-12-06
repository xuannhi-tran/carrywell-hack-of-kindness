import { describe, expect, it } from "vitest";
import { buildSections, chunkSection, tagChunk, tagDraft, type PageInput } from "@/lib/ingest/chunk";
import { readGlossaryFile } from "@/lib/protocols/glossaryFile";

const page = (pageNo: number, markdown: string, over: Partial<PageInput> = {}): PageInput => ({ pageNo, markdown, text: markdown, isDiagram: false, ingestFlags: [], ...over });
const table = (rows: number, from = 1) =>
  ["| Weight | Rate |", "|---|---|", ...Array.from({ length: rows }, (_, i) => `| ${from + i} kg | ${from + i} mL/hr |`)].join("\n");

describe("buildSections", () => {
  it("splits on numbered top-level headings and tracks pages", () => {
    const sections = buildSections([page(1, "Header block text\n\n## 1. Purpose\n\nWhy.\n\n## 2. Scope\n\nWho."), page(2, "More scope.\n\n## 3. Management\n\nGive it.")]);
    expect(sections.map((s) => s.headingPath)).toEqual(["Document details", "1. Purpose", "2. Scope", "3. Management"]);
    expect(sections[2]).toMatchObject({ pageStart: 1, pageEnd: 2 });
  });

  it("skips pages flagged low_text", () => {
    const sections = buildSections([page(1, "## 1. Purpose\n\nWhy."), page(2, "", { ingestFlags: ["low_text"] })]);
    expect(sections.every((s) => s.pageEnd === 1)).toBe(true);
  });
});

describe("chunkSection", () => {
  it("keeps a 6-row table as exactly one chunk", () => {
    const [s] = buildSections([page(1, `## 4. Dosing\n\nIntro line.\n\n${table(6)}\n\nAfter the table.`)]);
    const chunks = chunkSection(s);
    const t = chunks.filter((c) => c.isTable);
    expect(t).toHaveLength(1);
    expect(t[0].displayMd.split("\n").filter((l) => l.startsWith("| ") && l.includes("kg"))).toHaveLength(6);
  });

  it("joins a table split across pages into one chunk spanning both", () => {
    const [s] = buildSections([page(2, `## 4. Dosing\n\n${table(3)}`), page(3, `${table(3, 4)}\n\nNotes.`)]);
    const t = chunkSection(s).filter((c) => c.isTable);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ pageStart: 2, pageEnd: 3 });
  });

  it("starts a new chunk at a page boundary", () => {
    const [s] = buildSections([page(1, "## 5. Monitoring\n\nCheck hourly."), page(2, "Escalate if worse.")]);
    expect(chunkSection(s).map((c) => c.pageStart)).toEqual([1, 2]);
  });
});

describe("tagChunk", () => {
  it("tags drugs and high-alert medicines", () => {
    const tags = tagChunk("Start an insulin infusion at 0.05 units/kg/hour.", readGlossaryFile(), ["insulin"]);
    expect(tags).toEqual({ drugs: ["insulin"], highAlert: true });
  });
});

describe("tagDraft", () => {
  it("tags a dosing table from its section heading when the table never names the drug", () => {
    const md = "| Indication | Dose | Route |\n|---|---|---|\n| Loading for seizure prevention | 4 g | IV |";
    const tags = tagDraft(
      { heading: "C. Magnesium sulfate dosing table (high-alert medicine)", displayMd: md, sourceText: "Indication Dose Route Loading for seizure prevention 4 g IV" },
      readGlossaryFile(),
      ["magnesium sulfate"],
    );
    expect(tags).toEqual({ drugs: ["magnesium sulfate"], highAlert: true });
  });

  it("leaves a document-details table untagged", () => {
    const md = "| Document number | WCDH-OBS-041 |\n|---|---|\n| Approved | 2025-11-03 |";
    const tags = tagDraft({ heading: "Pre-eclampsia and Eclampsia", displayMd: md, sourceText: "Document number WCDH-OBS-041 Approved 2025-11-03" }, readGlossaryFile(), ["magnesium sulfate"]);
    expect(tags).toEqual({ drugs: [], highAlert: false });
  });
});
