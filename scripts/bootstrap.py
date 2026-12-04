"""Container start-up: make sure Postgres and Qdrant are filled, then hand over to the API.

Idempotent. Postgres: load the CSV data only if the tables are empty. Qdrant: index only if the collection is
missing or empty. A second `docker compose up` therefore starts in seconds and never re-embeds.
"""
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from app.db.connection import connect  # noqa: E402
from app.retrieval import store  # noqa: E402


def wait(what, fn, tries=60):
    for _ in range(tries):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001  (any connection error: just wait)
            last = e
            time.sleep(2)
    sys.exit(f"{what} did not become ready: {last}")


def users_loaded() -> bool:
    with connect() as conn:
        try:
            return conn.execute("SELECT count(*) FROM users").fetchone()[0] > 0
        except Exception:  # noqa: BLE001  (table does not exist yet)
            return False


def points() -> int:
    qc = store.client()
    return qc.count(store.COLLECTION, exact=True).count if qc.collection_exists(store.COLLECTION) else 0


def run(script: str, *args: str) -> None:
    subprocess.run([sys.executable, str(ROOT / "scripts" / script), *args], check=True)


wait("Postgres", lambda: connect().close())
wait("Qdrant", points)
if users_loaded():
    print("bootstrap: Postgres already loaded")
else:
    print("bootstrap: loading data into Postgres")
    run("load_data.py")
if points() > 0:
    print(f"bootstrap: Qdrant already has {points()} points")
else:
    print("bootstrap: indexing chunks (first run only; the Gemini free tier makes this take a few minutes)")
    run("index_chunks.py")
print("bootstrap: ready")
