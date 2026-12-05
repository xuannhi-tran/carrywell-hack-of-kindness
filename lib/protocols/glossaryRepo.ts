import "server-only";
import { db } from "@/lib/db/client";
import { glossary } from "@/lib/db/schema";
import { GlossaryEntrySchema, type GlossaryEntry } from "./glossary";

/** Glossary rows from the database (seeded from data/protocols/glossary.json). */
export async function loadGlossary(): Promise<GlossaryEntry[]> {
  const rows = await db.select().from(glossary);
  return rows.map((r) => GlossaryEntrySchema.parse(r));
}
