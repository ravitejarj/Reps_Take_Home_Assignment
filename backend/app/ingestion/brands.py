"""Step 2.6: brand tagging. A brand is a product that belongs to ONE company. Shared terms (Lydrenex, Vorex) are not brands.

Tags let retrieval prefer chunks about the brand the user named, and let the answer step state which brand each fact
belongs to. Company and assignment filters already isolate tenants; brand tags prevent mix-ups inside one tenant
(for example Aetheris's Somnirel vs Nuvia, or a table that lists both Nuvia and Zaloric).
"""
import difflib
import json
import re
from pathlib import Path

_DATA = json.loads((Path(__file__).parent / "brands.json").read_text(encoding="utf-8"))
_BRANDS = {n: [re.compile(rf"\b{p}\b", re.I) for p in v["patterns"]] for n, v in _DATA["brands"].items()}
_SHARED = {n: [re.compile(rf"\b{p}\b", re.I) for p in v["patterns"]] for n, v in _DATA["shared_terms"].items()}
_ANCHORS = {n: re.sub(r"[^a-z]", "", v["patterns"][0].split("[")[0].replace("\\s?", "").replace("-?", "")) for n, v in _DATA["brands"].items()}
SHARED_NOTES = {n: v["note"] for n, v in _DATA["shared_terms"].items()}


def find_brands(text: str, fuzzy: bool = False) -> tuple[list[str], list[str]]:
    """Return (brands, shared_terms) mentioned in the text. fuzzy=True also catches typos such as 'Sentalink'."""
    brands = {n for n, pats in _BRANDS.items() if any(p.search(text) for p in pats)}
    shared = {n for n, pats in _SHARED.items() if any(p.search(text) for p in pats)}
    if fuzzy:
        for tok in set(re.findall(r"[a-z]{5,}", text.lower())):
            for name, anchor in _ANCHORS.items():
                if name not in brands and len(anchor) >= 5 and difflib.SequenceMatcher(None, tok, anchor).ratio() >= 0.85:
                    brands.add(name)
    return sorted(brands), sorted(shared)
