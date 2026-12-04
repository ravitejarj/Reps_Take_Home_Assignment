"""API tests that need Postgres and Qdrant but no LLM. Access rules are re-checked at the HTTP layer."""
import json

import pytest
from fastapi.testclient import TestClient

from app.api.routes import _sse
from app.main import app

client = TestClient(app)


def uid(conn, username):
    return conn.execute("SELECT id FROM users WHERE username = %s", (username,)).fetchone()[0]


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["qdrant_points"] > 0


def test_companies_lists_all_five():
    names = {c["name"] for c in client.get("/companies").json()}
    assert names == {"Veldra Therapeutics", "Aetheris Pharma", "Kyberon Cloud", "Sentivue AI", "Hexaloom Nanoworks"}


def test_company_users_are_active_only_with_access_first(conn):
    users = client.get("/companies/comp-veldra-001/users").json()
    usernames = [u["username"] for u in users]
    assert "aaron-veldra" in usernames
    inactive = {r[0] for r in conn.execute("SELECT username FROM users WHERE NOT is_active")}
    assert not inactive & set(usernames)
    flags = [u["has_access"] for u in users]
    assert flags == sorted(flags, reverse=True)           # users with content come first


def test_unknown_company_is_404():
    assert client.get("/companies/nope/users").status_code == 404


def test_search_rejects_unknown_user_and_empty_query():
    assert client.post("/search", json={"user_id": "nope", "query": "hi"}).status_code == 404
    assert client.post("/search", json={"user_id": "a1b2-401", "query": ""}).status_code == 422


def test_suggestions_include_guardrail_demos(conn):
    items = client.get(f"/users/{uid(conn, 'aaron-veldra')}/suggestions").json()
    kinds = {i["kind"] for i in items}
    assert {"knowledge", "history", "general", "proprietary", "out_of_scope"} <= kinds
    assert client.get("/users/nope/suggestions").status_code == 404


def test_profile_lists_exactly_the_users_scope(conn):
    p = client.get(f"/users/{uid(conn, 'aaron-veldra')}/profile").json()
    assert p["company"]["id"] == "comp-veldra-001"
    assert [x["title"] for x in p["plays"]] == ["Amproxin: Antibiotic Excellence"]
    assert {r["type"] for r in p["plays"][0]["reps"]} == {"watch", "practice"}
    assert len(p["submissions"]) == 1 and p["submissions"][0]["score"] is not None
    assert client.get("/users/nope/profile").status_code == 404


def test_pdf_served_only_inside_scope(conn):
    aaron = uid(conn, "aaron-veldra")
    ok = client.get(f"/assets/ast-vel-001/file", params={"user_id": aaron})
    assert ok.status_code == 200 and ok.headers["content-type"] == "application/pdf"
    # another company's PDF, an unassigned play's PDF in the same company, and an unknown asset all look identical: 404
    for asset in ("ast-kyb-001", "ast-vel-003", "ast-does-not-exist"):
        assert client.get(f"/assets/{asset}/file", params={"user_id": aaron}).status_code == 404


def test_thumbnail_served_only_to_assigned_users(conn):
    owner = conn.execute(
        "SELECT a.user_id FROM play_assignments a JOIN reps r ON r.play_id = a.play_id WHERE r.asset_id = 'ast-hex-002' LIMIT 1").fetchone()[0]
    assert client.get("/assets/ast-hex-002/thumbnail", params={"user_id": owner}).status_code == 200
    outsider = uid(conn, "aaron-veldra")
    assert client.get("/assets/ast-hex-002/thumbnail", params={"user_id": outsider}).status_code == 404


def test_unknown_or_ghost_user_cannot_fetch_files():
    assert client.get("/assets/ast-vel-001/file", params={"user_id": "j0i9-305"}).status_code == 404


def test_sse_framing():
    s = _sse({"type": "token", "text": "héllo"})
    assert s.startswith("event: token\ndata: ") and s.endswith("\n\n")
    assert json.loads(s.split("data: ", 1)[1])["text"] == "héllo"
