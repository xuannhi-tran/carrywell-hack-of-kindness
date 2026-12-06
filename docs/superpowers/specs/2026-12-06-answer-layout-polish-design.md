# Answer layout and UX polish: design

Date: 2026-12-06 · Status: approved by user 2026-12-06 (spacing section added at their request) · Branch: `feat/protocol-assistant`

## Intent

The app works but looks rough. Judges will spend most of the demo looking at the answer screen, so it must read as calm, finished and obviously safe. Today an answer is a stack of differently styled boxes with no order of importance, and the conflict screen flattens dosing tables into prose. The user chose **option B: give every answer one fixed order, plus the tidy fixes (option A)**.

## Goals

- Every answer reads in the same order: **answer → safety → protocol table → sources**.
- All safety messages live in **one safety strip**, ranked by severity, in one visual language.
- The headline answer is calm: it gets weight from size and position, not colour.
- The conflict screen shows real tables and opens the source page.
- The shell edges (rail, cases list, theme switch, composer) stop drawing attention.

## Non-goals

- No new palette or typeface (both were chosen by the user; "Clinical teal" + Atkinson Hyperlegible Next + Source Serif 4 stay).
- No change to the pipeline, the streamed events, or what is said. The copy deck stays, except where noted.
- No mobile redesign beyond keeping today's behaviour working.

## Anti-goals (a failure even if it works)

- A safety message becomes easier to miss than it is today.
- Anything looks like a computed dose.
- The source page no longer opens beside the answer.

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Tidy pass inside the current layout | Low risk; but the answer keeps its unordered stack | Folded into B |
| **B** | **Fixed answer order + one safety strip, plus everything in A** | Biggest gain on the judged screen; some e2e selectors change | **Chosen by user** |
| C | New visual identity (type, palette) | Undoes user decisions; highest risk this close to judging | Rejected |

## The answer, in order

```
  ┌──────────────────────────── question bubble ┐
  ✦ Thought for 22 s ⌄      Read as DKA → diabetic ketoacidosis · child  Change
  
  Start an insulin infusion at 0.1 units/kg/hour for standard DKA          ← lead: ink, 1.25rem, semibold
  management unless the child meets a lower-rate indication. ¹
  Use 0.05 units/kg/hour if the child is under 5 years old… ¹               ← body: regular
  Have a second clinician check any weight-based insulin rate… ¹

  ┃ ▲ High-alert medicine. Calculate the rate for 18 kg yourself. This      ← safety strip: one panel,
  ┃   tool gives the protocol's rule and never works out a dose. Have a       rows ranked danger → warning,
  ┃   second clinician check the calculation.                                 colour only in left rule + icon
  ┃ ! One sentence was removed because a number in it didn't match the
  ┃   protocol. Read the highlighted page for the full detail.

  Dosing table, from Diabetic Ketoacidosis (Paediatric) v1.4 · page 2 ↗   ← caption names + opens the page
  ┌──────────┬──────────────┬──────────┬───────┬─────────┐
  │ Medicine │ Indication   │ Dose/rate│ Route │ Maximum │
  └──────────┴──────────────┴──────────┴───────┴─────────┘

  Source  ① Diabetic Ketoacidosis (Paediatric) v1.4 · page 2              ← outlined pill; active = tinted
  Also covered by the protocols: [Adult]                                   ← refine chips
```

Decisions:

1. **Meta row.** The "Thought for N s" chip and the "Read as" line share one row. "Change" becomes a quiet text button (no border). Its menu closes on Escape and on click outside, and focus returns to the button.
2. **Lead sentence.** Text colour (ink), 1.25rem (latest) / 1.0625rem (older turns), semibold, `text-wrap: pretty`. Teal is kept for interactive things only.
3. **Citation markers.** Smaller (20px), tinted; filled only when that page is open.
4. **Safety strip** (new `SafetyStrip` component) replaces the separate high-alert pill, the teal "calculate yourself" box and the amber "sentence removed" box. One surface with a 3px left rule coloured by the most severe row. Each row has an icon and the existing copy. Severity order: high-alert (danger) → sentence removed (warning). The high-alert row merges the badge and the rule into one sentence: "High-alert medicine." + `COPY.highAlertRule`. Role `note`; the existing `role="status"` live announcement stays for the dropped notice.
5. **Protocol table.** Its caption names the document, version and page, and the caption is a button that opens that page (the `full_table` event already carries `version_id` and `page_no`). The table scrolls sideways inside its own box on narrow widths.
6. **Sources row.** "SOURCES" in capitals becomes "Source" / "Sources" in sentence case, inline before the pills. The active pill is tinted (`bg-question`, teal border), not solid teal.
7. **Order.** `TurnView` renders: meta row → answer → safety strip → tables → sources → refine chips. Today sources sit inside `Answer`; they move after the tables.

