# Architecture

## Stack
| Part | Choice | Why |
|---|---|---|
| API | Python, FastAPI | Spec preference, native async and SSE streaming |
| Relational DB | PostgreSQL | Permissions, joins, source of truth for who sees what |
| Vector DB | Qdrant | Spec preference, payload filters applied during search |
| LLM and embeddings | Gemini (swappable via env) | Spec preference, free tier, one key for chat and embeddings |
| Frontend | Next.js, Tailwind, Framer Motion | Polished UI; walkthrough at `/walkthrough` in the same app |
| Packaging | Docker Compose | One command for api, frontend, postgres, qdrant |

## Pattern: Router
An LLM classifier decides the route, then a specialised path runs.
1. `knowledge_or_history`: retrieve from allowed chunks and answer with citations.
2. `general_sales`: LLM answer plus the required disclaimer.
3. `out_of_scope`: fixed refusal.
If route 1 retrieves nothing relevant: the proprietary guardrail sentence (or "No results found.").

## Request flow
```
Select company + user
        |
POST /search (SSE)
        |
1. Postgres: allowed play_ids, asset_ids, own submission_ids
2. Router (LLM): classify intent
3. Qdrant: vector search WITH hard filter (company, allowed ids)
4. Grounding check: enough relevant chunks?
5. LLM: grounded answer with citations (streamed token by token)
6. Events to UI: status, trace, token, citations, latency
```

## SSE event types (draft)
`status`, `trace`, `token`, `citations`, `meta` (route, latency per stage).

## Folder structure
```
backend/app/{api,core,db,ingestion,retrieval,llm,schemas}   backend/tests
frontend/src/{app/walkthrough,components,lib}               frontend/public
data/{database,assets,raw_assets}   scripts/   evals/   docs/
```

## Alternatives considered (for the README)
- Oracle instead of PostgreSQL: licensing and weight for no benefit here.
- Single prompt with tools instead of a router: harder to guarantee the exact guardrail strings.
- Regex or keyword intent detection: fails on evasion (Case 4.3), so an LLM classifier is used.
- pgvector instead of Qdrant: workable, but the spec names Qdrant and its payload filtering suits this use.

## Production changes (for the README)
Real auth (SSO or JWT, user id from token), row-level security in Postgres, secrets manager, rate limits,
caching, observability and tracing, async ingestion queue, evaluation in CI, per-tenant collections or stricter isolation.
