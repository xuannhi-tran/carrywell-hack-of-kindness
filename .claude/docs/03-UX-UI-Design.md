# Carrywell — UX / UI Design

Version 1.0 · 5 Dec 2026
- **Live canvas (all screens; the clickable ones marked ▶):** https://claude.ai/artifact/V9zxysCu4edwwwxtfDqQJf
- **Design files:** `.claude/design/`. It holds `README.md` (brand and rules), `tokens.json`, `tokens.css`, `brand/*.svg` and `screens/*.dc.html` (the source of each canvas screen).

---

## 1. Design principles

1. **The source is the hero.** Every answer sits next to the page it came from. The yellow highlight (`#FDE68A`) means "this is the source" and is used for nothing else.
2. **Answers are checked and thinking is not, and the screen makes that obvious.** Answers are bold teal; thinking is small grey text under a "not checked against protocols" label.
3. **Never a blank wait.** Instant echo of the question, skeletons after 300 ms, streaming sentences.
4. **Calm at 3am.** Clinical teal, a low-glare dark mode, one strong accent, motion only when something opens or changes.
5. **Say no plainly.** No-match, conflicts and dropped sentences are explained in plain words, never hidden.

## 2. Visual system (summary; full values in `tokens.json` / `tokens.css`)

**Colour**

| Role | Light | Dark |
|---|---|---|
| App background | `#EEF6F7` | `#0F2328` |
| Panel | `#FFFFFF` | `#16303A` |
| Text | `#12343B` | `#E6F1F3` |
| Muted | `#4A6670` | `#A7C0C6` |
| Brand / primary | `#0E7490` | `#22A3C3` (dark text `#06222A`) |
| Answer lead | `#0E5A6E` | `#7DD3E6` |
| Source highlight | `#FDE68A` | `#FDE68A` (on the dimmed page) |

**Type**
- **Interface:** Atkinson Hyperlegible Next.
- **Protocol pages:** Source Serif 4.
- **Sizes:** answer lead 22/700, earlier answers 18/700, body 15/400, small 13, chips 12/700.

**Shape**
- Radii: 6 (source tags), 8 (buttons and inputs), 10 (inner cards), 12 (panels), 14 (dialogs), pill (chips).

**Spacing**
- 4/8/12/16/20/24/32/48. Panel gap 20, page padding 24.

**Theme**
- System (default) / Light / Dark switch in the top bar. The protocol page is dimmed to 86% in dark mode and never inverted.

**Logo**
- The Carrywell bag-and-page mark. On the top bar, use the one-colour white version.

## 3. Layout

```
┌ Top bar 60: [mark] Carrywell │ Wattle Creek District Hospital  [case chip]   [System|Light|Dark] [+ New case] ┐
├──────┬──────────────────────────────────────┬──────────────────────────────────────────────┤
│ Rail │ Thread (flex 1 1 420px)               │ Source viewer (flex 1.25 1 520px)            │
│ 64px │  question bubble (right)              │  header: title · [Current v3.2] [Review due] │
│  or  │  [Thought for 6 s ▾]                  │          · page n of m                        │
│ Your │  Read as: … [Change]                  │  ┌ paper (max 620) ──────────────┐            │
│ cases│  ANSWER LEAD (22/700 teal)            │  │ header line · page            │            │
│ 260px│  body sentence                        │  │ … ████ highlighted quote ████ │            │
│      │  [▤ Source tag · page 4]              │  │ footer: SYNTHETIC…            │            │
│      │  Also covered: (Child) (Pregnancy)    │  └───────────────────────────────┘            │
│      │ ─────────────────────────────────────│                                              │
│      │ [Ask a follow-up…              ] [→] │                                              │
└──────┴──────────────────────────────────────┴──────────────────────────────────────────────┘
```

- Panels wrap below each other at narrow widths, and the rail goes on top.
- **"Your cases":** folded to the 64 px rail during a case and open on the empty New case screen. The choice is remembered per browser.

## 4. Screen inventory (canvas artboards)

