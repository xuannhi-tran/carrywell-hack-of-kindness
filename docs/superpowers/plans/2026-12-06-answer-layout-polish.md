# Answer Layout and UX Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every answer reads answer → safety strip → protocol table → sources, the conflict screen shows real tables, the shell stops drawing attention, and all spacing sits on one 4px grid.

**Architecture:** Presentation-only change in `components/` plus two pure helpers (safety-note ordering, markdown-block parsing) that carry the logic and get unit tests. Behaviour is pinned by Playwright e2e tests driven by the recorded SSE fixtures in `tests/e2e/fixtures/sse.ts`. No pipeline, event or API change.

**Tech Stack:** Next.js 16.5 App Router, React 19, Tailwind v4, `radix-ui` 1.8 (Tooltip, DropdownMenu), lucide-react, Vitest (node env, pure logic), Playwright (UI).

**Spec:** `docs/superpowers/specs/2026-12-06-answer-layout-polish-design.md`

## Global Constraints

- Palette, typefaces and copy deck stay; copy changes go in `lib/copy.ts` **and** `.claude/docs/03-UX-UI-Design.md` §7.
- New tokens go in `app/globals.css` **and** `.claude/design/tokens.css`.
- Spacing: multiples of 4px only; no `.5` steps and no arbitrary `[..px]` on `gap/p*/m*/space-*` (exceptions: hairlines, the 3px safety rule). Rhythm: `tight` 4px (`1`), `inner` 8px (`2`), `block` 16px (`4`), `turn` 40px (`10`), `region` 24px (`6`).
- Parents own spacing (`gap`), children add no outer margins.
- Teal (`brand`) only on interactive elements; the lead sentence is ink (`text-text`).
- Model text and protocol markdown render as plain text only, never HTML.
- Every changed surface is checked in light and dark.
- Before touching `app/layout.tsx` viewport/metadata, read `node_modules/next/dist/docs/app/api-reference/functions/generate-viewport.md` (AGENTS.md rule).
- E2E runs against the local Docker DB: `pnpm db:up` first.

## Review Focus

1. Answer with only a dropped sentence (no high-alert): strip shows one warning row and an amber rule. → test in Task 1 (unit) and Task 2 (e2e `dropped`).
2. Very long protocol title in a source pill or table caption: wraps inside the column, no horizontal page scroll. → e2e in Task 3.
3. Past read-only case: safety strip, table caption and sources render; "Change" and refine chips stay hidden. → e2e in Task 3 (reuse `history.spec.ts` flow).
4. Conflict passage whose `display_md` has no table or malformed pipes: renders as paragraphs, never HTML. → unit in Task 4.
5. Keyboard user on the cases list: the hidden delete button is reachable by Tab and becomes visible on focus. → e2e in Task 5.

---

### Task 1: Safety notes helper and `SafetyStrip`

**Files:**
- Create: `components/protocols/safety.ts`, `components/protocols/SafetyStrip.tsx`
- Delete: `components/protocols/DroppedNotice.tsx`
- Modify: `components/protocols/HighAlertBlock.tsx` → rename to `components/protocols/ProtocolTables.tsx` (table only: drop the badge and the rule box), `lib/copy.ts`, `.claude/docs/03-UX-UI-Design.md`
- Test: `tests/unit/safety.test.ts`

**Interfaces:**
- Produces: `type SafetySeverity = "danger" | "warning"`; `interface SafetyNote { id: "high_alert" | "dropped"; severity: SafetySeverity; text: string }`; `safetyNotes(input: { question: string; hasHighAlert: boolean; dropped: number }): SafetyNote[]` (sorted danger first); `<SafetyStrip notes={SafetyNote[]} />` (renders nothing for `[]`); `weightFrom` moves to `safety.ts` (same behaviour); `parseMarkdownTable` stays exported from `ProtocolTables.tsx`.
- Copy: remove `highAlertBadge`; add `highAlertLead: "High-alert medicine."`; high-alert row text = `` `${COPY.highAlertLead} ${COPY.highAlertRule(weight)}` ``; dropped row text = `COPY.dropped`.

