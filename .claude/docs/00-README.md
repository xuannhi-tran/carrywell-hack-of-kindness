# Carrywell — project documents

Read in this order before coding.

| # | Document | What it answers |
|---|---|---|
| 01 | [PRD](01-PRD.md) | What we're building, for whom, scope, user stories, success metrics, demo script |
| 02 | [TRD](02-TRD.md) | Stack, env vars, config values, API, performance, security, testing, deployment requirements |
| 03 | [UX/UI Design](03-UX-UI-Design.md) | Visual system, layout, screen inventory, components, copy deck, accessibility |
| 04 | [App Flow](04-App-Flow.md) | Every user flow and the SSE events behind it, error flows |
| 05 | [Backend Schema](05-Backend-Schema.md) | Full DDL, key SQL (hybrid search, delete, ~~rate limit~~), storage, retention |
| 06 | [Scaffolding](06-Scaffolding.md) | Repo tree, dependencies, scripts, `.env.example`, local and hosted setup, conventions |
| 07 | [Architecture](07-Architecture.md) | System context, patterns, module boundaries, sequences, deployment, failure handling, ADRs |
| 08 | [Implementation Plan](08-Implementation-Plan.md) | 27 test-first tasks with interfaces, tests and commits; delivery tiers and Milestone A |
| 09 | [Business and Pitch](09-Business-and-Pitch.md) | Judging-criteria map, differentiation, business model, unit economics, go-to-market, funding, impact, 5-minute pitch |

**Other sources of truth**
- **Design spec (full rationale):** `docs/superpowers/specs/2026-12-05-protocol-rag-pipeline-design.md`
- **Design files:** `.claude/design/` (brand, tokens, screen sources). Live canvas: https://claude.ai/artifact/V9zxysCu4edwwwxtfDqQJf
- **Challenge brief:** `generic-hackathons_…_rural-healthcare.pdf` (this folder)

**Waiting on**
- The team's decision on 1 vs 3 tools (6 Dec 2026).
- The GitHub repo URL.
- API keys: OpenAI, TypeSafe, LangSmith, Supabase, Vercel.
