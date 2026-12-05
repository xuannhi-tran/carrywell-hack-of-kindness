import { expect, test } from "@playwright/test";

test("app shell renders", async ({ page }) => {
  await page.goto("/");
  expect(await page.title()).toBe("Carrywell");
});
