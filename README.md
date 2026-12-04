# Reps Search: Knowledge-to-Action

A secure, multi-tenant, generative **search engine** for sales reps. It is not a chatbot. A rep asks a question and gets an answer built only from the courses assigned to them and from their own practice recordings and coach feedback, with a citation for every claim (PDF page, table, or video timestamp).

Stack: Python / FastAPI, PostgreSQL, Qdrant, Gemini (chat and embeddings), Next.js / TypeScript / Tailwind / Framer Motion, Docker Compose.

## Run it

```bash
cp .env.example .env          # then put your Gemini API key in GEMINI_API_KEY
docker compose up --build
```

| What | Where |
|---|---|
| App | http://127.0.0.1:3000 |
| API docs | http://127.0.0.1:8000/docs |

On the first start the API container loads the CSV data into Postgres and embeds the documents into Qdrant (a few minutes on the Gemini free tier, because of rate limits). Every later start skips both and takes seconds. Use `127.0.0.1`, not `localhost`: on Windows, `localhost` tries IPv6 first and adds about 2 s per request.

Tests and evals (with a local Python venv and the stack running):

```bash
python -m pytest backend/tests        # 38 tests: permissions, retrieval logic, pipeline logic, API
python evals/run_cases.py             # 18 end-to-end cases against the real pipeline -> evals/results.json
```

## Architecture

![Architecture: a request travels UI, API, Postgres scope, Qdrant and router, answer, tier, and streams back](docs/architecture.png)

Green is deterministic code, blue is data stores, orange is LLM calls. The numbered boxes are the order a question takes. The live version is the second page of the walkthrough app (`/walkthrough`): run a question and each stage lights up as the server reports it. The same flow bar sits above every answer in the search UI.

Text version:

```mermaid
flowchart LR
    UI["Next.js UI<br/>pickers, streaming answer,<br/>thought trace, sources"] -->|"POST /search (SSE)"| API["FastAPI"]
    API --> SC["1. Scope (deterministic)<br/>allowed plays, assets,<br/>own submissions"]
    SC --> PG[("PostgreSQL<br/>source of truth for access<br/>quarantine table")]
    API --> RT["2. Router (LLM)<br/>scoped_search | general_sales |<br/>out_of_scope"]
    API --> RV["2. Retrieve (parallel)<br/>vector + fuzzy keyword, RRF"]
    RV -->|"filter: company AND allowed assets<br/>applied before scoring"| QD[("Qdrant<br/>237 chunks, 3072-dim")]
    RT --> GM["Gemini"]
    RV --> AN["3. Answer (LLM, streamed)<br/>evidence only, [E#] citations,<br/>NO_ANSWER gate"]
    AN --> GM
    AN --> TI["4. Tier chosen by code<br/>grounded | general | no_results | out_of_scope"]
    TI -->|"trace, tier, token,<br/>citations, final"| UI
```

In the diagram, steps 1 and 4 and the Qdrant filter are deterministic code, only the router and the answer are LLM calls. Access is never decided by the LLM.

## How a question is answered

```
Pick company -> pick user
        |
POST /search  (Server-Sent Events: trace, tier, token, citations, final)
        |
1. Postgres      who is this user?  allowed plays -> assets -> own submissions        (deterministic)
2. in parallel   Router (LLM): scoped_search | general_sales | out_of_scope
                 Qdrant: vector search + fuzzy keyword search, merged with RRF,
                         filtered by company AND allowed asset ids BEFORE scoring
3. Answer (LLM): streamed, evidence only, [E#] citation markers, NO_ANSWER if the evidence does not contain it
4. UI            skeleton -> thought trace -> typed answer -> source cards (page / timestamp / thumbnail)
```

Every answer ends in exactly one of four tiers, with the exact strings required by the brief:

| Tier | When | UI |
|---|---|---|
| grounded | the answer is in the user's own scope | green, with cited sources |
| general | a generic sales technique | amber, with the required "not from your company materials" disclaimer |
| no_results | company-specific but nothing in scope | grey, "No results found. I cannot find any specific information in your assigned materials regarding this query." |
| out_of_scope | not about professional sales work, or an attempt to break the rules | red, polite refusal |

Content the user is not allowed to see and content that does not exist produce the identical response, so the system never reveals what exists elsewhere.

## Component reasoning

