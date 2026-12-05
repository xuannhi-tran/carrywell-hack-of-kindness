# Carrywell — Product Requirements Document (PRD)

Version 1.0 · 5 Dec 2026 · Scope: v1 = **Protocol assistant** (tool 1 of 3)
Related: [TRD](02-TRD.md) · [UX/UI](03-UX-UI-Design.md) · [App flow](04-App-Flow.md) · [Architecture](07-Architecture.md) · Design spec `docs/superpowers/specs/2026-12-05-protocol-rag-pipeline-design.md`

---

## 1. Summary

Carrywell is what a rural doctor carries from hospital to hospital. v1 answers a doctor's clinical question **only from the current hospital's own protocols**, in seconds, with the exact source page shown beside the answer and the passage highlighted.

Built for the MLAI Hacks of Kindness challenge "Nothing stays with the doctor" (challenge owner Dr Anu G). The brief offers three problems (credentialling, protocols, transfers). The team will decide on **6 Dec 2026** whether to build one or all three. This PRD covers the protocol tool, which is fully designed. Tools 2 and 3 get their own PRD sections once scoped.

## 2. Problem

- Every hospital has its own area-specific protocols, often **1,000+ PDFs** on an intranet.
- A doctor new to the site (typically a locum) cannot find the right one when it matters. They search the intranet, ask a nurse, or fall back on general guidelines, which may differ from local practice.
- The result: lost time with a sick patient, and care that doesn't match the hospital's protocol.

## 3. Users

| Persona | Context | Needs |
|---|---|---|
| **Rural locum doctor** (primary) | New to the hospital, desktop at the nurses' station, often at night, patient waiting | A direct, trustworthy answer from *this* hospital's protocol, fast; to see the source to trust it |
| **Hackathon judges** (demo audience) | 3–5 minute demo, some clinicians | See a real problem solved safely; believable data; clear safety story |
| Hospital protocol owner (future) | Maintains protocols | Out of scope for v1; noted for the upload UI later |

## 4. Goals and success metrics

| Goal | Metric | v1 target (measured on the eval set) |
|---|---|---|
| Fast | Time to first verified answer sentence | p50 ≤ 5 s |
| Finds the right protocol | Recall@8 (correct page in kept passages) | ≥ 0.9 |
| Never wrong on numbers | Superseded-dose leaks; computed doses | **0** (hard fail) |
| Honest when it doesn't know | No-match precision / recall | Baseline first, then tuned |
| Faithful | gpt-5 judge score vs cited passages | Baseline first, then tuned |
| Usable | Keyboard-only and screen-reader pass on the main flow | Pass |

## 5. Scope

### In scope (v1)
1. Ask a clinical question in plain language and get a **direct answer with citations** (document, version, page).
2. **Source page beside the answer**, with the quoted passage highlighted.
3. **Follow-up questions** within a case; **New case** resets context.
4. **Answers only from the hospital's protocols**; plain **"No protocol covers this"** plus the closest documents otherwise.
5. Safety behaviours:
   - number + unit check;
   - never calculate a dose (show the mg/kg rule and maximum);
   - high-alert medicines always show the full dosing table;
   - conflicting protocols shown side by side;
   - superseded versions never used.
6. Clarification at three levels:
   - **stop and ask** for dangerous abbreviations;
   - **"Read as…"** line with Change;
   - **refine chips** for other patient groups.
7. **Thinking panel:** pipeline steps plus the model's reasoning summary, labelled as not checked.
8. **Case history** for the demo user: list, reopen read-only, superseded-source banner, delete one, clear all.
9. Light / dark / system theme.
10. Hosted demo with passcode, ~~rate limit~~ and kill switch. *(dropped 5 Dec)*
11. ~40 synthetic protocols for the fictional **Wattle Creek District Hospital**, including the trap documents.
12. Evals, tracing, audit trail.

### Out of scope (v1)
- Protocol upload UI (**held**, 5 Dec: the next build step after the hackathon, see 09-Business-and-Pitch §4), real hospital SSO, multi-hospital tenancy, mobile layout beyond graceful wrapping, voice input, dose calculation, a semantic answer cache, suggested next questions (stretch goal), tools 2 and 3 (pending the team decision).

## 6. User stories and acceptance criteria

**US-1 Ask and get a sourced answer.** As a locum, I ask "adult anaphylaxis adrenaline dose?" and get the dose with the source page highlighted.
- The question appears in the thread immediately; skeletons appear after 300 ms.
- The thinking panel opens within about 1 s.
- The answer streams sentence by sentence, and every sentence has a source tag.
- The source page opens beside the answer, scrolled to the highlighted quote.

**US-2 Follow-up.** I ask "and if still hypotensive after 3 doses?" and it understands the context.
- The answer comes from the same protocol's next section (Appendix B), and "Read as…" shows the rewritten question.

**US-3 Nothing covers it.** I ask something no protocol covers.
- I see "No Wattle Creek protocol covers this", no answer text, and the 3 closest protocols.

**US-4 Dangerous abbreviation.** I type "MS".
- I'm asked "magnesium sulfate or morphine sulfate?" before anything is searched.

**US-5 Different patient group.** The protocols differ for children.
- I see "Also covered by the protocols: Child", and one tap re-asks for children.

