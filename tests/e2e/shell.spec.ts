import { expect, test } from "@playwright/test";
import { createCase, signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("the top bar shows the hospital name; New case sits under Your cases", async ({ page }) => {
  const bar = page.getByRole("banner");
  await expect(bar.getByText("Wattle Creek District Hospital")).toBeVisible();
  await expect(bar.getByRole("button", { name: "New case" })).toHaveCount(0);
  const nav = page.getByRole("navigation", { name: "Your cases" });
  await expect(nav.getByRole("button", { name: "New case" })).toBeVisible();
  // Folded to the rail, New case is still one click away.
  await page.getByRole("button", { name: "Hide your cases" }).click();
  await expect(page.getByRole("navigation", { name: "Your cases" }).getByRole("button", { name: "New case" })).toBeVisible();
  await page.getByRole("button", { name: "Show your cases" }).click();
});

test("Dark is remembered across reloads and applied before first paint", async ({ page }) => {
  const group = page.getByRole("group", { name: "Colour theme" });
  await group.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(group.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");

  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { __themeAtDcl: string | null }).__themeAtDcl = document.documentElement.getAttribute("data-theme");
    });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as { __themeAtDcl: string | null }).__themeAtDcl)).toBe("dark");
  await group.getByRole("button", { name: "System" }).click();
});

test("the cases menu folds to the rail and back", async ({ page }) => {
  const hide = page.getByRole("button", { name: "Hide your cases" });
  await expect(hide).toHaveAttribute("aria-expanded", "true");
  await hide.click();
  const show = page.getByRole("button", { name: "Show your cases" });
  await expect(show).toHaveAttribute("aria-expanded", "false");
  await show.click();
  await expect(page.getByRole("button", { name: "Hide your cases" })).toBeVisible();
});

test("deleting a case explains the audit log, traps focus and removes the row", async ({ page }) => {
  const title = `Delete me ${Date.now()}`;
  await createCase(page, title);
  await page.reload();
  const row = page.getByRole("button", { name: new RegExp(`^${title}`) });
  await expect(row).toBeVisible();

  await page.getByRole("button", { name: `Delete case: ${title}` }).click();
  const dialog = page.getByRole("dialog", { name: "Delete this case?" });
  await expect(dialog.getByText("The hospital's audit log still keeps a minimal record")).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await dialog.getByRole("button", { name: "Delete case" }).click();
  await expect(page.getByText("Case deleted")).toBeVisible();
  await expect(row).toHaveCount(0);
});
