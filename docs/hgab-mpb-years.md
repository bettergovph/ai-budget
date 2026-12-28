# Multi-purpose buildings map, FY2015 to FY2027

`/gaa/multi-purpose/map` ("Map of every line" in the sub-nav's Multi-purpose buildings menu) shows every DPWH multi-purpose
building line in every budget we hold on one map and in one list: the FY2015 to FY2026 enacted budgets (GAA), the
FY2027 NEP and the House bill. Budgets before FY2015 do not list multi-purpose buildings by name (see "Earlier years"). It sits under the multi-purpose page (`/gaa/multi-purpose`), whose chart has
the same years as totals; the MPB card links to the map.

- Data: `npm run build:hgab-mpb-years` (`scripts/hgab-mpb-years/run.sh`, about 75 s; the first run also reads the
  2023 PSA shapefiles once, about 90 s, and caches the centroids in `/tmp/hgab-mpb-years-cache/`).
- Contract: `src/lib/hgab-mpb-years.ts` (pure: the page, the Worker's SEO code and the verifier import it).
- Page: `src/pages/HgabMpbYears.tsx`; map: `src/components/MpbMap.tsx` (MapLibre GL, lazy-loaded with the page);
  colours: `src/components/mpb-map-style.ts`; styles: `src/hgab-mpb-years.css`.
- Checks: `npm run verify:hgab` has a `mpb-years/` section (18 checks), recomputed on its own path.
- FY2019 reader: `scripts/hgab-mpb-years/gaa2019.py` (run it on the text file to print its reconciliation).

## Outputs (`data/hgab/2027/mpb-years/`, published with `upload:hgab`)

| File | What |
| --- | --- |
| `lines.json` | Every line (80,286), one array per line with dictionaries for places, offices, PAPs and legislative districts; FY2027-only fields next to last, then `gaa_page` (FY2019 only), trailing nulls dropped. Readers read columns by name, so a column added last changes nothing for them |
| `summary.json` | Per budget: lines, pesos, the scope rule, how lines were placed, flags, the reconciliation with the multi-purpose chart; the builder's checks; the pinned source files with SHA-256 |
| `districts.geojson` | The 254 legislative district outlines from the source's PSGC2LEG build, simplified to about 100 m |
| `lines.csv` | Every line, every budget, UTF-8 with BOM (26 MB); the page also builds a CSV of the lines on screen |

## Sources by year

| Years | Source | Grain |
| --- | --- | --- |
| FY2015–FY2018 | The GAA history release (`data/gaa-history/parquet/gaa-YYYY.parquet`): DBM's technical GAA files (2015 CSV, 2016–2018 spreadsheets). The release marks them `source_normalized_pending_pdf_reconciliation` | One row per code, office, fund and object; summed per code (a code split over several offices would show the largest, counted in `multi_office_lines`; 3–11 codes a year are split, none of them multi-purpose building lines) |
| FY2019 | DBM's technical GAA for DPWH (TechGAA2019/DPWH/A.pdf, 1,527 pages), read from the release's text of it (`text/2019/32c79a9eba5fd2a5144e522c.txt`) by `gaa2019.py`. The release itself holds FY2019 DPWH at agency level only | One line per code. Every project group in this edition sits under the Central Office, so FY2019 lines are placed by title only |
| FY2020–FY2026 | The site's GAA extracts (`data/18`) | One line per code |

FY2019 checks (the build fails otherwise): the 21,653 lines read add up to ₱454,016,273,000, the DPWH total the document
publishes; every one of its 67 Operations headings equals the lines under it (by its own code, or a program's over its
PAPs). One heading disagrees with the document's own "New Appropriations, by Program" table: 300200 (CONVERGENCE AND
SPECIAL SUPPORT PROGRAM) prints ₱32,211,352,000, the table ₱30,311,352,000; the lines equal the table, the heading counts
its own ₱1.9 billion group twice. The text has pages printed from DBM's web viewer: an indented code and a stray
`eappro.dbm.gov.ph` line, both handled. Each line keeps the page its code is printed on (`gaa_page`, the CSV's
`gaa_pdf_page`): the text ends every page with a form feed, and `2019:pages` checks each code is on its page. Checked
once against the document itself (`pdftotext -layout` of A.pdf): all 21,653 lines' codes are on their page. The technical edition's DPWH total is ₱95.4 billion below the Volume I
summary (₱549,390,514,000), recorded by the release; about the size of the reported FY2019 veto, not confirmed here.

FY2017: DBM's technical file lists 3,165 more items whose titles name a multi-purpose building (the same title rule) at ₱0 (`AMT`, `NEW_SPENDING`
and `HARD_CEILING` all 0); they are left out, as ₱0 codes are in every year (`listed_at_zero`).