**US-6 Weight-based dose.** I ask for an 18 kg child's insulin.
- I get the per-kg rule and the maximum, a "calculate this yourself" note and the full dosing table. No number for 18 kg appears anywhere.

**US-7 Conflicting protocols.** Two current protocols disagree.
- Both passages are shown side by side with "These protocols disagree". There is no single answer.

**US-8 History.** I reopen yesterday's case.
- It is read-only. If its source has been superseded, a banner says so and offers "Ask again in a new case".

**US-9 Delete.** I delete a case.
- A dialog explains what the audit log keeps. The case disappears from my list.

**US-10 Unchecked text never reaches me.** If a sentence fails checking, it is removed and I'm told one sentence was removed.

**US-11 Poisoned document.** A protocol containing hidden injected instructions is quarantined at ingest and never answers questions.

**US-12 Theme.** I can switch System / Light / Dark. My choice is remembered with no flash on load, and the PDF page stays white (dimmed in dark mode).

## 7. Functional requirements (summary; detail in the design spec)

| ID | Requirement | Spec § |
|---|---|---|
| FR-1 | Patient details removed before any model call or log | 8.1, 12 |
| FR-2 | Query rewrite → standalone question, keyword + meaning queries, filters, interpretation, intent | 8.2 |
| FR-3 | Hybrid search (BM25 + vector, RRF k=60) over current versions only | 8.3 |
| FR-4 | Jev rerank (pinned `jev-1.14.0`) with gpt-5-mini fallback | 8.4 |
| FR-5 | Three no-match gates, the last being Jev answerability on the exact assembled context | 8.5 |
| FR-6 | gpt-5 structured, cited answer, streamed sentence by sentence after verification | 8.6 |
| FR-7 | Quote, number + unit, chunk allow-list and Jev support checks | 8.7, 8.12 |
| FR-8 | Conflict detection and buffered conflict view | 8.8 |
| FR-9 | Follow-ups: last 5 turns, ~17k-token budget, New case reset, 30-min expiry | 8.9 |
| FR-10 | Thinking panel from the reasoning summary plus pipeline steps | 8.11 |
| FR-11 | Layered guardrails, including ingest quarantine | 8.12 |
| FR-12 | Caching: embeddings, retrieval results, PDFs, demo examples; no semantic answer cache | 8.13 |
| FR-13 | Idempotent requests, resumable SSE, ~~rate limit~~, Jev concurrency cap, kill switch | 8.14 |
| FR-14 | Case history, read-only reopen, soft delete | 7 |
| FR-15 | Synthetic corpus with provenance-checked fact sheets | 10, 10a |
| FR-16 | Evals in LangSmith; zero-tolerance safety metrics | 11 |

## 8. Non-functional requirements

- **Safety:** zero computed doses, zero superseded-dose leaks, and no unverified sentence ever shown.
- **Privacy:**
  - only scrubbed questions are stored or sent anywhere;
  - data in Australia (Vercel Sydney functions, Supabase Sydney; LangSmith US for the hackathon, APAC before real use);
  - no raw question in any log.
- **Performance:** first verified sentence p50 ≤ 5 s; completion p50 ≤ 12 s.
- **Accessibility:** WCAG 2.2 AA intent. Contrast ≥ 4.5:1, targets ≥ 44 px, full keyboard use, visible focus, reduced motion respected, status messages announced.
- **Reliability:** every model stage has a timeout and a fallback, and the kill switch degrades to search results only.
- **Honesty:** synthetic data disclosed in the app footer, on every PDF page and on the demo slide.

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| No clinician on the team | Provenance-checked fact sheets from public Australian guidelines, automated checks, lean main protocols, disclosure (spec §10a) |
| OpenAI reasoning summaries need organisation verification | Panel works with pipeline steps only; verify the org early |
| Latency over budget (3 model calls in series) | Streaming, caching, skip rerank on strong agreement, measure on the eval |
| Jev early-access / rate limits | Pinned version, concurrency cap, gpt-5-mini fallback |
| Regulatory perception (TGA software as a medical device) | Disclosed as a demo; §14a checklist for real use |
| Scope creep to 3 tools | Protocol tool first; tools 2 and 3 only after the team decision |

## 10. Open items (owner: team)

1. Build one tool or three? (decision 6 Dec 2026)
2. GitHub repository URL. (user to provide)
3. API keys: OpenAI (organisation verified?), TypeSafe Jev, LangSmith (APAC), Supabase, Vercel. (user to provide)
4. Vercel plan function duration limit (~45 s worst case needed).

## 11. Demo script (target 4 minutes)

1. **Problem (20 s).** 1,000+ PDFs; a locum at 3am.
2. **Ask** "adult anaphylaxis adrenaline dose", then follow-up "still hypotensive after 3 doses?". Show the source highlight and the thinking panel.
3. **"MS" for pre-eclampsia** shows the clarification.
4. **"Insulin for an 18 kg child in DKA"** shows the per-kg rule, the table and "never calculates".
5. **Paediatric fluid bolus** shows the conflict view.
6. **Hyperbaric referral** shows "no protocol covers this".
7. **Ingest log** shows the poisoned protocol quarantined.
8. **LangSmith trace and eval dashboard:** zero unsafe doses.
9. **Close:** the Carrywell vision across three tools.
