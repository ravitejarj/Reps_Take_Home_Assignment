"""Steps 2.1 to 2.3: pure functions that cut one asset's JSON into chunks. No database, no network.

A chunk keeps exactly what is needed to cite it later:
  PDF page      -> {"page": 1}
  PDF table     -> {"page": 1, "table": "Table 1", "table_id": "tab_1_1"}
  video/audio   -> {"start": "00:26", "end": "00:38", "speaker": "..."}
  text / image  -> {}
"""
from dataclasses import dataclass, field
from pathlib import PurePosixPath


@dataclass
class RawChunk:
    kind: str                    # page | table | segment | text | image
    local_id: str                # unique inside the asset, used for a stable chunk id
    text: str                    # what is shown and quoted
    citation: dict = field(default_factory=dict)


def chunk_pdf(pages: list) -> list[RawChunk]:
    """One chunk per page (summary text plus its sections), and one separate chunk per table."""
    out = []
    for pg in pages:
        n = pg["page"]
        parts = [pg.get("text", "").strip()]
        for s in pg.get("sections", []):
            parts.append(f"{s['heading']}: {s['content']}".strip())
        out.append(RawChunk("page", f"p{n}", "\n".join(p for p in parts if p), {"page": n}))
        for t in pg.get("tables", []):
            out.append(RawChunk("table", t["id"], serialize_table(t),
                                {"page": n, "table": t["title"].split(":")[0].strip(), "table_id": t["id"]}))
    return out


def serialize_table(t: dict) -> str:
    """Turn a table into sentences so a lookup like 'dosage for X' can match a row."""
    headers = t["headers"]
    lines = [t["title"]]
    for row in t["rows"]:
        lines.append("; ".join(f"{h}: {v}" for h, v in zip(headers, row)))
    return "\n".join(lines)


def chunk_transcript(doc: dict) -> list[RawChunk]:
    """One chunk per timestamped segment, so a citation can deep-link to start - end."""
    out = []
    for i, s in enumerate(doc["segments"]):
        out.append(RawChunk("segment", f"s{i}", s["text"].strip(),
                            {"start": s["start"], "end": s["end"], "speaker": s.get("speaker")}))
    return out


def chunk_text(doc: dict) -> list[RawChunk]:
    return [RawChunk("text", "full", doc["full_text"].strip())]


def chunk_image(doc: dict) -> list[RawChunk]:
    """An image is searchable only through its description, OCR text, tags and labelled parts."""
    parts = [doc.get("alt_text", ""), "Text in image: " + doc.get("ocr_text", "")]
    for v in doc.get("visual_elements", []):
        parts.append(f"{v['label']}: {v['description']}")
    if doc.get("tags"):
        parts.append("Tags: " + ", ".join(doc["tags"]))
    return [RawChunk("image", "image", "\n".join(p for p in parts if p.strip()))]


def chunk_asset(doc) -> list[RawChunk]:
    """Pick the chunker from the JSON's shape (more reliable than the asset type column)."""
    if isinstance(doc, list):
        return chunk_pdf(doc)
    if "segments" in doc:
        return chunk_transcript(doc)
    if "full_text" in doc:
        return chunk_text(doc)
    if "alt_text" in doc:
        return chunk_image(doc)
    raise ValueError(f"unknown asset shape: keys={list(doc)}")


def citation_label(file_name: str, asset_type: str, kind: str, cit: dict) -> str:
    """Human-readable citation, in the format used by the take-home examples."""
    stem = PurePosixPath(file_name).stem
    if kind == "page":
        return f"{stem}.pdf: Page {cit['page']}"
    if kind == "table":
        return f"{stem}.pdf: Page {cit['page']} - {cit['table']}"
    if kind == "segment":
        return f"{file_name}: {cit['start']} - {cit['end']}"
    return file_name