## Earlier years

The release has FY2000–FY2008 and FY2014 at agency or program level only (2001, 2004 and 2006 were reenacted), and its
text of those budgets names at most 29 multi-purpose buildings a year. FY2009–FY2013 list program and area lines
with 0–17 titles naming a multi-purpose building a year, mostly DPWH's own office buildings. None are on the map.

## Which lines

The source workbench's MPB scope rule (`buildMpbLegislativeLens.in_scope`), applied to every budget. A line is in
when either holds:

- **PAP**: it sits on a multi-purpose building budget line. GAA: BIP 300226 and SIPAG 300220 from FY2022, the Local
  Program's MULTIPURPOSE / FACILITIES lines 300103 and 300104 in FY2018–FY2021 (FY2015–FY2017 use an older code set
  with no such line, so they are in by title only) (the codes of the multi-purpose page's
  chart, `BIP_CODES.mpb`, `SIPAG_CODES.mpb`, `LOCAL_MPB`). FY2027: `BIP - Multi-Purpose Buildings/ Facilities to
  support Social Services`.
- **Title**: its title names a multi-purpose building or hall (`mpb_title_scope()`, imported from the source), under
  any PAP: evacuation centres, government buildings, military facilities and so on.

From FY2020 the PAP lines add up to the chart, to the peso; the builder and the verifier both check it (the chart
starts in FY2020). FY2015–FY2018 lines equal the release amount for amount, and the FY2019 PAP lines equal the two
headings its text prints (₱13,173,063,000 + ₱27,505,141,000), both checked by the verifier on its own path. The
title-only lines (1,082) are extra, so the map's totals are larger than the chart's. A GAA line is a UACS code with
an amount in that year (the PAP tables carry earlier codes forward at ₱0; those are not lines). FY2027 is the
source's comparison rows: a row in both the NEP and the House bill is one line with two amounts.

## Where each line goes

First that works, as Jason set it (2026-11-02):

1. **GPS published in the title** (`scan_gps_inventory.analyze_text`; when it finds no pair at all, `WIDER_GPS` in
   `build.py` reads pairs it skips: written with a space, a slash, N/E letters or a ˚ ring for the degree sign, two
   numbers of at least four decimals, a Philippine latitude and longitude in either order; 207 FY2026 and 4 FY2027
   lines, flagged `gps_wider_reader`). A pair is dropped when it lies outside
   112–127°E, 4–22°N (the source's 116–127°E screen, widened west for the Kalayaan Island Group: Pag-asa is at
   114.28°E) or more than 0.02° (about 2 km) from every legislative district outline, that is out at sea. A line
   whose pairs are all dropped falls through to step 2 and is flagged `gps_not_drawn`.
2. **The place the title names** (`locations.Matcher.match`, `location_evidence_v6.5`, with the office's region and
   province as hints, as the source's master list calls it): a barangay, else a municipality or city, else a
   province. Several places: the one specific place when the rest is province context (an independent city written
   with its old province, "Barangay 29, Bacolod City, Negros Occidental", which the source's shared method names
   as the normative reading), else the town they share, else the province they share. Drawn at the centre of the
   place's 2023 PSA outline (`buildMpbPsgcApproxOverlay.resolve_centroid`; a barangay with no outline falls back to
   its town, a town to its province). FY2027 uses the source lens's `row_psgc` through the same function.
3. **The DPWH office (DEO)**: the legislative district it serves, or the union of the districts a shared office
   serves (from `districts.json`, joined on the GAA label per year).
4. **The region**: the office's region (never the Central Office's), else a region the title names
   ("… Evacuation Centers - Region VIII").
5. **Nowhere**: listed, not mapped (1 to 21 lines a year, mostly Central Office lines that name no place).

The legislative district of a line is a separate lookup, in the source's order: the title's place (PSGC2LEG; split
cities by barangay; a province only when it is one district), else the GPS point (inside one district outline),
else an office that serves one district. FY2027 keeps the source lens's district resolution
(`title_psgc`, `deo_to_leg`; `deo` and `region` rows get none).

Placement by year (2026-11-02 build): FY2020–FY2025 place 96–97% of lines at a barangay, town or city from the title alone;
FY2026 has GPS in 79% of titles; FY2027 House bill 30% GPS, the rest almost all by title.

