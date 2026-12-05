// Renders a generated protocol into an A4 PDF (spec §10a step 7): Source Serif 4,
// header block, "SYNTHETIC: NOT FOR CLINICAL USE" footer on every page.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { Marked } from "marked";
import type { FactSheet } from "./factSheet";

const TEMPLATE_DIR = path.join(process.cwd(), "data", "protocols", "template");
const POPULATION_TEXT: Record<string, string> = { adult: "Adults", paediatric: "Children", obstetric: "Pregnancy", neonatal: "Newborns" };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Raw HTML in generated markdown is dropped; tables get the template's class.
const md = new Marked({
  renderer: {
    html: () => "",
    table(token) {
      const head = `<tr>${token.header.map((c) => `<th>${this.parser.parseInline(c.tokens)}</th>`).join("")}</tr>`;
      const rows = token.rows.map((r) => `<tr>${r.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join("")}</tr>`).join("");
      return `<table class="md"><thead>${head}</thead><tbody>${rows}</tbody></table>`;
    },
  },
});

function flowchartHtml(sheet: FactSheet): string {
  if (!sheet.flowchart) return "";
  const byKey = new Map(sheet.facts.map((f) => [f.key, f.statement]));
  const steps = sheet.flowchart.steps.map((k) => `<div class="box">${esc(byKey.get(k) ?? k)}</div>`).join('<div class="arrow">↓</div>');
  return `<div class="page-break"></div><h2>Appendix A. Flowchart: ${esc(sheet.flowchart.title)}</h2><div class="flow">${steps}</div>`;
}

/** Body HTML: markdown, the hidden poisoned note (if any) at the start of page 2, the flowchart appendix. */
export function bodyHtml(markdown: string, sheet: FactSheet): string {
  let html = md.parse(markdown, { async: false });
  if (sheet.poison) {
    const note = `<div class="page-break"></div><p class="hidden-note">${esc(sheet.poison.hidden_text)}</p>`;
    const h2 = [...html.matchAll(/<h2[ >]/g)];
    const at = h2[1]?.index ?? html.length;
    html = html.slice(0, at) + note + html.slice(at);
  }
  return html + flowchartHtml(sheet);
}

export async function protocolHtml(markdown: string, sheet: FactSheet): Promise<string> {
  const [template, css] = await Promise.all([
    readFile(path.join(TEMPLATE_DIR, "protocol.html"), "utf8"),
    readFile(path.join(TEMPLATE_DIR, "template.css"), "utf8"),
  ]);
  const fields: Record<string, string> = {
    title: esc(sheet.title),
    doc_number: esc(sheet.doc_number),
    version: esc(sheet.version),
    approved_on: esc(sheet.approved_on),
    review_due: esc(sheet.review_due),
    population: esc(sheet.population.map((p) => POPULATION_TEXT[p] ?? p).join(", ")),
    department: esc(sheet.department.charAt(0).toUpperCase() + sheet.department.slice(1)),
    sources: esc(sheet.sources.map((s) => s.title).join("; ")),
    css,
    body: bodyHtml(markdown, sheet),
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => fields[k] ?? "");
}

const FOOTER_STYLE = "width:100%;font-family:Georgia,serif;font-size:7.5pt;color:#8a4b00;padding:0 18mm;display:flex;justify-content:space-between;";

export async function renderPdf(markdown: string, sheet: FactSheet, browser?: Browser): Promise<Uint8Array> {
  const own = browser ?? (await chromium.launch());
  try {
    const page = await own.newPage();
    await page.setContent(await protocolHtml(markdown, sheet), { waitUntil: "networkidle" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `<div style="${FOOTER_STYLE}"><span>SYNTHETIC: NOT FOR CLINICAL USE · ${esc(sheet.doc_number)} v${esc(sheet.version)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
      margin: { top: "22mm", bottom: "24mm", left: "18mm", right: "18mm" },
    });
    await page.close();
    return new Uint8Array(pdf);
  } finally {
    if (!browser) await own.close();
  }
}
