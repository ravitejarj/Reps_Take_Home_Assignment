"""Combine each asset's chunks with its database metadata (company, owner, play, title).

Only assets that some user can actually reach are chunked:
  knowledge asset  = used by a watch rep in a live play
  submission asset = belongs to a live submission (then owner_user_id is set)
Anything else (for example assets of quarantined rows) is skipped and reported, never indexed.
"""
import json
import uuid
from dataclasses import dataclass, field
from pathlib import Path

import psycopg

from app.core.config import ROOT
from app.ingestion.brands import find_brands
from app.ingestion.chunkers import chunk_asset, citation_label

ASSETS_DIR = ROOT / "data" / "assets"
NAMESPACE = uuid.UUID("5b0f2a6e-7c1d-4a52-9d3e-4a0f5b6c7d80")  # fixed, so chunk ids are stable across runs


@dataclass
class Chunk:
    id: str                         # deterministic uuid (Qdrant point id)
    asset_id: str
    company_id: str
    file_name: str
    asset_type: str
    source: str                     # "knowledge" | "submission"
    title: str                      # rep title, for example "Amproxin Guide"
    kind: str
    citation: dict
    citation_label: str
    text: str                       # shown to the user and quoted
    embed_text: str                 # what gets embedded: title and label give the chunk context
    owner_user_id: str | None = None
    submission_id: str | None = None
    play_ids: list = field(default_factory=list)
    brands: list = field(default_factory=list)          # products (one company each) mentioned in the chunk
    shared_terms: list = field(default_factory=list)    # ingredients/engines used by several companies, e.g. Lydrenex


def build_all_chunks(conn: psycopg.Connection) -> tuple[list[Chunk], list[str]]:
    assets = {r[0]: r for r in conn.execute("SELECT id, type, file_name, company_id FROM assets")}

    knowledge = {}   # asset_id -> (title, set(play_ids))
    for asset_id, title, play_id in conn.execute(
        "SELECT r.asset_id, r.prompt_title, r.play_id FROM reps r JOIN plays p ON p.id = r.play_id "
        "WHERE r.asset_id IS NOT NULL AND r.prompt_type = 'watch' AND p.is_active"
    ):
        t, plays = knowledge.setdefault(asset_id, (title, set()))
        plays.add(play_id)

    submission = {}  # asset_id -> (title, user_id, submission_id)
    for asset_id, title, user_id, sub_id in conn.execute(
        "SELECT s.asset_id, r.prompt_title, s.user_id, s.id FROM submissions s JOIN reps r ON r.id = s.rep_id"
    ):
        submission[asset_id] = (title, user_id, sub_id)

    chunks, skipped = [], []
    for asset_id, (_, a_type, file_name, company_id) in sorted(assets.items()):
        if asset_id in knowledge:
            source, (title, plays), owner, sub_id = "knowledge", knowledge[asset_id], None, None
            play_ids = sorted(plays)
        elif asset_id in submission:
            title, owner, sub_id = submission[asset_id]
            source, play_ids = "submission", []
        else:
            skipped.append(f"{asset_id} ({file_name}): not reachable from any live rep or submission")
            continue

        doc = json.loads((ASSETS_DIR / file_name).read_text(encoding="utf-8"))
        for rc in chunk_asset(doc):
            label = citation_label(file_name, a_type, rc.kind, rc.citation)
            brands, shared = find_brands(f"{title} {rc.text}")
            chunks.append(Chunk(
                id=str(uuid.uuid5(NAMESPACE, f"{asset_id}:{rc.kind}:{rc.local_id}")),
                asset_id=asset_id, company_id=company_id, file_name=file_name, asset_type=a_type,
                source=source, title=title, kind=rc.kind, citation=rc.citation, citation_label=label,
                text=rc.text, embed_text=f"{title} [{label}]\n{rc.text}",
                owner_user_id=owner, submission_id=sub_id, play_ids=play_ids, brands=brands, shared_terms=shared,
            ))

    # Coach feedback: one chunk per live feedback row. It rides on the submission's asset id, so the same scope filter
    # (company AND asset in the user's allowed set) makes it visible to the submission's owner only.
    for fb_id, score, fb_text, sub_id, user_id, asset_id, company_id, title in conn.execute(
        "SELECT f.id, f.score, f.text, s.id, s.user_id, s.asset_id, s.company_id, r.prompt_title "
        "FROM feedback f JOIN submissions s ON s.id = f.submission_id JOIN reps r ON r.id = s.rep_id"
    ):
        _, a_type, file_name, _ = assets[asset_id]
        label = f"Coach feedback on '{title}'" + (f" (score {score}/10)" if score is not None else "")
        body = f"AI coach feedback" + (f" (score {score}/10)" if score is not None else "") + f": {fb_text}"
        brands, shared = find_brands(f"{title} {body}")
        chunks.append(Chunk(
            id=str(uuid.uuid5(NAMESPACE, f"{asset_id}:feedback:{fb_id}")),
            asset_id=asset_id, company_id=company_id, file_name=file_name, asset_type=a_type,
            source="feedback", title=title, kind="feedback", citation={"score": score, "submission_id": sub_id},
            citation_label=label, text=body, embed_text=f"{title} [{label}]\n{body}",
            owner_user_id=user_id, submission_id=sub_id, brands=brands, shared_terms=shared,
        ))
    return chunks, skipped