- [ ] **Step 1: Write the failing test** `tests/unit/safety.test.ts`

```ts
expect(safetyNotes({ question: "insulin for an 18 kg child", hasHighAlert: true, dropped: 1 }).map((n) => [n.id, n.severity]))
  .toEqual([["high_alert", "danger"], ["dropped", "warning"]]);
expect(safetyNotes({ question: "x", hasHighAlert: true, dropped: 0 })[0].text).toMatch(/^High-alert medicine\. Calculate the rate for your patient yourself\./);
expect(safetyNotes({ question: "18 kg", hasHighAlert: true, dropped: 0 })[0].text).toContain("Calculate the rate for 18 kg yourself");
expect(safetyNotes({ question: "x", hasHighAlert: false, dropped: 2 })).toEqual([{ id: "dropped", severity: "warning", text: COPY.dropped }]);
expect(safetyNotes({ question: "x", hasHighAlert: false, dropped: 0 })).toEqual([]);
```

- [ ] **Step 2: Run** `pnpm vitest run tests/unit/safety.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement `safetyNotes` and `SafetyStrip`.** Strip: one surface (`bg-bg-surface`, `border border-border`, `rounded-lg`), a 3px left rule coloured by the first note's severity (`danger` → `--color-danger`, `warning` → `--color-warning-border`), rows `gap-2` with a lucide icon (`OctagonAlert` danger, `TriangleAlert` warning, `aria-hidden`) tinted by severity; container `role="note"` `aria-label="Safety notes"`; the dropped row keeps `role="status"`. Padding `px-4 py-3`, rows `gap-2`.
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/safety.test.ts` and `pnpm typecheck` — Expected: PASS (TurnView still compiles once Task 2 wires it; until then keep the old import path compiling by updating `TurnView` imports to `ProtocolTables` with the table-only props).
- [ ] **Step 5: Commit** `feat: one safety strip ranks high-alert and removed-sentence notes`

### Task 2: Fixed answer order, calm lead, sources row

**Files:**
- Create: `components/protocols/SourcesRow.tsx`
- Modify: `components/protocols/Answer.tsx` (sentences + markers only), `components/protocols/TurnView.tsx`, `components/protocols/ReadAs.tsx`, `components/protocols/ThinkingPanel.tsx` (chip fits the meta row), `components/protocols/SourceTag.tsx`, `tests/e2e/fixtures/sse.ts`, `tests/e2e/thread.spec.ts`

**Interfaces:**
- Consumes: `safetyNotes`, `SafetyStrip`, `ProtocolTables` (Task 1).
- Produces: `<SourcesRow sources={SourceRef[]} activeKey onOpen />` (label "Source" when 1, "Sources" when more, sentence case, inline before the pills); `citedSources` stays exported from `Answer.tsx`.

TurnView render order: question → meta row (`flex flex-wrap items-center gap-2`: thinking chip + ReadAs; an open thinking panel takes `basis-full`) → skeleton / clarify / out-of-scope / no-match / conflict / answer → `SafetyStrip` → `ProtocolTables` → `SourcesRow` → passages lists → documents → refine chips → error. Turn container `gap-4`; Thread turns `gap-10`.

Lead sentence: `text-text font-semibold text-[1.25rem]` (latest) / `text-[1.0625rem]` (older), `leading-snug text-pretty`; lead→body gap 12px (`gap-3`), body sentences `gap-2`. Cite marker: `size-5` min, `text-[0.6875rem]`, tinted rest state, filled only when active. Active `SourceTag`: `bg-question border-brand text-brand-strong` (not solid). ReadAs "Change": borderless text button (`text-brand-strong underline-offset-2 hover:underline`), menu closes on Escape and outside pointerdown, focus returns to the button.