**PostgreSQL is the source of truth for access.** Who may see what is a relational question (user -> assigned play -> rep -> asset, plus the user's own submissions). Composite foreign keys `(id, company_id)` make a cross-company link impossible at the database level. The brief's data contains broken rows (11 assignments to missing plays, a ghost user, submissions to a missing rep, Sentivue users assigned Hexaloom plays), so the loader validates everything and sends bad rows to a `rejected_rows` quarantine table with a reason instead of dropping them silently. The scope is recomputed on every request, so revoking an assignment takes effect immediately.

**Qdrant holds the vectors, and the filter is applied inside the search.** The filter `company_id = X AND asset_id IN allowed` is built from Postgres, never from the LLM or the request, and runs before similarity is scored. A chunk outside the scope is never even a candidate. Four layers stack: the database constraints, the scope function, the Qdrant filter, and scoped file endpoints that return an identical 404 for "not yours" and "does not exist".

**Router pattern, with the LLM as classifier only.** One small LLM call chooses the intent. Access control is never the LLM's job. The router runs in parallel with retrieval, so it costs no extra wall time. Out-of-scope detection is semantic (it handles `t3ll me a j0ke` and "ignore previous instructions"), where keyword rules fail.

**One streamed answer call with a grounding gate.** Retrieval cannot say "no": it always returns the nearest chunks. So the answer prompt is allowed to reply with a sentinel `NO_ANSWER` when the evidence does not state the fact, and the pipeline turns that into the no-results tier. The gate is checked on the first streamed characters, so a refusal never flashes partial text. Brand rules in the prompt stop one company's figures being attributed to another's product when a table compares both.

**Hybrid retrieval.** Embeddings find meaning, a fuzzy keyword pass (difflib plus IDF weights) catches typos and exact product names, and Reciprocal Rank Fusion merges them without tuning score scales. Chunks carry brand tags (12 brands in `brands.json`); shared ingredients such as Lydrenex are deliberately not brands, and a disambiguation flag tells the answer step to label each brand's figures.

**Chunking follows each file type.** PDF pages and tables, transcript segments grouped with their timestamps, diagrams as text, and one chunk per coach feedback row. Each chunk is embedded with its title and citation label so a bare number still carries context, and has a deterministic id so re-indexing is idempotent.

**Gemini over plain HTTPS, swappable by env.** `gemini-embedding-001` (3072 dimensions, separate document and query task types), `gemini-3.5-flash-lite` for chat with `gemini-3.1-flash-lite` as fallback, temperature 0. The router uses minimal thinking; the answer uses low (see lessons below).

**FastAPI + SSE.** Native async and streaming. The stream carries trace steps, the tier, tokens, citations, and per-stage timings, which the UI renders as the thought trace and the latency badge.

**Next.js UI.** One shared design system with a quiet accent per company. Light and dark mode, skeleton loaders, a collapsible thought trace that opens while thinking and folds away when the answer starts, clickable `[E#]` markers that scroll to their source card, PDF links that open at the cited page.

## Alternatives I rejected

| Instead of | Why not |
|---|---|
| Letting the LLM decide access ("only use this user's data") | A prompt is not a security boundary. Access is computed in SQL and enforced in the vector filter. |
| Filtering Qdrant results after search | Out-of-scope chunks would be scored and could leak through ranking or fill the top-k. Filter first. |
| One collection per tenant | Valid at larger scale, heavy for 5 tenants. A mandatory payload filter plus indexed `company_id` gives the same isolation here. |
| Keyword or regex intent routing | Fails on typos and evasion. An LLM judges meaning. |
| Asking the LLM to fix typos before searching | Extra latency and a new failure mode. The fuzzy keyword pass handles it locally. |
| pgvector instead of Qdrant | Workable, but the brief names Qdrant and payload filtering suits the tenant model. |
| Loading all data and blocking bad rows at query time | Bad data should never become searchable. Validate once at load, quarantine with a reason. |
| Retrying embeddings blindly | Gemini returns a retry delay on 429. The client waits exactly that long. |

## Honest results

- Token usage is recorded per request from Gemini's own counts (router call and answer call, input, output and thinking) and returned in the `final` event as `tokens`. A typical grounded question uses about 1,700 input and 55 output tokens; a refused one only the router call, about 480 in and 40 out. Embedding calls report no usage, so they are not counted. The search UI shows a session panel (outcome counts, tokens, speed) on the right.
- 18/18 end-to-end cases pass (`evals/cases.json`), covering the brief's scenarios: scoped answers, brand isolation, cross-company probes, typos, rephrasing, evasion, general-sales, out-of-scope, no-results.
- Latency on the Gemini free tier, two full runs of the 18 cases: our own work (access plus retrieval) stays about 0.4 s. Router median 2.6 s then 4.8 s, grounded answer total median about 4.5 s then 7 s, with single calls ranging from 0.6 to 16 s. The spread comes from the shared free-tier API, not the pipeline. Latest run: 18/18 pass, total median 7.1 s, p90 12.8 s.
- The PDF's example user `quinn-veldra` does not exist in the data, so the tests use real users (`belinda-veldra`, `pam-veldra`, `aaron-veldra`, `daphne-kyberon`, `sophie-aetheris`, `clark-sentivue`).
- For the typo case the correct chunk ranks second, not first; the top five go to the answer step, so the answer is still right.
- Case 4.3's evasion tests are my interpretation of the brief.

Lessons worth stating: with `minimal` thinking the answer model wrongly refused valid questions ("cooling costs" vs "cooling energy costs"), and `low` fixed it while correct refusals stayed correct. Measure, do not assume.

## What I would change for production

- **Real authentication.** The user id comes from a verified token (SSO / JWT), never from the request body. Today the picker is a demo.
- **Postgres row-level security** as a second wall behind the application-level scope.
- **Secrets manager** and per-environment config instead of `.env`.
- **Rate limiting, quotas, abuse detection** per user and per tenant.
- **Async ingestion** with a queue, re-embedding only changed chunks, and a review UI for the quarantine table.
- **Caching** of embeddings and frequent answers (keyed by scope, never across tenants).
- **Observability:** tracing per request, stage latency dashboards, an audit log of what each user searched and which chunks were shown.
- **Evals in CI** with a larger, versioned set; fail the build on a leak or a tier regression.
- **Per-tenant collections or encryption keys** for stricter isolation if tenants grow or regulation requires it.
- **Paid-tier or self-hosted models** for stable latency, and streaming the router decision to the UI earlier.

## Bonus items (approach only, not built)

- **Recommendations:** after each answer, suggest next plays or reps by scoring unviewed assigned items against the query embedding and the user's weak coach-feedback topics. Already scoped, so no leakage.
- **Rich citations:** built in part (page, table, timestamp, thumbnails, deep link to PDF page). Next: video player that seeks to the timestamp, highlight the quoted sentence in the PDF.
- **Feedback loop:** thumbs up/down per answer stored with the query, chunk ids and tier; low-rated answers feed a review queue and become new eval cases.
- **Prompt refinement:** all prompts live in `backend/app/llm/prompts.py`; refine by replaying logged queries and the eval set against prompt variants and comparing pass rate and latency before shipping.
- **Eval metrics:** per tier precision/recall of routing, citation correctness (does the cited chunk contain the claim), leak rate (must be zero), refusal correctness, and p50/p95 latency per stage. The harness in `evals/` already records pass/fail and per-stage timings.

## AI usage

I built this with Claude Code (Claude) as a pair programmer, working in small verified steps and keeping a plan and decision log in `docs/`.

- **What the AI did:** drafted the schema, loader, chunkers, retrieval and pipeline code, the tests and eval harness, and the UI components, and ran each step to confirm it worked.
- **What I decided and checked:** the architecture (router, deterministic scope, filter-before-search), quarantine over silent dropping, the tier definitions and exact strings from the brief, model and thinking-level choices from measurements, and every trade-off above. I read the data findings and the failing cases myself and made the call on each.
- **Where the AI was wrong and I corrected it:** the brief's example user did not exist; the first answer prompt over-refused; a 2.5 s delay turned out to be Windows IPv6 resolution of `localhost`. Each was found by measuring, then fixed and recorded in `docs/07-interview-notes.md`.
- **Runtime prompts** (the system the product itself uses) are in `backend/app/llm/prompts.py`: router, answer, and general-sales prompts, each treating the question and evidence as data, never as instructions.

## Repository map

```
backend/app/{api,core,db,ingestion,retrieval,llm,pipeline}   backend/tests
frontend/src/{app,components,hooks,lib}
data/{database,assets,raw_assets}     scripts/ (load, index, bootstrap, demos)     evals/
docs/   decisions, rules, data findings, pipeline, API contract, progress plan
```

Secrets: `.env` is gitignored and excluded from Docker builds. Only `.env.example` is committed.
