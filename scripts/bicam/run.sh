#!/usr/bin/env bash
# Builds the bicameral conference encoder's static files (data/bicam/2027) from the House bill and Senate builds.
#   npm run build:bicam                      (after build:hgab-lines and build:senate)
#   HGAB=... SENATE=... SENATE_BUILD=... npm run build:bicam   (inputs elsewhere, e.g. another worktree's data/)
# Needs python3 with duckdb (the Senate pipeline's venv has it: SENATE_PY=/tmp/senate-cr-venv/bin/python).
set -euo pipefail
cd "$(dirname "$0")/../.."
PY="${SENATE_PY:-python3}"
SENATE_KEY="$("$PY" -c "import json;print(json.load(open('${SENATE:-data/senate/2027}/versions.json'))['current'])")"
"$PY" scripts/bicam/build_bicam.py \
  --hgab "${HGAB:-data/hgab/2027}" \
  --senate "${SENATE:-data/senate/2027}" \
  --senate-build "${SENATE_BUILD:-data/senate-build/2027/$SENATE_KEY}" \
  --out data/bicam/2027
# Matrix rows the conference gives only as totals (DPWH's programs): a "not yet itemized" line each.
"$PY" scripts/bicam/add_unitemized.py --out data/bicam/2027
# The bicameral conference committee report (2026-12-23): unique ids, and the lines and projects it itemizes that no
# version here has (scripts/bicam/gaa-2027.json).
"$PY" scripts/bicam/add_gaa.py --out data/bicam/2027
# Since 2026-12-23 the bicam is final: every amount is the committee report's, static like the House bill's and the
# Senate's (`b`, from scripts/bicam/final-2027.json, frozen from the edit log by freeze_final.py).
"$PY" scripts/bicam/add_final.py --out data/bicam/2027
# The committee report's PDF page on every line and project matched to it (`gp`, scripts/bicam/report-pages-2027.json).
"$PY" scripts/bicam/add_pages.py --out data/bicam/2027
# The section's program pages (/bicam/2027/{dpwh,fmr,hfep,nia}): each annex's projects with the Senate list's region,
# office and program line (programs/<program>/projects.parquet + summary.json).
"$PY" scripts/bicam/build_programs.py --out data/bicam/2027 --senate "${SENATE:-data/senate/2027}"
# The department page's DPWH projects under the headings the report prints them (program, activity, region, office;
# Central Office under National Capital Region), from scripts/bicam/report-headings-2027.json, checked against Volume
# I-C's program totals and Volume I-B's activity, region and office totals. After build_programs: the DPWH list keeps
# the House and Senate headings.
"$PY" scripts/bicam/regroup_dpwh.py --out data/bicam/2027
# The district pages (/bicam/2027/districts): each DPWH office of the House district index with its House bill, Senate
# and bicam amounts and what the report did with its projects, the budget on no card, regions, and projects placed in
# each legislative district (districts.json). Checks every figure against the House index and report.json.
"$PY" scripts/bicam/build_districts.py --out data/bicam/2027 --hgab "${HGAB:-data/hgab/2027}" --senate "${SENATE:-data/senate/2027}"
# The leaderboards (/bicam/2027/leaderboard): DPWH offices as the House leaderboard groups them, regions, and the whole
# bill's departments, agencies and budget items (leaderboard.json). Reads report.json for the DPWH totals check.
"$PY" scripts/bicam/build_leaderboard.py --out data/bicam/2027 --hgab "${HGAB:-data/hgab/2027}"
# Double appropriations in DPWH (/bicam/2027/double-appropriations): the Senate page's pairs followed into the bicam report,
# and the pairs that became double in it (scripts/bicam/double-2027.json), every funded line found on its report page
# (double-appropriations.json and .csv). Reads the report PDF: BICAM_REPORT_PDF, else the local copy, else the site's.
"$PY" scripts/bicam/build_double.py --out data/bicam/2027 --senate "${SENATE:-data/senate/2027}"
# Insertions (/bicam/2027/insertions): every project of the four lists and every other item only the bicam report has,
# checked against each list's summary.json and report.json's new items (insertions.json and .csv).
"$PY" scripts/bicam/build_insertions.py --out data/bicam/2027
# Quality checks (/bicam/2027/data#checks): the General Summary, the printed list totals, every page link and seeded
# samples both ways, read again from the report's PDFs; the files against each other (checks.json and .csv). Fails the
# build when a total or consistency check fails.
"$PY" scripts/bicam/verify_bicam.py --out data/bicam/2027
