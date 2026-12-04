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
from app.llm.prompts import PROMPT_VERSION  # noqa: E402
from app.pipeline.search import run_search  # noqa: E402
from app.retrieval import store  # noqa: E402

cases = json.loads((ROOT / "evals" / "cases.json").read_text(encoding="utf-8"))
args = sys.argv[1:]
label = args[args.index("--label") + 1] if "--label" in args else PROMPT_VERSION
only = {a for i, a in enumerate(args) if a != "--label" and (i == 0 or args[i - 1] != "--label")}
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
                        "timings": final["timings"] if final else None, "tokens": final.get("tokens") if final else None, "wall_ms": wall,
                        "expected_tier": c["tier"]})
        mark = "PASS" if not problems else "FAIL"
        tm = final["timings"] if final else {}
        print(f"[{mark}] {c['id']:5} {c['user']:16} tier={results[-1]['tier']!s:12} first_token={tm.get('first_token_ms')} total={tm.get('total_ms')}  {c['q'][:52]}")
        for p in problems:
            print("        -", p)
        if problems and final:
            print("        answer:", final["answer"][:200].replace("\n", " "))

def pct(sorted_vals, p):
    return sorted_vals[min(len(sorted_vals) - 1, round(p * (len(sorted_vals) - 1)))] if sorted_vals else None


def build_metrics(results):
    """Quality metrics over a run: routing, citations, leaks, refusals, latency and tokens."""
    tiers = ["grounded", "general", "no_results", "out_of_scope"]
    routing = {}
    for t in tiers:
        tp = sum(1 for r in results if r["tier"] == t and t in r["expected_tier"])
        predicted = sum(1 for r in results if r["tier"] == t)
        expected = sum(1 for r in results if t in r["expected_tier"])
        routing[t] = {"precision": round(tp / predicted, 2) if predicted else None, "recall": round(tp / expected, 2) if expected else None, "cases": expected}
    cite_cases = [c for c in cases if c.get("cite") and c["id"] in {r["id"] for r in results}]
    by_id = {r["id"]: r for r in results}
    cite_ok = sum(1 for c in cite_cases if not any("missing citation" in p for p in by_id[c["id"]]["problems"]))
    leak_cases = [c for c in cases if (c.get("not_cite") or c.get("not_contains")) and c["id"] in by_id]
    leaks = sum(1 for c in leak_cases if any(p.startswith("forbidden") for p in by_id[c["id"]]["problems"]))
    refusal = [r for r in results if set(r["expected_tier"]) <= {"no_results", "out_of_scope"}]
    totals = sorted(r["timings"]["total_ms"] for r in results if r["timings"])
    tin = sum((r["tokens"] or {}).get("total_input", 0) for r in results)
    tout = sum((r["tokens"] or {}).get("total_output", 0) for r in results)
    return {
        "prompt_version": label, "cases": len(results), "passed": sum(r["passed"] for r in results),
        "routing": routing,
        "citation_correctness": {"cases": len(cite_cases), "rate": round(cite_ok / len(cite_cases), 2) if cite_cases else None},
        "leak_rate": {"checked": len(leak_cases), "leaks": leaks, "rate": round(leaks / len(leak_cases), 2) if leak_cases else 0.0},
        "refusal_correctness": {"cases": len(refusal), "rate": round(sum(r["passed"] for r in refusal) / len(refusal), 2) if refusal else None},
        "latency_ms": {"p50": pct(totals, 0.5), "p95": pct(totals, 0.95)},
        "tokens": {"input": tin, "output": tout, "avg_per_question": round((tin + tout) / len(results)) if results else 0},
    }


passed = sum(r["passed"] for r in results)
print(f"\n{passed}/{len(results)} passed")
if not only:
    m = build_metrics(results)
    (ROOT / "evals" / "results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    (ROOT / "evals" / "metrics.json").write_text(json.dumps(m, indent=2), encoding="utf-8")
    runs = ROOT / "evals" / "runs"
    runs.mkdir(exist_ok=True)
    (runs / f"{label}.json").write_text(json.dumps({"metrics": m, "results": results}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"metrics: leak rate {m['leak_rate']['rate']}, citation correctness {m['citation_correctness']['rate']}, "
          f"refusal correctness {m['refusal_correctness']['rate']}, p50 {m['latency_ms']['p50']} ms, p95 {m['latency_ms']['p95']} ms, "
          f"tokens {m['tokens']['input']} in / {m['tokens']['output']} out  -> saved evals/metrics.json and evals/runs/{label}.json")
