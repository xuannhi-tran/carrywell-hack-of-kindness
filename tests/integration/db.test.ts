import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "@/lib/db/client";
import { loadGlossary } from "@/lib/protocols/glossaryRepo";
import { seed } from "@/scripts/seed";

async function insertDocument(docNumber: string) {
  const [d] = await sql<{ id: string }[]>`
    insert into documents (doc_number, title, department) values (${docNumber}, 'Test protocol', 'emergency')
    returning id`;
  return d.id;
}

async function insertVersion(documentId: string, version: string, status: string) {
  const [v] = await sql<{ id: string }[]>`
    insert into document_versions (document_id, version, status, approved_on, review_due, file_path, sha256, page_count)
    values (${documentId}, ${version}, ${status}, '2026-01-01', '2028-01-01', 'x.pdf', ${`sha-${documentId}-${version}`}, 1)
    returning id`;
  return v.id;
}

beforeAll(async () => {
  await seed();
  await seed(); // idempotent
});

afterAll(async () => {
  await sql.end();
});

describe("migrations and seed", () => {
  it("seeds exactly one Dr Demo user", async () => {
    const [r] = await sql<{ n: number }[]>`select count(*)::int as n from users where display_name = 'Dr Demo'`;
    expect(r.n).toBe(1);
  });

  it("starts at corpus_version 1", async () => {
    const [r] = await sql<{ v: number }[]>`select corpus_version as v from corpus_state`;
    expect(r.v).toBe(1);
  });

  it("loads the glossary from the database", async () => {
    const entries = await loadGlossary();
    expect(entries.find((e) => e.term === "MS")).toMatchObject({ isDangerousAmbiguous: true, kind: "abbreviation" });
  });
});

describe("constraints", () => {
  it("allows only one current version per document", async () => {
    const doc = await insertDocument("WCDH-TEST-001");
    await insertVersion(doc, "1.0", "current");
    await expect(insertVersion(doc, "2.0", "current")).rejects.toMatchObject({ code: "23505" });
  });

  it("generates a tsvector for every chunk", async () => {
    const doc = await insertDocument("WCDH-TEST-002");
    const ver = await insertVersion(doc, "1.0", "current");
    const [sec] = await sql<{ id: string }[]>`
      insert into sections (version_id, ord, heading_path, page_start, page_end, markdown)
      values (${ver}, 1, '3. Immediate management', 1, 1, 'Give adrenaline') returning id`;
    const [c] = await sql<{ tsv: string | null }[]>`
      insert into chunks (section_id, version_id, ord, page_start, page_end, display_md, source_text, context_header)
      values (${sec.id}, ${ver}, 1, 1, 1, 'Give adrenaline 0.5 mg IM', 'Give adrenaline 0.5 mg IM', 'Anaphylaxis › Immediate management')
      returning tsv::text as tsv`;
    expect(c.tsv).toContain("adrenalin");
  });
});

