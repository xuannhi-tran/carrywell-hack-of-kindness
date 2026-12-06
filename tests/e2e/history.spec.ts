import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { guestId, signIn } from "./helpers";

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
    values (${s.id}, 1, ${crypto.randomUUID()}, 'answered', 'Adult anaphylaxis: adrenaline dose?', ${JSON.stringify(answer)}::jsonb, ${[old.id]}::uuid[], 'v1')`;
  const [q1] = await sql<{ id: string }[]>`select id from queries where session_id = ${s.id} and turn_no = 1`;
  const [q2] = await sql<{ id: string }[]>`
    insert into queries (session_id, turn_no, client_request_id, status, scrubbed_question, config_version)
    values (${s.id}, 2, ${crypto.randomUUID()}, 'no_match', 'hyperbaric oxygen referral criteria', 'v1') returning id`;
  const events = (qid: string, list: [string, unknown, string][]) =>
    Promise.all(list.map(([type, data, at], i) => sql`
      insert into query_events (query_id, seq, type, payload, created_at)
      values (${qid}, ${i + 1}, ${type}, ${JSON.stringify(data)}::text::jsonb, ${at}::timestamptz)`));
  await events(q1.id, [
    ["started", { query_id: q1.id, session_id: s.id }, "2026-12-05T03:00:00Z"],
    ["stage", { name: "rewrite", ms: 400, summary: "Read as: Adult anaphylaxis: adrenaline dose" }, "2026-12-05T03:00:01Z"],
    ["thinking", { delta: "Section 3 gives the IM dose." }, "2026-12-05T03:00:03Z"],
    ["sentence", answer.sentences[0], "2026-12-05T03:00:06Z"],
    ["done", { query_id: q1.id, status: "answered" }, "2026-12-05T03:00:07Z"],
  ]);
  const [q3] = await sql<{ id: string }[]>`
    insert into queries (session_id, turn_no, client_request_id, status, scrubbed_question, config_version)
    values (${s.id}, 3, ${crypto.randomUUID()}, 'answered', 'insulin for an 18 kg child in DKA', 'v1') returning id`;
  await events(q3.id, [
    ["started", { query_id: q3.id, session_id: s.id }, "2026-12-05T03:02:00Z"],
    ["interpretation", { expansions: [], population: "paediatric", population_was_stated: true }, "2026-12-05T03:02:01Z"],
    ["sentence", { text: "Start insulin at 0.05 units/kg/hour.", citations: [{ chunk_id: "c2", version_id: old.id, title: "Anaphylaxis Management (Adult)", version: "3.1", page_no: 1, quote: "0.05 units/kg/hour" }] }, "2026-12-05T03:02:02Z"],
    ["full_table", { chunk_id: "t1", version_id: old.id, page_no: 1, markdown: "| Weight | Rate |\n|---|---|\n| per kg | 0.05 units/kg/hour |" }, "2026-12-05T03:02:03Z"],
    ["done", { query_id: q3.id, status: "answered" }, "2026-12-05T03:02:04Z"],
  ]);
  await events(q2.id, [
    ["started", { query_id: q2.id, session_id: s.id }, "2026-12-05T03:01:00Z"],
    ["no_match", { closest: [{ version_id: old.id, title: "Anaphylaxis Management (Adult)", version: "3.1" }] }, "2026-12-05T03:01:04Z"],
    ["done", { query_id: q2.id, status: "no_match" }, "2026-12-05T03:01:05Z"],
  ]);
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
  // Each browser is its own private guest, so hand the seeded case to this one.
  const owner = await guestId(page);
  await sql`insert into users (id, display_name) values (${owner}, 'Guest') on conflict (id) do nothing`;
  await sql`update sessions set user_id = ${owner} where id = ${caseId}`;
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

test("a reopened case shows how each answer was found, and turns without an answer", async ({ page }) => {
  await page.goto(`/cases/${caseId}`);
  const chip = page.getByRole("button", { name: /Thought for 7 s/ });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(page.getByText("Section 3 gives the IM dose.")).toBeVisible();
  await expect(page.getByText("Read as: Adult anaphylaxis: adrenaline dose")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No Wattle Creek protocol covers this." })).toBeVisible();
});

test("Ask again opens a new case with the question filled in", async ({ page }) => {
  await page.goto(`/cases/${caseId}`);
  await page.getByRole("button", { name: "Ask again in a new case" }).click();
  await expect(page).toHaveURL(/\/\?q=/);
  await expect(page.getByRole("textbox", { name: "Question" })).toHaveValue("Adult anaphylaxis: adrenaline dose?");
});

test("a reopened high-alert answer keeps its safety note and table caption, without Change", async ({ page }) => {
  await page.goto(`/cases/${caseId}`);
  await expect(page.getByRole("note", { name: "Safety notes" })).toContainText("Calculate the rate for 18 kg yourself");
  await expect(page.getByRole("button", { name: /Dosing table from Anaphylaxis Management \(Adult\) v3\.1, page 1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change", exact: true })).toHaveCount(0);
});
