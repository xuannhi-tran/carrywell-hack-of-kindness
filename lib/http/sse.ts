import "server-only";
import { eventsAfter } from "./events";

// Server-sent events: every event carries `id: <seq>` so the browser can resume (spec §8.14).

const encoder = new TextEncoder();

export function sseChunk(seq: number, type: string, data: unknown): Uint8Array {
  return encoder.encode(`id: ${seq}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
}

export const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  "cache-control": "no-cache, no-transform",
  connection: "keep-alive",
  "x-accel-buffering": "no",
} as const;

const POLL_MS = 200;
const TAIL_MAX_MS = 55_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends stored events after `afterSeq`, then keeps polling for new ones until `done`
 * (or the time budget runs out). Used for resume and for duplicate requests.
 */
export async function tailEvents(
  queryId: string,
  afterSeq: number,
  send: (seq: number, type: string, data: unknown) => void,
  opts: { pollMs?: number; maxMs?: number } = {},
): Promise<void> {
  const deadline = Date.now() + (opts.maxMs ?? TAIL_MAX_MS);
  let last = afterSeq;
  while (Date.now() < deadline) {
    for (const e of await eventsAfter(queryId, last)) {
      send(e.seq, e.type, e.payload);
      last = e.seq;
      if (e.type === "done") return;
    }
    await sleep(opts.pollMs ?? POLL_MS);
  }
}
