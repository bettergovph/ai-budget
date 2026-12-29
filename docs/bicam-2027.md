# The bicameral conference encoder (`/bicam/2027`)

Jason, 2026-12-11: "a live bicam editor/tracker where we will have a line by line encoder of the adjustments to be made
during the bicam. We need to maintain the hierarchy. ... display the NEP, HGAB, SENATE, then the SGAB (bicam) value.
It's the SGAB value that needs to be set, defaulted to its HGAB or Senate values. Then we have the annexes editing as
well. It should display ALL items from the versions by the NEP, the house, and senate even if they're removed and with
the option to put back (by adding the number) and further remove items (if they zero it out). It should support inline
editing. Each editing needs to be logged. I want the page navigatable per how the files are so they have a familiar
interface."

Then, the same day: "Let's have a public view and editor view, for editors, let's support the clerk authentication.
Let's have a "Live Bicam" just after Overview. The live bicam editor does not need the header and have a different url",
and "make the input visible immediately instead of inline editing".

| View | Address | What |
|---|---|---|
| Public | `/bicam/2027` ("Live Bicam", the tab after Overview; in the sitemap) | read only; the site's header; a line the conference hasn't decided carries over its starting amount (the House bill's) in grey, a decided one is black (Jason, 2026-12-12: "the pending lines can carry over the previous values now"; it read — from 2026-12-11); totals are the whole amount as it stands, decided lines at their decisions and the rest at their starting amounts ("it should sum all and not just the changes"), with "3 of 40 decided"; the bar shows the bicam total against the ceiling and how many lines are decided; no encoder's name or note |
| Editor | `/bicam/2027/editor` (linked from nowhere, noindex) | no site header; Clerk sign-in first, then the Worker checks `bicam_editors`; an input per amount |

**Static since 2026-12-23** (see "Static since 2026-12-23" at the end): the bicam's amounts are in the static data like
the House bill's and the Senate's; the log is history and the editor takes no more edits.

Both are `src/components/BicamApp.tsx` (`mode`); the pages are `src/pages/Bicam.tsx` and `src/pages/BicamEditor.tsx`
(the sign-in gate, the only one that loads Clerk). Sub-pages: `/d/<dept>`, `/annex/<key>`, and the log: the public's
`/changes` (every change, no names), the editor's `/log` (every edit, names, notes, undo).

## What it is

- **Every line of the FY2027 budget** (an expense class at the deepest level the bill prints: PS, MOOE, FinEx, CO),
  with its NEP, House bill (HB 10858, third reading) and Senate (its newest version, the third reading) amounts, in the
  bill's own hierarchy: department, agency, section, program, activity, region, office. Lines the House dropped from
  the NEP, and lines the Senate inserts, are there too, tagged.
- **Every project of the four project annexes in any version** (NEP, House, Senate; removed ones included):
  - DPWH (House Volume I-C, Senate Annex A-5): 18,679 projects, in the annex's own hierarchy: program, activity,
    region, office, project. They replace the House tables' DPWH project lines, which add up to the same projects to
    the peso (₱587,075,661,000).
  - Farm-to-market roads (Annex A-1), HFEP (A-3), NIA (A-4): under the line they break down. Such a line's bicameral
    amount follows its projects: where it starts, plus what its projects move.
- **The bicameral amount ("Bicam"; first labelled "Bicam (SGAB)", then Jason: "change the sgab to just bicam")** of every line and project: the newest edit's, else where it starts: the
  House bill's amount or the Senate's (an admin's setting, for the whole bill and per department; until set, the
  House bill's: Jason, 2026-12-12, "let the numbers default to the hgab version"; it was the Senate's at first). Put an item back by typing its amount; remove it by setting 0.
- **Navigation follows the documents**: General Summary; Volume I-A and I-B, department by department in the bill's
  order (roman numerals); the annexes; the edit log.
- **Live**: every page polls the log every 4 seconds (15 in a background tab); others' edits flash; totals follow.
- **The ceiling**: the programmed total against the NEP's (₱4,494,082,001,000): Congress can't appropriate more
  than the President proposes. The bar shows over, at or under.

## Editing

Jason, 2026-12-12: "We need to make the hgab values by default. We need to have an apply button on either house or
senate button to indicate which one. We need a checkbox to approve it."

- Every amount starts at the House bill's (an admin can start a department, or the bill, from the Senate's).
- Under every amount the editor may set: its input (type pesos, "1.5B", "250M", "75k"; "+5M" or "-5M" changes it; Enter
  saves and goes to the next line, ↑ ↓ save and move, Esc puts it back, leaving the input saves), then **NEP**, **House** and
  **Senate**, which apply that version's amount (the one the line has is lit; NEP added 2026-12-12: "we need the NEP ≠
  House as well included and support changes"), and **Approve** under them.
- **Approval is what the public sees.** The public view shows a line's decided amount only once it's approved; until
  then the line carries over its starting amount, in grey. Approving names the amount it approves (an untouched line is approved at its starting amount). Changing
  an approved amount (typing, House, Senate, the panel) takes the approval away until someone approves it again;
  unticking withdraws it, and the public line goes back to its starting amount, in grey.
- A set amount nobody approved yet says **"Draft · not public until approved"**, and the bar counts them ("Drafts, not
  public") beside "Approved (public)" (2026-12-12, after the first edits on the live site stayed off the public pages
  because none was approved).
- Headings show their progress ("3 of 40 approved", "✓ all approved"); the bar counts the approved lines. A line its
  projects set (FMR, NIA, HFEP) is approved when all its projects are.
- **The public pages** carry an "Ongoing" notice under the bar (Jason, 2026-12-12: "add an info about that it's ongoing
  and changes are in progress"): the conference is still in session, decisions are posted as they're approved (a line
  carries over its starting amount until then), and any amount may still change until the report is signed and both chambers ratify it.
- **⋯** opens the item's history (drafts, approvals, withdrawals), a note, Remove (0), Back to start, and Approve /
  Withdraw approval.
- **Filters**: All, NEP ≠ House, House ≠ Senate, To approve and Approved (the editor); All, NEP ≠ House, House ≠ Senate
  and Decided (the public),
  and a search of headings, titles, places and offices.
- **CSV**: a department or an annex, every line of the bill (General Summary), the log; the editor's carry `approved`.
- Below 1366px the editor's files fold behind the Files button so the table keeps its controls in view.

## Carried over, and Approved so far (2026-12-13)

Jason: "In the public view, we need the line items (while maintaining the grouping) of what was approved by us" and "In
the editor, there are agencies/groups that aren't debated. We need to mass approve them as well but not as 'decided'
but rather as carried over from the previous version."

- **Three states**, in `bicam_log.approved`: 0 a draft (or nothing: pending), 1 **decided** by the conference, 2
  **carried over** (approved unchanged at its starting amount; not debated). Both 1 and 2 are approved: public, and
  final in a department's total. No schema change (the column was 0/1).
- **Carry over** (editor, every agency and heading row): approves every pending line under it at its starting amount as
  carried over, after a confirmation that names the count, the total and how many of them differ between the House and
  the Senate. Lines already approved, and lines with a draft, are left alone. **undo N** takes a group's carry-over back
  (the lines go back to pending). `POST /api/bicam/2027/bulk` (`mode` carry / uncarry, at most 500 lines a call; the
  page sends 400 at a time), each line written only if it hasn't changed since the page saw it.
- Captions: "40 of 120 approved · 3 decided", "✓ all approved". A carried-over line's checkbox reads "Carried over".
  Public: decided amounts highlighted, carried-over ones captioned "carried over", pending ones grey.
