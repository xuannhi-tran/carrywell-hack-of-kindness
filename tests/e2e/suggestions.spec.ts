import { expect, test } from "@playwright/test";
import * as fx from "./fixtures/sse";
import { signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("the empty case offers suggested questions and the Ctrl+K hint", async ({ page }) => {
  const group = page.getByRole("group", { name: "Suggested questions" });
  for (const q of [
    "Adult anaphylaxis: adrenaline dose?",
    "Insulin infusion for an 18 kg child in DKA?",
    "Fluid bolus for a child in septic shock?",
    "MS dose for pre-eclampsia?",
  ]) {
    await expect(group.getByRole("button", { name: q })).toBeVisible();
  }
  await expect(page.getByText("Open a protocol by name:")).toBeVisible();
});

test("clicking a suggestion asks it and the suggestions go away", async ({ page }) => {
  const posted: { question: string }[] = [];
  await page.route("**/api/protocols/ask", async (route) => {
    posted.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: fx.answered });
  });
  await page.getByRole("button", { name: "Adult anaphylaxis: adrenaline dose?" }).click();
  await expect.poll(() => posted.map((p) => p.question)).toEqual(["Adult anaphylaxis: adrenaline dose?"]);
  await expect(page.getByText("Give adrenaline 0.5 mg IM into the anterolateral thigh.")).toBeVisible();
  await expect(page.getByRole("group", { name: "Suggested questions" })).toHaveCount(0);
});
