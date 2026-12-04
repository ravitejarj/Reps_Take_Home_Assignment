"""Ask as a user:  python scripts/ask.py <username> "<question>"   (prints the streamed events like the UI would see them)"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from app.db.connection import connect  # noqa: E402
from app.pipeline.search import run_search  # noqa: E402
from app.retrieval import store  # noqa: E402

username, question = sys.argv[1], sys.argv[2]
qc = store.client()
with connect() as conn:
    row = conn.execute("SELECT id FROM users WHERE username = %s", (username,)).fetchone()
    if not row:
        sys.exit(f"unknown user {username}")
    print(f"[{username}] {question}")
    t0 = time.perf_counter()
    for ev in run_search(conn, qc, row[0], question):
        k = ev["type"]
        if k == "trace":
            print(f"  · {ev['title']}: {ev['detail']}" + (f" ({ev['ms']} ms)" if ev.get("ms") is not None else ""))
        elif k == "tier":
            print(f"  = tier: {ev['tier']}\n  > ", end="", flush=True)
        elif k == "token":
            print(ev["text"], end="", flush=True)
        elif k == "citations":
            print("\n  sources:", *[f"{c['marker']}={c['label']}" for c in ev["items"]], sep="\n    ")
        elif k == "final":
            print(f"\n  timings: {ev['timings']}")
        elif k == "error":
            print("  ERROR:", ev["message"])
