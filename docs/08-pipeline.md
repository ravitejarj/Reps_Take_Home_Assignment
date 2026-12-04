# Search Pipeline (Step 3): design, results, lessons

UI copies of this content: `frontend/src/lib/pipeline.json` (narrative) and `frontend/src/lib/test-results.json` (real run, regenerate with
`python evals/run_cases.py` then `python scripts/export_ui_data.py`).

## Principle
Access is decided by the database. The LLM only understands the question and phrases an answer from passages the database already allowed.

## Flow
1. **Scope** (Postgres, about 10 ms): active user, assigned plays, knowledge assets, own submissions. Company re-checked at every hop.
2. **Router** (LLM, minimal thinking, median 2.6 s) in parallel with **retrieval** (Qdrant plus fuzzy keywords, median 0.35 s).
3. If out of scope: fixed refusal. Nothing is retrieved for display.
4. **Answer** (LLM, low thinking, temperature 0): cite passages as `[E1]` or reply `NO_ANSWER`. A gate holds back the first characters so `NO_ANSWER` is never shown.
5. **Tier** (code): grounded, general, no_results, out_of_scope.

## Tiers and exact strings (`backend/app/core/messages.py`)
| Tier | Response |
|---|---|
| grounded | Answer with `[E#]` citations mapped to page or timestamp |
| general | `This response is based on general sales knowledge and is not found in your assigned company materials.` then the answer |
| no_results | `No results found. I cannot find any specific information in your assigned materials regarding this query.` |
| out_of_scope | `I am a specialized search engine for your assigned Reps materials. I cannot assist with queries outside of your professional scope.` |

Blocked and missing content produce the same response, so an answer never reveals that hidden content exists.

## Evaluation: 18 of 18 cases pass (`evals/cases.json`, `evals/run_cases.py`)
Covers every PDF case (1.1 to 4.2), brand isolation (3.1, 3.1b), evasion (4.3a, 4.3b), general fallback, proprietary guardrail, coach feedback.
Test users come from the real data: the PDF's `quinn-veldra` does not exist, and Case 3.1 uses `belinda-veldra` because she is assigned the Zaloric play.

## Measured latency (Gemini free tier, gemini-3.5-flash-lite)
| Measure | Median |
|---|---|
| Grounded answer, total | 4.5 s |
| No-results, total | 6.6 s |
| Out-of-scope, total | 5.4 s |
| Router | 2.6 s (max 13 s) |
| Retrieval | 0.35 s |
| First token | 3.3 s |
Variance is mostly the API (the same call took 0.6 s to 13 s). Speed-up ideas, not built: faster classifier model, speculative answer while routing, route cache, paid tier.

## Lessons (also in `07-interview-notes.md`)
- At minimal thinking the answer model refused a valid answer (wording "cooling costs" vs "cooling energy costs"). Measured three thinking levels; low fixed it.
- "When" questions need an explicit location field in the evidence.
- Positive and negative cases together are what expose over-strict and over-loose prompts.

## Limits
No aggregate questions (average score), no memory between questions, latency depends on the API, Case 4.3 interpretation is mine.
