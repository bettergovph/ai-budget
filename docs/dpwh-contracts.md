# DPWH GAA lines to contracts, FY2016 to FY2026

Which DPWH contract carries each DPWH project line of the enacted budget (GAA), so the line can name its contractor,
and every contractor's figures from DPWH's contract list.

- Run: `npm run build:hgab-contractors` (`scripts/dpwh-contracts/run.sh`: download about 17 min, match about 7 min,
  site files 10 s). `REUSE=1` keeps the downloaded pages, `QA=1` adds the sample check. Python venv in
  `/tmp/dpwh-contracts-venv` (duckdb, rapidfuzz, pandas). Needs the multi-purpose map's lines first
  (`npm run build:hgab-mpb-years`).
- Scripts: `fetch.py` (contract list), `history_lines.py` (the FY2016–FY2019 GAA lines), `match.py` (the links),
  `qa.py` (sample check), `build_site.py` (the site's files), `build_downloads.py` (the downloads).
- Working outputs: `data/dpwh-contracts/`, a symlink to `/data/backups/projects/ai-reports/data/dpwh-contracts` (the
  root disk is nearly full). Site files: `data/hgab/2027/contractors/`.

## On the site

| Where | What |
| --- | --- |
| `/hgab/2027/contractors` (DPWH menu → Contractors) | Every contractor: contracts, amount, joint ventures, years, main DPWH office, budget lines matched. Search by name or license number; one year or all; sort by amount, contracts, lines matched or name; the whole table as CSV |
| `/hgab/2027/contractors/:key` | One contractor: figures, amount by year, its DPWH offices, joint-venture partners, then every contract with the budget line matched to it (search, year, "with a matched line", CSV) |
| `/gaa/multi-purpose/map` | Each FY2016–FY2026 line with a matched contract shows "Contractor: … · contract 23AE0052 (completed)" ("DPWH’s list names no contractor" for the 6 FY2016 contracts that name none), linked to the contractor's page, in the side panel and the list; contractor names and contract IDs join the search; "Download these" adds `contract_id, contractors, contract_php, contract_status, contract_match`. **Top contractors** (`src/components/MpbContractors.tsx`, `rankLineContractors`) ranks the contractors of the lines the controls and a picked district or place select, by lines, budget amount or contract amount, with contracts, years and the office that awarded most of them; CSV. "Show their lines" narrows the map and the list to one contractor (`?contractor=<key>`, a chip in the list). Without `mpb-links.json` the map works as before |

- Every contract ID on the contractor pages and the map links to DPWH's own record, in a new tab:
  `https://transparency.dpwh.gov.ph/?project=<contract id>` (`dpwhContractUrl`, `src/components/DpwhContractLink.tsx`).
  The CSVs carry the same URL (`dpwh_url`, `contract_dpwh_url`), so anyone can check our figures against DPWH's.
- Contract: `src/lib/hgab-contractors.ts` (pure: the pages, the map, the Worker's SEO code and the verifier import it).
- Page: `src/pages/HgabContractors.tsx`, styles `src/hgab-contractors.css`.
- Loaders: `loadContractorIndex`, `loadContractorShard`, and `loadMpbYears` in `src/lib/hgab.ts`.
- Nav: `PROGRAM_EXTRAS` in `src/components/HgabBits.tsx`.
- Disclaimer: `DISCLAIMER_CONTRACTORS` in `src/lib/hgab-disclaimers.ts`. The contractor pages carry it alone; the map adds
  it to its own.
- Checks: `npm run verify:hgab` has a `contractors/` section (`scripts/verify-hgab-contractors.ts`, 27 checks). It
  recounts DPWH's list, every contractor's figures against its contracts, the `[REVOKED]` tags, each linked line's
  amount against the GAA extract, the map's lines and awarding offices, the top-contractors count, the CSV and the copy. The shard hash is the page's own, so a
  Python/TypeScript difference fails.
- Publish: after a full verify, `npx tsx scripts/upload-hgab-to-r2.ts --only=contractors --skip-verify` (68 files). The
  CSV link versions itself (`?v=` from its SHA-256); JSON is cached 5 minutes.

Counting rules:
- **Contractor:** a contractor is its license number as DPWH lists it (`(23836)`, or `(OECO_27310)` for a foreign
  contractor). Its most common name is shown, and other names under "Also listed as". The 4 names that appear with two
  license numbers stay apart. A name with no number is keyed by the name.
- **Revoked:** DPWH's list tags some licenses `[REVOKED]`, either before the number or once before the name. A
  contractor tagged on any contract is shown as "license revoked in DPWH's list" (9 contractors).
- **Joint ventures:** contractors separated by ` / `. The contract counts in full for each partner, so amounts are
  never added across contractors.
- **Missing contractor:** 16,570 contracts name no contractor yet (nearly all "For Procurement") and are left out.

## Downloads, for developers (`data/hgab/2027/contractors/downloads/`)

Jason (2026-11-03): "upload me the manifest.json for our published data so we can make it easy for fellow developers to
hand over". Built by `build_downloads.py`, the last step of `run.sh`. Published with the contractors folder
(`upload:hgab --only=contractors`); linked from `/hgab/2027/contractors#downloads` and the Sources page.

- **Start here:** https://budget-assets.bettergov.ph/hgab/2027/contractors/downloads/manifest.json.
- **`manifest.json`** follows the line-by-line manifest (`files[]`: key, title, about, rows, csv, parquet, columns) and
  adds:
  - each file's `url`, with `?v=` from its SHA-256;
  - `sources`: DPWH's list, the API and its download times, and the GAA extract;
  - `method`: the match rules;
  - `totals`, with the match table by year;
  - `accuracy`: the sample check;
  - `pipeline`: repo, commit, and the build and verify commands;
  - `site_data`: the JSON files the pages read.
- **`README.md`**: the same in prose.

| File | Rows | What |
| --- | ---: | --- |
| `dpwh-contracts-2016-2026.parquet` / `.csv.gz` | 267,292 | DPWH's contract list, every list field, with `dpwh_url` (DPWH's page) and `gaa_year` |
| `dpwh-contractors-2016-2026.parquet` / `.csv` | 6,728 | Every contractor with its figures (as `contractors.csv`) |
| `gaa-2016-2026-dpwh-line-contracts.parquet` / `.csv` | 153,869 | Each GAA line and its matched contract, with how it was matched (links.parquet + `dpwh_url`) |
| `gaa-2016-2026-dpwh-lines.parquet` / `.csv` | 235,935 | Every DPWH capital-outlay line, FY2016–FY2026, matched or not |
| `match-accuracy-sample.json` | | The sample check (qa.json) |
| `dpwh-contractors-gaa-2016-2026.zip` | | The README, the accuracy sample and every Parquet file (31 MB) |

- CSVs are UTF-8 with a BOM; the contract list's CSV is gzipped (about 15 MB; plain it would be about 100 MB).
- Until 2026-11-28 the two GAA tables and the zip were named `gaa-2020-2026-…`; the old files stay on R2 under those
  names, and `manifest.json` names the new ones.
- The uploader serves them as attachments named `bettergov-<file>`, cached 5 minutes like the line-by-line downloads.
- `npm run verify:hgab` checks, in its `contractors/` section:
  - every file's size, SHA-256 and URL;
  - each table's rows and columns, in both formats, against the manifest;
  - that the tables are the published data;
  - every `dpwh_url`;
  - the zip's contents and the accuracy figures.

## Site files (`data/hgab/2027/contractors/`)

| File | What |
| --- | --- |
| `index.json` | Every contractor (6,728), `cols` + `rows`; offices and regions as dictionaries. 1.7 MB, 0.6 MB gzipped |
| `c/NN.json` | Each contractor's contracts, newest first, with partners and matched budget lines; 64 files by FNV-1a of the key (`shardOf`). 74 MB in all (66 MB before FY2016–FY2019), about 0.2–0.4 MB gzipped each |
| `mpb-links.json` | The matched contract of each multi-purpose building line on the map (55,712 of the 70,547 FY2016–FY2026 lines; 39,436 of 49,376 for FY2020–FY2026): contract, contractors (none for 6 FY2016 contracts), amount, status, how matched, and the office that awarded it (`offices` dictionary). 3.8 MB, 0.8 MB gzipped |
| `contractors.csv` | The index as a spreadsheet, one row per contractor, with amounts by year and the page URL |
| `summary.json` | The list's download, totals (`linked_years`, `map_lines_in_linked_years`, `linked_contracts_without_contractor`), the GAA match table by year, the builder's checks, SHA-256 of every output |

## Sources

| Side | Source | Grain |
| --- | --- | --- |
| Budget | The site's GAA extracts, `data/18/full_extract.csv`: capital outlays (`uacs_exp_cd = 6`) with an amount, FY2020–FY2026 | One line per code and office (`line_id` = `gaa:<year>:<code>`, the same IDs as the multi-purpose map; `:<office>` added for the 2 codes split over two offices) |
| Budget, FY2016–FY2019 | `history_lines.py`: the GAA history release's yearly files for FY2016–FY2018 (`data/gaa-history/parquet/gaa-<fy>.parquet`, department 18), and DBM's technical GAA text for FY2019 (`scripts/hgab-mpb-years/gaa2019.py`; it reconciles to the document's DPWH total). Every line with an amount: FY2016 has no expense class | One line per code, as the multi-purpose map reads these years: amounts summed, the office and region of its largest row (FY2016 gives no region; FY2019 lists every project under the Central Office) |
| Contracts | `https://api.dpwh.bettergov.ph/projects`, our cached proxy over DPWH's transparency portal (repo `bettergovph/api.dpwh`), downloaded 2026-11-03: 267,292 contracts, FY2016–FY2026 | One row per contract, list fields only |

The list has the contractor (with PCAB IDs, joint ventures separated by `/`), office, amount, status, dates, and the fund
source, e.g. `Regular Infra - GAA 2023 SSP`. That fund year is the GAA year, so a line is compared only with contracts
funded from the same year's GAA. Each contract's detail record (components, bidders, documents) is not downloaded.

## Method

| Link | Rule |
| --- | --- |
| `one_to_one` | The titles agree (rapidfuzz token set ≥ 90 after expanding abbreviations such as Brgy, Bldg and MPB) and the contract is 50–102% of the line |
| `bundle` | One contract whose title takes in 2 or more lines; the contract is 50–102% of the lines together (DPWH "clusters") |
| `none` | No contract found. Never filled with a guess |

- District office lines are compared with that office's contracts. Lines not found there are then compared with the
  region's other offices, at the stricter threshold of 95.
- Central Office lines name no implementing office, so they are compared with every contract of that year.
- Pairs are taken best first: title score, then how close the amount is to a typical award (97% of the line).
- Except in a bundle, a contract links to one line only.
- Guards:
  - A road line's first station (`K0367 + 770`) must be among the contract's stations, when the contract lists any and
    its description is not cut off at 255 characters.
  - A Package or Phase number must not contradict the contract's.
- Splits (several contracts adding up to one line) were tried and left out. The sample check found only a third of
  them right.

## Results

| Year | GAA lines | Linked | in bundles | GAA pesos | Pesos linked | Contracts linked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| FY2016 | 14,114 | 6,106 (43%) | 259 | ₱384.3B | 21% | 5,939 of 19,842 |
| FY2017 | 15,282 | 7,630 (50%) | 306 | ₱454.7B | 30% | 7,415 of 25,019 |
| FY2018 | 20,597 | 13,924 (68%) | 340 | ₱650.9B | 47% | 13,676 of 25,731 |
| FY2019 | 21,653 | 16,607 (77%) | 263 | ₱454.0B | 55% | 16,418 of 22,439 |
| FY2020 | 21,055 | 15,915 (76%) | 233 | ₱558.0B | 58% | 15,751 of 21,152 |
| FY2021 | 28,422 | 17,483 (62%) | 287 | ₱675.4B | 50% | 17,287 of 22,769 |
| FY2022 | 22,866 | 17,132 (75%) | 129 | ₱770.7B | 68% | 17,052 of 22,808 |
| FY2023 | 23,263 | 17,234 (74%) | 168 | ₱874.6B | 68% | 17,119 of 24,528 |
| FY2024 | 24,955 | 18,792 (75%) | 127 | ₱977.7B | 70% | 18,704 of 26,894 |
| FY2025 | 25,596 | 18,447 (72%) | 122 | ₱1,068.7B | 63% | 18,359 of 24,434 |
| FY2026 | 18,132 | 4,599 (25%) | 5 | ₱496.9B | 21% | 4,596 of 5,868 |

- **FY2016–FY2025:** 69% of lines (149,270 of 217,803) and 57% of pesos are linked; FY2020–FY2025 alone, 72% and 64%.
- **FY2016–FY2017** are lower. Their unlinked lines are mostly ordinary projects, not lump sums: fewer titles agree
  closely enough with the contract list's, and FY2016's lines carry no region, so a line not found at its own office
  (often a regional office) is not searched in the region's others.
- **No contractor:** 6 completed FY2016 contracts carry a line but name no contractor in DPWH's list. They are linked
  (the downloads, the map), and on no contractor's page.
- **Unlinked pesos** are mostly Central Office lump sums: right-of-way payments, foreign-assisted projects,
  quick-response and rehabilitation funds, and expressway programs. These are not single DPWH contracts.
- **FY2021** has 28,422 lines for 22,769 contracts. Lines there were often merged into fewer contracts that the titles
  don't show.
- **FY2026:** 10,753 of its contracts are still "For Procurement", with no fund source or contractor yet. Re-run as
  they are awarded.

## FY2016 to FY2019 (2026-11-28)

The links reached back to FY2020 only, the first year of the site's GAA extract. DPWH's list starts in 2016, so the
multi-purpose map timelapse video (`scripts/video/mpb-map-timelapse/`) matched FY2016–FY2019 for itself, and Jason asked
for it on the site.

- `history_lines.py` reads those years as the multi-purpose map does, so line IDs and amounts are the map's;
  `match.py` reads them with the extract (`GAA_CSV` takes several files) and runs FY2016–FY2026 in one pass. Each year
  is matched on its own, so FY2020–FY2026 came out identical to the earlier run.
- FY2019's technical GAA lists every project under the Central Office, so its lines are compared with every contract of
  the year (the Central Office rule). FY2016's files give no region, so its lines have no region fallback.
- Still FY2020–FY2026, on purpose: the multi-purpose building boards (`MPB_BOARD_YEARS`, Jason 2026-11-03: "enacted
  budgets 2020 to 2026 only") and the roads pages (`scripts/gaa-roads/build.py` reads the new links but keeps
  `CONTRACTS_FROM`/`CONTRACTS_TO`). Extending either is its own change.
- Pages that changed log it under "Changes to this page": `/hgab/2027/contractors` and each contractor's page
  (`CONTRACTORS_CHANGES`), and `/gaa/multi-purpose/map`.
- Publish order: merge first, then upload. The live code would label the new 2016–2025 share "2020 to 2025".

## Accuracy (`qa.json`)

`qa.py` takes a sample of each kind of link and fetches only those contracts' detail records. FY2016–FY2019 is
sampled apart (its strata are prefixed `FY2016–FY2019 ·`); FY2020–FY2026's sample is the one taken before, 299
records. DPWH
writes each component as `<type of work> - <title as in the GAA>`, so the check is whether a component's title equals
the line's (ratio ≥ 90).

- FY2020–FY2026: 284 of the 299 were confirmed this way: 98–100% for links within the line's own office or region,
  90% for region links with several candidates, and 86% for bundles.
- FY2016–FY2019 (2026-11-28): 275 of 280: 238 of 240 one-to-one links and 37 of 40 bundles.
- By hand, FY2016–FY2019 (2026-11-28): 140 links (80 multi-purpose building lines, 60 others): 136 right, 1 wrong
  (Aroroy's municipal hall on San Jacinto's contract, Masbate), 2 swapped (two buildings in Barangay Kaligayahan,
  Quezon City, each on the other's contract) and 1 doubtful (a four-classroom line on the school's only contract,
  described as eight classrooms): about 3 in 100. The misses sit in title scores under 95, mostly clusters.
- Read by hand, most of the rest are the same project worded differently, or cluster contracts cut off at 255
  characters. Real errors were about 1 in 100 one-to-one links and 1–2 in 60 bundle links.
- The errors seen were:
  - a bridge line linked to a river revetment "at the bridge section"
  - an adjacent road segment
  - a road line inside a multi-purpose building cluster

Present links as likely ("matched by title, office and amount"), not as DPWH's own record.

## Working files (`data/dpwh-contracts/`)

| File | What |
| --- | --- |
| `contracts.parquet`, `contracts.jsonl.gz` | The contract list as downloaded, every field, all years |
| `contracts.meta.json` | Source, download times, count (checked equal to the API's total, no repeated IDs), the API's summary |
| `raw/page-NNNN.json.gz` | The 54 API pages as received |
| `gaa-2016-2019-lines.csv` | `history_lines.py`'s FY2016–FY2019 lines, in the extract's columns, read by `match.py` with the extract |
| `gaa-2016-2026/links.csv`, `.parquet` | One row per link: line, title, office, amount; `contract_id`, `contractor`, `contractor_names`, `contractor_pcab_ids`, `contract_php`, the contract's description, office, status, progress and dates; `method`, `searched` (same office, same region, all offices), `title_score`, `amount_ratio`, `candidates` (contracts that qualified for the line) |
| `gaa-2016-2026/lines.csv`, `.parquet` | Every line, linked or not: `match`, `contracts`, `contract_ids`, `contractors`, `contract_php` (for a bundle, the whole contract, shared with its other lines) |
| `gaa-2016-2026/summary.json` | Per year as in the table; the build's checks: line totals equal the sources, IDs unique, a contract used once outside bundles, every link within its own GAA year, the amount rules |
| `gaa-2016-2026/qa.json` | The sample check, with every miss |
| `gaa-2020-2026/` | The run before FY2016–FY2019 were added (2026-11-03); its links equal the new run's FY2020–FY2026 row for row. Nothing reads it now |
