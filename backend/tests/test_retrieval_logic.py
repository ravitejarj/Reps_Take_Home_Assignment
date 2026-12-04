"""Offline tests (no database, no network) for typo tolerance and brand tagging."""
from app.ingestion.brands import find_brands
from app.retrieval.hybrid import lexical_rank, rrf

DOCS = [
    ("a", "Sentilink speed. This 15x increase in Time to First Insight is critical. Sentilink is the bridge."),
    ("b", "Lumina predictive accuracy for retail sector"),
    ("c", "GridMaster reduces cooling energy costs by up to 32 percent"),
]


def test_typo_still_matches_the_right_chunk():
    ranked = lexical_rank("Sentalink acceleration speed", DOCS)
    assert ranked[0][0] == "a"


def test_unrelated_query_matches_nothing():
    assert lexical_rank("chocolate cake recipe", DOCS) == []


def test_exact_rare_word_beats_common_words():
    assert lexical_rank("cooling energy", DOCS)[0][0] == "c"


def test_rrf_rewards_agreement_between_rankings():
    scores = rrf([["x", "y"], ["y", "z"]])
    assert scores["y"] > scores["x"] and scores["y"] > scores["z"]


def test_brand_found_exactly_and_by_typo():
    assert find_brands("Zaloric dosage")[0] == ["Zaloric"]
    assert find_brands("Sentalink speed", fuzzy=True)[0] == ["Sentilink"]
    assert find_brands("Sentalink speed")[0] == []        # exact mode does not guess


def test_shared_ingredient_is_not_a_brand():
    brands, shared = find_brands("What is the dosage for Lydrenex?")
    assert brands == [] and shared == ["Lydrenex"]


def test_two_brands_in_one_text():
    brands, _ = find_brands("Nuvia 5-10mg versus Zaloric 50-100mg")
    assert brands == ["Nuvia", "Zaloric"]


def test_hexenon_variants_are_separate_brands():
    assert find_brands("Hexenon-X armor and Hexenon-M surgical")[0] == ["Hexenon-M", "Hexenon-X"]