## Text repairs, district qualifiers and the Maguindanao rule

FY2015–FY2017 titles often end a place with the legislative district of the time ("San Luis, Pampanga 4th LD",
"Mandaluyong City Lone District"). `DISTRICT_QUALIFIER` sets it aside before matching, not in the title shown; it
moved FY2015 lines placed by office from 211 to 69. The map uses today's districts, from the place.
FY2015 titles carry their program in front ("Local Infrastructure Program - Construction of …"); it is kept as the
line's PAP and taken off the title.


The GAA extract has garbled characters. Exact character rules (`GAA_TEXT_REPAIRS` in `build.py`) fix them before
matching and for display, never a place name; the published text stays in the CSV (`title_as_published`):
`±` for ñ between letters ("Las Pi±as", 456 lines), byte-order marks, `\x96` and ` û ` for dashes, `Æ` for an
apostrophe, a stray trailing `á`, `ň`/`ń` for ñ, and Cyrillic look-alikes in "Davao deОго". Titles from before 2023
that say "Maguindanao" (split by RA 11550) are matched as the successor province that holds the named town, when
exactly one does (`maguindanao_successor`, about 230 lines).

## Flags (per line, shown under the line)

| Flag | Meaning |
| --- | --- |
| `gps_not_drawn` | A published GPS pair lies outside the country or out at sea; not drawn, not used |
| `gps_district_differs` | The GPS point lies in another legislative district than the title's place |
| `office_elsewhere` | GAA: the title's place is in another province than the one the DEO is named for. FY2027: the source's `office_location_mismatch` |
| `maguindanao_successor` | See above |
| `text_repaired` | A character repair changed the title |
| `gps_wider_reader` | The GPS pair was read by `WIDER_GPS`, not the source's reader |

`office_elsewhere` compares provinces, not districts: offices served other districts before the 2025 crosswalk,
so a district comparison flagged hundreds of ordinary FY2020–FY2022 lines.

## The map

MapLibre GL 6 over CARTO's Positron basemap (the source's map uses CARTO Voyager; Positron is greyer, so the data
reads). The basemap and its fonts load from `basemaps.cartocdn.com`; if they fail the page says so and the list
still has every line. Districts are shaded in red by amount in the chosen years (Jason, 2026-11-02): the campaign
red `#d62828` mixed light to dark as the site mixes its blue ramp, five quantile classes, fading at street zoom.
Marks: GPS (blue dot), a place a title names (white ring sized by its lines), an office area or region (grey disc),
groups (dark ink, with the lines they hold). No mark covers another at any zoom (Jason, 2026-11-02: numbers beside
each other, not stacked; then "I want it unstacked"). `src/lib/mpb-dodge.ts` lays out every mark for each whole zoom
level in world pixels, so a layout holds for any view at that level and up to the next (zooming in only pulls marks
apart); the map lays out again at each level (30–100 ms for every line in every year) and keeps each level's layout
until the filters change. Marks are set one at a time, most lines first (from zoom 12, GPS dots first: they are
exact). One that touches nothing stays where it belongs. From zoom 10 one that touches moves to the nearest free spot,
pushed away from what is in its way, with a thin line back: up to twice its radius at zooms 10–11, up to 240 px from
12. With no room that near it joins the nearest mark in a group, which takes in whatever its disc then touches. Below
zoom 10 a mark within 24 px of another joins it and a group sits at the middle of its lines: about as many groups as
MapLibre's clustering at 42 px gave (37 at zoom 5, 3,827 at zoom 9), but never touching (MapLibre's could). Every mark
has its own spot from zoom 12; at 11, 734 groups remain where places are densest (136 in Metro Manila), at 10, 1,409. A group counts
its places' lines and each GPS line once, however many of the line's points it holds (122 lines publish several
points; their first point carries the line). Clicking a group zooms to the box around its marks. Metro Manila is why
groups stay below 12: packed side by side, its 1,014 rings would sit up to 8 km from their places at zoom 11; at 12 the
furthest moves 1.6 km. What is picked is blue: the mark picked, on the map or from the list (ring
on a white halo, wherever the mark is drawn), and the district clicked on the map (outline). Against every red step, worst colour-blind ΔE (dataviz
validator, target ≥ 8): blue 25, grey 10, ink 9.3 (with a white edge). Colours live in `src/components/mpb-map-style.ts`. One control row scopes the map and the list; a
district or place picked on the map narrows the list only. Every control is in the URL (`years`, `stage`, `q`,
`region`, `placed`, `rule`, `district`, `place`, `sort`).

