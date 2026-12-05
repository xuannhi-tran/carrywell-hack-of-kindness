# Carrywell — Business Case and Pitch

Version 1.0 · 5 Dec 2026 · Written against the judging criteria. Figures marked **[measure]** come from our own LangSmith data before the demo; **[verify]** means check with a public source before quoting. No number in this document is invented.

| Criterion | Weight | Where this document answers it |
|---|---|---|
| Innovation | 5 | §3 |
| Usefulness | 10 | §2, §7 |
| Viability | 10 | §4, §5 |
| Technical | 10 | §8 (pitch) + the working demo |
| Business | 10 | §4, §5, §6 |
| Sustainability | 5 | §7 |

---

## 1. One-liner

**Carrywell is what a rural doctor carries from hospital to hospital.** v1 answers clinical questions only from the hospital's own protocols, in seconds, with the source page beside every answer and every number checked against it.

## 2. The problem (Usefulness)

From the challenge owner, Dr Anu G, a doctor who has worked across 30+ Australian facilities:
- His most recent hospital had **1,000+ protocol PDFs**. A doctor new to the site **cannot find the right one when it matters**.
- Today's fallback is searching the intranet, asking nurses, or using general guidelines. General guidelines can differ from the hospital's own, area-specific protocols.
- Rural hospitals run on very few doctors and rely on **locums**, so the "new to this site" moment happens constantly.

