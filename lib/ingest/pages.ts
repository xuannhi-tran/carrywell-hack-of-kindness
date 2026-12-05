// Stores one row per page: extracted text, guarded markdown and ingest flags.
import { getConfig } from "@/lib/config/config";
import { sql } from "@/lib/db/client";
import { extractPages, pageImages } from "./extract";
import { looksLikeDiagram, numberGuard, visionPageMarkdown, type PageMarkdownFn } from "./vision";

export interface PageRecord {
  id: string;
  pageNo: number;
  text: string;
  markdown: string;
  isDiagram: boolean;
  ingestFlags: string[];
}

export async function ingestPages(versionId: string, bytes: Uint8Array, deps: { pageMarkdown?: PageMarkdownFn } = {}): Promise<PageRecord[]> {
  const pageMarkdown = deps.pageMarkdown ?? visionPageMarkdown;
  const minChars = getConfig().ingest.low_text_chars;
  const [texts, images] = await Promise.all([extractPages(bytes), pageImages(bytes)]);
  const out: PageRecord[] = [];
  for (const { pageNo, text } of texts) {
    const flags: string[] = [];
    let markdown = "";
    let isDiagram = false;
    if (text.trim().length < minChars) {
      // No usable text layer (e.g. a scanned page): quotes could never be verified, so it is not chunked.
      flags.push("low_text");
    } else {
      isDiagram = looksLikeDiagram(text);
      markdown = await pageMarkdown(images[pageNo - 1], { diagram: isDiagram, text });
      if (!numberGuard(markdown, text)) {
        flags.push("number_mismatch");
        markdown = text;
      }
    }
    const [row] = await sql<{ id: string }[]>`
      insert into pages (version_id, page_no, extracted_text, markdown, is_diagram, ingest_flags)
      values (${versionId}, ${pageNo}, ${text}, ${markdown}, ${isDiagram}, ${flags})
      on conflict (version_id, page_no) do update
        set extracted_text = excluded.extracted_text, markdown = excluded.markdown,
            is_diagram = excluded.is_diagram, ingest_flags = excluded.ingest_flags
      returning id`;
    out.push({ id: row.id, pageNo, text, markdown, isDiagram, ingestFlags: flags });
  }
  return out;
}
