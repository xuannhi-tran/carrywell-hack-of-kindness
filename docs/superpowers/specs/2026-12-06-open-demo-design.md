# Open demo: no access code, private guest history, question cap

## Why
The hackathon is over and the demo will be shared publicly (LinkedIn). An access code stops casual
visitors, but today it also makes everyone the same "Dr Demo" user, so all visitors share one case list.

## Goals
- Anyone with the link lands straight on the workspace: no passcode page.
- Each browser gets its own private case history (user chose A).
- A public link cannot run up the OpenAI bill (user asked for the cap).

## Non-goals / anti-goals
- No real accounts or sign-in. Nothing that asks visitors for an email.
- A stranger's question must never appear in another visitor's case list.

## Approaches
- **A. Private guest per browser (chosen).** On the first visit, the proxy signs a session cookie with a new
  random user id. The `users` row is created lazily the first time that visitor asks a question.
- B. Shared Dr Demo: just remove the gate. Rejected: every visitor sees and can delete every other's cases.
- A1 variant (rejected): create the `users` row in the proxy. That adds a DB write to every cookieless request,
  bots and link previews included.

## Design
- **Gate → guest issuer (`proxy.ts`).** No valid cookie → mint a JWT with `sub = crypto.randomUUID()`
  (12 h TTL as today), set it on the response *and* forward it on the request, so the very first page and
  API call already see a session. API routes keep their `readSession` checks unchanged.
- **Lazy user row.** Before the pipeline inserts a `sessions` row:
  `insert into users (id, display_name) values ($id, 'Guest') on conflict do nothing`.
  Listing or deleting cases for an id with no row simply returns nothing.
- **Remove:** `/passcode` page, `/api/auth/passcode`, `DEMO_PASSCODE` (env schema, `.env.example`,
  Playwright config, README), and the passcode e2e spec. `SESSION_SECRET` stays (it signs guest cookies).
  Existing Dr Demo cookies stay valid until they expire.
- **Top bar** shows "Guest" in place of "Dr Demo".
- **Cap (checked in `/api/protocols/ask` before any OpenAI call):**
  - per visitor: **20 questions per rolling hour**
  - whole site: **300 questions per UTC day**
  - Both numbers live in `config/v1.json` under `limits`. Counts come from `queries` joined to `sessions`.
  - Over the cap → HTTP 429 `{ error: "rate_limited_visitor" | "rate_limited_site" }`. The turn shows:
    "You've asked 20 questions in the last hour, the demo limit. Try again later." /
    "The demo has reached today's question limit. Try again tomorrow."

## Tests
- e2e: a fresh visit lands on the workspace (no redirect), each browser context sees only its own cases,
  and an API call with no cookie still works (the proxy issues one).
- Integration (DB): the 21st question in an hour for one visitor gets 429 with no OpenAI call; another
  visitor is unaffected; the site cap trips at its limit.

## Left to the builder
Exact copy placement in the turn's error area; whether the cap check runs as one SQL query or two.
