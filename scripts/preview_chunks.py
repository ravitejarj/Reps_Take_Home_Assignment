"""Read-only: build the chunks and print statistics and examples. Embeds nothing, writes nothing."""
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

sys.stdout.reconfigure(encoding="utf-8")
from app.db.connection import connect  # noqa: E402
from app.ingestion.build_chunks import build_all_chunks  # noqa: E402

with connect() as conn:
    chunks, skipped = build_all_chunks(conn)

print(f"{len(chunks)} chunks from {len({c.asset_id for c in chunks})} assets")
print("by kind:  ", dict(Counter(c.kind for c in chunks)))
print("by source:", dict(Counter(c.source for c in chunks)))
print("by company:", dict(Counter(c.company_id for c in chunks)))
lengths = [len(c.embed_text) for c in chunks]
print(f"embed_text chars: min {min(lengths)}  avg {sum(lengths)//len(lengths)}  max {max(lengths)}")
print(f"skipped assets: {len(skipped)}", *skipped[:5], sep="\n  ")
assert len({c.id for c in chunks}) == len(chunks), "chunk ids must be unique"

want = {"page": None, "table": None, "segment": None, "text": None, "image": None}
for c in chunks:
    if want.get(c.kind, 1) is None and (c.kind != "segment" or c.source == "submission"):
        want[c.kind] = c
for kind, c in want.items():
    if c:
        print(f"\n--- example {kind} ({c.source}, {c.company_id}) ---")
        print("citation:", c.citation_label, "| owner:", c.owner_user_id, "| plays:", c.play_ids)
        print(c.embed_text[:420])
