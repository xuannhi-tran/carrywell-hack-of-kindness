import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/protocols/ask/route";
import { SESSION_COOKIE, createSessionCookie } from "@/lib/auth/session";
import { sql, type Db } from "@/lib/db/client";
import { CapExceededError, admitQuestion, overCap } from "@/lib/protocols/cap";

// No handlers: any outbound request (OpenAI, Jev) fails the test, proving the cap refuses first.
const server = setupServer();
const LIMITS = { perVisitorHour: 20, perVisitorDay: 100, perSiteDay: 300 };

async function visitor(): Promise<string> {
  const id = crypto.randomUUID();
  await sql`insert into users (id, display_name) values (${id}, 'Guest')`;
  return id;
}

/** Inserts n questions for a visitor, each `ageMinutes` old. */
async function asked(userId: string, n: number, ageMinutes = 1, db: Db = sql): Promise<void> {
  const [s] = await db<{ id: string }[]>`insert into sessions (user_id, title) values (${userId}, 'cap test') returning id`;
  for (let i = 1; i <= n; i++) {
    await db`
      insert into queries (session_id, turn_no, client_request_id, status, config_version, created_at)
      values (${s.id}, ${i}, ${crypto.randomUUID()}, 'answered', 'v1', now() - make_interval(mins => ${ageMinutes}))`;
  }
}

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterAll(async () => {
  server.close();
  await sql.end();
});
beforeEach(async () => {
  await sql`delete from query_events`;
  await sql`delete from queries`;
  await sql`delete from sessions`;
});

describe("overCap", () => {
  it("refuses the 21st question in an hour for one visitor", async () => {
    const a = await visitor();
    await asked(a, 20);
    expect(await overCap(a, LIMITS)).toBe("visitor");
  });

  it("allows the 20th question", async () => {
    const a = await visitor();
    await asked(a, 19);
    expect(await overCap(a, LIMITS)).toBeNull();
  });

  it("does not count another visitor's questions or ones older than an hour", async () => {
    const a = await visitor();
    const b = await visitor();
    await asked(a, 20);
    await asked(b, 25, 90);
    expect(await overCap(b, LIMITS)).toBeNull();
  });

  it("refuses everyone once the site reaches its daily limit", async () => {
    const a = await visitor();
    const b = await visitor();
    await asked(a, 2);
    await asked(b, 1);
    expect(await overCap(a, { ...LIMITS, perSiteDay: 3 })).toBe("site");
    expect(await overCap(await visitor(), { ...LIMITS, perSiteDay: 3 })).toBe("site");
  });
});

describe("overCap, daily limit per visitor", () => {
  const DAY = { perVisitorHour: 5, perVisitorDay: 20, perSiteDay: 300 };

  it("refuses a visitor's 21st question in 24 hours, even when the last hour is quiet", async () => {
    const a = await visitor();
    await asked(a, 20, 120);
    expect(await overCap(a, DAY)).toBe("visitor_day");
  });

  it("allows the 20th question in 24 hours", async () => {
    const a = await visitor();
    await asked(a, 19, 120);
    expect(await overCap(a, DAY)).toBeNull();
  });

  it("forgets questions older than 24 hours", async () => {
    const a = await visitor();
    await asked(a, 20, 25 * 60);
    expect(await overCap(a, DAY)).toBeNull();
  });

  it("names the daily limit when both limits are reached, since it lasts longer", async () => {
    const a = await visitor();
    await asked(a, 20, 1);
    expect(await overCap(a, DAY)).toBe("visitor_day");
  });

  it("still applies the hourly limit below the daily one", async () => {
    const a = await visitor();
    await asked(a, 5, 1);
    expect(await overCap(a, DAY)).toBe("visitor");
  });
});

describe("admitQuestion", () => {
  it("lets exactly the site limit through when questions arrive at the same moment", async () => {
    const limits = { ...LIMITS, perSiteDay: 3 };
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, async () => {
        const v = await visitor();
        return admitQuestion(v, limits, (tx) => asked(v, 1, 1, tx));
      }),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    const refused = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(refused).toHaveLength(7);
    expect(refused.every((r) => r.reason instanceof CapExceededError && r.reason.scope === "site")).toBe(true);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from queries`;
    expect(n).toBe(3);
  });
});

describe("POST /api/protocols/ask over the cap", () => {
  it("answers 429 before any model call and records no question", async () => {
    const a = await visitor();
    await asked(a, 5); // the configured hourly limit
    const cookie = `${SESSION_COOKIE}=${await createSessionCookie(a)}`;
    const res = await POST(new Request("http://localhost/api/protocols/ask", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ client_request_id: crypto.randomUUID(), question: "adrenaline dose anaphylaxis" }),
    }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited_visitor" });
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from queries`;
    expect(n).toBe(5);
  });
});