- [ ] **Step 1: Add fixture** `highAlertDropped` in `sse.ts`: a sentence, `unverified_sentence_dropped`, a `full_table`, `done("answered")`.
- [ ] **Step 2: Write failing e2e tests** in `thread.spec.ts`:
  - `"an answer reads answer, safety, table, sources in that order"`: serve `highAlertDropped`; boxes of the lead text, `getByRole("note", { name: "Safety notes" })`, `getByRole("table")`, and `getByText(/^Sources?$/)` have strictly increasing `y`.
  - `"the safety strip lists high-alert before the removed sentence"`: the note's `textContent` index of "High-alert medicine." < index of "One sentence was removed".
  - `"Change closes on Escape and on a click outside"`: serve a fixture with an expansion (extend `answered` interpretation with `{ term: "IM", read_as: "intramuscular", alternatives: ["intramuscular injection"] }`), open Change, press Escape → `getByRole("menu")` hidden and Change focused; open again, click the lead text → menu hidden.
  - Update `"a high-alert medicine shows the badge and the full table"` → assert `getByRole("note", { name: "Safety notes" })` contains "High-alert medicine." and "Calculate the rate for 18 kg yourself".
- [ ] **Step 3: Run** `pnpm test:e2e tests/e2e/thread.spec.ts` — Expected: the new tests FAIL.
- [ ] **Step 4: Implement** the order, lead, markers, `SourcesRow`, `SourceTag` active state and ReadAs behaviour above.
- [ ] **Step 5: Run** `pnpm test:e2e tests/e2e/thread.spec.ts tests/e2e/history.spec.ts` and `pnpm typecheck` — Expected: PASS.
- [ ] **Step 6: Commit** `feat: every answer reads answer, safety, table, sources`

### Task 3: Table caption opens its page; long titles wrap

**Files:**
- Modify: `components/protocols/ProtocolTables.tsx`, `components/protocols/TurnView.tsx`, `components/protocols/SourceTag.tsx`, `lib/copy.ts`, `.claude/docs/03-UX-UI-Design.md`, `tests/e2e/thread.spec.ts`, `tests/e2e/history.spec.ts`

**Interfaces:**
- `ProtocolTables` props: `{ tables: Turn["fullTables"]; titles: Map<string, { title: string; version: string }>; onOpen: (s: SourceRef) => void }`. `titles` is keyed by `version_id`, built in TurnView from the turn's sentence citations.
- Copy: `tableCaption: (where: string) => \`Dosing table from ${where}, unchanged\``, where `where` = `"<title> v<version>, page <n>"`, or `"the protocol, page <n>"` when the title is unknown.

Caption is a `<caption>` containing a `<button>` that calls `onOpen({ versionId, title, version, page: page_no })`. The table box gets `overflow-x-auto`. `SourceTag` and the caption get `min-w-0 break-words text-left` so long titles wrap.

- [ ] **Step 1: Write failing e2e tests:**
  - `"the table caption opens its page"`: serve `highAlert`; click `getByRole("button", { name: /Dosing table from Anaphylaxis Management \(Adult\) v3\.2, page 4/ })`; `getByRole("region", { name: "Source protocol" })` is visible.
  - `"a very long protocol title wraps without a sideways scroll"`: fixture with a 160-character title; `await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)` is true.
  - In `history.spec.ts`: a reopened high-alert case shows the safety note and the caption button, and no "Change" button.
- [ ] **Step 2: Run** them — Expected: FAIL.
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run** `pnpm test:e2e tests/e2e/thread.spec.ts tests/e2e/history.spec.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: dosing table caption names and opens its page`

### Task 4: Conflict screen shows real tables and opens the source

**Files:**
- Create: `components/protocols/markdownBlocks.ts`, `components/protocols/PlainMarkdown.tsx`
- Modify: `components/protocols/ConflictBlock.tsx`, `components/protocols/Workspace.tsx`, `tests/e2e/fixtures/sse.ts`, `tests/e2e/thread.spec.ts`
- Test: `tests/unit/markdownBlocks.test.ts`

