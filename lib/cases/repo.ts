import "server-only";
import { sql } from "@/lib/db/client";
import { log } from "@/lib/log";
import type { VerifiedSentence } from "@/lib/protocols/types";
import { lsClient } from "@/lib/tracing/langsmith";

// Demo case history (spec §7): list, read-only reopen, soft delete that keeps a minimal audit.

export interface CaseSummary {
  id: string;
  title: string;
  lastActiveAt: string;
  questionCount: number;
}

export interface StoredTurnEvent {
  seq: number;
  type: string;
  payload: unknown;
  at: string;
}

export interface CaseTurn {
  queryId: string;
  turnNo: number;
  question: string;
  status: string;
  sentences: VerifiedSentence[];
  createdAt: string;
  /** Everything shown live (thinking, steps, tables, conflict…), to rebuild the turn exactly. */
  events: StoredTurnEvent[];
}

export interface CaseDetail {
  id: string;
  title: string;
  startedAt: string;
  turns: CaseTurn[];
  superseded: { versionId: string; title: string; old: string; new: string; date: string }[];
}

export async function listCases(userId: string): Promise<CaseSummary[]> {
  const rows = await sql<{ id: string; title: string | null; last_active_at: Date; n: number }[]>`
    select s.id, s.title, s.last_active_at, count(q.id)::int as n
    from sessions s join queries q on q.session_id = s.id
    where s.user_id = ${userId} and s.deleted_at is null
    group by s.id
    order by s.last_active_at desc`;
  return rows.map((r) => ({
    id: r.id,
    title: r.title ?? "Untitled case",
    lastActiveAt: new Date(r.last_active_at).toISOString(),
    questionCount: r.n,
  }));
}

export async function getCase(userId: string, id: string): Promise<CaseDetail | null> {
  const [s] = await sql<{ id: string; title: string | null; started_at: Date }[]>`
    select id, title, started_at from sessions where id = ${id} and user_id = ${userId} and deleted_at is null`;
  if (!s) return null;

  const turns = await sql<
    { id: string; turn_no: number; scrubbed_question: string | null; status: string; answer: { sentences?: VerifiedSentence[] } | null; created_at: Date }[]
  >`
    select id, turn_no, scrubbed_question, status, answer, created_at
    from queries where session_id = ${id} order by turn_no`;

  // Cited versions that have since been replaced by a newer current version.
  const superseded = await sql<{ versionId: string; title: string; old: string; new: string; date: string }[]>`
    select distinct old.id as "versionId", d.title, old.version as old, cur.version as new, to_char(cur.approved_on, 'YYYY-MM-DD') as date
    from queries q
    cross join lateral unnest(q.version_ids) as cited(version_id)
    join document_versions old on old.id = cited.version_id and old.status = 'superseded'
    join documents d on d.id = old.document_id
    join document_versions cur on cur.document_id = old.document_id and cur.status = 'current'
    where q.session_id = ${id}`;

  const ids = turns.map((t) => t.id);
  const eventRows = ids.length
    ? await sql<{ query_id: string; seq: number; type: string; payload: unknown; created_at: Date }[]>`
        select query_id, seq, type, payload, created_at from query_events
        where query_id = any (${ids}::uuid[]) order by query_id, seq`
    : [];
  const eventsByQuery = new Map<string, StoredTurnEvent[]>();
  for (const e of eventRows) {
    const list = eventsByQuery.get(e.query_id) ?? [];
    list.push({ seq: e.seq, type: e.type, payload: e.payload, at: new Date(e.created_at).toISOString() });
    eventsByQuery.set(e.query_id, list);
  }

  return {
    id: s.id,
    title: s.title ?? "Untitled case",
    startedAt: new Date(s.started_at).toISOString(),
    turns: turns.map((t) => ({
      queryId: t.id,
      turnNo: t.turn_no,
      question: t.scrubbed_question ?? "",
      status: t.status,
      sentences: t.answer?.sentences ?? [],
      createdAt: new Date(t.created_at).toISOString(),
      events: eventsByQuery.get(t.id) ?? [],
    })),
    superseded,
  };
}

async function eraseSessions(sessionIds: string[]): Promise<void> {
  if (sessionIds.length === 0) return;
  await sql.begin(async (tx) => {
    await tx`
      update sessions set deleted_at = now(), ended_at = coalesce(ended_at, now()), end_reason = 'deleted', title = null
      where id = any (${sessionIds}::uuid[])`;
    await tx`
      update queries set scrubbed_question = null, standalone_question = null, rewrite = null, retrieved = null,
             reranked = null, answer = null, verification = null, thinking = null
      where session_id = any (${sessionIds}::uuid[])`;
    await tx`delete from query_events where query_id in (select id from queries where session_id = any (${sessionIds}::uuid[]))`;
  });
}

export async function deleteCase(userId: string, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }[]>`
    select id from sessions where id = ${id} and user_id = ${userId} and deleted_at is null`;
  if (rows.length === 0) return false;
  await eraseSessions([id]);
  return true;
}

export async function deleteAllCases(userId: string): Promise<void> {
  const rows = await sql<{ id: string }[]>`select id from sessions where user_id = ${userId} and deleted_at is null`;
  await eraseSessions(rows.map((r) => r.id));
}

export async function recordFeedback(userId: string, queryId: string, value: "up" | "down"): Promise<boolean> {
  const rows = await sql<{ langsmith_run_id: string | null }[]>`
    update queries q set feedback = ${value}
    from sessions s
    where q.id = ${queryId} and s.id = q.session_id and s.user_id = ${userId} and s.deleted_at is null
    returning q.langsmith_run_id`;
  if (rows.length === 0) return false;
  const runId = rows[0].langsmith_run_id;
  const client = lsClient();
  if (runId && client) {
    try {
      await client.createFeedback(runId, "user_thumb", { score: value === "up" ? 1 : 0 });
    } catch (err) {
      log.warn("langsmith_feedback_failed", { query_id: queryId, reason: err instanceof Error ? err.message : "unknown" });
    }
  }
  return true;
}

export interface ProtocolHit {
  versionId: string;
  title: string;
  version: string;
  docNumber: string;
}

const SEARCH_LIMIT = 10;

export async function searchProtocols(q: string): Promise<ProtocolHit[]> {
  const pattern = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const rows = await sql<{ version_id: string; title: string; version: string; doc_number: string }[]>`
    select v.id as version_id, d.title, v.version, d.doc_number
    from documents d join document_versions v on v.document_id = d.id and v.status = 'current'
    where d.title ilike ${pattern}
    order by d.title
    limit ${SEARCH_LIMIT}`;
  return rows.map((r) => ({ versionId: r.version_id, title: r.title, version: r.version, docNumber: r.doc_number }));
}

/** Storage key of a version's PDF (any status, so past cases can show superseded versions). */
export async function versionFile(versionId: string): Promise<string | null> {
  const rows = await sql<{ file_path: string }[]>`
    select file_path from document_versions where id = ${versionId} and status <> 'quarantined'`;
  return rows[0]?.file_path ?? null;
}
