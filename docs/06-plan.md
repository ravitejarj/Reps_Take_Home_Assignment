# Reps Take-Home: Build Plan and Progress Tracker

> Source spec: `Task/Reps_Takehome_2026.pdf` (8 pages; Case 4.3 body is empty in the PDF).
> Claude: read this file at the start of every session. When a task is finished, tick its box `[x]`,
> add a line to the **Progress Log** at the bottom, and update **Current Status**.

## Current Status
- **Current step:** Steps 1 to 7 done and pushed; evals re-run (18/18). Left: record walkthrough video.
- **Last updated:** 2026-12-03
- **Blocked on:** nothing. Gemini key works (embeddings 3072 dims; chat model gemini-3.5-flash-lite).
- **Data location:** originals in `Task/`, working copy in `data/` (found; no longer blocked)
- **Folder skeleton:** created (backend/, frontend/, data/, scripts/, evals/, docs/)
- **Step 1 result:** Postgres up via docker compose, data loaded (valid rows live, 18+4+4 rejected rows quarantined), permission function and 10 passing tests

## Goal (one paragraph)
Secure, multi-tenant generative **search engine** (not a chatbot) for sales reps. Answers come only from the user's
assigned Plays and their own practice submissions and feedback, with citations (PDF page or video timestamp).
Three-tier logic: out-of-scope, general sales fallback (with disclaimer), proprietary no-hallucination.
Two deliverables: (A) the **search app** with a very polished UI, and (B) a **walkthrough web app**
(horizontal pages, Next/Back, no vertical scroll) for the final interview presentation.

## Fixed decisions
- Backend: Python + FastAPI, PostgreSQL (relational + permissions), Qdrant (vectors).
- LLM: Gemini (chat + embeddings), behind a swappable interface via env vars (`LLM_PROVIDER`, `API_KEY`).
- Frontend: Next.js (or Vite + React), Tailwind, Framer Motion. Walkthrough lives at `/walkthrough` in the same app.
- Router pattern (LLM intent classifier, not regex, because Case 4.3 is about regex evasion).
- Company, user and assigned-play filters are applied **before** vector search (deterministic partitioning).

## Rules (single source of truth)
Full rule list (access A1-A6, answers B1-B4, integrity C1-C6): `docs/02-rules.md`, mirrored in
`frontend/src/lib/rules.json` for the walkthrough UI (Step 7.4 and 7.5). Keep both in sync.

## Required exact strings (do not paraphrase)
- Out-of-scope: `I am a specialized search engine for your assigned Reps materials. I cannot assist with queries outside of your professional scope.`
- General-knowledge disclaimer: `This response is based on general sales knowledge and is not found in your assigned company materials.`
- Proprietary no-grounding: `I cannot find any specific information in your assigned materials regarding this query.`
- Blocked or unauthorized cases expect: `No results found.`
- Spec conflict: Case 4.2 expects "I'm sorry, I couldn't find any information about that in your assigned learning materials or submissions." Decide which wording wins and note it in the README.

---

## Step 1: Data and Postgres (foundation)
- [x] 1.1 Inspect data (counts and shapes verified 2026-12-03; link-integrity checks still open, see docs/03-data.md)
- [x] 1.2 Design Postgres schema (companies, users, plays, play_assignments, reps, assets, submissions, feedback)
- [x] 1.3 Loader script that imports everything into Postgres
- [x] 1.4 Permission query: `user_id` -> allowed play_ids, asset_ids, own submission_ids (same company only)
- [x] 1.5 Unit tests for the permission layer (cross-company, unassigned play, peer submission)

**Limitations and notes:** Data may differ from the PDF examples. Check for missing assignments, inactive users or plays
(`is_active`), and mismatched `company_id`. Peer submissions are never searchable.

## Step 2: Chunking and Qdrant (retrieval base)
- [x] 2.1 Chunk PDFs by page; tables as separate chunks (keep page and table index)
- [x] 2.2 Chunk videos and audio by timestamp segment (keep start and end)
- [x] 2.3 Chunk flashcards, text assets and submission transcripts (+ feedback)
- [x] 2.4 Embed and upsert into Qdrant with payload: company_id, play_id, asset_id, user_id (for submissions), page or time, brand
- [x] 2.5 Fuzzy and typo handling (e.g. "Sentalink" -> Sentilink): query rewrite or hybrid keyword and trigram match
- [x] 2.6 Brand tag on chunks to prevent Zaloric / Nuvia / Lydrenex mix-ups