| # | Screen | Canvas link | Shows |
|---|---|---|---|
| 1 | New case (empty) | `#artboard-Start` | Open cases menu, heading, 3 example questions, Ctrl+K hint, empty viewer |
| 2 | ▶ Answer with follow-up | `#play-Main` | Two turns, thinking chips, Read as + Change, refine chips, clickable source tags switching pages |
| 3 | Answer arriving | `#artboard-Streaming` | Open thinking panel, first verified sentence, dropped-sentence notice, Stop |
| 4 | First second | `#artboard-Skeleton` | Skeletons for answer, thinking and page |
| 5 | ▶ Case history and delete | `#play-History` | Collapsible menu, read-only past case, superseded banner + stamp, delete dialog |
| 6 | Ambiguous abbreviation | `#artboard-Clarify` | "MS" → two choices, nothing searched yet |
| 7 | No protocol covers this | `#artboard-NoMatch` | Plain no + 3 closest protocols |
| 8 | High-alert medicine | `#artboard-HighAlert` | Badge, per-kg rule, "calculate this yourself", full table, table highlighted on the page |
| 9 | Protocols disagree | `#artboard-Conflict` | Warning banner, two-column quotes, both pages stacked |
| 10 | ▶ Dark mode | `#play-MainDark` | Working theme switch |
| 11 | Brand | `#artboard-Brand` | Logo set, icon, small sizes, type, palette |

## 5. Component specifications

| Component | Anatomy | States / behaviour |
|---|---|---|
| **Top bar** | Logo mark + wordmark, divider, hospital name, case chip, theme switch, New case | Theme buttons use `aria-pressed`. Focus ring on the bar is yellow |
| **Cases rail / menu** | Rail: expand + history icons. Menu: groups (Today / Earlier this week), rows (title, time · n questions), delete icon, Clear all | Expanded / collapsed (`aria-expanded`). Active row tinted. Delete opens the dialog |
| **Question bubble** | Right-aligned, `#D5EBEF`, radius 12/12/4/12 | — |
| **Thinking panel** | Header button (icon, title, timer, chevron); body ≤ 160 px scrollable: ✓ steps, dashed divider, "Model's working: not checked against protocols", grey paragraphs | Open while working; folds to the "Thought for N s" chip on `done`; empty summary → steps only |
| **Read as line** | "Read as: **adult patient** · **…**" + Change button | Change opens a small menu of alternatives (population, expansions) |
| **Answer** | Lead sentence (22/700), body sentences (15), source tags, meta note | Earlier turns: lead 18/700 |
| **Source tag** | File icon + "Title vN · page n" | Default, hover, active (filled teal), focus |
| **Refine chips** | "Also covered by the protocols:" + pill buttons | Only when retrieval found other-group sections |
| **Dropped notice** | Amber box, warning icon, one sentence | `role="status"` |
| **Clarification card** | Heading question, explanation, 2+ large choice buttons, "Nothing has been searched yet" | Picking re-runs |
| **No-match card** | Heading "No Wattle Creek protocol covers this.", explanation, list of 3 closest, pointer line | Rows open the protocol in the viewer |
| **High-alert block** | Red-tint badge with icon, rule box, full table (caption "from the protocol (unchanged)") | Table rows use `<th scope=row>` |
| **Conflict block** | Amber banner, two side cards (source, quote, page button), next-step line | Viewer stacks both pages |
| **Viewer header** | Title, status chips (Current vN, Review due / overdue, Replaced), page n of m | Chip colours per tokens |
| **Paper** | Header line, headings, highlighted quote, footer "SYNTHETIC: NOT FOR CLINICAL USE" | Dark: `filter: brightness(.86)` |
| **Composer** | Labelled input, Send (icon button with aria-label) | Disabled while streaming → Stop button |
| **Delete dialog** | Title, consequence, "audit keeps…" box, Cancel / Delete case (danger) | Focus trapped, Esc cancels |
| **Skeleton** | Shapes matching the final layout | Shown after 300 ms; static under reduced motion; `aria-busy` + status text |

## 6. Interaction rules

1. Enter sends. Focus returns to the composer after `done`.
2. Ctrl+K opens the protocol quick search; Esc closes menus, panels and dialogs.
3. The thread auto-follows new content unless the person has scrolled up, in which case a "Jump to latest" button appears.
4. Clicking a source tag opens its page instantly (prefetched during streaming) and scrolls to the highlight.
5. Motion: 150–250 ms ease-out only on open, close and change; none under `prefers-reduced-motion`.
6. A dropped connection reconnects silently and resumes. After 3 failures: "Connection lost. Try again", keeping the partial answer.
7. The sidebar state and any unsent draft are remembered per browser.

