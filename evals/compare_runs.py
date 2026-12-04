"""Compare two eval runs (prompt refinement): python evals/compare_runs.py v1 v2
Runs are saved by `python evals/run_cases.py --label NAME` into evals/runs/NAME.json. Ship a prompt change only if pass rate,
leak rate and refusal correctness do not get worse, and latency and tokens are acceptable."""
import json
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
RUNS = Path(__file__).resolve().parent / "runs"
a_name, b_name = sys.argv[1], sys.argv[2]
a, b = (json.loads((RUNS / f"{n}.json").read_text(encoding="utf-8")) for n in (a_name, b_name))
ma, mb = a["metrics"], b["metrics"]


def row(label, x, y):
    print(f"{label:28} {str(x):>12} {str(y):>12}")


print(f"{'':28} {a_name:>12} {b_name:>12}")
row("passed", f"{ma['passed']}/{ma['cases']}", f"{mb['passed']}/{mb['cases']}")
row("leak rate (must be 0)", ma["leak_rate"]["rate"], mb["leak_rate"]["rate"])
row("citation correctness", ma["citation_correctness"]["rate"], mb["citation_correctness"]["rate"])
row("refusal correctness", ma["refusal_correctness"]["rate"], mb["refusal_correctness"]["rate"])
row("latency p50 (ms)", ma["latency_ms"]["p50"], mb["latency_ms"]["p50"])
row("latency p95 (ms)", ma["latency_ms"]["p95"], mb["latency_ms"]["p95"])
row("tokens per question", ma["tokens"]["avg_per_question"], mb["tokens"]["avg_per_question"])
changed = [(x["id"], x["passed"], y["passed"]) for x, y in zip(a["results"], b["results"]) if x["passed"] != y["passed"]]
print("\ncases whose result changed:", changed or "none")
