import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/config/env";
import * as schema from "./schema";

// One pool per process (reused across dev hot reloads). prepare:false keeps it
// compatible with Supabase's transaction-mode pooler.
const globalForDb = globalThis as unknown as { __cwSql?: postgres.Sql };

export const sql: postgres.Sql =
  globalForDb.__cwSql ?? postgres(env().DATABASE_URL, { prepare: false, max: 5, onnotice: () => {} });
if (process.env.NODE_ENV !== "production") globalForDb.__cwSql = sql;

export const db = drizzle(sql, { schema });

/** The pool or an open transaction: helpers that may run inside either take this. */
export type Db = postgres.Sql | postgres.TransactionSql;

/** pgvector literal for a query parameter: `${toVector(v)}::vector`. */
export function toVector(v: number[]): string {
  return `[${v.join(",")}]`;
}
