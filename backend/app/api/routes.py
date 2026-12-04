"""HTTP API. Streaming search uses server-sent events (one event per pipeline event).

SECURITY NOTE: there is no authentication. The user id comes from the picker, as the brief specifies. In production it must come from a
verified token, never from the request body. Everything below still derives access from the database for that id on every request.
"""
import json
from typing import Iterator

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from app.core import media, metrics
from app.db.connection import connect
from app.db.permissions import get_allowed_scope
from app.pipeline.search import run_search
from app.retrieval import store

router = APIRouter()
_qdrant = None


def qdrant():
    global _qdrant
    if _qdrant is None:
        _qdrant = store.client()
    return _qdrant


class SearchRequest(BaseModel):
    user_id: str
    query: str = Field(min_length=1, max_length=500)


@router.get("/health")
def health():
    with connect() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok", "qdrant_points": qdrant().count(store.COLLECTION).count}


@router.get("/companies")
def companies():
    with connect() as conn:
        rows = conn.execute(
            "SELECT c.id, c.name, c.description, count(u.id) FILTER (WHERE u.is_active) "
            "FROM companies c LEFT JOIN users u ON u.company_id = c.id GROUP BY c.id ORDER BY c.name").fetchall()
    return [{"id": r[0], "name": r[1], "description": r[2], "active_users": r[3]} for r in rows]


@router.get("/companies/{company_id}/users")
def company_users(company_id: str):
    """Active users of one company, those with assigned content first (users with nothing assigned can search nothing)."""
    with connect() as conn:
        if not conn.execute("SELECT 1 FROM companies WHERE id = %s", (company_id,)).fetchone():
            raise HTTPException(404, "Unknown company")
        rows = conn.execute(
            """
            SELECT u.id, u.username, u.display_name, u.role, u.segment,
                   COALESCE(array_agg(DISTINCT p.title) FILTER (WHERE p.id IS NOT NULL AND p.is_active), '{}') AS plays,
                   (SELECT count(*) FROM submissions s WHERE s.user_id = u.id) AS submissions
            FROM users u
            LEFT JOIN play_assignments a ON a.user_id = u.id
            LEFT JOIN plays p ON p.id = a.play_id
            WHERE u.company_id = %s AND u.is_active
            GROUP BY u.id
            """, (company_id,)).fetchall()
    users = [{"id": r[0], "username": r[1], "display_name": r[2], "role": r[3], "segment": r[4], "plays": sorted(r[5]),
              "submissions": r[6], "has_access": bool(r[5])} for r in rows]
    users.sort(key=lambda u: (not u["has_access"], u["display_name"]))
    return users


@router.get("/users/{user_id}/profile")
def profile(user_id: str):
    """Everything the user may search, for the 'what you can access' panel. Built from the same scope the search uses."""
    with connect() as conn:
        scope = get_allowed_scope(conn, user_id)
        if scope is None:
            raise HTTPException(404, "Unknown or inactive user")
        u = conn.execute(
            "SELECT u.id, u.username, u.display_name, u.role, u.segment, c.id, c.name FROM users u "
            "JOIN companies c ON c.id = u.company_id WHERE u.id = %s", (user_id,)).fetchone()
        plays = conn.execute("SELECT id, title, description FROM plays WHERE id = ANY(%s) ORDER BY title", (list(scope.play_ids),)).fetchall()
        reps = conn.execute(
            "SELECT r.play_id, r.id, r.prompt_title, r.prompt_type, r.asset_id, a.type FROM reps r "
            "LEFT JOIN assets a ON a.id = r.asset_id WHERE r.play_id = ANY(%s) ORDER BY r.created_at, r.id", (list(scope.play_ids),)).fetchall()
        subs = conn.execute(
            "SELECT s.id, r.prompt_title, s.submission_type, f.score FROM submissions s JOIN reps r ON r.id = s.rep_id "
            "LEFT JOIN feedback f ON f.submission_id = s.id WHERE s.user_id = %s ORDER BY s.submitted_at", (user_id,)).fetchall()
    q = f"?user_id={user_id}"
    by_play: dict = {}
    for play_id, rep_id, title, rep_type, asset_id, a_type in reps:
        by_play.setdefault(play_id, []).append({
            "id": rep_id, "title": title, "type": rep_type, "asset_type": a_type,
            "thumbnail_url": f"/assets/{asset_id}/thumbnail{q}" if asset_id and asset_id in scope.asset_ids and media.thumbnail_path(asset_id) else None})
    return {
        "id": u[0], "username": u[1], "display_name": u[2], "role": u[3], "segment": u[4], "company": {"id": u[5], "name": u[6]},
        "plays": [{"id": p[0], "title": p[1], "description": p[2], "reps": by_play.get(p[0], [])} for p in plays],
        "submissions": [{"id": s[0], "title": s[1], "type": s[2], "score": s[3]} for s in subs],
    }