## Other states

- **Conflict.** The header uses the safety-strip style (warning). Each card renders the passage from the chunk's `display_md` (added to `Passage`) as plain-text paragraphs and tables, using the same parser as the dosing table, never HTML. The first passage's page opens in the source pane automatically, as for normal answers. The two cards keep equal height.
- **No match, clarification, unverified, fallback.** Same spacing and type scale as the answer; no structural change.

## Shell

- **Composer.** A 32px fade from the app background above the composer, so content slides under it instead of being cut.
- **Rail.** Two buttons: show cases, new case (the duplicate history button goes). Both get a visible tooltip on hover and focus.
- **Cases list.** The delete button shows on row hover and keyboard focus only (it stays in the tab order). "Clear all history" becomes muted text that turns red on hover.
- **Theme switch.** One icon button (sun / moon / monitor) that opens a three-item menu (System, Light, Dark). Uses Radix DropdownMenu from the installed `radix-ui` package.
- **Accessibility.** "Skip to question box" link as the first focusable item; `theme-color` meta for both themes; `color-scheme` follows the theme.

## Spacing [user asked for a spacing check]

Today: about 60 distinct spacing utilities, many on a 2px half-step (`gap-2.5`, `px-3.5`, `gap-[18px]`, `p-[3px]`), so neighbouring blocks never share an edge or a rhythm. The fix is one 4px grid and five named rhythm steps, applied everywhere:

| Step | Value | Used for |
|---|---|---|
| `tight` | 4px | icon ↔ label, marker ↔ sentence |
| `inner` | 8px | items inside one block (pills in a row, rows in the safety strip, lines of the meta row) |
| `block` | 16px | between blocks of one answer (meta → answer → safety → table → sources) |
| `turn` | 40px | between one question/answer and the next |
| `region` | 24px | gutters of the app: page edge, rail ↔ case, case ↔ source pane, composer ↔ bottom |

Rules:
- Spacing values are multiples of 4px. No `.5` steps and no arbitrary `[..px]` spacing, except hairlines and the 3px safety rule.
- Containers own their padding; children never add outer margins (`gap` on the parent, not `mt-*` on the child).
- Controls of the same height share padding: 44px controls `px-4`, 36px controls `px-3`, 32px controls `px-3`.
- Text blocks keep their reading width (answer 640px, column 760px); the lead sentence sits 4px closer to its body than blocks sit to each other, so it reads as one unit.
- Alignment: the logo, the rail icons and the cases-menu header share one centre line; the answer column, composer and question bubble share left and right edges; the source pane's header aligns with the top of the first question.
- Dense lists (cases, closest protocols) use `inner` between rows and 12px row padding.

Verification adds a spacing pass: screenshots with a 4px grid overlay of the empty, answer and conflict screens, checking the five steps and the shared edges above.

## Constraints

- Tailwind v4 tokens in `app/globals.css` (mirror any new token in `.claude/design/tokens.css`).
- Copy changes go into `lib/copy.ts` and the copy deck in `.claude/docs/03-UX-UI-Design.md`.
- Past (read-only) cases render through the same `TurnView`, so they pick up the new order for free.
- Dark mode must be checked for every changed surface.

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, and the e2e suite (selectors updated where text or roles changed).
- Screenshots of empty, answer (high-alert + dropped), conflict, clarification and no-match, in light and dark, compared with the README set.

## Left to the builder

- Exact spacing values, icon choices within lucide, and tooltip implementation (Radix Tooltip or CSS).
- Whether to refresh the README screenshots after the change (recommended).