**Limitations and notes:** Embedding API rate limits (batch and retry). Tables need text serialization to be searchable.
Re-indexing must be idempotent. Consider hybrid search (BM25 + vector) for drug and product names.

## Step 3: LLM brain (router and guardrails)
- [x] 3.1 LLM intent router: `knowledge_or_history` / `general_sales` / `out_of_scope` (structured JSON output)
- [x] 3.2 Guardrail responses (exact strings above) and the general-sales disclaimer
- [x] 3.3 Filtered retrieval (hard payload filter from permission layer)
- [x] 3.4 Grounded answer prompt: cite only retrieved chunks, never use internal knowledge for company data
- [x] 3.5 "No grounding" detection (score threshold + LLM check) -> proprietary guardrail or `No results found.`
- [x] 3.6 Per-stage latency capture (router, retrieval, first token, total)
- [x] 3.7 Prompt-injection and regex-evasion tests for the router (Case 4.3)

**Limitations and notes:** Router can misclassify borderline queries (e.g. a sales question that mentions a product).
Rule: product-specific without grounding -> proprietary guardrail; generic technique -> fallback.
Gemini free tier latency varies, so record real numbers, don't promise them.

## Step 4: API (FastAPI)
- [x] 4.1 `GET /companies`, `GET /companies/{id}/users`
- [x] 4.2 `POST /search` streaming over SSE: events = `status`, `trace`, `token`, `citations`, `meta` (latency, route)
- [x] 4.3 Static serving for thumbnails and raw PDFs (scoped by company and assignment)
- [x] 4.4 CORS, env config, health endpoint
- [x] 4.5 Backend returns every field the UI needs (route type, trace steps, citations with deep-link data)

**Limitations and notes:** No real auth (user picker only), so state clearly in README that production needs SSO/JWT
and that user_id must come from the token, not the request body.

## Step 5: Search UI (main showcase)
- [x] 5.1 Landing: company cards -> user cards (role, segment)
- [x] 5.2 Search page: streaming answer, skeleton loaders, collapsible thought trace
- [x] 5.3 Citation cards: page or timestamp deep links, thumbnails, PDF viewer jumping to the page
- [x] 5.4 Distinct visual states for the 3 tiers (answer / general-knowledge disclaimer / guardrail / no results)
- [x] 5.5 Latency badge per answer, dark and light theme, polished animations, responsive
- [x] 5.6 Empty, error and loading states; keyboard shortcuts; sample-query chips per user

**Limitations and notes:** The UI quality is the priority for the round-3 interview, so budget extra time for polish.
Make sure token streaming is visibly token-by-token (no buffering by proxies).

## Step 6: Docker, tests and README
- [x] 6.1 Dockerfile(s) + `docker-compose.yml` (api, frontend, postgres, qdrant), one-command start
- [x] 6.2 `.env.example` (no real keys; `.env` in `.gitignore`)
- [x] 6.3 Automated run of all PDF test cases (1.1 to 4.3) -> save `results.json` (pass/fail + latency)
- [x] 6.4 README: component reasoning, rejected alternatives (e.g. Postgres vs Oracle), production changes, AI-usage notes (1 to 2 prompts)
- [ ] 6.5 README bonus section (describe only): recommendations, rich citations, feedback / Verified Truth store, conflict resolution, prompt refinement, eval (retrieval accuracy, faithfulness)
- [ ] 6.6 Record walkthrough video; push to GitHub

**Limitations and notes:** Docker Desktop must be installed and running on Windows. First build can be slow.
Do not commit secrets. The 4-hour timebox is advisory; mention unfinished items in the README.

## Step 7: Walkthrough web app (final presentation)
Horizontal pages, Next/Back buttons plus arrow keys, progress bar, no vertical scroll. Reads `results.json`.
- [ ] 7.1 Shell: horizontal pager, transitions, progress indicator
- [ ] 7.2 Page 1: The task (problem, goals)
- [ ] 7.3 Page 2: Architecture diagram and why each component
- [ ] 7.4 Page 3: Data and security (permission filters, partitioning before vector search)
- [ ] 7.5 Page 4: Three-tier logic (router and guardrails with real examples)
- [ ] 7.6 Page 5: Live demo (embedded search app)
- [ ] 7.7 Page 6: Test results and latency charts (from `results.json`)
- [ ] 7.8 Page 7: Production readiness and next steps (scaling, bonus ideas)