## The Senate committee report (2026-11-23)

The third 2027 stage (Jason: "we need to add the senate committee report across pages"). The map's build is unchanged;
`loadMpbYears` also loads the sidecar `senate.json` (`npm run build:mpb-senate`, see `docs/hgab-mpb-compare.md`),
applies it to the lines (`applyMpbSenate`) and adds a Senate budget counted from them (`senateBudgetStat`: the lines the
report keeps, at its amounts, placed as they are; the 1,800 it cuts are its "listed at ₱0"). Without the file the page
shows the House bill and the NEP only.

- **2027 stage:** House bill · NEP · Senate (`?stage=senate`; `Stage2027`, `lineAmount`). The Senate bar is
  `--hgab-hy-senate`; picking it shows the compact "Under citizen review" banner.
- **What the report did to each line, as a tag** (2026-11-30, Jason: "We need to have the labels such as removed,
  renamed, etc... so the distinction is clearer"). `SenateTag` in `HgabMpbYears.tsx`, in the list, the picked-place
  panel and the repeats rows; each tag links to the line's Senate committee report page (`senateRecordPath`), where a
  renamed line shows its new title:
  - on the Senate view, every line it keeps: "Unchanged" (not listed in the report, so its House bill title and amount
    stand), "Renamed" (same amount, new title), "Reduced from ₱…", "Raised from ₱…";
  - on the House bill and NEP views, a line it cuts: "Removed by the Senate" (was "Cut by the Senate").
  - "Unchanged" was "Kept as is" in the first draft (Jason, 2026-11-30: "unchanged sounds good"); the Senate district
    pages' status tables and card cells use the same words, "Unchanged" and "Renamed" (`SENATE_STATUS_WORDS`, was "Kept,
    renamed"; `SenateDistrictBits.tsx`).
  - On the Senate view, a picked place or district also lists, under "Removed by the Senate", the House bill lines there
    that the report cuts to ₱0, which are not on the Senate map (`removedLines`; not with the repeats or contractor
    filters).
  - Example: Barangay Poblacion, Banate, Iloilo. The report lists one line there, the ₱25.5M multi-purpose building
    (house-reading:14231), renamed with coordinates 11.003200, 122.817776. It does not list the two ₱25M evacuation
    center lines (14227, without coordinates, and 14228, with 11.0032, 122.8178), so both keep their House bill amount:
    "Unchanged", not removed.
- **The placement table** gains a "2027 Senate committee report" row; the build's own totals (lines placed by name, the
  ₱0 items, the Maguindanao flag) leave it out.
- **The CSV of the lines on screen** gains `senate_php` and `senate_status` after `house_bill_php` (the build's lines.csv
  does not; the Senate CSV is `senate.csv`).
- **The hero:** "…and 5,807 in the 2027 House bill; the Senate committee report keeps 4,007".

verify:hgab checks the Senate bar and placement row against the sidecar (`verifyMpbSenate`).

## The bicam report (2026-12-27)

The fourth 2027 stage (Jason: "We need our infrastructure pages to now include the bicam values as well"). `loadMpbYears`
also loads `bicam.json` (`npm run build:infra-bicam`, see `docs/hgab-mpb-compare.md`), applies it (`applyMpbBicam`) and
adds a bicam budget counted from the lines (`bicamBudgetStat`: 6,271 lines, ₱101.2B; the 133 House bill lines it doesn't
fund are its "listed at ₱0"). The 577 lines only the bicam has (384 added by the Senate, 193 new in the report) join the
map with `cls: 'bicam_only'`, placed by the same chain as every line; their titles link to their row in the bicam's DPWH
list (`lineSource`). Without the file the page shows three stages.