- **Approved so far** (`/bicam/2027/approved`, and the editor's): every department with approvals, its approved lines
  in the bill's grouping; All approved, Decided, or Carried over. A department's file loads when its section opens.
- Filters: All, NEP ≠ House, House ≠ Senate, (editor: To approve), Decided, Carried over. The public API reports each
  line's `status` (decided, carried_over, pending) and counts `carried_over` beside `decided`; `/changes` lists
  carry-overs as `carried_over`.

## Decided, posting delayed (2026-12-13)

Jason: "we need a mark per main item e.g. 'State Universities And Colleges', 'DILG' are still pending because I couldn't
confirm some data yet. A toggle from the editor that says that the budget has been decided but delayed on our end due to
some reconciliation difficulties."

- **The toggle** (editor, a department's toolbar; any encoder): "Decided, posting delayed". A setting entry in the log,
  `set:delayed:<dept>` with text `on` (or null when switched off), so it's public and every change is kept.
- **The public** sees, on the department (and its annex): "The bicameral conference has decided this department's
  budget. Posting it here is delayed while BetterGov reconciles the figures; until then its lines may still read as
  pending or carried over." (`DELAYED_TEXT`, src/lib/bicam.ts), a tag beside it on the General Summary and the Approved
  page, and an orange dot in the files. The API: `posting_delayed` on every department, and `posting_delayed_note`.

## Not yet itemized (2026-12-14)

Jason, with the DPWH matrix (₱649,056,577K): "work out how we can enter this for DPWH", then "What's important is the
649,056,577 based on the image". The matrix gives DPWH's programs only as totals, and they match neither the House's
nor the Senate's projects, nor any mix of the two (Network Development is above the higher of the two for every
project; Convergence is above the House's plus every Senate insertion). The conference has its own project list, not
out yet.

- **One line per matrix row** the conference gives only as a total: `scripts/bicam/unitemized-2027.json` (id `u:…`, the
  heading it goes first under, `m` the matrix row as printed), added to the built department files by
  `scripts/bicam/add_unitemized.py` (run.sh runs it after the build; safe to run again). The line has no amount in any
  version (`o: "bicam"`); the editor tags it "Not yet itemized" and shows its matrix row.
- **Its amount** is the row's total less what the lines and projects under its heading come to (pending ones at their
  starting amounts), so the heading and the department add up to the conference's while the projects wait. When the
  list is out, encode the projects and bring the line back to 0. An approved project under the heading before then
  moves the heading's total: change the line by as much.
- **DPWH (2026-12-14)**: 11 lines (Support to Operations' maintenance, repair and rehabilitation; the five Op
  programs; LFP National Building Program; the four FAP rows), encoded with the PPP Strategic Support Fund (the
  Senate's ₱500M) after Francis's four lines: DPWH ₱649,056,577,000, as the matrix. A matrix "Op:" row is its program
  without its foreign-assisted projects; Op: Flood counts the Senate's NCR river-basin program, Op: Convergence the
  Senate's own Convergence insertions, LFP: NBP the Senate's National Building Program buildings. The matrix's STO
  maintenance row (₱22,933,634K) and the rows below the screenshot (₱1,556,631K, unchanged) together are Support to
  Operations less Pre-FS/DED, right-of-way and contractual obligations; the bicam's cut there (₱12,198,000K) is ₱3.198B
  deeper than the Senate's two lines, with no split given.
- **DOTr (2026-12-14)**: 7 lines, for the matrix rows whose change the matrix doesn't split between lines: six
  foreign-assisted projects (MMSP, NSCR, NDADP, NCICPP, MSCIP, DPTMP: loan proceeds and GOP counterpart) and MARINA's
  Management Information System (+₱100M on PS/MOOE/CO). With Francis's lines, the Senate's airports, Libreng Sakay,
  LTFRB building and busway (each Senate insertion printed at three levels: the Central Office row is the one encoded,
  its NCR twin carried at 0), OTS and the Coast Guard (the Senate's), and PNR's subsidy (₱393,432K, in Budgetary
  Support to Government Corporations), and every other line carried over: DOTr ₱222,078,538,000, as the matrix.
- **The API** names the line's kind in `only_in`: `"bicam"`.

## The log (D1)

`bicam_log` (scripts/bicam/bicam-schema.sql; an older log gets `approved` and `prev_approved` from
`migrate-001-approved.sql`, run before the code that reads them is deployed) is append-only (triggers refuse UPDATE and DELETE): one entry per edit
with the item, its department, the amount (NULL: back to where it starts), the amount before, the item's NEP, House
and Senate amounts as the page had them (so a department's bicameral total is computable from the log alone), a
note, the editor's name and the time. An undo is an entry of its own (`undoes`). An item's amount is its newest
entry's. An edit names the entry it follows (`prev`): if someone else edited the item since, the Worker refuses it
(409) and the page shows their amount.

The public reads only approved amounts and the starting-version settings: `state` returns an item only if its newest
entry is approved (or a setting), and `log` only approvals, the entries that withdraw one (with no amount), and
settings. Drafts never leave the editor.

Who may edit: members signed in with the project reviewer's sign-in (Clerk) whose verified email is in
`bicam_editors` (`role` 'editor' or 'admin'; admins also set the starting version). Reading is open: without an
editor's token, `state` and `log` leave out each entry's encoder and note, and are cached at the edge for 5 seconds
(the public page polls every 10 seconds, the editor every 4). Emails and member ids are never returned.

API (src/worker/bicam.ts): `GET /api/bicam/2027/state`, `GET /api/bicam/2027/log?since=|before=&item=&dept=`,
`GET /api/bicam/2027/me`, `POST /api/bicam/2027/edit | undo | settings`.

## Public API and MCP (2026-12-12)

Jason: "add an api endpoint". `src/worker/bicam-api.ts`, in the public API (`/api/v1`, CORS-open, read-only,
documented at `/docs#bicam`, in the OpenAPI spec under the tag `bicam-2027`), by the public page's rules (decided
lines at their approved amounts, the rest carried over; totals the whole amount as it stands; no drafts, names or
notes), cached 15 seconds:

| Endpoint | MCP tool | What |
|---|---|---|
| `GET /api/v1/bicam/2027` | `get_bicam_2027_overview` | totals per version, the ceiling, lines decided, every department, the annexes |
| `GET /api/v1/bicam/2027/departments/{id}` | `get_bicam_2027_department` | lines and projects with NEP/House/Senate/bicam, `decided`, headings, PDF pages; `decided`, `differ` (`nep-house`, `house-senate`), `q`, `limit`, `cursor` |
| `GET /api/v1/bicam/2027/changes` | `list_bicam_2027_changes` | decisions and withdrawals, newest first; `department`, `since` (seq), `limit`, `cursor` |

The amounts are R2's `bicam/2027/` files (the `DATA_BUCKET` binding; without it, the public copy), the decisions D1's
`bicam_log`. A department request reads its whole file (DPWH's is 6.7 MB) and pages the rows.

## Static data (R2 `bicam/2027/`)

`npm run build:bicam` (scripts/bicam/run.sh → build_bicam.py; needs duckdb: `SENATE_PY=/tmp/senate-cr-venv/bin/python`)
reads what the House and Senate builds already made (nothing is parsed here):

- `hgab/2027/explorer/d/<dept>.json`: every House line with its NEP and House amounts;
- `senate/2027/<current>/explorer/<dept>.json` (the Senate amount of every House line it changes, and each agency's
  General Summary total) and `senate/2027/compare/lines/<dept>.json` (Annex A's rows);
- `senate/2027/compare/<program>/projects.parquet`: every project in any version; and the current version's
  `annex_a4.json` (the heading path of each DPWH project the Senate inserts).

It writes `overview.json` (volumes, departments, agencies, annexes, totals, the build's checks), `manifest.json`, and
`d/<dept>.json` (one department's tree). Ids are stable across rebuilds: a House line `ia:<pdf page>:<line>:<class>`
(as the Senate explorer keys it), a line without a House page `n:` + a hash of its path, a Senate line `s:` + a hash,
a reconciling line `r:`, a project `<annex>:<side-by-side id>`.

Placement and checks (the build stops unless the programmed NEP, House and Senate totals and the unprogrammed totals
equal the General Summary's):

- A Senate line Annex A inserts (status new / new_class; its "TOTAL" rows and objects of expenditure aside) goes where
  Annex A says: an added class under the House heading it cites; an inserted heading after the House line at the page
  and line its instruction names ("Between lines 50 and 51"). Rows Annex A prints at two levels (a region's total above
  its one office, "1. Support to Foreign-Assisted Projects" above its lettered lines) count once: a row whose amount the
  next rows at deeper headings add up to.
- A row Annex A amends a House line with but couldn't key to it (the Unprogrammed Appropriations' first purpose, PDIC
  ₱57B → 0) is applied to the House line of the same agency and class with that House amount under a heading that reads
  the same.
- **Reconciling lines**: whatever an agency's Senate total (the General Summary) still differs from its lines by is one
  line, "Rest of the Senate’s change to this agency" (largest: DOTr −₱665M, CHED −₱255M, PNP +₱207M, SRA +₱350M; DepEd
  +₱1.89B, a row citing a House amount that differs from the bill). The DPWH NEP's project list differs from its tables
  by −₱2.18B: one NEP line. Agencies the Senate adds (the National Tobacco Administration) are new agencies.
- DPWH projects follow the House tables' conventions: every Central Office project under NCR > Central Office; "BIP -
  X" is "Basic Infrastructure Program (BIP) - X"; a House activity covering several annex headings (water supply,
  septage, rainwater) by its words.

## Setting it up (production; ask first)

1. `npm run build:bicam`, then `npm run upload:bicam` (R2 `bicam/2027/`).
2. `npx wrangler d1 execute budget --remote --file=scripts/bicam/bicam-schema.sql`.
3. Add the encoders (their sign-in email, a name for the log, a role):
   `npx wrangler d1 execute budget --remote --command "INSERT INTO bicam_editors (email, name, role, added_at) VALUES ('…', '…', 'admin', datetime('now'))"`.
4. Merge; the pages read R2 and D1. The public page works without step 2 (it shows the versions' amounts and says the
   live amounts couldn't load); the editor needs it.

Locally: `npm run db:bicam` (the tables in the local D1) and `BICAM_DEV_EDITOR=<a name>` in `.dev.vars`: without a Clerk
publishable key the editor sends `Authorization: Bearer dev`, which the Worker then answers as an admin with that name
(never set it on the Worker). Bind the dev server to the Tailscale address, not 0.0.0.0, while that's set.

## Not yet

- Special and general provisions (Annex B): text, not amounts.
- The DepEd school lists the Senate prints (Annex A-2.a to A-2.c) are not items of their own: their amounts are in the
  DepEd lines Annex A inserts.
- A department's bicameral total on the General Summary is computed from the log (each entry carries its item's
  amounts); a department page sums its lines. They agree unless an entry was made against older static data.

## The tab

"Bicam" is the top tab after Overview. From 2026-12-11 it was "Live Bicam" with a flashing green dot (`.live-dot` in
`src/site-header.css`, still there for other live things); on 2026-12-15, the conference done, Jason asked to drop the dot
and the "Live" (`BICAM_TITLE` in `src/lib/bicam.ts`). Since 2026-12-11 the nav has nine tabs: Review moved to the links at
the top right and the 2026 Budget Tracker to the footer.

## The conference is done (2026-12-15)

Jason: "update the state that the bicam has been done ... say something about that we are waiting for the committee
report on the landing ... say that the team is still reconciling the work and waiting for the report". The stages
(`src/lib/budget-stage.ts`) mark Bicameral done and add **Ratification** (current: waiting for the bicameral conference
committee report, which both chambers then ratify); the House section's stage strip has seven columns. Three notices say
the same thing: the landing page's (`StageNotice` in `BudgetOverview.tsx`, top of the hero, "See the Bicam"), the NEP
overview's (`StageNotice` in `Nep2027Story.tsx`) and the public Bicam page's (`Ongoing` in `BicamApp.tsx`: amber,
"Report pending", no dot). The public bar reads "Up to date" without the pulse (the editor keeps "Live"). The API's
`meta.notice` (`BICAM_NOTICE`) and the MCP tool descriptions say the conference is done and the report pending. When the
report is out: move `current` to the GAA, rewrite the three notices, and add the bicam to the landing page (done 2026-12-23: the landing page is now built on the report).

## The committee report (2026-12-23)

Jason: "Here's the drive for the bicam report. We need to update our numbers based on this. This includes the annexes as
well. Backup first the live bicam values and give me a report of what was changed." The report is the GAA as enrolled
(Volumes I-A, I-B, I-C and II, the General Summary, the Joint Explanation and the provisions matrix), "BICAM Report
(H.B. No. 10858)". Every bicam amount now follows it, as log entries (signed by an admin, note "Bicameral conference committee
report …"): approved 1 (decided) where the report's amount differs from the House bill's, 2 (carried over) where it's
the same. The "Decided, posting delayed" flags went off.

How it was read (scripts outside the repo, `/data/bicam-report-2027/`):
- **Lines**: Volumes I-A and I-B parsed with `scripts/hgab-lines/parse_hb.py` (the enrolled print has no line
  numbers: they're synthesised from the row spacing, and each page's margin from the amount column's right edge), then
  matched to the House bill's line items by agency name and full path. Lines the report has and the House doesn't go on
  the Senate's or the NEP's line where one matches (same agency and class, near-identical title, same amount), else they
  are new lines. A House line with no exact match is paired with a leftover report line in the same agency, place and
  expense class when the titles agree in any word order, or one contains the other at the House's or the Senate's
  amount (the report renames some: NIA's eight new national irrigation projects, DA's "Agri-Transport Support and
  Infrastructure Project", DOTr's "Active Transport Program"). A pairing with a Senate line needs a word that tells
  them apart in common (the Senate's print labels several DOTr airports "Borongan Airport"). Every department adds up to
  the report's General Summary exactly.
- **DepEd's non-implementing schools list**: `parse_annex_deped.py` on the enrolled Volume I-B.
- **DPWH**: Volume I-C (17,446 projects, ₱609,078,158,000) matched to the House and Senate projects by title within
  office, region and activity; a low-confidence match is kept only if its place names and numbers agree, else the
  House/Senate project goes to 0 and the report's is a new project. DPWH's Operations lines in Volume I-B are 0 (the
  project tree carries them), as are the `u:` not-yet-itemized lines (DPWH's and DOTr's).
- **Farm-to-market roads, HFEP, NIA**: the enrolled lists (Volume I-B annexes) matched the same way.

**Corrections.** The first pass (55,861 entries) missed the renamed House lines (it set them to 0 and added them again
as new) and paired six Senate lines by a loose title match; a re-check added 56 entries (renamed House lines back at
the report's amounts, the 21 copies cleared with a NULL entry, the airports and the LTFRB building on lines of their
own, Sorsogon State University's ₱60M on the Senate's dormitories line). No department total changed.

**Change report**: `/data/bicam-report-2027/report/bicam-report-changes.md` (department totals before and after,
decisions the report overrode, new and dropped items, DPWH and annexes, caveats) and two CSVs (every item; changed items
only). The scripts that read and matched the report and wrote the log entries are in `scripts/bicam/report-2027/`
(paths point at `/data/bicam-report-2027/`; the parsed report and the maps are there, not in the repo).

Data (`scripts/bicam/add_gaa.py`, run by `run.sh` after `add_unitemized.py`): every id a department file held more
than once (DepEd's schools list, printed without line numbers, and six House lines sharing a page and line) gets `:` and
six hex digits of its place; and the lines, projects and agencies the report itemizes that no version has, from
`scripts/bicam/gaa-2027.json`, with `o: "gaa"` and `gp` (the report's page). The page and the API mark them "Bicam
report only" (`only_in: "gaa"`). The notices (landing, NEP overview, Bicam page, API, MCP, /docs) say the report is out;
the stages still mark Ratification current until both chambers have ratified it.

### Reworded and split report lines (2026-12-23)

Jason asked whether the "New bicam inserted projects" board's projects
(`/bicam/2027/dpwh?view=projects&mv=added`) are really bicam-only insertions, then: "Fix those reworded and split and
update the bicam pages and leadeboards". Of the 527 DPWH projects (₱18.83B) only in the report, a check by office,
km posts / stations, coordinates and amount, then the PDF (`/data/bicam-report-2027/work/checks/`
`dpwh-added-verify-20261223.csv`, `classify2.py`, `pdfcheck.py`) found about 56 lines (₱3.69B) that are a NEP, House or
Senate project the report prints in other words or km posts (each printed once: Candoni–Sipalay K0161 ₱40.6M is one
line on p.182), 5 called splits, and about 20 the GAA prints twice (Sominot road pp.667–668, Kiharong pp.977/982, San
Gabriel and Sevilla each twice on p.756, Linconan pp.993/995, Anupul pp.711/712, Bukidnon's Senate MPBs). The rest are
new by their titles.

**Fix**: `scripts/bicam/relink-2027.json`, checked one by one: 51 lines (₱2,857,700,000; 49 reworded, 2 Zapote River
revetment lines that split House project 4299) onto 50 projects. `add_gaa.py` leaves the line out (and a heading only
it filled), `add_final.py` adds its amount to the project (it checks the amount is the report's), `add_pages.py` gives
the project the line's page when it has none and `gt` (the report's wording, " — under <activity>" when the report
prints it under another activity) or `gs` (how many lines, when split), `build_programs.py` writes `report_title` /
`report_lines` to the program parquet, and `build_report.py` folds them the same way in report.json and
report-insertions.json. The Browser shows "Bicam report: …" under the project's title, and the program page's list
shows it too (and in the CSV). Department totals don't change. Left as report lines on purpose: Maharlika Highway's
four road-widening lines (₱2B; Road Widening is another activity than the House's rehabilitation line; only the
rehabilitation part within K0816–K0831 relinks to House 880), Parian–Bucal, Kaybagal (could be the Iconic Tower),
Quezon Eco-Tourism San Antonio, Guimbal (NEP), the two Oton–Buray lines, Dinalungan Zone 2, and four doubtful ones
(Wawandue, Ninong Isidro, Sta. Quiteria, Gusa). The printed-twice lines stay too (a Double entries page is planned).

**Effect**: DPWH only in the report 527 → 476 (₱18.83B → ₱15.97B), projects 19,206 → 19,155. Of the 50 projects, 34
removed → same, 8 stays removed → put back, 2 NEP only → put back (NEP), 4 removed → new amount (the report's is lower:
Maharlika ₱1B → ₱500M, Passi Bypass ₱191.6M → ₱132.6M, Guimbal–Igbaras ₱48M → ₱32M, Tulludan MPB ₱8M → ₱4M), 1
Senate insertion removed → kept (Natan MPB), and Zapote new amount → same. Insertions page: put back 3,609 → 3,617,
stays removed 485 → 477, House insertions removed 392 → 371, in the report only 692 → 643. Three lines sit under
another activity in the report (Candoni–Sipalay, Siocon–Sirawai, Tulludan): the project keeps the House bill's heading,
so on the report page Network Development reads ₱11,995,000 more and Asset Preservation as much less than the report's
own program totals.

## Executive report (2026-12-23; public since 2026-12-29)

Jason: "can you make me the bicam report page similar to our other report pages". `/bicam/2027/report/*`
(`src/pages/BicamReport.tsx`, `src/bicam-report.css`) in the Senate report's shell (`hgab-review-report.css`,
`senate.css`): a bar, pages on the left, cards, findings and tables. **Public since 2026-12-29** (Jason, as the House
bill's review report went public: "Public, linked from review report"): linked to and from the project red-flag report
(`/hgab/2027/review/report`; its header, overview, Bicam update page, and this report's header and DPWH page), in the
sitemap, indexed, not in a menu. Until then: no menu or sitemap, noindex, "please don't share it". The stamp reads
"Under citizen review · figures as of" report.json's `built_at` (it said "set on 23 December" while the figures kept
following the Bicam pages' corrections), and "Changes to this report" (`REPORT_CHANGES` in the page) sits at the foot.
Eleven pages: Overview, The whole bill, House or Senate?,
Largest changes, Infrastructure programs, DPWH, Foreign-assisted projects, Insertions and put backs, New and dropped, Our
update, About. Item rows
link to the Bicam page (`/bicam/2027/d/<dept>?item=<id>`). Nothing about encoders: no names, no drafts.

Figures: `bicam/2027/report.json` from `scripts/bicam/report-2027/build_report.py` (reads `/data/bicam-report-2027/`:
the General Summary, the change report's item CSV, the patched rows, the plans, and the public API before and after
the update; writes `data/bicam/2027/report.json`, uploaded with `upload:bicam`). Rules worth knowing:
- **Activities, not lines**, for "whose amount" and the largest changes: a program, activity or project with its
  expense class and fund source, its lines summed across regions and offices. Line by line, one decision reads as many
  (the Senate moved DepEd's ₱31.2B for new school positions from the Central Office line to the regions' lines; as
  lines, "₱31.2B cut" plus seventeen raises). Both counts are on the page.
- The Senate's 54 lettered unprogrammed purposes ("A. DAR — …" to "AU. DOTR — …", ₱102.9B) count as the one
  purpose the House bill and the report have, "Support to Foreign-Assisted Projects".
- A line's name comes from its full path (the most specific heading, with fund source and expense class); the change
  report's label is only the path's last three parts.
- A 0 can mean moved: DA's Animal Industry Development and Competitiveness Program (₱20.0B) is 0 in the Senate's
  version and the report, and DA ends only ₱1.65B below the House; the page says so.
- Statuses are the public page's (its API): 126 items an encoder decided at the House amount stay decided.

## Static since 2026-12-23

Jason: "instead of edit entries it can now be hardcoded the same way with our house, senate, versions right? as it's
unlikely we will be editing it further. This makes our bicam static from now on instead of relying on bicam_logs from
now on."

- **The amounts:** `scripts/bicam/freeze_final.py <log sqlite>` reads a copy of `bicam_log` (`wrangler d1 export`, or the
  local D1 file seeded from it) and computes each item's amount as the public API did (newest approved entry, else the
  House bill's; a line its projects set follows them). It refuses drafts, base settings and orphan ids, and with
  `--check <saved /api/v1/bicam/2027>` that every department equals the API's. It writes
  `scripts/bicam/final-2027.json`: `departments` (43 totals) and `amounts` (only the 4,556 ids whose amount differs
  from the House bill's), with the log's last seq (93,999) and time (2026-12-23T06:12:28Z).
- **The data:** `scripts/bicam/add_final.py` (the last step of `run.sh`, after `add_gaa.py`) puts `b` on every line,
  project and node; `bicam`, `decided` and `carried` on departments; `bicam` on agencies, the overview rows, the annexes
  and the totals; and `final` (source, set_on, log) on the overview. It stops if a department differs from
  final-2027.json or an amount is missing. Idempotent. Programmed ₱4,494,082,001,000 (the ceiling), unprogrammed
  ₱111,984,494,000; DPWH ₱649,056,577,000.
- **Changed / unchanged** (Jason, 2026-12-23: "we need to replace the "decided" with what actually changed in the
  bicam report to properly reflect what items where changed"): readers see **changed** where the report's amount
  differs from the House bill's (4,556) and **unchanged** where it's the same (66,823): the top bar ("Changed in the
  bicam report", "Unchanged"), the filters, the Summary's column, captions, the list at `/approved` (titled "Changed in
  the bicam report"), the item panel and the CSV (`changed` yes/no). The API says so too: `status` `changed` /
  `unchanged`, counts `changed` / `unchanged` (overview: `changed.lines`, `changed.unchanged_lines`), filter
  `changed=true` (`decided` still accepted), `projects_changed`; `approved` / `approved_at` are gone. "Decided" and
  "carried over" stay only where they mean the encoders' approvals: the log (`/changes`), the editor and the executive
  report's "Our update" (Before = encoded, Now = changed / unchanged). A line its projects make up is changed when
  any of its projects is. Under the log, 126 items an encoder decided at the House amount counted as decided (4,682);
  now they are unchanged. The words live in `W` (BicamApp.tsx).
- **The code:** `BICAM_FINAL` (`src/lib/bicam.ts`). The page builds its values from `b` (`staticValues`), never polls
  and never reads the log except for history (`/changes`, an item's panel). The editor shows "The bicam is final"
  (`Final` in `src/pages/BicamEditor.tsx`); the Worker answers 410 `bicam_final` to every write (edit, undo, bulk,
  settings). The public API and MCP read `b` (`meta.final: true`, `meta.source`); answers are cached like the other versions' (5 min, 1 h at the edge) instead of 15 s.
- **Deploy order:** upload `bicam/2027/` to R2 first (the new fields are additive; the old code ignores them), then
  deploy the code. Code without the new data reads every bicam amount as the House bill's.
- **A correction** (the team is still verifying): change `scripts/bicam/final-2027.json` (the amount by id, and the
  department total), rerun `scripts/bicam/run.sh` (or just `add_final.py --out data/bicam/2027`), upload, and log it on
  the page. Don't write to `bicam_log` again; it stays as it was on 2026-12-23 (93,999 entries).

## Labels: what the Senate and the bicam did with a project (2026-12-23)

Jason: "In FMRs and possible on other projects we have the label "Removed by the Senate" but which eventually made it
to bicam, we need to add multiple labels for those various transitions. For the annexes I would like to have those
labels as part of the filters as well."

Every project keeps its Senate label (`st`, `STATUS_LABEL`) and gets a second for what the bicam report did with it,
`bicamMove()` in `src/lib/bicam.ts` (from the four amounts; `MOVE_LABEL`, `MOVE_TITLE`):

| `bicam_move` | Label | When |
|---|---|---|
| `put_back` | Put back in the bicam | the Senate removed it (House > 0, Senate 0), the report has it |
| `stays_removed` | Stays removed in the bicam | the Senate removed it, the report doesn't have it |
| `removed` | Removed in the bicam | in the Senate's version, not in the report |
| `kept_insertion` | Kept in the bicam | in the Senate's version but not the House bill, the report keeps the Senate's amount |
| `insertion_new_amount` | Kept in the bicam, new amount | the same, at another amount |
| `senate_amount` / `house_amount` | Senate / House amount in the bicam | House and Senate differ, the report takes one |
| `new_amount` | New amount in the bicam | neither the House bill's nor the Senate's |
| `put_back_nep` | Put back in the bicam (NEP) | NEP only, the report has it |
| `added` | Bicam report only | in no version, in the report (replaces the old `o: gaa` chip on projects) |
| none | | the same in all three, or NEP only and not in the report |

Counts (Senate removed → put back / stays removed): DPWH 3,333 / 207 (3,325 / 215 before the relink below), farm-to-market roads 198 / 204, NIA 84 / 65,
HFEP 2 / 1. The chips are amber with a left rule (green for put back and kept, red for removals), after the Senate's.
**Annex filter:** Jason, the same day: "Our recent dropdown filter does not styled similar to our other dropdowns (see
our reviewer filters with multiple choices)" and "The senate dropdown can be removed. The bicam multiple-choice
options". One "Bicam label" dropdown beside the filter chips, the reviewer's (`Dropdown` / `Check` / `PanelFoot`, now in
`src/components/FilterDropdown.tsx`, re-exported by ReviewFilterBar.tsx; accent `--rv-flag` on `.bc-rv`): the labels
in four groups (`MOVE_GROUPS`), each with its count among the annex's projects under the current filter chip; a project
shows when it has any checked label. URL `mv`, comma-separated (`?mv=put_back,stays_removed`); `st` is ignored now
("Put back in the bicam" is every project the Senate removed that the report has, so `?st=cut&mv=put_back` links still
work). With labels picked a line shows only through its projects. The CSV has `senate_label` and `bicam_label`.
**Totals:** "Filtered result should have some total somewhere": whatever a filter chip, a search or labels match is
added up in a strip above the table (`.bc-match`): how many lines and projects, NEP, House, Senate, bicam, vs House and
vs Senate. It adds the rows it shows: a line's matching projects in place of the line, else the line. API: `bicam_move` + `bicam_move_label` on project rows; `senate_status` and
`bicam_move` filters on `/departments/{id}` (and the MCP tool).

### Insertions and put backs (2026-12-23)

Jason: "Can you make me a new page for the insertions report and put back in the bicam report in the
bicam/2027/report". `/bicam/2027/report/insertions` (`InsertionsPage`), figures from report.json's `insertions` block
(`build_report.py`, the change report's project items with the Bicam page's labels: `bicam_move()` mirrors `bicamMove`
in `src/lib/bicam.ts`, the Senate label comes from the data's `st`; regions normalized by `region_name()`). The four
project lists only (DPWH, FMR, HFEP, NIA); lines are on Largest changes and New and dropped.
- Removed by the Senate (House > 0, Senate 0): 4,094; put back in the bicam 3,617 (₱101.2B; 3,557 at the House amount;
  3,265 House insertions; DPWH 3,333, FMR 198, NIA 84, HFEP 2), stays removed 477. By region, and the 30 largest.
- House insertions (no NEP amount): 6,971 (₱189.2B); Senate removed 3,564; report keeps 6,519 at the House amount,
  changes 81, removes 371. These agree with Infrastructure programs' `house_inserted` counts.
- Senate insertions (in the Senate's version, not the House bill): 1,650; kept 1,402, new amount 30, removed 218
  (agree with `senate_added_kept` / `senate_added_dropped`).
- Report only (no version, or NEP only): 692 (₱24.8B), 40 from the NEP.
**Every project, filtered** (Jason, the same day: "I think this needs the filters now as well instead of largest"): the
"largest" lists gave way to one list of all 9,843 projects in those groups (`InsertionsList`), from
`report-insertions.json` beside report.json (build_report.py, `--list-out`; its own file, ~2.1 MB, ~380 KB gzipped, so
the other report pages don't load it; columns in `cols`, region an index into `regions`, `g` a bitmask: 1 removed by the
Senate, 2 House insertion, 4 Senate insertion, 8 report only). The reviewer's dropdowns (FilterDropdown.tsx): Group,
Bicam label (the annexes' `MOVE_GROUPS`, now in src/lib/bicam.ts, plus "Same in all three" for House insertions every
version agrees on, 3,261), Project list, Region (north to south), and a search; any checked value within a dropdown,
all dropdowns at once, each count what that value keeps under the others. URL `g`, `mv`, `k`, `r`, `q`, `sort`
(`house`, `bicam.asc`…), `page` (100 a page). A totals strip adds up what matches (NEP, House, Senate, report, vs House,
vs Senate); CSV of what matches. Largest first (in whichever version is largest) until a column is sorted.
Every count in the table links to the Bicam page's annex filtered by the labels (`?mv=put_back`). The Overview
has a finding that links here. Rebuilding report.json changed nothing else in it (checked).

## The bicam report's pages (2026-12-23)

Jason: "Our annexes does not link the bicam report PDF page numbers". Every line and project we matched to the report
has `gp`: [GAA document, PDF page], shown as "Bicam report p.N" after its NEP, House and Senate pages (`Pages` in
BicamApp.tsx; API `pdf_pages.bicam`). The PDFs are on R2 at `bicam/2027/pdf/` (`gaa2027-vol-ia`, `-vol-ib`, `-vol-ic`,
`-vol-ii`, `-general-summary`; uploaded 2026-12-23); `pdfHref` and the API's `pdf()` send `gaa2027-*` there.
- `scripts/bicam/report-2027/pages.py` writes `scripts/bicam/report-pages-2027.json` ({document: {id: page}}) from the
  maps the amounts came from (`/data/bicam-report-2027/work/map/`): farm-to-market roads, HFEP and NIA
  (annex-*-verified.csv, Volume I-B), DPWH (dpwh-map-verified.csv, Volume I-C), lines (line-match.json: a House line's
  report row, or a Senate / NEP-only line a report row was placed on; Volumes I-A and I-B) and DepEd's schools list
  (enrolled_deped_annex.csv by region, division and school, Volume I-B). Verified matches only.
- `scripts/bicam/add_pages.py` (run.sh, after add_final.py) writes them; items only the report has keep the `gp`
  add_gaa.py gave them. 67,365 items: 2,437 annex projects, 16,919 DPWH projects, 27,283 lines, 20,726 school lines.
  No page: projects the report doesn't have (981 annex, 2,287 DPWH) and 770 lines we couldn't place.
- Checked against the PDFs (pdftotext): sampled annex projects and lines are on their pages; a project the report
  renamed is on its page under the new title.

## Ratified (2026-12-23)

Jason: "btw it has been ratified just today our overview is wrong". The House and the Senate ratified the bicameral
conference committee report on 23 December 2026, the day it came out; it goes to the President, who signs it into law
and may veto items. `src/lib/budget-stage.ts`: Ratification done ("Dec 23, 2026"), a new Signing stage current (the
House bill section's timeline, `.hgab-timeline-track`, now has 8 columns; the NEP notice's timeline sizes itself). The
landing page's notice and hero (and its bicam sections), the NEP overview's notice, the Bicam disclaimer (`BicamNotice`: "ratified, not
yet law"), the Bicam Overview, the Browser's General Summary note, the executive report (public since 2026-12-29), the API's `meta.notice`
(`BICAM_NOTICE`), the MCP tool and OpenAPI descriptions and /docs say so; /docs What's new has the entry. When the
President signs it: Signing done, the GAA stage next, and these notices again.

## Section menu (2026-12-23)

Jason: "Under bicam we now need a subnav to have our pages similar to the Senate: Overview / Browser (replaces the Line
by Line) / Red Flags / Double Entries / Leaderboards / Districts / DPWH / Farm to Market / Health / Irrigation / Foreign
Assisted / Provision / About".

`BicamHeader` (`src/components/BicamBits.tsx`) is the Senate's header for the bicam: the site masthead with a sub-nav
and the same links in the mobile drawer. BicamApp's shell uses it, so every Browser page has it too. The menu shows only
pages that exist:

| Menu | Address | Page |
|---|---|---|
| Overview | `/bicam/2027/overview` | `src/pages/BicamOverview.tsx`: the bicam report as the budget, the NEP, House bill and Senate beside each figure (see "The overview: the whole flow" below): the lede, the totals, the stage strip, From the NEP to the bicam report (totals, the four lists, foreign-assisted), six findings (the departments that move most from the NEP, whose amount where the chambers differ, DPWH, the other three lists, foreign-assisted, put back), the four project lists (NEP → bicam, then the House bill → bicam bars), departments ("Compare with" NEP / House bill / Senate; all 43 and whose total the report follows), the documents |
| Browser ▾ | `/bicam/2027` (and `/d/*`, `/annex/*`, `/approved`, `/changes`) | BicamApp, without its title row and "Report out" notice (below). A dropdown (`BICAM_BROWSER`, below): General Summary, Volume I-A, Volume I-B, Annex A-1 (FMR), A-3 (HFEP), A-4 (NIA), A-5 (DPWH), Changed in the bicam report |
| DPWH, Farm to Market, Health, Irrigation | `/bicam/2027/{dpwh,fmr,hfep,nia}` (`?view=overview` or `projects`) | `src/pages/BicamProgram.tsx`, the Senate's program pages for the bicam (below); each a dropdown in the menu |
| Foreign-assisted | `/bicam/2027/foreign-assisted` | `src/pages/BicamFap.tsx`: totals, the 12 largest changes on one scale, by department, every line (search, CSV), each linking to its Browser row |
| About | `/bicam/2027/{sources,methodology,data}` | `src/pages/BicamAbout.tsx`: the report's five PDFs with pages and SHA-256 (the files on R2 are byte for byte the ones received); how the report is read and matched, the labels; the API, static files, CSVs |

The Overview and Foreign-assisted read `bicam/2027/report.json` (`loadBicamFigures`, the executive report's cache key).
`build_report.py` now writes `foreign_assisted.projects`, all 109 lines, largest first; older files have only `largest`
(the page falls back to it). The figures leave out the NEP's unprogrammed appropriations (our NEP data has none): the
Overview's tables show "—" for its NEP.

### The overview: the whole flow (2026-12-23)

Jason: "For the bicam overview, it keeps referring to the house bill project when it's now the full flow from nep to
bicam. Should we be comparing house to bicam or just have a bicam summary overall with references/comparison across
other versions that way we're fixed with the latest version". The overview now reads as a summary of the budget as the
report has it, the version Congress ratified, with the NEP, the House bill and the Senate beside every figure, and the
NEP (the President's proposal) as the default comparison:

- Lede and KPIs: the report keeps the NEP's total to the peso (₱4.49T programmed, the NEP's ceiling; ₱112.0B
  unprogrammed, the NEP's amount); 37 of 43 departments and funds end with another total than the NEP's, ₱117.7B moved
  between them (department totals, so smaller than a line-by-line count).
- **From the NEP to the bicam report** (`Flow`): total, programmed, unprogrammed, the four project lists and
  foreign-assisted projects (programmed) in all four versions, bicam vs NEP. Since 2026-12-28 (Jason: "let's also add the
  project counts") each list shows its projects with an amount in each version under its amount, and the change in
  projects under bicam vs NEP: DPWH 11,420 → 16,272 → 13,821 → 17,442; farm-to-market roads 704 → 964 → 786 → 892; HFEP
  545 → 564 → 780 → 780; NIA 791 → 828 → 797 → 842; foreign-assisted 104 → 108 → 109 → 108 lines. `report.json`
  `programs.<key>.count` (build_report.py counts them on the program pages' lists, `programs/<key>/projects.parquet`, and
  stops if a list's amounts differ from report.json's) and `foreign_assisted.count` (its lines). Then (Jason: "The overview
  would need to have the total number of lines and projects too") Total, Programmed and Unprogrammed show projects and
  printed lines: programmed 13,460 projects and 47,535 lines in the NEP, 18,628 and 47,575 in the House bill, 16,184 and
  48,365 in the Senate's version, 19,956 and 48,337 in the report; unprogrammed 5, 5, 55 and 5 lines (the Senate lists its
  support to foreign-assisted projects purpose by purpose); total lines 47,540, 47,580, 48,420, 48,342. `report.json`
  `counts` (build_report.py): a line is a department tree's `x` outside DPWH's project section (`pj: 1`); the 24 lines that
  carry the other lists' projects (`x.pj`) count as their projects, and the bookkeeping rows (`r:`, `u:`) aren't lines. The
  counted lines, what the project-carrying lines have beyond their projects and the bookkeeping rows make up the programmed
  budget less the four lists to the peso in all four versions (the build stops if not). Our NEP data has no unprogrammed
  lines; the NEP prints the House bill's five at the same amounts (Volume III, p. 966; the build checks the House bill's
  five against those amounts, `NEP_UNPROGRAMMED_LINES`).
- The findings put the departments against the NEP first; DPWH, the other lists and foreign-assisted quote all four
  versions. "Where the chambers differ" (whose amount) and "Put back" stay: they are what the conference decided.
- Program cards: NEP → bicam with the change, then the House bill → bicam bars (where the bicam's projects come from),
  House bill and Senate under them.
- Departments: **Compare with NEP · House bill · Senate** (`vs=house`, `vs=senate`; NEP by default, no parameter);
  the two lists, the headline and the table's change column follow it; all four versions are always shown.
- The NEP's unprogrammed appropriations: report.json's NEP side has 0 (our NEP data leaves them out); the pages use
  `NEP_UNPROGRAMMED` (₱111,984,494,000, NEP Volume III and Volume I Table II, `src/lib/bicam-section.ts`: `deptNep`,
  `nepTotals`, `deptIn`), so the NEP's total is ₱4,606,066,495,000, the House bill's and the report's.
- A line-by-line "moved from the NEP" was tried and left out: at lines plus DPWH projects the report moves ₱498.8B
  (11,741 of 67,792 differ), but the House explorer's ₱219.8B is counted on its own lines and the two don't compare
  (grouping DPWH projects by office gives the House ₱242.2B, not ₱219.8B).

The landing page (`BudgetOverview.tsx`) is built on the same report.json since 2026-12-23: where the budget goes, what the
conference decided, and the earlier versions as a timeline that opens (see AGENTS.md).

### Program pages

Jason: "The subnav links (Dpwh, farm to market, health, irrigation, foreign-assisted) aren't shortcuts to the browser.
Those are table view, reports, charts, summaries per particular annex. See our senate version's pages for references".
So each of the four project lists has the shape of `/senate/2027/<program>` (`SenateProgram.tsx`), with the bicam
report as the newest column:

- **Overview**: NEP, House bill, Senate and bicam totals, the change against the House bill and against the Senate;
  the House bill → bicam bars (`ProgramBars`, shared with the section Overview); every project by its bicam label
  (`PROGRAM_MOVE_GROUPS`: the Browser's labels plus "Same in all three" and "NEP only"), each linking to the list
  filtered to it; by region, by program line (HFEP: kind of budget) and by office (DPWH, NIA), with a diverging bar of
  the change and "projects changed".
- **Projects**: DuckDB-Wasm over the program's parquet. **Bicam only** is on by default (Jason: "a "Bicam only"
  filter for the projects that were in the budget to prevent confusion and it should be toggled by default"): only
  projects with a budget in the report, the totals line reading "N projects in the bicam report · Bicam ₱X · the same
  projects: NEP / House bill / Senate"; the button says how many it hides. Off (`all=1`) adds the projects the report
  leaves out (stays removed, removed in the bicam, NEP only; `NOT_IN_BICAM`) and the totals against the House bill and
  the Senate. Links to those labels (`bicamProgramList`) turn it off. Other filters: Region (`region=`), Bicam label
  (`mv=`, grouped like the Browser's; the left-out labels only with Bicam only off), program / kind of budget / office
  chips from the Overview's tables, search (`q=`); sortable columns, pages of 50, a CSV of the filtered list. No Senate
  label: the bicam label's groups already say what the Senate did (its "removed" is always put back or stays removed;
  added / restored → kept or removed in the bicam; raised / reduced → the Senate's, the House bill's or a new amount),
  and the amounts' gaps show the rest. Each title opens the project's row in the Browser and carries the label in a
  word (`PROGRAM_MOVE_SHORT`: Put back, Kept, New, Senate's, House's, Report only, Removed, Stays removed; the full label
  as its tooltip; none for the same in all three). Page links go to the NEP, House bill, Senate and bicam report PDFs.

Data: `scripts/bicam/build_programs.py` (last step of `run.sh`) writes `bicam/2027/programs/<program>/projects.parquet`
and `summary.json`. It walks the bicam's `d/<dept>.json` for the annex's projects and joins the Senate build's
`compare/<program>/projects.parquet` by id for region, office, program line and the NEP / House / Senate pages. The
report's own projects (`o: "gaa"`) and Senate rows without a region or program take them from the bicam headings (DPWH:
path[2–3], "Basic Infrastructure Program (BIP) - " shortened to "BIP - "; NIA: path[3–4]; the others: the program most
of the line's other projects have). `move` mirrors `bicamMove`; the build asserts its totals equal the annex's bicam
total and its parts the report's. 2026-12-23: DPWH 19,155 projects (₱609.1B; 19,206 before the relink), FMR 1,262 (₱17.4B), HFEP 963 (₱18.0B),
NIA 1,193 (₱18.8B; 30 without a region, the report's own). DuckDB-Wasm needs an absolute URL
(`bicamProgramParquet`): a bare `/data/...` path is read as a local file and the query never returns.

### The Browser's menu

Jason: "The browser needs its own dropdown as well for the Volume I-A, Volume I-B, Annexes: A-1 (FMR), A-3 (HFEP), A-4
(NIA), A-5 (DPWH), Changed in the Bicam report", then "We don't need to create the page, we just need to link it to the
browser sections". `BICAM_BROWSER` (`src/lib/bicam-section.ts`) links the Browser's own pages: the General Summary
(`/bicam/2027`), its volume rows (`/bicam/2027#vol-ia`, `#vol-ib`: the summary table's volume rows carry the volume's
key as their id, `Summary` scrolls to the hash under the sticky totals bar, `.bc-sum-vol` scroll-margin), the four annex
pages (`/annex/{fmr,hfep,nia,dpwh}`) and `/approved`. The item shown is marked (`browserKey`); a department page marks
only the Browser. In the mobile drawer the same links sit under "Browser".

### The Browser's header

Jason: "You can now remove the bicam browser header and "report out" notice to save space." The public Browser's
title row (the h1, now for screen readers only) and the "Report out" notice (`Ongoing`) are gone: the sub-nav names the
page, the totals bar follows it. The Files button stays on phones; the editor's header is unchanged. The label chips
(`.bc-mv`) lost their left border (Jason: "The left border on the labels does not make sense").

The Bicam tab, the drawer, `/bicam` and the Bicameral stage (`budget-stage.ts`) open the Overview; Ratification's note
says the report is out. The new pages are in the sitemap and have their own titles (`seo.ts`). The executive report
(`/bicam/2027/report/*`) stayed unlinked until 2026-12-29 (see "Executive report").

Double Entries is built (below, "Double Entries"). **Not yet**: Red Flags (a `bicam` key in the Senate build's
`compare/redflags.json`), Provisions (no parse of the enrolled GAA's provisions yet; the
conference's provisions matrix is in `/data/bicam-report-2027/src/`).

## Leaderboards (2026-12-23)

Jason: "Merge 162. Then let's work on the leaderboards". `/bicam/2027/leaderboard` (gallery) and
`/bicam/2027/leaderboard/:board` (`src/pages/BicamLeaderboard.tsx`), after Browser in the section menu. Boards in
`src/lib/bicam-leaderboard.ts`, drawn with the House leaderboards' pieces (`HgabLeaderboardBits`, `LeaderboardSiteContext`)
and share renderer, as the Senate's; no versions.

**Data**: `data/bicam/2027/leaderboard.json` from `scripts/bicam/build_leaderboard.py` (last step of `run.sh`), in
`LeaderboardData`'s shape:

- `entries`: the House leaderboard's 190 DPWH office groups (Lone / Shared, same people), each with a `bicam` block from
  `programs/dpwh/projects.parquet` rows under the office's House bill label (`districts.json`, 2027 hgab3
  `matched_label`): projects, NEP / House / Senate / bicam totals, change (bicam − House), put back (Senate removed or
  NEP only, bicam amount), left out (House bill projects with no bicam amount, House amount), Senate insertions kept /
  dropped, report only, House insertions (no NEP line) kept / left out, raised / reduced.
- `totals.bicam` {all, deo, central, other}; Central Office and regional offices are never ranked, each board footnotes
  them. The build checks entries + outside = the whole program, and the program = `report.json`'s DPWH totals.
- `placed_entries` (Jason, 2026-12-23: "update our leaderboard. And create a leaderboard for the legislative list"): one
  row per legislative district with projects placed in it (250), placed exactly as the Legislative Districts list places
  them: `build_leaderboard.py` imports `build_districts.py`'s `load_rows`, `placement_context` and `place`, so the two
  can't drift. A row has only the place fields (`key` = district id, `tier` 'A', `region`, `people` = its
  representative, `offices` [], `href` = the bicam district page), a `bicam` block over its placed rows (with NEP, for
  the images' stage line) and `placed`, the list's own figures copied from `districts.json` (rows, put back = House bill
  projects the Senate removed and the bicam put back, left out, added = not in the House bill, `by_office`). The build
  stops unless each district's House, Senate and bicam amounts, put back, left out and added equal `districts.json`'s, to
  the peso, and unless `districts.json` was built from the same placement. Districts no ranked office serves (five, in
  Lanao del Sur, Maguindanao and Tawi-Tawi) get their seat holder from the House index (`person_of`, a copy of
  `personOf`). `totals.bicam.placed` / `not_placed` sum the list's figures; placed + not placed = the program.
- `regions`: the same blocks per region.
- `whole_bill`: departments and agencies from `overview.json` (agencies with no budget in either version skipped);
  budget items = lines outside DPWH added up across their places (the executive report's activities, names by its
  `line_name`), only those the bicam changed; checked to add up to each department's change. Each item links its report
  page (`gp`) or its Browser row.

**Boards** (29): regions (DPWH budgets per region = the change, Put back, Left out); DPWH offices (Biggest DPWH budgets,
increases, cuts, amounts put back, projects put back, amounts left out, Senate inserted projects, New bicam inserted projects =
report only, House-added projects kept, Biggest increases over the NEP); legislative districts (section
`bicam-districts`, `entrySet: 'placed'`: Biggest DPWH budgets by district, Biggest district increases / cuts, Most put
back / left out by district, Most budget not in the House bill, Central Office projects by district; each footnotes what
no district holds, `totals.bicam.not_placed`); whole bill (department increases / cuts / in %,
agency increases / cuts, item increases / cuts, Biggest new items). Titles (Jason: "I want titles simplified. I never
liked things "how the bicam changed ..." … Make it straight forward"): a few plain words, kicker only "Bicam report";
the subtitle has the definition.

**Images**: each row prints NEP → House → Senate → Bicam (`StageAmounts.bicam`; the last amount red / green against the
House bill). Region images drop the NEP column on the narrow shapes when the bars would be under a tenth of the width.
File names `bettergov-bicam-2027-<board>-<shape>.png`. All 22 boards × 4 shapes render and fit (checked headless); the
7 district boards too (2026-12-23). A district board (`isPlacedBoard` in `src/lib/hgab-leaderboard.ts`) ranks
`placed_entries` (`rankEntries`), and the shared pieces drop what belongs to offices: no Lone / Shared tag or mark
(`PlaceCell tier={false}`, `tierMarks`), no DEO badge (no offices), "legislative districts" in the count and the empty
line, and its own image note, disclaimer ("Figures are the DPWH projects placed in each legislative district, not a
representative's") and source line (`shareOf`).

**Links**: an office row (and its people) opens its bicam district page (`/bicam/2027/districts/<id>`, `bicam_href`
in the build, as the Senate's `senate_href`). `BicamProgram`'s `office=` still takes several offices joined with `|`.

## Districts (2026-12-23)

Jason: "Let's add the districts pages". `/bicam/2027/districts` (overview; `?view=list` the cards; `?view=list-legislative`
the projects placed in each district) and `/bicam/2027/districts/:id`, after Leaderboards in the section menu as a
Districts menu, as the Senate's. The pages are the House bill's district components behind `DistrictSiteContext`
(`src/lib/district-site.ts`), given the bicam's addresses, card tab and figures by `BicamDistrictsProvider`
(`src/components/BicamDistrictBits.tsx`); no versions.

**Data**: `data/bicam/2027/districts.json` from `scripts/bicam/build_districts.py` (`run.sh`, before the leaderboards;
`--hgab`, `--senate`, which reads the Senate's current version from `versions.json`). Every DPWH project row of
`programs/dpwh/projects.parquet` goes to the House index office whose 2027 House bill label (`matched_label`) it carries,
as the Senate's and the leaderboards join them. A House bill row's House id comes through the Senate list (`senate_id` →
its `house_id`); the lines the House pages hold out of every district (office changed between the NEP and the House
bill; no office) are held out here too, so each office's House figure equals the index's. Each office:

- `rows`, `house_php`, `senate_php`, `bicam_php`;
- `status`, one per project against the House bill: `unchanged`, `put_back` (move `put_back`), `raised`, `reduced`,
  `left_out` (no bicam amount); for rows not in the House bill `senate_kept` (`kept_insertion`, `insertion_new_amount`),
  `report_only` (`added`), `nep_put_back` (`put_back_nep`), `senate_dropped` (`removed`);
- `inserted`: House insertions (no NEP line, the House pages' rule), kept and left out;
- `top_put_back`, `top_left_out`, `top_new`: the 8 largest, `[bicam item id, title, amount]`.

Also `deo`, `residual` (Central Office, regional offices, unmatched, office change, no office), `total`, `regions` and
`placed` (the bicam report's projects placed in each legislative district, with a `status` tally per status,
`added_rows` / `added_php` for the projects the House bill doesn't have, a `by_office` tally and a `by_basis` tally).
A House bill project sits where the House bill's cards place it (`locations.json`; the lines the House holds back for a
review stay off). A project the House bill doesn't have (Senate-added, new in the report, NEP put back, and the
Senate's dropped insertions) is placed by its office when that office serves only one district (its office group has
one district), `own` and `deo_to_leg`; one under a shared office, a regional office or the Central Office is not placed
(we don't read its title). Districts split as the House bill's Legislative Districts cards split them
(`scripts/build-hgab-locations.ts`): `by_office` by the office that lists the line, `own` (the district's office group,
unless the line changed office or has none), `other_deo`, `central`, `regional`; `by_basis` by how it was placed,
`title_psgc` or `deo_to_leg`. Each adds up to the district's totals, and each House bill amount equals the House split's
in `locations.json`, to the peso (its rows also count NEP-only lines). `not_placed` holds the rest (`house`,
`added_shared`, `added_central`, `added_regional`, `added_other`); placed plus not placed is the program. A district
whose office serves only it has that office's bicam amount under `own`, less the office's House bill projects placed in
another district or held back (checked for all 151 such offices). A House bill project is placed by the place its title
names, whoever carries it out, so Central Office projects are placed too: of the 16,063 placed, 13,137 own office
(₱177.65B in the bicam report), 39 another district office (₱1.16B), 2,887 Central Office (₱289.03B), none regional;
938 of them not in the House bill (₱16.61B). Not placed: 1,150 House bill projects (₱83.33B in the bicam report),
268 additions under shared offices (₱5.18B), 395 under the Central Office (₱52.73B). Checks: each office's
House bill figure = the index's `fy2027.hgab3_php`; each residual = the index's; offices + residual = the program =
`report.json` (House and bicam). Totals: on cards House ₱174.83B → Senate ₱151.67B → bicam ₱192.11B; 2,746 put back
(₱35.49B), 308 left out (₱4.88B), 1,200 not in the House bill (₱21.79B). (After the relink of reworded and split report
lines, 2026-12-23; before it 16,090 placed, 964 not in the House bill ₱17.07B, on cards 1,233 ₱22.37B.)

**Pages**: the overview (KPIs, where the DPWH budget sits with House bill / Senate / Bicam / change, regions with put
back and left out), the cards (first tab "2027: House bill vs Bicam": House → Bicam, a bar of what moved against the
House bill, cells per status; History adds "2027 Bicam"; sorts "Largest bicam amount", "Biggest cut from the House
bill"), the placed list, and the district page (representative, whose budget, KPIs, per office: a status table with the
three amounts, the largest put back / left out / new linking their Browser rows, the budget since 2020; links to the
same district's House bill and Senate pages). Colours: put back teal, Senate-added blue (the Senate pages'), new in the
bicam and NEP put back violet (`.is-bicam_new`, `src/bicam-districts.css`). Titles: "DPWH budget by office and
district", "Projects placed in each district".

**Cards and tables** (Jason, the same day: "The districts districts?view=list-legislative should have the card and table
view"; "For the card view the inside cards (Put back, left out, reduce, raised) should be just a table and more compact";
"Both district views should have the table and card view"; then "Put the cards and table flip just below the filter",
"Table view still needs the images", "[List legislative] needs the sidebar", "Make the two look consistent"). Both
lists, in both layouts, are laid out as the House bill's District Engineering Offices list (`ListFrame` in
`src/components/BicamDistrictLists.tsx`): the line on what no card holds, then the district sidebar beside a column of
controls, "Show as: Cards · Table" (`LayoutToggle`, `layout=table`) just under them, the count, the as-of line, and the
cards or the table. Table rows carry each representative's face (small and round, as on a shared office's card;
initials when there is no portrait).

- A card's statuses are one compact table (`StatusTable` in `BicamDistrictBits.tsx`): a colour mark, projects, House bill
  and bicam amounts, only the statuses with projects, the meaning on hover; House insertions kept as a line under it.
- District Engineering Offices as a table: a row per card (`listUnits`: a lone district, or a shared office with each
  district and representative), the office's projects, House bill, Senate, Bicam, change, put back, left out, not in the
  House bill, figures once, not split. The cards stay the House bill's (`DistrictsCardsList`), with the toggle in the
  site's `list.controlsFoot` (drawn under the cards' controls). The table's sidebar is the cards' (by district or by
  office, `by=office`, the bicam's figures); an office picked there lands on its row.
- Legislative Districts as cards (the default; a card per district: House → Bicam and the status table of its placed
  projects, 60 at a time) or a table. Both lists: search, region and order in the address (`q`, `region`, `tsort`/`tdir`,
  apart from the cards' own `sort`); a column header sorts; by region, region headings; `#d-<district>` lands on a
  card or a row (a link to one district draws every card), `#region-<key>` on a region's heading when the list is by
  region. The Legislative list's sidebar gives each district's placed projects' bicam amount (`figure="placed"`, worded
  by the site's `placedAmountLabel`, "2027 Bicam").
- The Legislative list splits each district's projects by office (Jason: "Our list-legislative has the district and the
  central office combined, can we separate their columns and just add the total for both"; then "We haven't broken them
  down similar to what we did with the house"): the House bill cards' split, with the bicam's amounts. The table's "By
  office, bicam · projects" columns (Own district, Another district office, Central Office; a regional office column only
  if one ever has a project; each sortable, `tsort=own` / `other_deo` / `central`) come before "All offices" (the old
  columns). A card ends with the House card's "Placed by" and "Listed under" lists (`.hgab-dp-how`, bicam amounts); the
  line above the list and the district page's placed section give the split too.
- The Legislative list holds the bicam report's projects, not only the House bill's (Jason, 2026-12-23: "the 4.68B we
  don't want the house bill on that table, we need the bicam equivalent"). Until then a district held only the House bill
  projects placed in it, so Ilocos Norte 1st's own office read ₱4.68B against ₱4.89B for the same office on the
  leaderboards: the ₱215M gap was 10 projects the House bill doesn't have (3 Senate-added kept ₱150M, 7 new in the bicam
  ₱65M). Now it reads ₱4.89B (443 projects); 123 of the 150 districts with an office of their own match the office to
  the peso, and the other 27 differ by ₱1.25B in all (House bill projects the House cards place in another district by
  their title, or hold back). The table gains "Not in House bill" (sortable, `tsort=added`, and a sort-menu entry on
  both lists); a card's status table lists every status the bicam has (`CARD_STATUSES`). The House bill column stays
  for comparison. The Legislative table (twelve columns) has 6px cell padding and a 150px district column so it fits
  beside the sidebar at 1280px.
- A team member's ₱4.94B for Ilocos Norte 1st is the office's rows in Volume I-B's DPWH table (provision 24,
  "Appropriations for Activities or Projects"), added up: ₱4,890,732,000 of projects plus ₱48,997,000 for the office's
  own General Administration and Support (Personnel Services ₱46,959,000, MOOE ₱2,038,000) = ₱4,939,729,000. Volume I-B
  files the office's ₱4.2M Rainwater Collector System under the Central Office; Volume I-C lists it under the office, as
  we do. The office's 11 subtotals in Volume I-C add up to our ₱4,894,932,000 exactly, section by section, so no
  project is missing. The office's routine maintenance and preliminary engineering shares in Volume I-C (₱78.37M,
  pages 7–92) and its General Administration share are not projects and are on no district page.
- "Own office" reads "Own district" (Jason, 2026-12-23: "In the list-legislative instead of "own office" should it be
  "own district""): the table column and the sort entries (`PLACED_OFFICE_WORDS.own.label`, `LIST_SORT_PRESETS`,
  `LIST_SORT_COLUMNS.own` in `src/lib/bicam-districts.ts`). The card's "Listed under" list and the explanations keep
  "its own DPWH office": what the column holds is the projects listed under the district's own district engineering
  office.

## Double Entries (2026-12-23)

Jason: "Let's add the duplicates page like the one we have in the senate but make one for the bicam".
`/bicam/2027/double-appropriations` (menu: Double Entries, after Foreign-assisted since 2026-12-24, Jason: "Move the
double entries after foreign assisted"; after the Browser before) follows the Senate page's pairs into the bicam
report and adds the ones that became double in it.

- **Build**: `scripts/bicam/build_double.py --out data/bicam/2027 --senate data/senate/2027` (the last step of `run.sh`)
  writes `double-appropriations.json` and `.csv`. Inputs: the Senate page's file (116 pairs: the CNB's 50 and our 66),
  the bicam DPWH parquet (`programs/dpwh/projects.parquet`), `scripts/bicam/double-2027.json` and the report's DPWH
  volume (Volume I-C, `gaa-vol-1c.pdf`, read with `pdftotext -layout`; `--report-pdf`, `BICAM_REPORT_PDF`, the local copy
  in `/data/bicam-report-2027/src/`, else the site's copy on R2, downloaded to /tmp; `--report-text` for a text dump).
- **Lines**: a Senate line maps to its bicam row by id (a Senate insertion is `senate-r3-dpwh-N` on the Senate page and
  `senate-r2-dpwh-N` in the bicam). The three pairs our House list merges into one row (30 Taysan, 42 Guagua, 43 Banga
  Pantar) are split by hand in `merged`: each line's bicam row and amount, read from the report.
- **Every funded line is found in the report**: its amount on its page or one off, on a printed line carrying three in four of its distinctive words (place names and numbers, not "construction"
  or "multi-purpose building"), or with coordinates within 2 m. A printed line goes to one project only. That gives the
  page the site links (`bicam_page`, PDF) and the report's wording (`bicam_title`; shown as "Bicam wording" when it
  differs, `bicam_reworded`). Some pages print an amount on its own line above or below the wording (p. 841); the reader
  handles both. The report prints its DPWH pages 6 lower than the PDF on every numbered page (checked).
- **New pairs** (`pairs`, numbered 117 on): `scripts/bicam/find_double.py` is the Senate finder's strict tier on the
  bicam's rows (same normalized name, same road and chainage, same barangay within 5 m) where no earlier version funded
  both. Its 9 candidates, each checked against the printed page: Tuyo (Balanga), Paudpod (Botolan), San Francisco
  (Macabebe), Poblacion (San Gabriel) are double; Alfonso (Concepcion), Pajo (Meycauayan), Kinudalan (Lebak), Barangay 1
  (Laoag) and Sinangguyan (Don Carlos) match in the House and Senate wording, but the report words one line as another
  work (a building type in brackets, "completion" against "construction"), so they are `named_apart` with the reason.
- **Status** (where the pair ends in the bicam): still (double in the Senate version and the bicam), redoubled (the Senate
  or House had fixed it), bicam_new, named_apart (set by hand, or the Senate page's), bicam_cut_one, bicam_merged (one
  line left, at more than the Senate gave it), bicam_cut_all; a pair fixed before keeps the Senate page's result.
- **Figures** (2026-12-23): 125 pairs; 55 double in the bicam (21 still, 30 double again, 4 new), ₱2.86B on their lines,
  ₱984.5M on the smaller line; the Senate version had 33. The 30 double again: the Senate cut 29 to one line or none and
  merged one; the bicam put 45 cut lines back, each at its House amount (₱1.35B on those pairs' lines). 12 the Senate
  left double, the bicam fixed (5 one line cut, 7 one line left at a higher amount). 6 worded apart.
- **Found while building it**, all fixed 2026-12-24 (next section): report-only rows' pages one too high; Banga Pantar's
  second line counted as report-only; Taysan's ₱10M labelled a NEP line put back; the Senate page's missing NEP amount on
  pair 30's second line. Pairs 30 and 43 now read both lines from their House rows (`merged`; pair 30's second line has
  `page: 853`, printed two pages after the first).

## Corrections (2026-12-24)

Jason: "Fix the items you discovered first. Then upload and merge".

- **Report pages one too high.** `report-2027/gen_new_lines.py` added 1 to pages that were already PDF pages, so every
  item only the report has (`gaa-2027.json`: 560 lines, 125 annex projects) and every relinked line
  (`relink-2027.json`, which copied them) opened the next page. Checked on every one against `pdftotext -layout` of the
  three volumes: all on page − 1. Fixed in the generator and both configs. `add_gaa.py` now rewrites `gp` on report-only
  items each run (it used to keep the first run's), and `add_pages.py` takes, in order: a report-only item's own page,
  `report-pages-2027.json`, a relinked line's page; a page with no source is taken off. One `report-pages-2027.json`
  entry was on the wrong volume (`g:c2665d9505`, National Privacy Commission: Volume I-A p. 1156, not I-B p. 457).
  Changed: 475 DPWH, 50 FMR, 4 HFEP, 71 NIA and 33 other report-only items; 49 relinked DPWH projects.
- **Banga Pantar** (`house-reading:15005`, ₱150M in the House bill: two ₱75M lines our House data merges): the report
  prints both on p. 727. The second (`gaa:3e0825a21d`) is now a `split` entry in `relink-2027.json`, so the project is
  ₱150M = House = Senate (was "cut to ₱75M" plus a report-only ₱75M). DPWH report-only 476 → 475 (₱15.97B → ₱15.90B).
- **Taysan** (`house-reading:12949`, ₱25M: ₱15M + the NEP's ₱10M Barangay Hall line, `stage:17422`): the report prints
  ₱15M (p. 851) and ₱10M (p. 853). `final-2027.json` no longer lists either id, so 12949 is its House ₱25M and 17422 is
  NEP-only again (its report page removed from `report-pages-2027.json`). `relink-2027.json` `printed` gives 12949
  `gs: 2` ("printed as 2 lines"). NEP lines put back 39 → 38. The DPWH total doesn't change.
- **Senate page pair 30**: its second line now carries the NEP's ₱10M (`nep_php`, `nep_pdf_page: 612` in
  `scripts/senate-cr/double_appropriations_pairs.json`; `build_double_appropriations.py` reads `nep_pdf_page` for a merged
  line). No count changes.
- Logged: "Changes to this page" on the DPWH, FMR, HFEP and NIA program pages, Leaderboards, Districts and the Senate
  double page; /docs What's new (24 December).

## Quality checks (2026-12-24)

Jason: "For the Bicam, we are missing our quality checks, sample and total checks like what we used to do before. Let's
introduce those so we can verify our numbers before I announce this today."

`scripts/bicam/verify_bicam.py --out data/bicam/2027` (last step of `run.sh`) reads the report's PDFs again with
`pdftotext -layout` and the built files, never the build's configs or sums, and writes `checks.json` and `checks.csv`
(every check: ours, what it should equal, where that is printed), `page-misses.csv` and `sample-misses.csv`. It exits 1
when a total or consistency check fails. The site shows it on `/bicam/2027/data#checks`.

| Group | What | Result (2026-12-24) |
|---|---|---|
| Sources | each PDF read = the published file (SHA-256 in `BICAM_DOCS`) | 4 of 4 |
| General Summary adds up | row arithmetic (449 rows), department = agencies, group = members, Departments / SPF / Programmed / Total | 110 of 110 |
| Every department | our lines per department vs the General Summary, bicam and House bill | 90 of 90 |
| Every agency | per agency (or per printed member of a group, such as a SUC system), bicam and House bill | 747 of 747 |
| Project lists | DPWH OPERATIONS and each printed program (projects placed by their printed page and line), FMR total, HFEP GRAND TOTAL, NIA sub-programs | 18 of 18 |
| Page links | every funded line and project with a page: the amount printed on it | 67,955 of 67,955 |
| Samples | seed 2027: 1,000 of ours (amount and name on the page), 1,000 printed project lines (in ours at that amount, page and name) | 1,000 and 1,000 |
| Files | overview, department files, parquet and summary per list, districts, leaderboard, report, double entries | 24 of 24 |
| DPWH by program | the DPWH page's “By program line” (projects.parquet `program`) per heading vs the report's printed total; a difference lists the projects behind it (`why`) | 7 of 7 (since the build groups by the report's headings, below) |

Reading notes:
- General Summary departments are the next Roman numeral in sequence (an agency lettered I, V, X or L isn't one); agencies
  run A.–Z. then AA.–AD. (Other Executive Offices). Our rows with nothing in them (the Senate's "rest of" rows, a
  misspelled BJMP row) print nowhere and are skipped.
- The reverse sample leaves out headings that print a total (organizational outcomes, programs, activities with their
  descriptions, regions, offices, table headers, a heading with no place in it that a region or activity follows) and
  Volume I-C p. 402, which is printed twice over itself (its district office totals read onto the wrong rows). Larger
  draws (5,000, seeds 5, 11, 23, 77, 99) found only activity totals beyond these.

Found and fixed on the first run:
- **Page links on Senate lines.** `report-2027/pages.py` matched a line with no House match by its heading path and
  expense class without the agency, so 16 Senate lines the bicam kept (capital outlay or MOOE under an agency's "General
  Management and Supervision" or "Central Office") took another agency's page (mostly Volume I-B p. 457, the Presidential
  Broadcast Staff), and 17 lines with no bicam budget (16 NEP-only PDEA regional lines, the Agricultural Credit Policy Council's Senate line) had a stray page. The key
  now has the agency (a path in two matches gets no page); the 16 kept lines' pages are hand fixes in `PAGE_FIX`, each on
  its agency's row with the bicam amount (e.g. Office of Civil Defense, Volume I-B p. 84, CO ₱302,700,000). `PAGE_FIX` and
  `PAGE_DROP` also keep the two hand edits of the morning's corrections (National Privacy Commission, Taysan's second line).
- **"Oriental".** DPWH `house-reading:3781` (₱302.1M, drainage along Luzuriaga, Palanca and Burgos Streets, Bacolod City)
  was named "Oriental": the Senate 2R/3R parse took the next line's last word as a rename. `relink-2027.json` `titles` gives
  it the report's name (as printed, "inlcuding" included); `add_pages.py` applies it. The Senate 2R/3R data still has it.
- Not fixed: 371 funded lines and projects (₱20.4B, 263 of them Senate lines for state universities) have no page link;
  their amounts are in the agency totals, which equal the General Summary.

Backup of the data before these fixes: `/data/bicam-report-2027/backup/bicam-data-before-checks-20261224/`.

### Restored from House, left out, removed in the bicam (2026-12-24)

Jason: "Let's change "put back" to "restored from house" if it was restored from house. This applies to the leaderboard
and other areas. Add legislative district to "district"", with the district boards he wants: biggest DPWH budgets,
increases and cuts against the House bill, "Most amounts restored by legislative district (cut by Senate from House but put
back by Bicam)", "Most amounts left out by legislative district (cut by Senate from House, not restored in Bicam)", "Most
DPWH budgets not in House bill", and Central Office projects. All seven existed; they now carry his titles. His
definition of left out is narrower than ours was: of the 422 House bill projects with no bicam amount (₱16.62B), 207
(₱8.05B, move `stays_removed`) are the Senate's cuts the bicam doesn't restore, and 215 (₱8.57B, move `removed` with a
House line) are projects the Senate kept and the bicam removes. Now:

- `build_districts.py`: statuses `left_out` (stays_removed) and `bicam_removed`; `top_bicam_removed`; region and placed
  `bicam_removed_*`. House insertions "not kept" (was "left out") counts both.
- `build_leaderboard.py`: `block()`'s `put_back_*` is House bill projects only, `nep_put_back_*` the NEP's, `left_out_*`
  stays_removed, `bicam_removed_*` the rest; every key still ties out to the program. New board
  `districts-bicam-removed` ("Most amounts removed in the bicam by legislative district"). Ilocos Norte 1st district's
  ₱900M, first on left out before, is all removed in the bicam; Cagayan 3rd district (₱405M) now leads left out.
- Reader labels: Restored from House, Restored from NEP, Left out, Removed in the bicam (`MOVE_LABEL`,
  `BICAM_STATUS_WORDS`, `PROGRAM_MOVE_SHORT`, the executive report's "Insertions and restored projects"). Data keys and API
  enums keep `put_back` / `put_back_nep`.
- "Biggest DPWH budgets" (Jason: "it's per deo and does not include the central office, perhaps let's add a subtext per
  line to include deo and central then the big number is the total"): each office group's `central` block is the House
  bill's Central Office projects placed (by the place their titles name) in the districts it serves; the board ranks
  DEO + Central, shows "DEO ₱… · Central Office ₱…" under each amount, and the House/Senate/Bicam columns and image
  stages add both. ₱285.34B of Central Office projects are counted in its rows; ₱130.4B (Central Office projects the
  House bill doesn't have, those naming no single district, regional offices) is in none. Each district is in one group
  and every counted project is under the Central Office in the bicam report, so nothing is counted twice (checked).
- Share images (Jason: "reduce and tighten the disclaimer, it eats too much space so we can make room for more entries"):
  one disclaimer sentence, no extra note (`note: ''`; "Biggest DPWH budgets" says what its two parts are), a one-line
  source, shorter "Not in any district" lines. Portrait "Biggest DPWH budgets" fits 6 rows, was 5.
- Central Office on every board (Jason: "We have bicam leaderboards that still use deo numbers without central office.
  Also, can we add the central and deo or legislative district amounts in the per leaderboard image as well so it's
  clear? If there's still space so we need to make the disclaimer smaller still and make things more compact"):
  - `build_leaderboard.py` gives each placed (legislative district) entry a `central` block (its `slot == 'central'`
    rows; checked against `districts.json` `by_office.central` and the placed figures) and each region one (its groups'
    central rows; checked to sum to the groups').
  - Every DEO and region board ranks DEO + Central (`parts()`, `regionTotal()`), with "DEO ₱… + Central ₱…" (a change:
    "DEO +₱… · Central −₱…") under each amount on the page and in the images (`regionDetail` draws it under a region's
    name). The House/Senate/Bicam columns and image stages add both. Legislative district boards' amounts don't change;
    they show the same split. Senate-inserted, report-only and districts-added stay DEO only, with a note why.
  - `outside()` subtracts the rows' central blocks, so "Not in any district" is the Central Office and regional offices'
    remainder on every board.
  - Images: `BoardShare.compact` (footer 3px smaller, tighter padding; bicam boards only), a shorter disclaimer, and one
    line on what DEO and Central mean. Portrait "Biggest DPWH budgets" fits 7 rows (was 6), districts 8, regions all 17.
  - Leaders that change: biggest cut Samar 2nd district −₱1.95B (DEO +₱50M, Central −₱2.00B), was Benguet −₱75M; left
    out Cagayan 3rd district ₱405M, was the Cebu 6th DEO's ₱176.7M; regions: Calabarzon restores ₱17.08B, was ₱6.57B.

verify_bicam.py: 1,000 of 1,000. Backup: `/data/bicam-report-2027/backup/bicam-data-before-restored-20261224/`.

### DPWH programs as the report prints them (2026-12-24)

Jason, on the DPWH page's Network Development reading ₱113.75B against the report's ₱100.98B: "Why can't we correct it?"
The House bill and the Senate's list print DPWH's foreign-assisted projects under each program (Network Development
Program > Foreign-assisted projects: ₱11.78B), and a project the report moved keeps its House heading; the report prints
Operations as five programs, then Locally-Funded Projects (₱8.09B) and Foreign-Assisted Projects (₱15.65B, subdivided
a.–e. by program). `scripts/bicam/dpwh_sections.py` places every project with a bicam budget under the heading the report
prints it under (its amount's line on its page; each line of a relinked project), and stops the build unless each
heading's projects add up to its printed total, whole projects included. `build_programs.py` writes that as DPWH's
`program`; a project the report doesn't print keeps the House/Senate heading (its foreign-assisted projects under
Foreign-Assisted Projects; Local Program and National Building Program as Locally-Funded Projects). `build_report.py`'s
`dpwh.programs` (the executive report) uses the same. The NEP, House and Senate columns move with their projects:
Foreign-Assisted Projects reads NEP ₱117.7B, House ₱44.7B, Senate ₱70.9B, bicam ₱15.65B, as on the Foreign-assisted page.
`pap` (activity) stays the House/Senate one; the department file's headings followed since 2026-12-28 (below, "DPWH department page under the report's headings"). verify_bicam.py's `dpwh-programs` rows now count:
1,000 of 1,000 checks pass. Backup: `/data/bicam-report-2027/backup/bicam-data-before-programs-20261224/`.

## Insertions (2026-12-27)

`/bicam/2027/insertions` (menu: Insertions, after Foreign-assisted; Jason: "Add an overview summary of all insertions.
Create a dedicated bicam insertions page not just for DPWH but all the other annexes as well (just add tabs to separate
them). Put the link after foreign-assisted projects", then the same day: "Can we also include insertions not just in the
bicam but also was made in the house and senate? We need to know where it originated. So basically a filter for house,
senate, bicam against the NEP"). `src/pages/BicamInsertions.tsx`, `src/lib/bicam-insertions.ts`, `src/bicam-insertions.css`.

- **What counts**: a project of the four project lists, or a line in a department's budget (`d/*.json` `x`), with no NEP
  amount that a later version funds. It counts once, under the first version with an amount: the House bill (third
  reading) if it has one (`from: house`), else the Senate's version (third reading, `senate`), else the bicam report
  (`bicam`; the program pages' `added`, "Bicam report only"). `status`: `kept` (the report funds it; for a House
  insertion the Senate had it too), `restored` (a House insertion the Senate removed and the report funds), `dropped`.
- **Figures** (built 2026-12-27, after "Senate annex lines" and "Fuzzy re-check", below). In the bicam report: 9,654,
  ₱343,979,173,000 (House 6,907 ₱215,333,396,000, of which 3,269 restored; Senate 2,134 ₱107,779,393,000; bicam 613
  ₱20,866,384,000). Inserted and left out of the report: House 361 (₱9.39B in the House bill), Senate 202 (₱22.61B in the
  Senate's version). The four lists: House 6,971 (DPWH 6,193, FMR 355, NIA 222, HFEP 201: report.json's House
  insertions), Senate 1,541 (DPWH 1,066, FMR 153, NIA 109, HFEP 213), bicam 584 (DPWH 459, FMR 50, NIA 71, HFEP 4). Other
  lines: House 297, Senate 795 (737 in the report), bicam 29. (First published the same day as 9,655: Senate 2,125, bicam
  633 ₱21,713,384,000, left out House 371 and Senate 208.)
- **Senate lines the House bill has no heading for** sit in a node of their own (`k: senate`) after the House line their
  instruction names, labelled with the Senate's heading path run together ("PSS on the National Livestock Program National
  Capital Region (NCR) Central Office"). Their name, office and region come from the label (`LABEL_REGION`,
  `LABEL_OFFICE`), not from where the node sits; a label that is only a place takes the heading above it as its name.
  358 funded other lines (344 Senate, 14 House) have no report page in our data; their page link opens the Senate's Annex
  A or the House bill instead.
- **A line isn't always new budget**: a line the NEP has no amount for can be budget moved from another heading; we don't
  check which. The page says so on the Other lines tab, in the hero note and in "How we read it".
- **Not counted** (the overview's "Not counted here", "How we read it"): unprogrammed appropriations (our NEP data doesn't
  itemize them; the NEP and the House bill have the same unprogrammed total, ₱111,984,494,000), the Senate's "Rest of the
  Senate's change to this agency" lines (`r:`), the bicam's unitemized changes (`u:`), projects the NEP had that the
  Senate (109: DPWH 23, FMR 71, NIA 9, HFEP 6) or the bicam (`put_back_nep`, 41) restored, and `new_amount` (both chambers
  had it, the bicam's own amount; the DPWH page's short label "New", 102 DPWH projects: 54 below both chambers, 48 above;
  ₱19.83B against the Senate's ₱76.77B). Readers took the 102 for the bicam's insertions.
- **A new expense class on an NEP line** (2026-12-28; Jason, of Davao Regional Medical Center's ₱50M of capital outlays,
  the last other line first in the bicam: "do actually exist in the house bill and the senate with just 0 entry. We can now
  consider it as a non-insertions because there is a line item for its parent there", and the same rule for every
  version): a line in a department's tree with no NEP amount whose printed line has another expense class with one (`x`
  on the same node with `n` > 0) is not an insertion. `build_insertions.py` puts it in `apart`, written as
  `not_counted.new_class` (`origins`, tallied as `all`, and `rows`, as `rows`); the overview's "Not counted here" counts
  them and lists them, largest first. 141: House 28 (₱5,166,657,000 in the report), Senate 112 (104 in the report,
  ₱6,820,749,000; 8 left out), bicam 1 (₱50,000,000). report.json's new items still count the bicam's; the check
  subtracts it. After: in the report 9,521, ₱331,941,767,000 (House 6,879 ₱210,166,739,000, 3,269 restored; Senate 2,058
  ₱102,311,775,000; bicam 584 ₱19,463,253,000); left out House 361, Senate 161 (₱19.89B); other lines House 269, Senate
  678 (661 in the report), bicam 0.
- **Caveat on the page**: a difference between documents, not an accusation and not proof of wrongdoing; some may be a
  project renamed or moved that our matching didn't find (`relink-2027.json` links the ones checked). A rough same-office,
  same-amount comparison with projects the report dropped suggests a share of the bicam's 475 DPWH ones are swaps; not on
  the page, not relinked.
- **Build**: `scripts/bicam/build_insertions.py --out data/bicam/2027` (in `run.sh` before `verify_bicam.py`) writes
  `insertions.json` (tallies by origin and status for all, the four lists and each tab; `not_counted`; `cols`, `str_cols`,
  `strs`, `rows`; checks; ~2.1 MB, ~400 KB gzipped) and `insertions.csv` (a row per insertion: list, first in, in the
  bicam report, place, program line, department, agency, expense class, NEP/House/Senate/bicam amounts, page). The page
  computes its groups and regions from the rows. The build stops unless each list's bicam rows equal its `summary.json`
  `parts.new`, its House rows `report.json` `insertions.house.all` (and the dropped ones `.removed`), its Senate rows plus
  the Senate's NEP restorations `insertions.senate.all`, and the bicam rows `new_items` (by department for the other lines).
- **report.json lags one correction**: `build_report.py` reads the change report's items, so Taysan's ₱10M
  (`house-reading:12949`, "Corrections (2026-12-24)") is still the NEP line `stage:17422` put back there (NEP put backs 39
  there, 38 on the program page; DPWH House insertions' bicam amount ₱10M lower). The check allows exactly that
  (`REPORT_JSON_LAG`). Upload with `upload:bicam` after the page's code is deployed.
- **Carousel** (2026-12-27, Jason: "I want to create a series of carousal images about these insertions per house,
  senate, bicam. Their count and their amount, then a total summary. DPWH, FTM, Irrigation, Health Facilities, Others.
  Then per region", "I want to use the bettergov blue this time as the background"). `npm run
  build:bicam-poster-insertions [-- --slides=house,senate,bicam,summary --as-of=YYYY-MM-DD]` →
  `data/bicam/campaign/bicam-insertions-<i>of9-<slide>-1080x1350.png` (2×), outside `upload:bicam`. Planned nine: 1
  cover, 2 House, 3 Senate, 4 bicam (count and amount in the bicam report, by list, with the version's share of all
  insertions and a note: House 3,267 restored and 371 left out; Senate 208 left out, 101 of them irrigation; bicam: "Bicam
  report only", may be a renamed or moved project), 5 summary (lists × versions, what isn't counted), 6 by region, 7
  restored by the bicam, 8 left out, 9 how to read it. Drawn: 2–5, in review. All text white on BetterGov blue (Jason:
  "The blue text is hard to read"); the version tones (House sky, Senate lilac, bicam amber) only on bars and tags. The
  build stops if the rows disagree with `insertions.json`'s tallies, the disclaimer ends inside the 60 px bottom margin
  (Jason: "The disclaimer is too close at the end of the image"), the title, the line under it or the address wraps, or
  an amount overflows its cell. The disclaimer: independent and unofficial; not an accusation and not proof of
  wrongdoing; allocations, not spending; "Others" can be budget moved from another heading. Not in the gallery or on R2;
  publish only after the page is live.

### The NEP as the baseline in "By list" (2026-12-28)

Jason: "In our insertions page in the "By list" section, can we add the NEP values as it's our baseline of comparison on
how things moved". The overview's By list table now starts with the whole list in the NEP and in the bicam report (its
budget, its projects with an amount, the change), then the insertions the report funds by the version they were first in,
then their share of the list in the report. `insertions.json` `tabs[].whole` and `whole.{lists,all}` (build_insertions.py):
each list's `summary.json` amounts and its projects with an amount in each version (checked against report.json's
`programs.<key>.count`); the other lines' is the rest of the programmed budget, ₱4,494,082,001,000 in all four versions
(report.json `totals.programmed`). Unprogrammed appropriations stay out, as everywhere on the page.

Then the same day (Jason: "In the insertions in the report columns. You have the count above the number. Can we make it
consistent", "In the change column, let's add the number of projects/line-items changed"): every cell of the table gives
the amount, then the count under it, and Change gives the projects (lines) whose amount in the report isn't the NEP's:
added, removed, raised or cut (`whole.changed`; DPWH 9,601 = 7,562 added, 1,540 removed, 239 raised, 260 cut). The other
lines are counted by printed line (a department tree's `x`): outside DPWH's project section (`pj: 1`), leaving out the 24
lines that carry the other lists' projects (`x.pj`: NIA 7, farm-to-market roads 16, HFEP 1), unprogrammed appropriations
and the 26 bookkeeping rows (`r:`, `u:`). The counted lines, what those 24 lines have beyond their projects (NIA's lines are
₱12.19B over its projects in the NEP) and the bookkeeping rows make up the other lines' budget to the peso in all four
versions. The count is build_report.py's (`report.json` `counts.programmed`, which the overview shows too, and which checks
the pesos); build_insertions.py reads it. The All row's items are projects and lines.

| List | NEP | Bicam report | Change (changed) | Insertions in the report | Share |
|---|---|---|---|---|---|
| DPWH | ₱572.92B, 11,420 | ₱609.08B, 17,442 | +₱36.15B (9,601) | 7,562, ₱234.36B | 38.5% |
| Farm-to-market roads | ₱16.00B, 704 | ₱17.44B, 892 | +₱1.44B (580) | 377, ₱7.17B | 41.1% |
| NIA | ₱17.60B, 791 | ₱18.84B, 842 | +₱1.24B (437) | 240, ₱8.22B | 43.7% |
| HFEP | ₱14.47B, 545 | ₱18.03B, 780 | +₱3.56B (696) | 412, ₱10.36B | 57.5% |
| The four lists | ₱620.99B, 13,460 | ₱663.39B, 19,956 | +₱42.40B (11,314) | 8,591, ₱260.11B | 39.2% |
| Other lines | ₱3,873.09B, 47,535 lines | ₱3,830.69B, 48,337 | −₱42.40B (2,162) | 1,063, ₱83.87B | 2.2% |
| All (programmed) | ₱4,494.08B, 60,995 | ₱4,494.08B, 68,293 | 0 (13,476) | 9,654, ₱343.98B | 7.7% |

The section's lede reads the four lists against the NEP: a list in the report is its insertions plus the NEP's own
projects, so the NEP's projects get ₱217.71B less than the NEP gave them (₱663.39B − ₱260.11B − ₱620.99B; DPWH
−₱198.20B). The build stops unless each list's insertions in the report equal its bicam amount on projects with no NEP
amount. Nothing else in insertions.json or the CSV changes.

### Senate annex lines (2026-12-27)

A reader: "This item seems to be in the senate record but it got flagged as a bicam insertion. Perhaps because of the ñ
character?" (`?item=g:be6311da83`, the Sugar Regulatory Administration's ₱50M "Integrated Pest Control for Red-Striped Soft
Scale Insect (RSSI) Infestation and El Niño Mitigation…"). Not the ñ (`add_gaa.py`'s `norm` folds it): the Senate parse
had filed the line under the National Tobacco Administration (Annex A's renumbered heading "A.[7]8.") and had never read
Annexes A-6 and A-7, so four report lines found no Senate line (docs/senate-cr-2027.md, "Renumbered agencies and the
government corporations' annexes"). After rebuilding the Senate data:

- **`relink-2027.json`**, kind `senate_annex` (4; 56 relinks now): each report line folds into the Senate line it is,
  with the report's amount, page and wording: `g:be6311da83` → `s:328c4ebf70` (SRA, Senate ₱350M, bicam ₱50M, p. 649),
  `g:d54cd89b31` → `s:7be7140a7f` (NTA building ₱300M, p. 642), `g:9a84e4487c` → `s:6b8ceb5192` (TIEZA, Pink Mosque ₱5M,
  p. 672), `g:645ac46ba6` → `s:ab11535fd7` (TPB, Marketing and Promotions ₱15M, p. 673). The old `?item=g:be6311da83`
  link no longer opens a line; the line is `?item=s:328c4ebf70`.
- **`senate-ids-2027.json`**: a Senate line's id hashes its row position, so the rows the fix adds shift three National
  Housing Authority ids; the file maps the new ids back to the published ones (and keeps the RSSI line's).
- **`build_bicam.py`**: an agency only the Senate has (NTA, TIEZA, TPB) nests its rows section → program → line, as the
  annexes print them ("PROJECT(S) › Locally-Funded Project(s) › …"), and sits after the last agency of its group with a
  lower number (NTA after A.2, TIEZA and TPB after H.1), as `add_gaa.py` places the report's; before, at the end.
- **`add_pages.py`** sets a relinked line's report wording (`gt`) only when it reads differently (case, punctuation and ñ
  aside).
- **report.json keeps these four as new items**: `report-2027/build_report.py` reads the frozen change report and skips
  `senate_annex` relinks, so report.json counts them as new (633, ₱21,713,384,000 before the fuzzy re-check; 617 after it,
  when report.json was rebuilt for those relinks). `build_insertions.py` subtracts them before its check (629,
  ₱21,343,384,000; 613 after the re-check), by department as well.
- **Changed**: Budgetary Support to Government Corporations (department total unchanged): NTA's Senate amount ₱300M (was
  ₱350M), TIEZA ₱5M and TPB ₱15M (were 0), the −₱30M "rest of the Senate's change" line gone; on the insertions page, 4
  items move from bicam to Senate (Senate 2,129, bicam 629) and one Senate insertion counted as left out (RSSI, ₱350M) is
  now kept at ₱50M (Senate left out 207, ₱22.72B); the whole-bill leaderboard's SRA line has its Senate ₱350M and the
  three annex lines are no longer "Bicam report only". Checks: `add_final` 43 departments equal the report, `verify_bicam`
  1,000/1,000, page links 67,955/67,955.

### Senate inserted blocks (2026-12-28)

Jason: "It seems like a lot of our bicam only insertions are existing in this file" (the Senate's third reading, Annex
A), then "we should be using the 3rd reading for the insertions" (it does: `build_bicam.py` reads the `r3` build). Annex A
prints an inserted project's amount on the project, its region and its office, and the parse had made each a row
(docs/senate-cr-2027.md, "Inserted blocks"). After rebuilding the Senate data (cr, r2, r3):

- **`build_bicam.py` placement.** A Senate line whose context has a place heading (`PLACE_HEAD`: a region, "CENTRAL
  OFFICE", "REGIONAL OFFICE") nests as Annex A prints it: project → region → office, reusing a node with the same label
  or making a `senate` node, after the House line its instruction names; section headings ("PROJECT(S)", "Locally-Funded
  Project(s)", `PLACE_SECTION`, spaces allowed: BJMP's "PROJECT (S)") are left out of the title. A line with no place
  goes after the House line it follows at that line's own level (a new activity beside DOLE's Case Management, not inside
  its last office). `agency_for` falls back to the closest agency name at ratio 0.95 for a misspelt one ("BUREAU OF JAIL
  MANAGMENT AND PENOLOGY", 0.985; unrelated names score about 0.76).
- **`senate-ids-2027.json`**: a Senate line's id hashes its context and row position, which the fix changes for most
  lines; 544 mappings keep every published id (`/data/bicam-report-2027/work/checks/senate_ids_20261228.py`: matched by department, agency, class, amounts and Senate page; the old id
  that carries a final amount wins; DOT's San Pedro line kept across departments). One new line: the National Privacy
  Commission's CO, `s:ced413ff5e`.
- **`relink-2027.json`** `senate_annex`, 18 more (22 now; 90 relinks): report lines that are these Senate lines, found by
  `/data/bicam-report-2027/work/checks/annex_relinks_20261228.py` (same department, agency, class and amount; title score ≥ 95) and read on the
  report's and Annex A's pages: the Mati (₱300M), Camiguin, Daet and New Siargao (₱100M each) airports, the LTFRB Region II
  building (₱40M) and Libreng Sakay, Iloilo (₱25M), DOTr; CHED's related learning experience support (₱235.044M) and
  student athletes (₱20M); NICA's NCR office building (₱225M; the report prints "Region Office", so the line keeps the
  report's wording); DOLE's Labor Attorney's Office (MOOE ₱65M, PS ₱10M); DOT's multi-purpose building and auditorium,
  Pacita 2, San Pedro (₱60M); BFP's Cayetano Bangoy Sr. fire station (₱25M); MSU-Marawi's student center (₱25M) and
  Smart Campus 2.0 (CO ₱6M, MOOE ₱1.5M); BJMP's Lupon district jail (₱7M); NPC's CO (₱4M). ₱1,348,544,000 in all. The NPC
  line's page pin in `report-2027/pages.py` moves to the Senate line. Not relinked: ten DepEd school lines (₱4.587M,
  Annex A-2.a) whose names Annex A doesn't print (it raises the division offices), Davao Regional Medical Center (₱50M),
  and three FMR roads the Senate pairs with a House road of another name (Lidong ₱52M, Amontoc ₱30M, Sta. Clara ₱14M; the
  report prints both).
- **Place patterns, any case**: the Senate's nested headings are Annex A's capitals, and `build_leaderboard.py`,
  `report-2027/build_report.py` and `build_insertions.py` matched places case-sensitively, so 151 whole-bill lines and 144
  insertion rows were named by their region or office ("REGION IVA - CALABARZON" for DepEd's textbooks). `PLACE` (and
  `build_insertions.py`'s `REGION`) now take any case.
- **Changed**: "rest of the Senate's change" lines DOTr −₱665M, CHED −₱255.044M, DOST −₱80M, DSWD −₱60M / DOT +₱60M, MSU
  −₱32.5M, TUP −₱7.5M, NPC +₱4M, BJMP +₱7M / DILG −₱7M gone; DepEd's ₱2.934M (was ₱1.892B). Insertions: bicam 595
  (₱19,517,840,000, was 613), Senate kept 2,152 (was 2,134), Senate left out 169 (₱20.17B, was 202: the 18, and 15 copies
  of lines counted twice); other lines from the bicam 11 (was 29). Whole-bill boards: 994 budget items (was 978); DOH's
  zero balance billing fund (₱11.44B) a new item, the Medical Assistance Program −₱7.84B (was +₱3.60B); DA's livestock
  lines no longer under the Metro Arakan Valley Complex. Department totals, DPWH, FMR, NIA, HFEP and districts don't
  change. Checks: `add_final` 43 departments equal the report, 90 relinked report lines on 89 projects;
  `build_insertions.py` all checks; `verify_bicam` 1,000/1,000, page links 67,955/67,955, samples 1,000/1,000 both ways.

### DepEd's Annex A-2.a schools (2026-12-28)

Jason: "Can we check the High school MOOEs? I reckon they're probably parsing errors too?" They were: the ten DepEd
school lines counted as the bicam's own (₱4,587,000; the section above left them unlinked) are the Senate's
non-implementing-unit schools (Annex A-2.a, third reading), and DepEd's ₱2,934,000 "rest" line was them less the Sta. Fe
deletion the parse had missed (docs/senate-cr-2027.md, "Wrapped and unlabelled rows").

- **`build_bicam.py` `place_deped_niu`** reads `annex_deped_niu.json` from `--senate-build` and puts each school under
  its activity (Operation of Schools - Junior/Senior High School), region and division as a `senate` node, by name after
  the division office (`s:` id from department, level, division and name; `sp` the Annex A page of the division office's
  row, 54). Blocking checks: a division's schools add up to Annex A-2.a's division increase and to Annex A's division
  office MOOE increase; the division is in the House tree; no school is already a House line there.
- **`relink-2027.json`** `senate_annex`, 10 more (32 now; 100 relinks): the report's school lines to those Senate lines
  (same division, name and amount). `report-2027/pages.py` moves a relinked report line's page to the Senate line's id.
- **Changed**: DepEd's rest line gone (Sta. Fe ₱1,653,000 → 0 in the Senate's version too, so the bicam keeps the Senate's
  deletion); LRTA's and PNR's rest lines gone (their GMS MOOE lines carry the Senate's −₱40M and +₱40M). Insertions:
  bicam 585 (₱19,513,253,000, was 595), Senate kept 2,162 (was 2,152), Senate 2,331 (was 2,321); other lines from the
  bicam 1 (was 11: Davao Regional Medical Center, ₱50M, is left). Department totals don't change. Checks: `add_final`
  43 departments, 100 relinked report lines on 99 projects; `build_insertions.py` all checks; `verify_bicam` 1,000/1,000,
  page links 67,955/67,955, samples 1,000/1,000 both ways.

### Fuzzy re-check of the report-only DPWH projects (2026-12-27)

Jason: "I want to cross check again the recent bicam additions (bicam only records) here
/bicam/2027/dpwh?view=projects&mv=added. Fuzzy search to make sure we didn't misclassify", then "okay do them, just log
them as always". The 12-23 check matched exact words within an office and region. This one (`/data/bicam-report-2027/`
`work/checks/fuzzy_added.py`, `same_office.py`, `verify_pairs.py` → `dpwh-added-fuzzy-20261227.csv`, top three per line
in `dpwh-added-fuzzy-top3-20261227.csv`) matched each of the 475 against every NEP, House bill and Senate title (all
versions: the House parquet's NEP, second and third reading titles, the Senate compare file's CR, 2R and 3R titles),
nationwide, plus FMR, NIA, HFEP and the other report-only lines: rapidfuzz token-set and token-sort ratios on normalized
titles (abbreviations expanded: Brgy, Rd, Bldg, MPB, Sta./Sto., ñ), an IDF-weighted share of distinctive words matched at
ratio ≥ 88 (typos), km posts, stations, coordinates, amount and office. Every candidate was read on the report's page and
the House bill's or Senate's.

**Relinked** (`relink-2027.json`, `reworded`, 16 lines, ₱477,000,000; 72 relinks now):
- Five Senate insertions of the Tarlac DEO (Annex A-5 p. 29, in capitals: "CADAOANG BRIDGE, CAMILING, TARLAC"), which
  the report prints on p. 268 by bridge code ("Cadaoang Br. (B01374LZ) along Paniqui-Camiling-Wawa Rd"): Basil ₱33M,
  Balaoang 2 ₱25M, Barang ₱22M, Cadaoang ₱18M, Camiling ₱10M (the DEO's ₱108M, all five). Removed → kept.
- Seven House projects, same office: Rescue Office MPB at Antonino, Alicia (the House bill's "Antonio", ₱25M); Learning
  Center MPB, Poblacion, Barotac Nuevo and Senior Citizen Center MPB, Poblacion, Anilao (the House bill's "Pobloacion",
  ₱10M each); Sitio Dengao and Sitio Cocoy MPBs, Tinoc (House "MPB" ₱5M under access roads; the report ₱7M under
  multi-purpose buildings, `pap`); Oroquieta Diversion Road (₱100M, the report adds stations); Logoy Grande road,
  Talon-Talon (₱5M; the other Talon-Talon line was already matched).
- Four the report prints under another office (new field `office`; add_pages.py adds it to the wording, " — under
  Iloilo 1st District Engineering Office"). The project keeps the House bill's office, so our office figures put the
  amount where the House bill had it and differ from the report's office lists by these amounts (as the three `pap`
  lines do for programs): Guimbal MPB completion ₱30M (House Capiz 2nd DEO, report Iloilo 1st; coordinates ~1.2 km
  apart; Senate removed → restored from House), East Bank Road box culvert, Pasig (House ₱55M Central Office, report ₱5M
  Metro Manila 1st DEO; restored), Colambutan–Mitugas–Gala Road, Tudela (1.5 km in both; House ₱100M Misamis Occidental
  2nd DEO, report ₱150M Central Office), Batasan Bata MPB, San Miguel (NEP/House/Senate ₱60M evacuation center at the
  Central Office, report ₱20M at the Bulacan 3rd DEO; coordinates ~350 m apart; an NEP project, so the insertions total
  loses one).
- **Placed in legislative districts** (`build_districts.py` `place`, shared with `build_leaderboard.py`): a relinked
  project is a House bill project, so it sits where the House bill's cards (`locations.json`) place it. Four districts
  gain: Misamis Occidental 2nd +₱150M (Colambutan), Misamis Occidental 1st +₱100M (Oroquieta), Isabela 3rd +₱25M
  (Antonino), Pasig City +₱5M (East Bank Road); as report-only lines under the Central Office or a shared office
  (Isabela 3rd DEO serves two districts, Metro Manila 1st DEO seven) they were placed nowhere. The House bill's cards hold
  Guimbal back for a review (its title names Iloilo 1st, its House office Capiz 2nd doesn't serve it), which briefly on
  12-27 (the first relink upload) took ₱30M off Iloilo 1st. Rule since: a House bill project the cards hold back (`target` set, `district`
  null) is placed at its `target` when its relink `office` serves that district (`ctx["by_report"]`, 1 project). It stays
  in its House office's slot (`other_deo`), like the office cards, and the check against the House split subtracts it,
  since the House split holds it back. No district changes tier on the "Bicam budget ranking" poster.

**Not relinked**: same office and amount but another barangay or km posts (swaps, e.g. the Cebu 5th DEO's ₱5M road
concreting lines, Awang–Upi–Lebak and Nueva Ecija–Pangasinan sections); a larger scope (Trigos–Guimad 2.5 km against
Trigos Purok 3–7, 0.5 km; Mainaga 5 km against the NEP's Mainaga–Sto. Niño section); the 12-23 decisions (Kaybagal,
Parian–Bucal, Dinalungan, Quezon Eco-Tourism, Oton–Buray). Flagged only: the "intermittent sections" lines along the
Parañaque River (₱209M) and San Dionisio Creek (₱166.9M), which may combine the House bill's three Parañaque River lines
(₱109M, ₱97M, ₱95M; the amounts don't add up); the Sitio Cubay covered court, Bingawan (₱4M), printed twice on p. 926
(one copy is the House project; not on the Double Entries page); the San Andres–Sulpa road, Siruma, a ₱40M DPWH line and
a ₱20M DA farm-to-market road the bicam restored.

**Effect**: DPWH only in the report 475 → 459 (₱15.90B → ₱15.42B), projects 19,154 → 19,138; moves: removed 225 → 211,
stays removed 207 → 205, Senate insertions kept 1,062 → 1,067, same 12,410 → 12,415, new amount 102 → 106, restored from
House 3,333 → 3,335. Insertions page: bicam 629 → 613 (₱21.34B → ₱20.87B), House in the report 6,897 → 6,907 (left out
371 → 361), Senate 2,129 → 2,134 (left out 207 → 202), in the report 9,655 → 9,654 (₱344.00B → ₱343.98B). Ten district
office cards: Tarlac, Ifugao 1st, Iloilo 2nd, Isabela 3rd, Zamboanga City 2nd keep their totals (labels only); Misamis
Occidental 2nd +₱150M, Capiz 2nd +₱30M, Iloilo 1st −₱30M, Bulacan 3rd −₱20M, Metro Manila 1st −₱5M. report.json and
report-insertions.json were rebuilt (`build_report.py`, which folds the relinks; new items 633 → 617, DPWH 475 → 459;
before the relinks it reproduced the published file exactly). Built in run.sh's order except `build_report.py` after
`build_programs.py`. Checks: add_final 43 departments equal; verify_bicam 1,000/1,000; page links 67,955/67,955.

### DPWH department page under the report's headings (2026-12-28)

Jason, with a Volume I-B screenshot: "can you verify if the Multi-Purpose Buildings/Facilities to support Social
Services because it's showing us 83,546,744,000 on our end". The report prints ₱98,714,674,000 (Volume I-B p. 201,
Volume I-C p. 702; National Capital Region ₱44,230,055,000, of which Central Office ₱41,329,455,000), and our DPWH
projects add up to exactly that when grouped where the report prints them. The department page (`/bicam/2027/d/department-of-public-works-and-highways`,
also `/bicam/2027/annex/dpwh`) grouped them by the House/Senate headings instead: a second, all-capitals "CONVERGENCE AND
SPECIAL SUPPORT PROGRAM" heading held ₱14,757,930,000 of MPB (₱98.30B together), and the report prints 17 projects of
other House activities under MPB (₱538M; Taguig JLO ₱300M "Buildings and Other Structures", Wawandue, Subic ₱100M water
supply) and 6 of ours elsewhere (₱128M; the Gatchalian detention basin ₱78M). Network Development read ₱113.75B, the
report ₱100.98B (#172 fixed the DPWH list's `program`, not this page).

Jason: "yeah make the fix upload and send PR". Now:

- `scripts/bicam/report-2027/headings.py` (a generator, reads `/data/bicam-report-2027/work/dpwh/enrolled-projects.csv`,
  the parsed Volume I-C: 17,446 printed rows with program, activity, region, office, Central Office sub-region, amount,
  page) matches each printed line of each DPWH project with a bicam budget (`dpwh_sections.printed_parts`) to its row:
  same page and amount, then the closest title (difflib), each row once; it stops if a line or a row is left. Writes
  `scripts/bicam/report-headings-2027.json`: `paths` ([program, sub-program, activity, region, office, sub-region], in
  the report's order) and `items` (id → path index, or [[index, pesos], …] for a project printed as several lines). The
  activity is the printed name without its description ("This/These …"). Foreign-Assisted Projects: (program, activity
  = the inner program, National Capital Region, Central Office). `REGION_FIX`: Olutanga's ₱35M circumferential road
  (Zamboanga Sibugay 1st DEO), which Volume I-C p. 241 prints under Region XI and Volume I-B under Region IX, follows
  Volume I-B. Last run: 17,446 rows → 17,442 projects (3 printed as several lines) under 1,856 headings.
- `scripts/bicam/regroup_dpwh.py` (run.sh, right after `build_programs.py`, so the DPWH list keeps the House/Senate
  `pap`, region and office) rebuilds the department file's DPWH section, "PROGRAMS AND PROJECTS (as the bicam report
  prints them, Volume I-C)": program → activity → region → office (→ Central Office's sub-region), in the report's order.
  A project the report doesn't print (b = 0: cut, left out, NEP-only) goes under its program (`dpwh_sections.fallback`),
  the report's activity when its name matches (BIP prefix and ordinals normalised), and its House/Senate region and
  office (Central Office under National Capital Region; the report's spelling of the office under the same activity and
  region, since it spells some three ways: "Las Piñas Muntinlupa", "Las Piñas-Muntinlupa", "Las-Piñas Muntinlupa"). The
  matrix's "not yet itemized" rows sit under their program. Checks (the build stops otherwise): every project placed
  once, a split project's parts add up to its bicam amount, the section's NEP/House/Senate/bicam totals unchanged, no
  heading twice under one heading however it is spelled, each program equal to Volume I-C's printed total and to
  `dpwh_sections.place()` for every project, and every activity (38), region (415) and office (1,442) equal to Volume
  I-B's DPWH Operations table (pp. 133–212, read from its PDF; it combines Water Supply/Septage/Rainwater and
  PWD/Elderlies/Gender, prints some offices its own way — "Cavite District Engineering Office" for Cavite 1st,
  "Misamis Occidental District" for 1st, "Third District District", "Region XII - Caraga" for Region XIII — paired by
  name, then by a unique equal total). Then `overview.json`'s byte count.
- Result: Asset Preservation ₱84,099,512,000; Network Development ₱100,980,889,000; Bridge ₱37,001,329,000; Flood
  Management ₱87,849,783,000; Convergence and Special Support ₱275,406,885,000 (MPB ₱98,714,674,000); Locally-Funded
  Projects ₱8,090,749,000; Foreign-Assisted Projects ₱15,649,011,000. Activities the report doesn't print stay as
  their own rows with no bicam budget (Bridge: Replacement of Bridges (Temporary to Permanent), NEP ₱200M; Locally-Funded:
  Buildings and Other Structures, House ₱2.91B).
- Unchanged: every project's amounts, labels and links; the DPWH list, districts, leaderboards, insertions, report.json
  (the rebuild differs from the live files only in timestamps, except the department file and overview.json's byte
  count); verify_bicam 1,000/1,000; page links 67,955/67,955. "Changes to this page" on the department view
  (`PAGE_CHANGES` in `BicamApp.tsx`), What's new 2026-12-28. Backup: `/tmp/senate-fix/bicam-prev4`.

### HFEP per component (2026-12-28)

A colleague's table of the bicam-only health facilities: ours read Lucena City Hospital ₱250M, Miagao Dialysis ₱20M,
Eversley Childs Sanitarium ₱10M and Northwestern Cagayan District Hospital ₱30M (₱310M); theirs Lucena, Miagao,
Montevista ₱25M and Ospital ng Maynila ₱30M (₱325M). Theirs is right. Eversley's and NW Cagayan's were our Senate reading
(docs/senate-cr-2027.md, "Health facilities per facility and component"); the other two are the report's own components:

- **Montevista**: the Senate's version funds Davao de Oro Provincial Hospital - Montevista's equipment (₱75M,
  `senate-r2-hfep-732`); the report prints infrastructure ₱25M and equipment ₱75M (Volume I-B p. 1194). `final-2027.json`
  had ₱100M on the equipment line; now ₱75M there and the ₱25M a report-only line (`hfep:gaa:48cb6884d1`).
- **Ospital ng Maynila**: the Senate's version funds its infrastructure (₱30M, `senate-r2-hfep-632`); the report prints
  equipment ₱30M (p. 1188). The Senate line is removed; the equipment a report-only line (`hfep:gaa:bbb4f2ffd5`).
- **NW Cagayan District Hospital** (₱30M, p. 1189) and **Eversley Childs Sanitarium's halfway house** (₱10M, p. 1201):
  `relink-2027.json` `senate_annex` (34 now) to the new Senate lines `senate-r2-hfep-783` and `-784`.
- **Raises and an NEP line**: the Senate's raises to Teresita L. Jalandoni (bicam ₱75M), Lanao del Norte - Baroy
  (₱51.75M), Sta. Rosa City (₱50M) and Dauis (₱6.75M) sit on the House bill lines the report prints (the Senate lines
  `senate-hfep-665`, `-677`, `senate-r2-hfep-608`, `-674` are gone); Tagbuelan Cebu Polyclinic (₱2.5M) is the NEP's
  Tabuelan line put back, on `hfep:senate-hfep-599` (p. 1185; the NEP id is gone from `final-2027.json`).
- **Components**: with the Senate's versions paired by component, `final-2027.json` puts Quezon Provincial Hospital
  Network's ₱80M on infrastructure (`senate-hfep-645`) and ₱100M on equipment (`-646`), and the Lung Center's ₱10M
  infrastructure on `senate-hfep-718` (p. 1201) and ₱15M equipment on `senate-r2-hfep-754` (p. 1196; `-771` gone).
  Zamboanga del Sur Second District and Mahayag swap ids between equal amounts.

Code: `gaa-2027.json` report-only HFEP projects carry `program` and `pap` (`build_programs.py` `GAA_META` uses them, so
the four aren't "Not recorded"); `add_gaa.py` accepts a relinked project id and skips it; `report-2027/pages.py`
`PAGE_DROP`/`PAGE_FIX` for the ids above; `build_report.py` refreshes `hfep` items (amounts, gone, new) from
`programs/hfep/projects.parquet` after the relinks, so `report.json` counts HFEP as the program page does and
`build_insertions.py` subtracts only non-HFEP `senate_annex` relinks from its `new_items`.

Result: HFEP 960 projects (was 963); bicam-only 4, ₱325M; Senate insertions 210 (kept 209, removed 1: Ospital ng
Maynila's ₱30M infrastructure), was 213 (kept 208, removed 5). Insertions page: in the report 9,522 (was 9,521:
Montevista's two lines), ₱331.94B; Senate 2,059 kept (₱102.30B), left out 157; bicam 584 (₱19.48B). HFEP (₱18,033,409,000),
DOH and every department total unchanged; `verify_bicam` 1,000/1,000, page links 67,956/67,956 (was 67,955:
Montevista's second line). Districts and leaderboards don't change. "Changes to this page" on the HFEP
program page and the insertions page; What's new 2026-12-28.
