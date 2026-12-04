"""The fixed responses required by the take-home (section 4). One source of truth; mirrored in frontend/src/lib/rules.json."""

OUT_OF_SCOPE = (
    "I am a specialized search engine for your assigned Reps materials. "
    "I cannot assist with queries outside of your professional scope."
)

GENERAL_DISCLAIMER = (
    "This response is based on general sales knowledge and is not found in your assigned company materials."
)

PROPRIETARY_NO_GROUNDING = "I cannot find any specific information in your assigned materials regarding this query."

# Blocked content (other company, unassigned play, a colleague's recording) and missing content must be
# indistinguishable, otherwise the answer would reveal that the content exists. The PDF expects "No results found."
# for blocked cases and the section 4 sentence for missing data, so one response carries both.
NO_RESULTS = f"No results found. {PROPRIETARY_NO_GROUNDING}"
