import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "@/lib/db/client";
import { extractPages, pageImages } from "@/lib/ingest/extract";
import { ingestPages } from "@/lib/ingest/pages";
import { registerVersion, type VersionMeta } from "@/lib/ingest/register";
import { numberGuard } from "@/lib/ingest/vision";
import { resetCorpus } from "../helpers/corpus";
import { SCANNED_PAGE, makePdf } from "../helpers/pdf";

let mini: Uint8Array;
let miniV2: Uint8Array;
let scanned: Uint8Array;

const meta = (version: string, over: Partial<VersionMeta> = {}): VersionMeta => ({
  doc_number: "WCDH-CLIN-014",
  title: "Anaphylaxis Management (Adult)",
  department: "emergency",
  population: ["adult"],
  version,
  approved_on: "2026-03-02",
  review_due: "2028-03-02",
  status: "current",
  trap_labels: [],
  sources: [{ title: "Handbook", url: "https://example.org" }],
  ...over,
});

beforeAll(async () => {
  mini = await makePdf(["<h2>3. Immediate management</h2><p>Give adrenaline 0.5 mg IM into the anterolateral thigh.</p>", "<p>Repeat every 5 minutes.</p>"]);
  miniV2 = await makePdf(["<h2>3. Immediate management</h2><p>Give adrenaline 0.5 mg IM. Version two.</p>"]);
  scanned = await makePdf(["<p>Page one has real text about fluids and monitoring.</p>", SCANNED_PAGE]);
}, 60_000);
afterAll(async () => {
  await sql.end();
});
beforeEach(async () => {
  await resetCorpus();
});

describe("registerVersion", () => {
  it("keeps exactly one current version: a newer one supersedes the older", async () => {
    await registerVersion(meta("3.1"), mini);
    await registerVersion(meta("3.2"), miniV2);
    const rows = await sql<{ version: string; status: string }[]>`select version, status from document_versions order by version`;
    expect(rows).toEqual([{ version: "3.1", status: "superseded" }, { version: "3.2", status: "current" }]);
  });

  it("skips bytes it has already ingested", async () => {
    const first = await registerVersion(meta("3.2"), mini);
    const again = await registerVersion(meta("3.2"), mini);
    expect(first.skipped).toBe(false);
    expect(again).toEqual({ versionId: first.versionId, skipped: true });
  });

  it("stores a superseded version without demoting the current one", async () => {
    await registerVersion(meta("3.2"), miniV2);
    await registerVersion(meta("3.1", { status: "superseded" }), mini);
    const [cur] = await sql<{ version: string }[]>`select version from document_versions where status = 'current'`;
    expect(cur.version).toBe("3.2");
  });
});

describe("extract", () => {
  it("reads each page's text layer", async () => {
    const pages = await extractPages(mini);
    expect(pages).toHaveLength(2);
    expect(pages[0].text).toContain("Immediate management");
  });

  it("renders page images", async () => {
    const imgs = await pageImages(mini);
    expect(imgs).toHaveLength(2);
    expect(imgs[0].subarray(1, 4).toString()).toBe("PNG");
  }, 30_000);
});

describe("ingestPages", () => {
  const fakeVision = async (_img: Buffer, opts: { diagram: boolean; text: string }) => `## Page\n\n${opts.text}`;

  it("flags a page with no text layer as low_text (Review Focus 3)", async () => {
    const { versionId } = await registerVersion(meta("1.0", { doc_number: "WCDH-TEST-002" }), scanned);
    const pages = await ingestPages(versionId, scanned, { pageMarkdown: fakeVision });
    expect(pages[1].ingestFlags).toContain("low_text");
    const [row] = await sql<{ ingest_flags: string[] }[]>`select ingest_flags from pages where version_id = ${versionId} and page_no = 2`;
    expect(row.ingest_flags).toContain("low_text");
  }, 30_000);

  it("falls back to the extracted text when the vision markdown changes a number", async () => {
    const { versionId } = await registerVersion(meta("3.2"), mini);
    const wrongVision = async () => "Give adrenaline 5 mg IM.";
    const pages = await ingestPages(versionId, mini, { pageMarkdown: wrongVision });
    expect(pages[0].ingestFlags).toContain("number_mismatch");
    expect(pages[0].markdown).toContain("0.5 mg");
  }, 30_000);
});

describe("numberGuard", () => {
  it("fails when the markdown has a number the page text does not", () => {
    expect(numberGuard("Give 5 mg", "Give 0.5 mg")).toBe(false);
    expect(numberGuard("Give 0.5 mg", "give  0.5 mg IM")).toBe(true);
  });
});