**Interfaces:**
- Produces: `type Block = { kind: "heading"; text: string } | { kind: "paragraph"; text: string } | { kind: "list"; items: string[] } | { kind: "table"; head: string[]; rows: string[][] }`; `markdownBlocks(md: string): Block[]` (uses `parseMarkdownTable` from `ProtocolTables.tsx` for table runs; strips `#`, `*`, `_` markup to plain text); `<PlainMarkdown md={string} />` renders blocks as React text nodes only.
- ConflictBlock header reuses `SafetyStrip` with one `warning` note whose text is `` `${COPY.conflictHeading} ${COPY.conflictBody("instructions")}` `` — keep `COPY.conflictHeading` as an `h2` inside it so the existing heading assertion holds (add an optional `heading?: string` prop to `SafetyStrip`).
- Cards: `grid grid-cols-1 gap-4 md:grid-cols-2`, cards stretch to equal height, body is `<PlainMarkdown md={p.display_md} />`.
- Workspace: when the newest turn has `conflict` and no source is open, open `conflict[0]` (`page: page_start`, `quote: source_text`), same effect pattern as `firstCitation`.

- [ ] **Step 1: Write the failing unit test** `tests/unit/markdownBlocks.test.ts`:

```ts
expect(markdownBlocks("### Fluids\nBolus 10 mL/kg.\n\n| Dose | Route |\n|---|---|\n| 10 mL/kg | IV |"))
  .toEqual([{ kind: "heading", text: "Fluids" }, { kind: "paragraph", text: "Bolus 10 mL/kg." }, { kind: "table", head: ["Dose", "Route"], rows: [["10 mL/kg", "IV"]] }]);
expect(markdownBlocks("- one\n- two")).toEqual([{ kind: "list", items: ["one", "two"] }]);
expect(markdownBlocks("a | b without a table")).toEqual([{ kind: "paragraph", text: "a | b without a table" }]);
expect(markdownBlocks("<img src=x onerror=alert(1)>")).toEqual([{ kind: "paragraph", text: "<img src=x onerror=alert(1)>" }]);
expect(markdownBlocks("")).toEqual([]);
```

- [ ] **Step 2: Run** `pnpm vitest run tests/unit/markdownBlocks.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `markdownBlocks` and `PlainMarkdown`.
- [ ] **Step 4: Run** the unit test — Expected: PASS.
- [ ] **Step 5: Write failing e2e:** give the `conflict` fixture passages a `display_md` with a two-row table; `"conflict cards show tables and the first page opens"`: two `table` roles inside main's conflict area, and `getByRole("region", { name: "Source protocol" })` visible with "Sepsis (Paediatric)". The existing conflict test's two `getByText("Bolus … mL/kg …")` assertions stay valid (keep that text as the first paragraph).
- [ ] **Step 6: Implement** ConflictBlock + Workspace changes; **Run** `pnpm test:e2e tests/e2e/thread.spec.ts` — Expected: PASS.
- [ ] **Step 7: Commit** `fix: conflict cards show real tables and open the first source page`

### Task 5: Shell polish

**Files:**
- Modify: `components/shell/CasesRail.tsx`, `components/shell/CasesMenu.tsx`, `components/shell/ThemeSwitch.tsx`, `components/shell/TopBar.tsx`, `components/protocols/Thread.tsx` (composer fade), `app/(workspace)/layout.tsx` (skip link), `app/layout.tsx` (viewport `themeColor`), `tests/e2e/shell.spec.ts`
- Create: `components/ui/tooltip.tsx` (thin wrapper over `radix-ui` Tooltip: `<Tip label side?>{child}</Tip>`, 300 ms delay, shows on focus too)

**Interfaces:**
- Rail: two buttons only, "Show your cases" and "New case", each wrapped in `<Tip>` with the same text as its `aria-label`; the History button goes.
- Cases row: delete button `opacity-0 group-hover:opacity-100 focus-visible:opacity-100` (row is `group`), stays in tab order; "Clear all history" is `text-text-muted hover:text-danger hover:bg-high-alert-bg`.
- ThemeSwitch: one 36px icon button, `aria-label="Colour theme: <System|Light|Dark>"`, icon `Monitor`/`Sun`/`Moon` for the stored choice; Radix DropdownMenu with a `RadioGroup` of three `RadioItem`s labelled "System", "Light", "Dark".
- Skip link: first child of the workspace layout, `href="#cw-question"`, text "Skip to question box", `sr-only focus:not-sr-only` positioned top-left.
- `app/layout.tsx`: `export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#eef6f7" }, { media: "(prefers-color-scheme: dark)", color: "#0f2328" }] }` (confirm the shape in the bundled generate-viewport doc first).
- Composer fade: a `pointer-events-none` 32px gradient from transparent to `--color-bg-app`, absolutely placed above the composer area in `Thread`.

