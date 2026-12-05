// PDF text layer (ground truth for quotes) and page images for the vision step.
import { createCanvas } from "@napi-rs/canvas";
import { getConfig } from "@/lib/config/config";

async function open(bytes: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // pdf.js takes ownership of the buffer it is given: pass a copy.
  const task = pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true, isEvalSupported: false });
  const doc = await task.promise;
  return Object.assign(doc, { close: () => task.destroy() });
}

export async function pageCount(bytes: Uint8Array): Promise<number> {
  const doc = await open(bytes);
  try {
    return doc.numPages;
  } finally {
    await doc.close();
  }
}

export interface TextItemLite {
  str: string;
  /** Fill colour lightness 0–1 when known (used to spot white text). */
  hasEOL: boolean;
}

export async function extractPages(bytes: Uint8Array): Promise<{ pageNo: number; text: string }[]> {
  const doc = await open(bytes);
  try {
    const out: { pageNo: number; text: string }[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      const text = content.items
        .map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : "") : ""))
        .join("")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      out.push({ pageNo: i, text });
    }
    return out;
  } finally {
    await doc.close();
  }
}

/** PNG of each page at the configured scale. */
export async function pageImages(bytes: Uint8Array): Promise<Buffer[]> {
  const scale = getConfig().ingest.image_scale;
  const doc = await open(bytes);
  try {
    const out: Buffer[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport }).promise;
      out.push(canvas.toBuffer("image/png"));
    }
    return out;
  } finally {
    await doc.close();
  }
}
