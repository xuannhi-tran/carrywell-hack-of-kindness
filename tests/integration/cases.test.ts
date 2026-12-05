import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getFile } from "@/app/api/protocols/[versionId]/file/route";
import { SESSION_COOKIE, createSessionCookie } from "@/lib/auth/session";
import { deleteAllCases, deleteCase, getCase, listCases, recordFeedback, searchProtocols } from "@/lib/cases/repo";
import { sql } from "@/lib/db/client";
import { appendEvent } from "@/lib/http/events";
import { seed } from "@/scripts/seed";
import { axis, resetCorpus, seedChunk } from "../helpers/corpus";

let userId: string;
let otherId: string;

beforeAll(async () => {
  await seed();
  [{ id: userId }] = await sql<{ id: string }[]>`select id from users where display_name = 'Dr Demo'`;
  [{ id: otherId }] = await sql<{ id: string }[]>`insert into users (display_name) values ('Other doctor') returning id`;
});
afterAll(async () => {
  await sql.end();
});
beforeEach(async () => {
  await sql`delete from query_events`;
  await sql`delete from queries`;
  await sql`delete from sessions`;
  await resetCorpus();
});

/** A case with one answered turn citing `versionId`. */
async function seedCase(owner: string, versionId: string, chunkId: string, title = "adult anaphylaxis adrenaline dose") {
  const [s] = await sql<{ id: string }[]>`insert into sessions (user_id, title) values (${owner}, ${title}) returning id`;
  const answer = { sentences: [{ text: "Give adrenaline 0.5 mg IM.", citations: [{ chunk_id: chunkId, version_id: versionId, title: "Anaphylaxis", version: "3.1", page_no: 2, quote: "adrenaline 0.5 mg IM" }] }] };
  const [q] = await sql<{ id: string }[]>`
    insert into queries (session_id, turn_no, client_request_id, status, scrubbed_question, answer, cited, version_ids, config_version)
    values (${s.id}, 1, ${crypto.randomUUID()}, 'answered', ${title}, ${JSON.stringify(answer)}::text::jsonb,
            ${JSON.stringify([{ chunk_id: chunkId, version_id: versionId, page_start: 2 }])}::text::jsonb, ${[versionId]}::uuid[], 'v1')
    returning id`;
  await appendEvent(q.id, 1, { type: "done", data: { query_id: q.id, status: "answered" } });
  return { sessionId: s.id, queryId: q.id };
}

