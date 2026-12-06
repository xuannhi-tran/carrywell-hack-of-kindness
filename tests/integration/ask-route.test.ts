import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/protocols/ask/route";
import { GET } from "@/app/api/protocols/ask/[queryId]/stream/route";
import { SESSION_COOKIE, createSessionCookie } from "@/lib/auth/session";
import { sql } from "@/lib/db/client";
import { appendEvent } from "@/lib/http/events";
import { seed } from "@/scripts/seed";
import { axis, resetCorpus, seedChunk } from "../helpers/corpus";
import { RESPONSES_URL, responsesBody, responsesStream } from "../helpers/openai";

const JEV = "https://api.typesafe.ai/v1/systemone";
const server = setupServer();
let userId: string;
let cookie: string;
let chunkId: string;
let rewriteCalls = 0;

beforeAll(async () => {
  server.listen({ onUnhandledFrame: "error" });
  await seed();
  [{ id: userId }] = await sql<{ id: string }[]>`select id from users where display_name = 'Dr Demo'`;
  cookie = `${SESSION_COOKIE}=${await createSessionCookie(userId)}`;
});
afterAll(async () => {
  server.close();
  await sql.end();
});
afterEach(() => server.resetHandlers());

beforeEach(async () => {
  await sql`delete from query_events`;
  await sql`delete from queries`;
  await sql`delete from sessions`;
  await resetCorpus();
  ({ chunkId } = await seedChunk({ docNumber: "WCDH-001", title: "Anaphylaxis Management (Adult)", version: "3.2", text: "Give adrenaline 0.5 mg IM into the lateral thigh.", embedding: axis(1) }));
  rewriteCalls = 0;
  server.use(
    http.post("https://api.openai.com/v1/embeddings", async ({ request }) => {
      const { input } = (await request.json()) as { input: string[] };
      return HttpResponse.json({ object: "list", model: "x", data: input.map((_, index) => ({ object: "embedding", index, embedding: axis(1) })), usage: { prompt_tokens: 1, total_tokens: 1 } });
    }),
    http.post(RESPONSES_URL, async ({ request }) => {
      const body = (await request.json()) as { stream?: boolean };
      if (body.stream) {
        return responsesStream({ output: JSON.stringify({ status: "answered", sentences: [{ text: "Give adrenaline 0.5 mg IM.", citations: [{ chunk_id: chunkId, quote: "Give adrenaline 0.5 mg IM" }] }], show_full_table_chunk_ids: [] }) });
      }
      rewriteCalls += 1;
      return HttpResponse.json(responsesBody({
        intent: "answer", normalized_question: "q", keyword_query: "adrenaline anaphylaxis", semantic_query: "adrenaline anaphylaxis",
        filters: { population: null, department: null }, sub_questions: [], ambiguous_terms: [], standalone_question: "Adult anaphylaxis: adrenaline dose",
        is_follow_up: false, topic_changed: false, interpretation: { expansions: [], assumed_population: "adult", population_was_stated: false },
      }));
    }),
    http.post(JEV, async ({ request }) => {
      const { questions } = (await request.json()) as { questions: { q: { instructions: string } } };
      const p = questions.q.instructions.includes("change the assistant") ? 0.05 : 0.9;
      return HttpResponse.json({ model: "jev-1.14.0", answers: { q: { noul: p } } });
    }),
  );
});

interface SseEvent { id: number; event: string; data: Record<string, unknown> }

async function readSse(res: Response): Promise<SseEvent[]> {
  const text = await res.text();
  return text.split("\n\n").filter((b) => b.trim()).map((block) => {
    const get = (k: string) => block.split("\n").find((l) => l.startsWith(`${k}: `))?.slice(k.length + 2) ?? "";
    return { id: Number(get("id")), event: get("event"), data: JSON.parse(get("data") || "{}") };
  });
}

function postAsk(body: Record<string, unknown>) {
  return POST(new Request("http://localhost/api/protocols/ask", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) }));
}

function getStream(queryId: string, lastEventId: number) {
  return GET(new Request(`http://localhost/api/protocols/ask/${queryId}/stream`, { headers: { cookie, "last-event-id": String(lastEventId) } }), { params: Promise.resolve({ queryId }) });
}

