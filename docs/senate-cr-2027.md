# The Senate's versions of HB 10858 (FY2027): parsed and mapped to the House bill

The Senate amends the House bill (HB 10858) in versions, each stated in full against the House bill:

| Key | Slug | Version | PDFs | Received |
|---|---|---|---|---|
| `cr` | `committee-report` | The Senate Committee on Finance's report (prepared by LBRMO 2026-11-19) | 8, `/data/senate-cr-2027/raw` | "Senate CR 2027.zip", 2026-11-20 |
| `r2` | `second-reading` | "Committee Report (Including Amendments) ... For Third Reading": the report with the amendments adopted on second reading, the text the Senate votes on at third reading | 12, `/data/senate-2r-2027/raw` | uploads, 2026-12-09 |

The third reading is expected 2026-12-11. Jason, 2026-12-09: "We're moving away from Senate CR na (we need to preserve
versions). We will continue that list and we will add a 2nd reading column in the table views. For leaderboard pages
and other areas that are CR specific, we will now require subpages to distinguish the versions."

They come as born-digital PDFs, so they are parsed from the text layer with word positions (pdfplumber). They are not
OCR'd or read by an LLM. Every amount is checked against a printed total.

## Versions: how the pipeline and the site keep them apart

- **One registry**, `scripts/senate-cr/versions.py`: each version's key, slug, names, date, its PDFs by role (`summary`,
  `annex_a`, `fmr`, `hfep`, `nia`, `dpwh`, `annex_b`, the DepEd lists, `tieza`, `nta`) with their file-name prefix, the
  page layout of its program annexes, and each program's printed House bill and Senate totals (`expect`). The site
  mirrors it in `src/lib/senate-versions.ts` (keys, slugs, labels, dates; the newest is `SENATE_CURRENT`).
