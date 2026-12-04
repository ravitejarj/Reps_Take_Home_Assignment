"""Try a scoped search:  python scripts/search_demo.py <username> "<query>"
Shows what the permission filter lets through. This is retrieval only (no LLM answer yet)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from app.db.connection import connect  # noqa: E402
from app.db.permissions import get_allowed_scope  # noqa: E402
from app.retrieval import store  # noqa: E402
from app.retrieval.hybrid import hybrid_search  # noqa: E402

username, query = sys.argv[1], sys.argv[2]
with connect() as conn:
    row = conn.execute("SELECT id FROM users WHERE username = %s", (username,)).fetchone()
    scope = get_allowed_scope(conn, row[0]) if row else None
if scope is None:
    sys.exit(f"{username}: unknown or inactive user -> no scope")

print(f"user={username} company={scope.company_id} plays={sorted(scope.play_ids)}")
print(f"allowed assets={len(scope.asset_ids)} own submissions={len(scope.submission_ids)}")
hits, info = hybrid_search(store.client(), query, scope, limit=3)
print(f'query: "{query}"')
print(f"query brands={info.query_brands} shared={info.query_shared_terms} | brands in results={info.brands_in_results} | disambiguate={info.needs_brand_disambiguation}")
for h in hits:
    p = h.payload
    vs = f"{h.vector_score:.2f}" if h.vector_score is not None else " - "
    ls = f"{h.lexical_score:.1f}" if h.lexical_score is not None else "-"
    print(f"  fused {h.fused:.4f} vec {vs} kw {ls}  [{p['citation_label']}]  ({p['source']}, brands={p['brands']}, owner={p['owner_user_id']})")
    print("         ", p["text"][:150].replace("\n", " "))
if not hits:
    print("  (nothing in scope)")
