import "server-only";
import { sql } from "@/lib/db/client";

// A repeated client_request_id (double click, retry) attaches to the existing query
// instead of re-running the paid pipeline (spec §8.14).

export async function findQueryByRequestId(clientRequestId: string, userId: string): Promise<{ queryId: string } | null> {
  const rows = await sql<{ id: string }[]>`
    select q.id from queries q join sessions s on s.id = q.session_id
    where q.client_request_id = ${clientRequestId} and s.user_id = ${userId}`;
  return rows[0] ? { queryId: rows[0].id } : null;
}

export async function queryBelongsTo(queryId: string, userId: string): Promise<boolean> {
  const rows = await sql`
    select 1 from queries q join sessions s on s.id = q.session_id
    where q.id = ${queryId} and s.user_id = ${userId} and s.deleted_at is null`;
  return rows.length > 0;
}

export function isDuplicateRequest(err: unknown): boolean {
  const e = err as { code?: string; constraint_name?: string; message?: string };
  return e?.code === "23505" && `${e.constraint_name ?? ""}${e.message ?? ""}`.includes("client_request_id");
}
