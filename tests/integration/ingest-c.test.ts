import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "@/lib/db/client";
import { ingestDocument } from "@/lib/ingest/run";
import { resetCorpus } from "../helpers/corpus";
import { makePdf } from "../helpers/pdf";

let a: Uint8Array;
let b: Uint8Array;

beforeAll(async () => {
  a = await makePdf(["<h2>1. Purpose</h2><p>How to manage anaphylaxis in adults at this hospital.</p><h2>2. Management</h2><p>Give adrenaline 0.5 mg IM into the anterolateral thigh. Repeat every 5 minutes.</p>"]);
  b = await makePdf(["<h2>1. Purpose</h2><p>How to manage diabetic ketoacidosis in children.</p><h2>2. Insulin</h2><p>Start an insulin infusion at 0.1 units/kg/hour.</p>"]);
}, 60_000);
afterAll(async () => {
  await sql.end();
});
beforeEach(async () => {
  await resetCorpus();
});

const deps = {
  pageMarkdown: async (_img: Buffer, { text }: { text: string }) =>
    text.replace(/^(\d\. [A-Za-z ]+)$/gm, "## $1").replace(/(\d\. (Purpose|Management|Insulin))/g, "\n\n## $1\n\n"),
  contextHeader: async (o: { title: string; version: string; heading: string }) => `${o.title} v${o.version} › ${o.heading}`,
  embedder: async (texts: string[]) => texts.map(() => Array.from({ length: 1536 }, (_, i) => (i === 7 ? 1 : 0))),
  sectionSummary: async (o: { headingPath: string }) => `About ${o.headingPath}`,
  jev: async () => 0.05,
  storage: "none" as const,
};

const entry = (doc: string, title: string, population: string[]) => ({
  doc_number: doc, title, department: "emergency", population, version: "1.0", approved_on: "2026-01-01", review_due: "2028-01-01",
  status: "current" as const, trap_labels: [], sources: [{ title: "Example", url: "https://example.org" }],
});

describe("ingestDocument", () => {
  it("indexes chunks with 1536-dim embeddings and tags, and bumps the corpus version once per run", async () => {
    const [{ v: before }] = await sql<{ v: number }[]>`select corpus_version as v from corpus_state`;
    const r1 = await ingestDocument(entry("WCDH-CLIN-014", "Anaphylaxis Management (Adult)", ["adult"]), a, deps);
    const r2 = await ingestDocument(entry("WCDH-PAED-021", "Diabetic Ketoacidosis (Paediatric)", ["paediatric"]), b, deps);
    expect(r1.chunks + r2.chunks).toBeGreaterThan(1);

    const rows = await sql<{ embed_model: string; dims: number; header: string; population: string[]; drugs: string[]; high_alert: boolean; source_text: string }[]>`
      select embed_model, vector_dims(embedding) as dims, context_header as header, population, drugs, high_alert, source_text from chunks`;
    expect(rows.every((r) => r.embed_model === "text-embedding-3-large@1536" && r.dims === 1536)).toBe(true);
    const insulin = rows.find((r) => r.source_text.includes("0.1 units/kg/hour"))!;
    expect(insulin).toMatchObject({ population: ["paediatric"], drugs: ["insulin"], high_alert: true });
    expect(insulin.header).toContain("Diabetic Ketoacidosis (Paediatric) v1.0 ›");

    const [{ v: after }] = await sql<{ v: number }[]>`select corpus_version as v from corpus_state`;
    expect(after).toBe(before); // bumped by runIngest at the end of a run, not per document
  }, 90_000);

  it("writes a contents-tree summary for every section", async () => {
    await ingestDocument(entry("WCDH-CLIN-014", "Anaphylaxis Management (Adult)", ["adult"]), a, deps);
    const rows = await sql<{ heading_path: string; summary: string }[]>`select heading_path, summary from sections`;
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.summary).toBe(`About ${r.heading_path}`);
  }, 90_000);

  it("re-ingesting the same file adds nothing", async () => {
    await ingestDocument(entry("WCDH-CLIN-014", "Anaphylaxis Management (Adult)", ["adult"]), a, deps);
    const again = await ingestDocument(entry("WCDH-CLIN-014", "Anaphylaxis Management (Adult)", ["adult"]), a, deps);
    expect(again).toMatchObject({ skipped: true, chunks: 0 });
  }, 90_000);
});
