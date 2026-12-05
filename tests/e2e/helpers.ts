import { expect, type Page } from "@playwright/test";

export async function signIn(page: Page): Promise<void> {
  await page.goto("/passcode");
  await page.getByLabel("Passcode").fill("e2e-passcode");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** Creates a case by asking a question (no API keys needed: it ends as no_match or fallback). */
export async function createCase(page: Page, question: string): Promise<void> {
  const res = await page.request.post("/api/protocols/ask", {
    data: { client_request_id: crypto.randomUUID(), question },
  });
  await res.text();
}
