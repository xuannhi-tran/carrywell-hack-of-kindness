// pnpm exec tsx scripts/readme-screens.ts [--base=http://localhost:3200] [--only=02,07]
// Retakes the README screenshots from the running app with real answers (real models, real PDFs):
// six live questions, each in its own case. Writes docs/readme/screenshots/*.png.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";

const BASE = process.argv.find((a) => a.startsWith("--base="))?.split("=")[1] ?? "http://localhost:3200";
const OUT = path.resolve("docs/readme/screenshots");
const VIEWPORT = { width: 1440, height: 900 };
// --only=05,07 retakes just those shots (each live question costs real API money).
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1]?.split(",");
const want = (n: string) => !ONLY || ONLY.includes(n);

async function newPage(browser: Browser, theme: "light" | "dark"): Promise<Page> {
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1.5, colorScheme: theme });
  await ctx.addInitScript((t) => localStorage.setItem("theme", t), theme);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/`);
  await page.getByRole("textbox", { name: "Question" }).waitFor();
  return page;
}

/** Asks a question and waits until the answer has finished streaming. */
async function ask(page: Page, question: string) {
  const box = page.getByRole("textbox", { name: "Question" });
  await box.fill(question);
  await box.press("Enter");
  await page.getByRole("button", { name: "Stop" }).waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
  await page.getByRole("button", { name: "Stop" }).waitFor({ state: "hidden", timeout: 90_000 });
  await page.waitForTimeout(800);
}

async function openFirstSource(page: Page) {
  await page.getByRole("button", { name: /· page \d+/ }).first().click();
  const viewer = page.getByRole("region", { name: "Source protocol" });
  await viewer.locator("mark").first().waitFor({ timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(800);
}

async function scrollThreadTo(page: Page, text: RegExp | string) {
  await page.getByText(text).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
}

/** Answers vary between runs: ask in a fresh case until the expected screen shows up (3 tries). */
async function askFor(browser: Browser, theme: "light" | "dark", question: string, expect: RegExp): Promise<Page> {
  for (let i = 0; i < 3; i++) {
    const page = await newPage(browser, theme);
    await ask(page, question);
    if (await page.getByText(expect).first().isVisible().catch(() => false)) return page;
    const miss = path.join(OUT, "..", `miss-${i}.png`);
    await page.screenshot({ path: miss });
    console.warn(`retrying: "${question}" did not show ${expect} (see ${miss})`);
    await page.context().close();
  }
  throw new Error(`"${question}" never showed ${expect}`);
}

const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, `${name}.png`) });

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    // 01: a new case.
    if (want("01")) {
      const empty = await newPage(browser, "light");
      await shot(empty, "01-empty-state");
    }

    // 02, 03: an answer with its source page open, then how it was found.
    if (want("02") || want("03")) {
      const ana = await askFor(browser, "light", "Adult anaphylaxis: adrenaline dose?", /^Sources?$/);
      await openFirstSource(ana);
      await scrollThreadTo(ana, "Adult anaphylaxis: adrenaline dose?");
      await shot(ana, "02-answer-with-source");
      await ana.getByRole("button", { name: /Thought for/ }).first().click();
      await ana.waitForTimeout(600);
      await shot(ana, "03-how-it-was-found");
    }

    // 04: the same answer in dark mode.
    if (want("04")) {
      const dark = await askFor(browser, "dark", "Adult anaphylaxis: adrenaline dose?", /^Sources?$/);
      await openFirstSource(dark);
      await scrollThreadTo(dark, "Adult anaphylaxis: adrenaline dose?");
      await shot(dark, "04-dark-mode");
    }

    // 06: a high-alert medicine: the safety note and the protocol's own dosing table.
    if (want("06")) {
      const dka = await askFor(browser, "light", "Insulin infusion for an 18 kg child in DKA?", /High-alert medicine/);
      await openFirstSource(dka);
      await scrollThreadTo(dka, "Insulin infusion for an 18 kg child in DKA?");
      // Cropped below the safety note: the tables under it are out of frame.
      const note = await dka.getByRole("note", { name: "Safety notes" }).boundingBox();
      const height = note ? Math.min(VIEWPORT.height, Math.ceil(note.y + note.height + 32)) : VIEWPORT.height;
      await dka.screenshot({ path: path.join(OUT, "06-high-alert.png"), clip: { x: 0, y: 0, width: VIEWPORT.width, height } });
    }

    // 05, 07, 08: the questions that end without a single answer.
    if (want("05")) {
      const clarify = await askFor(browser, "light", "MS dose for pre-eclampsia", /magnesium/i);
      await shot(clarify, "05-clarification");
    }

    if (want("07")) {
      // A conflict opens the first protocol's page by itself.
      const conflict = await askFor(browser, "light", "Fluid bolus for a child in septic shock", /disagree/i);
      await conflict.getByRole("region", { name: "Source protocol" }).locator("canvas").first().waitFor({ timeout: 20_000 }).catch(() => {});
      await conflict.waitForTimeout(800);
      await scrollThreadTo(conflict, "Fluid bolus for a child in septic shock");
      await shot(conflict, "07-conflict");
    }

    if (want("08")) {
      const none = await askFor(browser, "light", "Hyperbaric oxygen referral criteria", /No Wattle Creek protocol covers this/);
      await shot(none, "08-no-match");
    }
  } finally {
    await browser.close();
  }
}

void main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
