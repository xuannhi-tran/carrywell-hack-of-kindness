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
  const change = page.getByRole("button", { name: "Change" });
  await change.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(change).toBeFocused();
  await change.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByText("Give adrenaline 0.5 mg IM into the anterolateral thigh.").click();
  await expect(page.getByRole("menu")).toHaveCount(0);
});
