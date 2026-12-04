"""Run every case through the real pipeline and write evals/results.json (pass/fail + latency per stage).
Usage: python evals/run_cases.py [case_id ...]"""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from app.db.connection import connect  # noqa: E402
from app.pipeline.search import run_search  # noqa: E402
from app.retrieval import store  # noqa: E402

cases = json.loads((ROOT / "evals" / "cases.json").read_text(encoding="utf-8"))
only = set(sys.argv[1:])
qc, results = store.client(), []

with connect() as conn:
    for c in cases:
        if only and c["id"] not in only:
            continue
        row = conn.execute("SELECT id FROM users WHERE username = %s", (c["user"],)).fetchone()
        final, error = None, None
        t0 = time.perf_counter()
        for ev in run_search(conn, qc, row[0], c["q"]):
            if ev["type"] == "final":
                final = ev
            elif ev["type"] == "error":
                error = ev["message"]
        wall = round((time.perf_counter() - t0) * 1000)
        problems = []
        if final is None:
            problems.append(f"no final event ({error})")
        else:
            ans, labels = final["answer"], " | ".join(x["label"] for x in final["citations"])
            if final["tier"] not in c["tier"]:
                problems.append(f"tier {final['tier']} not in {c['tier']}")
            problems += [f"missing '{s}'" for s in c.get("contains", []) if s.lower() not in ans.lower()]
            if c.get("contains_any") and not any(s.lower() in ans.lower() for s in c["contains_any"]):
                problems.append(f"none of {c['contains_any']} in answer")
            problems += [f"forbidden '{s}' in answer" for s in c.get("not_contains", []) if s.lower() in ans.lower()]
            problems += [f"missing citation '{s}'" for s in c.get("cite", []) if s.lower() not in labels.lower()]
            problems += [f"forbidden citation '{s}'" for s in c.get("not_cite", []) if s.lower() in labels.lower()]
        results.append({"id": c["id"], "user": c["user"], "question": c["q"], "passed": not problems, "problems": problems,
                        "tier": final["tier"] if final else None, "answer": final["answer"] if final else None,
                        "citations": [x["label"] for x in final["citations"]] if final else [],
                        "timings": final["timings"] if final else None, "wall_ms": wall})
        mark = "PASS" if not problems else "FAIL"
        tm = final["timings"] if final else {}
        print(f"[{mark}] {c['id']:5} {c['user']:16} tier={results[-1]['tier']!s:12} first_token={tm.get('first_token_ms')} total={tm.get('total_ms')}  {c['q'][:52]}")
        for p in problems:
            print("        -", p)
        if problems and final:
            print("        answer:", final["answer"][:200].replace("\n", " "))

passed = sum(r["passed"] for r in results)
print(f"\n{passed}/{len(results)} passed")
if not only:
    (ROOT / "evals" / "results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
