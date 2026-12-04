# API (Step 4)

FastAPI, `backend/app/main.py` and `backend/app/api/routes.py`. Run: `cd backend && ../.venv/Scripts/python -m uvicorn app.main:app --port 8000`.
Frontend base URL: `http://127.0.0.1:8000` (use `127.0.0.1`, not `localhost`: on Windows `localhost` tries IPv6 first and adds about 2 s per request. Measured 2.50 s vs 0.65 s).

## Endpoints
| Method and path | Purpose |
|---|---|
| `GET /health` | Postgres reachable, number of Qdrant points |
| `GET /companies` | `[{id, name, description, active_users}]` for the first picker screen |
| `GET /companies/{id}/users` | Active users of that company: `{id, username, display_name, role, segment, plays[], submissions, has_access}`. Users with content first; 147 of 224 users have none and can search nothing. |
| `GET /users/{id}/suggestions` | Example questions `{text, kind}` from the user's own plays plus three guardrail demos. kind: knowledge, history, general, proprietary, out_of_scope |
| `POST /search` `{user_id, query}` | Streams the answer as server-sent events (below). 404 unknown or inactive user, 422 empty or too long query (max 500). |
| `GET /assets/{asset_id}/thumbnail?user_id=` | Video thumbnail or diagram PNG, only if the asset is in the user's scope |
| `GET /assets/{asset_id}/file?user_id=` | The original PDF, only in scope. Open with `#page=N` to jump to the cited page. |

Files outside the user's scope, files of other companies and unknown assets all return the same 404, so existence is not revealed.

## Search stream (`text/event-stream`)
Each message is `event: <type>` and `data: <json>`; `data.type` repeats the type.

| type | When | Fields |
|---|---|---|
| `trace` | Pipeline steps, for the collapsible thought trace | `id` (scope, route, retrieve, ground, fallback), `title`, `detail`, `ms` (null while running) |
| `tier` | Before the first token | `tier`: grounded, general, no_results, out_of_scope. Drives the UI state. |
| `token` | The answer, in pieces (Gemini sends chunks of a few words) | `text`. Markers like `[E1]` mark citations. |
| `citations` | After the answer | `items[]`: `marker`, `label`, `title`, `source` (knowledge, submission, feedback), `kind` (page, table, segment, text, image, feedback), `citation` (page, table, start, end), `snippet`, `brands`, `asset_id`, `file_name`, `asset_type`, `thumbnail_url`, `file_url` |
| `final` | Last event | `tier`, `answer`, `intent`, `citations`, `timings` (scope_ms, router_ms, retrieval_ms, route_and_retrieve_wall_ms, answer_ms, first_token_ms, total_ms) |
| `error` | Failure; stream ends | `message` (generic, never internals) |

Skeleton loaders: show them from request start until the first `trace`; keep one for the answer until `tier`.
Typewriter smoothing is a UI choice: tokens arrive in bursts, so the UI can reveal characters gradually.

## Limits
- No authentication. The user id comes from the picker, as the brief specifies. Production must take it from a verified token. Access is still re-derived from the database for that id on every request.
- One database connection per request (pooling would be the production change).
- CORS allows only the origins in `FRONTEND_ORIGIN`.

## Tests
`backend/tests/test_api.py` (9 tests, no LLM): health, companies, users (active only, access first), unknown company, validation, suggestions, PDF and thumbnail scoping, ghost user, SSE framing.
Live check: the stream delivers trace, tier, tokens, citations and final in order; first byte 0.27 s (curl); PDF link opens for an in-scope user and returns 404 for another company's asset.
- `final` also carries `tokens`: `{router, answer: {input, output, thinking}, total_input, total_output}` (Gemini usage counts; embeddings not included).

## Bonus endpoints
- `GET /metrics`: Prometheus text format (fixed labels only).
- `GET /assets/{id}/transcript?user_id=`: transcript segments, only inside the user's scope (identical 404 otherwise).
- `GET /users/{id}/recommendations?query=&exclude=`: related lessons (scoped hybrid search) and a low-scored recording.
- `POST /feedback` `{user_id, query, tier, helpful, comment?, citations[]}`: stored in `answer_feedback`. `GET /feedback/summary`: counts only.
