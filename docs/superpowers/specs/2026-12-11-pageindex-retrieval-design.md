# PageIndex-style retrieval: design

Date: 2026-12-11 · Status: draft, awaiting approval
Changes: spec `2026-12-05-protocol-rag-pipeline-design.md` §6 (ingest), §7 (data model), §8.3 (retrieval), §8.4 (rerank), §8.10 (fallbacks), §8.13 (caching).

Tags: **[user]** = decided by the user in conversation. **[call]** = my call, open to correction.

## 1. Intent and why

Replace Carrywell's vector retrieval with vectorless, reasoning-based retrieval in the style of VectifyAI's PageIndex: a model reads the protocols' table of contents (a tree of protocol › section › subsection) and picks the sections that answer the question. **[user]**

Why **[user]**: chunk-based retrieval loses meaning. A passage scored on its own (about 540 characters on average) can lose the heading or paragraph that gives it meaning, so the right section is never found. Today the answer model already reads whole parent sections (`lib/protocols/assemble.ts`), so the loss is in *finding*, not in *answering*. The bench shows it: 3 of 18 covered questions came back "no match" when a protocol held the answer.

The user also wants this as a CV-worthy engineering story **[user]**, so it needs a measured before/after, not just "used PageIndex".

## 2. Goals, non-goals, anti-goals

