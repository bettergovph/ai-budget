# AGENTS.md

This file is for anyone who works on this repository, human or AI agent. It covers how we work, what has been built, and what is in progress. [README.md](README.md) covers setup, commands and the public API; `docs/` holds one file per workstream. Read this first.

**Keep it current.** When you ship something, start something or learn a rule the hard way, update the matching section in the same PR. The "In progress" section is a dated snapshot, so re-date it when you edit it. A future contributor should never have to dig through old chats or PRs to learn why something is the way it is.

## What this is

[budget.bettergov.ph](https://budget.bettergov.ph) is BetterGov.ph's read-only portal for the Philippine national budget.

- **Stack:** React + TypeScript + Vite on a Cloudflare Worker (`src/worker/`). The Worker uses D1 (database `budget`) for queryable tables. The browser reads larger JSON and Parquet from R2 at `https://budget-assets.bettergov.ph` (bucket `budget`). DuckDB-Wasm runs in-browser analysis.
- **Sections:**
  - GAA 2020–2026 and the GAA Explorer 2000–2026 (`/`, `/d/:id`, `/gaa`)
  - FY2027 NEP (`/2027`)
  - FY2027 House bill (`/hgab/2027`)
  - Budget hearings (`/hearings`)
  - Citizen Reports, Learn and Glossary
  - Public API (`/api/v1`), its docs (`/docs`) and MCP (`/mcp`)
- **People:** work is done with the People's Budget Coalition (PBC). Campaign material credits "People's Budget Coalition × BetterGov.PH" unless a piece is BetterGov-only.

## How we work

### Git, branches and PRs

- **Several agent sessions work in parallel**, each in its own git worktree: `~/.paseo/worktrees/241ehmra/*` and `/tmp/wt-*` on the dev VM. Some worktrees are shared, and another session may switch their branch under you. Before committing, run `git branch --show-current`, `git status` and `git log origin/main..HEAD`. Never commit files you didn't write; untracked posters and scripts from other sessions are common. To build a PR cleanly, use a scratch worktree: `git worktree add /tmp/wt-<name> -b <branch> origin/main`, then symlink `data` and `node_modules` into it. To preview it with `vite`, also symlink `public/data` to `~/projects/ai-reports/data` and `.wrangler` to `~/projects/ai-reports/.wrangler` (the local D1), or run `npm run d1:pull` in the worktree to install the public D1 snapshot (README "Local D1 data"; ~210 MB download, no account). Without them the NEP 2027 and department pages fail ("Assets are being served from the local public/data tree…", HTTP 500 from `/api`).
- **Never use a bare `git stash`.** The stash stack is shared by every worktree.
- **No stacked PRs.** PR #35 merged into #34's branch 18 s after #34 merged, so it never reached main and had to be re-landed as #36. Branch every PR from main, or retarget it to main before merging.
- **Check `gh pr view <n> --json state` before pushing more commits to a PR branch.** Commits pushed after a merge are lost (#43 → re-sent as #45).
- Commit, push, open PRs, upload and deploy only when the maintainer asks. Production data and D1 reloads always need a go-ahead.
- Split work into several small commits that each type-check (`npx tsc -b`). Before a PR, run `npm run lint`, `npm run build` and the relevant verifier.

### Data integrity

- **Numbers:**
  - Amounts are **integer pesos**.
  - `null` is not `0`. Missing stays missing.
  - Budget stages (NEP, House bill, Senate, GAA) are **compared, never summed**.
  - Unmatched rows are **candidates**, not findings.
- **Every builder has a verifier, and builders fail rather than publish totals that don't reconcile to the peso.** `npm run verify:hgab` is the gate for everything under `/hgab/2027`: several hundred checks, and section verifiers are wired into `scripts/verify-hgab.ts`. Add checks with every feature, and mutation-test them where cheap.
- **Upstream work is pinned, not re-derived.** The FY2027 House bill comparison comes from the BetterGov [DPWH-NEP-HB-2027-ANALYSIS](https://github.com/csiiiv/DPWH-NEP-HB-2027-ANALYSIS) workbench at a pinned commit. We run its own builders, carry its statuses verbatim and never vendor the 1.4 GB repo. The pinned commits and the review are in `docs/hgab-data.md` and `docs/dpwh-nep-hb-2027-review.md`.
- **Look for local copies before downloading any budget document or dataset.** On the dev VM, check:
  - `data/`
  - `~/projects/2027-budget` (NEP CSV)
  - `~/projects/2026-budget` (PBC FY2026 stage sheets)
  - `~/projects/floodlens-ph/data/dpwh` (DPWH contracts mirror)
  - `~/projects/transparency-dashboard`
  - `~/.paseo/uploads` (House bill volumes I-A, I-B, I-C and II)

  If you download anything, say so.
- Rebuild download bundles **after** committing, so each `manifest.json` names a real commit.
- **Never change a published figure silently. Log it on the page.** When a fix, rebuild or new rule changes a figure readers have already seen:
  - **Changes to this page:** add a dated entry to the page's "Changes to this page" list, newest first. Say what changed, with one before-and-after example in pesos, and whether the total or change shown moved.
  - **As of:** the page's "As of" line gives when its data was built, what it compares, and "Updated <date>", linking to that list. It reads the latest entry, so adding the entry updates it.
  - **What's new:** add the same correction to the "What's new" changelog on `/docs` (`src/worker/docs.ts`), and say whether the API or the data files changed.
  - The pattern: a `PageChange[]` list for the page (`src/lib/page-changes.ts`), the shared `PageChanges` component (`src/components/PageChanges.tsx`, lifted 2026-11-26), and an "As of" line with "Updated <date>" linking to it: see `PAGE_CHANGES` and `AsOf` in `src/pages/HgabDistricts.tsx`, and `REVIEW_DATA_CHANGES` for the project reviewer and its report. A page that has neither gets both with its first correction.
  - New pages, and figures that are only added, need no entry; "What's new" covers those.

### Where data lives

- `data/` is gitignored and several GB. On the dev VM every worktree symlinks it to `~/projects/ai-reports/data`, so all branches share one data tree. Some large entries (`dpwh-contracts`, `gaa-history`, `budget.sqlite`, `budget.sql`) point further to `/data/backups/projects/ai-reports/data`.
- Most `/hgab` data is built into `data/hgab/2027/` and served from R2 under `hgab/2027/`. The site reads R2, not the deploy bundle; a local `vite build` skips `public/data`.
- R2 credentials are the `R2_*` keys in the main checkout's `.env` (`~/projects/ai-reports/.env` on the dev VM); load only those keys. Never commit credentials.

### Publishing data to R2

- `npm run upload:hgab` publishes `data/hgab/2027/`, **the whole tree unless you pass `--only=<dir or file,…>`**. That tree also holds other branches' work (campaign posters, unreviewed builds), so always use `--only`. Add `--skip-verify` only right after a full `verify:hgab` pass. After uploading, check that the live ETag equals the local MD5 and that CORS is `*`.
- **Order matters:**
  - Upload new or backward-compatible data **before** the merge that needs it. Otherwise the deployed page 404s; this happened with the party pages and #51.
  - When the old live code would misread the new data, merge first, then upload (#48).
- **Caching:** JSON and HTML are cached for 5 min, and PNG, PDF, ZIP and TXT for 1 day. Cloudflare forces 4 h on `.csv` and `.zip`. Our tokens **can't purge the cache**, so a rebuilt file keeps its name and links to it carry `?v=<hash>`. Download links get the checksum from their manifest; posters and og images carry a hard-coded `v`, so update it when you re-render.
- **Site social card (`public/og.png`, 2026-12-23):** `npm run build:og` draws "The People’s Budget Portal" and its subtitle (`TITLE`/`SUBTITLE` in `scripts/build-og-image.ts`) on the landing page's blue hero band, with the white BetterGov logo, PBC's logo and the URL, at 1200 × 630 from the live site (`OG_URL=` for a dev server). It ships with the deploy, not R2; after re-rendering, set the `?v=` on `og:image` in `index.html` to the image's MD5 (first 8 hex).
- **D1 snapshot for contributors (2026-12-01):** `npm run d1:pull` installs the public snapshot (`https://budget-assets.bettergov.ph/d1/manifest.json` → `d1/budget-YYYYMMDD.sqlite.gz`) as the local D1. `npm run d1:snapshot -- --upload` rebuilds it from **your local D1** (never `wrangler d1 export` on production: it blocks the database), refreshes `hearings` + `hearing_topics` from production, and ships `review_*` and `school_report*` as schema only. **Every new D1 table must go into `PUBLIC_TABLES` or `PRIVATE_TABLES` in `scripts/d1-snapshot.ts`**, or the build stops. Re-publish after each D1 reload. Details: README "Local D1 data".
- D1 loads: `npm run build:hgab-d1` writes `data/hgab/2027/d1-import.sql`, which is never uploaded to R2. A remote `--file` import makes the whole D1 return 500s for about 10 s, so schedule it off-peak and with a go-ahead.

### Deploying

- Production is the Worker `budget`. It deploys through **Cloudflare Workers Builds** on every merge to main; branch pushes get preview versions. There are no GitHub Actions. Check the "Workers Builds: budget" status on the commit.
- Build logs are only in the Cloudflare dashboard. To reproduce a failing build, run `npm ci && npm run build && npx wrangler deploy --dry-run`. If a clean repro passes, check https://www.cloudflarestatus.com (the failures on 2026-11-03 were a Cloudflare incident).

### Reader-facing copy

**`docs/hgab-copy.md` is the rulebook. Follow it for every new page, card, image, letter, API description and MCP description.** The rules people most often get wrong:

- **Names:**
  - Say "NEP", never "the President's proposal".
  - Say "House bill", not "HGAB", in prose.
  - Say "as published", not "as printed".
- **Say "budget", not "money"** ("largest … budget"). Older API and MCP text still says "money".
- **Say "Lone" and "Shared" offices, never "Tier A" and "Tier B".** The `tier` and `attribution` codes stay A and B in data and the API. Use the helpers in `src/lib/hgab-districts.ts` and `hgab-leaderboard.ts`.
- **A DEO number is not a legislative district number** (Davao de Oro 1st DEO serves the 2nd district). A one-district row shows the district + rep + "DPWH office: X DEO"; a shared row shows "DPWH X DEO" + each rep's district. Never write "X district office".
- **A row's headline is a place, never a person.** Every ranking or total says that the documents don't say who asked for a project, and that a total is not evidence of wrongdoing.
- **Disclaimers come from `src/lib/hgab-disclaimers.ts`**, verbatim, on every page, card and API response. Letters are the exception: they state the disclaimers in plain words and link to Methodology.
- **Unprogrammed appropriations (₱111,984,494,000) are the same in the NEP and the House bill.** Never call them a House addition. The explorer's NEP "—" only means its NEP data has no unprogrammed lines.
- Write "school facilities" and "health facilities", never just "schools" or "health". Don't write "PDF" in reader copy; the verifier bans it.
- **Plain language for ordinary readers.** Technical text goes under "Details for analysts" or on Methodology.
- Pages are compact; flag any section that takes a screen to say little.
- Headings are factual, with the number in them.
- Bylines and credits name only who the source names publicly.
- Party data: compare a party's seats and budget **on the same offices**. Credit Dynasties / Open Halalan. Say that members switch parties.

### Terms of Service and the first-visit agreement

- `/terms-of-service` and `/disclaimer` (`src/pages/TermsOfService.tsx`, `Disclaimer.tsx`) are the site's legal text: an agreement between the reader and **the People's Budget Coalition and BetterGov.ph**, credited "People's Budget Coalition × BetterGov.PH". Their paths, effective date, versions, licences, repository URL and the AI models the site names (`CLAUDE_MODELS`, `GPT_MODELS`, used by the footer, Methodology and the Disclaimer) live in `src/lib/site-legal.ts`.
- **Every page of the app sits behind an agreement** (`src/components/TermsGate.tsx`) until the reader ticks "I have read and agree" and selects "I agree". Escape and clicks outside don't dismiss it. "I do not agree" closes the site: the tab closes if the browser allows it, otherwise the page goes blank. On the two legal pages it is a bar under the page instead, so they can be read first. Accepting in one tab closes it in the others.
- The acceptance is kept in the reader's browser only (localStorage `bettergov-budget:terms`: the version and the time). Nothing is sent to the server, and the Privacy section says so.
- **Bump `TERMS_VERSION` with any material change to either page, and add the change to `TERMS_CHANGES`** (listed on the Terms page). Everyone is asked again on their next visit. A second change on the same day takes a suffix (`2026-11-08.2`); `TERMS_EFFECTIVE` is the date shown. Keep the modal's short points (`POINTS` in `TermsGate.tsx`) in step with the pages. The modal ends with "Be a citizen budget reviewer" (AI-assisted and reviewed by people; Discord, report an error, email); the maintainer wants AI mentioned there, not among the points.
- **Scripts that open the site in a browser must accept the terms first:** `await acceptTerms(page)` from `scripts/lib/accept-terms.mjs`, before the first `goto`. Otherwise the modal covers screenshots and blocks clicks. Pages built with `setContent` (the posters) are not affected.
- Pages outside the app don't show it: `/docs`, the API, the MCP server and the static pages on R2 (such as "We are not ignorant" and the campaign gallery). The terms still cover them.

### Images and posters

- Never let an image model render data or text. Headlines and figures are typeset in code (Playwright or canvas).
- Keep every generated variant; don't delete alternatives.
- Posters live in `data/hgab/2027/campaign/`. The public gallery (`campaign/index.html` + ZIP on R2) is hand-made. Add new posters with `?v=<md5>` links, and upload the ZIP before `index.html`.

### Dev VM gotchas

- Ports are reserved in `~/projects/ports.md`:
  - 5130: the main dev server
  - 5131–5138: preview worktrees
  - 5132: transparency-portal

  Release a port when its branch merges. Harness-launched servers die after 2 h; use `setsid nohup` for long ones.
- Python `urllib`'s default user agent gets 403 from `budget-assets.bettergov.ph` and `statistics.bettergov.ph`. Set a user agent, or use curl or Node.
- YouTube blocks media downloads from the VM (bot check), so hearing audio must come from cookies or another machine. See `docs/budget-hearings.md`.
- Scripts can't import `src/lib/hgab.ts` (it uses `import.meta.env`). Several builders read constants such as `REGION_ORDER` from it **as text**, so don't move those.
- DuckDB runs out of memory reading the large DPWH API page dumps; stream them to JSONL first.
- Don't `pkill -f` by a name your own shell command contains; match exact args from `ps -eo pid=,args=`.

## What's been built

Newest work is listed last within each area. PR numbers are on [bettergovph/ai-budget](https://github.com/bettergovph/ai-budget/pulls?q=is%3Apr).

### GAA 2020–2026 portal (the original site)

- National overview, department pages (`/d/:id/*`: programs, objects, line items, reports, budget cycle), `/explore` and `/methodology`.
- Data comes from the [GAA dataset on Hugging Face](https://huggingface.co/datasets/bettergovph/gaa), through Parquet and SQLite into D1 and R2. See README "Commands".
- Budget-cycle comparison: `docs/budget-cycle-import.md`.

### GAA Explorer, FY2000–2026

- `/gaa`, `/gaa/:year` and record search: 27 years of GAA line items rebuilt from DBM originals (#44). Docs: `docs/gaa-explorer.md`. The yearly data release is described in `docs/gaa-history.md`, which is in PR #74.
- National and per-department trend charts run FY2000–2026 from `gaa-explorer/series.json` (#56; `npm run build:gaa-series`). Rebuild and re-upload `series.json` whenever the Explorer manifest changes.
- **Infrastructure (2026-12-01):** a primary tab before GAA 2000–2026 (Jason: "another link called "Infrastructure"", with "the DPWH projects, Roads and Bridges, Multi-Purpose Buildings, Flood control, Schools from the GAA 2000-2026 in it"). Hub `/infrastructure` (`src/pages/Infrastructure.tsx`, no data fetched). Tabs (`InfraHeader`, `src/components/InfraBits.tsx`, formerly `GaaBits.tsx`/`GaaHeader`): Overview, then dropdowns DPWH projects, Roads and bridges, Multi-purpose buildings, Flood control (a tab), Schools (`INFRA_TOPICS`, `src/lib/infrastructure-topics.ts`). **DPWH projects links to each stage's list, the newest first and marked "Main list"**: the bicam report's since 2026-12-27 (Jason: "The DPWH projects dropdown need to link the latest bicam path as well"), the Senate's before ("highlighting Senate as the main one to browse"): Bicam report `/bicam/2027/dpwh?view=projects`, Senate `/senate/2027/dpwh?view=projects`, House bill `/hgab/2027/dpwh?view=projects`, NEP `/2027/search?dept=18` (`DPWH_PROJECT_LINKS`; the hub's main card takes its `title`). Those three pages keep their own section's chrome. The topic pages kept their addresses; the tab lights up through `isInfraPath` (`src/lib/infrastructure.ts`, import-free because the masthead reads it on every page), and `/gaa` no longer shows the topics. The breadcrumb starts at "Infrastructure" (`InfraPageHead`, `HgabHero section="infra"`). Nine top tabs: below 1200px they are tightened (`site-header.css`) to keep one row down to about 1030px. **Since 2026-12-11** (Jason: "The nav is too packed now"): Overview, Bicam ("Live Bicam" until 2026-12-15), Senate 2027, House Bill 2027, NEP 2027, Infrastructure, GAA 2000–2026, Citizen Reports, Learn; **Review** moved to the links at the top right (and the phone menu, after Learn), the **2026 Budget Tracker** to the footer ("The 2026 budget") and the phone menu's "Elsewhere on BetterGov".
- Roads and bridges (`/gaa/roads`) and its leaderboards (`/gaa/roads/leaderboards`), under a "Roads and bridges" dropdown in the Infrastructure tabs (`INFRA_TOPICS`, `src/lib/infrastructure-topics.ts`; GAA tabs until 2026-12-01). Every DPWH road and bridge line, FY2015 GAA to the 2027 House bill; the boards rank the enacted budgets by type, region, contractor and how many budgets funded the same project. Moved from `/hgab/2027/roads` on 2026-11-23. Data in `data/gaa/roads/` (`npm run build:gaa-roads`, `draw:gaa-roads`, `build:gaa-roads-boards`), not yet on R2. Docs: `docs/gaa-roads.md`. Branch `hgab-roads`, worktree `~/.paseo/worktrees/241ehmra/hgab-roads`, preview :5141; not pushed.
- Multi-purpose buildings (`/gaa/multi-purpose`: budget by year, `/map`, `/nep-vs-house-bill`, `/per-person`, `/documents`) and flood control (`/gaa/flood-control`) moved here from `/hgab/2027/…` on 2026-11-23 (Jason: "Next is we move the MPBs as well, Flood Control there as well"), same branch. They are a dropdown and a tab in the Infrastructure tabs (the GAA tabs until 2026-12-01) and left the House bill nav. The old addresses, which posters print, answer 301 from the Worker and redirect in the app (`src/lib/moved-pages.ts`, `npm run test:moved-pages`); add any further move there. The pages keep their files, data paths (`hgab/2027/mpb-years/`, `flood-compare/`, …) and look; only the masthead and the breadcrumb (`HgabHero section="gaa"`) changed.
- Known quirk: the department extract files special purpose funds under department 01. So `/d/01` shows Congress at about ₱294B (FY2020), while the Explorer shows ₱27B. The chart carries a note; this is not fixed upstream.

### The landing page: the People's Budget Portal (`/`, 2026-12-10; rebuilt on the bicam 2026-12-23)

`src/pages/BudgetOverview.tsx` (styles `src/budget-overview.css`) at `/` (`/overview` redirects there; the NEP's own
overview stays at `/2027/overview`). It began as a six-chapter story, NEP to bicam (Jason, 2026-12-10: "Make it a
storytelling page ... Make it very thorough"). Since 2026-12-23 it is built on the version Congress ratified (Jason:
"having old sections and their numbers may find it confusing for 1st time visitors ... We want them to focus on the bicam
version. Perhaps just write the story and just have the old versions expand. So we can compress it and just make it
graphical"):

- **Hero:** a one-row notice strip (where the budget is: ratified, with the President to sign; rewrite it when
  `current` moves in `budget-stage.ts`), the title "The People's Budget Portal" (was "National Budget 2027"; the social
  card `public/og.png` says the same), one subtitle line, and the call to action "See the Bicam version" (the Browser,
  `/bicam/2027`). No paragraph and no chapter chips ("no one reads those anymore").
- **Where the 2027 budget goes:** the whole budget, ₱7.20 trillion (Jason: "put in the 7.2 Trillion budget to include
  everything and not just the new appropriation"): the report's ₱4.49T of new appropriations plus the NEP's ₱2.71T of
  automatic appropriations (`NEP_AUTOMATIC` in `bicam-section.ts`: the NEP's fund-104 lines, summed from NEP-FY2027.csv;
  fund 101 is exactly the report's programmed total), as one bar in two parts. Unprogrammed (₱112.0B) is outside the
  total, as in the NEP's. Then the new appropriations' ten largest departments and funds as bars.
- **What the conference decided:** whose amount the report took where the House bill and the Senate differed (one bar
  split in three), DPWH and foreign-assisted projects in the four versions (columns), the departments changed from the
  NEP, and the DPWH projects neither chamber had (links to `?view=projects&mv=added`).
- **How it got here:** the stages as one timeline (`<details>` rows). The NEP, hearings, House bill and Senate rows open to
  what their chapters showed; the bicam row opens to the four-version table (the table view behind the charts); "The
  President signs" closes it.
- **Go deeper** (eight cards; the earlier versions are linked from the timeline and the top tabs) and the sources.

No data of its own: `bicam/2027/report.json`, the NEP index and hearings index (Worker API; on a local preview they 500,
so the NEP row falls back to the report's figure), the House bill's `explorer/summary.json`, `hgab-redflags.ts`, and the
Senate's `versions.json`, `overview.json` and red-flag file. Each part renders when its files are in. Chart colours: the
bicam amber (`--bco-bicam`), earlier versions grey; where the House and Senate are told apart, Senate purple and House a
light blue (the site blue and the purple fail the dataviz palette validator together). The NEP's unprogrammed is
`NEP_UNPROGRAMMED` (₱111,984,494,000; our NEP data has none).

Top nav (SiteHeader.tsx, and the drawer): Overview, Bicam 2027 (renamed from "Bicam", 2026-12-23), Senate 2027, House
Bill 2027, NEP 2027, then the rest; the tabs keep one row down to 1,100px. The red "We are not ignorant" strip above the
masthead was removed on 2026-12-23 (Jason: "We can now also remove the "We are not ignorant" red strip"); the page stays
at `/hgab/2027/we-are-not-ignorant`.

### FY2027 NEP microsite (`/2027`)

- The NEP measured line by line against the FY2026 GAA. Docs: `docs/nep-2027-import.md`; commands `import:nep2027`, `verify:nep2027`, `upload:nep2027`.
- `/` lands on the NEP overview, so its hero opens with a notice: where the 2027 budget is now (the House bill, HB 10858, approved on third reading; the Senate next) and a button to the House bill (2026-11-09). The stages live in `src/lib/budget-stage.ts`, shared with the House bill section's timeline (`HgabStageStrip`). **When the budget moves on, move `current` there and rewrite the notice's words** (`StageNotice` in `src/pages/Nep2027Story.tsx`).

### Budget hearings (`/hearings`)

- House budget hearings, transcribed with speakers and summarised. The pipeline is a separate project (`~/projects/transcriptions` on the dev VM). Docs: `docs/budget-hearings.md`.
- Transcription is Cloudflare Whisper words + Nova-3 speaker turns. Summaries go through the AI Gateway `hearings`, with an OpenRouter fallback.

### Public API, docs and MCP

- `/api/v1` covers GAA, NEP 2027, budget cycle, hearings and the House bill (#10). `/docs` has a "What's new" log (#55). `/mcp` has its tools listed in the README.
- House bill API notes: `docs/hgab-api.md`. Several datasets are published as files only, without endpoints; `/docs` lists them.

### FY2027 House bill (`/hgab/2027`)

The House bill is HB 10858 at second and third reading, compared with the NEP. Start with `docs/hgab-plan.md` (routes and plan), `docs/hgab-data.md` (sources, pins, reconciliation) and `docs/hgab-copy.md` (wording).

- **Foundation (#6–#20, 2026-10-25/26).** `npm run import:hgab` reads the pinned workbench into `data/hgab/2027/`. It covers four programs with project-level detail: DPWH, farm-to-market roads (FMR), the Health Facilities Enhancement Program (HFEP) and NIA. The section has:
  - an overview (the landing page) with candidate changes, and program hubs (`?view=` dropdowns);
  - record pages with PDF evidence, maps (`docs/hgab-geo.md`), Sources and Methodology;
  - plain-language copy, and disclaimers everywhere.

  The House bill's official source is the Senate Budget Transparency Portal, which blocks automated downloads.
- **Districts and offices.**
  - `districts.json`: 254 legislative districts and about 200 DPWH offices, from the workbench's DEO-to-district crosswalk. It holds each office's GAA history for FY2020–2026 and its FY2027 figures. Representatives come from bills.juris.ph.
  - Browse by office (#16).
  - Projects placed in each district (#54, from the workbench's location lens; `locations.json`).
  - One card per shared office (#59).
  - Menu names "District Engineering Offices" and "Legislative Districts" (#64).
  - "Lone" and "Shared" wording (#61).
  - **2027 NEP figures, corrected 2026-11-07.** District cards and the region table set the NEP's whole-office listing beside the House bill's named projects, so the two figures did not subtract to the change shown (Abra ₱730.2M → now ₱689.5M, beside ₱839.5M). Both 2027 figures now count named projects (`fy2027.nep_php`). The page has an "As of" line and a "Changes to this page" list. The API `headline.fy2027_nep_php` is still the whole office; `fy2027_vs_proposal` is the like-for-like pair.
- **Leaderboards and share images.**
  - `/hgab/2027/leaderboard`: 17 office boards (#12).
  - Whole-bill boards (#35/#36, #37; one direction per board).
  - Pre-rendered link previews in R2 `share/`, built by `build:hgab-share`.
- **"We are not ignorant" (#21, #22):** every inserted and adjusted project. It is a static page regenerated by `build:hgab-not-ignorant`; edits go live on upload, with no deploy.
- **Letters to representatives (#26, #33):** `/hgab/2027/letter`, one letter per district (JSON, TXT and PDF), copying the Speaker, the Majority Leader and the Appropriations chair. Built by `build:hgab-letters`.
- **The whole bill, line by line (#34, #36, #38–#42, #57, #58).**
  - `/hgab/2027/explorer`: every line of the bill against the NEP, with downloads (`explorer/downloads/` + `manifest.json`) and NEP and House bill page links on every row. The pipeline is `npm run build:hgab-lines`; see `docs/hgab-non-infra-lines.md`.
  - **It carries an "Under citizen review" banner (`LINES_UNDER_REVIEW` in `src/lib/hgab-explorer.ts`). Remove the banner only when the maintainer says the review is done.**
  - The DPWH pages lead with all of DPWH; projects are the breakdown (#58).
  - The Explainer (`/intro`) is hidden for now.
- **Multi-purpose buildings (MPB).**
  - Budget by year, FY2020 to the 2027 House bill, with a poster (#29, #30, #32).
  - Map of every MPB line from FY2015 (#43, #45, #52, #73). Placement follows a fixed order: GPS in the title, then PSGC from the title, then DEO, then region, then a catch-all. Docs: `docs/hgab-mpb-years.md`.
  - Top contractors and leaderboards, with no legislators on the district board (#47, #48). Docs: `docs/hgab-mpb-boards.md`.
  - NEP vs House bill side by side (#65), region-by-year grids with a shareable image (#67), "About this data" (#68) and party by year (#69). Docs: `docs/hgab-mpb-compare.md`.
  - **The Senate committee report on Budget by year (2026-11-23):** a 13th column `senate-2027` in `history.json` / `history.csv` (`build:hgab-history` reads `data/senate-cr/2027/{dpwh_senate.csv,annex_a_mapped.csv}`; the other columns unchanged); re-upload both. Docs: `docs/hgab-data.md`, "Budget history".
  - **The Senate committee report per person (2026-11-23):** budgets `senate-2027` and `all-2015-2027-senate` in `mpb-years/population.json` (`build:mpb-population` reads the sidecar; the other 17 budgets unchanged); re-upload `population.{json,csv}`. Docs: `docs/indicators.md`.
  - **The Senate committee report on the map (2026-11-23):** a third 2027 stage (`?stage=senate`), "Cut by the Senate" tags on the House bill and NEP views, a Senate row in the placement table and Senate columns in the selection CSV, all from the sidecar in the browser (`loadMpbYears`, `senateBudgetStat`). Docs: `docs/hgab-mpb-years.md`. Since 2026-11-30 (branch `mpb-map-senate-status`) every line carries the report's status as a tag (Unchanged, Renamed, Reduced, Raised; "Removed by the Senate" on the House bill and NEP views), and on the Senate view a picked place also lists the lines the report removes there.
  - **The Senate committee report on the documents page (2026-11-23):** each project read gets its Senate amount and status (`build:mpb-documents` reads `mpb-years/senate.json`); kept 1,145, cut 890; 16 of the 21 classrooms kept. Re-upload `mpb-documents/` with the sidecar. Docs: `docs/hgab-mpb-documents.md`.
  - **The Senate committee report on that page (2026-11-23, branch `hgab-mpb-senate`):** a third map and a "2027 Senate" column in every table, from the sidecar `mpb-years/senate.json` + `senate.csv` (`npm run build:mpb-senate`, from `data/senate-cr/2027/dpwh_senate.csv`). The Senate keeps 4,007 of 5,807 lines (₱57.1B of ₱86.3B) and cuts 1,800. Upload the sidecar before the merge.
  - **The bicam report on the infrastructure pages (2026-12-27/28, branch `bicam-infrastructure`; Jason: "We need our infrastructure pages to now include the bicam values as well", then "The DPWH projects need to point to the bicam dpwh"):** `npm run build:infra-bicam` (`scripts/infra-bicam/`, from the bicam DPWH parquet) writes a sidecar per topic, `mpb-years/bicam.{json,csv}` and `flood-compare/bicam.{json,csv}`: each 2027 line's bicam amount, status and page, plus the report's lines the map has none for, placed by the map's chain; and for roads a whole budget file, `gaa/roads/lines-bicam-2027.json` + `geom-bicam-2027.json` + `bicam.{json,csv}` (run after `build:gaa-roads`, then `build:gaa-roads-boards`, which adds `boards.json` `bicam`). It feeds a fourth map and bicam columns on `/gaa/multi-purpose/nep-vs-house-bill` and `/gaa/flood-control`, a Bicam stage with tags on `/gaa/multi-purpose/map` and `/gaa/roads`, a "2027 bicam" button on `/gaa/roads/leaderboards` (by type and region on their own; never added to the enacted budgets), and two budgets on `/per-person` (`build:mpb-population` reads it; re-upload `population.{json,csv}`). **The map, the roads page and per person open on the bicam** (2026-12-28, Jason: "it should default to the bicam now"; House bill when the bicam file is missing; `?stage=house`). **Every 2027 line's title links to its row in the bicam's DPWH list** (`lineSource`; verify:hgab checks it), and the map's district link follows the stage (bicam, Senate, House). MPB ₱101.19B in 6,269 lines (570 not in the House bill: 384 Senate, 186 report; 128 House lines not funded); flood ₱89.5B in 1,483 lines (the report's Flood Management Program + 6 House foreign-assisted flood projects it prints under FAP); roads ₱401.40B in 8,696 lines (860 new: 618 Senate, 242 report; 204 House lines, ₱7.22B, not funded). The Senate column stays the committee report. Every loader treats the bicam files as optional, so **upload the data files, then merge**. Docs: `docs/hgab-mpb-compare.md` ("The bicam report"), `docs/hgab-mpb-years.md`, `docs/gaa-roads.md` ("The bicam report"), `docs/indicators.md`. Not yet: Budget by year (`history.json` has no bicam column) and the documents page.
  - "Multi-purpose buildings or classrooms?" (`/gaa/multi-purpose/documents`, "What the documents say" in the MPB menu): the MPB projects the House inserted (no matching NEP line; all 6,193 DPWH insertions given for scope) tallied by what their own Senate documents say they are (halls, courts, offices, classrooms), every project with the documents' quote and a link to them in the reviewer. Data: `npm run build:mpb-documents` → `mpb-documents/` from the reading of the redacted Senate copies (`/data/senate-extract/all/records.jsonl`, `scripts/senate-extract/` on branch `senate-redact`). Posters: `npm run build:hgab-poster-mpb-classrooms` (paper) and `build:hgab-poster-mpb-classrooms-taglish` (Taglish street poster, grunge). Docs: `docs/hgab-mpb-documents.md`.
- **Flood control (#66–#69):** `/gaa/flood-control`, with the 2025 GAA, the 2026 GAA, and the 2027 NEP and House bill on one map, plus a 2015–2027 region grid. It is built by `build:hgab-flood-compare`. Since 2026-12-27 the bicam report is a fourth map and a grid column (`flood-compare/bicam.json`, `build:infra-bicam`; see the bicam bullet above).
- **DPWH contractors (#46, #47, #49):** `/hgab/2027/contractors` and contractor pages. GAA lines are linked to their DPWH contracts: for FY2016–2025, 69% of lines (FY2020–2025: 72%), with about 1 wrong link in 100 for FY2020–2026 and 3 in 100 for FY2016–2019 on hand checks. FY2026 is lower because many contracts are still for procurement. There are links to the DPWH transparency portal and downloads with a manifest. Docs: `docs/dpwh-contracts.md`.
  - **FY2016–2019 (2026-11-28, branch `dpwh-contracts-2016-2019`, worktree `/tmp/wt-dpwh-2016`):** the links now start in 2016, the first year of DPWH's list (`history_lines.py` reads those GAA years as the multi-purpose map does; `LINKED_YEARS` = 2016–2026). The contractor pages and `/gaa/multi-purpose/map` log it under "Changes to this page". The multi-purpose building boards (`MPB_BOARD_YEARS`) and the roads pages stay 2020–2026 on purpose. **Merge first, then upload** `contractors/` (the live code would mislabel the new share).
- **By party (#50, #51, #69, #71):**
  - `/hgab/2027/parties`: each district's May 2025 party against its DPWH budget, with party pages listing every line.
  - Party-by-year grids, and "How we read parties" (`/parties/by-congress`) with sources and disclaimers.
  - Docs: `docs/hgab-parties.md`.
- **₱1 trillion in red flags (#60, #63):** PBC's red-flag basket, at `/hgab/2027/1T-redflags`. #63 hid the tab and removed the poster downloads; #69 made the tab visible again (`NAV_HIDDEN` in `HgabBits.tsx` is now empty).
- **Foreign-assisted projects (#62):** `/hgab/2027/foreign-assisted`, NEP ₱416.6B → House ₱285.9B, plus every budget since FY2021 from DBM BESF Table B.13. Docs: `docs/hgab-fap.md`. The poster is in #72 (open).
- **Documents and review flags per project (started 2026-11-12, branch `hgab-review-docs`, worktree `/tmp/wt-hgab-docs`):** data for a planned **Review** button on every DPWH project. Every row of the research site's document coverage and `flags.json` is tied to one of our DPWH rows, with its Senate files, DPWH Transparency (Proposal) files and review flags. `npm run build:hgab-documents -- --fetch` → `documents/`, uploaded to R2 2026-11-12 (without `sources/`). Docs: `docs/hgab-documents.md`.
  - **Review form = the volunteer team's 16 questions** (BW-01…BW-16, their "44-to-16 consolidation proposal", FOR REVIEW — NOT APPROVED), which group their red-flag registry (RF-001…RF-044, from their crosswalk workbook); `npm run build:hgab-redflag-registry` reads both workbooks (`data/hgab/2027/review-registry/`) → checked-in `src/lib/hgab-redflag-registry.json`, and fails unless every check is in exactly one question. Detector flags (research.bettergov.ph + our missing-document flags) only *suggest* team checks (`DETECTOR_TO_TEAM`, our proposal pending team review); never call a suggested check a finding. Reviews are `CaseReview` payloads (schema `bettergov.hgab-review/1`), validated by `validateCaseReview` and downloaded as CSV, one row per review (`verdictRows`; JSON and the workbook rows went on 2026-11-15). Docs: `docs/hgab-review-form.md`.
  - **Sending reviews (2026-11-13):** members sign in with Clerk (email code, no password; only the reviewer page loads Clerk). **Reviewing needs a sign-in; anyone can browse.** Saving sends the review to D1 (`src/worker/hgab-reviews.ts`, routes under `/api/hgab/2027/reviews`, outside the public `/api/v1`). Nothing of a review is kept in the browser (the old localStorage keys are removed on load). Each member has one editable review per project, and many members can review the same project. A project's status is the furthest of its reviews and is public (no names), so members split the work. Tables: `scripts/hgab-review/reviews-schema.sql` (`review_members`, `review_member_logins`, `review_cases`, `review_case_revisions`). **They hold volunteers' work: never drop, rebuild or reload them** (they are outside the `hgab_*` names on purpose). Ids are preserved: a case keeps its id for life, withdrawals don't delete, every save is an append-only revision, and members have our own ids, linked to each sign-in account (a new Clerk instance keeps everyone's reviews). Triggers enforce it. Keys: `VITE_CLERK_PUBLISHABLE_KEY` (build) and the Worker secret `CLERK_SECRET_KEY`; without them the page can be browsed but not used to review. **Production (2026-11-13):** the `CLERK_SECRET_KEY` secret is on the Worker (set with `wrangler versions secret put`, since the newest uploaded version is often an undeployed branch preview), the `review_*` tables are in production D1, and the live publishable key is in `.env.production`. Clerk's five DNS records on `budget.bettergov.ph` (values from Clerk's Backend API `/v1/domains`, DNS only) were added the same day, and the PR went live. The production Clerk instance sends people to the home page after signing in, so the page passes its own address as the redirect.
  - **Phones and tablets (2026-11-18):** up to 900 px the reviewer has four bottom tabs, **Projects · Project · Documents · Review** (`Pane`, `PHONE` in `HgabReview.tsx`). The filters show only on Projects, and a `?p=` link opens on Project. On the other three tabs the project's title and Prev / Next stay on top, compact: the title is cut to 2 lines on Project and 1 line on Documents and Review, and shows whole when tapped. The review form stays mounted, hidden, while you switch tabs, so a draft isn't lost. Phone browsers can't show a PDF in a frame (Android shows nothing, iPhone only page 1), so on phones and any touch screen (`(pointer: coarse)`, tablets included) PDFs are drawn by **PDF.js** (`src/components/HgabPdfPages.tsx`, `pdfjs-dist`, lazy-loaded, about 98 KB gzipped plus its worker; pages drawn as they scroll in; zoom 100–300%; "Open in a new tab" if a file can't be read). Desktop keeps the browser's own viewer in a frame. DPWH Transparency's host (s3.infrawatch.ph) sends no CORS headers, so its PDFs come through **`GET /api/hgab/2027/document?u=`** (`src/worker/hgab-document-proxy.ts`): only PDFs under `https://s3.infrawatch.ph/nep/fy2027/` (`proxiedDocument`), byte ranges passed on, cached at the edge for a day. Senate copies never go through it, and keep the redaction gate.
  - **How to review a project (2026-11-18):** `/hgab/2027/review/how-to` (`HgabReviewHowto.tsx`, `src/hgab-review-howto.css`), a step-by-step guide for new volunteers with a screenshot per step, linked from the reviewer (a worded "How to review a project" button at the top right of the bar since 2026-11-18, replacing the ⓘ "How it works" icon, which now opens from the welcome panel; "New here?" in its welcome panel and sign-in box, and in "How it works"); not in the sitemap, like the reviewer. **The steps are also the explainer video's scenes:** `HOWTO_STEPS` in `src/lib/hgab-review-howto.ts`, one screenshot each, each sentence of `text` a line of narration (tests keep them short). Screenshots: `npm run build:hgab-review-howto [-- --only=key,key] [--png=dir]` → `public/screenshots/how-to-review/<key>.webp` (1600×900; `--png` also writes 1920×1080 PNGs and `marks.json`, the highlighted areas, for the video in `scripts/video/how-to-review/`); bump `HOWTO_SHOTS_TAKEN` with them, and retake after any visible reviewer change. The script runs its own Vite dev server where an alias swaps the Clerk sign-in for a demo member (`scripts/hgab-review-howto/demo-member.tsx`; the app is untouched), answers the reviews API in the browser (the example review never leaves it; everyone's status comes from production), asks **production** which Senate copies are redacted (so only those appear), dims all but what each step is about, and labels the example answers. Demo project `HOWTO_DEMO_PROJECT` (HB10858-3-0592-009483, a House insertion with all 5 key documents and redacted Senate copies, unreviewed when picked). **The video** (Taglish, about 2 min, 1920×1080, ElevenLabs voice RANZ) sits beside the intro (`HOWTO_VIDEO`, `?v=` = MD5). It is made outside the repo, with the reels engine in `~/projects/ai-reports/scripts/video/how-to-review-tl/` (an English take is in `how-to-review/`). It is published in the campaign gallery as the "How to review a project" campaign (R2 `hgab/2027/campaign/how-to-review-taglish-1920x1080.mp4`). The gallery script `build-campaign-gallery.ts` gained video cards; videos stay out of its ZIP. To replace the video, re-render, copy it over the gallery file, run the gallery upload, then bump `HOWTO_VIDEO`'s `?v=`.
  - **Review report (2026-11-17; public since 2026-12-29, branch `review-report-public`: linked from the reviewer's bar and the Bicam report, in the sitemap, members numbered "Member N" by the Worker, never named; Overview and By region default to the bicam version; lighter 2026-12-29, branch `review-report-light`: the pages read `/api/hgab/2027/reviews/report/summary` (statuses and answers, read out of the payloads by D1, cached a minute), each project page `/report/project/:id`, the CSVs the full `/report` on click):** `/hgab/2027/review/report` (`HgabReviewReport.tsx`, `src/lib/hgab-review-report.ts`, `src/hgab-review-report.css`) is the team's high-level report on members' reviews: totals by final status (a project counts under the most serious one), House insertions vs NEP only, region, DPWH office with its legislative districts, the 16 questions and the earlier 44 checks, then every reviewed project with each review's final status, final remarks and answers. Downloads: reviews CSV (one row per review), answers CSV (one row per answer) and print / save as PDF (print CSS). **Open to anyone with the address for now, no sign-in (the maintainer, 2026-11-17): never link it from anywhere** (no menu, page, poster or short link). The data comes from `GET /api/hgab/2027/reviews/report`, open like the status list. Members show by the name they gave (else "Member N"), never by email. Hidden: no menu link, not in the sitemap, `noindex` (meta tag and `X-Robots-Tag` from the Worker via `PageMeta.noindex`). Docs: `docs/hgab-review-form.md` "The review report".
  - **Report as pages, the hand-over site (2026-11-18):** the maintainer: "instead of a long page, make them individual pages. This will be our hand over site", with the red-flag conditions applied automatically (not just members' reviews), the documents available, and a list by red flag; PDF export later. `/hgab/2027/review/report/*`, one page each (`REPORT_PAGES`): Overview (every project's final status: members, then the automatic review, then not reviewed), `automatic` (the automatic rule, the projects it marked by region, and what members found since), `flags` (every red flag by family, from research.bettergov.ph or us, with projects, budget and review status) and `flags/:code` (its projects), `documents` (69,085 documents, the five key ones, how many of five, sources, House insertions vs NEP, by region, the public dataset), `regions` (final status by insertion, region, DPWH office), `questions`, `projects` (every project, filters and pages in the URL) and `project/:hgabId` (bill line, members' reviews, red flags with evidence, files; Senate copies linked only when the status route says redacted). The automatic review now counts in the report's tallies (`reportProjects(…, true)`, group `auto`) until a member reviews the project. **Documents are kept apart by source** (the maintainer: "we need the separation for NEP and HGAB (senate docs)"): the House bill's (Senate copies) and the NEP's (DPWH Transparency), side by side on the Documents page with a "Count documents from" switch, as two columns in the project list (and a "files from" filter), and as two sections on each project page; `review.json` rows carry each source's key-document bitmask and file count since 2026-11-18 (re-published, additive). Shell `HgabReviewReport.tsx`; pages `src/components/HgabReportPages.tsx`, parts `HgabReportParts.tsx`, shared data `src/lib/hgab-report-data.ts`. Same access as before: hidden, noindex (every sub-path), open to anyone with the address.
  - **Late documents (2026-12-06, branch `hgab-late-documents`, worktree `~/.paseo/worktrees/241ehmra/oo-late-docs`, preview :5165):** DPWH's amendment workbooks OO1, OO2 (+ OO2A "deleted in SV") and priority lump-sum request, with justifications and supporting files, reached the team on 2026-12-04, after reviewing began. 189 rows → 117 projects; the files (530 short PDFs so far, signatures redacted with the Senate copies' pipeline and checked by eye after Z.ai's credits ran out; 124 long ones await redaction) are a third document source (`source = 'late'`), so the automatic red flag is recomputed (2,119 → 2,091); members' reviews stay as given. **The maintainer: only the team's report says the update came late** (page "Addtl Documents", `/hgab/2027/review/report/late`, below Documents in the menu, a box on each project page, `LATE_REPORT_CHANGES`); the reviewer, project pages and dataset call them "DPWH amendment" documents and nothing more. Never put "late" in reader copy outside the report. Pinned upstream: the provenance explorer `update_oo2_dpwh/` (`LATE_SOURCE`). Files on R2 `hgab/2027/dpwh/late-documents/` (`npm run upload:hgab-late-documents`). Docs: `docs/hgab-documents.md`, "Late documents".
  - **House transparency portal and the bicam stage (2026-12-28, branch `bicam-documents`, worktree `~/.paseo/worktrees/241ehmra/bicam-documents`, preview :5146):** the team's index of the House transparency portal (7,302 DPWH folders, 44,630 files redacted by Congress) is a fourth documents source: folders tied to House lines by exact title and amount (`tiePortal`), 2,261 untied Senate folders tied and 70 moved by its listing (FOLDER_REVIEWS folders keep our POW reading), 10,406 files beyond our Senate copies listed and linked to Congress's copy (never downloaded; the reviewer links out, the portal blocks framing). review.json `bicam` gives each row's change since the House stage (`BICAM_CHANGES`) and the bicam report's move; flags gain `n_house`/`n_bicam`; `documents/bicam.parquet` feeds the bicam DPWH list's Documents column. Automatic red flag 2,091 → 349. The "bicam" column is in the report (projects list, red flags' House bill vs Bicam), the dataset and the bicam DPWH list. `late.json` stays at the House stage. Docs: `docs/hgab-documents.md`, "The House transparency portal and the bicam stage". Second PR (branch `bicam-update`): the House stage snapshot at `documents/snapshots/house-2026-12-06/`, `documents/bicam-update.json` (what the portal fixed), the report's **Bicam update** page, the Documents page's stage switch (bicam version by default, whole House bill, House bill stage) and the Automatic page's before and after (2,091 → 349).
  - **Flagged by SCICOM (2026-12-28, branch `hgab-scicom`, worktree `~/.paseo/worktrees/241ehmra/bicam-documents`, preview :5146):** SCICOM's workbook of flagged DPWH projects (pinned at `documents/sources/scicom/`, not published) becomes five red flags of the family "Flagged by SCICOM" (`scicom-*`, source `scicom`), one per reason, in the team's report and, since the maintainer's "fine to be seen in the reviewer as another filter" (same day, branch `hgab-scicom-reviewer`), as a red flag filter in the public reviewer (group under Red flags, step `scicom:yes`, Start from list, SCICOM's entry on each tied project; no chip or banner); never in review.json, the detail shards, the dataset or /docs. We tie each entry ourselves (`tieScicom`, `src/lib/hgab-scicom.ts`): proposal code, title without its program heading, amount and stations, or by hand (`SCICOM_REVIEWS`, each with a reason); the workbook's own row is only a candidate. 243 of 267 entries → 233 House bill rows (₱14.6B); 24 untied, each with why. The builder writes `documents/scicom.json`; the report and the reviewer load it (`src/lib/hgab-scicom-load.ts`) and add the flags to their own copy of the list (`withScicom`). In the report: a **Flagged by SCICOM** page (`report/scicom`), the Red flags page, flag pages, a tag and evidence on each project, change note `SCICOM_REPORT_CHANGES`. The automatic rule ignores them. Checks in `verify:hgab`; tests `scripts/hgab-scicom.test.ts`. Docs: `docs/hgab-documents.md`, "Flagged by SCICOM".
  - **Every DPWH line in the reviewer and the report (2026-11-24):** the 296 House bill DPWH lines outside research.bettergov.ph's document check (29 foreign-assisted projects incl. MMPBSIP PH-P260/P272, 267 small facility lines; ₱46.3B) are review.json rows too, ids `HB10858-3-<page>-9NNNNN` (`uncoveredId`), listed in review.json `unchecked`: "Documents not checked yet" (never "no documents found"), no automatic review, no missing-document flags. 16,275 projects in all. The report's lists open in bill order and By region counts every project (PR #115). Docs: `docs/hgab-documents.md`.
  - **Regions from our reading (2026-11-26):** research.bettergov.ph's reading gives NCR district engineering offices' projects the region heading printed above them in the bill (612 read Region XIII/XII/X/XI) and Nationwide lines a region; the reviewer, report and dataset now take the region from our reading (by office), the research site's kept as `region_upstream`. Corrections to the project list's figures go in `REVIEW_DATA_CHANGES` (src/lib/hgab-review.ts), shown in the reviewer's "How it works" and at the foot of every report page, and on /docs What's new. "Changes to this page" is now a shared component (`src/components/PageChanges.tsx`, `src/lib/page-changes.ts`), used by the Districts pages too.
  - **Three answers and 16 questions (2026-11-17, the maintainer):** every answer is **Satisfactory / Needs attention / Needs immediate attention** (`RATINGS`): the final status (with a **Final remarks** box, `notes`) and each question (with an optional folded remark; `CaseReview.questions`). Answers to the 44 checks saved earlier stay in `flags` and show under their question as "Earlier: …". A stored "unsatisfactory" reads as "needs attention" (`readVerdict`, `upgradeCaseReview`); stored copies aren't rewritten. A project shows the most serious final status its members gave, and **Reviewed** when a member saved a review without one (until 2026-11-17 "In progress"; it counts as reviewed for Hide reviewed and the progress cards). **DPWH Transparency listing flags are no gap** (Senate-only projects are never listed there): they suggest no question; our "Missing …" flags (both sources) suggest BW-16. The automatic review is untouched for now ("Needs attention · auto-reviewed"). Docs: `docs/hgab-review-form.md`, "Three answers and 16 questions".
  - **Final status (2026-11-14, superseded 2026-11-17):** each review's one reported field was **Satisfactory** or **Unsatisfactory** (= red flag), two buttons first in the review section that save at once (`CaseReview.verdict`, `VERDICTS`). It is the project's status everywhere: unsatisfactory if any member found it so, satisfactory if all who gave one did; without one, "In progress" or the automatic red flag. It replaced the case-stage row and "Ready for independent review" in the form (both still in the data and API). Payload only, read with `json_extract`; no D1 change. Report: the "Unsatisfactory: red flags" preset and the final-status CSV. Docs: `docs/hgab-review-form.md`, "The final status".
  - **One pane (2026-11-14):** the project pane has no tabs: a compact overview (red flags folded), then the review form; no disclaimer in the pane; shorter form labels. Docs: `docs/hgab-review-form.md`, "One pane, fewer words".
  - **Senate copies are public once redacted (2026-11-15):** anyone, signed in or not, can open a Senate copy (R2 `hgab/2027/dpwh/supporting-documents/`) in the reviewer, from its public budget-assets address, but only if its R2 object carries the redaction uploader's `redacted` metadata and its region isn't held back by hand. The page asks `POST /api/hgab/2027/senate-copies/status` (`src/worker/hgab-senate-copies.ts`). Files the redaction skipped (20+ pages, damaged, non-PDFs) show "isn't available yet", and a file opens by itself once its redacted copy is uploaded. **Never show or link an unredacted Senate copy.** Manual switch: `SENATE_REGIONS_HELD_BACK` in `src/lib/senate-copies-held-back.ts`, empty since every region was redacted on 2026-11-15 (six were held back on 2026-11-14). The sign-in grant and the Worker's file route (2026-11-13 to 15) are gone. Docs: `docs/hgab-review-form.md`, "Senate copies".
  - **Documents on every DPWH project page (2026-11-15):** `/hgab/2027/dpwh/p/:id` shows the line's files from `documents/files.parquet` (one DuckDB-Wasm lookup by `project_id`), by kind beside a frame, with the program of work open first (`src/components/HgabRecordDocuments.tsx`). Senate copies open there under the same Worker check as the reviewer; the rest are listed as "not yet available" with no link. A link opens the project in the reviewer.
  - **Reviewer links by either id:** `?p=` takes the House bill row id (`HB10858-3-…`) or the comparison row id (`house-reading:N`) and settles on the first, so the multi-purpose buildings documents page and its CSV's `documents_url` open the project.
  - **Leaner form (2026-11-14):** compact final status buttons (44 px, hints for screen readers only); evidence is picked with a toggle per file, with optional folded details and one "What you found" per check; no lead line, registry note or "The case" section (priority, notes); a 48 px Save. Docs: `docs/hgab-review-form.md`, "The form".
  - **Downloadable dataset (2026-11-14):** `npm run build:hgab-review-dataset` → `documents/downloads/`: projects, documents and red flags as CSV + Parquet, with README, manifest and zip; **Download data** in the reviewer's bar. **Never publish reviews** (the maintainer's rule): no final status, outcomes, notes, names, or the automatic review. Senate copies are linked only when redacted and not held back (20,575 of 22,748 on 2026-11-15). Publish with `upload:hgab -- --only=documents/downloads`, then purge the prefix (CSVs and the zip cache 4 h). Docs: `docs/hgab-documents.md`, "Downloads".
  - **Automatic review** (`AUTO_REVIEW` in `src/lib/hgab-documents.ts`, `review.json` `auto`): projects with none of the 5 key documents and no file (2,119 lines) are "Needs attention · auto-reviewed" (first "Red flag", then "Unsatisfactory"), score 100 (provisional; the team has no approved scoring method yet). They count as reviewed ("Hide reviewed", the Review status filter), and a member's review takes over the status. In `review.json` and, through `npm run sync:hgab-auto-reviews` (run it after each rebuild that changes `auto`; `--remote` needs a Cloudflare token with D1 edit: the account-owned token exported in `~/.profile` works (with `CLOUDFLARE_ACCOUNT_ID=cd41784b73cc20f93b3137292f818ff6`); the `CLOUDFLARE_API_TOKEN` in `~/projects/ai-reports/.env` is rejected by Cloudflare as invalid (2026-11-13)), in D1 `review_auto` (one row per project, withdrawn not deleted) and `review_auto_runs` (append-only log). The status API returns it with each project. Docs: `docs/hgab-review-form.md`.
  - **Project reviewer** `/hgab/2027/review` (`HgabReview.tsx`, `hgab-review.ts`): a full-height workspace with a red-flag funnel, each project's documents inline, and a review form. Not in the nav or sitemap yet.
  - **SENATE:REMOVED (2026-11-21):** projects the Senate committee report cuts to zero carry the label "SENATE:REMOVED" in the reviewer's list and project, and the **Senate** filter keeps removed or kept ones. Data: `documents/senate.json` (`npm run build:hgab-review-senate`, from the Senate report pipeline's `data/senate-cr/2027/dpwh_senate.csv`, `npm run build:senate-cr`; 3,479 rows, ₱99,281,538,750, the same as `senate/2027/dpwh/summary.json`'s cut), optional for the page. The filter is the shared filter bar's `senate` part (`ReviewFilterBar.tsx`, after review status). Rebuild and re-upload it when the Senate report data changes. Docs: `docs/hgab-documents.md`, "The project reviewer".
  - **Short address `budget.bettergov.ph/review` (2026-11-17)**, for posters: the Worker redirects it (302, so the target can move) to the reviewer, query kept; `/reviewer` too, and `/review/<id>` opens one project (`?p=`). One list for the Worker and the app: `src/lib/short-links.ts`. Its link preview is the "Be a citizen reviewer. Help review House insertions." poster's 1200×630 (`pageMeta`, `?v=` = MD5).
  - `hgabId` `HB10858-3-PPPP-NNNNNN` is the PDF page and the bill row, not a project ID. Store it rather than our positional `house-reading:N`.
  - The research site's folder ties are wrong about 1.5% of the time, and so is Region IV-A's tracker. Disputes are settled by reading the POW, in `FOLDER_REVIEWS`. **Don't place folders by code sequence**: it lands on a neighbouring project.
- **Sub-nav (`HgabHeader` in `src/components/HgabBits.tsx`), since 2026-11-12:** Overview, Line by line, Red Flags, Leaderboards; the menus Districts, DPWH, Farm to Market, Health, Irrigation; Foreign-assisted; Hearings; Write a letter; About. Multi-purpose buildings and DPWH → Flood control moved to the GAA tabs on 2026-11-23 (see "GAA Explorer"). The program labels are shortened in the nav only (`PROGRAM_NAV` in `src/lib/hgab-ui.ts`). Pages, crumbs and tables keep "Farm-to-Market Roads" and "Health Facilities" (`DATASET_SHORT`).
- **Campaign posters:**
  - "We are not ignorant", "Insertions ranked", "Multi-purpose buildings", "Publish the documents", "Write to your representative", "The budget line by line", "Insertions by party", "₱1 trillion in red flags", "Cut year after year" and others.
  - "Be a citizen reviewer. Help review House insertions." (2026-11-17, `npm run build:hgab-poster-review`): the "Be a citizen budget reviewer" poster's layout, pointed at the reviewer (`budget.bettergov.ph/review`): why (the House insertions, figures from `documents/review.json`), four steps as the reviewer works, what to look for from the team's questions; the wall is the insertions in bill order. Feed 1080×1350 and the reviewer's link preview 1200×630. Insertions are candidates: "aren't wrong, but each needs its documents and a reason".
  - Builders are `scripts/build-hgab-poster*.ts`; several still sit untracked in worktrees (see In progress).

### FY2027 Senate: its versions of HB 10858 (`/senate/2027`, started 2026-11-20; versions 2026-12-09)

**Versions (2026-12-09, branch `senate-versions`, worktree `~/.paseo/worktrees/241ehmra/senate-versions`).** Jason: "We're
moving away from Senate CR na (we need to preserve versions) ... add a 2nd reading column in the table views. For leaderboard
pages and other areas that are CR specific, we will now require subpages to distinguish the versions." The committee report
(`cr`, 2026-11-19) and the version amended on second reading (`r2`, printed "For Third Reading", 2026-12-08) are each a
full Senate version against the House bill; the third reading (`r3`) is expected 2026-12-11.
- **Registry:** `scripts/senate-cr/versions.py` (PDFs by role, layouts, printed totals) mirrored by `src/lib/senate-versions.ts`.
  `npm run build:senate` (= `build:senate-cr`) builds each version into `data/senate/2027/<key>/` (R2 `senate/2027/<key>/`,
  the same files as before), every PDF into `senate/2027/pdf/`, then `build_compare.py`: `versions.json` and
  `compare/<program>/projects.parquet` (a column set per version, `change` against the version before, `untouched`).
  The old unversioned `senate/2027/*` files are the committee report's, still read by the live site until this merges.
- **Tables** show a column per version (overview, Line by line, the four project lists with a `chg=` "Since the committee
  report" filter, project pages). **Version pages** carry the slug: `/senate/2027/{leaderboard,districts,report,provisions,data}/<slug>/...`;
  bare addresses open the newest, **pre-version addresses (a board, a district, a report page) open the committee report**.
- **Untouched** = in none of a version's files (`listed` false); the site splits it from "listed, unchanged" (`statusOf`).
- **New Senate project** (the status `added` and the change `added`; was "Documented addition" / "New insertion"): checked
  against every earlier version. DPWH ones carry `undocumented` (1,062 on second reading: none of our documents, which
  belong to House lines; reader label "Pending documents" since 2026-12-10, `SENATE_PENDING_DOCS`: the Senate's
  submissions to its official portals are pending, with the commitment to receive them) and `matched_by` `restored_house` (2: a removed House line inserted again) or `adds_to_house` (4).
- **Second reading:** DPWH projects ₱587.08B → ₱563.00B (CR ₱520.88B); 3,540 House projects removed; **1,089 Senate
  insertions, ₱56.94B** (CR: none), shown in the DPWH list, leaderboards, districts and report. New DepEd annexes
  (School Building Program ₱7.112B, Last Mile Schools ₱1.963B) are parsed and checked but not on pages yet.
- **Provenance:** the second reading's 12 PDFs are on R2 `senate/2027/pdf/senate-r2-*.pdf` (uploaded 2026-12-09, byte
  for byte). Site data per version (`senate/2027/{cr,r2,compare,versions.json}`, 245 files, 57.8 MB) uploaded 2026-12-09 (Jason: "upload them"); re-uploaded the same day with the New Senate project flags, the per-department line lists (`compare/lines/`) and the report's committee report column (98 files, "okay upload").
- **Third reading (2026-12-10, branch `senate-third-reading`):** version `r3` (slug `third-reading`), PDFs in
  `/data/senate-3r-2027/raw`. Ten of its 12 PDFs are the second reading's byte for byte; the General Summary and Annex A
  are reissued with every amount unchanged (only headers differ), so every figure equals the second reading's. Newest
  version everywhere; budget-stage.ts marks the Senate done and the bicameral conference next. Adding a fourth version
  (if any): docs/senate-cr-2027.md, "Adding a version".
- **Reviewer Senate filter:** `documents/senate-versions.json` (`build_review_senate.py`): the newest version's labels and
  changes since the one before for every reviewer row; SENATE:REMOVED follows the newest. New Senate projects aren't
  reviewable (no `HB10858-3-…` id; the review API checks it): the dropdown links to the Senate list.
- **Foreign-assisted projects (2026-12-09, branch `senate-fap`):** `/senate/2027/foreign-assisted` (`SenateFap.tsx`,
  `senate-fap.ts`), sub-nav after the programs; data `senate/2027/compare/fap.{json,csv}` (`build_fap.py`, in run.sh):
  the House page's 65 projects per version, and the unprogrammed "Support to Foreign-Assisted Projects" each version
  lists project by project (₱42.55B lump in the House bill → ₱102.34B / ₱102.94B listed). Both files uploaded
  2026-12-09 ("upload now"). Docs: docs/senate-cr-2027.md, "The site".
- **Red flags (2026-12-09, branch `senate-redflags`):** `/senate/2027/red-flags` (`SenateRedFlags.tsx`, `senate-redflags.ts`),
  sub-nav after Line by line: PBC's basket through every version (`redflags_basket.ts` + `build_redflags.py` in run.sh →
  `senate/2027/compare/redflags.{json,csv}`), "taken back" line by line (committee report 64%, second reading 52% of the
  House's +₱158.2B), and the reviewer's flagged DPWH projects each version removes. Both files uploaded
  2026-12-09 after the merge (live). Gap found on the way: Senate DPWH insertions have no `program` in the project files (build_site.py); the page reads it
  from the annex headings. Docs: docs/senate-cr-2027.md, "The site".
- **Double appropriations (2026-12-14, branch `senate-double-appropriations`):** `/senate/2027/double-appropriations`
  (`SenateDouble.tsx`, `senate-double.ts`, `senate-double.css`), sub-nav "Double Entries" after Red Flags. The Center for
  National Budget's list "Double Appropriations - NEP 2027, GAB 2" (DPWH, pp. 53-56, 50 pairs), hand-mapped to our rows in
  `scripts/senate-cr/double_appropriations_pairs.json`; `build_double_appropriations.py` (run.sh) →
  `senate/2027/compare/double-appropriations.{json,csv}`: per pair the stage it became double (first stage with two funded
  lines: NEP 22, House 27, Senate 1) and where it ends in the current version (17 still double). The build checks the
  list's three printed column totals (NEP ₱586M, House ₱1,669,133,000, Senate ₱204M). Printed pages = PDF − 4 (NEP Vol.
  II-B), PDF − 8 (House Vol. I-C 3R). Gap: our House DPWH list merges same-name lines in one office (house-reading:8092
  Guagua 12+12, :15005 Banga Pantar 75+75, :12949 Taysan 15+10); the pairs file carries those lines by hand
  (`nep_pdf_page` when the NEP has the line: Taysan's ₱10M, p. 612, added 2026-12-24).
  Found pairs (2026-12-14, branch `senate-double-more`): `scripts/senate-cr/find_double_appropriations.py <root> <out>`
  compares every DPWH line (NEP, House, Senate r3); strict tier (same ordered name after normalizing, same road + exact
  chainage + PAP, or same barangay with coordinates ≤5 m; numbers must agree) → 66 groups reviewed by hand and added to the
  pairs file as `source: "bettergov"` (n 51–116, ordered by origin then region); looser tier (near-identical names, same
  name but coordinates >100 m apart, same place 5–30 m: 337 pairs) is NOT published, list in
  /data/senate-3r-2027/checks/double-appropriations-possible.csv for review. Status = where it stopped being double (a NEP
  pair the House left with one line is "fixed by the House" even if the Senate later cut it).
- Still the committee report's: MPB pages/map, MPB documents, budget history (their own builds).

The Senate Committee on Finance's report on HB 10858 is the next budget stage. `npm run build:senate-cr` parses its
born-digital PDFs (no OCR, no LLM) and maps them onto our House bill data in `data/senate-cr/2027/` (not published).
Every amount reconciles with the report's printed totals. Docs: `docs/senate-cr-2027.md`.
- Annex A (line-by-line) joins to the House tables by the page and line it cites, peso for peso.
- Annexes A-1 to A-4 (FMR, HFEP, NIA, DPWH) give `{dpwh,fmr,nia,hfep}_senate.csv`: every House project by our `id`
  with its Senate amount, Senate name and status (renames linked).
- Budgetary support to government corporations (2026-12-27, a reader's report of a Senate line counted as a bicam
  insertion): Annex A renumbers agencies after an inserted one with the House number in brackets ("A.[7]8."), which
  `parse_annex_a.py` now reads; `parse_gocc_annex.py` reads the annexes Annex A gives only totals for (A-6 NTA, A-7
  TIEZA and TPB; A-5 in the committee report) into `annex_a.json`. On the bicam side, `relink-2027.json` `senate_annex`
  (4 lines), `senate-ids-2027.json` (keeps published Senate line ids whose row position shifted); `build_report.py`
  skips `senate_annex` relinks, so `report.json` still counts the 4 as new and `build_insertions.py` subtracts them. Docs: docs/senate-cr-2027.md, "Renumbered agencies and the government
  corporations' annexes"; docs/bicam-2027.md, "Senate annex lines".
- Inserted blocks (2026-12-28, Jason: bicam-only insertions found in the third reading's Annex A): Annex A prints an
  inserted project's amount on the project, its region and its office; `parse_annex_a.py` `nest_inserted` makes it one
  line (the levels above are `subtotal`s with the name in the row's context), puts the numeral on a department heading
  printed without one (DOT, p. 189), and ends an instruction at a capitals line; `map_annex_a.py` `MISPRINTS` corrects
  two rows (DepEd RO-X PS printed as MOOE, NPC CO). Bicam: `build_bicam.py` nests such lines project → region → office
  (`PLACE_HEAD`, `PLACE_SECTION`) and matches a misspelt agency at ratio 0.95; `senate-ids-2027.json` keeps every
  published id (544 more); `relink-2027.json` `senate_annex` 22 lines (18 added: DOTr airports, CHED, NICA, DOLE, DOT,
  BFP, MSU, BJMP, NPC). The place patterns in `build_leaderboard.py`, `build_report.py`, `build_insertions.py` take any
  case (the Senate's headings are capitals). The Senate build for `r3` lives on /data and is rebuilt in place. Docs:
  docs/senate-cr-2027.md, "Inserted blocks"; docs/bicam-2027.md, "Senate inserted blocks".
- DepEd's Annex A-2.a schools (2026-12-28, Jason: "Can we check the High school MOOEs?"): the ten report-only DepEd
  school lines (₱4.587M) are the Senate's non-implementing-unit schools; Annex A prints them as division office MOOE
  increases, which have no House line in our data (a division office is its Volume I-B schools). `build_bicam.py`
  `place_deped_niu` places Annex A-2.a's schools (`annex_deped_niu.json`) under their divisions, checked against Annex A's
  increases; `relink-2027.json` `senate_annex` 32 (10 added); `report-2027/pages.py` moves a relinked line's page to the
  Senate id. Senate parse: `parse_annex_a.py` joins a bracketed name that wraps below its amounts (Sta. Fe NHS, −₱1.653M);
  `map_annex_a.py` reads an object row that is a one-class House line as that class (Sta. Fe, LRTA and PNR GMS ∓₱40M).
  DepEd's, LRTA's and PNR's rest lines are gone. Docs: docs/senate-cr-2027.md, "Wrapped and unlabelled rows";
  docs/bicam-2027.md, "DepEd's Annex A-2.a schools".
- HFEP per facility and component (2026-12-28, a colleague's table of the bicam-only health facilities): the Senate's
  HFEP rows are read per facility, component and category. `map_hfep.py` matches by region via `regions.canon_region`
  (NCR, CAR, BARMM, NIR, MIMAROPA and CALABARZON never matched "similar" before), spells out Sta./Sto./RHU/SHC/BHS, drops
  ", <province>", needs the same category (2.a LGU vs 3.a DOH, 7.g other facilities) and has `SAME_FACILITY` hand pairs;
  `build_versions.py` pins the published HFEP row order (`hfep-row-order-2027.json`: ids are positional), folds rows it
  no longer adds (`status` `folded`, skipped by `build_site.py`) and appends new ones; `pairs.py` restores an NEP HFEP
  row at ratio ≥ 95 (Tagbuelan/Tabuelan); `build_compare.py` pairs HFEP insertions by component too. Bicam:
  `gaa-2027.json` report-only HFEP lines carry `program`/`pap` (2 added: Montevista infra ₱25M, Ospital ng Maynila
  equipment ₱30M), `relink-2027.json` `senate_annex` 34 (NW Cagayan District, Eversley halfway house),
  `final-2027.json` per component, `report-2027/pages.py` `PAGE_DROP`/`PAGE_FIX`, `build_report.py` refreshes HFEP items
  from the program page (so `build_insertions.py` doesn't subtract HFEP `senate_annex` relinks). Bicam-only HFEP 4,
  ₱325M (was ₱310M); totals unchanged. Docs: docs/senate-cr-2027.md, "Health facilities per facility and component";
  docs/bicam-2027.md, "HFEP per component".
- **DPWH:** 3,479 projects cut to zero (−₱99.30B), 13 foreign-assisted raised (+₱33.10B), 5,182 renamed.
- Our House data's Taysan, Batangas MPB row is two printed lines (₱15M + ₱10M); the doc has the details.
- **Primary nav** (Jason, 2026-11-25: "NEP 2027, House Bill 2027, Senate CR 2027 (let's now make the senate link
  public)"; 2026-11-21: budget hearings under House): the tabs read NEP 2027, House Bill 2027, Senate 2027 ("Senate CR 2027" until the versions, 2026-12-09),
  GAA 2000–2026 (full names in each tab's `title`), then Citizen Reports and Learn (`SiteHeader.tsx`, tab and drawer).
  The Senate tab is public (its hide switch, `SHOW_SENATE_TAB`, is gone). Budget hearings (`/hearings`) are not in the
  primary nav: "Hearings" in the House bill sub-nav (`TAIL_LINKS`, `HgabBits.tsx`), the hearings pages use
  `HgabHeader`, and House Bill 2027 is the active tab there.
- **The section** (PR #106 follow-up, branch `senate-cr-2027`): `/senate/2027` with its own primary tab
  ("Senate"): overview, line by line, the four programs project by project, provisions, sources,
  methodology. It reads `data/senate/2027/` from R2 `senate/2027/` (`npm run upload:senate`; upload before
  the merge). The House pages gained a Senate column (explorer, project tables) and a Senate box on project
  pages. `budget-stage.ts` now has the Senate as current (the House bill's month is not known: "Approved").
  "Under citizen review" banner until `SENATE_UNDER_REVIEW` is set false.
  The DPWH project list shows five filters: four of the reviewer's (`FilterBar` `only=`, `ReviewFilterBar.tsx`,
  shared with `HgabReview.tsx`) and Changes (Senate status + Inserted), and a Review button per project
  (2026-11-21). No "Changes" view: `?view=changes` redirects to the list.
  Dataset: `/senate/2027/data` and `data/senate/2027/downloads/` (`build_downloads.py`, last step of
  `build:senate-cr`): CSV + Parquet, README, manifest, SHA256SUMS.txt, ZIP and 38 checks (26 on the report's
  printed totals and arithmetic, where a failure stops the build; 12 on page links, reported). Sub-nav: Overview, Line by line, the four programs, Provisions, About.
  Districts `/senate/2027/districts` and `/districts/:id` (2026-11-23, branch `senate-districts`): the House district cards, list, sidebar and district-page layout themselves (`DistrictSiteContext` in `src/lib/district-site.ts`; `SenateDistrictsProvider` sets the Senate's addresses, 2027 tab and figures; no provider = the House bill's, unchanged) over the House index plus `senate/2027/districts.json` (`build_districts.py`, last step of `build:senate-cr`; every office's House figure checked against `districts.json`); the leaderboards now link places to them. Docs: `docs/senate-cr-2027.md`, "Districts".
  Leaderboards `/senate/2027/leaderboard` (2026-11-21): 18 boards on the House leaderboards' office groups and people
  (`build_leaderboard.py`, `SenateLeaderboard.tsx`, `src/lib/senate-leaderboard.ts`); the House board pieces take
  their boards and address from `LeaderboardSiteContext`. Share images per board (2026-11-25): the House renderer,
  with each Senate board's `share` block (`BoardShare`: source, link, note, disclaimer, file prefix), and its `stages`
  block (`BoardStages`): every row's NEP → House → Senate amounts under it (regions: three columns). Colours by
  `BoardDef.tone`: what the Senate removed or cut red, what it added green, the Senate amount red/green against the
  House bill's on images, tiles and tables.
  Executive report `/senate/2027/report/*` (2026-11-21, in the review report's shell, eleven pages; Documents 2026-11-27: the House report's
  document tally, 5 of 5 to 0 of 5, with Senate budget and removals per row): **unlinked on purpose** (no menu, no sitemap, noindex) until
  Jason says; figures from `report.json` (`build_report.py`, from the dataset). Docs: "Executive report (unlinked)".

### Bicam (`/bicam/2027`, started 2026-12-11 as "Live Bicam")

The bicameral conference line by line, live: every line of the bill and every project of the four project annexes (DPWH,
FMR, NIA, HFEP) in any version, NEP / House / Senate / Bicam, in the bill's hierarchy, navigated like the
documents (General Summary, Volume I-A, I-B, the annexes, the log). Two views of one component
(`src/components/BicamApp.tsx`): the **public** `/bicam/2027` ("Bicam", the top tab after Overview; read only, no
encoder names or notes) and the **editor** `/bicam/2027/editor` (no site header, Clerk sign-in gate in
`src/pages/BicamEditor.tsx`, an input per amount with House / Senate apply buttons and an Approve checkbox; amounts start at the House bill's; unlinked, noindex). **The public sees only approved amounts**; the rest read —. Every edit is an entry in an append-only D1 log
(`bicam_log`, `scripts/bicam/bicam-schema.sql`); editors are reviewer sign-ins listed in `bicam_editors`; pages poll
the log (public reads edge-cached 5 s). Static data `npm run build:bicam` → R2 `bicam/2027/` (`upload:bicam`). API:
`src/worker/bicam.ts`; public API `/api/v1/bicam/2027` (+ 3 MCP tools) in `src/worker/bicam-api.ts`. Docs: `docs/bicam-2027.md` (placement, reconciling lines, setup). **Not yet itemized lines** (2026-12-14, DPWH): matrix rows the conference gives only as totals get one `u:` line each (`scripts/bicam/unitemized-2027.json`, added by `scripts/bicam/add_unitemized.py` after the build) carrying the row's total less its heading's lines, until the conference's project list is out.
**Since 2026-12-15 the conference is done** and its committee report pending: the tab is "Bicam" (no dot), the stages mark
Bicameral done and Ratification current, and the landing page, the NEP overview and the Bicam page carry a notice that
we're waiting for the report while the team reconciles the conference's work (`docs/bicam-2027.md`, "The conference is
done"). When the report is out, rewrite those three notices and move `current` in `src/lib/budget-stage.ts`.
**Ratified 2026-12-23** (Jason: "it has been ratified just today"): the House and the Senate ratified the committee
report the day it came out. `budget-stage.ts` marks Ratification done and a new **Signing** stage current (the President
signs and may veto items; `.hgab-timeline-track` has 8 columns); the landing and NEP notices say "Congress has ratified
the 2027 budget. It goes to the President to sign."; the Bicam disclaimer, Overview, Browser note, API `meta.notice`,
MCP and OpenAPI say it was ratified on 23 December. When the President signs it, mark Signing done, make the GAA stage
current (or done) and rewrite those notices.
**Since 2026-12-23 every amount follows the committee report** (the GAA as enrolled, "BICAM Report (H.B. No. 10858)"):
55,917 log entries signed by an admin (backup of the log first, `/data/bicam-report-2027/backup/`), every item approved,
all 43 departments equal to the report's General Summary (₱4,606,066,495,000). Lines, projects and agencies only the
report has come from `scripts/bicam/gaa-2027.json` via `scripts/bicam/add_gaa.py` (`o: "gaa"`, "Bicam report only"),
which also gives DepEd's shared school-list ids their own. How the report was read and matched, the corrections and the
change report: `docs/bicam-2027.md`, "The committee report"; the matching scripts are in `scripts/bicam/report-2027/`
(they read `/data/bicam-report-2027/`). Ratification stays current until the R.A. number is out.
**Executive report** `/bicam/2027/report/*` (2026-12-23; public since 2026-12-29: linked to and from the House bill's project red-flag report, in the sitemap, not in a menu; stamp = report.json's build time, "Changes to this report" at the foot), in the Senate report's
shell: `src/pages/BicamReport.tsx`, figures from `bicam/2027/report.json` (`scripts/bicam/report-2027/build_report.py`;
activities rather than lines for "whose amount" and the largest changes; "Insertions and put backs" page, 2026-12-23: House
and Senate insertions and the 3,609 projects the Senate removed that the report puts back; all 9,843 such projects in one
list with the reviewer's dropdowns and a totals strip, from `report-insertions.json`). Docs: `docs/bicam-2027.md`, "Executive report".
**Static since 2026-12-23** (Jason: "it can now be hardcoded the same way with our house, senate, versions"): the bicam
amount is `b` in the static data (`scripts/bicam/final-2027.json` frozen from the log by `freeze_final.py`, written by
`add_final.py`, the last step of `run.sh`); `BICAM_FINAL` in `src/lib/bicam.ts` makes the page, the API and MCP read it
(no polling), the editor show "final" and the Worker refuse writes (410). `bicam_log` is history only (`/changes`).
Readers (page, API, MCP) see **changed / unchanged** against the House bill (4,556 / 66,823), not decided / carried
over (those words stay for the encoders' log and the editor). Projects carry a second label after the Senate's, what the bicam
did (`bicamMove`: "Put back in the bicam" for a project the Senate removed that the report has, and so on), filterable
on the annex pages (one multiple-choice "Bicam label" dropdown, the reviewer's, URL `mv=a,b`; filtered results add up in a
totals strip) and in the API (`bicam_move`); docs: `docs/bicam-2027.md`, "Labels". Every line and project matched to the
report links to its page in the report PDFs (`gp`, R2 `bicam/2027/pdf/`, from `scripts/bicam/report-pages-2027.json`
via add_pages.py; docs: "The bicam report's pages"). Corrections go in final-2027.json. Upload the data before deploying code. Docs: `docs/bicam-2027.md`, "Static since 2026-12-23".
**Section menu** (2026-12-23, Jason: "Under bicam we now need a subnav to have our pages similar to the Senate"):
`BicamHeader` (`src/components/BicamBits.tsx`, the Senate's `SenateHeader` shape) on every bicam page: Overview
(`/bicam/2027/overview`, `src/pages/BicamOverview.tsx`: the bicam report as the budget, with the NEP, House bill and
Senate beside each figure; "Compare with" NEP / House bill / Senate, `vs=`, NEP by default), Browser (BicamApp at `/bicam/2027`, `/d/*`, `/approved`, `/changes`),
the Browser is a dropdown (`BICAM_BROWSER`: General Summary, Volume I-A / I-B = `/bicam/2027#vol-ia` / `#vol-ib`, the four
annex pages, `/approved`; links only, no pages of their own), DPWH / Farm to Market / Health / Irrigation (`/bicam/2027/{dpwh,fmr,hfep,nia}`, `BicamProgram.tsx`, the Senate program
pages' shape: an Overview of totals, labels, regions, program lines and offices, and a DuckDB project list over
`programs/<program>/projects.parquet` from `scripts/bicam/build_programs.py`, the last step of `run.sh`), Foreign-assisted (`/bicam/2027/foreign-assisted`,
`BicamFap.tsx`), About (`/sources`, `/methodology`, `/data`, `BicamAbout.tsx`). Paths and the report's PDFs (with SHA-256)
in `src/lib/bicam-section.ts`; the Overview and Foreign-assisted read `report.json` (its `foreign_assisted.projects`, every
line). The Bicam tab and the Bicameral stage open the Overview. The public Browser has no title row or "Report out"
notice any more (Jason: "remove the bicam browser header and "report out" notice to save space"). Insertions, then Double
Entries, are in the menu after Foreign-assisted (below; Jason, 2026-12-27: "Put the link after foreign-assisted projects";
2026-12-24: "Move the double entries after foreign assisted"); Red Flags and
Provisions join it when their bicam data is built (no provisions data yet). Docs:
`docs/bicam-2027.md`, "Section menu".
**Double Entries** (2026-12-23, Jason: "Let's add the duplicates page like the one we have in the senate but make one for
the bicam"; menu item after Foreign-assisted since 2026-12-24, after the Browser before): `/bicam/2027/double-appropriations` (`src/pages/BicamDouble.tsx`,
`src/lib/bicam-double.ts`, `src/bicam-double.css` over `senate-double.css`). `scripts/bicam/build_double.py` (last step of
`run.sh`) follows the Senate page's 116 pairs (`senate/2027/compare/double-appropriations.json`) into the bicam DPWH
parquet (Senate insertions: `senate-r3-dpwh-N` there is `senate-r2-dpwh-N` here) and adds the pairs that became double in
the report (`scripts/bicam/double-2027.json`: 9, found by `scripts/bicam/find_double.py`, the Senate finder's strict tier,
and hand-checked; 5 of them the report words as different works = `named_apart`, "Worded apart", not counted). It reads
the report PDF (pdftotext; `BICAM_REPORT_PDF`, `/data/bicam-report-2027/src/gaa-vol-1c.pdf`, else R2) and finds every
funded line's printed line (amount on its page ±1, three in four distinctive words, or coordinates within 2 m; one printed
line per project; stops on a miss), giving `bicam_page` (PDF) and `bicam_title`; the report prints DPWH pages 6 lower than
the PDF (checked on every page). The three merged House rows (pairs 30, 42, 43) are split by hand in the config. Status in
the bicam: still / redoubled ("Double again") / bicam_new / named_apart / bicam_cut_one / bicam_merged / bicam_cut_all, else
the Senate page's result. Output `bicam/2027/double-appropriations.{json,csv}`: 55 of 125 pairs double in the bicam
(₱2.86B; Senate version 33), 30 of them pairs the Senate had fixed, each cut line put back at its House amount.
**Insertions** (2026-12-27, Jason: "Create a dedicated bicam insertions page not just for DPWH but all the other annexes as
well (just add tabs to separate them)", then "Can we also include insertions not just in the bicam but also was made in the
house and senate? We need to know where it originated. So basically a filter for house, senate, bicam against the NEP"; menu
item after Foreign-assisted): `/bicam/2027/insertions` (`src/pages/BicamInsertions.tsx`, `src/lib/bicam-insertions.ts`,
`src/bicam-insertions.css`). An insertion is a project of the four lists, or a department line, with no NEP amount that a
later version funds; it counts once, under the first version with an amount (`from`: House bill, else Senate, else bicam
report), with what became of it (`status`: kept, restored = a House insertion the Senate removed and the report funds,
dropped). Tabs by `?view=` (Overview: where they came from, by list, by region, the 15 largest, "Not counted here"; DPWH,
Farm-to-market roads, Irrigation (NIA), Health facilities, Other lines); origin filter `?from=house|senate|bicam`; each tab
has an "in the bicam report / not / every" select. A new expense class on a line the NEP funds (Davao RMC's CO) is not an
insertion (`not_counted.new_class`, 141 lines, 2026-12-28). In the report: 9,522, ₱331.94B (House 6,879 ₱210.17B, 3,269 of them
restored; Senate 2,059 ₱102.30B; bicam 584 ₱19.48B); left out: House 361, Senate 157 (9,521, Senate 2,058, bicam
₱19.46B, left out 161 before the HFEP per-component fix of 2026-12-28; 9,654, ₱343.98B, Senate 2,162,
bicam 585, left out 169 before that rule; Senate 2,152, bicam 595 before
the DepEd schools fix of 2026-12-28; Senate 2,134, bicam 613, left out
202 before the inserted blocks fix of 2026-12-28; when first published: 9,655, Senate
2,125, bicam 633, left out 371 and 208; see the Senate annex lines below and docs/bicam-2027.md, "Fuzzy re-check of the
report-only DPWH projects": 16 more relinks on 2026-12-27, `office` for a line the report prints under another office;
`build_districts.py` `place` also places a House bill project its cards hold back at its title's district when that
`office` serves it, e.g. Guimbal in Iloilo 1st).
The four lists: House 6,971 (= report.json), Senate 1,541 (NEP-less), bicam 584. `scripts/bicam/build_insertions.py` (in `run.sh` before
`verify_bicam.py`) writes `bicam/2027/insertions.{json,csv}` (rows with a string table, `strs`/`str_cols`, ~2.1 MB, ~400 KB
gzipped). It stops unless: each list's bicam rows = `summary.json` `parts.new`; its House rows = `report.json`
`insertions.house.all` (and `.removed` for the dropped ones); its Senate rows plus the Senate's restorations of NEP projects
= `insertions.senate.all`; bicam rows = `new_items` (by department for the other lines). One known lag: report.json still
gives Taysan's ₱10M (`house-reading:12949`) to the NEP line `stage:17422` (it predates the 2026-12-24 correction), so the
DPWH House check allows exactly ₱10M (`REPORT_JSON_LAG`). Other lines: `d/*.json` `x` lines with `o` house/senate/gaa; a
Senate line in a node of its own (`k: senate`) takes its name, office and region from its label, not its position. Not
counted: unprogrammed appropriations (NEP data doesn't itemize them), `r:` "Rest of the Senate's change", `u:`, the
Senate's (109) and the bicam's (41, `put_back_nep`) restorations of NEP projects, and `new_amount` (the DPWH page's "New",
102). Readers took the 102 for the bicam's insertions (2026-12-27); the page says why it isn't. Carousel (2026-12-27, in
review, not in the gallery or on R2): `npm run build:bicam-poster-insertions` renders slides 2–5 of a planned nine (House,
Senate, bicam: count and amount by list; the summary, lists × versions) on BetterGov blue, 1080×1350 at 2×, into
`data/bicam/campaign/` (outside `upload:bicam`), from `insertions.json`. The build stops if the rows disagree with the
file's tallies, the disclaimer runs into the 60 px bottom margin, or the title, the line under it or the address wraps.
Still to draw: cover, by region, restored, left out, how to read it. Publish only after the page is live. Docs:
`docs/bicam-2027.md`, "Insertions". The overview's By list table starts from the NEP, the baseline (2026-12-28): each
list's whole budget and projects with an amount in the NEP and the report, and how many changed (`tabs[].whole`,
`whole.{lists,all}`; the other lines are the rest of the programmed budget, ₱4,494.08B in all four versions, counted by
printed line, checked to the peso), and its lede says what the NEP's own projects lose (₱217.71B across the four lists). The bicam overview's "From the NEP to the bicam report" shows each list's
projects with an amount in each version (`report.json` `programs.<key>.count`, `foreign_assisted.count`, counted on the
program pages' lists), and Total/Programmed/Unprogrammed show projects and printed lines (`report.json` `counts`, also the
insertions page's: a line is a tree `x` outside DPWH's `pj: 1` section, not `x.pj` project carriers or `r:`/`u:` rows;
the NEP's five unprogrammed lines are the ones Volume III prints, p. 966).
**Quality checks** (2026-12-24, Jason: "For the Bicam, we are missing our quality checks, sample and total checks like what
we used to do before"): `scripts/bicam/verify_bicam.py` (last step of `run.sh`; fails the build on a total or consistency
check) reads the report's PDFs again (pdftotext; `--src`, `BICAM_REPORT_SRC`, `/data/bicam-report-2027/src`, else R2; text
cached in `/tmp/bicam-verify/`) and checks the built files: PDF SHA-256s against `BICAM_DOCS`; the General Summary's own
sums (449 rows; departments by Roman numeral in sequence, agencies A.–Z., AA.–AD.) and every department and agency of ours
against it, bicam and House columns; DPWH OPERATIONS and each printed program (each project's printed lines placed by page
and line), FMR's total, HFEP's GRAND TOTAL, NIA's sub-programs; every page link (amount on its page; a `relink-2027.json`
`printed` entry's `lines` each on theirs); seeded samples both ways (`--seed 2027 --sample 1000`; the reverse draw skips
headings that print a total, and Volume I-C p. 402, printed twice over itself); the files against each other. Shown, not
counted at first: the DPWH page's "By program line" grouping vs the printed programs, each row's difference broken down
into its projects (`why`; Jason: "The differing numbers should have an explanation per line"). Then (Jason: "Why can't we
correct it?") `scripts/bicam/dpwh_sections.py` groups DPWH projects by the heading the report prints them under (five
programs, Locally-Funded, Foreign-Assisted; the build stops unless each equals its printed total), used by
`build_programs.py` (`program`) and `build_report.py` (`dpwh.programs`); those 7 rows now count: 1,000/1,000. Since 2026-12-28 the department page's DPWH section (`d/department-of-public-works-and-highways.json`, also
`/bicam/2027/annex/dpwh`) follows the report's headings too (Jason, on MPB reading ₱83.55B against the report's ₱98.71B):
`scripts/bicam/regroup_dpwh.py` (run.sh, after `build_programs.py`; the DPWH list keeps the House/Senate `pap`) rebuilds
it as program → activity → region → office from `scripts/bicam/report-headings-2027.json` (generated by
`report-2027/headings.py` from the parsed Volume I-C), Central Office under National Capital Region, and stops the build
unless each program equals Volume I-C's total and each activity, region and office equals Volume I-B's (pp. 133–212).
Olutanga's ₱35M road follows Volume I-B (Region IX; Volume I-C prints it under Region XI). Details: docs/bicam-2027.md,
"DPWH department page under the report's headings". Writes
`checks.json`/`checks.csv` (+ `page-misses.csv`, `sample-misses.csv`), shown on `/bicam/2027/data#checks`
(`src/lib/bicam-checks.ts`, `Checks()` in `BicamAbout.tsx`). First run found and fixed: `report-2027/pages.py` matched lines
by heading path without the agency (16 Senate lines linked another agency's page, 17 unfunded lines had a stray page; now
keyed by agency, with hand fixes in `PAGE_FIX`), and DPWH `house-reading:3781` named "Oriental" from the Senate 2R/3R parse
(`relink-2027.json` `titles`, applied by `add_pages.py`; the Senate 2R/3R data still has it). 371 funded lines (₱20.4B,
mostly Senate SUC lines) have no page link yet. Docs: `docs/bicam-2027.md`, "Quality checks".
**Leaderboards** (2026-12-23, after Browser in the menu): `/bicam/2027/leaderboard[/:board]` (`src/pages/BicamLeaderboard.tsx`,
boards in `src/lib/bicam-leaderboard.ts`, the Senate leaderboards' shape and the House board pieces), 30 boards: regions
(change, restored from House, left out), DPWH offices as the House leaderboard groups them (biggest budgets, increases, cuts, restored
amount and count, left out, Senate-added kept, new in the report, House-added kept, over the NEP), legislative districts
(8 boards over `placed_entries`, the Legislative Districts list's placed projects via `build_districts.place`, checked
against `districts.json`; `entrySet: 'placed'`, no office or tier on their rows), whole bill (departments,
agencies, budget items = lines added up across places, outside DPWH). Data `leaderboard.json` from
`scripts/bicam/build_leaderboard.py` (last step of `run.sh`; ties entries + Central/regional offices to the program and the
program to `report.json`). Share images print NEP → House → Senate → Bicam (`StageAmounts.bicam`, optional; region images
drop the NEP column when the bars get too thin). Titles short and plain, kicker "Bicam report" (Jason: "I want titles
simplified"). Office rows link to the bicam district pages (until 2026-12-23 districts: the DPWH project list filtered by
office; `office=` takes several, `|`-joined).
Restored and left out (2026-12-24, Jason: "Let's change "put back" to "restored from house" if it was restored from
house", and left out is "cut by Senate from House, not restored in Bicam"): reader copy says "restored from House"
(`put_back`, House bill projects only) and "restored from NEP" (`nep_put_back`, apart from `put_back` since then); "left
out" is `stays_removed` only, and House bill projects the Senate kept that the bicam removes are `bicam_removed` ("removed
in the bicam": a status in `districts.json`, `bicam_removed_*` in both files, its own district board). Data keys and API
enums keep `put_back`. District boards' titles say "legislative district" (Jason's list). Every DEO and region board
ranks DEO + its districts' Central Office projects (`entries[].central`, the placed `slot == 'central'` rows of the
districts the group serves; `regions[].central`; Jason: "add a subtext per line to include deo and central then the big
number is the total", then "We have bicam leaderboards that still use deo numbers without central office"), and every
row shows "DEO ₱… + Central ₱…" under its amount (`parts()` in `bicam-leaderboard.ts`; regions: `BoardDef.regionDetail`).
A placed (legislative district) entry's `bicam` already holds both; its `central` block is the Central Office part.
Senate-inserted, report-only and districts-added stay DEO only (Central Office projects not in the House bill are placed
nowhere). Bicam share images: a short disclaimer, one line on DEO/Central, a short source and `BoardShare.compact` (footer
type 3px smaller; Jason: "make the disclaimer smaller still and make things more compact"); the page keeps every note.
**Districts** (2026-12-23, after Leaderboards, a menu of Overview / District Engineering Offices / Legislative Districts):
`/bicam/2027/districts` and `/districts/:id` (`src/pages/BicamDistricts.tsx`, `BicamDistrict.tsx`, data and words in
`src/lib/bicam-districts.ts`), the House district cards, list, sidebar and page layout through `DistrictSiteContext`, as
the Senate's (`BicamDistrictsProvider` in `src/components/BicamDistrictBits.tsx`: card tab "2027: House bill vs Bicam",
History's fourth figure "2027 Bicam", sorts and sidebar by the bicam amount). Data `districts.json` from
`scripts/bicam/build_districts.py` (in `run.sh` before the leaderboards; reads the House index, the Senate's current
version and the bicam DPWH parquet; checks each office's House figure against the index, the off-card split, and the
program against `report.json`). Each office: House bill / Senate / Bicam, status against the House bill (unchanged, put
back, raised, reduced, left out; Senate-added kept, new in the bicam, NEP put back, Senate-added dropped), House
insertions kept, its 8 largest put back / left out / new (linking Browser rows). District pages link the House bill's
and the Senate's page for the same district. Both lists have the House list's layout (sidebar, controls, then "Show as:
Cards · Table", `layout=table`, `src/components/BicamDistrictLists.tsx`); table rows show each representative's face; a
card's statuses are one compact table (`StatusTable`). The Legislative list holds the bicam report's projects: House bill
projects where the House bill's cards place them, the projects the House bill doesn't have by their office when it serves
only one district (shared and Central Office ones are `not_placed`); it splits each district as the House bill's cards
do (own district, another district office, Central Office; how placed), checked against the House split
(`placed[*].by_office`, `by_basis`), and a lone office's district matches the office's bicam amount less what the House
places elsewhere.
**Reworded and split report lines** (2026-12-23): 51 Volume I-C lines (₱2.86B) the report matching left as report-only
are a NEP / House / Senate project printed in other words or split; `scripts/bicam/relink-2027.json` (hand-checked
against the PDF) folds each into its project in `add_gaa.py` → `add_final.py` → `add_pages.py` (`gt`, `gs`) →
`build_programs.py` (`report_title`, `report_lines`) → `build_report.py`; DPWH report-only 527 → 476. Lines the GAA
prints twice stay as printed. **Corrections** (2026-12-24): `gen_new_lines.py` had added 1 to pages already 1-based, so
every report-only item and relinked line opened the next page; fixed in it and both configs, `add_gaa.py` now rewrites
`gp` each run, and `add_pages.py` takes a report-only item's page, else `report-pages-2027.json`, else the relinked line's.
Banga Pantar's second line relinked (`gaa:3e0825a21d` → `house-reading:15005`); Taysan's ₱10M moved from `stage:17422`
(NEP-only again) to `house-reading:12949` by taking both out of `final-2027.json` (`relink-2027.json` `printed` → `gs: 2`).
Report-only 476 → 475. Docs: `docs/bicam-2027.md`, "Corrections (2026-12-24)".
Docs: `docs/bicam-2027.md`, "Leaderboards", "Reworded and split report lines".

### Citizen Reports (`/citizen-reports`, #53)

Cards for budget analyses on other sites, with screenshots (`npm run build:citizen-reports`). The list is in `src/lib/citizen-reports.ts`. Bylines name only people the site names publicly.

### Indicators (`/indicators`, PR #75, under review)

PSA statistics for the 87 areas PSA publishes poverty for (provinces with their cities, the four Metro Manila districts), beside the budget. Docs: `docs/indicators.md`; the exploratory analysis it grew from is in `docs/budget-vs-statistics.md`.

- **Pages:**
  - `/indicators`: 24 indicators in 7 themes, plus a table of all 87 areas.
  - `/indicators/:id`: map, ranking, a chart against any other indicator, and the indicator beside the budget by region.
  - `/indicators/places/:area`: one area against the Philippines.
  - `/indicators/budget-by-region`: any indicator beside the budget assigned to each region, for the 2027 NEP, the 2027 House bill or the 2026 GAA, and any department.
- **Data:** `npm run fetch:psa` (statistics.bettergov.ph) → `npm run build:indicators` → `npm run verify:indicators` (571 checks, including the multi-purpose buildings per person below). Output goes to `data/indicators/` → R2 `indicators/`. **Upload `indicators/` (`build:indicators -- --upload`) before the merge that ships the pages.**
- **A region's budget:**
  - It is the budget DBM codes to the region: the region of the office that manages it.
  - Central offices that DBM codes to NCR and nationwide items (NTA, debt service) are listed as their own rows, so every peso shows.
  - BARMM's block grant counts in BARMM.
  - The House bill is the NEP plus the House's changes, placed by the region the bill prints for each line. Raised = cut = ₱219,772,824,000.
- **Source issues found:**
  - PSA's 2024 census age table is inconsistent for ages 80+ in Bicol, X and XI. PSA's own API returns the same figures; the 60+ shares are left out there.
  - BIR collections by province can't be used: they are reported by revenue district.
  - PSA's NTA table is in pesos, though titled "million".
- **"New · under review" notice:** `INDICATORS_UNDER_REVIEW` in `src/lib/indicators.ts`. Lift it only when the maintainer says the review is done.
- **Nav:** not in the primary nav since 2026-11-12 (Jason: "Hide the indicators from the main nav and put it under about"). It is the third item of the House bill sub-nav's About menu (`ABOUT_MENU` in `HgabBits.tsx`), after Sources and Methodology. The pages keep their URLs and stay in the sitemap.
- **Multi-purpose buildings per person** (`/gaa/multi-purpose/per-person`, "Per person" in the MPB menu): every MPB line, FY2015 GAA to the 2027 bicam report (budgets `bicam-2027` and `all-2015-2027-bicam` since 2026-12-27), against the population of its region, province, or city and municipality. It shows a map first, then bars or a town scatter and table, with "1 project for every N people" spelled out.
  - **Population by budget year:** PSA's 2015, 2020 and 2024 censuses, filled in between them; after 2024, the 2024 count, with no projection (`popInYear`, `peopleIn` in `src/lib/mpb-population.ts`). Budgets of several years (the combined and all-years options) are a yearly average, never a total over one year's population.
  - **Data:** `npm run build:mpb-population` → `mpb-years/population.json` (schema 2) and `population.csv`. **Upload both (`upload:hgab -- --only=mpb-years/population.json,mpb-years/population.csv --skip-verify`) before #75 merges.**
  - **Carousel:** `npm run build:hgab-poster-mpb-people` renders five slides in the dark NEP vs House bill figure style; the fifth, "Too many multi-purpose buildings?", compares MPBs with flood control and with school and health facilities. The slides are not yet in the campaign gallery or on R2.

### Schools directory data (`schools_*` in D1, started 2026-11-23)

- **Goal:** a directory of basic-education facilities for EDCOM2 and DepEd, built from the Classroom Shortages & Projects Data Pack. Planned on top of it: structured feedback on the facility list, public field reports confirming classroom shortages (like the project reviewer, but for schools), a map of classroom allocations against shortages, and links to the DPWH contract history and the GAA/House bill data.
- **Data (done):** `npm run build:schools-d1` normalises the workbook into 10 `schools_*` tables + the `schools_sbp_rollup_2026` view. They are loaded into **production D1 on 2026-11-23** (60,204 schools, 47,362 with 2023 shortages, 5,652 SBP 2026 projects). Contract, cleaning rules and caveats: `docs/schools-data.md`. Source files: `/data/schools-src/`. The build drops only `schools_*`, so **public reports must use another table prefix** and never be rebuilt.
- **Pages (preview, 2026-11-24):** `/schools` (map), `/schools/list`, `/schools/shortage` (shortage vs 2026 classrooms by region and division), `/schools/:id` (school + field report form), `/schools/about`. A "Schools" dropdown in the Infrastructure tabs since 2026-12-01 (`INFRA_TOPICS`; before that under GAA 2000–2026, Jason 2026-11-24: "in the GAA 2000-2026 sub link for now"), not a top-menu tab of its own; still noindex. The list's filters sit in a sidebar styled like the map's. API `src/worker/schools-api.ts`; field reports in `school_reports` / `school_report_revisions` (reviewer's Clerk accounts, append-only; **never drop**), in production D1 since 2026-11-24. Details: `docs/schools-data.md`.
- **Project history (2026-11-24):** `npm run build:schools-dpwh` links DPWH contracts (2016–2026) to schools by School ID or name in the province, labelling each link (`schools_dpwh_contracts`, `schools_dpwh_links`). 26,802 contracts are confidently linked to 16,985 schools. Shown on each school page and asked about in the report form. Loaded into production D1 2026-11-24, statement by statement through the D1 query API (no file-import outage). Details: `docs/schools-data.md`.
- **Overview (2026-11-24):** `/schools/overview` (first tab) reads the shortage against DepEd's Basic Education Facilities line (GAA 2020–2026, and the 2027 NEP and House bill as constants), the 2026 list, DPWH's school contracts by kind and by whose budget (DepEd BEFF vs DPWH's own), and PSA indicators by area (rank correlations). Endpoint `/api/schools/analysis`; cached answers are versioned with `SCHOOLS_API_VERSION`. Details: `docs/schools-data.md`.
- **EDCOM 2 reconciliation (2026-11-24):** `docs/schools-edcom2-reconciliation.md` maps EDCOM 2's Classroom Construction Dashboard terms, allocation-status table, sources, field notes and feedback form onto ours, with what to adopt and the questions for them. **Built 2026-11-24**: EDCOM 2's terms, levels (by Classroom Shortage Rate: Moderate ≤20%, Severe ≤50%, Extreme >50%), per-school status, shortage rate, excess and its funds, city/municipality view, distributions, sources, data note and the merged feedback form. Shortages are rounded per school everywhere.
- **Shortage-list schools (2026-11-24):** EDCOM 2's shortage sheet is the third input to `build:schools-d1`. 300 schools on DepEd's shortage list but not in the registry are in `schools` with `in_registry` = 0, so the totals match EDCOM 2's sheet exactly (165,364 classrooms short at 25,245 schools).
- **2027 proposals (2026-11-24):** FY 2027 DPWH lines (NEP and House bill) that name a school are matched like the contracts (`schools_2027_lines`, `schools_2027_links`). They are on the map (a "Projects" picker rings them), as a list filter and column, and on school pages.
- **Nov 21 SBP list + FY 2027 proposed LGU program (PR #125, contributor, 2026-12-01):** `scripts/schools/nov21-sbp-2026.sql` replaces the workbook's Aug 20 projects in `schools_sbp_projects_2026` (5,652 → **9,350** projects, 56,080 classrooms, ₱60.44B, adds PSIP IV) and adds 32 schools (`sector` = 'Not in SY 2025-26 school list'; 60,536 in all). `scripts/schools/proposed-2027.sql` creates `schools_sbp_proposed_2027` (545 / 2,032 classrooms / ₱7.112B) for `/schools/2027`. `nov21-meta.sql` records the sync in `schools_meta` (`rows`, `sbp_2026_sync`). **`build:schools-d1` appends `nov21-sbp-2026.sql` + `nov21-meta.sql` to its `d1-import.sql`**, so a rebuild keeps the 9,350; don't drop that step, or the site silently goes back to 5,652. The build doesn't touch `schools_sbp_proposed_2027`. Loaded into production D1 on 2026-12-01 through a staging table and a one-query swap (no `--file` outage), and into the D1 snapshot (since `budget-20261201-2`). Locally: `npm run db:schools-nov21` and `npm run db:schools-2027` after `d1:pull` (no longer needed once the snapshot has them).
- Branch `schools-directory`, worktree `~/.paseo/worktrees/241ehmra/schools` (its own `node_modules`), preview :5159. PR #114 merged 2026-11-24; 2027 projects, Review buttons and the review form as a modal in PR #116 (branch schools-2027-review).

### Outside this repo

- **Philippine Statistics Explorer:** [statistics.bettergov.ph](https://statistics.bettergov.ph), code in `~/projects/psa`. It mirrors 3,660+ PSA OpenSTAT tables, with REST and MCP. It feeds the Indicators section (PR #75, `docs/indicators.md`).
- **Transparency portal kit:** [bettergovph/transparency-portal](https://github.com/bettergovph/transparency-portal). A forkable FY2027 portal for an LGU or DEO, built over `/api/v1/hgab/2027`.
- **Hugging Face datasets** ([bettergovph](https://huggingface.co/bettergovph)): `gaa-2000-2026` and `house-budget-hearings-2027` have been live since 2026-11-07 (CC0). The publishing pipeline is in PR #74 (`scripts/hf/publish.py`, `docs/hf-datasets.md`). Still to do: `house-bill-2027` and `dpwh-contracts-2016-2026`.
- **Upstream and source projects:**
  - the csiiiv FY2027 workbench (DPWH-NEP-HB-2027-ANALYSIS)
  - `api.dpwh.bettergov.ph` (our proxy of the DPWH transparency API, repo bettergovph/api.dpwh)
  - Dynasties (`~/projects/dynasty`, dynasties.bettergov.ph; party and election data and the province outlines)
  - bills.juris.ph (House members)

## In progress (snapshot 2026-11-08)

Re-check before relying on any of this: `gh pr list`, plus `git worktree list` and `git status` in each worktree.

**Open PRs:**
- #75: the Indicators section, budget by region, and multi-purpose buildings per person (`docs/indicators.md`); `indicators/` and `mpb-years/population.{json,csv}` not yet on R2
- #74: GAA FY2000–2026 pipeline + Hugging Face publishing
- #72: foreign-assisted poster
- #27: link-preview images for every House bill page (cards already on R2)
- #25: "Insertions ranked" poster
- #4: repo scaffolding (CI, contributing guide, llms.txt)

**Uncommitted work in worktrees on the dev VM:**

| Work | Where | State |
|---|---|---|
| Indicators section + MPB per person | PR #75 (branch `budget-vs-statistics`, worktree `/tmp/wt-stats-psa`, preview :5139) | Committed and pushed 2026-11-12; under review; `indicators/` and `mpb-years/population.{json,csv}` need R2 uploads before merge |
| Party members page (`/hgab/2027/parties/members`) | worktree `ordinary-hyena`, `src/pages/HgabPartyMembers.tsx` + party builder edits | Built; data already on R2; needs its own branch from main + PR |
| Poster builders: line by line, parties, receipts, reviewer | `ordinary-hyena`, untracked `scripts/build-hgab-poster-*.ts` | Posters published; scripts never committed |
| MPB and flood control tables by DEO (`office-matrix.ts`) | worktree `mpb-nep-house`, branch `hgab-deo-tables` | Built; needs a `flood-compare/summary.json` upload + PR |
| Shared-office cards showing each district's own amount | worktree `placements`, branch `hgab-shared-amounts` | Built; awaiting a PR decision |
| Disclaimer, Terms of Service and the first-visit agreement | #78 merged 2026-11-08. Follow-up branch `site-terms-pbc` (worktree `/tmp/wt-terms`, preview :5142): PBC as a party, footer credit, models, repo URL | PR open; the licence choice and a lawyer's read are still open |
| "Publish the documents" and "We demand answers" poster builders | worktree `hgab-programs`, untracked | The first is published; the second is not approved |
| Districts 2027 NEP correction + As of + change log | worktree `headline-basis`, branch `hgab-district-headline-basis` (preview :5140) | Committed, not pushed; needs a PR |
| Documents per project + project reviewer (`build:hgab-documents`, `/hgab/2027/review`) | worktree `/tmp/wt-hgab-docs`, branch `hgab-review-docs`, preview :5144 | PR #82 open 2026-11-12; `documents/` on R2; Clerk sign-in + D1 submissions added 2026-11-13 (production secret, build variable and remote tables not set up yet); open: nav link |
| "Multi-purpose buildings or classrooms?" page + poster (`/gaa/multi-purpose/documents`) | worktree `mpb-documents`, branch `hgab-mpb-documents`, preview :5147 | PR #95 MERGED 2026-11-15 (data, paper posters and og image on R2); Taglish street posters on R2 2026-11-15; reviewer either-id links + documents on DPWH project pages + Taglish poster script in branch `hgab-record-documents` |
| Senate Committee Report: parse + map, then the `/senate/2027` section | worktree `senate-cr`, branch `senate-cr-2027`, PR #106, preview :5155 | Data in `data/senate-cr/2027/` and `data/senate/2027/` (not on R2 yet); source PDFs in `/data/senate-cr-2027/raw`; awaiting review before upload + merge |
| Senate committee report on every MPB page | worktree `mpb-senate`, branch `hgab-mpb-senate`, preview :5156 | PR #112 open (2026-11-23); `senate.{json,csv}`, `mpb-documents/`, `history.{json,csv}` on R2; upload `mpb-years/population.{json,csv}` right after the merge |
| Senate district pages (`/senate/2027/districts`) | worktree `senate-districts`, branch `senate-districts`, preview :5157 | PR #113 open (2026-11-23); `senate/2027/districts.json` on R2; upload `leaderboard.json` (new links) right after the merge |
| GAA history scripts (`scripts/gaa-history/`, `docs/gaa-history.md`) | main checkout `~/projects/ai-reports`, untracked | Committed in PR #74 |
| DPWH contract links from FY2016 (contractor pages, multi-purpose map) | worktree `/tmp/wt-dpwh-2016`, branch `dpwh-contracts-2016-2019` | Built and verified locally 2026-11-28 (`data/dpwh-contracts/gaa-2016-2026/`, `data/hgab/2027/contractors/`); not pushed; upload `contractors/` after the merge |

**Open questions for the maintainer:**
- the licence for content, data and code;
- a Philippine lawyer's review of the Terms of Service and the Disclaimer, and the legal name of the BetterGov.ph entity that is party to them;
- when the line-by-line review ends (it lifts the banner);
- the Indicators section: its review (lifts the notice), whether to place central-office spending (school buildings, DPWH projects) where it is built, and whether to split the NTA by region from DBM's list by local government;
- copy for parties whose seats are all in shared offices ("These 0 lines…").
