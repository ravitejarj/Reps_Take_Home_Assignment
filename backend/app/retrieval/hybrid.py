"""Step 2.5: hybrid retrieval = meaning search (Qdrant) + spelling-tolerant keyword search, fused with RRF.

Why hybrid: embeddings capture meaning but can rank a typo'd product name below near-ties ("Sentalink" for Sentilink),
and exact names, numbers and units matter in this data. The keyword side tolerates typos with fuzzy token matching and
weights rare words more (IDF). Both run ONLY over the user's in-scope chunks (the same Qdrant filter).
"""
import difflib
import math
import re
from dataclasses import dataclass, field

from app.db.permissions import Scope
from app.ingestion.brands import find_brands
from app.llm.embeddings import embed_query
from app.retrieval import store

STOP = set("""a an the and or of to in on at for from by with is are was were be been it its this that these those what which who
whom how when where why do does did can could should would i me my we our you your show tell give find about into than then
there here as if not no""".split())
FUZZY_MIN = 0.82
RRF_K = 60


def tokens(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", text.lower()) if t not in STOP and len(t) >= 3]


def _sim(a: str, b: str) -> float:
    if a == b:
        return 1.0
    if abs(len(a) - len(b)) > 2 or a[0] != b[0] or len(a) < 5:   # typos rarely change the first letter; skip short words
        return 0.0
    r = difflib.SequenceMatcher(None, a, b).ratio()
    return r if r >= FUZZY_MIN else 0.0


def lexical_rank(query: str, docs: list[tuple[str, str]]) -> list[tuple[str, float]]:
    """docs = [(id, text)]. Returns [(id, score)] best first, only docs with at least one (fuzzy) match."""
    q_tokens = list(dict.fromkeys(tokens(query)))
    doc_tokens = {i: set(tokens(t)) for i, t in docs}
    n = len(docs)
    sims = {i: {q: max((_sim(q, d) for d in dt), default=0.0) for q in q_tokens} for i, dt in doc_tokens.items()}
    idf = {q: math.log(1 + n / (1 + sum(1 for i in sims if sims[i][q] > 0))) for q in q_tokens}
    scored = [(i, sum(idf[q] * s for q, s in sims[i].items())) for i in sims]
    return sorted([x for x in scored if x[1] > 0], key=lambda x: -x[1])


def rrf(rankings: list[list[str]]) -> dict[str, float]:
    out: dict[str, float] = {}
    for ranking in rankings:
        for rank, i in enumerate(ranking):
            out[i] = out.get(i, 0.0) + 1.0 / (RRF_K + rank + 1)
    return out


@dataclass
class Hit:
    id: str
    payload: dict
    fused: float
    vector_score: float | None = None
    lexical_score: float | None = None
    brand_match: bool = False


@dataclass
class SearchInfo:
    query_brands: list = field(default_factory=list)
    query_shared_terms: list = field(default_factory=list)
    brands_in_results: list = field(default_factory=list)
    needs_brand_disambiguation: bool = False   # a shared term was asked about and results span several brands


def hybrid_search(qc, query: str, scope: Scope, limit: int = 5, pool: int = 10) -> tuple[list[Hit], SearchInfo]:
    if not scope.asset_ids:
        return [], SearchInfo()
    flt = store.scope_filter(scope)
    vec_hits = qc.query_points(store.COLLECTION, query=embed_query(query), query_filter=flt, limit=pool, with_payload=True).points
    in_scope, _ = qc.scroll(store.COLLECTION, scroll_filter=flt, limit=2000, with_payload=True)
    payloads = {str(p.id): p.payload for p in in_scope}
    docs = [(i, f"{p['title']} {p['text']}") for i, p in payloads.items()]
    lex = lexical_rank(query, docs)[:pool]

    fused = rrf([[str(h.id) for h in vec_hits], [i for i, _ in lex]])
    vscore = {str(h.id): h.score for h in vec_hits}
    lscore = dict(lex)

    q_brands, q_shared = find_brands(query, fuzzy=True)
    hits = [Hit(i, payloads[i], f, vscore.get(i), lscore.get(i), bool(q_brands and set(q_brands) & set(payloads[i].get("brands", []))))
            for i, f in fused.items()]
    # If the user named a brand, chunks about that brand come first; otherwise pure fused order.
    hits.sort(key=lambda h: (not h.brand_match if q_brands else False, -h.fused))
    hits = hits[:limit]

    seen = sorted({b for h in hits for b in h.payload.get("brands", [])})
    return hits, SearchInfo(q_brands, q_shared, seen, bool(q_shared and len(seen) > 1))
