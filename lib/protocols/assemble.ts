import "server-only";
import { JevUnavailableError } from "@/lib/ai/jev";
import { TimeoutError } from "@/lib/ai/timeout";
import type { ChunkLike } from "@/lib/safety/verify";
import { jevOrBackup } from "./checks";
import { loadSectionChunks, loadTableChunks } from "./chunkRepo";
import { detectPossibleConflict } from "./conflict";
import type { Chunk, Ctx, Ranked } from "./types";

// Context assembly (spec §8.5 gate 2, §8.6): parent sections, high-alert tables,
// token cap, and the exact context text the answer model and Jev both see.

export interface ContextSection {
  sectionId: string;
  versionId: string;
  title: string;
  version: string;
  heading: string;
  pageStart: number;
  pageEnd: number;
  rank: number;
  chunks: Chunk[];
}

export interface Assembled {
  sections: ContextSection[];
  allowedChunks: Map<string, ChunkLike>;
  highAlertTables: Chunk[];
  possibleConflict: boolean;
  tokenCount: number;
}

export interface AssembleDeps {
  loadSectionChunks(sectionIds: string[]): Promise<Map<string, Chunk[]>>;
  loadTableChunks(versionIds: string[]): Promise<Chunk[]>;
}

const dbDeps: AssembleDeps = { loadSectionChunks, loadTableChunks };

const CHARS_PER_TOKEN = 4;
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

function sectionTokens(s: ContextSection): number {
  return s.chunks.reduce((n, c) => n + estimateTokens(c.displayMd) + estimateTokens(c.sourceText), 0);
}

function toSection(chunks: Chunk[], rank: number): ContextSection {
  const first = chunks[0];
  return {
    sectionId: first.sectionId,
    versionId: first.versionId,
    title: first.title,
    version: first.version,
    heading: first.sectionHeading,
    pageStart: Math.min(...chunks.map((c) => c.pageStart)),
    pageEnd: Math.max(...chunks.map((c) => c.pageEnd)),
    rank,
    chunks,
  };
}

export async function assemble(ranked: Ranked[], ctx: Ctx, deps: AssembleDeps = dbDeps): Promise<Assembled> {
  // Parent sections in rank order (best kept chunk decides the section's rank).
  const order: string[] = [];
  for (const r of ranked) if (!order.includes(r.chunk.sectionId)) order.push(r.chunk.sectionId);
  const bySection = await deps.loadSectionChunks(order);

  let sections = order.map((id, rank) => {
    const loaded = bySection.get(id) ?? [];
    const kept = ranked.filter((r) => r.chunk.sectionId === id).map((r) => r.chunk);
    return toSection(loaded.length ? loaded : kept, rank);
  });

  // High-alert medicines: always include that protocol's full dosing table (spec §8.6): its tables
  // that name a high-alert drug, not every table in it (its document-details table is not one).
  const highAlertVersions = [...new Set(ranked.filter((r) => r.chunk.highAlert).map((r) => r.chunk.versionId))];
  const present = new Set(sections.flatMap((s) => s.chunks.map((c) => c.id)));
  const highAlertTables = (await deps.loadTableChunks(highAlertVersions)).filter((t) => t.isTable && t.highAlert);
  for (const t of highAlertTables) {
    if (present.has(t.id)) continue;
    sections.push(toSection([t], sections.length));
    present.add(t.id);
  }

  // Token cap: drop the lowest-ranked sections first, never a high-alert table.
  const tableIds = new Set(highAlertTables.map((t) => t.id));
  const isTableSection = (s: ContextSection) => s.chunks.every((c) => tableIds.has(c.id));
  let total = sections.reduce((n, s) => n + sectionTokens(s), 0);
  while (total > ctx.cfg.context.max_tokens) {
    const droppable = [...sections].reverse().find((s) => !isTableSection(s) && s !== sections[0]);
    if (!droppable) break;
    sections = sections.filter((s) => s !== droppable);
    total -= sectionTokens(droppable);
  }

  const allChunks = sections.flatMap((s) => s.chunks);
  return {
    sections,
    allowedChunks: new Map(allChunks.map((c) => [c.id, { id: c.id, sourceText: c.sourceText }])),
    highAlertTables,
    possibleConflict: detectPossibleConflict(ranked.map((r) => r.chunk)),
    tokenCount: total,
  };
}

/** The context exactly as the answer model receives it (inside the nonce block). */
export function formatContext(sections: ContextSection[]): string {
  return JSON.stringify(
    sections.flatMap((s) =>
      s.chunks.map((c) => ({
        chunk_id: c.id,
        title: c.title,
        version: c.version,
        page: c.pageStart,
        text: c.displayMd,
        source_text: c.sourceText,
      })),
    ),
  );
}

export const ANSWERABLE_QUESTION = "Do these protocol sections contain enough information to answer the question?";

/**
 * Gate 2 (spec §8.5): Jev on the exact assembled context, or the backup model when Jev is down.
 * If both are unavailable, let it through.
 */
export async function isAnswerable(
  question: string,
  assembledText: string,
  ctx: Ctx,
): Promise<{ answerable: boolean; skipped: boolean; p?: number }> {
  try {
    const { p } = await jevOrBackup(`${question}\n\n${assembledText}`, ANSWERABLE_QUESTION, { timeoutMs: ctx.cfg.timeouts_ms.answerable }, ctx);
    return { answerable: p >= ctx.cfg.jev.answerable_threshold, skipped: false, p };
  } catch (err) {
    if (err instanceof JevUnavailableError || err instanceof TimeoutError) return { answerable: true, skipped: true };
    throw err;
  }
}
