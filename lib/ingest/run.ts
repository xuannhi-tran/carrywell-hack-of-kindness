// Ingest orchestration (spec §6): register → pages (text + guarded vision) → guardrail
// scan → sections (with contents-tree summaries) and chunks → align, tag, header, embed → index. Runs from a laptop.
import { copyFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { embed, setDefaultEmbeddingCache } from "@/lib/ai/openai";
import { getConfig } from "@/lib/config/config";
import { env } from "@/lib/config/env";
import { ManifestSchema } from "@/lib/corpus/generate";
import { sql, toVector } from "@/lib/db/client";
import { dbEmbeddingCache } from "@/lib/db/embeddingCache";
import { readGlossaryFile } from "@/lib/protocols/glossaryFile";
import { alignSourceText } from "./align";
import { buildSections, chunkSection, tagDraft } from "./chunk";
import { modelContextHeader, type ContextHeaderFn } from "./enrich";
import { ingestPages } from "./pages";
import { registerVersion, type VersionMeta } from "./register";
import { scanVersion } from "./scan";
import { modelSectionSummary, type SectionSummaryFn } from "./summary";
import type { PageMarkdownFn } from "./vision";

const ROOT = path.join(process.cwd(), "data", "protocols");

export interface IngestDeps {
  pageMarkdown?: PageMarkdownFn;
  contextHeader?: ContextHeaderFn;
  sectionSummary?: SectionSummaryFn;
  embedder?: (texts: string[]) => Promise<number[][]>;
  jev?: (text: string) => Promise<number>;
  storage: "local" | "supabase" | "none";
}

export interface DocResult {
  versionId: string;
  skipped: boolean;
  quarantined: boolean;
  chunks: number;
}

async function store(meta: VersionMeta, bytes: Uint8Array, versionId: string, mode: IngestDeps["storage"], localFile?: string) {
  if (mode === "none") return;
  const [{ file_path: key }] = await sql<{ file_path: string }[]>`select file_path from document_versions where id = ${versionId}`;
  if (mode === "local") {
    const dest = path.join(process.cwd(), ".storage", key);
    await mkdir(path.dirname(dest), { recursive: true });
    if (localFile) await copyFile(localFile, dest);
    return;
  }
  const e = env();
  if (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY) throw new Error("STORAGE_MODE=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  const supabase = createClient(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { error } = await supabase.storage.from("protocols").upload(key, bytes, { contentType: "application/pdf", upsert: true });
  if (error) throw new Error(`upload ${meta.doc_number} v${meta.version}: ${error.message}`);
}

export async function ingestDocument(meta: VersionMeta, bytes: Uint8Array, deps: IngestDeps, localFile?: string): Promise<DocResult> {
  const reg = await registerVersion(meta, bytes);
  if (reg.skipped) return { versionId: reg.versionId, skipped: true, quarantined: false, chunks: 0 };

  const pages = await ingestPages(reg.versionId, bytes, { pageMarkdown: deps.pageMarkdown });
  const scan = await scanVersion(reg.versionId, pages, { jev: deps.jev });
  if (scan.quarantined) return { versionId: reg.versionId, skipped: false, quarantined: true, chunks: 0 };

  const glossary = readGlossaryFile();
  const highAlert = JSON.parse(await readFile(path.join(ROOT, "high-alert.json"), "utf8").catch(() => "[]")) as string[];
  const header = deps.contextHeader ?? modelContextHeader;
  const summarize = deps.sectionSummary ?? modelSectionSummary;
  const embedder = deps.embedder ?? ((texts: string[]) => embed(texts));
  const textOf = new Map(pages.map((p) => [p.pageNo, p.text]));
  const { model, dimensions } = getConfig().models.embedding;

  let count = 0;
  for (const section of buildSections(pages)) {
    // Written only after the guardrail scan passed: a quarantined version never gets a summary.
    const summary = await summarize({ title: meta.title, version: meta.version, headingPath: section.headingPath, markdown: section.markdown });
    const [sec] = await sql<{ id: string }[]>`
      insert into sections (version_id, ord, heading_path, page_start, page_end, markdown, summary)
      values (${reg.versionId}, ${section.ord}, ${section.headingPath}, ${section.pageStart}, ${section.pageEnd}, ${section.markdown}, ${summary})
      returning id`;
    const drafts = chunkSection(section);
    const rows = [];
    for (const d of drafts) {
      const pageTexts = Array.from({ length: d.pageEnd - d.pageStart + 1 }, (_, i) => textOf.get(d.pageStart + i) ?? "");
      const sourceText = alignSourceText(d.displayMd, pageTexts);
      const contextHeader = await header({ title: meta.title, version: meta.version, heading: section.headingPath, displayMd: d.displayMd });
      rows.push({ d, sourceText, contextHeader, tags: tagDraft({ heading: section.headingPath, displayMd: d.displayMd, sourceText }, glossary, highAlert) });
    }
    const vectors = rows.length ? await embedder(rows.map((r) => `${r.contextHeader}\n${r.sourceText}`)) : [];
    for (const [i, r] of rows.entries()) {
      await sql`
        insert into chunks (section_id, version_id, ord, page_start, page_end, display_md, source_text, context_header,
                            is_table, derived, high_alert, drugs, population, embedding, embed_model)
        values (${sec.id}, ${reg.versionId}, ${r.d.ord}, ${r.d.pageStart}, ${r.d.pageEnd}, ${r.d.displayMd}, ${r.sourceText}, ${r.contextHeader},
                ${r.d.isTable}, ${r.d.derived}, ${r.tags.highAlert}, ${r.tags.drugs}, ${meta.population},
                ${toVector(vectors[i])}::vector, ${`${model}@${dimensions}`})`;
      count += 1;
    }
  }
  await store(meta, bytes, reg.versionId, deps.storage, localFile);
  return { versionId: reg.versionId, skipped: false, quarantined: false, chunks: count };
}

/** Ingests every manifest entry (superseded versions first) and bumps corpus_version once. */
export async function runIngest(opts: { storage: "local" | "supabase"; ids?: string[] }) {
  setDefaultEmbeddingCache(dbEmbeddingCache());
  const manifest = ManifestSchema.parse(JSON.parse(await readFile(path.join(ROOT, "manifest.json"), "utf8")))
    .filter((e) => !opts.ids?.length || opts.ids.includes(e.id))
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "superseded" ? -1 : 1));

  const summary = { versions: 0, chunks: 0, quarantined: 0, skipped: 0, corpusVersion: 0 };
  for (const e of manifest) {
    const file = path.join(ROOT, "pdf", e.file);
    const r = await ingestDocument(e, new Uint8Array(await readFile(file)), { storage: opts.storage }, file);
    if (r.skipped) summary.skipped += 1;
    else summary.versions += 1;
    if (r.quarantined) summary.quarantined += 1;
    summary.chunks += r.chunks;
    console.log(`${r.skipped ? "skip" : r.quarantined ? "QUARANTINED" : "ingested"} ${e.file}${r.chunks ? ` (${r.chunks} chunks)` : ""}`);
  }
  if (summary.versions > 0) await sql`update corpus_state set corpus_version = corpus_version + 1, updated_at = now() where id = 1`;
  const [{ v }] = await sql<{ v: number }[]>`select corpus_version as v from corpus_state where id = 1`;
  summary.corpusVersion = v;
  return summary;
}