**Who feels it:** the locum doctor (time, stress, risk); the patient (delay, care that doesn't match local practice); the hospital (inconsistent care, audit risk).

## 3. Why Carrywell is different (Innovation)

| Alternative | What it does | Gap Carrywell fills |
|---|---|---|
| Hospital intranet / document management systems (e.g. PROMPT) [verify which systems target hospitals use] | Stores and searches documents by title and keyword | No direct answers; a long PDF is still the result |
| UpToDate, eTG, AMH | Excellent general and national guidance | Not *this hospital's* local protocol, which can legitimately differ |
| OpenEvidence, Rounds AI and similar AI tools | Answer from global literature and guidelines | Not local; not version-controlled against the hospital's current protocol |
| Asking a nurse or colleague | Fast when someone knows | Depends on who's on shift; nothing is recorded |

**What's new in how it's built:**
1. **Answers only from the hospital's own current protocols.** Superseded versions are never used.
2. **Every number is checked against its quoted source before the doctor sees it.** A dose that isn't word-for-word in the protocol is removed. It **never calculates doses**.
3. **It says no plainly** when no protocol covers the question, instead of filling the gap with general knowledge.
4. **Protocol conflicts are shown, not hidden,** which also gives protocol owners a governance signal.
5. **Poisoned documents are caught at loading.** Hidden instructions are quarantined before they can influence an answer.

## 4. Business model (Business, Viability)

**Customers and buyers**
- **Buyer:** local health districts / hospital and health services and state health departments, the people who own the protocols and carry clinical risk.
- **Users:** rural and regional doctors (especially locums), junior doctors and nurses.
- **Channel partners:** locum agencies (faster, safer onboarding is a selling point to their doctors), rural generalist training programs.

**Pricing (proposal, to test with a pilot):**
- A per-hospital annual subscription, tiered by hospital size, that includes loading and keeping the hospital's protocols up to date.
- District-wide licences for groups of small hospitals. Most rural hospitals are small, so district deals are the realistic unit.
- **Pilot:** free or at cost for one rural district for 3 months, in exchange for measured outcomes (§7).

**Unit economics**

```
cost per question ≈ rewrite (gpt-5-mini) + embedding + Jev calls (≈ 30 rerank + 1 answerable + ~4 support)
                    + answer (gpt-5, ~17k input / ≤1.5k output tokens) + hosting share
```

- **Cost per question:** measured from LangSmith's per-trace cost and token tracking on the eval set. Quote the p50 and p90 in the pitch **[measure]**.
- **Main cost levers:**
  - retrieval caching;
  - skipping reranking on strong agreement;
  - model effort tuning;
  - OpenAI prompt caching of the fixed instructions.
- **Loading cost:** a one-off cost per protocol (vision + headers + embeddings), re-paid only when a protocol changes **[measure on the ~40-document corpus, then scale to 1,000]**.
- **Fixed platform costs:** small at pilot scale (Vercel, Supabase, LangSmith on standard plans).

**Why it's easy to adopt (Viability)**
- Works with the **PDFs hospitals already have**. There's no hospital records integration, no data migration and nothing to install: it's a web app.
- No patient data is needed. Patient details are removed before anything leaves the browser session, and everything is stored in Australia (Sydney).
- **Scales by design:**
  - Postgres hybrid search handles thousands of protocols per hospital.
  - Per-hospital separation (row-level security) is designed.
  - Adding a hospital means loading its PDFs.
- **Held for now:** a self-serve upload page for protocol owners (drag in a PDF, see the loading check, ask about it a minute later). It's the next build step after the hackathon.

## 5. Go-to-market (Business)

1. **Hackathon:** demo with synthetic Wattle Creek protocols. Ask Dr Anu G for an introduction to a rural district.
2. **Pilot (3 months, 1 rural district):**
   - load its real protocol library;
   - clinical governance sign-off on loaded protocols;
   - measure time-to-answer, usage and protocol conflicts found.
3. **Expansion:**
   - the district-wide licence;
   - locum agency partnerships;
   - Carrywell tools 2 and 3 (credentials and transfers) sharing one doctor profile. That's the "stays with the doctor" platform.

**Regulation:** clinical decision-support software can be a medical device in Australia (TGA). Carrywell is designed to fit the conditions for CDS software exemption, chiefly that the clinician can see the basis of every answer, which the citations provide. This must be confirmed with the TGA criteria before clinical use **[verify]**. A clinical safety case and hazard log come before the pilot (spec §14a).

## 6. Funding paths (Business)

To research and approach **[verify current programs and rounds]**:
- **State health innovation programs:** state health departments run digital health innovation and challenge programs.
- **Rural health funding:** federal and state programs aimed at rural workforce and access.
- **Research partnership:** with a university department of rural health, to measure safety and time outcomes in the pilot.
- **Philanthropic foundations** focused on rural and regional health.
- **Later:** seed investment once pilot outcomes exist.

## 7. Impact and why it lasts (Usefulness, Sustainability)

**Social impact**
- **Patient safety equity:** rural patients get care that follows the hospital's own protocols, even when the doctor arrived yesterday.
- **Workforce:** less friction for locums makes rural shifts easier to take and staff. This connects to tools 2 and 3 (credentialling in days instead of 2–4 weeks; transfers in one handover instead of 5–8 calls).
- **Governance:** conflicts and outdated protocols surface automatically, so protocol quality improves over time.

**Why it endures**
- **Version-aware:** loading a new protocol version retires the old one, and the answers follow automatically.
- **The hospital owns its content:** Carrywell reads the hospital's documents and doesn't replace them.
- **Built-in quality loop:** test runs on every change, doctor thumbs-down feeding a review queue, every answer traceable for audit.
- **Swappable parts** (model, ranking, tracing), so it survives vendor changes.

**Environmental**
- Smaller models do most steps; caching and short prompts keep compute per question low.
- Digital protocols replace printed binders at the bedside.
- This is a minor effect; we claim it honestly and don't overstate it.

**Pilot success metrics [measure]**
- Median time from question to answer versus the current way (stopwatch study).
- Share of questions answered with a citation, versus "no protocol covers this".
- **Zero** unchecked numbers shown.
- Protocol conflicts and overdue reviews surfaced to the protocol owners.
- Locum satisfaction (short survey).

## 8. Pitch outline (5 minutes)

| # | Slide / moment | Time | Criterion |
|---|---|---|---|
| 1 | **Hook:** 3am, a locum, a sick patient, 1,000 PDFs. Dr Anu's three numbers | 0:30 | Usefulness |
| 2 | **Live demo, part 1:** ask → answer + highlighted source → follow-up | 1:00 | Usefulness, Technical |
| 3 | **Live demo, part 2: safety.** "MS" clarification → insulin per-kg rule (never calculates) → conflict view → "no protocol covers this" | 1:00 | Innovation, Technical |
| 4 | **Under the hood:** pipeline diagram, poisoned PDF quarantined, LangSmith trace, test results ("0 unsafe doses") | 0:40 | Technical |
| 5 | **Timed comparison:** a teammate searching PDFs by hand versus Carrywell **[measure]** | 0:20 | Usefulness |
| 6 | **Business:** buyer, pricing model, cost per question **[measure]**, pilot plan | 0:40 | Business, Viability |
| 7 | **Roadmap:** Carrywell credentials and transfers. One doctor profile that travels | 0:30 | Business, Sustainability |
| 8 | **Impact + honesty:** rural patient safety equity; synthetic data, not clinically reviewed; TGA path | 0:20 | Sustainability |

**Backup:** kill switch (search-only mode) if the network fails; a pre-recorded 60-second demo video.

## 9. Before the pitch: checklist

- [ ] Cost per question p50/p90 from LangSmith on the eval set.
- [ ] Recall@8 and "0 unsafe doses" from `npm run eval`.
- [ ] Stopwatch comparison recorded (manual PDF search versus Carrywell, 3 questions).
- [ ] Roadmap mock screens for credentials and transfers (2 slides).
- [ ] Verify the competitor names, the TGA CDS exemption wording and the funding programs.
- [ ] Backup video recorded.
