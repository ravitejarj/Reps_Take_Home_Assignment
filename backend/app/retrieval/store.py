"""Qdrant access: collection setup, upsert, and filtered search.

The security-critical part is `search`: the filter is built from the user's allowed scope (computed from Postgres)
and applied inside Qdrant, so chunks outside the scope are never even scored.
"""
import os
from dataclasses import asdict

from qdrant_client import QdrantClient, models

import app.core.config  # noqa: F401  (loads .env)
from app.db.permissions import Scope
from app.ingestion.build_chunks import Chunk

COLLECTION = "chunks"
DIMENSIONS = int(os.environ.get("EMBED_DIMENSIONS", "3072"))
INDEXED_FIELDS = ["company_id", "asset_id", "source", "owner_user_id", "kind", "brands"]


def client() -> QdrantClient:
    return QdrantClient(url=os.environ.get("QDRANT_URL", "http://localhost:6333"))


def recreate_collection(qc: QdrantClient) -> None:
    if qc.collection_exists(COLLECTION):
        qc.delete_collection(COLLECTION)
    qc.create_collection(COLLECTION, vectors_config=models.VectorParams(size=DIMENSIONS, distance=models.Distance.COSINE))
    for field in INDEXED_FIELDS:   # payload indexes make filtered search fast
        qc.create_payload_index(COLLECTION, field, models.PayloadSchemaType.KEYWORD)


def upsert(qc: QdrantClient, chunks: list[Chunk], vectors: list[list[float]]) -> None:
    points = []
    for c, v in zip(chunks, vectors):
        payload = asdict(c)
        payload.pop("id")
        payload.pop("embed_text")
        points.append(models.PointStruct(id=c.id, vector=v, payload=payload))
    qc.upsert(COLLECTION, points=points, wait=True)


def scope_filter(scope: Scope) -> models.Filter:
    """Hard partition: same company AND an asset the user is allowed to see. Nothing else is searchable."""
    return models.Filter(must=[
        models.FieldCondition(key="company_id", match=models.MatchValue(value=scope.company_id)),
        models.FieldCondition(key="asset_id", match=models.MatchAny(any=sorted(scope.asset_ids))),
    ])


def search(qc: QdrantClient, vector: list[float], scope: Scope, limit: int = 5):
    if not scope.asset_ids:
        return []
    res = qc.query_points(COLLECTION, query=vector, query_filter=scope_filter(scope), limit=limit, with_payload=True)
    return res.points
