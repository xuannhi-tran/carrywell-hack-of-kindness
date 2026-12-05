import { afterAll, describe, expect, it } from "vitest";
import { sql } from "@/lib/db/client";
import { hitRateLimit, peekRateLimit } from "@/lib/http/rateLimit";

afterAll(async () => {
  await sql.end();
});

describe("hitRateLimit", () => {
  it("allows max hits in a window and refuses the next with a retry time", async () => {
    const now = new Date("2026-12-05T03:01:00Z");
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 5; i++) expect((await hitRateLimit(key, 5, 600, now)).ok).toBe(true);
    const sixth = await hitRateLimit(key, 5, 600, now);
    expect(sixth.ok).toBe(false);
    expect(sixth.retryAfterS).toBe(540);
    expect((await peekRateLimit(key, 5, 600, now)).ok).toBe(false);
  });

  it("starts a fresh count in the next window", async () => {
    const key = `test:${Math.random()}`;
    await hitRateLimit(key, 1, 600, new Date("2026-12-05T03:01:00Z"));
    expect((await hitRateLimit(key, 1, 600, new Date("2026-12-05T03:11:00Z"))).ok).toBe(true);
  });
});