## 7. Copy deck (exact strings)

| Key | Text |
|---|---|
| empty.heading | Ask about this hospital's protocols |
| empty.body | Answers come only from Wattle Creek's {n} current protocols, with the exact source page beside each one. If no protocol covers your question, you'll be told so. |
| composer.placeholder.first | Ask a clinical question… |
| composer.placeholder.follow | Ask a follow-up… |
| composer.placeholder.busy | Wait for the answer to finish… |
| button.newCase | New case |
| thinking.title.live | How this answer is being found |
| thinking.title.done | How this answer was found |
| thinking.chip | Thought for {s} s |
| thinking.divider | Model's working: not checked against protocols |
| readas.prefix | Read as: |
| refine.prefix | Also covered by the protocols: |
| dropped | One sentence was removed because a number in it didn't match the protocol. Read the highlighted page for the full detail. |
| unverified | This answer couldn't be checked against the protocols, so it isn't shown. Here are the most relevant passages. |
| nomatch.heading | No Wattle Creek protocol covers this. |
| nomatch.body | None of the hospital's {n} current protocols answer this question, so no answer is given. This tool doesn't fill gaps with general medical knowledge. |
| clarify.heading | Which medicine do you mean by "{term}"? |
| clarify.footer | Neither meaning was guessed. Nothing has been searched yet. |
| highalert.lead | High-alert medicine. (first words of the high-alert row in the safety strip, followed by highalert.rule) |
| table.caption | Dosing table from {title} v{version}, page {n}, unchanged (or "the protocol, page {n}" when the title is unknown); opens that page |
| highalert.rule | Calculate the rate for {weight} yourself. This tool gives the protocol's rule and never works out a dose. Have a second clinician check the calculation. |
| conflict.heading | These two protocols disagree. |
| conflict.body | Both are current, and they give different {topic}, so no single answer is shown. |
| superseded.banner | This answer came from an older version. {title} v{old} has been replaced by v{new} since {date}. Ask again for the current answer. |
| outOfScope | I can only answer from this hospital's protocols. |
| ~~rateLimited~~ | ~~You've asked a lot of questions in a short time. Try again in {s} seconds.~~ *(dropped 5 Dec)* |
| rateLimitedVisitor | You've asked {n} questions in the last hour, the demo limit. Try again later. |
| rateLimitedVisitorDay | You've asked {n} questions in the last 24 hours, the demo limit. Try again tomorrow. |
| rateLimitedSite | The demo has reached today's question limit. Try again tomorrow. |
| fallback | Answers are unavailable right now. Here are the most relevant protocol passages. |
| aiPaused (fallback when the AI service is out of credit) | Written answers are paused because the AI service this demo uses has run out of credit. Here are the protocol passages that best match your question. |
| backupChecker (safety note when Jev was unavailable) | The usual safety checker was unavailable, so a backup AI model checked this answer against the protocols. Numbers and quotes were still matched exactly. |
| delete.title | Delete this case? |
| delete.body | "{title}" will be removed from your history. This can't be undone. |
| delete.keep | The hospital's audit log still keeps a minimal record: the question with patient details removed, which protocol version and page were cited, and when. |
| footer.disclosure | Synthetic protocols adapted from public Australian guidelines. Not clinically reviewed. Not for clinical use. |

**Voice:**
- Sentence case. One word per concept ("case").
- Buttons name the outcome.
- Errors explain and direct without apologising.
- The tool reports what the protocol says and never advises as a clinician.

## 8. Accessibility checklist

- **Contrast:** ≥ 4.5:1 for all text, in both themes.
- **Targets:** ≥ 44 px (source tags 34 px tall inside a 44 px row).
- **Focus:** visible everywhere; yellow on the teal bar, teal elsewhere.
- **Status messages:** streaming answer in `aria-live="polite"`; dropped and conflict ~~and rate-limited~~ messages use `role="status"`.
- **Labels:** every input has a `<label>`. Icon buttons have `aria-label`. The theme group uses `aria-pressed`.
- **Meaning never by colour alone:** warnings pair colour with an icon and words.
- **Tables:** use proper header semantics.
- **Dialogs:** trap focus and restore it on close.
- **Reduced motion:** removes the shimmer and transitions.