**Goals**
- Sections are found by a model reasoning over the whole contents tree, in one pass. **[user: approach A]**
- Vectors are removed entirely: the embedding column, the HNSW index, embedding at ingest and query time, RRF, the embedding cache. **[user: switch entirely]**
- Postgres full-text search stays, **only** as the backup when the section picker fails or times out. **[user]**
- It ships to production (carrywell.vercel.app). **[user: switch entirely]**
- A before/after bench comparison is written into the README. **[call, from the user's CV goal]**

**Non-goals**
- Two-step tree search (pick protocols, then sections). It's documented as the scaling path in §6, not built. **[user: chose A over B]**
- VectifyAI's PageIndex package or hosted API. **[user: chose A over C]** The README credits PageIndex as the inspiration and doesn't claim to use their code. **[call]**
- Any change to the answer stage, verification, conflict handling, the answerable gate, the UI or the API contract.

**Anti-goals (a failure even if it technically works)**
- The picker ever sees a superseded or quarantined version.
- A number from a section summary reaches an answer. Summaries are navigation-only.
- Refusal behaviour gets worse: the 6/6 designed refusals (conflict, no match, clarification) must stay 6/6.
- An OpenAI outage turns every question into "no match". The full-text backup must still produce answers.

## 3. Constraints

- TypeScript in the existing Next.js app. No Python. **[user, earlier]**
- Model providers stay OpenAI plus Jev only. **[user, earlier]**
- Every external call keeps a timeout and a fallback (spec §8.10).
- Prompts and thresholds live in versioned config (spec §12a).
- The corpus is 12 protocols, about 11 current versions, about 110 current sections. The whole tree fits in one prompt.

## 4. Approaches considered

| | Approach | Trade-off | Outcome |
|---|---|---|---|
| A | **One-pass tree read.** One `gpt-5-mini` call sees the whole contents tree with a one-line summary per section and returns ranked section ids. | Fastest. Works while the library fits in one prompt: fine for 12 protocols, not for 500. | **Chosen [user]** |
| B | **Two-step tree search**, like PageIndex on big libraries: pick protocols from document summaries, then sections inside them. | Scales to a hospital's whole library and is most faithful to PageIndex, but adds two calls in a row, about +4–8 s. | Documented as the scaling path (§6) |
| C | **VectifyAI's PageIndex package** to build the trees. | Python, which was ruled out. Its main value is finding structure in messy PDFs, and our ingest already gets it from numbered headings. | Rejected |

## 5. Design

### 5.1 Ingest

- Add `sections.summary text not null`: one line per section, written by `gpt-5-mini` from the section's markdown and heading path. **[call]**
- Summary rules **[call]**: say what the section covers (topic, patient group, drugs named), with **no numbers, doses or units**. Code strips any digit-bearing summary and retries once; on a second failure it falls back to the heading path alone. Summaries are never shown to the answer model, never cited, and never shown to the doctor.
- Summaries are written only after the guardrail scan passes, so quarantined versions never get one.
- Remove the embed step, `embed_model`, the embedding cache and `models.embedding` from config.
- Summaries are cached by the hash of the section text, so re-ingesting unchanged text costs nothing. **[call]** This replaces the embedding cache's job.

### 5.2 The contents tree

- Built from current versions only (`document_versions.status = 'current'`), from `documents`, `document_versions` and `sections` in `ord` order. **[call]**
- Each protocol line: title, version, patient group(s). Each section line: a short stable reference, the heading path (indented by depth), pages, the summary, and flags (`table`, `high-alert`, `flowchart`). Patient groups and flags come from the section's chunks.
- Section references are short tokens (for example `S12`), mapped to UUIDs in code, so the model never has to copy a UUID. **[call]**
- It's cached in memory per `corpus_state` version, so it's rebuilt only when the corpus changes. **[call]**
- It's placed at the **start** of the model input, before the question, so OpenAI's automatic prompt caching reuses it across questions. **[call]**
- It's treated as data inside the existing nonce delimiters (spec §8.12), like any protocol text.

### 5.3 The section picker (query time)

- **Folded into the rewrite call first** **[user: A, "try folding into rewrite"]**. The rewrite schema gains:
  `sections: [{ ref, reason }]`, ranked, at most `retrieval.max_sections` (start at 6) **[call]**.
  The rewrite prompt gets the tree and instructions: prefer the stated or assumed patient group, prefer specific sections over overview ones, and pick tables when the question asks for a dose.
- **When to split it out:** if the folded call does worse than a separate call on the bench (more misses, or rewrite p50 above about 6 s), the builder splits it into its own `gpt-5-mini` call after the rewrite and records why. **[call]** The pipeline code should keep the picker behind its own function, so either wiring is a small change.
- Unknown or duplicate refs are dropped silently. **[call]**
- **When the picker picks nothing** (on purpose, or because every ref was invalid), the full-text search runs as a **second opinion** (§5.5), and Jev's answerable gate makes the final call as usual. True refusals still end in "no match", about 1–2 s later. This is recorded as `picker_empty_fts`, separately from the outage backup, so the bench can report how often the second opinion rescued an answer. **[user: option B]**
- **Follow-ups:** sections used in the previous turn are marked `(used last turn)` in the tree. This replaces today's `boostSectionIds`. **[call]**
- **Population:** soft, through the prompt and the per-section patient-group labels. The current re-search below 5 hits is removed. The conflict check and the answerable gate are unchanged. **[call]**
- **An explicit population override** (a tapped refine chip) stays a **hard filter**: the tree is built with only that group's protocols plus protocols for all groups. This keeps today's behaviour. **[call]**
- **Refine chips** ("Also covered for: Child / Pregnancy", spec §8.2 level 3, a user decision that stays) **[user, earlier]**: the picker also returns `other_groups: [{ population, refs }]`, the sections that cover the same question for a *different* patient group. `refineOptions` is built from those, after validating each ref's group against the tree. This keeps the UI and API unchanged. **[call]**
- `intent` values `out_of_scope`, `manipulation` and level-1 clarification stop before retrieval, as today.

### 5.4 Relevance check: Jev at section level

- Jev scores each **picked section** (heading path plus full section text) against the standalone question, and keeps sections at or above `jev.relevance_threshold` (0.5). This keeps one independent, non-OpenAI check on the picker. **[call]**
- If Jev fails or times out, the picker's order is trusted as is. The `gpt-5-mini` batch reranker is removed, because it would be the same model checking itself. **[call]**
- The output is turned into today's `Ranked[]`: the chunks of each kept section, in section rank order. So `assemble`, the conflict check, the high-alert tables and the answer stage take the same input as before.

### 5.5 Backup: full-text search

Used in two cases: as the **outage backup** when the rewrite or picker call fails or times out (`fts_backup`), and as the **second opinion** when the picker picks nothing (`picker_empty_fts`, §5.3). Either way:
- The existing `kw` query over `chunks.tsv` (current versions, header weighted A), with the glossary-widened keyword query, top `retrieval.fts_k` (30).
- Chunks are grouped into sections by their best rank, and the top `max_sections` sections go through the same Jev section check (§5.4). If Jev also fails, full-text order is used.
- The thinking panel says which one ran: "Contents search unavailable, used word search" for the backup, or "No section in the contents matched, checked with a word search" for the second opinion. **[call]**

### 5.6 Data model and config

- Migration (in two steps, see §5.9): add `sections.summary`, then later drop `chunks.embedding`, `chunks.embed_model`, index `chunks_emb_hnsw`, and tables `embedding_cache` and `retrieval_cache`. The `vector` extension may stay installed. **[call]**
- The retrieval cache is dropped **[call]**: with the picker folded into the rewrite, there is no separate retrieval step left worth caching.
- Config: a new version under `config/` (spec §12a). Remove `models.embedding`, `retrieval.k_each`, `retrieval.rrf_k`, `retrieval.population_min_hits`, `timeouts_ms.embed` and `timeouts_ms.llm_rerank`. Add `retrieval.max_sections`, `retrieval.fts_k`, a `timeouts_ms.rewrite` sized for the larger call, and `ingest.summary_max_chars`. Add prompts for the section summary and the updated rewrite.
- The audit (`queries.retrieved` / `reranked`) records picked section refs with reasons, Jev scores, and which path was used: `picker`, `picker_empty_fts` or `fts_backup`.
- The thinking panel step reads like "Read the protocol contents: picked 4 sections from 2 protocols", with each section's reason available.

### 5.7 Measurement (for the README and CV)

- **Baseline first:** run `pnpm bench` on the current hybrid pipeline the same day, before the switch, so both runs face the same API conditions. Save the results as `bench-results.hybrid.json`. **[call]**
- **After:** the same bench, same questions, two rounds, saved as `bench-results.pageindex.json`.
- **Compare:** covered questions answered/missed, designed refusals (must stay 6/6), sentences removed by the verifier, time to first verified sentence (p50/p90), the rewrite stage time, and how many answers the second opinion rescued. Also run one forced-backup round (picker disabled by config) to show the outage path still answers.
- **Expected outcomes in the bench** **[call]:** today the covered/designed split exists only in the README. Add an expected status to each question in `scripts/bench.ts` (`answered`, `no_match`, `conflict`, `clarification_needed`) so the comparison is computed, not eyeballed.
- **What counts as a miss** **[call]:** any run of a covered question that doesn't end `answered`. That includes "passages only" (`unverified`), not just "no match", so a pipeline can't pass by turning misses into passages-only.
- **Noise** **[call]:** the baseline varies run to run (the DKA question was answered in one round and missed in the other). Run **3 rounds** on each side instead of 2.
- **Ship bar** **[call]:** no more covered-question misses than the baseline across the 3 rounds, all designed refusals as designed, and a time-to-first-sentence p50 no more than 3 s worse. If the bar isn't met, stop and bring the numbers back to the user before deploying.
- The README gets a "Retrieval: from hybrid vectors to reasoning over the contents" section with the before/after table, the trade-off, and the scaling path (§6). The pipeline table and the RAG diagram notes are updated.

### 5.8 Tests

Update `retrieve.test.ts`, `pipeline.test.ts`, `ingest-*.test.ts` and the unit tests that rely on embeddings or the embedder injection. New tests:
- tree building (current versions only; superseded and quarantined absent; order)
- ref mapping and the hallucinated-ref guard
- summaries containing digits rejected
- the picker-failure backup path, and the empty-pick second opinion (`picker_empty_fts`)
- Jev-down trusts the picker order

### 5.9 Rollout

- Work on branch `feat/pageindex-retrieval`, cut from `main` (PR #8 has merged, so `main` matches production). **[call]**
- **Local dev shares the production Supabase database** (`.env.local` points at it), so the migration is split in two to keep the live site working while the new code is benched **[call]**:
  1. **Additive, before benching:** add `sections.summary` and backfill summaries with a one-off script. Re-ingest would skip unchanged files by their hash, so it can't do this. The live hybrid code ignores the new column.
  2. **Destructive, only after the user approves the deploy:** drop `chunks.embedding`, `embed_model`, the HNSW index, `embedding_cache` and `retrieval_cache`. Until then the new code simply doesn't read them, so rolling back is still just a redeploy.
- Production deploy needs the user's go-ahead at that point.

## 6. Scaling path (documented, not built)

When the tree no longer fits comfortably in one prompt (roughly a few hundred sections), move to approach B: first pick protocols from one-paragraph document summaries, then run the same section picker over only those protocols' trees. The data model in §5.1 already supports it: a document summary would be one more column.

## 7. Left to the builder

- The exact rewrite and summary prompt wording.
- Whether the tree format is indented text or compact JSON (measure token count and pick).
- The exact `timeouts_ms.rewrite` value after measuring the larger call.
- Migration mechanics (two Drizzle migrations plus the one-off summary backfill).
- Test fixture changes.
