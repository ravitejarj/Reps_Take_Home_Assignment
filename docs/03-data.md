# The Data

Originals are in `Task/`. The working copy is in `data/`. Raw file names have spaces and a typo
(`BigSpring_takehome_data - comapny.json`), so the loader handles them. Do not rename the originals.
Machine-readable copy for the UI: `frontend/src/lib/data-model.json`.

## File types
| Location | Type | Count | Role |
|---|---|---|---|
| `data/database/` | CSV | 7 | Label tables: who, what course, who got it, what was submitted |
| `data/database/` | JSON | 1 | Company list |
| `data/assets/` | JSON | 63 | Searchable text content, 4 shapes |
| `data/raw_assets/` | PDF | 14 | Original documents, shown or opened in the UI |
| `data/raw_assets/` | PNG | 7 | Thumbnails and images, shown in the UI |

## Part 1: database tables (exact names, columns, row counts)
Row counts are real data rows, verified by script.

| Table (file) | Rows | Columns | Used for |
|---|---|---|---|
| companies (`comapny.json`) | 5 | id, name, description | Tenant boundary. Every other table carries `company_id`. |
| users | 224 | id, username, display_name, role, segment, created_at, is_active, company_id | The user picker, and the identity for every search |
| play | 15 | id, company_id, title, description, created_at, is_active | Courses. Shown as Rep Cards. |
| play_assignment | 94 | id, user_id, play_id, assigned_date, status, completed_at | **The permission list.** Decides which plays a user may search. |
| rep | 37 | id, prompt_text, prompt_title, prompt_type, play_id, company_id, asset_id, created_at | Steps in a play. Links a play to its content file. |
| asset | 63 | id, type, file_name, created_at, company_id | Catalogue: which content file belongs to which asset id |
| submission | 42 | id, user_id, rep_id, submitted_at, submission_type, asset_id, company_id | A user's own response. Personal. |
| feedback | 42 | id, submission_id, company_id, score, text, created_at | AI coach comment and score on a submission |

### Companies
Veldra Therapeutics (`comp-veldra-001`), Aetheris Pharma (`comp-aetheris-002`), Kyberon Cloud (`comp-kyberon-003`),
Sentivue AI (`comp-sentivue-004`), Hexaloom Nanoworks (`comp-hexaloom-005`).
Users per company: Kyberon 47, Veldra 46, Aetheris 45, Sentivue 44, Hexaloom 42.

### Facts found
- All 224 users have the role "Sales Representative". 218 are active, 6 are inactive.
- Reps: 21 watch, 16 practice.
- Submissions: 22 video, 10 audio, 10 text.
- Assets by type: 27 video, 14 pdf, 10 text, 10 audio, 2 image. Total 63.
- All asset ids used by reps and submissions exist in the asset table.
- The asset table has 63 rows and `data/assets/` has 63 JSON files. They match.

## Part 2: content files in `data/assets/` (4 shapes)
| Shape | Files | Keys | Cited as |
|---|---|---|---|
| PDF | 14 | list of pages: page, text, sections, tables | `file.pdf: Page N` (+ Table N) |
| Video or audio transcript | 37 | full_transcript, segments (start, end, text, speaker) | `file.json: 00:26 - 00:38` |
| Plain text | 10 | full_text | file name only, no timestamp |
| Image description | 2 | alt_text, ocr_text, tags, visual_elements | file name |

Most transcript and text files are users' own practice submissions. A few videos are company training content.

## Part 3: raw files in `data/raw_assets/` (not searched, only displayed)
- 14 PDFs: the originals behind the 14 PDF-shaped JSON files. Used for the PDF viewer at the cited page.
- 7 PNGs (confirmed by opening each image on 2026-12-03):
  - **2 diagrams** (image assets, no play button): `neuro_linker_diagram.png` (Hexenon-Malpha threading schema, asset `ast-hex-004`)
    and `plating_layering_schema.png` (3-layer armor plate, asset `ast-hex-008`). Their labels and measurements are
    only searchable through `ocr_text` in the matching JSON.
  - **5 video thumbnails** (play-button overlay): `synthetic_sinew_demo.png` (`ast-hex-002`), `spinal_bridge_case_study.png` (`ast-hex-005`),
    `thumb_hexenon_x_impact_test.png` (`ast-hex-007`), `thumb_k_stream.png` (`ast-kyb-002`), `thumb_sentilink.png` (`ast-sen-002`).
  - Text and numbers inside a PNG (e.g. "150,000 N") are pixels, not searchable. Answers must come from the JSON.

## How it connects
```
user -> play_assignment -> play -> rep -> asset -> JSON content
user -> submission -> asset (own transcript) -> feedback
```
A user may search only what is reachable along these chains, within their own company.

## Still to check in Step 1.1
- Assignments pointing at missing users or plays.
- Submissions whose company_id differs from the user's company.
- Plays with no reps, assets used by no rep.
- Inactive users and plays: assignments that still exist for them.
- Whether the 5 non-submission videos are linked to reps.

## Data quality findings (Step 1, verified by `scripts/check_data.py` and the loader)
Machine-readable copy for the UI: `frontend/src/lib/data-quality.json`.
- 11 assignments point at plays that do not exist (`play-hex-006` to `010`).
- 1 ghost user (`j0i9-305`) has an assignment and a submission but no user record.
- 3 submissions point at a rep that does not exist (`rep-hex-024`); their feedback is quarantined too.
- 6 Sentivue users are assigned Hexaloom plays (cross-tenant). Never granted access.
- Status spelled `in-progress` and `in_progress`; normalized.
- Result: 76 of 94 assignments, 38 of 42 submissions and 38 of 42 feedback rows are live. The rest are in `rejected_rows` with reasons.
- Example users in the PDF that do not exist in the data: `quinn-veldra`. Always check test cases against the real data.
