import { expect, type Page } from "@playwright/test";

/** No access code: the first visit makes this browser context a private guest. */
export async function signIn(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
}

/** Creates a case by asking a question (no API keys needed: it ends as no_match or fallback). */
export async function createCase(page: Page, question: string): Promise<void> {
  const res = await page.request.post("/api/protocols/ask", {
    data: { client_request_id: crypto.randomUUID(), question },
  });
  await res.text();
  // A refusal (e.g. the demo's daily cap on the shared dev DB) should fail here, not later.
  expect(res.status(), "createCase: /api/protocols/ask").toBe(200);
}

/** The guest user id this browser context was given (the `sub` of its session cookie). */
export async function guestId(page: Page): Promise<string> {
  const token = (await page.context().cookies()).find((c) => c.name === "cw_session")?.value;
  if (!token) throw new Error("no session cookie: call signIn first");
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub as string;
}
