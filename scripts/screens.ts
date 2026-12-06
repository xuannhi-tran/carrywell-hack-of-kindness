// pnpm exec tsx scripts/screens.ts <out-dir> [--grid] [--base=http://localhost:3100] [--passcode=e2e-passcode]
// Saves PNGs of every answer state in light and dark, driven by the recorded SSE fixtures, for polish review.
// --grid overlays a 4px grid (every 16px stronger) to check the spacing rhythm.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";
import * as fx from "../tests/e2e/fixtures/sse";

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith("--"));
const opt = (name: string, fallback: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const BASE = opt("base", "http://localhost:3100");
const PASSCODE = opt("passcode", "e2e-passcode");
const GRID = args.includes("--grid");

const SCREENS: { name: string; question?: string; body?: string }[] = [
  { name: "01-empty" },
  { name: "02-answered", question: "adult anaphylaxis adrenaline dose?", body: fx.answered },
  { name: "03-high-alert-dropped", question: "insulin for an 18 kg child in DKA", body: fx.highAlertDropped },
  { name: "04-conflict", question: "fluid bolus for a child in septic shock", body: fx.conflict },
  { name: "05-clarify", question: "MS dose for pre-eclampsia", body: fx.clarify },
  { name: "06-no-match", question: "hyperbaric oxygen referral criteria", body: fx.noMatch },
  { name: "07-long-title", question: "calcium for hyperkalaemia", body: fx.longTitle },
];

const GRID_CSS = `body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:9999;
  background-image:linear-gradient(to right,rgb(255 0 128/.08) 1px,transparent 1px),linear-gradient(to bottom,rgb(255 0 128/.08) 1px,transparent 1px),
  linear-gradient(to right,rgb(255 0 128/.22) 1px,transparent 1px),linear-gradient(to bottom,rgb(255 0 128/.22) 1px,transparent 1px);
  background-size:4px 4px,4px 4px,16px 16px,16px 16px}`;

async function signIn(page: Page) {
  await page.goto(`${BASE}/passcode`);
  await page.getByLabel("Passcode").fill(PASSCODE);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(`${BASE}/`);
}

async function main() {
  if (!out) throw new Error("usage: tsx scripts/screens.ts <out-dir> [--grid]");
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  const maker = await browser.newPage();
  // Four pages, so every fixture citation (pages 1–4) has a page to show.
  const para = "<p style='font:15px Georgia;margin:72px'>4. Management. Give adrenaline 0.5 mg IM into the anterolateral thigh. Repeat every 5 minutes if there is no improvement. Start insulin at 0.05 units/kg/hour. Bolus 10 mL/kg sodium chloride 0.9%.</p>";
  await maker.setContent(Array.from({ length: 4 }, () => para).join("<div style='break-after:page'></div>"));
  const pdf = await maker.pdf({ format: "A4" });
  await maker.close();
  try {
    for (const theme of ["light", "dark"] as const) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme });
      await context.addInitScript((t) => localStorage.setItem("theme", t), theme);
      const page = await context.newPage();
      await page.route("**/api/protocols/*/file", (r) => r.fulfill({ status: 200, headers: { "content-type": "application/pdf" }, body: pdf }));
      await signIn(page);
      for (const s of SCREENS) {
        await page.goto(`${BASE}/`);
        await page.unroute("**/api/protocols/ask");
        if (s.body && s.question) {
          const body = s.body;
          await page.route("**/api/protocols/ask", (r) => r.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body }));
          const box = page.getByRole("textbox", { name: "Question" });
          await box.fill(s.question);
          await box.press("Enter");
          await page.waitForTimeout(1800); // stream, pane slide-in and PDF render
        } else {
          await page.waitForTimeout(600);
        }
        if (GRID) await page.addStyleTag({ content: GRID_CSS });
        const file = path.join(out, `${s.name}-${theme}${GRID ? "-grid" : ""}.png`);
        await page.screenshot({ path: file });
        console.log(file);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

void main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
