import { parseMarkdownTable } from "./ProtocolTables";

export type Block =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] };

const HEADING = /^#{1,6}\s+/;
const BULLET = /^\s*(?:[-*+]|\d+[.)])\s+/;
const TABLE_RULE = /^\|?\s*:?-{2,}/;

/** Removes emphasis and code markers, keeping the words. Text stays plain: nothing is parsed as HTML. */
function plain(text: string): string {
  return text
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])\*(?!\s)(.+?)\*(?!\w)/g, "$1$2")
    .replace(/(^|\W)_(?!\s)(.+?)_(?!\w)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

/** A protocol passage's markdown as display blocks: headings, paragraphs, lists and pipe tables. */
export function markdownBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "paragraph", text: plain(para.join(" ")) });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      flush();
      continue;
    }
    // A pipe table needs its header row followed by a rule row; otherwise a "|" is just text.
    if (line.startsWith("|") && TABLE_RULE.test(lines[i + 1]?.trim() ?? "")) {
      flush();
      const run: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) run.push(lines[i++].trim());
      i--;
      const { head, rows } = parseMarkdownTable(run.join("\n"));
      blocks.push({ kind: "table", head: head.map(plain), rows: rows.map((r) => r.map(plain)) });
      continue;
    }
    if (HEADING.test(line)) {
      flush();
      blocks.push({ kind: "heading", text: plain(line.replace(HEADING, "")) });
      continue;
    }
    if (BULLET.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && BULLET.test(lines[i].trim())) items.push(plain(lines[i++].trim().replace(BULLET, "")));
      i--;
      blocks.push({ kind: "list", items });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}
