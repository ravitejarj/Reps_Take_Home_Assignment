"""Bonus features: Prometheus endpoint, transcript viewer, recommendations and the answer feedback loop.

Every endpoint that returns user content derives access from the database for that user id, exactly like search does.
"""
import json
from pathlib import PurePosixPath

from fastapi import APIRouter, HTTPException, Query, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from pydantic import BaseModel, Field

from app.core import media, metrics
from app.core.config import ROOT
from app.db.connection import connect
from app.db.permissions import get_allowed_scope
from app.retrieval import store
from app.retrieval.hybrid import hybrid_search

router = APIRouter()
ASSETS_DIR = ROOT / "data" / "assets"
_table_ready = False


@router.get("/metrics", include_in_schema=False)
def prometheus_metrics():
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


# ---------- transcript viewer: the dataset has transcripts, not video files, so the cited moment is shown in context ----------
@router.get("/assets/{asset_id}/transcript")
def transcript(asset_id: str, user_id: str = Query(...)):
    with connect() as conn:
        scope = get_allowed_scope(conn, user_id)
        row = conn.execute("SELECT type, file_name FROM assets WHERE id = %s", (asset_id,)).fetchone()
    if scope is None or row is None or asset_id not in scope.asset_ids:
        raise HTTPException(404, "Not found")   # identical for "missing" and "not yours"
    doc = json.loads((ASSETS_DIR / PurePosixPath(row[1]).name).read_text(encoding="utf-8"))
    if "segments" not in doc:
        raise HTTPException(404, "Not found")
    return {"file_name": row[1], "type": row[0], "segments": doc["segments"]}


# ---------- recommendations ----------
@router.get("/users/{user_id}/recommendations")
def recommendations(user_id: str, query: str = Query("", max_length=500), exclude: str = Query("")):
    """What to look at next: related lessons in the user's own scope, and a recording the coach scored low."""
    from app.api.routes import qdrant
    skip = {a for a in exclude.split(",") if a}
    q = f"?user_id={user_id}"
    items: list[dict] = []
    with connect() as conn:
        scope = get_allowed_scope(conn, user_id)
        if scope is None:
            raise HTTPException(404, "Unknown or inactive user")
        if query.strip() and scope.asset_ids:
            hits, _ = hybrid_search(qdrant(), query, scope, limit=10)
            ranked = list(dict.fromkeys(h.payload["asset_id"] for h in hits if h.payload["source"] == "knowledge"))
            ranked = [a for a in ranked if a not in skip][:3]
            if ranked:
                titles = {r[0]: r[1] for r in conn.execute(
                    "SELECT r.asset_id, r.prompt_title FROM reps r WHERE r.asset_id = ANY(%s) AND r.prompt_type = 'watch'", (ranked,))}
                labels = {h.payload["asset_id"]: h.payload["citation_label"] for h in hits}
                for a in ranked:
                    items.append({"kind": "related", "title": titles.get(a, "Lesson"), "reason": f"Also relevant: {labels.get(a, '')}",
                                  "asset_id": a, "thumbnail_url": f"/assets/{a}/thumbnail{q}" if media.thumbnail_path(a) else None})
        weak = conn.execute(
            "SELECT r.prompt_title, f.score FROM submissions s JOIN reps r ON r.id = s.rep_id JOIN feedback f ON f.submission_id = s.id "
            "WHERE s.user_id = %s AND f.score IS NOT NULL ORDER BY f.score ASC LIMIT 1", (user_id,)).fetchone()
        if weak and weak[1] <= 7:
            items.append({"kind": "practice", "title": weak[0], "reason": f"Your coach scored this {weak[1]}/10. Worth another try.",
                          "asset_id": None, "thumbnail_url": None})
    return items


# ---------- feedback loop ----------
class FeedbackIn(BaseModel):
    user_id: str
    query: str = Field(min_length=1, max_length=500)
    tier: str
    helpful: bool
    comment: str | None = Field(default=None, max_length=500)
    citations: list[str] = []


def _ensure_table(conn) -> None:
    global _table_ready
    if _table_ready:
        return
    conn.execute(
        "CREATE TABLE IF NOT EXISTS answer_feedback ("
        " id serial PRIMARY KEY, user_id text NOT NULL, company_id text NOT NULL, query text NOT NULL, tier text NOT NULL,"
        " helpful boolean NOT NULL, comment text, citations jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now())")
    _table_ready = True


@router.post("/feedback", status_code=201)
def give_feedback(f: FeedbackIn):
    with connect() as conn:
        scope = get_allowed_scope(conn, f.user_id)
        if scope is None:
            raise HTTPException(404, "Unknown or inactive user")
        _ensure_table(conn)
        conn.execute(
            "INSERT INTO answer_feedback (user_id, company_id, query, tier, helpful, comment, citations) VALUES (%s,%s,%s,%s,%s,%s,%s)",
            (f.user_id, scope.company_id, f.query, f.tier, f.helpful, f.comment, json.dumps(f.citations)))
    metrics.FEEDBACK.labels(helpful=str(f.helpful).lower()).inc()
    return {"status": "saved"}


@router.get("/feedback/summary")
def feedback_summary():
    """Counts only. Query text is not exposed here: reviewing it is an admin job (scripts/feedback_to_cases.py)."""
    with connect() as conn:
        _ensure_table(conn)
        rows = conn.execute("SELECT tier, helpful, count(*) FROM answer_feedback GROUP BY tier, helpful").fetchall()
    out: dict = {}
    for tier, helpful, n in rows:
        out.setdefault(tier, {"helpful": 0, "not_helpful": 0})["helpful" if helpful else "not_helpful"] = n
    return out
