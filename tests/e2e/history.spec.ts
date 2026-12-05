import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { signIn } from "./helpers";

// One worker: beforeAll/afterAll seed and remove shared rows.
test.describe.configure({ mode: "serial" });

const sql = postgres("postgres://postgres:postgres@localhost:54329/carrywell", { max: 1, prepare: false, onnotice: () => {} });
const DOC = `E2E-HIST-${crypto.randomUUID()}`;
let caseId: string;
let pdf: Buffer;

test.beforeAll(async ({ browser }) => {
  const p = await browser.newPage();
  await p.setContent("<p style='font:14px serif'>3. Immediate management. Give adrenaline 0.5 mg IM.</p>");
  pdf = await p.pdf({ format: "A4" });
  await p.close();

  const [user] = await sql<{ id: string }[]>`select id from users where display_name = 'Dr Demo' limit 1`;
  const [doc] = await sql<{ id: string }[]>`
    insert into documents (doc_number, title, department) values (${DOC}, 'Anaphylaxis Management (Adult)', 'emergency') returning id`;
  const [old] = await sql<{ id: string }[]>`
    insert into document_versions (document_id, version, status, approved_on, review_due, file_path, sha256, page_count)
    values (${doc.id}, '3.1', 'superseded', '2025-01-01', '2027-01-01', 'x.pdf', ${`${DOC}-31`}, 6) returning id`;
  await sql`
    insert into document_versions (document_id, version, status, approved_on, review_due, file_path, sha256, page_count)
    values (${doc.id}, '3.2', 'current', '2026-12-01', '2028-12-01', 'y.pdf', ${`${DOC}-32`}, 6)`;
  const [s] = await sql<{ id: string }[]>`
    insert into sessions (user_id, title) values (${user.id}, 'Adult anaphylaxis: adrenaline') returning id`;
  caseId = s.id;
  const answer = { sentences: [{ text: "Give adrenaline 0.5 mg IM.", citations: [{ chunk_id: "c1", version_id: old.id, title: "Anaphylaxis Management (Adult)", version: "3.1", page_no: 1, quote: "Give adrenaline 0.5 mg IM" }] }] };
  await sql`
    insert into queries (session_id, turn_no, client_request_id, status, scrubbed_question, answer, version_ids, config_version)
    values (${s.id}, 1, ${crypto.randomUUID()}, 'answered', 'Adult anaphylaxis: adrenaline dose?', ${JSON.stringify(answer)}::text::jsonb, ${[old.id]}::uuid[], 'v1')`;
});

test.afterAll(async () => {
  await sql`delete from queries where session_id = ${caseId}`;
  await sql`delete from sessions where id = ${caseId}`;
  await sql`delete from documents where doc_number = ${DOC}`;
  await sql.end();
});

test.beforeEach(async ({ page }) => {
  await page.route("**/api/protocols/*/file", (r) => r.fulfill({ status: 200, headers: { "content-type": "application/pdf" }, body: pdf }));
  await signIn(page);
});

test("a past case is read-only", async ({ page }) => {
  await page.goto(`/cases/${caseId}`);
  await expect(page.getByText("Give adrenaline 0.5 mg IM.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Question" })).toHaveCount(0);
  await expect(page.getByText("Past cases are read-only, so two patients never mix.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start a new case" })).toBeVisible();
});

test("a superseded source shows the banner and the old version in the viewer", async ({ page }) => {
  await page.goto(`/cases/${caseId}`);
  await expect(page.getByText(/This answer came from an older version\. Anaphylaxis Management \(Adult\) v3\.1 has been replaced by v3\.2/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Source protocol" }).getByText("Replaced: v3.1")).toBeVisible();
});

test("Ask again opens a new case with the question filled in", async ({ page }) => {
  await page.goto(`/cases/${caseId}`);
  await page.getByRole("button", { name: "Ask again in a new case" }).click();
  await expect(page).toHaveURL(/\/\?q=/);
  await expect(page.getByRole("textbox", { name: "Question" })).toHaveValue("Adult anaphylaxis: adrenaline dose?");
});
