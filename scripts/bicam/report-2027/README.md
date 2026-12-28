# Reading the bicameral conference committee report (FY 2027)

How the bicam amounts were set to the committee report on 2026-12-23 (`docs/bicam-2027.md`, "The committee report").
A record, not a pipeline: the paths point at `/data/bicam-report-2027/` (the report's PDFs, the parsed rows, the
maps, the backup), which isn't in the repo. Python 3; the fuzzy passes need `rapidfuzz`.

Order:

1. Parse Volumes I-A and I-B: `scripts/hgab-lines/parse_hb.py` with `parse_hb-enrolled.patch` (the enrolled print has
   no line numbers), then `fixups.py` (two misreads: BSGC's tourism rows, a Southern Luzon State University row).
   DepEd's schools list: `scripts/hgab-lines/parse_annex_deped.py` on Volume I-B.
2. `flatten_bicam.py <data dir> <out>`: the bicam data's lines and projects, one row each.
3. `match_lines.py`: report lines ↔ House lines by agency and full path (+ same-amount relabels whose titles agree).
4. `targets.py` → `targets_h.py` (House lines the report renamed) → `targets2.py` (leftover report lines ↔ Senate /
   NEP-only lines).
5. `schools.py` (school lists), `dpwh_verify.py` + `dpwh_verify_ok.py` (DPWH Volume I-C matches),
   `annex_verify.py` (FMR, HFEP, NIA), `nia_fix.py` (NIA projects to their sub-program lines).
6. `gen_new_lines.py` → `scripts/bicam/gaa-2027.json` (what only the report has), then `scripts/bicam/add_gaa.py`.
7. `assemble.py <patched data dir>`: every item's target; checks each department against the General Summary.
8. `write_sql.py <copy of the live log as SQLite> [--out d1-fix --fix]`: guarded log entries (like the Worker's), run
   with `wrangler d1 execute budget --remote --file=…` after a local dry run on a copy.
9. `report.py <patched data dir>`: the change report.
10. `build_report.py [--data data/bicam/2027] [--out data/bicam/2027/report.json]`: the executive report's figures
    (`/bicam/2027/report`, unlinked); reads the change report's CSV, the General Summary, the patched rows and the public
    API before and after (`backup/bicam-api-overview-after-20261223.json`), and the bicam data's project labels for the
    Insertions and put backs page (`insertions`; its full project list, for the page's filters, in
    `report-insertions.json` beside it). Upload with `upload:bicam`.
11. `pages.py` → `scripts/bicam/report-pages-2027.json`: each matched line's and project's PDF page in the report (from
    the same maps), which `scripts/bicam/add_pages.py` writes as `gp` (run.sh, after add_final.py). The PDFs are on R2
    at `bicam/2027/pdf/gaa2027-*.pdf`.
12. Check the DPWH projects only the report has (2026-12-23; `work/checks/classify2.py`, `pdfcheck.py` →
    `work/checks/dpwh-added-verify-20261223.csv`): by office, km posts / stations, coordinates and amount against the NEP,
    House and Senate projects the match left with no bicam amount, then each candidate on its PDF page. The ones that are
    the same project printed in other words, or split into several lines, go in `scripts/bicam/relink-2027.json` (by
    hand; `line` → `item`, the report's wording `t`, its activity `pap` when it differs). `add_gaa.py`, `add_final.py`,
    `add_pages.py`, `build_programs.py` and `build_report.py` read it: rerun them from `add_gaa.py` on, then
    `build_districts.py` and `build_leaderboard.py`. Lines the GAA prints twice stay as printed. 2026-12-27, a fuzzy
    re-check (`work/checks/fuzzy_added.py`, `same_office.py`, `verify_pairs.py` → `dpwh-added-fuzzy-20261227.csv`) against
    every title version, nationwide: 16 more relinks; `office` when the report prints the line under another office
    (docs/bicam-2027.md, "Fuzzy re-check of the report-only DPWH projects").
13. `headings.py` → `scripts/bicam/report-headings-2027.json` (2026-12-28): where Volume I-C prints each DPWH project
    (program, activity, region, office, Central Office sub-region), from `work/dpwh/enrolled-projects.csv`, each printed
    line matched by page, amount and title. `scripts/bicam/regroup_dpwh.py` (run.sh, after `build_programs.py`) builds
    the department page's DPWH section from it and checks it against Volume I-C's program totals and Volume I-B's
    activity, region and office totals. Rerun it after a relink or a page fix (regroup_dpwh says so when it is stale).
