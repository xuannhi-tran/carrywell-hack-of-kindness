import "server-only";
import { sql } from "@/lib/db/client";

export interface CapLimits {
  perVisitorHour: number;
  perSiteDay: number;
}

/**
 * The open demo's cost guard: which cap, if any, a new question from this visitor would break.
 * Counts recorded questions: the visitor's in the last rolling hour, and the whole site's since
 * the start of today (UTC). Checked before any model call.
 */
export async function overCap(userId: string, limits: CapLimits): Promise<"visitor" | "site" | null> {
  const [{ visitor, site }] = await sql<{ visitor: number; site: number }[]>`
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
