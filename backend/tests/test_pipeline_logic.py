"""Offline tests (no network) for the pieces of the pipeline that decide what the user sees."""
from app.core import messages
from app.llm.prompts import build_answer_prompt, location
from app.pipeline.search import SentinelGate, cited_markers


def run_gate(pieces):
    g, out = SentinelGate(), []
    for p in pieces:
        out.append(g.feed(p))
    out.append(g.finish())
    return g.decision, "".join(out)


def test_sentinel_split_across_tokens_is_swallowed():
    assert run_gate(["NO_", "ANSWER"]) == ("no_answer", "")


def test_sentinel_in_one_token_is_swallowed():
    assert run_gate(["NO_ANSWER"]) == ("no_answer", "")


def test_normal_answer_is_streamed_without_loss():
    decision, text = run_gate(["For Amproxin, ", "the rate is ", "94.2% [E1]."])
    assert decision == "answer" and text == "For Amproxin, the rate is 94.2% [E1]."


def test_answer_starting_with_n_is_not_mistaken_for_sentinel():
    decision, text = run_gate(["No", "t found in training, but ", "the rate is 94.2% [E1]"])
    assert decision == "answer" and text.startswith("Not found")


def test_empty_stream_counts_as_no_answer():
    assert run_gate([]) == ("no_answer", "")


def test_short_answer_is_flushed_at_end():
    assert run_gate(["Yes."]) == ("answer", "Yes.")


def test_citation_markers_are_parsed_in_order_without_duplicates():
    assert cited_markers("A [E2] and B [E1][E2], also [E3, E1].") == [2, 1, 3]
    assert cited_markers("no markers here") == []


def test_required_strings_are_exact():
    assert messages.OUT_OF_SCOPE == ("I am a specialized search engine for your assigned Reps materials. "
                                     "I cannot assist with queries outside of your professional scope.")
    assert messages.GENERAL_DISCLAIMER == ("This response is based on general sales knowledge and is not found in your assigned company materials.")
    assert messages.PROPRIETARY_NO_GROUNDING in messages.NO_RESULTS and messages.NO_RESULTS.startswith("No results found.")


def test_prompt_exposes_location_brand_and_source():
    ev = [{"source": "submission", "brands": ["Zaloric"], "kind": "segment", "citation": {"start": "00:26", "end": "00:38"},
           "citation_label": "kyb_user_sub_1.json: 00:26 - 00:38", "text": "This reduces cooling costs."}]
    p = build_answer_prompt("when?", ev, hint_brands=True)
    assert "[E1]" in p and "your own recording" in p and "location: 00:26 - 00:38" in p and "Zaloric" in p and "state the brand" in p
    assert location({"kind": "table", "citation": {"page": 2, "table": "Table 2"}}) == "page 2, Table 2"
