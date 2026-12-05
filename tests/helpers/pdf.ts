// Builds small PDFs for ingest tests with Playwright.
import { chromium } from "@playwright/test";

export async function makePdf(pagesHtml: string[]): Promise<Uint8Array> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const html = pagesHtml.map((p, i) => `<section style="${i ? "break-before:page;" : ""}font:14px Georgia">${p}</section>`).join("");
    await page.setContent(`<!doctype html><html><body>${html}</body></html>`);
    return new Uint8Array(await page.pdf({ format: "A4" }));
  } finally {
    await browser.close();
  }
}

/** A page with no text layer: just an image (like a scanned page). */
export const SCANNED_PAGE = `<img alt="" width="400" height="200" src="data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#eee"/><path d="M20 40h360M20 80h300M20 120h340" stroke="#333" stroke-width="6"/></svg>',
).toString("base64")}">`;
