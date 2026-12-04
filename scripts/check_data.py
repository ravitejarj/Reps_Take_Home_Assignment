"""Step 1.1: read-only integrity check of the take-home data.

Usage: python scripts/check_data.py
Checks that every ID reference between the CSV tables resolves, and that
company boundaries are consistent. Changes nothing.
"""
import csv
import json
from collections import Counter
from pathlib import Path

DB = Path(__file__).resolve().parent.parent / "data" / "database"
ASSETS = Path(__file__).resolve().parent.parent / "data" / "assets"
PREFIX = "BigSpring_takehome_data - "


def rows(name):
    with open(DB / f"{PREFIX}{name}.csv", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


companies = json.load(open(DB / f"{PREFIX}comapny.json", encoding="utf-8"))["companies"]
company_ids = {c["id"] for c in companies}
users = {r["id"]: r for r in rows("users")}
plays = {r["id"]: r for r in rows("play")}
assigns = rows("play_assignment")
reps = {r["id"]: r for r in rows("rep")}
assets = {r["id"]: r for r in rows("asset")}
subs = {r["id"]: r for r in rows("submission")}
fbs = rows("feedback")

problems = []


def check(label, bad):
    status = "OK  " if not bad else "FAIL"
    print(f"[{status}] {label}" + (f"  ({len(bad)} issues)" if bad else ""))
    for b in bad[:5]:
        print("       -", b)
    if bad:
        problems.append(label)


print("== Reference checks ==")
check("every user.company_id exists", [u["id"] for u in users.values() if u["company_id"] not in company_ids])
check("every play.company_id exists", [p["id"] for p in plays.values() if p["company_id"] not in company_ids])
check("every assignment -> real user", [a["id"] for a in assigns if a["user_id"] not in users])
check("every assignment -> real play", [a["id"] for a in assigns if a["play_id"] not in plays])
check("every rep -> real play", [r["id"] for r in reps.values() if r["play_id"] not in plays])
check("every rep.asset_id (if set) -> real asset", [r["id"] for r in reps.values() if r["asset_id"] and r["asset_id"] not in assets])
check("every submission -> real user", [s["id"] for s in subs.values() if s["user_id"] not in users])
check("every submission -> real rep", [s["id"] for s in subs.values() if s["rep_id"] not in reps])
check("every submission -> real asset", [s["id"] for s in subs.values() if s["asset_id"] not in assets])
check("every feedback -> real submission", [f["id"] for f in fbs if f["submission_id"] not in subs])

print("\n== Company-boundary checks (cross-tenant leaks) ==")
check("assignment: user and play in same company",
      [a["id"] for a in assigns if a["user_id"] in users and a["play_id"] in plays
       and users[a["user_id"]]["company_id"] != plays[a["play_id"]]["company_id"]])
check("rep.company_id == its play's company",
      [r["id"] for r in reps.values() if r["play_id"] in plays and r["company_id"] != plays[r["play_id"]]["company_id"]])
check("rep's asset in same company as the rep",
      [r["id"] for r in reps.values() if r["asset_id"] in assets and assets[r["asset_id"]]["company_id"] != r["company_id"]])
check("submission.company_id == user's company",
      [s["id"] for s in subs.values() if s["user_id"] in users and s["company_id"] != users[s["user_id"]]["company_id"]])
check("submission's rep in same company",
      [s["id"] for s in subs.values() if s["rep_id"] in reps and reps[s["rep_id"]]["company_id"] != s["company_id"]])
check("submission's asset in same company",
      [s["id"] for s in subs.values() if s["asset_id"] in assets and assets[s["asset_id"]]["company_id"] != s["company_id"]])
check("feedback.company_id == its submission's company",
      [f["id"] for f in fbs if f["submission_id"] in subs and subs[f["submission_id"]]["company_id"] != f["company_id"]])

print("\n== Things to decide (informational) ==")
inactive_users = {u for u, r in users.items() if r["is_active"].upper() != "TRUE"}
inactive_plays = {p for p, r in plays.items() if r["is_active"].upper() != "TRUE"}
print(f"inactive users: {len(inactive_users)}  inactive plays: {len(inactive_plays)}")
print("assignments held by inactive users:", sum(a["user_id"] in inactive_users for a in assigns))
print("assignments to inactive plays:     ", sum(a["play_id"] in inactive_plays for a in assigns))
print("submissions by inactive users:     ", sum(s["user_id"] in inactive_users for s in subs.values()))
print("plays with no assignments:         ", sorted(set(plays) - {a["play_id"] for a in assigns}))
print("plays with no reps:                ", sorted(set(plays) - {r["play_id"] for r in reps.values()}))
used = {r["asset_id"] for r in reps.values() if r["asset_id"]} | {s["asset_id"] for s in subs.values()}
unused = sorted(set(assets) - used)
print(f"assets used by no rep or submission: {len(unused)} {unused[:10]}")
dup = [k for k, v in Counter((a["user_id"], a["play_id"]) for a in assigns).items() if v > 1]
print("duplicate (user, play) assignments:", dup[:5] or "none")
print("assignment statuses:", dict(Counter(a["status"] for a in assigns)))
print("users with no assignment:", sum(1 for u in users if u not in {a["user_id"] for a in assigns}))
print("submissions per feedback (feedbacks per submission >1):",
      [k for k, v in Counter(f["submission_id"] for f in fbs).items() if v > 1] or "none")

print("\n== Asset file checks ==")
missing = [a["file_name"] for a in assets.values() if not (ASSETS / a["file_name"]).exists()]
extra = sorted({p.name for p in ASSETS.glob("*.json")} - {a["file_name"] for a in assets.values()})
check("every asset.file_name exists in data/assets", missing)
print("JSON files not listed in asset table:", extra or "none")

print("\nSUMMARY:", "all structural checks passed" if not problems else f"{len(problems)} check(s) failed")
