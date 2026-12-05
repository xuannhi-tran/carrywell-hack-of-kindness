import { afterAll, describe, expect, it } from "vitest";
import { sql } from "@/lib/db/client";
import { appendEvent, eventsAfter } from "@/lib/http/events";
import { readRetrievalCache, writeRetrievalCache } from "@/lib/protocols/cache";
import { seed } from "@/scripts/seed";

afterAll(async () => {
  await sql.end();
});

describe("JSON columns store objects, not JSON strings", () => {
  it("stores SSE event payloads as objects", async () => {
    await seed();
    const [u] = await sql<{ id: string }[]>`select id from users limit 1`;
    const [s] = await sql<{ id: string }[]>`insert into sessions (user_id) values (${u.id}) returning id`;
    const [q] = await sql<{ id: string }[]>`
      insert into queries (session_id, turn_no, client_request_id, config_version) values (${s.id}, 1, ${crypto.randomUUID()}, 'v1') returning id`;
    await appendEvent(q.id, 1, { type: "thinking", data: { delta: "x" } });
    const [row] = await sql<{ t: string }[]>`select jsonb_typeof(payload) as t from query_events where query_id = ${q.id}`;
    expect(row.t).toBe("object");
    expect((await eventsAfter(q.id, 0))[0].payload).toEqual({ delta: "x" });
  });

  it("round-trips the retrieval cache as an object", async () => {
    await writeRetrievalCache("json-probe", 7, { refs: [{ id: "a", rrfScore: 1, bm25Rank: 1, vecRank: null }], refineOptions: [] });
    const [row] = await sql<{ t: string }[]>`select jsonb_typeof(results) as t from retrieval_cache where key = 'json-probe'`;
    expect(row.t).toBe("object");
    expect((await readRetrievalCache("json-probe", 7))?.refs[0].id).toBe("a");
  });
});
