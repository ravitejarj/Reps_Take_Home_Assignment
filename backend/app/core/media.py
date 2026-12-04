"""Raw files shown in the UI. PDFs share their JSON's file stem; thumbnails and diagrams are mapped explicitly
(verified by opening each image: 5 video thumbnails and 2 diagrams)."""
from pathlib import PurePosixPath

from app.core.config import ROOT

RAW_DIR = ROOT / "data" / "raw_assets"

IMAGES = {
    "ast-hex-002": "synthetic_sinew_demo.png",
    "ast-hex-004": "neuro_linker_diagram.png",
    "ast-hex-005": "spinal_bridge_case_study.png",
    "ast-hex-007": "thumb_hexenon_x_impact_test.png",
    "ast-hex-008": "plating_layering_schema.png",
    "ast-kyb-002": "thumb_k_stream.png",
    "ast-sen-002": "thumb_sentilink.png",
}


def thumbnail_path(asset_id: str):
    name = IMAGES.get(asset_id)
    return RAW_DIR / name if name and (RAW_DIR / name).exists() else None


def pdf_path(asset_type: str, file_name: str):
    if asset_type != "pdf":
        return None
    p = RAW_DIR / f"{PurePosixPath(file_name).stem}.pdf"
    return p if p.exists() else None