- **One build per version.** `npm run build:senate` (`scripts/senate-cr/run.sh`; `build:senate-cr` is the same) builds
  every version, or `run.sh r2` one, then compares them. The same parsers read every version; a layout names where a
  version's annex prints its columns (`parse_two_col.py`, `parse_annex_a4.py`), and the General Summary and Annex A find
  their last column from the heading's rightmost word.
  - Working files: `data/senate-build/2027/<key>/` (the old `data/senate-cr/2027/` is the committee report's first
    build, kept for the House pages' sidecars that still read it).
  - Site files: `data/senate/2027/<key>/` → R2 `senate/2027/<key>/`: the same files the committee report's pages read
    before (overview, departments, lines, explorer, programs, provisions, leaderboard, districts, report, downloads).
  - PDFs: one folder for every version, `senate/2027/pdf/<doc key>.pdf` (`senate-cr-annex-a4.pdf`,
    `senate-r2-annex-a5.pdf`): byte for byte the files received (the dataset's checks compare their SHA-256).
  - Insertions have no House id: the committee report's are `senate-<program>-<n>` (their addresses were live), later
    versions' `senate-<key>-<program>-<n>`. The committee report's dataset files stay `senate-2027-*`; later versions'
    are `senate-2027-<key>-*`.
- **Every version side by side**, `build_compare.py` (the last step): `senate/2027/versions.json` (each version's
  documents, whole-bill and program totals; `current`; `changes[<key>]`, what that version did against the one before,
  program by program) and `senate/2027/compare/<program>/projects.parquet`: one row per project in any version, with
  `<key>_id`, `<key>_status`, `<key>_php`, `<key>_title`, `<key>_listed`, `<key>_doc`, `<key>_page` for each version, the
  newest version's columns as one version's file has them (so the lists read it the same way), `change` (the newest
  against the one before: `same`, `restored` (put back), `removed` (newly removed), `raised`, `reduced`, `added` (a new
  insertion), `dropped` (an earlier insertion the newest doesn't have)) and `untouched`.
  - Rows join across versions by House bill id; NEP projects (restored, NEP only) by NEP id; insertions by name, region
    and office, then a near-identical name (≥ 92 in the same office, ≥ 95 in another) in the same region (for HFEP, the
    same component), one to one. Names are compared with the HFEP annexes' abbreviations spelled out ("SHC" = "Super
    Health Center", "RHU", "BHS", "PCF"; "Mr. Province" = "Mountain Province"). The build stops unless every version's
    rows are in the table once and add up to that version's totals.
  - Known edge: one NIA project the committee report lists twice (an insertion and an NEP-only row, its name printed
    "Lombuyan CIS: Lombuyan CIS: ...") is restored from the NEP on second reading; it reads as one insertion dropped and
    one put back. FMR, NIA and HFEP insertions that change name between versions read as dropped plus new.
- **Untouched** (Jason, 2026-12-09: "untouched meaning not existing in any of the files"): every project row carries
  `listed`, whether the version's annex prints it at all. A House bill project a version doesn't print is untouched (at
  its House bill name and amount); one it prints with the same name and amount is "listed, unchanged" (FMR and NIA print
  every House row, so none of theirs is untouched). The side-by-side `untouched` is in none of any version's files. The
  data keeps status `unchanged` for both; the site splits them (`statusOf`, `statusSql` in `src/lib/senate.ts`), and each
  version's `summary.json` counts `untouched` apart. Line by line, a House bill line no version changes reads "Untouched".

### The site

- **Tables show every version** as a column (the older ones lighter, `.senate-col-before`): the overview's department
  tables, Line by line (the index, a department's agencies and the House bill tree: `ExTree` `senateBefore`), the four
  project lists (DPWH, FMR, HFEP, NIA: a column per version, a page link per version, "CR p.4 · 2R p.12", and a
  **Changes → Since the committee report** filter, `chg=`), and project pages (a card per version; any version's id or
  the House bill id opens it). A department page's amendments (Annex A) are one list with a column per version (Jason,
  2026-12-09: "instead of separate second reading and committee report tabs, just combine them in the same list"):
  `compare/lines/<dept>.json` (`merge_lines`), a line matched across versions by the House bill node it amends, else its
  heading (case and punctuation aside), then a line only an earlier version has paired with one only the newer has when
  agency, class and amount are the same and the headings read alike (≥ 70). A version that doesn't change a line shows the
  House bill's amount in lighter type; a line only one version changes is tagged ("New in the 2nd reading", "Committee
  report only"). Across the departments: 990 lines both versions amend, 892 only the second reading, 28 only the
  committee report (7 of them may be an insertion printed under a very different heading, shown as two lines).
- **The executive report reads stage by stage** (Jason, 2026-12-09: "On the report page for the 2nd reading, can we add
  the CR column as well so we can see the per stage"): `build_report.py` builds the version before too and puts its
  figure beside each of this version's (`previous`, `prev`, `dpwh_documents_prev`; the module docstring lists them), so
  the second reading's report shows NEP → House bill → committee report → second reading. A line the committee report
  didn't amend shows its House bill amount there; one inserted later, a dash.
- **Pages that are one version's** have the version's slug in the address, and a version switch
  (`SenateVersionSwitch`) that keeps the page: `/senate/2027/leaderboard/<slug>[/<board>]`,
  `/senate/2027/districts/<slug>[/<district>]`, `/senate/2027/report/<slug>/<page>` (still unlinked, noindex),
  `/senate/2027/provisions/<slug>`, `/senate/2027/data/<slug>`. Without a version they open the newest; **an address from
  before versions (a board, a district, a report page) meant the committee report and opens it**, the rest of the
  address and the query kept (`senateVersionFromPath`, `useSenateVersion`). Share images name the version:
  `bettergov-senate-<key>-2027-...` (the committee report's file names are unchanged).
- **The overview** opens with the versions in order (House bill, committee report, second reading, then third reading
  and the bicameral conference to come), each with its totals and its own leaderboards, districts and dataset, then what
  the newest changed from the one before, program by program, each cell a link to the list filtered to it.
- The top tab reads **Senate 2027** (was "Senate CR 2027"). The House bill pages' Senate column, project box and Line by
  line read the newest version and name it (`SENATE_DOC.label`, "Senate 2nd reading").
- **The project reviewer's Senate filter** (Jason, 2026-12-09: "under the "Senate" filter dropdown we need to add the latest
  labels"): `build_review_senate.py` (the last step of run.sh) writes `hgab/2027/documents/senate-versions.json`, every
  reviewer row's label in the newest version (removed, reduced, raised, renamed, listed unchanged, untouched), what it did
  against the version before (newly removed, put back, raised since, reduced since) and "removed, then inserted again"
  (the House line of a `restored_house` insertion). The reviewer's Senate dropdown shows both groups, SENATE:REMOVED follows
  the newest version (3,540 on second reading), and old `s=senate:removed|kept` links still work. New Senate projects have
  no House bill row id (`HB10858-3-…`), which the reviewer and the review API require, so they aren't in the reviewer:
  the dropdown links to them in the Senate's DPWH list. Without the file the reviewer reads `senate.json` (the committee
  report's removals) as before. Dropdown panels near the right edge now move left to stay on screen.
- **Foreign-assisted projects** (Jason, 2026-12-09: "Let's add the foreign assisted page on the senate as well"):
  `/senate/2027/foreign-assisted` (`src/pages/SenateFap.tsx`, contract `src/lib/senate-fap.ts`), in the sub-nav after the
  programs, as in the House section. `build_fap.py` (run.sh, after `build_compare.py`) writes `compare/fap.json` and
  `fap.csv`: the House page's 65 projects (`hgab/2027/fap.json`, the line-by-line dataset's "Foreign-Assisted Project(s)"
  lines) with each version's amount, from the version's explorer files (a changed line's Senate amount, else the House
  bill's), loan proceeds and counterpart apart. NEP ₱416.59B (the House page's, one DPWH line's NEP side by name), House ₱285.90B, committee report ₱356.82B, second
  reading ₱339.37B. The unprogrammed side: the House bill's purpose "3. Support to Foreign-Assisted Projects"
  (₱42,553,494,000, no list) is gone in both versions, which put in "1. Support to Foreign-Assisted Projects" with a
  lettered line per project: 41 lines, ₱102,340,698,000 in the committee report (it prints no total for the purpose);
  47 lines, ₱102,940,698,000 on second reading (its printed total). Each line is matched to its programmed project in
  the same department (BFAR → DA, TESDA → DOLE) by loan number, then "Output n", else a near name; DILG's AWSPSA and
  TESDA's Boosting Employability have no programmed line (DILG gets a standby-only department row). The build stops
  unless the House side equals the House page's, DPWH equals the DPWH project data's foreign-assisted rows in every
  version, a version's printed total equals its lines, and the departments' standby adds up. The House page links to it.
- **Red flags** (Jason, 2026-12-09: "let's make our own red flags page for senate and see how close we get", after a
  claim that the Senate had addressed almost 70% of the red flags): `/senate/2027/red-flags` (`src/pages/SenateRedFlags.tsx`,
  contract `src/lib/senate-redflags.ts`), "Red Flags" in the sub-nav after Line by line, as in the House section. PBC's
  red-flag basket (`src/lib/hgab-redflags.ts`, the House page `/hgab/2027/1T-redflags`) through every version:
  `redflags_basket.ts` dumps the basket, `build_redflags.py` (run.sh, after `build_fap.py`) writes `compare/redflags.json`
  and `redflags.csv`. Each line is read where the module says it stands in our House data: explorer lines at each version's
  amounts (+ lines a version inserts under the same heading), DPWH programs (House projects + the version's insertions by
  the program their annex heading names: the project files leave 1,066 of the second reading's 1,089 insertions without a
  `program`), TUPAD from DOLE's special provision (the second reading splits TUPAD ₱18,794,357,000 and the Government
  Internship Program ₱3,373,290,000, counted together like the House bill's one provision), farm equipment as PBC's level
  moved by our change, confidential and intelligence funds left out (PBC's own tally). **Taken back** = for each line the
  House raised over the NEP, how much of that increase a version removes, at most the increase: of +₱158.19B on 11 lines,
  the committee report 64.4%, the second reading 51.5%; patronage 56% / 84% line by line (70% / 106% on the group's
  totals: the "almost 70%" matches the committee report's patronage group counted that way); infrastructure 73% / 27%
  (the second reading inserts 886 projects, ₱40.18B, in DPWH Convergence). Plus the DPWH projects with red flags in the
  reviewer that each version removes (half of the possible insertions). The build stops unless every House amount equals
  the module's, the DPWH programs add up, and an amount under a heading amended without its split equals the printed total.
- Still the committee report's (their own builds read `data/senate-cr/2027/`): the multi-purpose building pages and map
  (`build:mpb-senate`), the MPB documents page, budget
  history (`build:hgab-history`) and population per person. They say "committee report", which stays true; rebuild them
  from a version's files to move them on.

### Adding a version (the third reading)

1. Put its PDFs in their own folder (e.g. `/data/senate-3r-2027/raw`) and check them: page counts, the General
   Summary's columns, which annex holds which program (they were renumbered on second reading).
2. Add an entry to `versions.py` (key `r3`, slug `third-reading`, its docs by role with keys `senate-r3-...`, its
   `layout`, and each program's printed totals in `expect`) and to `SENATE_VERSIONS` in `src/lib/senate-versions.ts`,
   plus `VERSION_TAG` in `SenateBits.tsx` and the leaderboard's and districts' per-version maps (`CITES` in
   `senate-leaderboard.ts`, `dpwhAnnex` in `senate-districts.ts`). TypeScript stops on a missing key.
3. `bash scripts/senate-cr/run.sh r3` (or every version). If a layout differs, add one to the parser; the build stops
   unless every program adds up to its printed totals and every blocking dataset check passes.
4. Look at the pages (the newest becomes the default everywhere; the version before it becomes the lighter column;
   on the foreign-assisted page `--senate-fa-r3` in `src/senate-fap.css` is the third reading's colour),
   then `npm run upload:senate` (with the PDFs) before the merge that ships the code.

## Source PDFs and their SHA-256

The PDFs and the outputs are not committed (`data/` is gitignored); everything rebuilds from the PDFs. Each version's
copies are published byte for byte at `senate/2027/pdf/<doc key>.pdf` (the second reading's uploaded 2026-12-09), and
each version's dataset lists them with these checksums (`senate/2027/<key>/downloads/SHA256SUMS.txt`).

Committee report (`/data/senate-cr-2027/raw`):

```
7345416b34d94c36b3696059f1907ddc3d2e64cc4904b484613a30c5b75e53bd  General Summary of Committee Report No. __ on House Bill No. 10858 (FY 2027 GAB).pdf
77065842846fe14f2942464d8ba6ddca9b13200445dfe4ecf483fafeb4a7abb8  Annex A - Line By Line Amendments (1).pdf
176ff3411000942d858d9e4850a965cf1d7cafb85e9137d7d1b74d17c80484e8  Annex A-1 DA Farm-to-Market Roads.pdf
87ff59ac9f0fbd8ec541252370918bc45080b9977d0ca2261bb745229ef5e5dd  Annex A-2 DOH Health Facilities Enhancement Program (HFEP).pdf
587dcd6b83f32c172b88cbaaab601e69f628c46e136faad0347730cf16895824  Annex A-3 BSGC-OEOs-NIA-Details of NIA's Operations Budget.pdf
8b849fd8661d142ae9b35d35238e8d3d76d688f279ee4fbca9f1a90e90750194  Annex A-4 Details of DPWH's Programs-Projects (FY 2027 General Appropriations Bill Volume I-C).pdf
e845de4fdaf729053580eb80b72fe8c7c62c0134f1d7fe9e295eb9f5071541e4  Annex A-5 Details of BSGC-DOT-TIEZA and TPB.pdf
e562247978059abbce55aefb6c2133a10c569522f5fdb3103465776782e51719  Annex B - Amendments to the Special and General Provisions.pdf
```

Second reading (`/data/senate-2r-2027/raw`):

```
c578f629de1e02f62bef9167daf544d2b67fa21b2faa8bba0bf65edcf2492594  Annex A - Line-by-Line Amendments (For Third Reading).pdf
ae0813692feaf1168a8b24f74f2c13d236b27dce1c2525b55eed3ac8bc539321  Annex A-1. DA- Details of Farm-to-Market Roads.pdf
f94c46b16d8b58b424eca9f9e0e015985a7b3b4bd3665aa613d071df074bd3cb  Annex A-2.a. DepEd - Non-Implementing Unit Secondary Schools.pdf
63ad3b0253b3fc27aad7790d017cf69835520afed476e143d272192e5aaeba4e  Annex A-2.b. DepEd - School Building Program.pdf
64d5fc3be6850a7e700cc7bfb0ec9ebf1dabbe7be5bac4e137121f5424f335c6  Annex A-2.c. DepEd - Basic Education Facilities - Last Mile Schools Program.pdf
e43698c7e22c857d048a9718ba00d3ebf1d08996c22d402e64e2e1f0092bae1b  Annex A-3. DOH - Health Facilities Enhancement Program.pdf
3cfe5b62d52c6a2a211b2f04620589c33963fa75cfbf460d486ca21a8dd8ce16  Annex A-4 Details of NIA Irrigation Projects.pdf
746d86a1eb9be52e9bbb093a6709a7b92539a69430df5189fba56cf376af85a3  Annex A-5. Details of DPWH's Programs and Projects.pdf
dce19db90421a53a1e143f5793560f700fcd7dec0f97d057e4748031645f748f  Annex A-6. BSGC-DA- National Tobacco Administration.pdf
5ca8cd2ff5c88d19300841f759d3791af601d992f075744fb152fab393e79c35  Annex A-7. BSGC- DOT - TIEZA and TPB.pdf
bc478b6602cfd8c7c557bb5cd411d6ff0e1b63ba4ec7899255c7cd54a30587b0  Annex B - Amendments to the Special and General Provisions (For Third Reading).pdf
56a2661308eb512481f5a6aad75ba97872ff05f40b09681b72176d1dce5a23fb  General Summary of House Bill No. 10858 (For Third Reading).pdf
```

Third reading (`/data/senate-3r-2027/raw`, received 2026-12-10; ten are the second reading's files, byte for byte):

```
2c69760575dbcd8aec4061d95f8e8abee875dd5090e44f17a356838c482dc32e  Annex A - Line-by-Line Amendments (as approved on 3rd Reading).pdf
ae0813692feaf1168a8b24f74f2c13d236b27dce1c2525b55eed3ac8bc539321  Annex A-1. DA- Details of Farm-to-Market Roads.pdf
f94c46b16d8b58b424eca9f9e0e015985a7b3b4bd3665aa613d071df074bd3cb  Annex A-2.a. DepEd - Non-Implementing Unit Secondary Schools.pdf
63ad3b0253b3fc27aad7790d017cf69835520afed476e143d272192e5aaeba4e  Annex A-2.b. DepEd - School Building Program.pdf
64d5fc3be6850a7e700cc7bfb0ec9ebf1dabbe7be5bac4e137121f5424f335c6  Annex A-2.c. DepEd - Basic Education Facilities - Last Mile Schools Program.pdf
e43698c7e22c857d048a9718ba00d3ebf1d08996c22d402e64e2e1f0092bae1b  Annex A-3. DOH - Health Facilities Enhancement Program.pdf
3cfe5b62d52c6a2a211b2f04620589c33963fa75cfbf460d486ca21a8dd8ce16  Annex A-4 Details of NIA Irrigation Projects.pdf
746d86a1eb9be52e9bbb093a6709a7b92539a69430df5189fba56cf376af85a3  Annex A-5. Details of DPWH's Programs and Projects.pdf
dce19db90421a53a1e143f5793560f700fcd7dec0f97d057e4748031645f748f  Annex A-6. BSGC-DA- National Tobacco Administration.pdf
5ca8cd2ff5c88d19300841f759d3791af601d992f075744fb152fab393e79c35  Annex A-7. BSGC- DOT - TIEZA and TPB.pdf
bc478b6602cfd8c7c557bb5cd411d6ff0e1b63ba4ec7899255c7cd54a30587b0  Annex B - Amendments to the Special and General Provisions (as approved on 3rd Reading).pdf
34ff0a8c555fea6d37077e50d9f145c6e4cf622af976619a7152f6b36ee7e36e  General Summary of House Bill No. 10858 (as approved on 3rd Reading).pdf
```

## The third reading (`r3`)

Jason, 2026-12-10: "here's now the third reading, we suspect there's not a lot of changes but it's a requirement to add
it to the site as a basis for the bicam". First a text-only zip (OCR of 8 of the 12 PDFs; the Senate portal refused
downloads), then all 12 PDFs, "as approved on 3rd Reading" (Senate budget transparency portal, folder "House Bill No.
10858 (FY 2027 General Appropriations Bill) as Approved on Third Reading by the Senate").

- **Ten of the twelve PDFs are the second reading's, byte for byte** (same SHA-256): every program annex (A-1 to A-7)
  and Annex B (its file name now says "as approved on 3rd Reading"; the PDF still says "For Third Reading").
- **The General Summary and Annex A are reissued** (Annex A created 2026-12-10): page by page, every amount on every
  page is the second reading's, and the only words that differ are the headers ("For Third Reading" → "Approved on
  Third Reading") and a printed time (12:07 → 12:08).
- So the third reading is the second reading's text, passed. It is its own version (`r3`, slug `third-reading`) all the
  same: the site's newest version, the Senate's side in the bicameral conference, its PDFs published as received.
  Every "since the version before" figure is zero; the pages say so.
- Built with the second reading's layout (`layout: "2r"`) and printed totals. Its build folder is on /data
  (`data/senate-build/2027/r3` → `/data/senate-3r-2027/build`): the root disk had 445 MB free.

## The second reading (`r2`)

12 PDFs, prepared 2026-12-05 to 12-08 ("For Third Reading"), each stating the Senate version against the House bill. The
annexes are renumbered and three are new:

| Role | Committee report | Second reading | Layout change |
|---|---|---|---|
| General Summary | 8 pp. | 8 pp. | last column headed "Senate Version (For Third Reading)" |
| Annex A, line by line | 167 pp. | 237 pp. | last column headed "For Third Reading" / "SV" |
| FMR | A-1, 148 pp. | A-1, 176 pp. | no net-change column (net = increase + decrease) |
| DepEd, non-implementing-unit schools | | A-2.a, 1 p. | new (`parse_deped.py niu`) |
| DepEd, School Building Program | | A-2.b, 17 pp. | new: 545 school buildings, ₱7,112,000,000 |
| DepEd, Last Mile Schools | | A-2.c, 5 pp. | new: 94 school buildings, ₱1,963,000,000 |
| HFEP | A-2, 5 pp. | A-3, 6 pp. | page footers ("DOH-HFEP 3") skipped |
| NIA | A-3, 107 pp. | A-4, 75 pp. | 792-pt pages; the watershed list is A-4B |
| DPWH | A-4, 210 pp. (projects) | A-5, 301 pp. (the whole department) | 792-pt pages; support to operations and general administration first (kept as `support` rows), then OPERATIONS |
| National Tobacco Administration | | A-6 | new: ₱300M under budgetary support to government corporations; Annex A gives only the agency's total, the line is A-6's (`parse_gocc_annex.py`) |
| TIEZA and TPB | A-5 | A-7 | ₱5M (Pink Mosque) and ₱15M; Annex A gives only the agencies' totals, the lines are this annex's (`parse_gocc_annex.py`) |
| Annex B, provisions | 120 pp., 186 amendments | 184 pp., 274 amendments | |

Results (every program to the peso with its printed totals; the dataset's blocking checks all pass):

- **Whole bill:** ₱4,605,853,699 thousand (the committee report: ₱4,605,253,699 thousand). Programmed stays at the House
  bill's ₱4,494,082,001 thousand, with ₱350.57B moved between lines (the committee report: ₱204.63B); departments
  −₱6.37B (−₱28.55B), special purpose funds +₱6.37B. Unprogrammed falls ₱212.8M (₱812.8M).
- **DPWH** (Annex A-5): the department ₱654.10B → ₱606.73B (the committee report: ₱587.90B). Projects ₱587,075,661,000 →
  ₱563,000,064,790 (₱520,876,384,250).
  - 3,540 House projects removed (the committee report: 3,479), 4 reduced, 23 raised, 5,288 renamed, 7,417 unchanged
    (7,379 untouched).
  - **1,089 projects the Senate inserts, ₱56,938,452,540** (the committee report inserted none): 1,066 new (₱51.51B) and
    23 NEP projects the House dropped (₱5.43B); 45 look like a House project (flagged, not merged). 886 (₱40.18B) are in
    the Convergence and Special Support Program, 178 (₱14.39B) national roads, 23 (₱2.20B) flood control; 314 (₱42.42B)
    under the Central Office.
  - Against the committee report: 61 more House projects removed (₱7.93B), 12 reduced, 14 raised; none it removed is
    put back.
  - **New Senate projects, checked against every earlier version** (Jason, 2026-12-09: "are they really new projects that
    cannot be found from all versions?"; "call it New Senate project and auto flag them as undocumented if they don't have
    documents"). Matched against the NEP, both House readings and the committee report by name, office, places and road
    stations (`same_project` in `pairs.py`; names alone mislead: another barangay's multi-purpose building, another stretch
    of a road), `dpwh_insertions` in `build_site.py` finds: 1,060 new; **2 restored from the House bill** (a House line the
    Senate removes, inserted again at its own amount: the multi-purpose buildings of Poblacion, Dumalag, Capiz, ₱100M →
    ₱250M, and Poblacion East, Alitagtag, Batangas, ₱8M → ₱10M; `matched_by` `restored_house`, change `restored_house`);
    **4 add to a House project the Senate keeps** (`adds_to_house`: Isaac O. Tolentino Ave, the same segment, +₱10M; the
    multi-purpose buildings of Poblacion, Guiguinto; Sta. Monica, Floridablanca; Silum, Magdiwang); and the 23 NEP
    projects restored (change `restored_nep`). The looser "possible duplicate" flag (45) is dropped for DPWH.
  - **Undocumented: 1,062 of them (₱51.23B).** Our DPWH documents (Senate copies, DPWH Transparency, DPWH's amendment
    workbooks) belong to House bill lines; an insertion has documents only through the House line it restores or adds
    to, or an amendment-workbook row with no House line that names it with files. Two such rows name insertions (the CESAR
    road network, ₱75M; a multi-purpose building in San Francisco, Naga City, ₱30M), both OO2A requests with no files.
    `undocumented` is null for the 23 restored from the NEP (our index has no NEP-only projects) and for House projects.
    The DPWH list flags them (a tag, and Changes → Documents, `und=yes`), as do project pages, the dataset
    (`undocumented`) and the executive report's DPWH page. **Reader label "Pending documents"** (was "Undocumented";
    Jason, 2026-12-10: "Instead of "UNDOCUMENTED" call it "PENDING DOCUMENTS". Only change the label"), with the
    description `SENATE_PENDING_DOCS.help` (src/lib/senate.ts): the Senate's documents are pending submission to its
    official portals, and we are waiting for them with the commitment to receive them. The data keeps `undocumented`.
  - Support lines (support to operations, general administration) move −₱23.30B; Annex A carries them by activity.
- **FMR:** ₱19.63B → ₱16.16B (₱16.00B). 402 removed, 224 inserted, 175 inserted roads paired with the removed road
  they revise.
- **NIA:** ₱18.00B → ₱17.95B (₱17.75B). 149 removed, 118 inserted.
- **HFEP:** ₱10.02B → ₱18.07B (₱15.51B): Annex A-3 lists +₱8,051,750,000 over 240 facilities (the committee report:
  +₱5,491,400,000).
- **Annex A:** a row off by one printed thousand as printed (BIP access roads, p. 178: 23,891,077 + (24,498,939) printed
  as (607,861)) passes the arithmetic check, which names it.
- **Annex A:** 4,420 rows in the dataset; 2,690 match a House bill line peso for peso (4 more a page or a few lines
  off), 66 add an expense class, 1,603 are Senate insertions, 37 unmatched, 11 cite a House amount that differs from the
  bill (4,811, 1,989 and 42 before 2026-12-27: see "Renumbered agencies and the government corporations' annexes"; 4,813,
  1,995 and 38 before 2026-12-28: see "Inserted blocks").
- **Line by line:** `build_explorer_senate.py` reports one agency whose changed lines don't explain its General Summary
  total (not blocking; three until 2026-12-27, two until 2026-12-28). DepEd's ₱13.45B is its Office of the Secretary's 330 inserted rows (+₱22.36B net as
  printed, some at more than one level): the check misses them only because the bill names that office after the
  department; the pages show it as budget "in lines the House bill does not have". The DOT Secretary's office (₱60M) was a
  row filed under DSWD until 2026-12-28 (a department heading printed without its numeral: "Inserted blocks"). (The Sugar Regulatory Administration's ₱350M was the third until 2026-12-27, when
  the parser learned Annex A's renumbered headings, "A.[7]8.".)
- **Fixed while reading it (both versions):** a number in a wrapped name ("(Kinder to Grade 6)", "(Grade 7 to") read as an
  amount; Annex A now takes a number only where an amount column ends, which also drops six such rows from the committee
  report (a year in "... Goals by 2030", "Section 35", "OUTPUT 3"): its Annex A has 2,713 dataset rows (was 2,719) and 14
  unmatched (was 19).

### Renumbered agencies and the government corporations' annexes (2026-12-27)

A reader found the bicam's ₱50M Sugar Regulatory Administration line (RSSI pest control and El Niño response) counted
as a bicam insertion although the Senate had it at ₱350M. Two gaps in reading Budgetary Support to Government
Corporations (BSGC), neither about the "ñ":

- **Renumbered agency headings.** The Senate inserts the National Tobacco Administration as A.3 and renumbers the
  agencies after it with the House bill's number struck out in brackets: "A.[3]4. Philippine Coconut Authority",
  "A.[4]5.", "A.[5]6.", "A.[7]8. Sugar Regulatory Administration". `parse_annex_a.py`'s agency pattern didn't take the
  brackets, so those four agencies' rows were filed under NTA. It now does, and keeps the Senate's number.
- **Annexes A-6 (NTA) and A-7 (TIEZA, TPB; A-5 in the committee report)** were downloaded but not read: Annex A gives
  only these agencies' totals. `parse_gocc_annex.py` (run by `run.sh` after `parse_annex_a.py`, on `PDF_NTA` and
  `PDF_TIEZA`) reads each agency's "New Appropriations, by Program/Activities/Projects" table with `pdftotext -layout`
  (pdfplumber splits these letter-spaced pages into single characters) and adds a class row and a TOTAL row under the
  agency's total in `annex_a.json`, with `source_doc` and `source_page`; it stops unless the lines, the annex's total,
  its by-object table (thousands) and Annex A's increase agree, and it is safe to run twice. NTA ₱300M (one line, A-6),
  TIEZA ₱5M and TPB ₱15M (MOOE).

Effect: second and third reading, BSGC has 149 rows (was 147), 1,995 Senate insertions (was 1,989), 38 unmatched (was
42), and `build_explorer_senate.py` no longer flags the Sugar Regulatory Administration; committee report, 954 Senate
insertions (was 950, TIEZA and TPB). Pre-existing and not changed then: an unmatched "DEPARTMENT OF TOURISM" row in the
DSWD file (p189; fixed 2026-12-28, "Inserted blocks") and LRTA and PNR rows (pp. 223–224; still open).

### Inserted blocks (2026-12-28)

Jason: "It seems like a lot of our bicam only insertions are existing in this file" (the third reading's Annex A,
`senate-r3-annex-a.pdf`), then "we should be using the 3rd reading for the insertions" (the bicam reads `r3`; `cr` and
`r2` were rebuilt because the parser and the compare tables are shared). The causes, in `parse_annex_a.py` unless noted:

- **Inserted blocks.** Where the Senate inserts a project, Annex A prints its amount at each level: the project, its
  region, its office ("MATI AIRPORT 300,000 / NATIONAL CAPITAL REGION (NCR) 300,000 / CENTRAL OFFICE 300,000"). Each
  level was a row, so the project was counted two or three times, the region and office rows lost its name, and the
  bicam filed them under the House line before (Mati, Camiguin, Daet, New Siargao airports under Borongan Airport).
  `nest_inserted` groups consecutive inserted rows (same department, agency, context and instruction), gives each a level
  (a region heading 2, an office 3, else 1, or 3 under a region), and attaches a group to the one above when the amounts
  fit: a parent whose rows add up to its total is marked `subtotal` (dropped by `build_site.py`, as Annex A's own TOTAL
  rows are) and each row below gets the parent's name in its context. 194 headings in the second and third readings, 20
  in the committee report.
- **A department heading with no numeral**: page 189 prints "DEPARTMENT OF TOURISM", not "XXX. DEPARTMENT OF TOURISM",
  so its row was filed under DSWD. A heading with amounts that names a department in Annex A's table of contents now gets
  its numeral.
- **Instructions**: "insert the following" with no colon (NICA, p. 208) took the next capitals lines (the project's name)
  as part of the instruction, and a capitals line containing "UNDERSTANDING, LEADERSHIP" (UP Diliman's SULONG WPS-BARMM
  project, pp. 59–61) read as one. An instruction is now only a line not in capitals, and a capitals line ends one.
- **Misprints** (`map_annex_a.py` `MISPRINTS`, by department, volume, House page and line, label and printed amount; the
  row keeps `misprint: true`): DepEd's New School Personnel Positions, Regional Office X (Volume I-A p. 302 line 15),
  +₱1,889,000,000 printed as MOOE, is PS; the National Privacy Commission's General Management and Supervision (p. 1105
  line 48) prints the House bill's MOOE (₱119,341,000) on a Capital Outlays line: the +₱4,000,000 is a new CO line.
- **`check_annex_a.py`** keys agencies by department, agency letter and name (a group's agencies share a letter): 279 of
  284 agencies check out in the third reading, 257 of 258 in the committee report.

Effect: second and third reading, 4,420 Annex A rows (was 4,813), 595 subtotals (was 203), 1,603 Senate insertions (was
1,995), 37 unmatched (was 38); committee report 910 insertions (was 954), 221 subtotals (was 177). Department and agency
totals don't change. `build_explorer_senate.py` no longer flags the DOT Secretary's office (₱60M). Still open: DOLE's
existing lines printed at three levels, TESDA's objects, the LRTA and PNR activity rows read as objects (±₱40M), and a
DepEd row (Sta. Fe NHS, −₱1.653M) read as an object; the bicam carries what they leave as "rest" lines (DepEd ₱2.934M,
was ₱1.892B; PNP ₱266.706M, the House "Drugs" line's increase, not applied; Sorsogon State University −₱60M; Camarines
Norte State College ₱1M; LRTA −₱40M, PNR +₱40M). The bicam side: docs/bicam-2027.md, "Senate inserted blocks".

### Wrapped and unlabelled rows (2026-12-28)

Jason: "Can we check the High school MOOEs? I reckon they're probably parsing errors too?" Two of the rows left open
above, and the LRTA/PNR pair:

- **A deleted name that wraps below its amounts** (`parse_annex_a.py`, `open_obj`): page 54 prints
  "[Sta. Fe National High School (Guinbirayan National ... 1,653 (1,653) -", then the line numbers "25-26", then
  "High School - Sta. Fe Extension)]". The row had half a name and no line, and the tail became the next rows' context
  (PLUS-D's Loan Proceeds). A bracketed object name left open now takes the following lines at its indent, and a line
  number printed between, up to the closing bracket. Only this row (and the two PLUS-D rows) change, in `r2` and `r3`.
- **A House line of one expense class printed like an object** (`map_annex_a.py`): an object row (a name and amounts,
  no class) that matches no object node is read as a class row when exactly one House node in its cited lines has that
  name and one class with the printed House amount. Three rows in `r2` and `r3`: Sta. Fe (MOOE ₱1,653,000 → 0, Volume I-A
  p. 405 lines 25-26), the Light Rail Transit Authority's General Management and Supervision (MOOE ₱182,720,000 → ₱142,720,000,
  Volume I-B p. 551 line 40) and the Philippine National Railways' (MOOE ₱248,764,000 → ₱288,764,000, p. 553 line 5).
  The row keeps the name as its last context line and takes the class as its label.
- **DepEd's non-implementing-unit schools**: Annex A raises five division offices' MOOE (Lucena City +849, Occidental
  Mindoro JHS +1,868 and SHS +482, Biñan City +651, Romblon +737, thousands; page 54), and Annex A-2.a
  (`annex_deped_niu.json`, `parse_deped.py niu`) names the ten schools those increases are for. The House explorer has
  a division office as its Volume I-B detail (the office's own PS and its schools), so `build_explorer_senate.py` finds no
  line for the increases; the bicam places the schools (docs/bicam-2027.md, "DepEd's Annex A-2.a schools").

Effect (`r2` and `r3`): Annex A exact 2,694 (was 2,691), unmatched 34 (was 37). `build_explorer_senate.py`: DepEd's
lines −₱1,653,000; LRTA's and PNR's new_lines 0 (were ∓₱40M). The committee report doesn't change.

### Health facilities per facility and component (2026-12-28)

A colleague's table of the health facilities first in the bicam report (Lucena ₱250M, Miagao ₱20M, Eversley ₱10M, NW
Cagayan ₱30M on ours; Montevista ₱25M and Ospital ng Maynila ₱30M instead of Eversley and NW Cagayan on theirs) was right
on all four. Two were our Senate reading, two the bicam's (docs/bicam-2027.md, "HFEP per component"):

- **Different facilities merged** (`map_hfep.py`): the third reading's Annex A-3 adds Northwestern Cagayan **District**
  Hospital (2.a LGU hospitals, infrastructure ₱30M, p. 3) and Eversley Childs Sanitarium's Halfway House (7.g, ₱10M,
  p. 6); "similar" (≥ 88) had put them on the House bill's Northwestern Cagayan **General** Hospital and Eversley Childs
  Sanitarium and General Hospital (3.a DOH hospitals). "Similar" now needs the same category (the leading digit:
  1 primary care, 2 LGU hospitals, 3 DOH hospitals, 7 other facilities) as well as the same region, component and kind.
- **Regions** (`region_key` = `regions.canon_region`): the annex's "NCR", "CAR", "BARMM", "NIR", "MIMAROPA",
  "CALABARZON" never equalled the House bill's region names, so no facility there matched "similar".
- **Names**: Sta./Sto. read as Santa/Santo; RHU, SHC and BHS spelled out; ", <province>" dropped ("Dauis, Bohol Super
  Health Center" = Dauis SHC). `SAME_FACILITY` pairs two the report prints as one line with the House bill's
  (Santa Rosa Community Hospital = Sta. Rosa City Community Hospital, equipment, p. 1190; Lanao del Norte Provincial
  Hospital = LDN Provincial Hospital - Baroy, infrastructure, p. 1194). A looser "one name contains the other" rule
  paired different facilities the report keeps apart (Tarlac Provincial / Tarlac City General, South Cotabato /
  Cotabato, DRMC-Sawata / DRMC), so it isn't used.
- **NEP restore** (`pairs.py`): an HFEP insertion is the NEP's line when its facility name is ≥ 95 like the NEP row's,
  same component: Tagbuelan Cebu Polyclinic (₱2.5M equipment) = the NEP's "Tabuelan, Cebu Polyclinic" (the next pair
  scores 89 and is wrong).
- **Row order** (`build_versions.py`, `hfep-row-order-2027.json`): Senate HFEP ids are positional (`senate-hfep-N`,
  `senate-r2-hfep-N`, `senate-r3-hfep-N`, by CSV row), and the bicam keys amounts by them, so the published order of the
  extras is pinned (cr 164, r2 219, r3 219 keys of page|facility|component|amount). A row no longer added stays as a
  `folded` placeholder (`build_site.py` skips it; status counts leave it out); a new row goes at the end with a note on
  stderr. Every other Senate id is the same.
- **Pairing versions** (`build_compare.py`): an HFEP insertion pairs across versions only with the same component. It
  had paired seven rows across components (Quezon Provincial Hospital Network, Zamboanga del Sur Second District,
  Mahayag, the Lung Center).

Effect: committee report 3 folded (Conner RHU, Teresita Jalandoni, Lanao del Norte; raised instead); `r2`/`r3` 4 folded
(Dauis, Santa Rosa, Teresita Jalandoni, Lanao del Norte) and 2 new (`senate-r2/r3-hfep-783` NW Cagayan District,
`-784` Eversley Halfway House). HFEP insertions: `r3` 210 (₱6,296,200,000), was 213 (₱6,383,700,000); `cr` 155, was
159; raised `r3` 38, was 36. The Senate's HFEP total (₱18,073,409,000) and every other id don't change. Rebuilt from a
copy (`/tmp/senate-hfep`); the canonical builds (`/tmp/senate-fix`, `/data/senate-3r-2027/build`) need the same run.

## The committee report (`cr`)

What follows describes the committee report as first built (2026-11-20); the second reading is read the same way
(its differences: "The second reading (`r2`)", below).

### What the report contains

| File | What it is | Parser | Output |
|---|---|---|---|
| General Summary (8 pp.) | House bill vs committee report by department and agency, thousand pesos | `parse_summary.py` | `general_summary.json` |
| Annex A (167 pp.) | Line-by-line amendments to Vol I-A and I-B. Each row cites the House bill page and line. | `parse_annex_a.py`, `map_annex_a.py` | `annex_a.json`, `annex_a_mapped.csv` |
| Annex A-1 (148 pp.) | DA farm-to-market roads: House description, committee-report description, five amounts | `parse_two_col.py fmr`, `map_projects.py` | `annex_a1_fmr*.{json,csv}` |
| Annex A-2 (5 pp.) | DOH HFEP: the committee's changes by facility (infrastructure, equipment, vehicles) | `parse_hfep.py`, `map_hfep.py` | `annex_a2_hfep*.{json,csv}` |
| Annex A-3 (107 pp.) | NIA projects, same layout as A-1, plus A-3B (the watershed list, not parsed) | `parse_two_col.py nia`, `map_projects.py` | `annex_a3_nia*.{json,csv}` |
| Annex A-4 (210 pp.) | DPWH projects (Vol I-C) the Senate changed or renamed: House name, "Revised Project Name", five amounts in pesos | `parse_annex_a4.py`, `map_annex_a4.py` | `annex_a4*.{json,csv}` |
| Annex A-5 (3 pp.) | TIEZA (₱5M, Pink Mosque) and TPB (₱15M) inserted under BSGC | `parse_gocc_annex.py` (since 2026-12-27; Annex A has only the agencies' totals) | rows added to `annex_a.json` |
| Annex B (120 pp.) | Amendments to special and general provisions, by House volume, page and line | `parse_annex_b.py` | `annex_b.json` (186 amendments) |

The deliverable for the four programs is `{dpwh,fmr,nia,hfep}_senate.csv`. It has one row per House bill
project in `data/hgab/2027/<program>/projects.parquet`, keyed by our `id`, plus one row per Senate
insertion. Its columns are `status` (unchanged / renamed / cut / reduced / raised / added), `hb_php`,
`senate_php`, `hb_title`, `senate_title`, `replaces_id` and `match`. `programs_summary.json` holds the
totals and counts.

## Results (all reconcile to the peso with the report's printed totals)

- **Whole bill:** programmed appropriations stay at ₱4,494,082,001 thousand, with ₱204.63B moved between
  lines (departments −₱28.55B, special purpose funds +₱28.55B). Unprogrammed falls by ₱812.8M, and the
  total is ₱4,605,253,699 thousand.
- **DPWH:** ₱654.10B → ₱587.90B. Projects go from ₱587,075,661,000 to ₱520,876,384,250.
  - 3,479 projects are removed (cut to zero, −₱99.30B). No project is cut partway.
  - 13 foreign-assisted projects are raised (+₱33.10B).
  - 5,182 are renamed with the same amount (the Senate adds stations, coordinates and corrected names).
  - 7,597 are not listed, so they are unchanged.
- **FMR:** ₱19.63B → ₱16.00B.
  - 577 House roads are cut and 391 Senate roads added.
  - 142 of the 391 revise a cut road: the Senate cuts a row and re-adds it with new coordinates or a
    corrected name. `replaces_id` links the two.
  - 122 are renamed in place.
- **NIA:** ₱18.00B → ₱17.75B. 660 are renamed in place (the Senate's description adds stations and
  coordinates), 148 cut and 112 added.
- **HFEP:** ₱10.02B → ₱15.51B. Annex A-2 is the net +₱5,491,400,000.
  - 23 facility components add to a House row; 2 more match after a spelling difference.
  - 164 are facilities the House bill does not fund.
  - Dr. Jose N. Rodriguez Memorial Hospital is cut by ₱100M.
- **Annex A:** 3,185 amount rows (2,894 class and object rows mapped).
  - 1,675 match a House bill node peso for peso, at the cited page and line or a few lines off.
  - 47 add an expense class to an existing House line, 949 are Senate insertions and 177 are subtotals.
  - 19 are in Unprogrammed Appropriations or the DOE corporations' budgets, which our House tables don't
    parse.
  - 19 are unmatched and 8 cite a House amount that differs from the bill (typos in the Senate copy, listed
    in the CSV).
- **Explorer lines:** 902 House bill explorer lines change in the committee report; 3 sit under a changed
  heading whose split the report does not give. Every agency reconciles with the General Summary: its House
  total plus its changed lines, plus the money in lines the House bill does not have (Senate insertions,
  allowed only where Annex A inserts something for that agency), equals its committee-report total.

## How the matching works

- **Annex A → House tables:** a row cites the volume, the printed page (printed only when it changes, so
  it carries forward) and the line. It matches the House node (`data/hgab-lines/2027/tables-vol*.json`) at
  that place whose amount for the same column (PS/MOOE/CO/FinEx/Total, a fund line, or an object of
  expenditure) equals the cited House amount. `hb_doc` + `hb_pdf_page` + `hb_node_line` + `exp_cd` is the
  explorer's key for that line.
  - **Fallbacks, used only when the amount is equal:** the page either side (the Senate copy sometimes
    forgets a page change, e.g. BFAR objects on p. 166 cited as 165), and up to 4 lines off. The House
    bill prints DPWH activities twice, as sub-program and activity, and our parser keeps the first.
- **Annex A-4 → DPWH projects:** the House name plus the House amount is the key (8,682 exact).
  - Then fuzzy names with the same office, and one name being the start of the other. Our House titles
    sometimes carry coordinates or the next printed line on the end.
  - Then a large amount that only one row prints. A title on the last page is drawn twice over itself and
    reads as garbage.
  - All 8,713 Senate rows match. `house_row_split`: our row "Construction of Multi-Purpose Building,
    Poblacion West, Taysan, Batangas" (₱25M) is two printed lines in the House PDF, ₱15M and ₱10M
    ("Barangay Poblacion West"). **This is an error in our House data, from the upstream workbench.**
- **A-1 / A-3 → FMR / NIA:** name and amount, one-to-one, region first. Every House row matches (964/964 and
  828/828).
  - **Revision links (FMR):** a Senate insertion is linked to the nearest cut row above it in the same
    region that names the same municipality and whose site words are ≥ 80 similar. "Site words" are the
    places and features before the municipality, not "Construction of Brgy … FMR".
  - A looser rule linked different barangays in one town, so it is not used.
- **A-2 → HFEP:** the same facility name and component (abbreviations spelled out, province dropped), a hand pair
  (`SAME_FACILITY`), or a similar name (≥ 88) with the same kind of facility (hospital / RHU / health center), category
  and component in the same region (2026-12-28: "Health facilities per facility and component").

## Source quirks (in the Senate copy, not our parse)

- A few rows don't add up as printed:
  - "REPAIRS AND MAINTENANCE 23,683" (NMIS) prints no committee-report amount.
  - The DSWD Northern Mindanao centre is re-inserted with only a committee-report amount.
  - Two SUC "Supplies and Materials" rows print the amount on the line above.
- FMR region headings count gross increases and decreases; project rows print only the net, so the
  headings' increase and decrease columns don't sum. The House and Senate amounts do, region by region.
- NIA prints a big project as an activity (its name, then region headings). MARIIS and UPRIIS sit at
  region level.

## The site: `/senate/2027` and the Senate column on the House pages

`build_explorer_senate.py` and `build_site.py` (the last steps of run.sh) write `data/senate/2027/`, which the
pages read from R2 `senate/2027/`. `npm run upload:senate` publishes it (the House uploader with
`--out=data/senate/2027 --prefix=senate/2027/`). **Upload before the merge that ships the pages.**

| File | What |
|---|---|
| `overview.json`, `manifest.json` | whole-bill totals, the four programs, the report's documents; build info |
| `departments.json` | the General Summary by department and agency, pesos |
| `lines/<dept id>.json` | Annex A rows of one department (department ids are the House explorer's) |
| `explorer/<dept id>.json` | the Senate amount of every House explorer line that changes, plus agency totals |
| `<program>/projects.parquet`, `summary.json` | every House project, the Senate's insertions and the NEP-only projects (status `nep_only`): NEP, House, Senate, status; by region, program line, office; largest changes |
| `provisions.json` | Annex B, with the House bill PDF page of each cited page |
| `pdf/senate-cr-*.pdf` | the report, for page links |

Pages (`src/lib/senate.ts`, `src/components/SenateBits.tsx`, `src/pages/Senate*.tsx`), its own primary
nav tab "Senate Budget 2027":
- `/senate/2027/overview`: totals, the four programs, departments that change most.
- `/senate/2027/explorer` and `/explorer/:deptId`: each department's amendments as Annex A prints them, then
  the House bill's tree with a Senate column (`ExTree` with `senate` and `compare="house"`).
- `/senate/2027/:program` (`?view=overview|projects|changes`) and `/:program/p/:id`: project by project.
- `/senate/2027/provisions`, `/sources`, `/methodology`.

On the House pages: a Senate column on the explorer index and department pages (`compare` stays House vs NEP),
on the program project tables (a second query on the Senate parquet for the rows on screen), and an "In the
Senate committee report" box on each project page. The budget-stage timeline now has the Senate as current.
Everything carries the "Under citizen review" banner while `SENATE_UNDER_REVIEW` is true. Every Senate table and
figure shows the NEP beside the House bill and the Senate (Jason, 2026-11-20: "a full view"); Annex A rows take the
NEP amount of the House line they cite (`annex_a_nep.json`, from build_explorer_senate.py). A zero amount reads
"0" site-wide (`shortPhp`), not "0K". Every change is shown twice, amount and percent: "vs House bill" (Senate − House) and "vs NEP"
(Senate − NEP). The "only those that change" filters start off, so every department and line shows by default.
Unprogrammed appropriations have no NEP figure here (the explorer's NEP data leaves them out; they are the same in
both), so their "vs NEP" is blank rather than an addition.

Layout and navigation follow the House bill section (Jason, 2026-11-21: "the navigation for the pages is
inconsistent compared to the hgab version"): `SenateHeader` uses the House sub-nav's program labels and menus,
pages have the House bill's heroes, page trails and project page layout (`SenateRecord.tsx`).

**DPWH projects link to the reviewer** (`SenateDpwhProjects.tsx`, Jason: "link it to our reviewer so a project can
be reviewed"): every House DPWH project with its review status and a **Review** button (`/hgab/2027/review?p=<house
id>`); House projects not in the reviewer show "Not in the reviewer". Totals count each Senate row once; rows that
share one Senate row (one House row printed as two lines) carry `*`. Filters (Jason, 2026-11-21: "the review filters
doesn't fit well … only filter by Region, DPWH Office, Budget, Senate (rename to Changes, also add Inserted),
Documents"): four of the reviewer's (`FilterBar` with `only=`, from `src/components/ReviewFilterBar.tsx`, shared
with `HgabReview.tsx`) and **Changes**: the Senate status (`sv=`) and **Inserted** (`ins=yes|no`: a House line with
no NEP line, 6,193 DPWH projects, 3,078 of them removed). Reviewer steps the list doesn't show (red flags,
questions, review status) are ignored in its URL. The FMR, HFEP and NIA lists have Region and the same Changes menu
(`status=`, `ins=`); no reviewer link, the reviewer covers DPWH only.

**Department pages** (`SenateExplorerDept.tsx`, 2026-11-21, Jason: "the text is overwhelming especially the Annex
A"): the amendments read one line each, the activity or project with its region and office below, the expense class
as a tag (PS, MOOE, CO) and Inserted / Removed / New expense class tags; consecutive rows of one activity sit under
its name with their sum; the report's instruction ("Between lines 36 and 37, insert …") shows once; an agency folds
after 12 lines. All-caps names from the report are set in title case, keeping acronyms (`nameCase`). The section sits in a tinted
box (`.senate-annex-box`), each agency a white card, apart from "Every line" below (Jason: "a container … so it feels
like a different section").

**"Senate" on every page** (2026-11-21, Jason: "some people may get lost so it's important for the Senate pages
explicitly state Senate around"): page titles end "in the Senate" (programs, departments), section headings name the
Senate ("11 Senate amendments in Annex A", "Largest Senate cuts", "186 Senate amendments to the bill's provisions"),
and each project page carries a "Version: Senate committee report" label. Headings inside the Annex A box are small.

**Renamed, restored or a possible duplicate** (`pairs.py`; Jason, 2026-11-21: "Some FMRs, NIA, DOH are showing
inserted instead of renamed or have potential duplicates. It needs further checking"). The project annexes print a
corrected House project as a removal plus an insertion, and an NEP project the House dropped as an insertion:
- FMR: 178 insertions are paired with the removed House road they revise (`build_versions.py`: the annex's own link,
  then the same region and names >= 85 similar, or >= 75 with the same amount and municipality). They read as
  renamed, raised or reduced under the Senate's name. NIA has none (its insertions are other systems).
- 85 insertions are NEP projects the House bill doesn't have (FMR 72, NIA 8, HFEP 5): status **Restored from the
  NEP** (`restored`), one row with the NEP amount instead of an insertion plus an NEP-only row (`build_site.py`).
- Insertions that still look like a House project are flagged, not merged (`check_note`): 3 FMR possible
  duplicates; 15 HFEP components for a facility whose other component the House bill funds.
- 29 FMR pairs whose names differ more than a spelling carry a "check the pairing" note.
Every pairing and flag: `senate-2027-pairings.csv` in the dataset; `matched_by`, `check_id`, `check_note` on each
project. The list and project pages show the note (⚑). Totals and checks are unchanged.

**Pages on every list row** (Jason, 2026-11-21: "we need to display their page numbers in the lists, we need to make
it trustworthy"): the project lists (DPWH and the other three) have a Pages column, NEP p. · HB p. · Senate p., each
opening the PDF at that page (`SenatePages`), and the lists' CSVs carry them. FMR, NIA and HFEP rows had no House bill
page: the House data reads those programs from the second-reading copy, whose pages the third reading repeats
(`same_pages`), so build_site.py now cites the third reading at that page. **Page checks** (`page_check.py`, in
`build_downloads.py`): every page link is opened and must print the project's distinctive words (spaces ignored;
NEP OCR misreadings within ~75 similarity). 12 checks, one per program and document, non-blocking; misses go to
`senate-2027-page-misses.csv`. On 2026-11-21 all Senate, House bill and NEP links pass but 2: an HFEP NEP-only row whose
name our House data reads as "cYanmGtalo Tab]" (NEP p. 10: Governor Benjamin T. Romualdez General Hospital and
Schistosomiasis Center), an upstream fix for the House data.

**Status names** (Jason, 2026-11-21, again: the Senate's own projects in FMR, NIA and HFEP are **Documented addition**, not
"Inserted"; since 2026-12-09 **New Senate project**, as a DPWH one can be undocumented; "Inserted by the House" and the Annex A line tag keep their wording.) (2026-11-21, Jason: "rename Cut to Zero to Removed across pages"): Removed, Reduced, Raised,
Inserted (by the Senate), Renamed, Unchanged (`SENATE_STATUS`; the data keeps `cut` and `added`). In the Changes menu
every Senate status shows even at 0 (DPWH has no Senate insertions), and the House column reads "Inserted by the
House" / "Not inserted by the House".

**No "Changes" page** (2026-11-21, "we don't need the changes page anymore as it does both now"): the lists filter
by change, so `?view=changes` redirects to the list (`&status=` kept, as `sv=` on DPWH). Links into the DPWH list
use the reviewer's URL (`senateListPath`).

**Regions** (`regions.py`, Jason 2026-11-21: "why are so many regions with 0 numbers"): every project's region is
put in one form ("Region I", "Region IV-A", "MIMAROPA", "CAR", "NCR", "NIR", "BARMM"), as the DPWH data spells
them. Before, one region showed as two or three rows: FMR's NEP-only rows say "Region I - ILOCOS" where its House
rows say "REGION I - ILOCOS"; the NIA annex says "REGION 1", "REGION 4A" and "REGION IV-A"; HFEP's additions say
"Cordillera Administrative Region (CAR)" for the House rows' "CAR". The House bill's NIA rows have no region (it
lists them by sub-program), so they take the region the annex prints them under; rows the annex doesn't list take
their irrigation system's region when all its listed rows share one. 30 NIA rows (₱100M in the House bill, ₱1.24B
NEP) are left "Not recorded". The annex's MARIIS and UPRIIS headings count under Region II and Region III.

## The dataset: downloadable and verifiable

(Jason, 2026-11-21: "we need to have our dataset downloadable and verifiable.") `build_downloads.py`, the last
step of `npm run build:senate-cr`, writes `data/senate/2027/downloads/` (published with `upload:senate`):

- `senate-2027-projects` (21,098 rows: the four programs, NEP / House bill / Senate, status, inserted by the
  House, and the Senate, House bill and NEP page of each), `senate-2027-annex-a` (2,719 rows, as printed),
  `senate-2027-general-summary` (450 rows: totals, departments, agencies, sub-agencies, group headings, the
  DOE-attached corporate budgets regrouped) and `senate-2027-provisions` (186), each CSV (UTF-8 with BOM) and Parquet.
- `senate-2027-checks.csv`: 38 checks: 26 on totals and arithmetic, all passing (a failure stops the build), and 12 on
  page links (one per program and document, reported; see "Pages on every list row"). They cover the source PDFs' SHA-256, each program's House bill
  and Senate totals against the annex's printed total, row arithmetic, the General Summary's own sums (agencies
  only: sub-agencies and group headings would count twice), and the line-by-line Senate amounts against the
  General Summary. **A failed check stops the build.**
- `README.md` (data dictionary, caveats, how to verify), `manifest.json` (sources, tables, files with SHA-256),
  `SHA256SUMS.txt` (files and source PDFs: `sha256sum -c --ignore-missing SHA256SUMS.txt`), the ZIP, and
  `index.json`, the site's listing (with the ZIP's checksum, which the manifest inside it can't hold).

Annex A rows can't be summed: the report prints some insertions at more than one level (a project, its region, its
office, each with the same amount), so the dataset says so, and the totals come from the General Summary. While
building the checks, two SUC rows (Apayao State College, Ifugao State University, pp. 42-43) turned out to be
an unnamed +1,000 the parser had joined to the line below. `parse_annex_a.py` now joins amounts to the next label
only if they add up with its own House amount.

The page: `/senate/2027/data` ("Download data" in About, `SenateData.tsx`): the ZIP, each table's CSV and Parquet
with rows and SHA-256, the five ways to check, every check with its result, and the source PDFs' SHA-256.

## Executive report (unlinked)

`/senate/2027/report/*` (Jason, 2026-11-21: "an executive report of what was changed and our analysis based on that
data ... don't link it for now"): no menu, not in the sitemap, noindex (`seo.ts` and a robots meta tag). It looks like
the House bill review report ("make it look like our hgab's review report"): its own bar, pages listed on the left,
a notice box, cards and tables, with `hgab-review-report.css`. Eleven pages: Overview (key findings), The whole bill,
Largest amendments, Unprogrammed, Infrastructure programs, DPWH, District offices, Red flags, Documents, Provisions,
About this report. `SenateReport.tsx` renders
`senate/2027/report.json`, which `build_report.py` (after `build_downloads.py` in `build:senate-cr`) computes from
the published dataset and, for DPWH red flags and documents, the reviewer's `documents/review.json`. Sections: key
findings; the whole bill and departments; the largest single amendments (Annex A, one per printed amount, DPWH
apart); unprogrammed appropriations; the four programs; DPWH by origin (House insertion or NEP), program line,
multi-purpose buildings, region, district engineering office (office, not district: Lone/Shared shown); removed vs
kept by red flags and documents; the foreign-assisted projects raised; FMR, NIA, HFEP; provisions; what the report
does not say. The red-flag comparison is a pattern in the data, never the Senate's reason: the report gives none.
To publish it, link it from the Senate overview and drop `noindex`.

**Documents page** (`/senate/2027/report/documents`; Jason, 2026-11-27: "the document breakdown again ... similar to
the hgab report but include the Senate numbers ... 5 of 5, 4 of 5, 3 of 5, the tally based on the document count"):
the House bill review report's Documents page (`HgabReportPages.tsx`) with the Senate on every row. The tally by
document count (5 of 5 down to 0 of 5, then "not checked yet" and the total), complete/partial/none, each key
document with and without, where the files come from, House insertions against NEP projects, and regions; each row
reads left to right as three column groups (Jason, 2026-11-27: "add the remaining numbers after senate removal"):
House bill (projects, budget), removed by the Senate (share and count of projects, House bill budget) and remaining
after the Senate (projects kept, the Senate's budget for them, the change against the House bill; red when lower).
Small figures give each count's share of all House bill projects, then of all remaining ones (0 of 5: 13.0% of the
House bill's projects, 8.5% of what remains). The cards, the insertions table and the regions table carry the
remaining figures too. "Count documents from" switches between either source, the Senate copies and DPWH
Transparency (`?from=`), as on the House page. Figures: `report.json` `dpwh_documents`, from `documents()` in
`build_report.py`, one row per reviewer project (16,275; the six bill rows that print three projects twice keep
their own House bill amounts and split the Senate amount in the same shares, so totals equal the Senate DPWH
totals: ₱587.08B → ₱520.88B, 3,479 removed). The House-side counts and budgets were checked against the House
report's own `docTally` for all three sources (all equal). The Senate-copies view needs its note: DPWH gave the
Senate documents mostly for House insertions (86.7% of projects with Senate copies), which the Senate removes most
(49.7% against 6.7% of NEP projects), so there more documents go with more removals.

The same build (2026-11-27) fixed two things the reviewer's growth exposed: one row per Senate project in the office
table (three twice-printed projects counted twice), office and Central Office totals from every DPWH line (Central
Office ₱365.7B → ₱410.8B House bill, as the Senate rows give it), and the red-flag profile over checked projects only.

**Program cards on the overview** (Jason, 2026-11-21: "needs a better design. They are hard to understand. Will a pie
chart for each help as well?"): each program is two bars on one scale, House bill above and Senate below. What stays
is grey on both; what the Senate removes (projects removed, and the reduced part) is red on the House bar; what it
adds (raises, insertions, restored NEP projects) is coloured on the Senate bar. Each part has a plain sentence with its
count and amount, and the NEP is a line under them. Not pies: a pie splits one total, and the Senate both takes from
the House budget and adds from outside it; four pies of different sizes don't compare.

## Leaderboards

`/senate/2027/leaderboard` (Jason, 2026-11-21: "Next is work on leaderboards, our reports are a good start"; "Leaderboards"
after "Line by line" in the Senate sub-nav). 18 boards in three sections, ranking what the executive report analyses:
- **The big picture:** House bill budget the Senate removes, by region, and the share removed.
- **The Senate against the House bill** (DPWH, by office): most budget removed, largest share removed (offices with
  ₱1B+), most projects removed, most House insertions removed, most House insertions kept, largest Senate DPWH
  amounts, biggest increases over the NEP.
- **The whole bill:** departments (₱ and % with a ₱1B floor), agencies and Annex A lines by the Senate's change, and
  the largest lines the Senate inserts.

Data: `build_leaderboard.py` (in `build:senate-cr`) writes `senate/2027/leaderboard.json` in the House leaderboard's
shape. It reuses `data/hgab/2027/leaderboard.json`'s 190 office groups and people (Lone/Shared, never split) and adds
a `senate` block to each. The block holds the Senate DPWH rows under the label the House bill lists for the office
(`districts.json` 2027 hgab3 `matched_label`). Entries + Central Office tie out to the program totals (the build
checks). The Senate figures count every House bill DPWH line under the office, so 23 offices' House totals differ
slightly from the House boards, which hold out lines that changed office.

Page: `SenateLeaderboard.tsx`, with the House pieces (`BoardTile`, `PlaceCell`, `ValueCell`, `BoardPager`, ...) given
the Senate boards and address through `LeaderboardSiteContext` (`src/lib/leaderboard-site.ts`; the House's by
default). Its tables show the House bill and the Senate beside the ranked figure. Boards: `src/lib/senate-leaderboard.ts`
(`BoardDef.residual` gives each its "not in any district" footnote).

**Titles in plain words** (Jason, 2026-11-25: "Titles like this are too complex for some filipinos"): about seven
everyday words, past tense, "Senate" in each, "%" not "share", "biggest amount" not "most budget" ("most amount" isn't
English), "House-added projects" for House insertions, "the President’s budget" for the NEP, "budget items" for
budget lines; "removed" for DPWH projects taken out, "cut" for budgets that shrink. E.g. "Biggest % of budget removed
by the Senate" (was "Largest share of the House bill budget the Senate removes"). Subtitles keep the exact
definitions. Board ids, links and image file names are unchanged.

**Share images** (Jason, 2026-11-25: "does not have the downloadable versions similar to hgab's leaderboard. Add an
option for them per each"): every Senate board page has the House board page's image panel: a preview, four shapes
(portrait 4:5, square, story 9:16, link 1.91:1), the region for office boards, Download image, Share (where the
browser can share files) and Copy link. The House renderer draws them (`HgabShareCard`, `hgab-share-render.ts`); each
Senate board carries a `share` block (`BoardShare` in `hgab-leaderboard.ts`, set by `shareOf` in
`senate-leaderboard.ts`): the Senate source line, the Senate board's link, a short people note and disclaimer for
the office boards, and `bettergov-senate-cr-2027-<board>[-<region>]-<shape>.png` file names. House boards leave
`share` unset, so their images are unchanged. No pre-rendered link previews (og images) for the Senate boards yet.

**NEP, House and Senate on every image** (Jason, 2026-11-25: "for the graphic we need to show the nep, house, senate
amounts so there's a reference"): each Senate board also carries `stages` (`BoardStages` in `hgab-leaderboard.ts`,
set by `stagesOf` in `senate-leaderboard.ts`). Office and budget-item rows, and the #1 spotlight, get one more line,
"NEP ₱369M → House ₱4.74B → Senate ₱892M" (the Senate's amount darkest, drawn arrows); region boards get NEP, House
and Senate columns. Office figures are the `senate` block's (`nep_php`, `house_php`, `senate_php`), regions' the
same, departments', agencies' and lines' the whole-bill rows'. A dash is "no matching line in that version"
(a Senate-only line has no House amount; a line the NEP data does not match has no NEP amount); the agency and
line boards' images say so in their notes. Where the line under the value only repeats these amounts (Biggest DPWH
budgets after the Senate, Biggest increases over the President's budget, all whole-bill boards) the image leaves
it out. The extra line costs rows: "Biggest amount removed" holds 6 offices in portrait (was 8), 3 in square (5),
7 in story (10), 2 in the link preview (3). Region cards step their rows down (to 92% or 85%) rather than cut a
region. Alt text gives the three amounts for the top three.

**Red for cuts, green for additions** (Jason, 2026-11-25: "If the numbers went down in senate, show the numbers as
red. Green if it increased. I want the highlight/emphasis of what was changed by the Senate"): each Senate board has a
`tone` (`BoardDef.tone`). Boards of what the Senate removed (the two region boards, the three "removed" boards, House-
added projects removed) are red: figures, bars, tile bars. "Biggest new items the Senate added" is green. "Biggest
DPWH budgets after the Senate" colours each office by its Senate amount against the House bill's. Changes keep their
sign's colour (cuts red, increases green). Everywhere, the Senate amount itself is red when it is below the House
bill's and green when above: the images' "NEP → House → Senate" line and Senate column, and the Senate column of the
page tables (`.hgab-lb-senate`). Helpers: `stageChange`, `changeTone`, `valueTone` in `hgab-leaderboard.ts`. House
boards have no `tone`, so their colours are unchanged. "Kept for House-added projects" stays blue: nothing changed.

The whole-bill rows' NEP (`build_leaderboard.py`): departments from the General Summary; agencies from the House
bill boards' agency rows (`data/hgab/2027/explorer/boards.json`, matched on department and House bill amount, the
name where that is not enough; 361 of 364, adding up to each department's NEP); Annex A lines from Annex A, null
where the NEP has no matching line (450 of 912). Unprogrammed appropriations take the NEP's printed
₱111,984,494,000 (NEP Vol. III, p. 961; the fund-101 NEP data has none, and the House bill keeps the same amount),
so the whole-bill NEP total equals the House bill's, ₱4,606,066,495,000.

## Districts

`/senate/2027/districts` and `/senate/2027/districts/:id` (Jason, 2026-11-23: "Next is do the district, similar to HGAB's
district pages"; a "Districts ▾" menu after "Leaderboards" in the Senate sub-nav, as the House bill's, with the three views;
the phone drawer has the same group). They mirror the House bill's district pages and
read the House district index (`data/hgab/2027/districts.json`: districts, offices, tiers, representatives) beside the
Senate layer `senate/2027/districts.json`.

- **Data:** `build_districts.py` (in `build:senate-cr`, after the leaderboards) joins the Senate DPWH rows to each office
  by the label the House bill lists for it (2027 hgab3 `matched_label`, as the leaderboards). It holds out the lines the
  House pages hold out of every district (office changed between the NEP and the House bill: 67; no office: 3).
  - Per office: House bill and Senate amounts, the report's status (unchanged, renamed, cut to ₱0, reduced, raised),
    the House insertions (the comparison's house_only_candidate, fuzzy_candidate and ambiguous traces) cut and kept,
    and its eight largest cuts.
  - `residual`: the money on no district card, split as the House index splits it (Central Office, regional offices,
    offices not placed, office change, no office); `regions` (each office once); `placed`: projects placed in each
    legislative district (`data/hgab/2027/locations.json`).
  - The build stops unless every office's House figure equals the House index's `fy2027.hgab3_php`, the money on no card
    splits as the House index's 2027 House bill residual, offices plus residual equal the DPWH program in both
    documents, and a cut row is at ₱0 and only those.
- **Figures (2026-11-23):** on district cards ₱174.8B in the House bill → ₱137.3B in the report; 2,879 projects cut
  (₱37.5B). On no card ₱412.2B → ₱383.6B (Central Office ₱408.2B → ₱381.0B). Placed in a district: 15,122 projects,
  ₱466.7B → ₱388.9B.
- **Pages** (`SenateDistricts.tsx`, `SenateDistrict.tsx`, `src/components/SenateDistrictBits.tsx`,
  `src/lib/senate-districts.ts`, `src/senate-districts.css`). Jason, 2026-11-23: "the senate's design district is
  different, where are the cards??" The Senate pages draw the House bill's own district components, not copies:
  - **How:** `src/lib/district-site.ts` holds a `DistrictSiteContext`. The House cards, list (`DistrictsCardsList`,
    exported from `HgabDistricts.tsx`) and sidebar read their addresses, the card's first tab, extra figures, sort
    labels and metrics, sidebar figures and the list's words from it. With no provider they draw the House bill's site
    (registered by `HgabDistrictBits.tsx`), so the House pages are unchanged. `SenateDistrictsProvider` sets the
    Senate's, and the Senate data through `SenateDistrictsContext`.
  - **The index** has the House pages' three views:
    - Overview (`SenateDistricts.tsx`): KPIs, where the DPWH budget sits, regions.
    - District Engineering Offices (`?view=list`): the House district cards, sidebar, filters, region grouping and
      browse-by-office. What the cards show on the Senate list:
      - the first tab, "2027: House bill vs Senate" (`SenateOfficePanel`): House bill → Senate and the net change; a
        bar of the budget the report moves (cut, reduced, raised); a cell for each status in the House panel's colours
        (cut as a deletion, reduced as a decrease, raised as an increase, renamed as scope review); and the House
        insertions it keeps.
      - the History tab gains a fourth figure, "2027 Senate", with its change from the House bill.
      - the sorts "Largest Senate committee report amount" and "Biggest cut from the House bill".
      - the sidebar's and each region heading's figures are the Senate's.
      - a card's "Projects" link opens the office's projects in the Senate project list.
    - Legislative Districts (`?view=list-legislative`): projects placed in each district, still a table; each row
      has its `#d-<district>` anchor so the cards' "This district's own projects" links land on it.
  - **A district page** (`SenateDistrict.tsx`) has the House district page's layout: the sidebar (Senate links and
    figures), the representative (portrait, or each member when the seat lists two), "Whose budget is this?", KPIs.
    Then each office in the House page's office section:
    - its Lone / Shared badge and the districts it shares;
    - what the report does with its projects (KPIs and a table by status), its insertions cut and kept;
    - its largest cuts (to their Senate record pages) and a link to its project list;
    - its budget since 2020 (the House page's history table and chart).
    The page ends with the projects placed in the district, "How to read this page", and a link to the House bill page.
  - Every page carries the compact "Under citizen review" banner.
- **The leaderboards** now link each place to its Senate district page (`senate_href` in `build_leaderboard.py`), not the
  House bill's. Upload `leaderboard.json` after the merge that ships the routes.

## Not done yet

- Not in the API, MCP or D1; no link-preview images or share cards for the Senate pages.
- Maps for the Senate version; flood control and foreign-assisted pages don't have a Senate column yet (the
  multi-purpose buildings pages do: PR #112).
- The Senate district pages have no map, and the Legislative Districts view is a table, not the House bill's placed-project cards.
- Unprogrammed Appropriations and DOE corporations: Annex A rows are parsed, but our House tables don't
  hold those sections.
- Annex A-3B (the NIA watershed list) and Annex A-5 (TIEZA/TPB pages) are not parsed into rows.
- Annex B is text only, keyed to House page and line; we don't hold parsed House provisions to diff against.
