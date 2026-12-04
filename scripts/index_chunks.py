"""Step 2.4: chunk everything, embed with Gemini, store in Qdrant. Safe to re-run (recreates the collection)."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from app.db.connection import connect  # noqa: E402
from app.ingestion.build_chunks import build_all_chunks  # noqa: E402
from app.llm.embeddings import embed_texts  # noqa: E402
from app.retrieval import store  # noqa: E402

with connect() as conn:
    chunks, skipped = build_all_chunks(conn)
print(f"{len(chunks)} chunks ready ({len(skipped)} assets skipped)")

new_only = "--new-only" in sys.argv   # embed just the chunks Qdrant does not have yet (saves Gemini quota and time)
qc = store.client()
if new_only and qc.collection_exists(store.COLLECTION):
    have = {str(p.id) for p in qc.scroll(store.COLLECTION, limit=10000, with_payload=False)[0]}
    chunks = [c for c in chunks if c.id not in have]
    print(f"--new-only: {len(chunks)} chunks are not in Qdrant yet")
    if not chunks:
        sys.exit(0)
else:
    new_only = False

t = time.time()
vectors = embed_texts([c.embed_text for c in chunks])
print(f"embedded in {time.time() - t:.1f}s, dimensions={len(vectors[0])}")
assert len(vectors) == len(chunks)

if not new_only:
    store.recreate_collection(qc)
store.upsert(qc, chunks, vectors)
print("stored points in Qdrant:", qc.count(store.COLLECTION, exact=True).count)