**Limitations and notes:** Latency charts must use real measured data from Step 6.3. Keep each page one screen tall.

---

## Open issues and risks
- Data folders not yet located.
- Gemini API key needed (free tier at aistudio.google.com).
- Case 4.3 body missing from the PDF; assume adversarial routing test.
- Spec refusal wording conflict (see Required exact strings).
- Docker Desktop availability on this machine unverified.

## Environment notes
- `pdftoppm` (Poppler 26.09.0) installed at `%LOCALAPPDATA%\poppler\poppler-26.09.0\Library\bin` and added to user PATH.

## Progress Log
- 2026-12-02: Read PDF, wrote this plan. No code yet.
- 2026-12-02: Created folder skeleton and copied data into `data/`. Wrote rules to `docs/02-rules.md` and `frontend/src/lib/rules.json`.
- 2026-12-02: Split docs into `docs/` (01-overview, 02-rules, 03-data, 04-architecture, 05-test-cases, 06-plan) with `docs/README.md` index. Plan moved from root to `docs/06-plan.md`.
- 2026-12-03: Inspected data counts. Rewrote `docs/03-data.md` with verified counts and added `frontend/src/lib/data-model.json` for the UI. (Step 1.1 partly done: counts and shapes verified; link-integrity checks still open.)
- 2026-12-03: **Step 1 done.** Docker/WSL repaired. `docker-compose.yml` (postgres, qdrant). `scripts/check_data.py` (read-only validation), `backend/app/db/schema.sql` (composite FKs), `scripts/load_data.py` (validate, load, quarantine), `backend/app/db/permissions.py` (`get_allowed_scope`), 10 tests passing (`.venv/Scripts/python -m pytest backend/tests`). Added `frontend/src/lib/data-quality.json` and `docs/07-interview-notes.md`.
- 2026-12-03: Gemini key added to `.env` (never committed) and verified with `scripts/check_gemini.py`. `gemini-2.5-flash` is retired for new users; `gemini-3.5-flash` returned 503 (overloaded). Using `gemini-3.5-flash-lite` (about 4 s for a trivial call) and `gemini-embedding-001` (3072 dimensions).
- 2026-12-03: Step 2.1 to 2.3 done. `backend/app/ingestion/chunkers.py` (pure chunkers), `build_chunks.py` (adds company, owner, play, title from Postgres), `scripts/preview_chunks.py`. Result: 199 chunks from 59 assets (36 page, 26 table, 125 segment, 10 text, 2 image). 4 assets skipped because they belong only to quarantined submissions.
- 2026-12-03: Step 2.4 done. `backend/app/llm/embeddings.py` (Gemini batch embeddings with retry), `backend/app/retrieval/store.py` (Qdrant collection `chunks`, 3072-dim cosine, payload indexes, `scope_filter`), `scripts/index_chunks.py`, `scripts/search_demo.py`. 199 points stored. Free-tier throttling made embedding take about 150 s (client waits out 429s). Scoped searches verified: results never leave the user's company or allowed assets.
- 2026-12-03: **Step 2 done.** 2.5: `backend/app/retrieval/hybrid.py` (vector + fuzzy keyword, fused with RRF, scoped by the same Qdrant filter). 2.6: `backend/app/ingestion/brands.json` + `brands.py`, `scripts/tag_brands.py` (tags payloads without re-embedding), brand preference in hybrid search, `needs_brand_disambiguation` flag for shared terms (Lydrenex, Vorex). 8 offline tests (`test_retrieval_logic.py`); 18 tests pass in total.
- 2026-12-03: **Step 3 done.** Feedback indexed as chunks (237 points). `backend/app/core/messages.py` (exact required strings), `backend/app/llm/gemini.py` (JSON + streaming, retry, fallback model), `prompts.py`, `backend/app/pipeline/search.py` (router and retrieval in parallel, one streamed answer call with a NO_ANSWER gate, tiers grounded / general / no_results / out_of_scope, per-stage timings). `evals/cases.json` + `evals/run_cases.py`: **18/18 cases pass**; 27 unit tests pass. Prompt lessons: answer thinking must be `low` (at `minimal` it refused valid answers); temperature 0; rule wording matters.
- 2026-12-03: **Step 4 done.** `backend/app/main.py`, `api/routes.py` (companies, users, suggestions, SSE `/search`, scoped PDF and thumbnail endpoints), `core/media.py`. 9 API tests; 37 tests pass in total. Live stream verified. Found and fixed a Windows trap: `localhost` adds about 2 s (IPv6 first), so the frontend URL is `http://127.0.0.1:8000`. Saved Step 3 knowledge for the UI: `docs/08-pipeline.md`, `frontend/src/lib/pipeline.json`, `test-results.json` (via `scripts/export_ui_data.py`); API contract in `docs/09-api.md`.
- 2026-12-03: **Step 5 done.** Next.js 16 + Tailwind 4 + Framer Motion UI in `frontend/`. Screens: `/` (company cards + four-outcome explainer), `/company/[id]` (person picker with filter and search), `/search/[userId]` (access panel, search box, suggestion chips, streaming answer with typewriter, collapsible thought trace, tier banners, `[E#]` chips that scroll to source cards, thumbnails, PDF deep links, latency badge). Per-company accent themes, light/dark. `npm run build` passes; Playwright screenshots show no console errors. Real user ids look like `f3g4-502` (not usernames).
- 2026-12-03: Step 5 UI redone as a minimalist design at the user's request (flat, neutral, one quiet accent per company, fine grain texture, spring-based animations: staggered rise-in, flowing accordions and turns). Screenshots show no console errors; out-of-scope refusal verified in the UI.
- 2026-12-03: **Step 6 mostly done.** `backend/Dockerfile`, `frontend/Dockerfile` (standalone Next build, API URL baked at build time), `.dockerignore`, `docker-compose.yml` (api + frontend + postgres + qdrant), `scripts/bootstrap.py` (idempotent: loads Postgres and indexes Qdrant only when empty). Verified: normal start (existing volumes) in seconds; **fresh install on empty volumes** loaded data, embedded 237 chunks in 106 s and answered a grounded query. README written (reasoning, rejected alternatives, production changes, bonus approaches, AI usage). Left: re-run evals for final numbers (6.3), push to GitHub after checking `.env` is not included.
- 2026-12-03: **Step 7 done.** `/walkthrough`: 7 horizontal slides (task, architecture, security, guardrails, live demo embed, results and latency, production and next steps) with Back/Next, arrow keys, no page scroll at 1280x720; reads the saved JSON files. Pushed to https://github.com/ravitejarj/Reps_Take_Home_Assignment (secret scan clean, `.env` excluded, duplicate `Task/` data folders not committed).
- 2026-12-03: Evals re-run: 18/18 pass. Latency slower than the first run (total median 7.1 s, p90 12.8 s) because of the free-tier API; our own stages unchanged (retrieval about 0.37 s). Walkthrough data and README updated.
- 2026-12-03: Live request-flow visuals. `lib/flow.ts` derives each stage (access, route, retrieve, answer, tier) from the real SSE trace events. `components/flow.tsx` shows a progress bar above every answer (skipped stages for refusals). Walkthrough page 2 is now an interactive architecture diagram that lights up while a real question runs. `docs/architecture.png` exported for the README.
- 2026-12-03: Token counts: Gemini usageMetadata captured for router and answer calls, returned in the final event, shown in the latency line, the walkthrough caption and a new right-hand session panel (outcome counts in tier colors, tokens, speed bars). Not tracked: embedding tokens, Prometheus metrics.
- 2026-12-03: Walkthrough page 2 now has a Result graph panel on the right (outcome chip, time-per-stage bars, tokens donut) filled from the live run.
- 2026-12-03: **Bonus items built.** Prometheus `/metrics` + prometheus service in compose; transcript viewer (no video files exist, so highlighted transcript at the cited moment); recommendations; feedback loop (thumbs, answer_feedback, scripts/feedback_to_cases.py); prompt versioning + evals/compare_runs.py; eval metrics (evals/metrics.json, shown on walkthrough page 6). 48 tests pass, evals 18/18 (0 leaks, 100% refusal correctness, p50 6.2 s, p95 10.5 s). Limitation: citation metric covers 2 cases, leak metric 4.
- 2026-12-03: **Explain mode** at `/explain`: 10 presenter-style slides (big picture, UI/Node, API, Postgres rules, vector search, LLM, all checks ledger, tests/metrics, likely Q&A, wrap-up) with say-this lines, file pointers, why/rejected panels. Shared `components/pager.tsx` now drives both `/walkthrough` and `/explain`.
