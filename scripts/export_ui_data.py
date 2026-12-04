"""Copy the latest real evaluation run (evals/results.json) into the walkthrough app's data folder, with a latency summary.
Usage: python scripts/export_ui_data.py   (re-run after `python evals/run_cases.py`)"""
import json
import statistics as st
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
results = json.loads((ROOT / "evals" / "results.json").read_text(encoding="utf-8"))


def stat(values):
    values = [v for v in values if v is not None]
    if not values:
        return None
    s = sorted(values)
    return {"n": len(s), "median": int(st.median(s)), "p90": s[min(len(s) - 1, int(0.9 * (len(s) - 1) + 0.5))], "min": s[0], "max": s[-1]}


def timing(key, rows=results):
    return stat([r["timings"].get(key) for r in rows if r.get("timings")])


by_tier = {}
for tier in ("grounded", "general", "no_results", "out_of_scope"):
    rows = [r for r in results if r["tier"] == tier]
    by_tier[tier] = {"cases": len(rows), "total_ms": timing("total_ms", rows), "first_token_ms": timing("first_token_ms", rows)}

out = {
    "passed": sum(r["passed"] for r in results), "total": len(results),
    "latency": {"stages": {k: timing(k) for k in ("scope_ms", "router_ms", "retrieval_ms", "route_and_retrieve_wall_ms", "answer_ms", "first_token_ms", "total_ms")},
                "by_tier": by_tier,
                "note": "Real runs against the Gemini free tier. Variance is mostly the API: the same call took 0.6 s to 13 s."},
    "cases": [{k: r[k] for k in ("id", "user", "question", "passed", "problems", "tier", "answer", "citations", "timings")} for r in results],
}
dest = ROOT / "frontend" / "src" / "lib" / "test-results.json"
dest.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"wrote {dest.relative_to(ROOT)}: {out['passed']}/{out['total']} passed; total_ms median {out['latency']['stages']['total_ms']['median']}")

metrics = ROOT / "evals" / "metrics.json"
if metrics.exists():
    (ROOT / "frontend" / "src" / "lib" / "eval-metrics.json").write_text(metrics.read_text(encoding="utf-8"), encoding="utf-8")
    print("wrote frontend/src/lib/eval-metrics.json")