- **2027 stage:** House bill · NEP · Senate · Bicam (`?stage=bicam`). The default is the bicam since 2026-12-28 (Jason: "it should default to the bicam now"; the House bill before, and still when `bicam.json` is missing), so `?stage=house` asks for the House bill. The bicam bar is
  gold (`--hgab-hy-bicam`, #d9a400).
- **Tags** (`BicamTag`, beside `SenateTag`, in the bicam's yellow; each opens the line's row in the bicam's DPWH list):
  on the bicam view every line it funds says what the bicam did ("Same in the bicam", "Restored from House", "New amount
  in the bicam from ₱…", …, from `MOVE_LABEL`), and a line only it has says where it came from ("Added by the Senate",
  "New in the bicam report"); on the other views, a line it doesn't fund says "Not in the bicam".
- On the bicam view a picked place or district lists, under "Not in the bicam", the House bill lines there it doesn't
  fund (as the Senate view's "Removed by the Senate").
- The placement table gains a "2027 bicam report" row; the hero leads with the bicam ("…and 6,271 in the 2027 bicam
  report; the House bill had 5,807, the Senate committee report 4,007"); the CSV of the lines on screen gains `bicam_php`
  and `bicam_status`. Logged under "Changes to this page" (2026-12-27).

## Repeats

Jason (2026-11-02): group repeat projects per title and per barangay. Computed in the browser over the lines the
control row selects (`repeatGroups` in src/lib/hgab-mpb-years.ts); a "Repeats" select narrows the map, the list and
the CSV to them, and a "Repeats" section lists the groups (by budgets, then lines, then pesos), each opening to its
lines (30, then "Show all").

- **Same title**: `titleKey()` sets aside case, accents, punctuation, "multi-purpose"/"MPB"/"Bldg."/"Brgy."
  spellings, phase numbers and printed GPS. Words that change the work (construction, completion, repair) and the
  building in brackets stay. The key is joined to the line's place (or its office when the title names none), so a
  generic title never groups different places. On every year with the House bill: 4,778 groups.
- **Same barangay**: lines placed at a barangay the title names (GPS lines keep their title's barangay). Lines placed at
  a town or wider are not grouped. Addition Hills, Mandaluyong leads: 117 lines in all 13 budgets.
- Amounts add across years; FY2027 counts at the stage chosen. The page CSV adds `same_title_lines`,
  `same_barangay_lines` and `same_title_key` for the lines written.
- A repeated title can be phases of one building or repairs: the page says so, and calls nothing irregular.

### Where each line is printed (proof it exists)

Jason (2026-11-06): "link them as well to prove that they exist … see their contract id". Every title on the page (the
Repeats groups, the list, the map's panel) links to where its budget prints it (`lineSource`):

| Budget | Link | Holds |
| --- | --- | --- |
| FY2027 | `/bicam/2027/d/department-of-public-works-and-highways?item=dpwh:<row>`, its row in the bicam report's DPWH list (since 2026-12-28, Jason: "The DPWH projects need to point to the bicam dpwh"; the record page `/hgab/2027/dpwh/p/<row>` before) | Its NEP, House bill, Senate and bicam amounts and the page of each; every NEP and House bill DPWH project is a row of it |
| FY2020–FY2026 | `/gaa/<fy>/18/18-001/18-001-<code>`, the project in the GAA browser | DBM's GAA extract: title, office, amount. Every map line is under the Office of the Secretary (agency 001); a few codes keep the extract's trailing spaces, so the id is URL-encoded |
| FY2015–FY2018 | `/gaa/<fy>/records?scope=current_new_appropriations&view=records&department=…DPWH…&q=<code>` | The record in the GAA records, with DBM's file named. The records search matches `fpap_code` for this (src/lib/gaa-history-query.ts) |
| FY2019 | DBM's technical GAA, `A.pdf#page=<gaa_page>` (a new tab) | The page the code is printed on |

The Repeats groups add a "DPWH contract" column: the contract matched to the line (contractors/mpb-links.json,
FY2020–FY2026), linked to DPWH's transparency portal (`DpwhContractLink`), with the match note. verify:hgab checks every
link holds its line: the browser's project amount for amount (data/18/fpaps.json), the records by code in that
department and scope amount for amount, the FY2019 page prints the code, the FY2027 record exists.

## Refresh

```sh
UPSTREAM_GIT=/tmp/dpwh-nep-review/repo npm run build:hgab-mpb-years   # or without UPSTREAM_GIT: raw.githubusercontent.com
npx tsx scripts/verify-hgab.ts --no-pdf
```

To move the pin, change `COMMIT` in `scripts/hgab-mpb-years/upstream.py`. The build fails unless: the PAP lines
equal `history.json` in all nine budgets; the lens was built from the pinned `comparison_projects_2027.json`
(SHA-256); our `dpwh/projects.parquet` equals those comparison rows (title, NEP, House, PAP) for every FY2027 line;
every line is placed exactly once; the lens's GPS points are all accounted for (drawn or at sea), apart from
the pairs `WIDER_GPS` adds for rows the lens has none for.

Publish only this folder (the shared data tree holds other branches' files): copy `mpb-years/` into an empty
staging tree and run `npm run upload:hgab -- --out=<staging> --skip-verify` after a full verify passes.
