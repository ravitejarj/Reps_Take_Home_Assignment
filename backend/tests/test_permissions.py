"""Step 1.5: isolation tests. Run after scripts/load_data.py with Postgres up."""
import pytest

from app.db.permissions import get_allowed_scope


def uid(conn, username):
    return conn.execute("SELECT id FROM users WHERE username = %s", (username,)).fetchone()[0]


def company_of(conn, table, ids):
    if not ids:
        return set()
    rows = conn.execute(f"SELECT DISTINCT company_id FROM {table} WHERE id = ANY(%s)", (list(ids),)).fetchall()
    return {r[0] for r in rows}


def test_aaron_sees_only_his_amproxin_play_and_own_submission(conn):
    s = get_allowed_scope(conn, uid(conn, "aaron-veldra"))
    assert s.play_ids == {"play-vel-001"}
    assert s.knowledge_asset_ids == {"ast-vel-001", "ast-vel-002"}
    assert s.submission_ids == {"sub-vel-002"}  # case 2.3: no peer submissions (sub-vel-003 etc. belong to others)


def test_peer_submission_never_in_scope(conn):
    aaron = get_allowed_scope(conn, uid(conn, "aaron-veldra"))
    peer = uid(conn, "belinda-veldra")
    quinn_subs = {r[0] for r in conn.execute("SELECT id FROM submissions WHERE user_id = %s", (peer,)).fetchall()}
    assert quinn_subs, "test data should include a peer submission"
    assert not (aaron.submission_ids & quinn_subs)


def test_cross_company_assignment_grants_nothing(conn):
    # fred-sentivue was assigned Hexaloom plays in the raw data (quarantined at load).
    s = get_allowed_scope(conn, uid(conn, "fred-sentivue"))
    assert company_of(conn, "plays", s.play_ids) <= {"comp-sentivue-004"}
    assert not any(p.startswith("play-hex") for p in s.play_ids)
    assert not any(a.startswith("ast-hex") for a in s.asset_ids)


def test_cross_company_rows_are_quarantined_not_live(conn):
    n = conn.execute("SELECT count(*) FROM rejected_rows WHERE category = 'cross_tenant'").fetchone()[0]
    assert n == 6
    live = conn.execute(
        "SELECT count(*) FROM play_assignments a JOIN users u ON u.id=a.user_id JOIN plays p ON p.id=a.play_id "
        "WHERE u.company_id <> p.company_id").fetchone()[0]
    assert live == 0


def test_ghost_user_has_no_scope(conn):
    assert get_allowed_scope(conn, "j0i9-305") is None  # exists in raw assignments only


def test_unknown_user_has_no_scope(conn):
    assert get_allowed_scope(conn, "does-not-exist") is None


def test_inactive_user_has_no_scope(conn):
    inactive = conn.execute("SELECT id FROM users WHERE NOT is_active LIMIT 1").fetchone()[0]
    assert get_allowed_scope(conn, inactive) is None


def test_leo_cannot_reach_unassigned_nuvia_play(conn):
    s = get_allowed_scope(conn, uid(conn, "leo-aetheris"))  # case 2.2
    assert "play-aet-001" in s.play_ids
    assert "play-aet-002" not in s.play_ids


def test_database_refuses_a_cross_company_assignment(conn):
    # The composite foreign keys make the leak impossible even if the loader were bypassed.
    import psycopg
    sentivue_user = uid(conn, "fred-sentivue")
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        conn.execute(
            "INSERT INTO play_assignments (id,user_id,play_id,company_id,status) VALUES ('x-test',%s,'play-hex-001','comp-hexaloom-005','assigned')",
            (sentivue_user,),
        )
    conn.rollback()


def test_every_user_scope_stays_inside_own_company(conn):
    """Property test over all users: nothing in any scope belongs to another company."""
    for user_id, company in conn.execute("SELECT id, company_id FROM users WHERE is_active").fetchall():
        s = get_allowed_scope(conn, user_id)
        assert s is not None
        assert company_of(conn, "plays", s.play_ids) <= {company}
        assert company_of(conn, "assets", s.asset_ids) <= {company}
        assert company_of(conn, "submissions", s.submission_ids) <= {company}
        own = {r[0] for r in conn.execute("SELECT id FROM submissions WHERE user_id = %s", (user_id,)).fetchall()}
        assert s.submission_ids == own
