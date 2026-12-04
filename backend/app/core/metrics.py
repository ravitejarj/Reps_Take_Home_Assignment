"""Prometheus metrics for the search service, exposed at /metrics.

Labels are small fixed sets (tier, intent, stage, call, direction), never user ids or query text, so the metrics are safe to scrape
and cannot leak anything across tenants.
"""
from prometheus_client import Counter, Histogram

SEARCHES = Counter("search_requests_total", "Completed searches", ["tier", "intent"])
ERRORS = Counter("search_errors_total", "Searches that ended in an error event")
FEEDBACK = Counter("answer_feedback_total", "Thumbs up/down given to answers", ["helpful"])
TOKENS = Counter("llm_tokens_total", "Gemini tokens used (as reported by the API)", ["call", "direction"])
STAGE = Histogram(
    "search_stage_seconds", "Time spent per pipeline stage", ["stage"],
    buckets=(0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 3, 5, 8, 13, 21, 34),
)
_STAGES = {"scope_ms": "scope", "router_ms": "router", "retrieval_ms": "retrieval", "answer_ms": "answer",
           "general_ms": "answer", "first_token_ms": "first_token", "total_ms": "total"}


def observe_final(ev: dict) -> None:
    SEARCHES.labels(tier=ev["tier"], intent=ev.get("intent") or "unknown").inc()
    for key, stage in _STAGES.items():
        v = (ev.get("timings") or {}).get(key)
        if v is not None:
            STAGE.labels(stage=stage).observe(v / 1000)
    for call in ("router", "answer"):
        u = (ev.get("tokens") or {}).get(call) or {}
        for direction in ("input", "output", "thinking"):
            if u.get(direction):
                TOKENS.labels(call=call, direction=direction).inc(u[direction])
