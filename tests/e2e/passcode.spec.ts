import { expect, test } from "@playwright/test";

test("unauthenticated visit redirects to the passcode page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/passcode$/);
});

test("a wrong passcode shows the error", async ({ page }) => {
  await page.goto("/passcode");
  await page.getByLabel("Passcode").fill("not-the-code");
  const response = page.waitForResponse("**/api/auth/passcode");
  await page.getByRole("button", { name: "Continue" }).click();
  expect((await response).status()).toBe(401);
  await expect(page.getByText("That passcode isn't right.")).toBeVisible();
});

test("the right passcode lands on the workspace", async ({ page }) => {
  await page.goto("/passcode");
  await page.getByLabel("Passcode").fill("e2e-passcode");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("API routes answer 401 without a session", async ({ request }) => {
  const res = await request.get("/api/cases");
  expect(res.status()).toBe(401);
});
