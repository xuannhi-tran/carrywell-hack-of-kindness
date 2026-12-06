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
  await page.getByRole("button", { name: /^Colour theme/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Colour theme: Dark" })).toBeVisible();

  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { __themeAtDcl: string | null }).__themeAtDcl = document.documentElement.getAttribute("data-theme");
    });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as { __themeAtDcl: string | null }).__themeAtDcl)).toBe("dark");
  await expect(page.getByRole("button", { name: "Colour theme: Dark" })).toBeVisible();
  await page.getByRole("button", { name: /^Colour theme/ }).click();
  await page.getByRole("menuitemradio", { name: "System" }).click();
  await expect(page.getByRole("button", { name: "Colour theme: System" })).toBeVisible();
});

test("the browser chrome takes the app background colour in both themes", async ({ page }) => {
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
});

test("the rail shows a tooltip for each button", async ({ page }) => {
  await page.getByRole("button", { name: "Hide your cases" }).click();
  const rail = page.getByRole("navigation", { name: "Your cases" });
  await expect(rail.getByRole("button")).toHaveCount(2);
  await rail.getByRole("button", { name: "New case" }).hover();
  await expect(page.getByRole("tooltip", { name: "New case" })).toBeVisible();
  await page.mouse.move(0, 0);
  await rail.getByRole("button", { name: "Show your cases" }).focus();
  await expect(page.getByRole("tooltip", { name: "Show your cases" })).toBeVisible();
  await page.getByRole("button", { name: "Show your cases" }).click();
});

test("the first Tab reaches the skip link, which moves focus to the question box", async ({ page }) => {
  await page.goto("/"); // a fresh load: Tab starts from the top of the page
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to question box" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Question" })).toBeFocused();
});

test("the delete button is reachable by keyboard and visible on focus", async ({ page }) => {
  const title = `Keyboard ${Date.now()}`;
  await createCase(page, title);
  await page.reload();
  const del = page.getByRole("button", { name: `Delete case: ${title}` });
  await expect(del).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: new RegExp(`^${title}`) }).focus();
  await page.keyboard.press("Tab");
  await expect(del).toBeFocused();
  await expect(del).toHaveCSS("opacity", "1");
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
