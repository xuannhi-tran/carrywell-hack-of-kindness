import { describe, expect, it } from "vitest";
import { SESSION_COOKIE, createSessionCookie, readSession } from "@/lib/auth/session";

function requestWith(cookie: string) {
  return new Request("http://localhost/", { headers: { cookie: `${SESSION_COOKIE}=${cookie}` } });
}

describe("session cookie", () => {
  it("round-trips to the same userId", async () => {
    const token = await createSessionCookie("user-123");
    await expect(readSession(requestWith(token))).resolves.toEqual({ userId: "user-123" });
  });

  it("returns null for a tampered cookie", async () => {
    const token = await createSessionCookie("user-123");
    const [h, , s] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "someone-else" })).toString("base64url");
    await expect(readSession(requestWith(`${h}.${forged}.${s}`))).resolves.toBeNull();
  });

  it("returns null without a cookie", async () => {
    await expect(readSession(new Request("http://localhost/"))).resolves.toBeNull();
  });
});
