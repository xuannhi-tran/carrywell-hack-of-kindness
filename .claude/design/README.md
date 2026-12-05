# Carrywell — design reference

Everything the build needs to match the approved look. The live design canvas (all screens, clickable where marked) is:
**https://claude.ai/artifact/V9zxysCu4edwwwxtfDqQJf** (private; share it from its Share menu).

| File | What it is |
|---|---|
| `brand/carrywell-mark.svg` | The mark: a carry bag holding a protocol page, with the highlighted source passage |
| `brand/carrywell-logo-horizontal.svg` | Mark + "Carrywell" wordmark (text uses Atkinson Hyperlegible Bold; outline it before print/app stores) |
| `brand/carrywell-mark-mono.svg` | One-colour mark using `currentColor` (on teal top bar: white) |
| `brand/carrywell-app-icon.svg` | 512 px app icon / favicon source |
| `tokens.json` | All design values: primitive → semantic → component |
| `tokens.css` | The same values as a Tailwind v4 `@theme` block, plus skeleton and focus rules |
| `screens/*.dc.html` | Source of every canvas screen, for reference (they render only inside the canvas) |

## 1. Name and idea

**Carrywell.** The brief's problem is that *nothing stays with the doctor*: credentials, protocols and handovers are rebuilt at every hospital. Carrywell is what a rural doctor carries from hospital to hospital. Works for one tool or all three.

Trade mark spot-check (5 Dec 2026): no result in IP Australia's quick search, no app found with the name. Not legal clearance; do a full class 9/42/44 search before any use beyond the hackathon.

## 2. Logo

- **Concept:** a bag (carry) holding a protocol page with a yellow highlighted line, the same yellow that marks the source passage in the app. The logo shows what the product does.
- **Clear space:** at least the handle's height (¼ of the mark) on every side.
- **Minimum size:** mark 24 px; horizontal logo 120 px wide.
- **On teal backgrounds** use the mono mark in white, or the app icon.
- **Don't:** recolour the highlight, add a medical cross, stretch, put the full-colour mark on teal, or set the wordmark in another typeface.

## 3. Colour (clinical teal)

| Role | Hex | Use |
|---|---|---|
| Brand | `#0E7490` | Top bar, primary buttons, active source tag (white text 5.4:1) |
| Brand strong | `#0E5A6E` | Answer lead text, links, logo handle |
| App background | `#EEF6F7` | Behind panels |
| Surface | `#FFFFFF` | Panels, paper |
| Viewer background | `#DCE9EC` | Behind the PDF page |
| Text | `#12343B` | Body text |
| Muted text | `#4A6670` | Labels, metadata (≥ 4.5:1 on white and app bg) |
| Thinking text | `#5B7278` | Model's working, deliberately quieter than answers |
| Border | `#CFE3E7` | Panel and list borders |
| Source highlight | `#FDE68A` | The passage behind an answer. Used for nothing else |
| Current version | `#DCFCE7` / `#166534` | Status chip |
| Review due | `#FEF3C7` / `#92400E` | Status chip |
| Warning | `#FFF7E6` / `#E9B460` / `#6B3A00` | Dropped sentence, conflict, superseded source |
| High-alert | `#FEE4E2` / `#912018` | High-alert medicine badge |
| Danger | `#B42318` | Delete button only |

**Dark mode.** Choices are System (default), Light and Dark, set by a switch in the top bar. The choice is remembered per browser and applied before first paint, so there's no flash. Dark palette (all in `tokens.css`):
- Background `#0F2328`, a deep teal-slate, never pure black.
- Panels `#16303A`, text `#E6F1F3`, muted text `#A7C0C6`.
- Answer lead `#7DD3E6`.
- Active and primary controls `#22A3C3` with dark text `#06222A`.
- Top bar `#0E4F61`.

**The protocol page stays paper-white, dimmed to 86% brightness**, never colour-inverted. Inverting would change the colours of tables, the yellow highlight and the hospital's own document styling. All dark pairs meet 4.5:1.

Rules: warnings always pair colour with an icon and words; never colour alone. The yellow highlight means "this is the source", so it never decorates anything else.

## 4. Typography

