# Carrywell — App Flow

Version 1.0 · 5 Dec 2026 · How a person moves through the protocol assistant, and what the server sends at each step.
Event payloads: [TRD §4](02-TRD.md) and spec §9. Screens: [UX/UI §4](03-UX-UI-Design.md).

---

## 1. Site map

```
/passcode ──(correct)──► /  (workspace: New case, empty)
                         ├─ ask ─► same page, case in progress (URL /?case=<id>)
                         ├─ Your cases ─► /cases/:id  (read-only past case)
                         │                 └─ "Ask again in a new case" ─► / (prefilled)
                         └─ Ctrl+K ─► protocol quick open (viewer shows the protocol, no answer)
```

## 2. Entry

1. Any route without a session cookie redirects to `/passcode`.
2. A correct passcode sets a signed cookie for the demo user "Dr Demo" and redirects to `/`.
3. A wrong passcode shows "That passcode isn't right." ~~Attempts are rate limited.~~ *(dropped 5 Dec)*

## 3. Core flow: ask → answer

```
Doctor types question, presses Enter
  │  client: client_request_id = uuid(); append question bubble; start 300ms skeleton timer
  ▼
POST /api/protocols/ask ─────────────── server ───────────────────────────────────────────
  1. (rate limit step dropped 5 Dec)
  2. idempotency: existing query with client_request_id? ─► attach to its event stream
  3. PII scrub ─► create queries row (scrubbed) ─► stage(pii)
  4. kill switch off? ─► search only ─► fallback ─► done
  5. rewrite (gpt-5-mini) ─► stage(rewrite)
       intent=manipulation|out_of_scope ─► out_of_scope ─► done
       dangerous ambiguous term ─► clarification_needed ─► done(status=clarification_needed)
       intent=find_document ─► retrieval ─► documents ─► done
       ─► interpretation (Read as …)
  6. hybrid search ─► stage(retrieve) ─► refine_options (if other populations found)
  7. Jev rerank ─► stage(rerank)    nothing ≥ threshold ─► no_match ─► done
  8. assemble context (+ high-alert tables, possible_conflict) ─► full_table (if high-alert)
  9. Jev answerable ─► stage(answerable)   below threshold ─► no_match ─► done
 10. gpt-5 answer (streamed) ─► thinking deltas ─► status first:
       conflict (model or possible_conflict) ─► buffer all ─► conflict ─► done
       answered ─► per completed sentence: verify ─► sentence | unverified_sentence_dropped
       not_covered ─► no_match ─► done
 11. all sentences dropped ─► unverified (top passages) ─► done
 12. done(status=answered, query_id)   after(): flush LangSmith, write audit
```

**Client on each event:**

| Event | UI change |
|---|---|
| `stage` | Adds a ✓ step to the thinking panel and opens it (on the first stage) |
| `thinking` | Appends grey text, auto-scrolls the panel |
| `interpretation` | Shows the "Read as…" line |
| `refine_options` | Shows chips under the answer (rendered at `done`) |
| `sentence` | Replaces the skeleton with the sentence. The first source tag opens its page in the viewer (prefetched) |
| `unverified_sentence_dropped` | Shows the amber notice once |
| `full_table` | Shows the high-alert badge and table |
| `conflict` | Replaces the answer area with the conflict block; the viewer stacks both pages |
| `no_match` | Shows the no-match card; the viewer shows "Open one of the closest protocols" |
| `clarification_needed` | Shows the clarification card; the composer stays enabled |
| `fallback` / `unverified` | Shows the passages list with highlights and the message |
| `done` | Folds thinking into a chip, re-enables the composer, focuses it, updates the case title in history |

## 4. Follow-up flow

1. With a case open, the doctor asks a follow-up. The request carries the same `session_id`.
2. The server loads the last 5 turns (verified sentences only). The rewrite produces `standalone_question`, `is_follow_up` and `topic_changed`.
3. If `topic_changed`: memory is dropped for this turn and the UI shows a small "Treated as a new question" note.
4. If it's a follow-up: sections cited in the previous turn get an RRF boost. The rest is the core flow.

## 5. Clarification flows

| Level | Trigger | Flow |
|---|---|---|
| 1. Stop and ask | Dangerous ambiguous abbreviation (glossary) | Card with choices → tap → `POST ask { clarification: {term, choice}, refines_query_id }` → core flow |
| 2. Read as | Ordinary expansion or assumed population | Answer shows "Read as…" → Change → pick → `POST ask { override: {...}, refines_query_id }` → new turn in the same case |
| 3. Refine | `refine_options` present | Chip tap → `POST ask { override: { population }, refines_query_id }` → new turn |

Refinement turns show the original question with a small "(for children)" suffix in the bubble.

## 6. New case

- **New case button:** if a case is in progress, the current stream is cancelled (the server keeps running until done and the result is saved). The workspace clears, with the cases menu open.
- **Idle expiry:** with no question for 30 minutes, the session ends with `end_reason=idle`. The next question starts a new case automatically, with a toast saying "Started a new case after 30 minutes".

## 7. History flows

1. **Open the menu** (rail icon) → list from `GET /api/cases` (skeleton rows if it takes over 300 ms).
2. **Click a case** → `/cases/:id` (read-only):
   - Turns are rendered from stored verified sentences.
   - If any cited version is now superseded, the banner shows "Ask again in a new case", which goes to `/` with the question prefilled.
3. **Delete** (bin icon) → dialog → `DELETE /api/cases/:id` → row removed, toast "Case deleted". If the open case was deleted, go to `/`.
4. **Clear all history** → dialog (same keep text, plural) → `DELETE /api/cases`.

## 8. Source viewer flows

- **Source tag:** loads `GET /api/protocols/:versionId/file`, cached and prefetched; jumps to `page_start` and highlights `quote`. If the quote isn't found, the page is framed instead.
- **Ctrl+K:** type a title, then select it. The viewer opens page 1 and the thread is unaffected.
- **Flowchart-derived citation:** the tag carries the "From a flowchart: check the diagram" label.

## 9. Error and degraded flows

| Situation | What the person sees | Mechanism |
|---|---|---|
| Network drop mid-answer | Nothing (silent resume); after 3 failed retries "Connection lost. Try again" with the partial answer kept | `GET …/stream` with `Last-Event-ID` |
| Double-click / retry | One answer | `client_request_id` unique |
| ~~Rate limited~~ | ~~The rateLimited message with seconds~~ | ~~429 → `rate_limited`~~ *(dropped 5 Dec)* |
| OpenAI slow or down | Fallback passages + message | Timeouts → `fallback` |
| Jev down | Nothing visible (slightly slower) | gpt-5-mini rerank fallback |
| Kill switch | Fallback for every question | `ANSWERS_ENABLED=false` |
| PDF fails to load | "Couldn't open this page. Try again" in the viewer | react-pdf error state |
| Server error | "Something went wrong on our side. Try again." + retry button | `done(status=error)` |

## 10. Theme flow

- On load, the stored choice (default System) is applied before first paint.
- The switch updates `data-theme` and saves the choice. System follows OS changes live.
