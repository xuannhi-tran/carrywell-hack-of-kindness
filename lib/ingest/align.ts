// source_text for a chunk (spec §6): the span of the PDF's own text that the chunk's
// markdown came from, found by anchoring its first and last words in the page text.
import { wordTokens } from "./tokens";

const MAX_ANCHOR = 4;
const MIN_ANCHOR = 2;

function stripMarkdown(md: string): string {
  return md
    .split("\n")
    .filter((l) => !/^\s*\|?\s*:?-{3,}/.test(l))
    .join("\n")
    .replace(/[|#*_`>]/g, " ")
    .replace(/^\s*[-+]\s+/gm, " ");
}

function findSeq(hay: string[], needle: string[], from = 0): number {
  outer: for (let i = from; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

export function alignSourceText(displayMd: string, pageTexts: string[]): string {
  const text = pageTexts.join("\n");
  const md = wordTokens(stripMarkdown(displayMd)).map((t) => t.norm);
  const pg = wordTokens(text);
  const words = pg.map((t) => t.norm);
  if (md.length === 0) return text;

  for (let k = Math.min(MAX_ANCHOR, md.length); k >= MIN_ANCHOR || k === md.length; k--) {
    const s = findSeq(words, md.slice(0, k));
    if (s < 0) {
      if (k <= MIN_ANCHOR) break;
      continue;
    }
    const tail = md.slice(-Math.min(k, md.length));
    let e = -1;
    for (let i = findSeq(words, tail, s); i >= 0; i = findSeq(words, tail, i + 1)) e = i + tail.length - 1;
    if (e >= s) return text.slice(pg[s].start, pg[e].end);
    if (k <= MIN_ANCHOR) break;
  }
  return text;
}
