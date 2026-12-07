import { expect, test, type Page } from "@playwright/test";
import * as fx from "./fixtures/sse";
import { signIn } from "./helpers";

async function serve(page: Page, body: string, delayMs = 0) {
  const posted: unknown[] = [];
  await page.route("**/api/protocols/ask", async (route) => {
    posted.push(route.request().postDataJSON());
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    await route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body });
  });
  return posted;
}

async function ask(page: Page, question: string) {
  const box = page.getByRole("textbox", { name: "Question" });
  await box.fill(question);
  await box.press("Enter");
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("Enter sends; the lead and its source tag render; focus returns to the composer", async ({ page }) => {
  await serve(page, fx.answered);
  await ask(page, "adult anaphylaxis adrenaline dose?");
  await expect(page.getByText("Give adrenaline 0.5 mg IM into the anterolateral thigh.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Anaphylaxis Management (Adult) v3.2 · page 2" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Thought for \d+ s/ })).toBeVisible();
  await expect(page.getByText("Also covered by the protocols:")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Question" })).toBeFocused();
});

test("skeletons appear only after 300 ms", async ({ page }) => {
  await serve(page, fx.answered, 1500);
  await ask(page, "adult anaphylaxis adrenaline dose?");
  await page.waitForTimeout(100);
  await expect(page.getByTestId("answer-skeleton")).toHaveCount(0);
  await expect(page.getByTestId("answer-skeleton")).toBeVisible({ timeout: 1200 });
});

test("a dangerous abbreviation asks first, and a choice re-asks with it", async ({ page }) => {
  const posted = await serve(page, fx.clarify);
  await ask(page, "MS dose for pre-eclampsia");
  await expect(page.getByRole("heading", { name: 'Which medicine do you mean by "MS"?' })).toBeVisible();
  await expect(page.getByText("Neither meaning was guessed. Nothing has been searched yet.")).toBeVisible();
  await page.getByRole("button", { name: /magnesium sulfate/ }).click();
  await expect.poll(() => posted.length).toBe(2);
  expect(posted[1]).toMatchObject({ question: "MS dose for pre-eclampsia", clarification: { term: "MS", choice: "magnesium sulfate" } });
});

test("a clarification choice shows in the new question and can't be sent twice", async ({ page }) => {
  const posted = await serve(page, fx.clarify, 800);
  await ask(page, "MS dose for pre-eclampsia");
  const choice = page.getByRole("button", { name: /magnesium sulfate/ });
  await choice.click();
  await choice.click({ force: true });
  await page.getByRole("button", { name: /morphine sulfate/ }).click({ force: true });
  await expect(page.getByText("magnesium sulfate dose for pre-eclampsia", { exact: true })).toBeVisible();
  await expect(choice).toBeDisabled();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(500);
  expect(posted.length).toBe(2);
});

test("no protocol covers it", async ({ page }) => {
  await serve(page, fx.noMatch);
  await ask(page, "hyperbaric oxygen referral");
  await expect(page.getByRole("heading", { name: "No Wattle Creek protocol covers this." })).toBeVisible();
  await expect(page.getByRole("button", { name: /Diving Injuries/ })).toBeVisible();
});

test("conflicting protocols are shown side by side", async ({ page }) => {
  await serve(page, fx.conflict);
  await ask(page, "paediatric fluid bolus septic shock");
  await expect(page.getByRole("heading", { name: "These two protocols disagree." })).toBeVisible();
  await expect(page.getByText("Bolus 10 mL/kg sodium chloride 0.9%.")).toBeVisible();
  await expect(page.getByText("Bolus 20 mL/kg sodium chloride 0.9%.")).toBeVisible();
});

test("a high-alert medicine shows the badge and the full table", async ({ page }) => {
  await serve(page, fx.highAlert);
  await ask(page, "insulin for an 18 kg child in DKA");
  const note = page.getByRole("note", { name: "Safety notes" });
  await expect(note).toContainText("High-alert medicine.");
  await expect(note).toContainText("Calculate the rate for 18 kg yourself");
  // The danger row leads with its warning in bold, so it reads first.
  await expect(note.locator("strong", { hasText: "High-alert medicine." })).toBeVisible();
  await expect(page.getByRole("table")).toContainText("0.05 units/kg/hour");
});

test("removed sentences are reported once", async ({ page }) => {
  await serve(page, fx.dropped);
  await ask(page, "adrenaline dose");
  await expect(page.getByText(/One sentence was removed because a number in it didn't match the protocol/)).toHaveCount(1);
});

test("model text is rendered as plain text, never HTML", async ({ page }) => {
  await serve(page, fx.xss);
  await ask(page, "adrenaline dose");
  await expect(page.getByText("Give adrenaline <img src=x onerror=alert(1)> now.")).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);
});

test("an answer reads answer, safety, table, sources in that order", async ({ page }) => {
  await serve(page, fx.highAlertDropped);
  await ask(page, "insulin for an 18 kg child in DKA");
  const tops = [];
  for (const el of [
    page.getByText("Start insulin at 0.05 units/kg/hour."),
    page.getByRole("note", { name: "Safety notes" }),
    page.getByRole("table"),
    page.getByText(/^Sources?$/),
  ]) {
    await expect(el).toBeVisible();
    tops.push((await el.boundingBox())!.y);
  }
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);
  expect(new Set(tops).size).toBe(tops.length);
});

test("the safety strip lists high-alert before the removed sentence", async ({ page }) => {
  await serve(page, fx.highAlertDropped);
  await ask(page, "insulin for an 18 kg child in DKA");
  const text = (await page.getByRole("note", { name: "Safety notes" }).textContent()) ?? "";
  expect(text.indexOf("High-alert medicine.")).toBeGreaterThanOrEqual(0);
  expect(text.indexOf("High-alert medicine.")).toBeLessThan(text.indexOf("One sentence was removed"));
});

test("Change closes on Escape and on a click outside", async ({ page }) => {
  await serve(page, fx.expanded);
  await ask(page, "adrenaline IM dose");
  const change = page.getByRole("button", { name: "Change", exact: true });
  await change.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(change).toBeFocused();
  await change.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("banner").click({ position: { x: 4, y: 4 } });
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("the table caption opens its page", async ({ page, browser }) => {
  // A real PDF, so the source pane finishes loading as it does in the app (fixture versions have no file).
  const p = await browser.newPage();
  await p.setContent("<p>Insulin 0.05 units/kg/hour</p>");
  const pdf = await p.pdf({ format: "A4" });
  await p.close();
  await page.route("**/api/protocols/*/file", (r) => r.fulfill({ status: 200, headers: { "content-type": "application/pdf" }, body: pdf }));
  await serve(page, fx.highAlert);
  await ask(page, "insulin for an 18 kg child in DKA");
  await expect(page.getByRole("region", { name: "Source protocol" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await page.keyboard.press("Escape");
  // Hidden, the pane leaves a "Show source" button behind; reopening removes it.
  await expect(page.getByRole("button", { name: /^Show source:/ })).toBeVisible();
  await page.getByRole("button", { name: /Dosing table from Anaphylaxis Management \(Adult\) v3\.2, page 4/ }).click();
  await expect(page.getByRole("button", { name: /^Show source:/ })).toHaveCount(0);
});

test("a very long protocol title wraps without a sideways scroll", async ({ page }) => {
  await serve(page, fx.longTitle);
  await ask(page, "calcium for hyperkalaemia");
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("region", { name: "Source protocol" })).toBeVisible();
  // The source pane slides in from the right; measure once it has settled.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const case_ = page.getByRole("region", { name: "Case" });
  expect(await case_.evaluate((el) => [...el.querySelectorAll("button, caption")].every((b) => b.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1))).toBe(true);
});

test("conflict cards show tables and the first page opens", async ({ page }) => {
  await serve(page, fx.conflict);
  await ask(page, "paediatric fluid bolus septic shock");
  await expect(page.getByRole("heading", { name: "These two protocols disagree." })).toBeVisible();
  const tables = page.getByRole("region", { name: "Case" }).getByRole("table");
  await expect(tables).toHaveCount(2);
  await expect(tables.first()).toContainText("10 mL/kg");
  await expect(tables.nth(1)).toContainText("20 mL/kg");
  await expect(page.getByRole("region", { name: "Source protocol" }).getByText("Sepsis (Paediatric)")).toBeVisible();
});

test("a table from an uncited version never shows a blank version", async ({ page }) => {
  await serve(page, fx.uncitedTable);
  await ask(page, "insulin for an 18 kg child in DKA");
  await page.getByRole("button", { name: /^Dosing table from the protocol, page 2/ }).click();
  const pane = page.getByRole("region", { name: "Source protocol" });
  await expect(pane.getByText("Page 2", { exact: false })).toBeVisible();
  await expect.poll(() => pane.locator("header").innerText()).not.toMatch(/(Current|Replaced:) v\s*$/m);
});

test("the composer fade never covers the last item of a scrolled answer", async ({ page }) => {
  // Two turns in a short window, so the thread scrolls and its end meets the composer.
  await page.setViewportSize({ width: 1280, height: 640 });
  await serve(page, fx.answered);
  await ask(page, "adult anaphylaxis adrenaline dose?");
  await expect(page.getByRole("button", { name: "Child", exact: true })).toBeVisible();
  await ask(page, "and if there is no improvement?");
  await expect(page.getByRole("button", { name: "Child", exact: true })).toHaveCount(2);
  const overlap = await page.evaluate(() => {
    const fade = document.querySelector<HTMLElement>("[data-composer-fade]");
    const scroller = fade?.parentElement?.firstElementChild as HTMLElement | null;
    if (!fade || !scroller) return null;
    scroller.scrollTop = scroller.scrollHeight;
    const column = scroller.querySelector<HTMLElement>(":scope > div") ?? scroller;
    const last = [...column.querySelectorAll<HTMLElement>("button, a, p")].filter((e) => e.offsetParent).at(-1)!;
    return { d: last.getBoundingClientRect().bottom - fade.getBoundingClientRect().top, last: last.outerHTML.slice(0, 90), sh: scroller.scrollHeight, ch: scroller.clientHeight };
  });
  expect(overlap).not.toBeNull();
  expect(overlap!.d).toBeLessThanOrEqual(1); // sub-pixel scroll rounding; the bug was 8px
});

test("the demo limit shows a plain message, not an error code", async ({ page }) => {
  await page.route("**/api/protocols/ask", (r) =>
    r.fulfill({ status: 429, headers: { "content-type": "application/json" }, body: JSON.stringify({ error: "rate_limited_visitor" }) }));
  await ask(page, "adult anaphylaxis adrenaline dose?");
  await expect(page.getByRole("region", { name: "Case" }).getByRole("alert")).toHaveText("You've asked 5 questions in the last hour, the demo limit. Try again later.");
});

test("the daily demo limit says to come back tomorrow", async ({ page }) => {
  await page.route("**/api/protocols/ask", (r) =>
    r.fulfill({ status: 429, headers: { "content-type": "application/json" }, body: JSON.stringify({ error: "rate_limited_visitor_day" }) }));
  await ask(page, "adult anaphylaxis adrenaline dose?");
  await expect(page.getByRole("region", { name: "Case" }).getByRole("alert")).toHaveText("You've asked 20 questions in the last 24 hours, the demo limit. Try again tomorrow.");
});
