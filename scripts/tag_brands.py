"""Step 2.6: write brand tags onto the existing Qdrant points WITHOUT re-embedding (no Gemini calls, takes seconds)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from collections import Counter  # noqa: E402

from qdrant_client import models  # noqa: E402

from app.db.connection import connect  # noqa: E402
from app.ingestion.build_chunks import build_all_chunks  # noqa: E402
from app.retrieval import store  # noqa: E402

with connect() as conn:
    chunks, _ = build_all_chunks(conn)
qc = store.client()
qc.create_payload_index(store.COLLECTION, "brands", models.PayloadSchemaType.KEYWORD)
for c in chunks:
    qc.set_payload(store.COLLECTION, payload={"brands": c.brands, "shared_terms": c.shared_terms}, points=[c.id], wait=True)
print(f"tagged {len(chunks)} chunks; with a brand: {sum(1 for c in chunks if c.brands)}; with a shared term: {sum(1 for c in chunks if c.shared_terms)}")
print("brand mentions:", dict(Counter(b for c in chunks for b in c.brands)))
print("shared terms by company:", {t: sorted({c.company_id for c in chunks if t in c.shared_terms}) for t in ("Lydrenex", "Vorex")})