- [ ] **Step 1: Update/write failing e2e tests** in `shell.spec.ts`:
  - Rewrite `"Dark is remembered…"`: click `getByRole("button", { name: /^Colour theme/ })`, click `getByRole("menuitemradio", { name: "Dark" })`, reload, `html[data-theme="dark"]`, button name is "Colour theme: Dark"; then choose "System".
  - `"the rail shows a tooltip for each button"`: collapse the menu, hover "New case" → `getByRole("tooltip", { name: "New case" })` visible; focus "Show your cases" via keyboard → its tooltip visible.
  - `"the first Tab reaches the skip link, which moves focus to the question box"`.
  - `"the delete button is reachable by keyboard and visible on focus"`: tab to `Delete case: <title>`, `toBeFocused()`, computed `opacity` is `"1"`.
- [ ] **Step 2: Run** `pnpm test:e2e tests/e2e/shell.spec.ts` — Expected: new/rewritten tests FAIL.
- [ ] **Step 3: Implement** the shell changes above.
- [ ] **Step 4: Run** `pnpm test:e2e tests/e2e/shell.spec.ts tests/e2e/smoke.spec.ts` and `pnpm typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: quieter shell: theme menu, rail tooltips, hover delete, skip link`

### Task 6: Spacing grid sweep

**Files:**
- Modify: every file under `components/` and `app/` that the guard flags; `app/globals.css` and `.claude/design/tokens.css` (record the five rhythm steps as comments next to the motion tokens)
- Test: `tests/unit/spacing.test.ts`

**Interfaces:** none produced; enforces the Global Constraints spacing rule.

- [ ] **Step 1: Write the failing guard** `tests/unit/spacing.test.ts`: read every `.tsx` under `components/` and `app/` (skip `components/ui/`, shadcn-generated), match `/\b-?(gap|gap-x|gap-y|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|space-x|space-y)-(\d+\.5|\[[^\]]+\])/g`, and `expect(offenders).toEqual([])` where each offender is `"<file>: <class>"`. Allow-list exactly: none (hairline and rule widths use `border-*`, not spacing).
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/spacing.test.ts` — Expected: FAIL listing today's `.5` and `[..px]` uses (about 60).
- [ ] **Step 3: Sweep** each offender to the nearest rhythm step per the spec table (icon↔label 4px, inside a block 8px, between blocks 16px, between turns 40px, app gutters 24px; 44px controls `px-4`, 36px and 32px controls `px-3`; dense list rows `py-3` with `gap-2` between). Align: the logo column, rail icons and the cases-menu header share one centre line; the question bubble, answer column and composer share the 760px column edges; the source pane header's top aligns with the first question's top.
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/spacing.test.ts` — Expected: PASS. Then `pnpm test:e2e` — Expected: PASS (spacing must not break layout assertions).
- [ ] **Step 5: Commit** `style: put all spacing on one 4px grid with five rhythm steps`

### Task 7: Verify in light and dark

**Files:**
- Create: `scripts/screens.ts` (Playwright: signs in, serves each fixture via `page.route`, saves full-page PNGs of empty, answered, high-alert+dropped, conflict, clarify, no-match, each in light and dark, to a folder given as the first argument; an optional `--grid` flag overlays a 4px grid via an injected CSS background)

- [ ] **Step 1: Run** `pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e` — Expected: all PASS.
- [ ] **Step 2: Run** `pnpm exec tsx scripts/screens.ts <job tmp dir>` and again with `--grid`; open every PNG and check: the spec's order; one safety strip; ink lead; no clipped table under the composer; conflict tables; dark-mode contrast of the strip, tinted pill and tooltips; the five rhythm steps and shared edges.
- [ ] **Step 3: Fix** anything found (each fix in the task file it belongs to, re-running that task's tests).
- [ ] **Step 4: Commit** `chore: screenshot script for light/dark polish review`
