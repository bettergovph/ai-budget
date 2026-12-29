# Budgets side by side on maps: multi-purpose buildings and flood control

Two pages, one design (`CompareTopic` in `src/lib/mpb-compare.ts`):
- `/gaa/multi-purpose/nep-vs-house-bill`: the 2027 NEP, the House bill, (since 2026-11-23) the Senate committee report
  and (since 2026-12-27) the bicam report, four maps. It's in the Multi-purpose buildings menu → "NEP, House bill, Senate
  and bicam". See [The Senate committee report](#the-senate-committee-report) and [The bicam report](#the-bicam-report).
- `/gaa/flood-control`, "Flood control projects are back": 2025, 2026, 2027 (NEP and House bill) and the bicam report,
  four maps; see [Flood control](#flood-control) below.

Jason (2026-11-05): "a different page side by side comparison of 2027's NEP vs HGAB for multi-purpose buildings … more
points visible in the philippines to demonstrate the density and intensity of the changes … numbers visible as I would
be publishing the page and take a screenshot of the section … Poster can follow after. We need the map view for visual
impact."

## The Senate committee report

Jason (2026-11-23): "We need to add the Senate CR on the MPB pages". The Senate Committee on Finance's report on HB 10858
(`docs/senate-cr-2027.md`) is the third 2027 stage on the multi-purpose buildings page.

- **Data:** `npm run build:mpb-senate` (`scripts/build-mpb-senate.ts`) joins the Senate report pipeline's DPWH mapping
  (`data/senate-cr/2027/dpwh_senate.csv`, `npm run build:senate-cr`) to the map's FY2027 House bill lines by id and
  writes a sidecar, so the map isn't rebuilt: `mpb-years/senate.json` (one row per House bill line: Senate amount, status,
  the report's Annex A-4 page; totals; checks; the CSV's checksum) and `mpb-years/senate.csv` (14 columns, for download).
  The build stops unless every House bill line has a row at the same House amount, every status is known, a cut line is
  at ₱0 and nothing else is, and the report adds no DPWH project (it adds none).
- **The page** (`loadMpbCompare` applies it with `applyMpbSenate`; `MpbLine.senate`, null when cut):
  - a third map, **Senate**: the lines the report keeps, blue (in the NEP too) and red (House additions), and the House
    bill lines it cuts, yellow, at their House bill amount; the legend names yellow per map;
  - a third headline line ("₱57.1 billion in the Senate committee report."), and two cells: −₱29.2 billion in the
    Senate (34% less than the House bill), 1,800 House bill lines cut (NEP 2,815 → House bill 5,807 → Senate 4,007);
  - the hero: "The Senate committee report keeps 4,007 of the House bill's 5,807 multi-purpose building lines; the NEP
    carried 2,815"; the compact "Under citizen review" banner (`SenateReviewBanner`, while `SENATE_UNDER_REVIEW`);
  - By region: Senate lines, Senate and Senate vs House columns, largest Senate amount first;
  - By region and year, By party and year: a "2027 Senate" column (20th Congress); long row labels wrap so it fits;
  - About this data: a "2027 Senate committee report" row (BIP lines and lines in by title; the 1,800 cut lines listed
    at ₱0), the Senate CSV, and caveats (not yet passed; cuts to ₱0, none partway but the split Taysan row; no DPWH
    additions; renamed lines keep the House title).
- **Figures (2026-11-23):** House bill 5,807 lines, ₱86.26B → Senate 4,007, ₱57.10B. Cut 1,800 (₱29.15B), 1,625 of them
  House insertions (₱24.85B); insertions kept 1,683 (₱23.35B). Statuses: 1,993 unchanged, 2,013 renamed, 1,800 cut,
  1 reduced (Poblacion West, Taysan, Batangas: our ₱25M row is two printed lines, ₱15M and ₱10M; the report cuts one).
