import { expect, test } from "@playwright/test";
import * as fx from "./fixtures/sse";
import { signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("a new question appears in Your cases at once, before the answer", async ({ page }) => {
  await page.route("**/api/protocols/ask", async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: fx.answered });
  });
  const question = `Optimistic check ${Date.now()}`;
  const box = page.getByRole("textbox", { name: "Question" });
  await box.fill(question);
  await box.press("Enter");

  const nav = page.getByRole("navigation", { name: "Your cases" });
  const row = nav.getByRole("listitem").filter({ hasText: question });
  await expect(row).toBeVisible({ timeout: 1000 });
  await expect(row).toContainText("Asking…");

  await expect(page.getByText("Give adrenaline 0.5 mg IM into the anterolateral thigh.")).toBeVisible({ timeout: 10000 });
  if (!(await nav.getByRole("listitem").first().isVisible())) await page.getByRole("button", { name: "Show your cases" }).click();
  await expect(nav.getByRole("listitem").filter({ hasText: question })).not.toContainText("Asking…");
});

test("a rejected question leaves no row behind", async ({ page }) => {
  await page.route("**/api/protocols/ask", (route) => route.fulfill({ status: 400, json: { error: "question_invalid" } }));
  const question = `Rejected check ${Date.now()}`;
  const box = page.getByRole("textbox", { name: "Question" });
  await box.fill(question);
  await box.press("Enter");
  await expect(page.getByText("Questions need 1 to 1,000 characters.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Your cases" }).getByText(question)).toHaveCount(0);
});
