"""Feedback loop: turn thumbs-down answers into draft eval cases for human review.

Usage: python scripts/feedback_to_cases.py
Reads `answer_feedback` rows where helpful = false and writes evals/candidates.json. A person then decides the expected tier and
text, and moves good ones into evals/cases.json. Nothing is added to the eval set automatically.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from app.db.connection import connect  # noqa: E402

with connect() as conn:
    try:
        rows = conn.execute(
            "SELECT f.id, u.username, f.query, f.tier, f.comment, f.citations FROM answer_feedback f JOIN users u ON u.id = f.user_id "
            "WHERE NOT f.helpful ORDER BY f.created_at").fetchall()
    except Exception:  # noqa: BLE001  (table does not exist: no feedback yet)
        rows = []
cands = [{"id": f"fb-{r[0]}", "user": r[1], "q": r[2], "tier": [r[3]], "note": r[4] or "", "was_cited": r[5],
          "todo": "Decide the correct tier and add contains/cite checks, then move into evals/cases.json"} for r in rows]
(ROOT / "evals" / "candidates.json").write_text(json.dumps(cands, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"{len(cands)} draft case(s) written to evals/candidates.json")