describe("cases", () => {
  it("lists only the user's cases that have questions, newest first", async () => {
    const v = await seedChunk({ docNumber: "A", title: "Anaphylaxis Management (Adult)", text: "x", embedding: axis(1) });
    await seedCase(userId, v.versionId, v.chunkId, "first");
    await seedCase(otherId, v.versionId, v.chunkId, "not mine");
    await sql`insert into sessions (user_id, title) values (${userId}, 'empty')`;
    const list = await listCases(userId);
    expect(list.map((c) => c.title)).toEqual(["first"]);
    expect(list[0].questionCount).toBe(1);
  });

  it("deletes a case: gone from view, content erased, audit kept, events removed", async () => {
    const v = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "x", embedding: axis(1) });
    const { sessionId, queryId } = await seedCase(userId, v.versionId, v.chunkId);
    expect(await deleteCase(userId, sessionId)).toBe(true);
    expect(await getCase(userId, sessionId)).toBeNull();
    const [q] = await sql<{ scrubbed_question: string | null; answer: unknown; cited: unknown[]; version_ids: string[] }[]>`
      select scrubbed_question, answer, cited, version_ids from queries where id = ${queryId}`;
    expect(q.scrubbed_question).toBeNull();
    expect(q.answer).toBeNull();
    expect(q.cited).toHaveLength(1);
    expect(q.version_ids).toEqual([v.versionId]);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from query_events where query_id = ${queryId}`;
    expect(n).toBe(0);
    expect(await listCases(userId)).toEqual([]);
  });

  it("never shows or deletes another user's case", async () => {
    const v = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "x", embedding: axis(1) });
    const { sessionId } = await seedCase(otherId, v.versionId, v.chunkId);
    expect(await getCase(userId, sessionId)).toBeNull();
    expect(await deleteCase(userId, sessionId)).toBe(false);
  });

  it("clears all of the user's cases", async () => {
    const v = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "x", embedding: axis(1) });
    await seedCase(userId, v.versionId, v.chunkId, "one");
    await seedCase(userId, v.versionId, v.chunkId, "two");
    await deleteAllCases(userId);
    expect(await listCases(userId)).toEqual([]);
  });

  it("reports a superseded source on a past case", async () => {
    const old = await seedChunk({ docNumber: "A", title: "Anaphylaxis Management (Adult)", version: "3.1", text: "x", embedding: axis(1) });
    const { sessionId } = await seedCase(userId, old.versionId, old.chunkId);
    await sql`update document_versions set status = 'superseded' where id = ${old.versionId}`;
    await seedChunk({ docNumber: "A", title: "Anaphylaxis Management (Adult)", version: "3.2", text: "y", embedding: axis(1) });
    const c = await getCase(userId, sessionId);
    expect(c!.superseded).toEqual([{ versionId: old.versionId, title: "Anaphylaxis Management (Adult)", old: "3.1", new: "3.2", date: "2026-01-01" }]);
    expect(c!.turns[0].sentences[0].text).toBe("Give adrenaline 0.5 mg IM.");
  });

  it("records thumbs up or down on the user's own query", async () => {
    const v = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "x", embedding: axis(1) });
    const { queryId } = await seedCase(userId, v.versionId, v.chunkId);
    expect(await recordFeedback(userId, queryId, "down")).toBe(true);
    const [q] = await sql<{ feedback: string }[]>`select feedback from queries where id = ${queryId}`;
    expect(q.feedback).toBe("down");
    expect(await recordFeedback(otherId, queryId, "up")).toBe(false);
  });
});

describe("past case events", () => {
  it("returns each turn's stored events in order, for rebuilding the view", async () => {
    const v = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "x", embedding: axis(1) });
    const { sessionId, queryId } = await seedCase(userId, v.versionId, v.chunkId);
    await appendEvent(queryId, 2, { type: "thinking", data: { delta: "Checking section 3." } });
    const c = await getCase(userId, sessionId);
    expect(c!.turns[0].events.map((e) => [e.seq, e.type])).toEqual([[1, "done"], [2, "thinking"]]);
    expect(c!.turns[0].events[1].payload).toEqual({ delta: "Checking section 3." });
    expect(typeof c!.turns[0].events[0].at).toBe("string");
  });
});

describe("protocol search", () => {
  it("finds current protocols by partial title", async () => {
    await seedChunk({ docNumber: "A", title: "Anaphylaxis Management (Adult)", text: "x", embedding: axis(1) });
    await seedChunk({ docNumber: "B", title: "Anaphylaxis Management (Paediatric)", text: "x", embedding: axis(1) });
    await seedChunk({ docNumber: "C", title: "Snakebite", text: "x", embedding: axis(1) });
    await seedChunk({ docNumber: "D", title: "Anaphylaxis (old)", version: "1.0", status: "superseded", text: "x", embedding: axis(1) });
    const hits = await searchProtocols("anaph");
    expect(hits.map((h) => h.title).sort()).toEqual(["Anaphylaxis Management (Adult)", "Anaphylaxis Management (Paediatric)"]);
  });
});

describe("GET /api/protocols/:versionId/file", () => {
  it("serves the stored PDF with an immutable cache header", async () => {
    const v = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "x", embedding: axis(1) });
    const key = "A/v1.0/test.pdf";
    await sql`update document_versions set file_path = ${key} where id = ${v.versionId}`;
    const file = path.join(process.cwd(), ".storage", key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, "%PDF-1.4 test");
    try {
      const cookie = `${SESSION_COOKIE}=${await createSessionCookie(userId)}`;
      const res = await getFile(new Request(`http://localhost/api/protocols/${v.versionId}/file`, { headers: { cookie } }), {
        params: Promise.resolve({ versionId: v.versionId }),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/pdf");
      expect(res.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
      expect(await res.text()).toBe("%PDF-1.4 test");
    } finally {
      await rm(file, { force: true });
    }
  });
});
