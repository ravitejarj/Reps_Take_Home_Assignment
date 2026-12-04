"""Step 1.4: who may search what.

Access is recomputed from the database on every call (nothing is cached or trusted from the request).
Every hop re-checks the company, even though the schema already enforces it, so access never depends
on the loader having been right (defense in depth).
"""
from dataclasses import dataclass, field

import psycopg


@dataclass(frozen=True)
class Scope:
    user_id: str
    company_id: str
    play_ids: frozenset = field(default_factory=frozenset)
    knowledge_asset_ids: frozenset = field(default_factory=frozenset)   # from watch reps of assigned plays
    submission_ids: frozenset = field(default_factory=frozenset)        # the user's OWN submissions
    submission_asset_ids: frozenset = field(default_factory=frozenset)  # transcripts of those submissions
    feedback_ids: frozenset = field(default_factory=frozenset)          # coach feedback on those submissions

    @property
    def asset_ids(self) -> frozenset:
        return self.knowledge_asset_ids | self.submission_asset_ids

    @property
    def is_empty(self) -> bool:
        return not (self.play_ids or self.submission_ids)


def get_allowed_scope(conn: psycopg.Connection, user_id: str) -> Scope | None:
    """Return the user's searchable scope, or None if the user does not exist or is inactive."""
    with conn.cursor() as cur:
        cur.execute("SELECT company_id FROM users WHERE id = %s AND is_active", (user_id,))
        row = cur.fetchone()
        if row is None:
            return None
        company_id = row[0]

        cur.execute(
            """
            SELECT p.id
            FROM play_assignments a
            JOIN plays p ON p.id = a.play_id
            WHERE a.user_id = %s
              AND p.is_active
              AND p.company_id = %s
              AND a.company_id = %s
            """,
            (user_id, company_id, company_id),
        )
        play_ids = frozenset(r[0] for r in cur.fetchall())

        cur.execute(
            """
            SELECT DISTINCT r.asset_id
            FROM reps r
            JOIN assets x ON x.id = r.asset_id
            WHERE r.play_id = ANY(%s)
              AND r.prompt_type = 'watch'
              AND r.company_id = %s
              AND x.company_id = %s
            """,
            (list(play_ids), company_id, company_id),
        )
        knowledge_assets = frozenset(r[0] for r in cur.fetchall())

        cur.execute(
            "SELECT id, asset_id FROM submissions WHERE user_id = %s AND company_id = %s",
            (user_id, company_id),
        )
        subs = cur.fetchall()
        submission_ids = frozenset(r[0] for r in subs)
        submission_assets = frozenset(r[1] for r in subs)

        cur.execute(
            "SELECT id FROM feedback WHERE submission_id = ANY(%s) AND company_id = %s",
            (list(submission_ids), company_id),
        )
        feedback_ids = frozenset(r[0] for r in cur.fetchall())

    return Scope(user_id, company_id, play_ids, knowledge_assets, submission_ids, submission_assets, feedback_ids)