- **verify:hgab** (`verifyMpbSenate` in `scripts/verify-hgab-mpb-compare.ts`): the sidecar's rows, totals and CSV, and
  the Senate map's dots, legend, region and grid columns, and the scope row.
- **Upload** `mpb-years/senate.json` and `senate.csv` before the merge that ships the page.

## The bicam report

Jason (2026-12-27): "We need our infrastructure pages to now include the bicam values as well". The bicameral conference
committee report on HB 10858 (ratified 2026-12-23; `docs/bicam-2027.md`) is a fourth map on both pages, beside the
Senate committee report (MPB) and 2027's NEP and House bill (flood control). The Senate column stays the committee
report: only 3 of the 5,807 House bill MPB lines differ between it and the Senate's third reading.

- **Data:** `npm run build:infra-bicam` (`scripts/infra-bicam/build.py`, venv and upstream files as
  `build:hgab-mpb-years`; `scripts/infra-bicam/run.sh`) joins the bicam's DPWH list
  (`data/bicam/2027/programs/dpwh/projects.parquet`, by `dpwh:<line id>`) to each topic's 2027 lines and writes a sidecar
  per topic, so the maps aren't rebuilt: `mpb-years/bicam.json` + `bicam.csv` and `flood-compare/bicam.json` + `bicam.csv`.
  - `rows`: one per 2027 line of the map (the House bill's and the NEP's): bicam amount (0 when the report has none),
    status (`same`, `put_back`, `stays_removed`, `removed`, `new_amount`, `house_amount`, `senate_amount`, `nep_only`,
    `put_back_nep`, `kept_insertion`, `insertion_new_amount`, `added`; labels `MOVE_LABEL` in `src/lib/bicam.ts`), the
    report's PDF page and volume.
  - `extra`: the report's lines the map has none for, in `lines.json`'s format (only the places they use), with
    `extra_rows` beside them (amount, status, origin: `senate` = added by the Senate on second reading, `report` = new in
    the bicam report, `house` = a House bill line under another program). Scope: MPB = the multi-purpose building PAP or a
    title naming one (the map's own rule); flood = the report's Flood Management Program heading.
  - New lines are placed by the map's own chain (`build.py`'s GAA loop): GPS in the title, else the place the title
    names (upstream Matcher with region and office hints), else the DEO's district or office group, else the region.
    The district comes from the title's place, else GPS, else the office's single district.
  - Checks (the build stops otherwise): every map line has a row; the map's amounts equal the parquet's; House bill
    lines outside the topic are only the one flood sea wall (house-refiled); the House total; the report's own list
    (MPB) or program total (flood); every new line placed.
- **Figures (2026-12-27):**
  - MPB: bicam ₱101,199,723,000 in 6,271 lines. It funds 5,674 of the House bill's 5,807 lines (₱82.36B) and 20 NEP
    lines the House bill didn't have (₱564.5M); 133 House bill lines are not in it (₱4.34B at House amounts, 71 of
    them House insertions). 577 lines are not in the House bill (₱18.28B): 384 added by the Senate (₱14.85B), 193 new
    in the report (₱3.43B). Placed: 468 GPS, 72 barangay, 21 town, 10 city, 2 province, 4 DEO.
  - Flood: bicam ₱89,466,546,000 in 1,483 lines = the report's Flood Management Program (₱87,849,783,000) + 6 House
    bill foreign-assisted flood projects it prints under Foreign-Assisted Projects (₱1,616,763,000), counted as the
    House bill and earlier budgets count them. It funds 1,427 of 1,464 House bill lines (₱85.71B); 37 are not in it
    (₱2.53B). 49 new lines (₱2.86B): 21 Senate, 27 report, and the House sea wall (house-reading:3071, ₱5M, Barotac
    Nuevo) the House bill lists under bridge repair.
