// Fetches guideline sources once and keeps their plain text in .cache/sources/.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const CACHE_DIR = path.join(process.cwd(), ".cache", "sources");
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", micro: "µ", deg: "°" };

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|td|th|section|article)>/gi, " \n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
    .replace(/\n/g, " ");
}

async function pdfToText(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: true }).promise;
  const parts: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    parts.push(content.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

const USER_AGENT = "Mozilla/5.0 (compatible; corpus-fact-check/1.0)";

/** Plain text of a source URL (HTML or PDF), cached on disk. */
export async function fetchSourceText(url: string): Promise<string> {
  const file = path.join(CACHE_DIR, `${createHash("sha256").update(url).digest("hex").slice(0, 32)}.txt`);
  try {
    return await readFile(file, "utf8");
  } catch {
    // not cached yet
  }
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT }, redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const type = res.headers.get("content-type") ?? "";
  const bytes = new Uint8Array(await res.arrayBuffer());
  const text = type.includes("pdf") || url.toLowerCase().endsWith(".pdf") ? await pdfToText(bytes) : htmlToText(new TextDecoder().decode(bytes));
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, text, "utf8");
  return text;
}
