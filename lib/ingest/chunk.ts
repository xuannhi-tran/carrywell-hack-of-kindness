// Sections and chunks (spec §6 steps 4–5): sections by numbered top-level heading;
// chunks of about 200–400 tokens; a table is one chunk, even across a page break.
import { Lexer } from "marked";
import { getConfig } from "@/lib/config/config";
import { containsTerm, type GlossaryEntry } from "@/lib/protocols/glossary";

export interface PageInput {
  pageNo: number;
  markdown: string;
  text: string;
  isDiagram: boolean;
  ingestFlags: string[];
}

interface Block {
  kind: "table" | "text";
  raw: string;
  page: number;
  derived: boolean;
}

export interface Section {
  ord: number;
  headingPath: string;
  pageStart: number;
  pageEnd: number;
  markdown: string;
  blocks: Block[];
}

export interface DraftChunk {
  ord: number;
  pageStart: number;
  pageEnd: number;
  displayMd: string;
  isTable: boolean;
  derived: boolean;
}

export function buildSections(pages: PageInput[]): Section[] {
  const sections: Section[] = [];
  let cur: Section | null = null;
  const open = (heading: string, page: number) => {
    cur = { ord: sections.length, headingPath: heading, pageStart: page, pageEnd: page, markdown: "", blocks: [] };
    sections.push(cur);
    return cur;
  };
  for (const p of pages) {
    if (p.ingestFlags.includes("low_text") || !p.markdown.trim()) continue;
    for (const t of Lexer.lex(p.markdown)) {
      if (t.type === "space") continue;
      if (t.type === "heading" && t.depth <= 2) {
        open(t.text.trim(), p.pageNo);
        continue;
      }
      const s: Section = cur ?? open("Document details", p.pageNo);
      s.blocks.push({ kind: t.type === "table" ? "table" : "text", raw: t.raw.trim(), page: p.pageNo, derived: p.isDiagram });
      s.pageEnd = p.pageNo;
    }
  }
  for (const s of sections) s.markdown = [`## ${s.headingPath}`, ...s.blocks.map((b) => b.raw)].join("\n\n");
  return sections.filter((s) => s.blocks.length > 0).map((s, ord) => ({ ...s, ord }));
}

/** Drops a repeated header row and separator from a table continued on the next page. */
function continuation(first: string, next: string): string {
  const [h1] = first.split("\n");
  const lines = next.split("\n");
  return lines[0]?.trim() === h1.trim() ? lines.slice(2).join("\n") : next;
}

export function chunkSection(section: Section): DraftChunk[] {
  const max = getConfig().ingest.chunk_max_chars;
  const chunks: DraftChunk[] = [];
  let cur: Block[] = [];
  const push = (blocks: Block[], displayMd: string, isTable: boolean) =>
    chunks.push({
      ord: chunks.length,
      pageStart: blocks[0].page,
      pageEnd: blocks[blocks.length - 1].page,
      displayMd,
      isTable,
      derived: blocks.some((b) => b.derived),
    });
  const flush = () => {
    if (cur.length) push(cur, cur.map((b) => b.raw).join("\n\n"), false);
    cur = [];
  };

  const blocks = section.blocks;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "table") {
      flush();
      const parts = [b];
      let md = b.raw;
      while (blocks[i + 1]?.kind === "table" && blocks[i + 1].page === parts[parts.length - 1].page + 1) {
        parts.push(blocks[++i]);
        md += "\n" + continuation(b.raw, blocks[i].raw);
      }
      push(parts, md, true);
      continue;
    }
    const size = cur.reduce((n, x) => n + x.raw.length, 0);
    if (cur.length && (b.page !== cur[cur.length - 1].page || size + b.raw.length > max)) flush();
    cur.push(b);
  }
  flush();
  return chunks;
}

/** Drug tags (glossary drugs, synonyms mapped to their drug) and the high-alert flag. */
export function tagChunk(text: string, glossary: GlossaryEntry[], highAlert: string[]): { drugs: string[]; highAlert: boolean } {
  const drugTerms = new Set(glossary.filter((g) => g.kind === "drug").map((g) => g.term.toLowerCase()));
  const drugs = new Set<string>();
  for (const g of glossary) {
    if (!containsTerm(text, g.term)) continue;
    if (g.kind === "drug") drugs.add(g.term.toLowerCase());
    if (g.kind === "synonym") for (const e of g.expansions) if (drugTerms.has(e.toLowerCase())) drugs.add(e.toLowerCase());
  }
  const list = [...drugs].sort();
  const ha = new Set(highAlert.map((d) => d.toLowerCase()));
  return { drugs: list, highAlert: list.some((d) => ha.has(d)) };
}

/**
 * Tags a chunk from its section heading as well as its own text: a dosing table often names its drug
 * only in the heading above it ("C. Magnesium sulfate dosing table"), never in its cells.
 */
export function tagDraft(
  c: { heading: string; displayMd: string; sourceText: string },
  glossary: GlossaryEntry[],
  highAlert: string[],
): { drugs: string[]; highAlert: boolean } {
  return tagChunk(`${c.heading}\n${c.displayMd}\n${c.sourceText}`, glossary, highAlert);
}
