#!/usr/bin/env bash
# Parse each Senate version of HB 10858 (FY2027 GAB) and map it onto our House bill data, then compare the versions.
# See docs/senate-cr-2027.md. The versions, their PDFs and their printed totals are in versions.py.
#   run.sh            every version in versions.py, then build_compare.py (versions.json, the multi-version tables)
#   run.sh r2         one version (its key), then build_compare.py
# Annex A plus the government-corporation annexes it points to (NTA, TIEZA, TPB; parse_gocc_annex.py) give every
# line-item amendment outside the project lists.
# Per version <key>:
#   WORK/<key>   working outputs (default data/senate-build/2027/<key>, NOT under data/hgab/2027, which upload:hgab publishes)
#   SITE/<key>   what that version's pages read (default data/senate/2027/<key>; `npm run upload:senate` publishes it)
#   SITE/pdf     every version's PDFs, renamed by document key (senate-cr-annex-a4.pdf, senate-r2-annex-a5.pdf, ...)
# Needs data/hgab-lines/2027/tables-vol{1a,1b}.json (build:hgab-lines) and data/hgab/2027/{dpwh,fmr,nia,hfep}.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
WORK="${WORK:-$root/data/senate-build/2027}"
SITE="${SITE:-$root/data/senate/2027}"
HGAB="$root/data/hgab/2027"
LINES="$root/data/hgab-lines/2027"
VENV="${VENV:-/tmp/senate-cr-venv}"
[ -x "$VENV/bin/python" ] || { uv venv -q "$VENV" && uv pip install -q --python "$VENV/bin/python" pdfplumber duckdb rapidfuzz pandas pyarrow; }
py() { "$VENV/bin/python" -I "$@"; }

