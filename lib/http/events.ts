import "server-only";
import { sql } from "@/lib/db/client";
import type { PipelineEvent } from "@/lib/protocols/types";

// Every SSE event is stored as it is sent, so a dropped connection can resume (spec §8.14).

export interface StoredEvent {
  seq: number;
  type: PipelineEvent["type"];
  payload: unknown;
}

export async function appendEvent(queryId: string, seq: number, e: PipelineEvent): Promise<void> {
  await sql`
    insert into query_events (query_id, seq, type, payload)
    values (${queryId}, ${seq}, ${e.type}, ${JSON.stringify(e.data)}::text::jsonb)`;
}

export async function eventsAfter(queryId: string, afterSeq: number): Promise<StoredEvent[]> {
  return sql<StoredEvent[]>`
    select seq, type, payload from query_events
    where query_id = ${queryId} and seq > ${afterSeq}
    order by seq`;
}
