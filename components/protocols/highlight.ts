// Finds a cited quote in a PDF page's text items (PDF.js text layer) using the same
// normalisation as verification (lib/safety/quotes.ts), and maps it back to item ranges.
import { normaliseForMatch } from "@/lib/safety/quotes";

export interface TextItemLike {
  str: string;
  hasEOL?: boolean;
}

export interface ItemRange {
  itemIndex: number;
  start: number;
  end: number;
}

function normChar(c: string): string {
  return c
    .normalize("NFKC")
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/\|/g, " ")
    .replace(/…/g, "...")
    .toLowerCase();
}

export function findQuoteRanges(items: TextItemLike[], quote: string): ItemRange[] {
  const target = normaliseForMatch(quote);
  if (!target) return [];

  let text = "";
  const origin: { item: number; char: number }[] = [];
  let lastWasSpace = true;
  const push = (ch: string, item: number, char: number) => {
    if (/\s/.test(ch)) {
      if (lastWasSpace) return;
      text += " ";
      lastWasSpace = true;
    } else {
      text += ch;
      lastWasSpace = false;
    }
    origin.push({ item, char });
  };

  items.forEach((it, i) => {
    for (let j = 0; j < it.str.length; j++) for (const ch of normChar(it.str[j])) push(ch, i, j);
    if (it.hasEOL) push(" ", i, Math.max(0, it.str.length - 1));
  });

  const at = text.indexOf(target);
  if (at < 0) return [];

  const byItem = new Map<number, ItemRange>();
  for (let k = at; k < at + target.length; k++) {
    const { item, char } = origin[k];
    const r = byItem.get(item);
    if (!r) byItem.set(item, { itemIndex: item, start: char, end: char + 1 });
    else {
      r.start = Math.min(r.start, char);
      r.end = Math.max(r.end, char + 1);
    }
  }
  return [...byItem.values()].sort((a, b) => a.itemIndex - b.itemIndex);
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** HTML for one text-layer item: escaped PDF text, matched span wrapped in <mark>. */
export function highlightItem(str: string, ranges: ItemRange[], itemIndex: number): string {
  const r = ranges.find((x) => x.itemIndex === itemIndex);
  if (!r) return escapeHtml(str);
  return `${escapeHtml(str.slice(0, r.start))}<mark>${escapeHtml(str.slice(r.start, r.end))}</mark>${escapeHtml(str.slice(r.end))}`;
}
