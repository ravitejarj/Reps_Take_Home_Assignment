"""Bonus endpoints: metrics, transcript viewer (scoped), recommendations, feedback loop. No LLM needed."""
import pytest
from fastapi.testclient import TestClient

from app.db.connection import connect
from app.db.permissions import get_allowed_scope
from app.main import app

client = TestClient(app)


def uid(conn, username):
    return conn.execute("SELECT id FROM users WHERE username = %s", (username,)).fetchone()[0]


def test_metrics_endpoint_exposes_prometheus_text():
    r = client.get("/metrics")
    assert r.status_code == 200 and "search_stage_seconds" in r.text and "llm_tokens_total" in r.text


def test_metrics_labels_never_contain_user_or_query_text():
    text = client.get("/metrics").text
    assert "user_id" not in text and "query=" not in text


def test_transcript_returns_segments_for_own_asset(conn):
    aaron = uid(conn, "aaron-veldra")
    sub_asset = conn.execute("SELECT asset_id FROM submissions WHERE user_id = %s LIMIT 1", (aaron,)).fetchone()[0]
    r = client.get(f"/assets/{sub_asset}/transcript", params={"user_id": aaron})
    assert r.status_code == 200 and r.json()["segments"][0]["start"]


def test_transcript_of_someone_elses_recording_is_404(conn):
    aaron = uid(conn, "aaron-veldra")
    with conn.cursor() as cur:
        cur.execute("SELECT asset_id FROM submissions WHERE user_id <> %s AND company_id = (SELECT company_id FROM users WHERE id = %s) LIMIT 1", (aaron, aaron))
        other = cur.fetchone()[0]
    assert client.get(f"/assets/{other}/transcript", params={"user_id": aaron}).status_code == 404


def test_transcript_missing_and_forbidden_are_identical(conn):
    aaron = uid(conn, "aaron-veldra")
    a = client.get("/assets/does-not-exist/transcript", params={"user_id": aaron})
    kyb = conn.execute("SELECT id FROM assets WHERE company_id = 'comp-kyberon-003' LIMIT 1").fetchone()[0]
    b = client.get(f"/assets/{kyb}/transcript", params={"user_id": aaron})
    assert a.status_code == b.status_code == 404 and a.json() == b.json()


def test_feedback_is_saved_and_counted(conn):
    aaron = uid(conn, "aaron-veldra")
    before = client.get("/feedback/summary").json().get("grounded", {}).get("helpful", 0)
    r = client.post("/feedback", json={"user_id": aaron, "query": "test question", "tier": "grounded", "helpful": True, "citations": ["x.pdf: Page 1"]})
    assert r.status_code == 201
    assert client.get("/feedback/summary").json()["grounded"]["helpful"] == before + 1
    with connect() as c2:   # own connection: the context manager commits the cleanup
        c2.execute("DELETE FROM answer_feedback WHERE query = 'test question'")


def test_feedback_for_unknown_user_is_404():
    r = client.post("/feedback", json={"user_id": "nobody", "query": "q", "tier": "grounded", "helpful": False})
    assert r.status_code == 404


def test_feedback_summary_exposes_counts_only():
    for tiers in client.get("/feedback/summary").json().values():
        assert set(tiers) <= {"helpful", "not_helpful"}


def test_recommendations_stay_inside_the_users_scope(conn):
    aaron = uid(conn, "aaron-veldra")
    r = client.get(f"/users/{aaron}/recommendations", params={"query": "eradication rate"})
    assert r.status_code == 200
    with conn.cursor() as cur:
        scope = get_allowed_scope(conn, aaron)
    for item in r.json():
        if item["asset_id"]:
            assert item["asset_id"] in scope.asset_ids


def test_recommendations_unknown_user_is_404():
    assert client.get("/users/nobody/recommendations").status_code == 404
