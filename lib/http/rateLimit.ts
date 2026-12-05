import "server-only";
import { sql } from "@/lib/db/client";

export interface RateLimitResult {
  ok: boolean;
  count: number;
  retryAfterS: number;
}

/** Fixed-window counter in Postgres (05-Backend-Schema §3). Atomic per key and window. */
export async function hitRateLimit(key: string, max: number, windowS: number, now = new Date()): Promise<RateLimitResult> {
  const windowMs = windowS * 1000;
  const start = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const [row] = await sql<{ count: number }[]>`
    insert into rate_limits (key, window_start, count) values (${key}, ${start.toISOString()}::timestamptz, 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1
    returning count`;
  const retryAfterS = Math.max(1, Math.ceil((start.getTime() + windowMs - now.getTime()) / 1000));
  return { ok: row.count <= max, count: row.count, retryAfterS };
}

/** Reads the current window's count without incrementing it. */
export async function peekRateLimit(key: string, max: number, windowS: number, now = new Date()): Promise<RateLimitResult> {
  const windowMs = windowS * 1000;
  const start = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const rows = await sql<{ count: number }[]>`
    select count from rate_limits where key = ${key} and window_start = ${start.toISOString()}::timestamptz`;
  const count = rows[0]?.count ?? 0;
  const retryAfterS = Math.max(1, Math.ceil((start.getTime() + windowMs - now.getTime()) / 1000));
  return { ok: count < max, count, retryAfterS };
}