- **The pages** (`loadMpbCompare` / `loadFloodCompare` apply it with `applyMpbBicam`; `MpbLine.bicam`, `bicamStatus`,
  `bicamPage`, `bicamOrigin`; lines only the bicam has get `cls: 'bicam_only'`). The sidecar is optional: without it
  (`.catch(() => null)`, `topicFor(topic, false)`) the pages render as before, with the old source line and file name
  (`withoutBicam`).
  - a fourth map, **Bicam**: the lines it funds, blue (a NEP line matches) or red (House additions and lines only the
    bicam has), and the House bill lines it doesn't fund, yellow, at their House amount; its own legend row;
  - the figure: a headline line with the bicam total, and a fourth cell (bicam vs House bill; MPB: lines House bill →
    Senate → bicam). Four cells wrap at a smaller size (`.mpbc-change.is-many`); the PNG wraps a cell's small line and
    shrinks two amounts side by side to fit their column;
  - hero and kicker name the bicam; By region gains Bicam lines / Bicam / Bicam vs House; By region and year and By
    party and year gain a "2027 bicam" column (flood: counted from the lines, `withLinesColumn`);
  - About this data: a "2027 bicam report" row (MPB: BIP lines and lines in by title, the 133 not funded listed; flood:
    the program and the six foreign-assisted projects), the bicam CSV (19 columns, each line's PDF page linked), and
    caveats (`BicamCaveats`).
- **verify:hgab** (`verifyBicamSidecar` in `scripts/verify-hgab-mpb-compare.ts`): the sidecar's rows, extra lines,
  totals and CSV; the bicam map's dots and legend; the scope row; flood's program + foreign-assisted = total and its grid
  column.
- **Upload** both sidecars (`mpb-years/bicam.{json,csv}`, `flood-compare/bicam.{json,csv}`) before the merge. Rebuild
  them when the bicam DPWH parquet changes (`build:bicam-programs`), then re-upload.

## The figure (screenshot this)

A dark block, 1200 px wide on desktop:
- **Headline**, two lines (Jason, 2026-11-05: "we forgot to put 'Multi Purpose Buildings' … as part of the large
  title"): "Multi-purpose buildings" / "₱43.2 billion in the NEP. ₱86.3 billion in the House bill." The kicker above
  it reads "2027 budget · NEP vs House bill".
- **Change strip:** +₱43.1 billion (100% more), and +2,992 lines (2,815 → 5,807).
- **Two maps** drawn the same way, each with its total and its lines on the open sea west of Luzon:
  - **NEP:** all blue.
  - **House bill** (Jason, 2026-11-05: "can the existing ones be blue while the added ones are red, the ones not existing
    as yellow"):
    - blue: lines the NEP has too (2,499);
    - red: lines added in the House bill (3,308);
    - yellow: the NEP's lines it does not have, where they were (316), drawn on top, outside its total.

  The notes say red and yellow are candidates (no matching line found), not confirmed changes. The numbers stay totals
  only.
- **Legend, notes and source**, with the page address and the "as of" date.

**Totals only.** Jason (2026-11-05): "we don't need the in the nep only but let's just compare the totals for both".
An earlier version broke the lines down into in both (2,499), not in the House bill (316) and not in the NEP (3,308).
"In the NEP only: 316" beside the NEP map read as if the NEP had only 316 multi-purpose buildings, so the figure and
the region table now show each document's totals and the change only. `compareFigures` still counts the breakdown, and
the verifier checks it adds up.

`?shot=1` shows the figure alone at its full width, for a clean screenshot (in Chrome: DevTools → the
`section.mpbc-figure` node → Capture node screenshot).

**Download image (PNG)** above the figure (Jason, 2026-11-05: "Give me a downloadable version!"):
`src/lib/mpb-compare-image.ts` draws the same figure on a canvas at twice its size (2400 × 2578 px, about 1.4 MB,
`bettergov-multi-purpose-buildings-2027-nep-vs-house-bill.png`). The words come from `compareCopy` (used by the page
too, so the two never differ), the maps from `drawCompareMap`, in the site's fonts. It's loaded only when clicked.

- **Dots:** every line is its own dot, never grouped. A line sits at its first GPS point, else at the centre of the
  place its title names. Lines at the same spot fan out in a sunflower; dot area follows the amount.
- **Drawing:** every dot with a small halo, in passes (blue, red, then yellow on top), both maps the same way, so the
  density compares. Crowded places build up into solid colour.
- **Canvas:** plain 2D canvas at twice the screen resolution, over the province outlines (`geo/provinces.json`). There
  are no map tiles, so it draws the same offline and in the poster.

Figures (2026-11-02 build of the map's lines):

| | Lines | Amount |
| --- | ---: | ---: |
| NEP | 2,815 | ₱43,209,739,000 |
| House bill | 5,807 | ₱86,264,219,000 |
| Change | +2,992 | +₱43,054,480,000 (+100%) |

Below the figure:
- the NEP vs House bill totals by region (a line's region);
- the region-by-year matrix (see [By region and year](#by-region-and-year));
- links to the interactive map and the budget by year.

## Code

- `src/lib/mpb-compare.ts` (pure):
  - figures (`compareFigures`, `compareByRegion`);
  - dots (`sideDots`, `placeDots`, `dotRadius`), and the frame over `COMPARE_VIEW`, with the site's map projection;
  - drawing (`drawCompareMap`, `provincePaths`), which the poster can reuse.
- Page: `src/pages/HgabMpbCompare.tsx`, styles in `src/hgab-mpb-compare.css`, loader `loadMpbCompare` (the map's
  lines and summary, and the outlines).
- Checks: `npm run verify:hgab` has a `multi-purpose/nep-vs-house-bill` section (`scripts/verify-hgab-mpb-compare.ts`,
  10 checks):
  - both totals equal `mpb-years/summary.json`;
  - the three kinds and the regions add up;
  - every line is a dot, none off the drawn view;
  - the figure's numbers show the totals only, with no count by match, in plain words;
  - the House bill map's colours (blue = in both, red = added, yellow = NEP lines it lacks), and the NEP map all blue;
  - the large title names multi-purpose buildings, then both totals.
- The multi-purpose page reads `mpb-years/` and `geo/`, already published.

## Flood control

Jason (2026-11-05):
- "grab the flood control projects. With our title 'Flood control projects are back'";
- then, "the proper comparison is 2025, 2026, and 2027. For 2027 combine both nep and gab but with just different
  colours".

The same figure with three maps, and the same dot scale, so the pages compare.

**Headline,** three lines:
- "Flood control projects are back"
- "₱346.6 billion in 2025. ₱4.8 billion in 2026."
- "₱96.1 billion in the 2027 House bill." (the amount in red)

**Change strip:**
- −₱341.9 billion in 2026 (99% less than 2025);
- +₱98.7 billion in the 2027 NEP;
- −₱7.3 billion in the House bill (7% less than the NEP).

**Maps,** each labelled above: three maps leave no open sea for the labels.
- **2025:** the GAA, all red: its title run, amount and dots (Jason, 2026-11-05: "Make 2025 red themed").
- **2026:** the GAA, all blue. Its sub-line reads "all foreign-assisted", from the chart's foreign-assisted part.
- **2027:** the NEP and the House bill on one map, coloured as the multi-purpose House bill map:
  - blue 982 (in both);
  - red 478 (added in the House bill);
  - yellow 275 (NEP lines the House bill lacks, outside its total).

  Its label carries both amounts, named.

**Notes** add:
- what flood control means here;
- where head-office lines that name no place sit;
- that 4 FY2027 lines budgeted nationwide are counted but not on the map.

**Legend,** two rows, because red means two things (Jason, 2026-11-05: "the legend with red made it confusing for
2025 as 2025 is red"):
- "● 2025 budget lines ● 2026 budget lines";
- "On the 2027 map: ● In the NEP and the House bill ● Added in the House bill ● In the NEP, not in the House bill",
  with the dot sizes on the right.

verify:hgab checks that each map's colours are named.

**Below the figure:** the region-by-year matrix (FY2020 GAA to the 2027 House bill), which replaces the earlier
four-column region table.

**Disclaimers** (Jason, 2026-11-05: "I need a disclaimer"):
- **On the figure** (page, `?shot=1`, PNG), both topics, since the figure travels without the page:
  `COMPARE_CARD_DISCLAIMER`, "Independent and unofficial: our reading of the published budget documents. A line or a
  total is not evidence of wrongdoing."
- **Below the page:** `DISCLAIMER_FLOOD` after "Independent and unofficial". It says:
  - 2025 and 2026 are enacted budgets; 2027 is the proposal and the House bill, not yet law;
  - placement is our reading and can be wrong;
  - red and yellow are candidates;
  - no allegations;
  - amounts are allocations, not spending.

  It is also on the Methodology page's disclaimers. Both are in `src/lib/hgab-disclaimers.ts`, and verify:hgab checks
  them.

| | Lines | Amount |
| --- | ---: | ---: |
| FY2025 GAA | 4,766 | ₱346,620,462,000 |
| FY2026 GAA (all foreign-assisted) | 10 | ₱4,760,870,000 |
| 2027 NEP | 1,261 | ₱103,450,431,000 |
| 2027 House bill | 1,464 | ₱96,109,265,000 |

### The lines

`npm run build:hgab-flood-compare` (`scripts/hgab-flood-compare/`, about 11 s) writes `data/hgab/2027/flood-compare/`:
`lines.json` in the multi-purpose map's format, and `summary.json`. The lines are the flood control series on the chart
by year, so every budget adds up to it, or nothing is written:
- **FY2025 and FY2026 GAA** (the site's DPWH extract): the Flood Management Program (3201…), plus BIP and SIPAG flood
  mitigation (300225/300237, 300219/300234), which only 2025 has.
- **2027:** the Flood Management Program.
- **Left out,** as on the chart: drainage and flood titles under other programs (522 lines in 2027, mostly the
  Convergence and Special Support Program).

**Placement** follows the multi-purpose map's order:
1. GPS in the title.
2. The place the title names:
   - **GAA:** upstream's Matcher, with the office's region and province as hints, as the multi-purpose map reads GAA
     titles. A head-office (Central Office) line has no office hint, so when the Matcher can't read it, it goes to the
     one province its title names (upstream's name finder), never a town. That covers 54 lines in 2025 and 2 in 2026.
   - **2027:** the source's location lens (`row_psgc`).
3. The DPWH office.
4. The region. A head-office line goes to the region the budget lists it under (16 in 2025, 8 in 2026, all Metro
   Manila). The 2027 lens places head-office lines the same way.

**The lens** is the one behind the district pages (`locations.json`, commit d76863a):
- the build checks every 2027 line's basis and target against it;
- it checks the lens's comparison against ours, line for line;
- "in both / added / not in the House bill" are the lens's own buckets.

**Environment:** the build reuses the multi-purpose map's venv, pinned workbench files and centroid cache. Run
`npm run build:hgab-mpb-years` once first, with the lens checkout at `/tmp/dpwh-nep-head` (`LENS_DIR`).

**Checks:** the `flood-control` verify section adds:
- all four budgets equal the chart;
- 2026, and only 2026, is all foreign-assisted;
- every 2025 and 2026 line is drawn;
- the nationwide lines.

It also runs the shared checks per budget and per map.

**Publish:** upload before the page deploys, with
`npx tsx scripts/upload-hgab-to-r2.ts --only=flood-compare --skip-verify`.

## By region and year

Jason (2026-11-06):
- "I want a matrix of the MPBs per region and per year. I want the same for flood control as well. You can put it in
  their individual pages";
- "For flood control we need it for multiple years that we have";
- "we need a description how we grouped them, what fields and caveats as well";
- "Let's use a light green to red tone for the grid colours".

Each page has a "By region and year" table:
- **Rows:** the regions, north to south, then "No region"; the last row is "All regions".
- **Columns:** the budgets, oldest first.
- **Cells:** the amount (₱4.2B, ₱512M). The colour runs from light green through soft amber to red by the square root of
  the cell's share of the largest cell (`heatColor`). Hover a cell for its line count. On phones the region column
  stays fixed and shows the short name.
- **A line's region** is the one its title or office places it in, the same as on the maps.

**Download image (PNG)** beside the heading (Jason, 2026-11-06: "a shareable version of that with our BetterGov logo,
our disclaimer, that I can download as well"). `src/lib/mpb-matrix-image.ts` draws the same table on a white card,
2560 × about 2030 px, loaded only when clicked:
- the BetterGov logo (`bettergov-horizontal-primary.png`), a red top rule, the kicker and the title;
- every cell in the page's colours, and a less-to-more colour key;
- the notes, the disclaimer (`COMPARE_CARD_DISCLAIMER`), the source, the page address and the "as of" date.

The words come from `matrixCopy`, which the page's table uses too. The region column fits its longest name.
- Flood control: `bettergov-flood-control-by-region-2015-2027.png`.
- Multi-purpose buildings: `bettergov-multi-purpose-buildings-by-region-2015-2027.png`.

**Multi-purpose buildings:** every budget the map holds, FY2015 GAA to the 2027 House bill (14 columns). It's computed
in the browser from `mpb-years/lines.json` (`linesMatrix`).
- FY2015–FY2017 are starred (`note: title_only`): those budgets have no multi-purpose building line, so their lines
  are counted by title.
- Totals are the map's, title-only lines included.

**Flood control:** every budget we have line by line, FY2015 GAA to the 2027 House bill (14 columns). The matrix is in
`summary.json` (`matrix`); `lines.json` keeps only the mapped budgets.

### Multi-purpose buildings: About this data

Jason (2026-11-06): "Let's do the same for MPBs". The page's "About this data" section (#about-data, `AboutThisData`,
shared with flood control) has three parts:
- **How we grouped them** (`mpbScope`, from the map's lines and summary): per budget, the budget lines by heading
  (Local Program 2018–2021; BIP and SIPAG from 2022; BIP in 2027), then the lines under other headings whose titles name
  a multi-purpose building. The checks are the chart by year for the budget lines from 2020, and the printed headings
  in 2019. The last column is the items listed at ₱0 (2017: 3,165).
- **Fields:** `MPB_CSV_FIELDS`, the map build's `CSV_COLUMNS` in order. It links the map's `lines.csv` (36.4 MB,
  `mpbCsvPath`).
- **Caveats:**
  - the budget lines change with the structure;
  - 2015–2017 are in by title only;
  - title lines put the totals above the chart;
  - the title rule;
  - the ₱0 items;
  - the 2019 edition;
  - regions and No region;
  - offices matched by name;
  - 2027's candidates;
  - allocations, not spending.

verify:hgab checks:
- the grouping's parts add up to the map's budget figures (budget lines = `pap_php`, titles = `title_only_php`);
- the checks;
- the CSV header against the fields;
- plain words.

No new data: it reads `mpb-years/`, already published.

### Flood control: how the lines are grouped

`build:hgab-flood-compare` counts each budget by its own flood control codes:

| Budget | Source | Counted | Total checked against |
| --- | --- | --- | --- |
| FY2015–FY2017 GAA | GAA history release (CSV 2015, spreadsheets 2016–2017) | the older code set's flood families, 162… and 292…, named from their lines (maintenance and repair, river basins and master plans, local flood works and a disaster fund, foreign-assisted projects) | no published total |
| FY2018 GAA | GAA history release (spreadsheet) | Flood Management Program (3201…), Local Program flood control and drainage (300106–300109) | no published total |
| FY2019 GAA | the technical GAA's text (`gaa2019.py`) | the same codes | the headings the document prints |
| FY2020–FY2026 GAA | the site's extract | the chart's flood series: Flood Management Program, Local Program flood lines (2020–2021), BIP and SIPAG flood mitigation (2022–2025) | the chart by year |
| 2027 NEP, House bill | the source workbench | the Flood Management Program | the chart by year |

`summary.json` `scope` records each budget's source, parts (lines, pesos), check, and the lines with flood words in
their titles under other codes (`FLOOD_WORDS`, not counted; ₱13–25B a year). The page's "About this data" section shows
the grouping table, the CSV's fields (`FLOOD_CSV_FIELDS`, the build's `CSV_COLUMNS` in order) and the caveats.

**`lines.csv`:** every line of every budget, 39,572 rows, about 16.5 MB. The page links it with
`?v=<sha256[:12]>`, since the data host caches CSV for a day.

**Placement before 2020:**
- 2015–2019 offices are matched to today's offices by name, as on the multi-purpose map.
- District qualifiers are dropped from titles for matching, and "Maguindanao" is read as its successor province.
- The 2016, 2017 and 2019 files carry no region field. Their head-office lines that name no place stay under "No
  region": ₱9.3B, ₱8.4B and ₱5.9B.

**Checks:** verify:hgab checks both matrices. For each:
- every column adds up to its total;
- every total is the build's (flood control: the chart's from FY2020);
- the mapped columns equal the drawn lines region by region.

It also checks:
- flood control's columns run FY2015 GAA to the 2027 House bill, with 2015–2017 starred;
- the shareable image's words: the title, disclaimer, source, address and notes, in plain words;
- (About this data) for flood control:
  - each grouping row's parts add up to the matrix's total;
  - each row's check is named;
  - the CSV's header matches the described fields, it has one row per line, and its amounts add up to the matrix
    per budget;
  - plain words.

517/517.

**Publish:** upload `flood-compare/` (`lines.json`, `lines.csv`, `summary.json`) before the code deploys. The summary only
adds fields, so the live page keeps working.

## By party and year

Jason (2026-11-06): "Our next mission is map the charts based on their political party for that year". His choices:
- a budget carries the party of the district's representative in the Congress that passed it;
- a party-by-year grid;
- a district whose towns changed since that election is kept apart.

Each page has a "By party and year" grid below "By region and year" (`PartyYearTable`, the same `YearGrid` and
image).
- **Rows:** parties by their total over every budget, largest first. Parties under 1% of the party total are folded
  into "Other parties" (`partyGrid`). Then come the rows that carry no party, plain:
  - District's towns changed;
  - No race on record;
  - No party on record;
  - Not in one district.
- **Columns:** the budgets, with each Congress over its years:

  | Congress | Elected | Budgets |
  | --- | --- | --- |
  | 16th | 2013 | 2015–2016 |
  | 17th | 2016 | 2017–2019 |
  | 18th | 2019 | 2020–2022 |
  | 19th | 2022 | 2023–2025 |
  | 20th | 2025 | 2026, the 2027 NEP and House bill |
- **Hover:** each cell shows its lines, amount and the districts the party held.
- **Download image (PNG):** `bettergov-{topic}-by-party-2015-2027.png`, with `PARTY_CARD_DISCLAIMER`.

**How a line gets a party** (`partyMatrix`): line → its legislative district (the same district the maps use: the
title's place, the GPS point, or the office's one district) → that district's seat in the Congress that passed the
budget (`congress-seats.json`) → the party the winner ran under. No party when:
- the line has no single district;
- the district had no race that year;
- its towns changed since;
- the race has no party on record.

Multi-purpose buildings build the district matrix in the browser from the map's lines (`linesDistrictMatrix`).
Flood control's build writes it to `summary.json` (`district_matrix`).

**`congress-seats.json`** (`npm run build:hgab-congress-seats`, `scripts/build-hgab-congress-seats.ts`) covers each of
the 254 districts in each Congress:
- **Matching:** the by-party page's (`build-hgab-parties.ts`), copied rather than imported, because that script
  writes on load. It finds a district's race by province or city and district number, and calls the towns "same" when
  they match the 2025 race's.
- **20th Congress:** `parties.json`'s seats as they are.
- **Earlier Congresses:** the winner's party. 2016's "LAKAS-CMD" is read as "LAKAS" (`PARTY_CODE_ALIASES`); joint
  tickets and local chapters are kept as printed.

| Election | Same towns | Changed | No race |
| --- | ---: | ---: | ---: |
| 2013 | 170 | 23 | 61 |
| 2016 | 209 | 23 | 22 |
| 2019 | 217 | 19 | 18 |
| 2022 | 243 | 6 | 5 |
| 2025 | 254 | 0 | 0 |

The 2013 results list some races only as a province or Metro Manila total, not by district.

**Caveats (in the grid's notes):**
- the party is the one the representative ran under; switches during a term are not captured;
- a party's total grows with the districts it held;
- placement is the maps' reading.

**Checks:** verify:hgab checks:
- the five Congresses;
- every district counted once per Congress;
- the 20th's parties equal the by-party page's;
- 455 seats from 2019 and 2022 equal the by-party page's elections (party and towns);
- party codes read alike.

Per grid:
- every column adds up to the region grid's total;
- each budget's Congress is right;
- a party's budget is only districts it held with the same towns;
- the folded rows still add up;
- the words are plain.

533/533.

**Publish:** upload `parties/congress-seats.json` and `flood-compare/summary.json` (`district_matrix`) before the code
deploys.

### How we read parties (transparency)

Jason (2026-11-06): "We need the data exposed on how we mapped the parties. This is risky so it requires
transparency. It could be a different page linked via sources. We need full disclaimers that members switch parties
and the data should be cited properly, the data are based on electoral data. We need disclaimers on the sections with
party data".

**The page:** `/hgab/2027/parties/by-congress` ("How we read parties", `HgabPartyData.tsx`). It's linked from:
- Sources (the "Parties" source row, and a "Seats by Congress" download group);
- each party grid's notes;
- the party data disclaimer;
- the district pages' party line.

It shows:
- the disclaimer first;
- how a budget gets a party (the steps, and the Congress → budgets table);
- coverage per Congress;
- every seat for a chosen Congress (`?congress=`, `?q=`): district, representative, party (and as printed), towns,
  and Race ↗ (Dynasties API) and Winner ↗ (Dynasties person page) links;
- the party codes, with seats per Congress and the alias;
- downloads and fields;
- sources and a "cite as" line;
- caveats: switches during a term, a party's total grows with its seats, changed towns, local codes, party-list
  members not included, no allegations.

**`congress-seats.json` additions:**
- each seat tuple adds race id, person id, province slug, party as printed, and a note (for the 20th Congress: the
  by-party page's seat note and its source);
- `source` carries the Open Halalan citation, BetterGov Dynasties' site, API and developers page, the data vintage and
  the license;
- `districts` holds labels and regions; `aliases`; `outputs` holds the CSV's sha256.

**`congress-seats.csv`:** 1,270 rows (254 × 5 Congresses), 15 columns (`CONGRESS_SEATS_CSV_FIELDS`). A one-seat race the
results list with several winners is a source error: no party, and the note says so (7: 2013 and 2016). Only Taguig's
two-seat race may give two winners one party.

**`DISCLAIMER_PARTY_DATA`** ("Party data.") says:
- parties come from election results (Open Halalan, BetterGov Dynasties);
- members often switch parties during a term, and those switches are not recorded;
- how seats match, and that changed towns carry no party;
- a party's figure is the budget in the districts its candidates won, and grows with seats;
- no allegations.

It ends with a link to the page. It appears on:
- each party grid (`DisclaimerNotice partyData`, "About the party data");
- the by-party pages (the `parties` notice);
- the new page;
- Methodology.

The district page's party line adds a short version.

verify:hgab checks the citation fields, every seat's race (or its special-election source), the CSV (header, 1,270
rows, 254 per Congress, checksum) and the disclaimer's wording: 571/571.
