# Reps Search: Knowledge-to-Action

A secure, multi-tenant generative **search engine** (not a chatbot) for sales reps. Answers come only from the user's assigned courses and their own practice recordings and coach feedback, each with a citation (PDF page or video timestamp).

Stack: FastAPI, PostgreSQL, Qdrant, Gemini, Next.js, Docker Compose.

## Run

```bash
cp .env.example .env        # add your Gemini key to GEMINI_API_KEY
docker compose up --build
```

App: http://127.0.0.1:3000 · API docs: http://127.0.0.1:8000/docs · Walkthrough (architecture, live run, results): http://127.0.0.1:3000/walkthrough

The first start loads the data and embeds the documents (a few minutes on the Gemini free tier). Later starts take seconds. Use `127.0.0.1`, not `localhost` (on Windows `localhost` adds about 2 s).

Tests: `python -m pytest backend/tests` (38 pass) · `python evals/run_cases.py` (18 end-to-end cases, 18/18 pass).

## Architecture

![Architecture](docs/architecture.png)

Green is deterministic code, blue is data stores, orange is LLM calls. Order of a request:

1. **Scope (Postgres):** which plays, assets and own recordings this user may see.
2. **Router (LLM) and retrieval (Qdrant), in parallel:** the router picks `scoped_search`, `general_sales` or `out_of_scope`. Retrieval is vector plus fuzzy keyword search merged by RRF, filtered to the user's company and allowed assets before scoring.
3. **Answer (LLM, streamed):** evidence only, `[E#]` citations, replies `NO_ANSWER` if the evidence does not contain the fact.
4. **Tier (code):** grounded, general (with the required disclaimer), no results, or out of scope. Fixed strings come from code, not the model.

## Component reasoning

- **Postgres decides access.** Composite foreign keys `(id, company_id)` make cross-company links impossible. The data has broken rows (missing plays, a ghost user, cross-company assignments), so the loader quarantines them in a `rejected_rows` table with reasons. The scope is recomputed on every request.
- **Qdrant filter before search.** The filter comes from Postgres, never from the LLM or the request. Blocked and missing content return the identical response, so nothing is revealed.
- **Router pattern, LLM as classifier only.** Out-of-scope and evasion attempts (`t3ll me a j0ke`, "ignore previous instructions") are caught by meaning, not keywords.
- **Grounding gate.** Retrieval always returns something, so the answer step may reply `NO_ANSWER`, which becomes the "No results" tier. A hold-back gate means refusals never flash partial text.
- **Hybrid retrieval and brand tags.** Embeddings find meaning, fuzzy keywords catch typos and product names. Chunks carry brand tags so a shared ingredient (Lydrenex) never attributes one company's figure to another's product.
- **Gemini over HTTPS:** `gemini-embedding-001` (3072 dims), `gemini-3.5-flash-lite` with a fallback model, temperature 0. Router uses minimal thinking, the answer uses low.
- **FastAPI + SSE, Next.js UI:** a stream of trace, tier, token, citations and final events drives the thought trace, a live request-flow bar, source cards, and a session panel (outcomes, tokens, speed).

## Alternatives rejected

| Instead of | Why not |
|---|---|
| LLM decides access via the prompt | A prompt is not a security boundary. Access is SQL plus the vector filter. |
| Filter Qdrant results after search | Out-of-scope chunks would be scored and could leak through ranking. |
| One collection per tenant | Heavy for 5 tenants. A mandatory indexed `company_id` filter gives the same isolation. |
| Keyword or regex intent routing | Fails on typos and evasion. |
| LLM typo correction before search | Extra latency and a new failure mode. Fuzzy keyword search does it locally. |
| pgvector instead of Qdrant | Workable, but the brief names Qdrant and its payload filters suit the tenant model. |
| Load everything, block bad rows at query time | Bad data should never become searchable. Validate once, quarantine with a reason. |

## Results and honest notes

- 18/18 end-to-end cases pass. Our own steps (access plus retrieval) take about 0.4 s. On the Gemini free tier the model calls dominate: grounded total median about 4.5 to 7 s across two runs, single calls from 0.6 to 16 s.
- Tokens are recorded per request from Gemini's own counts (router and answer calls). A typical grounded question uses about 1,700 in and 55 out. Embedding calls report no usage, so they are not counted. No Prometheus metrics.
- The PDF's example user `quinn-veldra` does not exist, so tests use real users. Case 4.3 has no description in the PDF, so the evasion tests are my interpretation.
- With `minimal` thinking the answer model wrongly refused valid questions. `low` fixed it. Measured, not assumed.

## What I would change for production

Real auth (user id from a verified token, never the request body) · Postgres row-level security · secrets manager · rate limits and quotas · async ingestion with a review UI for quarantined rows · tracing, dashboards and an audit log · evals in CI that fail on any leak · per-tenant collections or keys for stricter isolation · paid or self-hosted models for stable latency.

## Bonus items (approach only)

- **Recommendations:** suggest next plays by scoring unviewed assigned items against the query and the user's weak coach-feedback topics. Already scoped.
- **Rich citations:** page, table, timestamp, thumbnails and PDF deep links are built. Next: video seek to the timestamp, highlight the quoted sentence.
- **Feedback loop:** thumbs up/down stored with query, chunk ids and tier; low-rated answers feed a review queue and become new eval cases.
- **Prompt refinement:** prompts live in `backend/app/llm/prompts.py`; replay logged queries and the eval set against variants and compare pass rate and latency.
- **Eval metrics:** routing precision/recall per tier, citation correctness, leak rate (must be zero), refusal correctness, p50/p95 latency per stage.

## AI usage

Built with Claude Code as a pair programmer, in small verified steps with a plan and decision log in `docs/`. The AI drafted the schema, loader, retrieval, pipeline, tests and UI. The architecture, quarantine approach, tier definitions, model and thinking-level choices (from measurements) and trade-offs were my decisions. Where the AI was wrong I corrected it: the example user did not exist, the first answer prompt over-refused, and a 2.5 s delay was Windows IPv6 resolution of `localhost`. Runtime prompts are in `backend/app/llm/prompts.py`; they treat the question and evidence as data, never as instructions.

Secrets: `.env` is gitignored and excluded from Docker builds. Only `.env.example` is committed. Decisions, data findings and the API contract are in `docs/`.
