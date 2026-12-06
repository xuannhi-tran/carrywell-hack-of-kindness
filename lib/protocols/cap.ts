import "server-only";
import type postgres from "postgres";
import { sql, type Db } from "@/lib/db/client";

export interface CapLimits {
  perVisitorHour: number;
  perSiteDay: number;
}

/**
 * The open demo's cost guard: which cap, if any, a new question from this visitor would break.
 * Counts recorded questions: the visitor's in the last rolling hour, and the whole site's since
 * the start of today (UTC). Checked before any model call.
 */
export async function overCap(userId: string, limits: CapLimits, db: Db = sql): Promise<"visitor" | "site" | null> {
  const [{ visitor, site }] = await db<{ visitor: number; site: number }[]>`
    select
      count(*) filter (where s.user_id = ${userId} and q.created_at > now() - interval '1 hour')::int as visitor,
      count(*) filter (where q.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc')::int as site
    from queries q
    join sessions s on s.id = q.session_id
    where q.created_at >= least(now() - interval '1 hour', date_trunc('day', now() at time zone 'utc') at time zone 'utc')`;
  if (site >= limits.perSiteDay) return "site";
  if (visitor >= limits.perVisitorHour) return "visitor";
  return null;
}

export class CapExceededError extends Error {
  constructor(readonly scope: "visitor" | "site") {
    super(`rate_limited_${scope}`);
  }
}

// One site-wide lock key (an arbitrary constant) for admitting questions.
const ADMIT_LOCK = 4_242_001;

/**
 * Checks the cap and records the question as one step, so a burst of simultaneous questions
 * cannot all read a count under the limit. A transaction-scoped advisory lock serializes
 * admissions (safe behind Supabase's transaction-mode pooler); `start` writes the question's
 * rows on the same transaction, so they are counted the moment the lock is released.
 */
export async function admitQuestion<T>(userId: string, limits: CapLimits, start: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return (await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${ADMIT_LOCK})`;
    const cap = await overCap(userId, limits, tx);
    if (cap) throw new CapExceededError(cap);
    return start(tx);
  })) as T;
}