build_one() {
  local V="$1"
  export SENATE_VERSION="$V"
  unset LAYOUT ${!PDF_*}
  eval "$(py "$here/versions.py" "$V" shell)"
  local OUT="$WORK/$V" S="$SITE/$V"
  mkdir -p "$OUT/pdf" "$S"
  echo "######## $V"
  echo "== General Summary"
  py "$here/parse_summary.py" "$PDF_SUMMARY" "$OUT/general_summary.json"
  echo "== Annex A: line-by-line amendments (Vol I-A, I-B) -> House bill tables"
  py "$here/parse_annex_a.py" "$PDF_ANNEX_A" "$OUT/annex_a.json"
  # The government-corporation annexes Annex A only points to ("SEE ANNEX A-6 FOR THE DETAILS"): the National Tobacco
  # Administration's, TIEZA's and the Tourism Promotions Board's lines (parse_gocc_annex.py).
  gocc=()
  for f in PDF_NTA PDF_TIEZA; do if [ -n "${!f:-}" ]; then gocc+=("${!f}"); fi; done
  if [ ${#gocc[@]} -gt 0 ]; then py "$here/parse_gocc_annex.py" "$OUT/annex_a.json" "${gocc[@]}"; fi
  py "$here/check_annex_a.py" "$OUT/annex_a.json" | tail -1
  py "$here/map_annex_a.py" "$OUT/annex_a.json" "$LINES" "$OUT/annex_a_mapped.csv"
  echo "== DPWH projects (Vol I-C)"
  py "$here/parse_annex_a4.py" "$PDF_DPWH" "$OUT/annex_a4.json" "$LAYOUT"
  py "$here/map_annex_a4.py" "$OUT/annex_a4.json" "$HGAB/dpwh/projects.parquet" "$OUT/annex_a4_mapped.csv"
  echo "== Farm-to-market roads"
  py "$here/parse_two_col.py" fmr "$PDF_FMR" "$OUT/annex_a1_fmr.json" "$LAYOUT"
  py "$here/map_projects.py" fmr "$OUT/annex_a1_fmr.json" "$HGAB/fmr/projects.parquet" "$OUT/annex_a1_fmr_mapped.csv"
  echo "== NIA projects"
  py "$here/parse_two_col.py" nia "$PDF_NIA" "$OUT/annex_a3_nia.json" "$LAYOUT"
  py "$here/map_projects.py" nia "$OUT/annex_a3_nia.json" "$HGAB/nia/projects.parquet" "$OUT/annex_a3_nia_mapped.csv"
  echo "== HFEP"
  py "$here/parse_hfep.py" "$PDF_HFEP" "$OUT/annex_a2_hfep.json"
  py "$here/map_hfep.py" "$OUT/annex_a2_hfep.json" "$HGAB/hfep/projects.parquet" "$OUT/annex_a2_hfep_mapped.csv"
  if [ -n "${PDF_DEPED_SBP:-}" ]; then
    echo "== DepEd: School Building Program, Last Mile Schools, non-implementing-unit schools (each stops if it doesn't add up)"
    py "$here/parse_deped.py" list "$PDF_DEPED_SBP" "$OUT/annex_deped_sbp.json"
    py "$here/parse_deped.py" list "$PDF_DEPED_LMS" "$OUT/annex_deped_lms.json"
    py "$here/parse_deped.py" niu "$PDF_DEPED_NIU" "$OUT/annex_deped_niu.json"
  fi
  echo "== Annex B: special and general provisions"
  py "$here/parse_annex_b.py" "$PDF_ANNEX_B" "$OUT/annex_b.json"
  echo "== The Senate version of every House project (dpwh, fmr, nia, hfep)"
  py "$here/build_versions.py" "$OUT" "$HGAB" "$OUT"
  for f in ${!PDF_*}; do cp "${!f}" "$OUT/pdf/"; done
  ( cd "$OUT/pdf" && sha256sum *.pdf > SHA256SUMS )
  echo "== Site data for /senate/2027 ($S, published by upload:senate)"
  py "$here/build_explorer_senate.py" "$OUT" "$LINES" "$HGAB" "$S"
  py "$here/build_site.py" "$OUT" "$HGAB" "$S"
  echo "== The downloadable dataset, with its checks (stops if one fails)"
  py "$here/build_downloads.py" "$OUT" "$S"
  echo "== The executive report's figures (from the dataset)"
  py "$here/build_report.py" "$S" "$HGAB"
  echo "== The leaderboards (needs data/hgab/2027/leaderboard.json and districts.json)"
  py "$here/build_leaderboard.py" "$S" "$HGAB"
  echo "== The district pages (needs data/hgab/2027/districts.json and locations.json)"
  py "$here/build_districts.py" "$S" "$HGAB"
}

if [ $# -gt 0 ]; then
  for V in "$@"; do build_one "$V"; done
else
  for V in $(py -c "import sys; sys.path.insert(0, '$here'); from versions import VERSIONS; print(' '.join(v['key'] for v in VERSIONS))"); do
    build_one "$V"
  done
fi
echo "== Every version side by side: versions.json and the multi-version tables ($SITE/compare)"
py "$here/build_compare.py" "$SITE" "$HGAB"
echo "== Foreign-assisted projects in every version ($SITE/compare/fap.json, fap.csv; /senate/2027/foreign-assisted)"
py "$here/build_fap.py" "$SITE" "$HGAB"
echo "== PBC's red-flag basket in every version ($SITE/compare/redflags.json, redflags.csv; /senate/2027/red-flags)"
( cd "$root" && npx tsx "$here/redflags_basket.ts" ) > "$WORK/redflags_basket.json"
py "$here/build_redflags.py" "$SITE" "$HGAB" "$WORK" "$WORK/redflags_basket.json"
echo "== The CNB list's DPWH double appropriations, NEP → House → Senate ($SITE/compare/double-appropriations.json, .csv; /senate/2027/double-appropriations)"
py "$here/build_double_appropriations.py" "$SITE"
echo "== The project reviewer's Senate labels (data/hgab/2027/documents/senate-versions.json; upload:hgab --only=documents/senate-versions.json)"
py "$here/build_review_senate.py" "$SITE" "$HGAB"
echo "done -> $WORK, $SITE"
