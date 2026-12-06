import { expect, test } from "@playwright/test";
import { createCase } from "./helpers";

// No access code: every browser is a private guest from its first request.

test("a first visit lands on the workspace", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("textbox", { name: "Question" })).toBeVisible();
  await expect(page.getByRole("banner").getByText("Guest")).toBeVisible();
});

test("two browsers keep separate cases", async ({ browser }) => {
  const a = await browser.newContext();
  const b = await browser.newContext();
  const pa = await a.newPage();
  const pb = await b.newPage();
  await pa.goto("/");
  await pb.goto("/");
  const question = `Private question ${Date.now()}`;
  await createCase(pa, question);
  await pa.reload();
  await expect(pa.getByRole("button", { name: new RegExp(`^${question}`) })).toBeVisible();
  await pb.reload();
  // Wait for B's list to load (it renders a skeleton first), then check A's case isn't in it.
  await expect(pb.getByRole("navigation", { name: "Your cases" }).getByText("No cases yet.")).toBeVisible();
  await expect(pb.getByText(question)).toHaveCount(0);
  await a.close();
  await b.close();
});

test("an API call with no cookie gets a guest session, not a 401", async ({ request }) => {
  const res = await request.get("/api/cases");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ cases: [] });
});

test("the passcode page is gone", async ({ page }) => {
  const res = await page.goto("/passcode");
  expect(res?.status()).toBe(404);
});
