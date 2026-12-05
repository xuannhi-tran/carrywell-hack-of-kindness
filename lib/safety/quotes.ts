// Quote matching for verification (spec §8.7): a quote must be a substring of its
// chunk's original text after normalising whitespace, dashes and quote marks.

export function normaliseForMatch(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/\|/g, " ")
    .replace(/[…]/g, "...")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function quoteInSource(quote: string, source: string): boolean {
  const q = normaliseForMatch(quote);
  if (q.length === 0) return false;
  return normaliseForMatch(source).includes(q);
}