describe("POST /api/protocols/ask", () => {
  it("lets a guest with no users row yet ask, creating the row on first use", async () => {
    const guestId = crypto.randomUUID();
    const guestCookie = `${SESSION_COOKIE}=${await createSessionCookie(guestId)}`;
    const res = await POST(new Request("http://localhost/api/protocols/ask", {
      method: "POST",
      headers: { cookie: guestCookie, "content-type": "application/json" },
      body: JSON.stringify({ client_request_id: crypto.randomUUID(), question: "adrenaline dose anaphylaxis" }),
    }));
    const events = await readSse(res);
    expect(events.at(-1)).toMatchObject({ event: "done", data: { status: "answered" } });
    const [user] = await sql<{ display_name: string }[]>`select display_name from users where id = ${guestId}`;
    expect(user?.display_name).toBe("Guest");
  });

  it("streams events with sequential ids ending in done", async () => {
    const res = await postAsk({ client_request_id: crypto.randomUUID(), question: "adrenaline dose anaphylaxis" });
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const events = await readSse(res);
    expect(events.map((e) => e.id)).toEqual(events.map((_, i) => i + 1));
    expect(events.at(-1)).toMatchObject({ event: "done", data: { status: "answered" } });
    expect(events.some((e) => e.event === "sentence")).toBe(true);
  });

  it("runs the pipeline once for a repeated client_request_id", async () => {
    const id = crypto.randomUUID();
    const first = await readSse(await postAsk({ client_request_id: id, question: "adrenaline dose anaphylaxis" }));
    const second = await readSse(await postAsk({ client_request_id: id, question: "adrenaline dose anaphylaxis" }));
    expect(rewriteCalls).toBe(1);
    expect(second.at(-1)!.data.query_id).toBe(first.at(-1)!.data.query_id);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from queries where client_request_id = ${id}`;
    expect(n).toBe(1);
  });

  it("runs the pipeline once when the same request arrives twice at the same time", async () => {
    const id = crypto.randomUUID();
    const [a, b] = await Promise.all([
      postAsk({ client_request_id: id, question: "adrenaline dose anaphylaxis" }).then(readSse),
      postAsk({ client_request_id: id, question: "adrenaline dose anaphylaxis" }).then(readSse),
    ]);
    expect(a.at(-1)!.data.query_id).toBe(b.at(-1)!.data.query_id);
    expect(rewriteCalls).toBe(1);
  });

  it("rejects an empty or over-long question with 400 and never runs the pipeline (Review Focus 2)", async () => {
    for (const question of ["   ", "x".repeat(1001)]) {
      const res = await postAsk({ client_request_id: crypto.randomUUID(), question });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "question_invalid" });
    }
    expect(rewriteCalls).toBe(0);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from queries`;
    expect(n).toBe(0);
  });

  it("refuses requests without a session", async () => {
    const res = await POST(new Request("http://localhost/api/protocols/ask", { method: "POST", body: "{}" }));
    expect(res.status).toBe(401);
  });
});

describe("GET /api/protocols/ask/:queryId/stream", () => {
  it("replays the events after Last-Event-ID through done once finished (Review Focus 5)", async () => {
    const all = await readSse(await postAsk({ client_request_id: crypto.randomUUID(), question: "adrenaline dose anaphylaxis" }));
    const queryId = all.at(-1)!.data.query_id as string;
    const replay = await readSse(await getStream(queryId, 2));
    expect(replay.map((e) => e.id)).toEqual(all.slice(2).map((e) => e.id));
    expect(replay.at(-1)!.event).toBe("done");
  });

  it("sends stored events and then live ones, without duplicates, while the query runs", async () => {
    const [s] = await sql<{ id: string }[]>`insert into sessions (user_id) values (${userId}) returning id`;
    const [q] = await sql<{ id: string }[]>`
      insert into queries (session_id, turn_no, client_request_id, config_version) values (${s.id}, 1, ${crypto.randomUUID()}, 'v1') returning id`;
    await appendEvent(q.id, 1, { type: "stage", data: { name: "rewrite", ms: 1, summary: "x" } });
    await appendEvent(q.id, 2, { type: "thinking", data: { delta: "a" } });
    const pending = getStream(q.id, 0).then(readSse);
    setTimeout(async () => {
      await appendEvent(q.id, 3, { type: "thinking", data: { delta: "b" } });
      await appendEvent(q.id, 4, { type: "done", data: { query_id: q.id, status: "answered" } });
    }, 400);
    const events = await pending;
    expect(events.map((e) => e.id)).toEqual([1, 2, 3, 4]);
  });

  it("does not show another user's query", async () => {
    const [other] = await sql<{ id: string }[]>`insert into users (display_name) values ('Someone else') returning id`;
    const [s] = await sql<{ id: string }[]>`insert into sessions (user_id) values (${other.id}) returning id`;
    const [q] = await sql<{ id: string }[]>`
      insert into queries (session_id, turn_no, client_request_id, config_version) values (${s.id}, 1, ${crypto.randomUUID()}, 'v1') returning id`;
    expect((await getStream(q.id, 0)).status).toBe(404);
  });
});
