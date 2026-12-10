import "server-only";
import { sql } from "@/lib/db/client";
import { POPULATIONS, type Population } from "./types";

// The contents tree the section picker reads (spec 2026-12-11 §5.2): every current protocol, then
// its sections with a one-line summary. Refs ("S1"…) stand in for UUIDs so the model never copies one.

export interface TreeSection {
  /** "S1".., stable for one corpus_version, in protocol title → section order. */
  ref: string;
  sectionId: string;
  versionId: string;
  title: string;
  version: string;
  /** From documents.population; [] means the protocol covers every group. */
  population: Population[];
  headingPath: string;
  pageStart: number;
  pageEnd: number;
  /** "" when absent: the heading stands in. */
  summary: string;
  table: boolean;
  highAlert: boolean;
  flowchart: boolean;
}

export interface RenderedTree {
  text: string;
  byRef: Map<string, TreeSection>;
  bySectionId: Map<string, TreeSection>;
}

function flags(s: TreeSection): string {
  return [s.table && "[table]", s.highAlert && "[high-alert]", s.flowchart && "[flowchart]"].filter(Boolean).join(" ");
}

/** Renders the tree; with a population, only that group's protocols and all-groups protocols (a hard filter). */
export function renderTree(sections: TreeSection[], opts: { population?: Population | null }): RenderedTree {
  const p = opts.population;
  const kept = p ? sections.filter((s) => s.population.length === 0 || s.population.includes(p)) : sections;
  const lines: string[] = [];
  let protocol = "";
  for (const s of kept) {
    if (s.versionId !== protocol) {
      protocol = s.versionId;
      const groups = s.population.length ? s.population.join(", ") : "all groups";
      lines.push(`${s.title} v${s.version} [${groups}]`);
    }
    const f = flags(s);
    lines.push(`  ${s.ref} ${s.headingPath} (p${s.pageStart}-${s.pageEnd})${f ? ` ${f}` : ""}: ${s.summary || s.headingPath}`);
  }
  return {
    text: lines.join("\n"),
    byRef: new Map(kept.map((s) => [s.ref, s])),
    bySectionId: new Map(kept.map((s) => [s.sectionId, s])),
  };
}

interface TreeRow {
  section_id: string;
  version_id: string;
  title: string;
  version: string;
  population: string[];
  heading_path: string;
  page_start: number;
  page_end: number;
  summary: string;
  table: boolean;
  high_alert: boolean;
  flowchart: boolean;
}

let cached: { key: string; sections: TreeSection[] } | null = null;

/** Every section of every current version, cached until corpus_state changes (ingest or backfill bumps it). */
export async function loadTreeSections(): Promise<TreeSection[]> {
  const [state] = await sql<{ v: number; t: string }[]>`select corpus_version as v, updated_at::text as t from corpus_state where id = 1`;
  const key = state ? `${state.v}@${state.t}` : "none";
  if (cached?.key === key) return cached.sections;

  const rows = await sql<TreeRow[]>`
    select s.id as section_id, s.version_id, d.title, v.version, d.population, s.heading_path, s.page_start, s.page_end,
           s.summary,
           coalesce(bool_or(c.is_table), false) as table,
           coalesce(bool_or(c.high_alert), false) as high_alert,
           coalesce(bool_or(c.derived), false) as flowchart
    from sections s
    join document_versions v on v.id = s.version_id
    join documents d on d.id = v.document_id
    left join chunks c on c.section_id = s.id
    where v.status = 'current'
    group by s.id, d.title, v.version, d.population
    order by d.title, v.version, s.ord`;
  const sections = rows.map((r, i): TreeSection => ({
    ref: `S${i + 1}`,
    sectionId: r.section_id,
    versionId: r.version_id,
    title: r.title,
    version: r.version,
    population: r.population.filter((p): p is Population => (POPULATIONS as readonly string[]).includes(p)),
    headingPath: r.heading_path,
    pageStart: r.page_start,
    pageEnd: r.page_end,
    summary: r.summary,
    table: r.table,
    highAlert: r.high_alert,
    flowchart: r.flowchart,
  }));
  cached = { key, sections };
  return sections;
}
