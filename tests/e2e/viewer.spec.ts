import { expect, test, type Page } from "@playwright/test";
import { sse } from "./fixtures/sse";
import { signIn } from "./helpers";

const V = "44444444-4444-4444-8444-444444444444";
const SNAKE = "55555555-5555-4555-8555-555555555555";
let pdf: Buffer;

test.beforeAll(async ({ browser }) => {
  const p = await browser.newPage();
  const page = (n: number, body: string) =>
    `<section style="page-break-after:always;font:14px serif"><h2>Page ${n}</h2>${body}<p>SYNTHETIC: NOT FOR CLINICAL USE</p></section>`;
  await p.setContent(
    page(1, "<p>1. Purpose</p>") + page(2, "<p>2. Scope</p>") + page(3, "<p>3. Assessment</p>") +
      page(4, "<p>4.2 Maintenance fluids. Commence at 0.5–1 mL/kg/hour and review hourly.</p>"),
  );
  pdf = await p.pdf({ format: "A4" });
  await p.close();
});

async function routes(page: Page, stream: string) {
  await page.route("**/api/protocols/*/file", (r) => r.fulfill({ status: 200, headers: { "content-type": "application/pdf" }, body: pdf }));
  await page.route("**/api/protocols/ask", (r) => r.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: stream }));
  await page.route("**/api/protocols/search**", (r) =>
    r.fulfill({ json: { results: [{ versionId: SNAKE, title: "Snakebite", version: "2.1", docNumber: "WCDH-CLIN-031" }] } }),
  );
}

const cite = (page_no: number, quote: string, derived = false) => ({
  chunk_id: "c1", version_id: V, title: "DKA Management (Paediatric)", version: "1.4", page_no, quote, derived,
});

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("a source tag opens its page with the quote highlighted", async ({ page }) => {
  await routes(page, sse([
    ["started", { query_id: V, session_id: V }],
    ["sentence", { text: "Commence at 0.5–1 mL/kg/hour.", citations: [cite(4, "Commence at 0.5–1 mL/kg/hour")] }],
    ["done", { query_id: V, status: "answered" }],
  ]));
  const box = page.getByRole("textbox", { name: "Question" });
  await box.fill("DKA maintenance fluid rate child");
  await box.press("Enter");
  await page.getByRole("button", { name: "DKA Management (Paediatric) v1.4 · page 4" }).click();
  const viewer = page.getByRole("region", { name: "Source protocol" });
  await expect(viewer.getByText("Page 4 of 4")).toBeVisible();
  await expect(viewer.locator("mark").first()).toBeVisible({ timeout: 15_000 });
  const marked = (await viewer.locator("mark").allTextContents()).join("");
  expect(marked.replace(/\s+/g, " ")).toContain("Commence at 0.5–1 mL/kg/hour");
});

test("Ctrl+K opens a protocol by title", async ({ page }) => {
  await routes(page, "");
  const dialog = page.getByRole("dialog", { name: "Open a protocol" });
  // The shortcut is attached at hydration, which may finish just after the first load.
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByRole("combobox").fill("snake");
  await expect(dialog.getByRole("option", { name: /Snakebite/ })).toBeVisible();
  await page.keyboard.press("Enter");
  const viewer = page.getByRole("region", { name: "Source protocol" });
  await expect(viewer.getByText("Snakebite")).toBeVisible();
  await expect(viewer.getByText("Page 1 of 4")).toBeVisible({ timeout: 15_000 });
});

test("a citation from a flowchart is labelled as such", async ({ page }) => {
  await routes(page, sse([
    ["started", { query_id: V, session_id: V }],
    ["sentence", { text: "Assess airway first.", citations: [cite(3, "Assessment", true)] }],
    ["done", { query_id: V, status: "answered" }],
  ]));
  const box = page.getByRole("textbox", { name: "Question" });
  await box.fill("first step");
  await box.press("Enter");
  await expect(page.getByRole("button", { name: /page 3.*From a flowchart: check the diagram/ })).toBeVisible();
});

test("a citation to a page the file doesn't have shows a message, not a crash", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await routes(page, sse([
    ["started", { query_id: V, session_id: V }],
    ["sentence", { text: "Commence at 0.5–1 mL/kg/hour.", citations: [cite(9, "Commence at 0.5–1 mL/kg/hour")] }],
    ["done", { query_id: V, status: "answered" }],
  ]));
  const box = page.getByRole("textbox", { name: "Question" });
  await box.fill("DKA fluids");
  await box.press("Enter");
  const viewer = page.getByRole("region", { name: "Source protocol" });
  await expect(viewer.getByText("Page 9 isn't in this protocol file. It has 4 pages.")).toBeVisible({ timeout: 15_000 });
  expect(errors).toEqual([]);
});
