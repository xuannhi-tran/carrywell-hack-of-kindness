// Word tokens with their positions in the original text, normalised for matching.
export interface Tok {
  norm: string;
  start: number;
  end: number;
}

export function wordTokens(text: string): Tok[] {
  return [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}.%/+'’-]*/gu)].map((m) => ({
    norm: m[0].toLowerCase().replace(/[‐‑‒–—―−]/g, "-").replace(/’/g, "'").replace(/[.]+$/, ""),
    start: m.index,
    end: m.index + m[0].length,
  }));
}
