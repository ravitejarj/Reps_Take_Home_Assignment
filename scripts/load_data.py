"""Step 1.3: validate the CSV/JSON data and load it into Postgres.

Usage (Postgres must be running):  python scripts/load_data.py
Reset-and-load: re-creates the schema, so it is safe to run repeatedly.
Valid rows go to the live tables. Invalid rows go to `rejected_rows` with a reason. Nothing is silently dropped.
"""
import csv
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.db.connection import connect  # noqa: E402

DB = ROOT / "data" / "database"
PREFIX = "BigSpring_takehome_data - "
STATUS_MAP = {"in-progress": "in_progress", "in_progress": "in_progress", "assigned": "assigned", "completed": "completed"}


def read_csv(name):
    with open(DB / f"{PREFIX}{name}.csv", encoding="utf-8-sig", newline="") as f:
        return [{k: (v.strip() or None) for k, v in row.items()} for row in csv.DictReader(f)]


def to_bool(v):
    return str(v).strip().upper() == "TRUE"


class Loader:
    def __init__(self, conn):
        self.conn = conn
        self.loaded = Counter()
        self.rejected = Counter()
        self.reasons = Counter()

    def reject(self, table, row, reason, category):
        self.rejected[table] += 1
        self.reasons[(category, reason)] += 1
        self.conn.execute(
            "INSERT INTO rejected_rows (source_table, row_id, reason, category, raw) VALUES (%s,%s,%s,%s,%s)",
            (table, row.get("id"), reason, category, json.dumps(row)),
        )

    def insert(self, table, cols, values):
        self.conn.execute(
            f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))})", values
        )
        self.loaded[table] += 1


def main():
    with connect() as conn:
        conn.execute((ROOT / "backend" / "app" / "db" / "schema.sql").read_text(encoding="utf-8"))
        L = Loader(conn)

        companies = json.load(open(DB / f"{PREFIX}comapny.json", encoding="utf-8"))["companies"]
        company_ids = set()
        for c in companies:
            L.insert("companies", ["id", "name", "description"], (c["id"], c["name"], c.get("description")))
            company_ids.add(c["id"])

        users = {}
        for r in read_csv("users"):
            if r["company_id"] not in company_ids:
                L.reject("users", r, f"unknown company {r['company_id']}", "missing_reference")
                continue
            L.insert("users", ["id", "username", "display_name", "role", "segment", "created_at", "is_active", "company_id"],
                     (r["id"], r["username"], r["display_name"], r["role"], r["segment"], r["created_at"], to_bool(r["is_active"]), r["company_id"]))
            users[r["id"]] = r

        plays = {}
        for r in read_csv("play"):
            if r["company_id"] not in company_ids:
                L.reject("plays", r, f"unknown company {r['company_id']}", "missing_reference")
                continue
            L.insert("plays", ["id", "company_id", "title", "description", "created_at", "is_active"],
                     (r["id"], r["company_id"], r["title"], r["description"], r["created_at"], to_bool(r["is_active"])))
            plays[r["id"]] = r

        assets = {}
        for r in read_csv("asset"):
            if r["company_id"] not in company_ids:
                L.reject("assets", r, f"unknown company {r['company_id']}", "missing_reference")
                continue
            L.insert("assets", ["id", "type", "file_name", "created_at", "company_id"],
                     (r["id"], r["type"], r["file_name"], r["created_at"], r["company_id"]))
            assets[r["id"]] = r

        reps = {}
        for r in read_csv("rep"):
            p = plays.get(r["play_id"])
            if p is None:
                L.reject("reps", r, f"play {r['play_id']} does not exist", "missing_reference")
                continue
            if p["company_id"] != r["company_id"]:
                L.reject("reps", r, "rep company differs from its play's company", "cross_tenant")
                continue
            if r["asset_id"]:
                a = assets.get(r["asset_id"])
                if a is None:
                    L.reject("reps", r, f"asset {r['asset_id']} does not exist", "missing_reference")
                    continue
                if a["company_id"] != r["company_id"]:
                    L.reject("reps", r, "asset belongs to another company", "cross_tenant")
                    continue
            L.insert("reps", ["id", "prompt_text", "prompt_title", "prompt_type", "play_id", "company_id", "asset_id", "created_at"],
                     (r["id"], r["prompt_text"], r["prompt_title"], r["prompt_type"], r["play_id"], r["company_id"], r["asset_id"], r["created_at"]))
            reps[r["id"]] = r

        seen_pairs = set()
        for r in read_csv("play_assignment"):
            u, p = users.get(r["user_id"]), plays.get(r["play_id"])
            if u is None:
                L.reject("play_assignments", r, f"user {r['user_id']} does not exist", "missing_reference")
                continue
            if p is None:
                L.reject("play_assignments", r, f"play {r['play_id']} does not exist", "missing_reference")
                continue
            if u["company_id"] != p["company_id"]:
                L.reject("play_assignments", r, f"user in {u['company_id']} assigned play of {p['company_id']}", "cross_tenant")
                continue
            if (r["user_id"], r["play_id"]) in seen_pairs:
                L.reject("play_assignments", r, "duplicate (user, play)", "duplicate")
                continue
            seen_pairs.add((r["user_id"], r["play_id"]))
            L.insert("play_assignments", ["id", "user_id", "play_id", "company_id", "assigned_date", "status", "completed_at"],
                     (r["id"], r["user_id"], r["play_id"], p["company_id"], r["assigned_date"], STATUS_MAP[r["status"]], r["completed_at"]))

        subs = {}
        for r in read_csv("submission"):
            u, rep, a = users.get(r["user_id"]), reps.get(r["rep_id"]), assets.get(r["asset_id"])
            if u is None:
                L.reject("submissions", r, f"user {r['user_id']} does not exist", "missing_reference")
                continue
            if rep is None:
                L.reject("submissions", r, f"rep {r['rep_id']} does not exist", "missing_reference")
                continue
            if a is None:
                L.reject("submissions", r, f"asset {r['asset_id']} does not exist", "missing_reference")
                continue
            if not (u["company_id"] == rep["company_id"] == a["company_id"] == r["company_id"]):
                L.reject("submissions", r, "company mismatch between user, rep, asset", "cross_tenant")
                continue
            L.insert("submissions", ["id", "user_id", "rep_id", "submitted_at", "submission_type", "asset_id", "company_id"],
                     (r["id"], r["user_id"], r["rep_id"], r["submitted_at"], r["submission_type"], r["asset_id"], r["company_id"]))
            subs[r["id"]] = r

        for r in read_csv("feedback"):
            s = subs.get(r["submission_id"])
            if s is None:
                L.reject("feedback", r, f"submission {r['submission_id']} does not exist (or was rejected)", "missing_reference")
                continue
            if s["company_id"] != r["company_id"]:
                L.reject("feedback", r, "feedback company differs from its submission's company", "cross_tenant")
                continue
            L.insert("feedback", ["id", "submission_id", "company_id", "score", "text", "created_at"],
                     (r["id"], r["submission_id"], r["company_id"], int(r["score"]) if r["score"] else None, r["text"], r["created_at"]))

        conn.commit()

    print("== Loaded ==")
    for t in ["companies", "users", "plays", "assets", "reps", "play_assignments", "submissions", "feedback"]:
        print(f"  {t:18} loaded {L.loaded[t]:4}   rejected {L.rejected[t]:3}")
    print("== Rejected, by reason ==")
    for (cat, reason), n in sorted(L.reasons.items()):
        print(f"  [{cat}] {reason}  x{n}")


if __name__ == "__main__":
    main()
