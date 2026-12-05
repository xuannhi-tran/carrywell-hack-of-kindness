// Registers a protocol version (spec §6 step 1): one document per doc_number,
// versions keyed by file hash, and at most one current version per document.
import { createHash } from "node:crypto";
import { sql } from "@/lib/db/client";
import { pageCount } from "./extract";

export interface VersionMeta {
  doc_number: string;
  title: string;
  department: string;
  population: string[];
  version: string;
  approved_on: string;
  review_due: string;
  status: "current" | "superseded";
  trap_labels: string[];
  sources: { title: string; url: string }[];
}

export const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** Storage key for a version's PDF (05-Backend-Schema §5). */
export const storageKey = (meta: Pick<VersionMeta, "doc_number" | "version">, hash: string) => `${meta.doc_number}/v${meta.version}/${hash}.pdf`;

export async function registerVersion(meta: VersionMeta, bytes: Uint8Array): Promise<{ versionId: string; skipped: boolean }> {
  const hash = sha256(bytes);
  const [existing] = await sql<{ id: string }[]>`select id from document_versions where sha256 = ${hash}`;
  if (existing) return { versionId: existing.id, skipped: true };
  const pages = await pageCount(bytes);

  return sql.begin(async (tx) => {
    const [doc] = await tx<{ id: string }[]>`
      insert into documents (doc_number, title, department, population)
      values (${meta.doc_number}, ${meta.title}, ${meta.department}, ${meta.population})
      on conflict (doc_number) do update set title = excluded.title, department = excluded.department, population = excluded.population
      returning id`;
    if (meta.status === "current") {
      await tx`update document_versions set status = 'superseded' where document_id = ${doc.id} and status = 'current'`;
    }
    const [v] = await tx<{ id: string }[]>`
      insert into document_versions (document_id, version, status, approved_on, review_due, file_path, sha256, page_count, sources, trap_labels)
      values (${doc.id}, ${meta.version}, ${meta.status}, ${meta.approved_on}, ${meta.review_due}, ${storageKey(meta, hash)}, ${hash},
              ${pages}, ${JSON.stringify(meta.sources)}::text::jsonb, ${meta.trap_labels})
      returning id`;
    return { versionId: v.id, skipped: false };
  });
}