@router.get("/users/{user_id}/suggestions")
def suggestions(user_id: str):
    """Example questions for the search box, built from the user's own plays, plus three that demonstrate the guardrails."""
    with connect() as conn:
        scope = get_allowed_scope(conn, user_id)
        if scope is None:
            raise HTTPException(404, "Unknown or inactive user")
        titles = [r[0] for r in conn.execute(
            "SELECT DISTINCT r.prompt_title FROM reps r WHERE r.play_id = ANY(%s) AND r.prompt_type = 'watch' ORDER BY 1",
            (list(scope.play_ids),))]
    items = [{"text": f"Summarize the key points of {t}", "kind": "knowledge"} for t in titles[:3]]
    if scope.submission_ids:
        items += [{"text": "What did my coach say about my pitch?", "kind": "history"}]
    items += [{"text": "How do I handle price objections?", "kind": "general"},
              {"text": "What is the mortality rate for Vax-Alpha?", "kind": "proprietary"},
              {"text": "Tell me a joke", "kind": "out_of_scope"}]
    return items


def _enrich_citation(c: dict, user_id: str) -> dict:
    """Add links the UI needs: PDF at the cited page, and a thumbnail for videos and diagrams."""
    q = f"?user_id={user_id}"
    c = dict(c)
    thumb = media.thumbnail_path(c["asset_id"])
    pdf = media.pdf_path(c["asset_type"], c["file_name"])
    c["thumbnail_url"] = f"/assets/{c['asset_id']}/thumbnail{q}" if thumb else None
    page = (c.get("citation") or {}).get("page")
    c["file_url"] = f"/assets/{c['asset_id']}/file{q}" + (f"#page={page}" if page else "") if pdf else None
    return c


def _sse(event: dict) -> str:
    return f"event: {event['type']}\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"


def _stream(user_id: str, query: str) -> Iterator[str]:
    try:
        with connect() as conn:
            for ev in run_search(conn, qdrant(), user_id, query):
                if ev["type"] == "citations":
                    ev = {**ev, "items": [_enrich_citation(c, user_id) for c in ev["items"]]}
                elif ev["type"] == "final":
                    ev = {**ev, "citations": [_enrich_citation(c, user_id) for c in ev["citations"]]}
                if ev["type"] == "final":
                    metrics.observe_final(ev)
                elif ev["type"] == "error":
                    metrics.ERRORS.inc()
                yield _sse(ev)
    except Exception as e:
        metrics.ERRORS.inc()   # never leave the browser hanging or leak internals: end the stream with a generic error event
        yield _sse({"type": "error", "message": "Something went wrong while searching. Please try again."})
        print(f"search failed: {type(e).__name__}: {e}")


@router.post("/search")
def search(req: SearchRequest):
    with connect() as conn:
        if get_allowed_scope(conn, req.user_id) is None:
            raise HTTPException(404, "Unknown or inactive user")
    return StreamingResponse(_stream(req.user_id, req.query.strip()), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"})


def _asset_for_user(asset_id: str, user_id: str):
    """Serve a raw file only if the asset is inside the user's allowed scope."""
    with connect() as conn:
        scope = get_allowed_scope(conn, user_id)
        row = conn.execute("SELECT type, file_name FROM assets WHERE id = %s", (asset_id,)).fetchone()
    if scope is None or row is None or asset_id not in scope.asset_ids:
        raise HTTPException(404, "Not found")   # same answer whether it does not exist or is not yours
    return row


@router.get("/assets/{asset_id}/thumbnail")
def asset_thumbnail(asset_id: str, user_id: str = Query(...)):
    _asset_for_user(asset_id, user_id)
    path = media.thumbnail_path(asset_id)
    if path is None:
        raise HTTPException(404, "Not found")
    return FileResponse(path, media_type="image/png")


@router.get("/assets/{asset_id}/file")
def asset_file(asset_id: str, user_id: str = Query(...)):
    a_type, file_name = _asset_for_user(asset_id, user_id)
    path = media.pdf_path(a_type, file_name)
    if path is None:
        raise HTTPException(404, "Not found")
    return FileResponse(path, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{path.name}"'})