- **UI: Atkinson Hyperlegible Next** (Braille Institute, 2025; variable 200–800, upright + italic), falling back to Atkinson Hyperlegible, then `system-ui`. Chosen because 1 / l / I and 0 / O are unmistakable, which matters for doses read at 3 am. Doses use tabular numerals (verify the web font exposes `tnum` during build).
- **Protocol pages: Source Serif 4**, written into the synthetic PDFs at generation time, so the document reads as a document, separate from the tool. Real hospital PDFs keep their own fonts.
- **Loading:** `next/font` (self-hosted from our domain, preloaded, size-matched fallback, Latin subset only). Sizes in `rem` so browser zoom settings are respected.

| Style | Size / weight / line height |
|---|---|
| Answer lead (latest) | 22 / 700 / 1.3 |
| Answer lead (earlier turn) | 18 / 700 / 1.3 |
| Empty-state heading | 28 / 700 / 1.25 |
| Section heading (dialogs, no-match) | 22 / 700 / 1.3 |
| Body | 15 / 400 / 1.5 |
| Small (metadata, chips' text, thinking) | 13 / 400 / 1.5 |
| Micro (status chips) | 12 / 700 |
| Document body | 14 / 400 / 1.65 serif |

Sentence case everywhere. No all-caps labels (the only caps are the SUPERSEDED stamp and the synthetic-data footer, which mimic real document stamps).

## 5. Layout

Desktop-first (nurses' station), works down to phone width by wrapping.

```
┌ Top bar 60px: logo · hospital · case chip ··················· New case ┐
├──────┬───────────────────────────────┬─────────────────────────────────┤
│ Rail │ Conversation thread           │ Source viewer                   │
│ 64px │ flex 1 1 420px                │ flex 1.25 1 520px               │
│  or  │ questions right, answers left │ header: title · status · page   │
│ Side │ thinking panel above answers  │ paper max 620px, highlight      │
│ 260px│ input pinned bottom           │                                 │
└──────┴───────────────────────────────┴─────────────────────────────────┘
```

- Gaps 20 px between panels, 24 px page padding; spacing scale 4/8/12/16/20/24/32/48.
- Radii: 6 tags · 8 buttons/inputs · 10 inner cards · 12 panels · 14 dialogs · pill for chips.
- "Your cases" menu: **folded to the 64 px rail during a case, open on the empty New case screen**; the person's last choice is remembered per browser.

## 6. Components (see canvas)

Top bar · rail / cases sidebar (delete per case, clear all) · question bubble · answer lead + body · source tag (active = filled teal) · thinking panel (open while working, folds to "Thought for N s") · dropped-sentence notice · clarification choices · no-match list · high-alert badge + rule box + full dosing table · conflict pair · status chips · paper page with highlight and synthetic footer · read-only past case + superseded banner · delete dialog · skeletons.

## 7. Interaction and smoothness rules

1. Never a blank wait: question appears instantly; thinking panel within ~1 s; answer sentences stream.
2. Skeletons only for waits over 300 ms, shaped exactly like what replaces them (no layout shift); still blocks under reduced motion; screen readers hear a status message instead.
3. Prefetch each cited PDF page while the answer streams, so a source tag opens instantly, scrolled to the highlight.
4. Thread auto-follows new text unless the person has scrolled up; then show "Jump to latest".
5. Keyboard: Enter sends; focus returns to the input after each answer; Ctrl+K opens a protocol by name; Esc closes panels and dialogs; everything reachable by Tab with a visible focus ring.
6. Motion 150–250 ms ease-out, only where something opens, closes or changes; none under `prefers-reduced-motion`.
7. Failures: SSE reconnects and resumes; errors say what happened plus "Try again"; slow AI falls back to plain search results; Stop always works.
8. Remember the sidebar state and any half-typed question.
9. Touch targets ≥ 44 px; text contrast ≥ 4.5:1.

## 8. Words

- One word per thing: a conversation is a **case** ("New case", "Your cases", "Delete case").
- Buttons say what happens ("Ask again in a new case", "Delete case").
- Errors explain and direct; they don't apologise.
- The tool never sounds like a clinician: it reports what the protocol says and where.
- Thinking is always labelled "Model's working: not checked against protocols".
