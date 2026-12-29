/**
 * Integrity gate for the generated `data/hgab/2027/` tree.
 *
 * Re-reads what `npm run import:hgab` wrote and asserts, without consulting
 * the importer's in-memory state:
 *
 *   - the stage totals and record counts the review pinned per dataset;
 *   - the five-group bridge identity per dataset
 *       house_only − nep_only + increased − decreased + scope_review = House − NEP
 *     and that every bridge equals the workbench's own main_overview_2027.json;
 *   - the DPWH reading delta (+₱134,000,000, exactly five third_only rows);
 *   - parquet columns == PROJECT_COLUMNS from src/lib/hgab.ts, in order, with
 *     row counts that match the summaries;
 *   - every document key a row or dataset cites exists in the registry (and on
 *     disk unless --no-pdf);
 *   - the third-reading volumes are the copies published on the Senate Budget
 *     Transparency Portal (SHA-256 and size pinned in src/lib/hgab-citations.ts
 *     SENATE_COPIES, registry and file), and each dataset records the House
 *     volume its program totals are published in (DPWH: Volume I-C; the three
 *     lists: Volume I-B) and, for the one-list programs, the identical
 *     third-reading copy rows and totals link to at the same page;
 *   - with `pdftotext` installed and the PDFs present: every House amount
 *     appears on the page the site links, through the site's own rule
 *     (controlCitations / houseCitations in src/lib/hgab-citations.ts):
 *     every program total in each reading's copy, every DPWH row on its
 *     Volume I-C page in its reading's copy (the two grouped repeated-key rows
 *     whose sum is not published as one figure excepted, by id), and every
 *     farm-to-market road, health facility and irrigation row on its page in
 *     the third-reading Volume I-B and in the second-reading copy read.
 *     Skipped, and reported, when pdftotext is absent or with --no-pdf;
 *   - the reconciliation against our FY2027 NEP tree has no mismatch;
 *   - the candidate-change table (overview.json `candidate_changes`, carried
 *     from main_overview_2027.json): field for field against the checkout,
 *     every cell recomputed from the parquet, the funding identity per
 *     program, record partitions and the Total row;
 *   - every dataset's READER-FACING copy (`summary` ≤ 30 words, `one_row`,
 *     `caveats[]`) is present and free of codes, volumes and pipeline jargon
 *     (docs/hgab-data.md "Reader-facing vs technical copy");
 *   - the districts index (`npm run build:hgab-districts`): card/office
 *     referential integrity, tiers, the nine-slot year shape (null never 0),
 *     the residual identity deo + central + regional + unmatched = total per
 *     year and stage (HGAB 3R ₱587,075,661,000; NEP ₱643,953,276,000; GAA
 *     yearly totals), per-office bridge identity and parquet tie-out,
 *     headline sums, and ≥ 250 of 254 representatives joined; the office lens
 *     (DEO2LEG condition 3) recomputed on its own code path — 67 office-change
 *     lines held out, booking inside each group, per-office annotations — and,
 *     with --src, the source's own buildCongressIndex.mjs run and compared.
 *   - the leaderboards (`npm run build:hgab-leaderboard`), recomputed from
 *     districts.json and the DPWH parquet: field lists parsed from
 *     src/lib/hgab-leaderboard.ts, the office–district groups, tiers, people,
 *     every entry figure, slices (Σ entries = district offices; the three
 *     office kinds = the DPWH totals), the 389 held rows, regions, every board
 *     in BOARDS (≥ 3 rows, first row = the pool's extreme), credits and notes.
 *
 *   - the "We are not ignorant" list (`npm run build:hgab-changes-list`): every insertion candidate,
 *     increase and decrease in the parquets listed once, field for field; counts and pesos per program and
 *     kind = candidate_changes; every representative = the districts.json seat holders of the districts the
 *     office's (leaderboard) group serves, none on Central/regional/office-change/no-office lines; the CSV
 *     parsed on its own, row for row with the JSON.
 *   - the letters to representatives (`npm run build:hgab-letters`): one per district, each with its JSON,
 *     text and PDF; recipients = the seat holders of every district the office group serves, own seat first;
 *     the annexes = the group's office lines of the list and its deletion candidates read again from the
 *     parquet, figures = the leaderboard entry; every office line in exactly one group; each text file =
 *     letterText(composeLetter(json)); the disclaimers in plain words and the link to the full text; the copy to
 *     the Speaker, the Majority Leader and the Committee on Appropriations after the enclosures.
 *   - the budget history (`npm run build:hgab-history`): columns and series as the contract lists them; every
 *     enacted-budget cell recomputed from data/<dept>/full_extract.csv (not the PAP tables the builder reads);
 *     the FY2026 NEP/House/Senate cells re-read from the People's Budget Coalition sheets, whose GAA2025
 *     column must equal FY2025; the FY2027 NEP from the DBM extract; the House bill from the parquet and,
 *     as published, Volume I-A (DepEd, DOH) and the Volume I-C BIP subtotal; the BIP definition word for word
 *     against Volume I-B; DepEd's other lines for school facilities printed once in its pages of Volume I-A
 *     (NEP from the DBM extract); each program line and special provision on the page the card links to;
 *     the DOH card's note (its Quick Response Fund's provision, the World Bank project's missing provision);
 *     series = sum of parts; the CSV row for row; reader copy plain and short.
 *   - project placements (`npm run build:hgab-locations`): every DPWH line once, basis/target/place/gate
 *     consistent; totals per basis, each district's cells, kinds, offices and list order recomputed from the
 *     parquet; each office group's parts add up; the DEO lines (no office-change, no-office) all in a group;
 *     no representative's name anywhere in the file.

 *   - with `--d1=local`: the hgab_* tables loaded into the local D1 from
 *     `npm run build:hgab-d1` (docs/hgab-api.md), queried through
 *     `wrangler d1 execute budget --local --json`: contract row counts, every
 *     project row column-for-column against the parquet, stage totals, the
 *     bridge recomputed from the rows, regions + not_on_map = totals, the
 *     districts/offices/residual, records ⇄ projects, and 20 random record_json
 *     strings byte-equal to the parquet. Skipped (silently) without the flag.
 *
 *   npm run verify:hgab
 *   npm run verify:hgab -- --out=data/hgab/2027 --src=/tmp/dpwh-nep-review/repo --no-pdf
 *   npm run verify:hgab -- --d1=local
 *
 * Exit code is non-zero if any check fails. `--src` is optional: without the
 * workbench checkout the main_overview comparison is skipped and reported.
 * `--gaa=data/18` points at the GAA tree whose yearly_totals.json the
 * districts residual must reproduce (skipped and reported when absent).
 */

import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import {
  BOARDS, BOARD_ALIASES, LEADERBOARD_SCHEMA, decodeMpbBoards, displayName, formatValue, rankByCongress, rankEntries, rankLines, rankMembers,
  rankMpb, rankRegions, residualLine,
  type LeaderEntry, type LeaderSlice, type LeaderboardData, type WholeBillData,
} from "../src/lib/hgab-leaderboard";
import { COMPARISON_DISCLAIMERS, disclaimerText } from "../src/lib/hgab-disclaimers";
import {
  SENATE_BUDGET_PORTAL, SENATE_COPIES, controlCitations, houseCitations, isSenatePortal, type HouseCitation,
} from "../src/lib/hgab-citations";
import {
  CHANGES_LIST_CSV_COLUMNS, CHANGES_LIST_LEGEND, CHANGES_LIST_SCHEMA, CHANGES_LIST_SITE, CHANGE_PROGRAM_LABELS, NO_DISTRICT_REASON,
  districtsServedText, type ChangesListData,
} from "../src/lib/hgab-changes-list";
import { DISCLAIMERS_PATH, DISCLAIMER_PLACEMENTS } from "../src/lib/hgab-disclaimers";
import { COPY_FURNISHED, LETTER_CREDIT, LETTER_SCHEMA, LETTER_SITE, composeLetter, letterSlug, letterText, type LetterData, type LetterIndex } from "../src/lib/hgab-letter";
import {
  DEPED_EXTRA_LINES, HISTORY_COLUMNS, HISTORY_CSV_COLUMNS, HISTORY_DEFINITIONS, HISTORY_SCHEMA, HISTORY_SERIES, PBC_COLUMNS, PBC_FILES,
  type HistoryData, type HistoryPartDef,
} from "../src/lib/hgab-history";
import {
  CLASS_LABELS, FLAG_TEXT, GAA_2019_DOCUMENT, LEVEL_LABELS, MPB_YEARS, PLACED_LABELS, REPEAT_LABELS, decodeMpbLines, lineSource,
  linesCsv, mapMarks, repeatGroups, titleKey, type MpbLinesFile, type MpbSummary,
} from "../src/lib/hgab-mpb-years";
import { DETAIL_FROM, SPREAD_FROM, dotRadius, groupRadius, layoutMarks, markRadius, toWorld } from "../src/lib/mpb-dodge";
import { verifyContractors } from "./verify-hgab-contractors";
import { verifyMpbBoards } from "./verify-hgab-mpb-boards";
import { verifyMpbDocuments } from "./verify-hgab-mpb-documents";
import { verifyMpbCompare } from "./verify-hgab-mpb-compare";
import { verifyParties } from "./verify-hgab-parties";
import {
  DISTRICT_BASES, LOCATION_BASES, LOCATION_REVIEWS, LOCATIONS_SCHEMA, type LocatedCell, type LocationsData,
} from "../src/lib/hgab-locations";
import { PLACED_KIND_ROWS, kindPhp, placedNet, placedTotals, sortPlaced } from "../src/lib/hgab-placed";
import { verifyRedFlags } from "./verify-hgab-redflags";
import { verifyFap } from "./verify-hgab-fap";
import { verifyDocuments } from "./verify-hgab-documents";

const argv = process.argv.slice(2);
const arg = (k: string, d: string) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = resolve(arg("out", "data/hgab/2027"));
const SRC = resolve(arg("src", "/tmp/dpwh-nep-review/repo"));
const CONTRACT = resolve(arg("contract", "src/lib/hgab.ts"));
const GAA = resolve(arg("gaa", "data/18"));
/** DPWH's contract list and the GAA links (npm run build:hgab-contractors). */
const CONTRACTS = resolve(arg("contracts", "data/dpwh-contracts"));
/** The People's Budget Coalition FY2026 sheets the budget history reads (build-hgab-history.ts --pbc). */
const PBC = resolve(arg("pbc", process.env.PBC_2026_DIR ?? "/home/jason/projects/2026-budget/public/citizens-report"));
const CHECK_PDF = !argv.includes("--no-pdf");
const FULL_HASH = argv.includes("--hash-pdfs");
/** Opt-in network probe: does the portrait host send the CORP/CORS header this site's COEP needs? Informational only. */
const PROBE_PORTRAITS = argv.includes("--probe-portraits");
/** `--d1=local`: also verify the hgab_* tables in the local D1. Only `local` exists; nothing here touches a remote database. */
const D1_MODE = arg("d1", "");
if (D1_MODE && D1_MODE !== "local") throw new Error(`--d1=${D1_MODE} is not supported; only --d1=local (the remote database is never queried here)`);

type DatasetKey = "dpwh" | "fmr" | "hfep" | "nia";
const DATASETS: readonly DatasetKey[] = ["dpwh", "fmr", "hfep", "nia"];
type BridgeGroup = "house_only" | "nep_only" | "unchanged" | "increased" | "decreased" | "scope_review";
const GROUPS: readonly BridgeGroup[] = ["house_only", "nep_only", "unchanged", "increased", "decreased", "scope_review"];
const PLAIN_TRACES = new Set(["amount_same", "house_only_candidate", "nep_only_candidate", "candidate_increase", "candidate_decrease"]);

const EXPECTED = {
  dpwh: { nep: 572_924_074_000, hgab2: 586_941_661_000, hgab3: 587_075_661_000, api: 445_378_063_000, printed_nep: 642_612_015_000, printed_house: 654_102_015_000,
    counts: { nep: 11_420, hgab2: 16_270, hgab3: 16_275, api: 11_372 }, reading_delta: 134_000_000, third_only: 5, dept: "18" },
  fmr: { nep: 16_000_000_000, house: 19_628_100_000, counts: { nep: 704, house: 964 }, dept: "05" },
  hfep: { nep_printed: 14_472_659_000, nep_ledger: 14_472_519_000, house: 10_021_659_000, dept: "13" },
  nia: { nep: 17_598_181_000, house: 17_999_305_000, counts: { nep: 791, house: 828 }, dept: "35" },
};

interface BridgeCell { rows: number; php: number; nep_php?: number | null; house_php?: number | null }
interface Bridge extends Record<BridgeGroup, BridgeCell> { net_php: number; house_stage: "hgab2" | "hgab3" }
interface Meta {
  key: DatasetKey; dept_id: string; summary: string; one_row: string; caveats: string[]; grain: string; scope: string;
  has_readings: boolean; has_map: boolean; controls_label: string;
  totals: { nep_php: number; hgab2_php: number | null; hgab3_php: number | null; api_php: number | null };
  counts: { nep: number; hgab2: number | null; hgab3: number | null; api: number | null };
  printed: { nep_new_appropriations_php: number | null; house_new_appropriations_php: number | null } | null;
  bridge: Bridge; documents: DatasetDocuments;
}
/** src/lib/hgab.ts HgabDatasetDocuments. */
interface DatasetDocuments {
  nep: string[]; house: string[];
  controls?: { hgab2: string | null; hgab3: string | null };
  same_pages?: { extracted: string; third: string; pages: number } | null;
}
interface Doc {
  key: string; sha256: string; bytes: number; stage: string; reading: 2 | 3 | null; volume: string | null; pages: { from: number; to: number } | null;
  source_url: string | null; notes: string | null;
}
interface Recon { dataset: DatasetKey; check: string; status: string; ours_php: number | null; theirs_php: number | null; diff_php: number | null; note: string }
interface Overview { fiscal_year: number; source_commit: string; datasets: Meta[]; documents: Doc[]; reconciliation: Recon[] }
interface Summary {
  dataset: Meta; controls: Array<{ id: string; label: string; nep_php: number | null; hgab2_php: number | null; hgab3_php: number | null; reading_delta_php: number | null; house_pages: number[] }>;
  dims: Record<string, Array<{ nep_php: number; house_php: number }>>; top: Partial<Record<BridgeGroup, Array<{ trace: string; id: string }>>>;
  readings: { second_php: number; third_php: number; delta_php: number; status_counts: Record<string, number>; third_only: unknown[]; changed_controls: unknown[] } | null;
}
// Districts index (src/lib/hgab.ts "Districts: the DEO lens").
type FiscalStage = "gaa" | "nep" | "hgab3";
interface CongressTerm { congress: number; label: string; years: number[]; note: string }
interface YearAmount { fy: number; stage: FiscalStage; php: number | null; matched_label: string | null }
interface OfficeHistory {
  id: string; name: string; kind: string; region: string | null; district_ids: string[]; tier: "A" | "B"; years: YearAmount[];
  by_congress: Array<{ congress: number; gaa_php: number | null; years_counted: number[] }>;
  fy2027: {
    nep_php: number | null; hgab2_php: number | null; hgab3_php: number | null; nep_records: number; hgab3_records: number; bridge: Bridge | null;
    office_change: { rows: number; nep_php: number; hgab3_php: number; row_ids: string[] };
  } | null;
  aliases_used: string[]; notes: string[];
}
interface Representative {
  name: string; seat: string; status: "resolved" | "ambiguous"; member_code: string | null; profile_url: string | null; juris_id: string | null; juris_url: string | null;
  portrait_url: string | null; portrait_attribution: string | null; portrait_license: string | null; portrait_source_url: string | null; bill_count: number | null;
  leadership_roles: string[]; candidates?: Representative[];
}
interface DistrictCard {
  id: string; label: string; jurisdiction: string; district_label: string; region: string | null; representative: Representative | null; office_ids: string[];
  attribution: "A" | "B" | "mixed" | "none"; headline: { fy2026_gaa_php: number | null; fy2027_nep_php: number | null; fy2027_hgab3_php: number | null };
  co_served_district_ids: string[];
}
interface ResidualYear {
  fy: number; stage: FiscalStage; total_php: number; deo_php: number; central_office_php: number; regional_offices_php: number; unmatched_php: number; unmatched_labels: string[];
  office_change_php: number; office_change_rows: number; no_office_php: number; no_office_rows: number;
}
interface DistrictIndex {
  fiscal_year: number; built_at: string; source_commit: string;
  crosswalk: { schema_version: string; build_date: string; offices: number; districts: number; relationships: number };
  representatives_source: { url: string; congress: number; fetched_at: string; notice: string; matched: number; unmatched: number };
  terms: CongressTerm[]; districts: DistrictCard[]; offices: Record<string, OfficeHistory>; residual: ResidualYear[]; scope_notes: string[];
  office_change: { rows: number; cross_district_rows: number; one_side_rows: number; nep_php: number; hgab2_php: number; hgab3_php: number; row_ids: string[] };
  no_office: { rows: number; nep_php: number; hgab2_php: number; hgab3_php: number; row_ids: string[] };
}
const DISTRICT_SLOTS: Array<{ fy: number; stage: FiscalStage }> = [
  ...[2020, 2021, 2022, 2023, 2024, 2025, 2026].map((fy) => ({ fy, stage: "gaa" as FiscalStage })),
  { fy: 2027, stage: "nep" }, { fy: 2027, stage: "hgab3" },
];
const EXPECTED_DISTRICTS = { nep_total: 643_953_276_000, hgab3_total: 587_075_661_000, districts: 254, min_matched: 250 };
/** List pages the workbench found identical between the second- and third-reading Volume I-B, per one-list program. */
const SAME_PAGES: Record<Exclude<DatasetKey, "dpwh">, number> = { fmr: 60, hfep: 17, nia: 46 };
/**
 * DPWH rows whose House amount is not published as one figure on the cited page: grouped
 * repeated-key rows (house-reading:8092's members add up to it; house-reading:15005 runs on to
 * the next pages). Exactly these may miss, in both readings.
 */
const GROUPED_PAGE_EXCEPTIONS = new Set(["house-reading:8092", "house-reading:15005"]);
const execFileAsync = promisify(execFile);

interface MainWorkspace {
  key: string; delta_php: number;
  insertions: { count: number; comparison_rows?: number; amount_php: number }; deletions: { count: number; comparison_rows?: number; amount_php: number };
  unchanged: { count: number; comparison_rows?: number; amount_php: number };
  adjustments: { increased_count: number; reduced_count: number; increased_php: number; reduced_php: number }; scope_review?: { count: number; net_php: number };
}

let checks = 0, failures = 0;
const peso = (n: number | null | undefined) => (n == null ? "—" : `₱${n.toLocaleString("en-US")}`);
const words = (s: string | null | undefined) => String(s ?? "").trim().split(/\s+/).filter(Boolean).length;
/**
 * Words that must never reach a hero, card or KPI: 15-digit UACS codes and the pipeline's own vocabulary.
 * Whole words, case-insensitive. "flood control" and the plural "bridges" are plain English (DPWH builds
 * them) and are allowed; the banned senses are the singular "bridge" (the five-group bridge) and "control(s)".
 */
const BANNED_IN_READER_COPY: ReadonlyArray<[string, RegExp]> = [
  ["15-digit code", /\b\d{15}\b/], ["PDF", /\bPDF\b/i], ["annex", /\bannex(es)?\b/i], ["ledger", /\bledgers?\b/i], ["control", /\bcontrols?\b/i],
  ["bridge", /\bbridge\b/i], ["MOOE", /\bMOOE\b/i], ["NEP Volume", /NEP Volume/i], ["I-B/I-C/II-A/II-B", /\b(I-B|I-C|II-A|II-B)\b/i], ["OCR", /\bOCR\b/i],
];
const readerCopyHits = (text: string): string[] => {
  const t = text.replace(/\bflood control\b/gi, "flood management");
  return BANNED_IN_READER_COPY.filter(([, re]) => re.test(t)).map(([name]) => name);
};
function check(name: string, ok: boolean, detail = ""): void {
  checks++;
  if (ok) process.stdout.write(`  ✓ ${name}\n`);
  else { failures++; process.stdout.write(`  ✗ ${name}${detail ? `\n      ${detail}` : ""}\n`); }
}
const readJson = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const q = (s: string) => s.replace(/'/g, "''");
const num = (v: unknown) => (typeof v === "bigint" ? Number(v) : Number(v));

/** PROJECT_COLUMNS as written in src/lib/hgab.ts — the contract is the source of truth. */
function contractColumns(path: string): string[] {
  const src = readFileSync(path, "utf8");
  const m = /export const PROJECT_COLUMNS = \[([\s\S]*?)\] as const;/.exec(src);
  if (!m) throw new Error(`PROJECT_COLUMNS not found in ${path}`);
  return [...m[1].matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1]);
}
function contractTraces(path: string): Set<string> {
  const src = readFileSync(path, "utf8");
  const block = /export const TRACE_LABELS[^{]*\{([\s\S]*?)\n\};/.exec(src)?.[1] ?? "";
  return new Set([...block.matchAll(/^\s*([a-z0-9_]+):\s*\{/gm)].map((x) => x[1]));
}
/** CONGRESS_TERMS as written in src/lib/hgab.ts. */
function contractTerms(path: string): CongressTerm[] {
  const src = readFileSync(path, "utf8");
  const block = /export const CONGRESS_TERMS[^=]*=\s*\[([\s\S]*?)\n\];/.exec(src)?.[1] ?? "";
  return [...block.matchAll(/\{\s*congress:\s*(\d+),\s*label:\s*'([^']*)',\s*years:\s*\[([^\]]*)\],\s*note:\s*'([^']*)'\s*\}/g)]
    .map((m) => ({ congress: Number(m[1]), label: m[2], years: m[3].split(",").map((y) => Number(y.trim())), note: m[4] }));
}

async function main(): Promise<void> {
  if (!existsSync(resolve(OUT, "overview.json"))) throw new Error(`${OUT}/overview.json not found — run \`npm run import:hgab\` first.`);
  process.stdout.write(`verifying ${OUT}\n\n`);
  const overview = readJson<Overview>(resolve(OUT, "overview.json"));
  const manifest = readJson<{ source_commit: string; datasets_built: string[] }>(resolve(OUT, "manifest.json"));
  const columns = contractColumns(CONTRACT);
  const traces = contractTraces(CONTRACT);
  const mainPath = resolve(SRC, "analysis/data/main_overview_2027.json");
  const mainWs = existsSync(mainPath) ? readJson<{ workspaces: MainWorkspace[] }>(mainPath).workspaces : null;

  process.stdout.write("overview.json\n");
  check("fiscal year is 2027", overview.fiscal_year === 2027);
  check("source commit is pinned and matches the manifest", /^[0-9a-f]{40}$/.test(overview.source_commit) && overview.source_commit === manifest.source_commit, overview.source_commit);
  check("all four datasets present in order", overview.datasets.map((d) => d.key).join(",") === DATASETS.join(","), overview.datasets.map((d) => d.key).join(","));
  check("department ids are 18/05/13/35", overview.datasets.every((d) => EXPECTED[d.key].dept === d.dept_id));
  // has_map: the Map tab can draw regions (and, where printed, coordinates) for every program
  // except NIA, whose lists print neither; its tab explains instead.
  check("readings only on DPWH; a drawable map on every program but NIA", overview.datasets.every((d) => d.has_readings === (d.key === "dpwh") && d.has_map === (d.key !== "nia")));
  // Reader-facing copy: what heroes, cards and KPIs show. Plain words only; the technical record stays in grain/scope.
  // Self-test: the filter must catch the copy Jason rejected, and pass the plain uses it exempts.
  const rejected = "One printed funding-column cell (Infrastructure, Medical equipment or Motor vehicle) of one facility; facility totals are controls … HFEP capital outlays (DOH activity 350202100002000) as printed in the NEP Volume II-A annex, the ledger, the bridge, MOOE, PDF pages, Volume I-B, I-C, II-B, OCR copy";
  const caught = readerCopyHits(rejected);
  check("reader-copy filter catches every banned item in the rejected wording and passes 'flood control' and 'bridges'",
    caught.length === BANNED_IN_READER_COPY.length && readerCopyHits("Roads, bridges and flood control projects.").length === 0,
    `caught ${caught.join(", ")}`);
  for (const d of overview.datasets) {
    const nonEmpty = (x: unknown) => typeof x === "string" && x.trim().length > 0;
    check(`${d.key}: reader-facing summary (≤ 30 words), one_row and caveats[] present`,
      nonEmpty(d.summary) && words(d.summary) <= 30 && nonEmpty(d.one_row) && Array.isArray(d.caveats) && d.caveats.length > 0 && d.caveats.every(nonEmpty),
      `summary ${words(d.summary)} words · one_row ${nonEmpty(d.one_row) ? "present" : "missing"} · ${Array.isArray(d.caveats) ? d.caveats.length : 0} caveats`);
    const hits = [d.summary, d.one_row, ...(Array.isArray(d.caveats) ? d.caveats : [])].flatMap((t) => readerCopyHits(String(t ?? "")).map((name) => `${name} in "${t}"`));
    check(`${d.key}: reader-facing copy has no codes, volumes or jargon (${BANNED_IN_READER_COPY.map(([n]) => n).join(", ")})`, hits.length === 0, hits.join("; "));
  }
  const docKeys = new Set(overview.documents.map((d) => d.key));
  check("document registry has the eight expected keys", docKeys.size === 8 && ["hb10858-2r-vol-ib", "hb10858-2r-vol-ic", "hb10858-3r-vol-ib", "hb10858-3r-vol-ic", "nep2027-vol-iib", "nep2027-fmr", "nep2027-nia", "nep2027-hfep"].every((k) => docKeys.has(k)), [...docKeys].join(","));
  check("every dataset document key is registered", overview.datasets.every((d) => [...d.documents.nep, ...d.documents.house].every((k) => docKeys.has(k))));
  // The third-reading volumes are the Senate-published copies: registry hash and size, the file on disk, source and note.
  for (const [key, pin] of Object.entries(SENATE_COPIES)) {
    const d = overview.documents.find((x) => x.key === key);
    const file = resolve(OUT, "pdf", `${key}.pdf`);
    const fileHash = CHECK_PDF && existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex") : null;
    check(`${key} is the copy published on the ${SENATE_BUDGET_PORTAL.name} (Volume ${pin.volume}, SHA-256 ${pin.sha256.slice(0, 12)}…, ${pin.bytes.toLocaleString("en-US")} bytes; ${fileHash ? "registry and file" : "registry"}), cited as its source`,
      !!d && d.reading === 3 && d.volume === pin.volume && d.sha256 === pin.sha256 && d.bytes === pin.bytes && (fileHash == null || fileHash === pin.sha256)
        && isSenatePortal(d.source_url) && d.source_url === SENATE_BUDGET_PORTAL.url && (d.notes ?? "").includes(SENATE_BUDGET_PORTAL.name),
      d ? `registry ${d.sha256} (${d.bytes} bytes)${fileHash ? `, file ${fileHash}` : ""}, source_url ${d.source_url}` : "not registered");
  }
  const docOf = (k: string | null | undefined) => overview.documents.find((x) => x.key === k);
  const totalsVolume = (d: Meta) => d.key === "dpwh" ? "I-C" : "I-B";
  const badTotals = overview.datasets.filter((d) => !d.documents.controls || !([2, 3] as const).every((r) => {
    const doc = docOf(d.documents.controls?.[r === 3 ? "hgab3" : "hgab2"]);
    return doc?.stage === "house" && doc.reading === r && doc.volume === totalsVolume(d) && d.documents.house.includes(doc.key);
  }));
  check("program totals cite the volume they are published in, in each reading: DPWH Volume I-C; farm-to-market roads, health facilities and irrigation Volume I-B",
    badTotals.length === 0, badTotals.map((d) => `${d.key}: ${JSON.stringify(d.documents.controls ?? null)}`).join("; "));
  const badSame = overview.datasets.filter((d) => d.key === "dpwh"
    ? d.documents.same_pages != null
    : !(d.documents.house[0] === "hb10858-3r-vol-ib" && d.documents.house.includes("hb10858-2r-vol-ib") && d.documents.same_pages?.extracted === "hb10858-2r-vol-ib"
      && d.documents.same_pages.third === "hb10858-3r-vol-ib" && d.documents.same_pages.pages === SAME_PAGES[d.key]));
  check(`one-list programs list the third-reading Volume I-B first and link to it at the page read in the second-reading copy (same_pages: FMR ${SAME_PAGES.fmr}, HFEP ${SAME_PAGES.hfep}, NIA ${SAME_PAGES.nia} identical pages); DPWH has none`,
    badSame.length === 0, badSame.map((d) => `${d.key}: house ${d.documents.house.join(",")} same_pages ${JSON.stringify(d.documents.same_pages ?? null)}`).join("; "));
  if (CHECK_PDF) {
    const missing = overview.documents.filter((d) => { const p = resolve(OUT, "pdf", `${d.key}.pdf`); return !existsSync(p) || statSync(p).size !== d.bytes; });
    check("every registered PDF exists with the registered size", missing.length === 0, missing.map((d) => d.key).join(", "));
    if (FULL_HASH) {
      const bad = overview.documents.filter((d) => createHash("sha256").update(readFileSync(resolve(OUT, "pdf", `${d.key}.pdf`))).digest("hex") !== d.sha256);
      check("every registered PDF hashes to its registered sha256", bad.length === 0, bad.map((d) => d.key).join(", "));
    }
  } else {
    process.stdout.write("  · PDF presence skipped (--no-pdf)\n");
  }

  const db = await DuckDBInstance.create(":memory:");
  const c = await db.connect();
  const rows = async (sql: string) => (await c.runAndReadAll(sql)).getRows();
  const one = async (sql: string) => (await rows(sql))[0];
  let lens: LensCheck | null = null;

  for (const meta of overview.datasets) {
    const key = meta.key;
    process.stdout.write(`\n${key}\n`);
    const summary = readJson<Summary>(resolve(OUT, key, "summary.json"));
    const parquet = resolve(OUT, key, "projects.parquet");
    check("summary.json dataset block equals overview entry", JSON.stringify(summary.dataset) === JSON.stringify(meta));
    check("projects.parquet exists", existsSync(parquet), parquet);
    if (!existsSync(parquet)) continue;
    const P = `read_parquet('${q(parquet)}')`;

    const cols = (await rows(`DESCRIBE SELECT * FROM ${P}`)).map((r) => String(r[0]));
    check("parquet columns equal PROJECT_COLUMNS in order", cols.join(",") === columns.join(","), `parquet: ${cols.join(",")}`);
    const [n, nepSum, h2Sum, h3Sum, apiSum, nepN, h2N, h3N, apiN, zeroAmounts, badDataset, emptySearch] = (await one(`
      SELECT count(*), sum(nep_php), sum(hgab2_php), sum(hgab3_php), sum(api_php),
             count(nep_php), count(hgab2_php), count(hgab3_php), count(api_php),
             count(*) FILTER (nep_php = 0 OR hgab2_php = 0 OR hgab3_php = 0 OR api_php = 0),
             count(*) FILTER (dataset <> '${key}'), count(*) FILTER (search_text IS NULL OR search_text = '' OR record_json IS NULL)
      FROM ${P}`)).map(num);
    const b = meta.bridge;
    const bridgeRows = GROUPS.reduce((a, g) => a + b[g].rows, 0);
    check("parquet row count equals the bridge's comparison rows", n === bridgeRows, `${n} vs ${bridgeRows}`);
    check("every row carries this dataset key, search_text and record_json", badDataset === 0 && emptySearch === 0, `${badDataset} wrong dataset, ${emptySearch} empty`);
    check("no stage amount is 0 (null means no record)", zeroAmounts === 0, `${zeroAmounts} rows`);
    const ids = num((await one(`SELECT count(DISTINCT id) FROM ${P}`))[0]);
    check("row ids are unique", ids === n, `${ids} distinct of ${n}`);

    // Stage totals, compared never summed across stages.
    const houseSum = b.house_stage === "hgab3" ? h3Sum : h2Sum;
    if (key === "dpwh") {
      const E = EXPECTED.dpwh;
      check("NEP operations total ₱572,924,074,000", meta.totals.nep_php === E.nep && nepSum === E.nep, `${peso(meta.totals.nep_php)} / parquet ${peso(nepSum)}`);
      check("HGAB 2R operations total ₱586,941,661,000", meta.totals.hgab2_php === E.hgab2 && h2Sum === E.hgab2, `${peso(meta.totals.hgab2_php)} / parquet ${peso(h2Sum)}`);
      check("HGAB 3R operations total ₱587,075,661,000", meta.totals.hgab3_php === E.hgab3 && h3Sum === E.hgab3, `${peso(meta.totals.hgab3_php)} / parquet ${peso(h3Sum)}`);
      check("Transparency total ₱445,378,063,000", meta.totals.api_php === E.api && apiSum === E.api, `${peso(meta.totals.api_php)} / parquet ${peso(apiSum)}`);
      check("printed new appropriations NEP ₱642,612,015,000 / House ₱654,102,015,000", meta.printed?.nep_new_appropriations_php === E.printed_nep && meta.printed?.house_new_appropriations_php === E.printed_house);
      // Member counts: grouped repeated House keys count their records[].
      const [m2, m3, mN, mA] = (await one(`
        SELECT sum(coalesce(json_array_length(record_json->'$.second.records'), 1)) FILTER (hgab2_php IS NOT NULL),
               sum(coalesce(json_array_length(record_json->'$.third.records'), 1)) FILTER (hgab3_php IS NOT NULL),
               sum(coalesce(json_array_length(record_json->'$.nep.records'), 1)) FILTER (nep_php IS NOT NULL),
               sum(coalesce(json_array_length(record_json->'$.api.records'), 1)) FILTER (api_php IS NOT NULL)
        FROM ${P}`)).map(num);
      check("record counts 11,420 / 16,270 / 16,275 / 11,372 (members of grouped rows counted)",
        meta.counts.nep === E.counts.nep && meta.counts.hgab2 === E.counts.hgab2 && meta.counts.hgab3 === E.counts.hgab3 && meta.counts.api === E.counts.api
        && mN === E.counts.nep && m2 === E.counts.hgab2 && m3 === E.counts.hgab3 && mA === E.counts.api,
        `meta ${JSON.stringify(meta.counts)} parquet nep ${mN} hgab2 ${m2} hgab3 ${m3} api ${mA} (rows ${nepN}/${h2N}/${h3N}/${apiN})`);
      const unknown = (await rows(`SELECT DISTINCT trace FROM ${P}`)).map((r) => String(r[0])).filter((t) => !traces.has(t));
      check("every trace value is in the contract's TRACE_LABELS", unknown.length === 0, unknown.join(", "));
      // Readings.
      const r = summary.readings;
      const thirdOnlyRows = num((await one(`SELECT count(*) FROM ${P} WHERE reading_status = 'third_only'`))[0]);
      check("readings delta is +₱134,000,000 and ties second → third", !!r && r.delta_php === E.reading_delta && r.third_php - r.second_php === r.delta_php && r.second_php === E.hgab2 && r.third_php === E.hgab3,
        r ? `${peso(r.second_php)} → ${peso(r.third_php)} (${peso(r.delta_php)})` : "no readings block");
      check("exactly five third_only rows (summary, status_counts and parquet)", !!r && r.third_only.length === E.third_only && r.status_counts.third_only === E.third_only && thirdOnlyRows === E.third_only,
        `${r?.third_only.length} / ${r?.status_counts.third_only} / ${thirdOnlyRows}`);
      check("changed PAP controls carry the reading delta", !!r && summary.controls.filter((x) => x.reading_delta_php).reduce((a, x) => a + (x.reading_delta_php ?? 0), 0) === E.reading_delta);
      check("PAP controls present (46 incl. FAP) with NEP and both readings", summary.controls.length === 46 && summary.controls.every((x) => x.nep_php != null && (x.hgab2_php == null || x.hgab3_php != null)));
    } else {
      check("HGAB 2R and 3R amounts are equal on every annex row (annex text identical across readings)",
        num((await one(`SELECT count(*) FROM ${P} WHERE hgab2_php IS DISTINCT FROM hgab3_php`))[0]) === 0 && meta.totals.hgab2_php === meta.totals.hgab3_php);
      const unknown = (await rows(`SELECT DISTINCT trace FROM ${P}`)).map((r) => String(r[0])).filter((t) => !PLAIN_TRACES.has(t));
      check("annex traces use only the five plain values", unknown.length === 0, unknown.join(", "));
      check("no readings block", summary.readings === null);
      if (key === "fmr") {
        const E = EXPECTED.fmr;
        check("NEP ₱16,000,000,000 (704) / House ₱19,628,100,000 (964)", meta.totals.nep_php === E.nep && nepSum === E.nep && meta.totals.hgab2_php === E.house && h2Sum === E.house
          && meta.counts.nep === E.counts.nep && nepN === E.counts.nep && meta.counts.hgab2 === E.counts.house && h2N === E.counts.house,
          `${peso(nepSum)} (${nepN}) / ${peso(h2Sum)} (${h2N})`);
      } else if (key === "nia") {
        const E = EXPECTED.nia;
        check("NEP ₱17,598,181,000 (791) / House ₱17,999,305,000 (828)", meta.totals.nep_php === E.nep && nepSum === E.nep && meta.totals.hgab2_php === E.house && h2Sum === E.house
          && meta.counts.nep === E.counts.nep && nepN === E.counts.nep && meta.counts.hgab2 === E.counts.house && h2N === E.counts.house,
          `${peso(nepSum)} (${nepN}) / ${peso(h2Sum)} (${h2N})`);
      } else {
        const E = EXPECTED.hfep;
        check("NEP ledger ₱14,472,519,000 (totals and parquet) / House ₱10,021,659,000",
          meta.totals.nep_php === E.nep_ledger && nepSum === E.nep_ledger && meta.totals.hgab2_php === E.house && h2Sum === E.house,
          `meta ${peso(meta.totals.nep_php)} parquet ${peso(nepSum)} / ${peso(h2Sum)}`);
        check("printed NEP annex control ₱14,472,659,000 kept visible (controls row, scope sentence, explained reconciliation row)",
          summary.controls.some((x) => x.nep_php === E.nep_printed && x.hgab2_php === E.house) && meta.scope.includes("14,472,659,000") && meta.scope.includes("140,000")
          && overview.reconciliation.some((r) => r.dataset === "hfep" && r.status === "explained" && r.diff_php === 140_000 && r.theirs_php === E.nep_ledger));
        check("funding-column record counts equal the non-null stage cells", meta.counts.nep === nepN && meta.counts.hgab2 === h2N, `${meta.counts.nep}/${nepN} ${meta.counts.hgab2}/${h2N}`);
        const facilities = (await one(`SELECT count(DISTINCT record_json->>'$.house.id') FILTER (hgab2_php IS NOT NULL), count(DISTINCT record_json->>'$.nep.id') FILTER (nep_php IS NOT NULL) FROM ${P}`)).map(num);
        check("513 House / 464 NEP facilities behind the records", facilities[0] === 513 && facilities[1] === 464, facilities.join("/"));
      }
    }

    // Bridge identity and population.
    const identity = b.house_only.php - b.nep_only.php + b.increased.php - b.decreased.php + b.scope_review.php;
    check("bridge identity house_only − nep_only + increased − decreased + scope_review = net", identity === b.net_php, `${peso(identity)} vs ${peso(b.net_php)}`);
    check("bridge net equals House − NEP of the parquet rows", b.net_php === houseSum - nepSum, `${peso(b.net_php)} vs ${peso(houseSum - nepSum)}`);
    const totalsHouse = b.house_stage === "hgab3" ? meta.totals.hgab3_php : meta.totals.hgab2_php;
    check("bridge net equals totals House − NEP (identity holds on the compared population, no exceptions)", totalsHouse != null && b.net_php === totalsHouse - meta.totals.nep_php,
      `${peso(b.net_php)} vs ${peso(totalsHouse)} − ${peso(meta.totals.nep_php)}`);
    check("bridge house_stage is hgab3 for DPWH, hgab2 for annexes", b.house_stage === (key === "dpwh" ? "hgab3" : "hgab2"));
    const byGroup = Object.fromEntries((await rows(`
      SELECT CASE
        WHEN trace LIKE '%segment_scope_review%' THEN 'scope_review'
        WHEN trace LIKE '%house_only_candidate%' OR trace IN ('fuzzy_candidate', 'ambiguous') THEN 'house_only'
        WHEN trace LIKE '%nep_only_candidate%' THEN 'nep_only'
        WHEN trace LIKE '%candidate_increase%' THEN 'increased'
        WHEN trace LIKE '%candidate_decrease%' THEN 'decreased'
        WHEN trace LIKE '%amount_same%' THEN 'unchanged'
        WHEN ${b.house_stage}_php IS NOT NULL AND nep_php IS NULL THEN 'house_only'
        WHEN nep_php IS NOT NULL AND ${b.house_stage}_php IS NULL THEN 'nep_only'
        WHEN delta_php > 0 THEN 'increased' WHEN delta_php < 0 THEN 'decreased' ELSE 'unchanged' END g, count(*) FROM ${P} GROUP BY 1`)).map((r) => [String(r[0]), num(r[1])]));
    const groupBad = GROUPS.filter((g) => (byGroup[g] ?? 0) !== b[g].rows);
    check("bridge cell row counts match the parquet partition by trace", groupBad.length === 0, groupBad.map((g) => `${g}: parquet ${byGroup[g] ?? 0} vs bridge ${b[g].rows}`).join("; "));
    // One-sided rows must be House-/NEP-only candidates — except HFEP cells printed on one side of a paired facility,
    // which the workbench books as 0-base adjustments and the importer flags.
    const oneSided = num((await one(`SELECT count(*) FROM ${P}
      WHERE (${b.house_stage}_php IS NULL) <> (nep_php IS NULL)
        AND trace NOT LIKE '%house_only_candidate%' AND trace NOT LIKE '%nep_only_candidate%' AND trace NOT IN ('fuzzy_candidate', 'ambiguous')
        AND NOT (flags LIKE '%column_added%' OR flags LIKE '%column_dropped%')`))[0]);
    check("every one-sided row is a House-/NEP-only candidate (HFEP column_added/column_dropped excepted)", oneSided === 0, `${oneSided} rows`);
    const pairedNull = num((await one(`SELECT count(*) FROM ${P} WHERE (trace LIKE '%amount_same%' OR trace LIKE '%candidate_increase%' OR trace LIKE '%candidate_decrease%' OR trace LIKE '%segment_scope_review%') AND delta_php IS NULL`))[0]);
    check("every paired row carries delta_php", pairedNull === 0, `${pairedNull} rows`);
    if (mainWs) {
      const w = mainWs.find((x) => x.key === key);
      const bad: string[] = [];
      if (!w) bad.push("workspace missing");
      else {
        const pairs: Array<[string, number, number]> = [
          ["house_only php", b.house_only.php, w.insertions.amount_php], ["house_only rows", b.house_only.rows, w.insertions.comparison_rows ?? w.insertions.count],
          ["nep_only php", b.nep_only.php, w.deletions.amount_php], ["nep_only rows", b.nep_only.rows, w.deletions.comparison_rows ?? w.deletions.count],
          ["unchanged php", b.unchanged.php, w.unchanged.amount_php], ["unchanged rows", b.unchanged.rows, w.unchanged.comparison_rows ?? w.unchanged.count],
          ["increased php", b.increased.php, w.adjustments.increased_php], ["increased rows", b.increased.rows, w.adjustments.increased_count],
          ["decreased php", b.decreased.php, w.adjustments.reduced_php], ["decreased rows", b.decreased.rows, w.adjustments.reduced_count],
          ["scope_review php", b.scope_review.php, w.scope_review?.net_php ?? 0], ["scope_review rows", b.scope_review.rows, w.scope_review?.count ?? 0],
          ["net php", b.net_php, w.delta_php],
        ];
        for (const [name, a, x] of pairs) if (a !== x) bad.push(`${name} ${a} vs ${x}`);
      }
      check("bridge equals the workbench main_overview_2027.json", bad.length === 0, bad.join("; "));
    } else {
      process.stdout.write("  · main_overview comparison skipped (no --src checkout)\n");
    }

    // Documents cited by rows.
    const cited = (await rows(`SELECT DISTINCT d FROM (SELECT nep_doc d FROM ${P} UNION SELECT hgab2_doc FROM ${P} UNION SELECT hgab3_doc FROM ${P}) WHERE d IS NOT NULL`)).map((r) => String(r[0]));
    const unregistered = cited.filter((k) => !docKeys.has(k));
    check("every document key cited by a row is registered and listed on the dataset", unregistered.length === 0 && cited.every((k) => meta.documents.nep.includes(k) || meta.documents.house.includes(k)), `${cited.join(",")} (unregistered: ${unregistered.join(",") || "none"})`);
    const pageless = num((await one(`SELECT count(*) FROM ${P} WHERE (nep_doc IS NOT NULL AND nep_page IS NULL) OR (hgab2_doc IS NOT NULL AND hgab2_page IS NULL) OR (hgab3_doc IS NOT NULL AND hgab3_page IS NULL)`))[0]);
    check("every cited document carries a page", pageless === 0, `${pageless} rows`);

    // Summary lists.
    const topBad = GROUPS.filter((g) => (summary.top[g]?.length ?? 0) > 25 || (summary.top[g]?.length ?? 0) > b[g].rows);
    check("top lists hold at most 25 rows per bridge group", topBad.length === 0, topBad.join(", "));
    const dimBad = Object.entries(summary.dims).filter(([, d]) => d.reduce((a, x) => a + x.house_php, 0) !== houseSum || d.reduce((a, x) => a + x.nep_php, 0) !== nepSum);
    check("every dimension conserves both stage totals", dimBad.length === 0, dimBad.map(([k]) => k).join(", "));
    check(`controls present (${meta.controls_label})`, summary.controls.length > 0);
  }

  await verifyHousePages(overview, c);

  process.stdout.write("\nreconciliation against our FY2027 NEP tree\n");
  const R = overview.reconciliation;
  const mismatches = R.filter((r) => r.status === "mismatch");
  check("reconciliation rows exist for every dataset", DATASETS.every((d) => R.some((r) => r.dataset === d)));
  check("no reconciliation mismatch", mismatches.length === 0, mismatches.map((r) => `${r.dataset}: ${r.check} (${peso(r.ours_php)} vs ${peso(r.theirs_php)})`).join("\n      "));
  const pick = (dataset: DatasetKey, startsWith: string) => R.find((r) => r.dataset === dataset && r.check.startsWith(startsWith));
  check("DPWH new appropriations reconcile exactly to ₱642,612,015,000", pick("dpwh", "DPWH total")?.status === "exact" && pick("dpwh", "DPWH total")?.theirs_php === EXPECTED.dpwh.printed_nep);
  check("capital outlays and the six operations programs are exact", pick("dpwh", "DPWH capital outlays")?.status === "exact" && R.filter((r) => r.dataset === "dpwh" && r.check.startsWith("Program total:")).length === 6 && R.filter((r) => r.dataset === "dpwh" && r.check.startsWith("Program total:")).every((r) => r.status === "exact"));
  check("45 printed PAP controls (program lines) each exact or explained", R.filter((r) => r.dataset === "dpwh" && r.check.startsWith("Program line:")).length === 45 && R.filter((r) => r.check.startsWith("Program line:")).every((r) => r.status === "exact" || r.status === "explained"));
  check("FMR activity, HFEP capital outlays and the six NIA sub-programs are exact", pick("fmr", "Farm-to-market roads")?.status === "exact" && pick("hfep", "Health facilities: our construction and equipment budget against the total published")?.status === "exact"
    && R.filter((r) => r.dataset === "nia" && r.check.startsWith("Irrigation program:")).length === 6 && R.filter((r) => r.dataset === "nia").every((r) => r.status === "exact"));
  const t = { exact: 0, explained: 0, mismatch: 0, info: 0 } as Record<string, number>;
  for (const r of R) t[r.status] = (t[r.status] ?? 0) + 1;
  process.stdout.write(`  ${t.exact} exact · ${t.explained} explained · ${t.info} info · ${t.mismatch} mismatch\n`);

  // The workbench Overview's candidate-change table (overview.json candidate_changes).
  await verifyCandidateChanges(c);

  // -------------------------------------------------------------------------
  // Districts index (the DEO lens)
  // -------------------------------------------------------------------------
  process.stdout.write("\ndistricts.json (DEO lens)\n");
  const districtsPath = resolve(OUT, "districts.json");
  check("districts.json present", existsSync(districtsPath), districtsPath);
  if (existsSync(districtsPath)) {
    const D = readJson<DistrictIndex>(districtsPath);
    const offices = Object.values(D.offices);
    const slotOf = (o: OfficeHistory, stage: FiscalStage, fy: number) => o.years.find((y) => y.stage === stage && y.fy === fy);
    const sumOrNull = (xs: Array<number | null | undefined>) => { const p = xs.filter((x): x is number => x != null); return p.length ? p.reduce((a, b) => a + b, 0) : null; };

    check("fiscal year 2027, source commit equals the overview's, crosswalk 2.1.0 with 254 districts", D.fiscal_year === 2027 && D.source_commit === overview.source_commit && D.crosswalk.schema_version === "2.1.0" && D.crosswalk.districts === EXPECTED_DISTRICTS.districts,
      `${D.fiscal_year} ${D.source_commit} ${D.crosswalk.schema_version} ${D.crosswalk.districts}`);
    check("terms equal CONGRESS_TERMS in the contract", JSON.stringify(D.terms) === JSON.stringify(contractTerms(CONTRACT)));
    const ids = D.districts.map((d) => d.id);
    check(`${EXPECTED_DISTRICTS.districts} district cards with unique ids`, ids.length === EXPECTED_DISTRICTS.districts && new Set(ids).size === ids.length, `${ids.length} cards, ${new Set(ids).size} distinct`);
    const idSet = new Set(ids);
    const badRefs = D.districts.flatMap((d) => d.office_ids.filter((o) => !D.offices[o]).map((o) => `${d.id}→${o}`));
    check("every office_ids entry exists in offices", badRefs.length === 0, badRefs.join(", "));
    const orphan = offices.filter((o) => !D.districts.some((d) => d.office_ids.includes(o.id)));
    check("every office appears on at least one card", orphan.length === 0, orphan.map((o) => o.id).join(", "));
    const inconsistent = offices.filter((o) => o.district_ids.some((x) => !idSet.has(x) || !D.districts.find((d) => d.id === x)!.office_ids.includes(o.id))
      || D.districts.some((d) => d.office_ids.includes(o.id) && !o.district_ids.includes(d.id)));
    check("office.district_ids and card.office_ids agree both ways", inconsistent.length === 0, inconsistent.map((o) => o.id).join(", "));
    const badTier = offices.filter((o) => o.tier !== (o.district_ids.length === 1 ? "A" : "B"));
    check("tier is A exactly when the office serves one district", badTier.length === 0, badTier.map((o) => o.id).join(", "));
    check("office kinds are DEO, sub-DEO or regional_group; BARMM is the regional_group", offices.every((o) => ["district_engineering_office", "sub_district_engineering_office", "regional_group"].includes(o.kind)) && offices.filter((o) => o.kind === "regional_group").map((o) => o.name).join() === "BARMM");

    // Years: nine slots in order, null never 0, integers.
    const badShape = offices.filter((o) => o.years.length !== 9 || o.years.some((y, i) => y.fy !== DISTRICT_SLOTS[i].fy || y.stage !== DISTRICT_SLOTS[i].stage));
    check("years has exactly nine slots in order (FY2020–2026 gaa, FY2027 nep, FY2027 hgab3)", badShape.length === 0, badShape.map((o) => o.id).join(", "));
    const zeroOrFrac = offices.filter((o) => o.years.some((y) => y.php === 0 || (y.php != null && !Number.isInteger(y.php)) || (y.php != null && y.matched_label == null)));
    check("php is null or a non-zero integer, and every amount names its matched label", zeroOrFrac.length === 0, zeroOrFrac.map((o) => o.id).join(", "));
    const badCongress = offices.filter((o) => o.by_congress.length !== D.terms.length || o.by_congress.some((b, i) => {
      const term = D.terms[i];
      const counted = o.years.filter((y) => y.stage === "gaa" && y.php != null && term.years.includes(y.fy));
      return b.congress !== term.congress || JSON.stringify(b.years_counted) !== JSON.stringify(counted.map((y) => y.fy)) || b.gaa_php !== sumOrNull(counted.map((y) => y.php));
    }));
    check("by_congress sums exactly the GAA years present per term (null when none)", badCongress.length === 0, badCongress.map((o) => o.id).join(", "));

    // Residual identity per slot, and the office side ties to deo_php.
    const badResidualShape = D.residual.length !== 9 || D.residual.some((r, i) => r.fy !== DISTRICT_SLOTS[i].fy || r.stage !== DISTRICT_SLOTS[i].stage);
    check("residual has the same nine slots in order", !badResidualShape);
    const badIdentity = D.residual.filter((r) => r.deo_php + r.central_office_php + r.regional_offices_php + r.unmatched_php + r.no_office_php + r.office_change_php !== r.total_php
      || ((r.stage !== "hgab3") && (r.office_change_php !== 0 || r.office_change_rows !== 0 || r.no_office_php !== 0 || r.no_office_rows !== 0)));
    check("residual identity deo + central + regional + unmatched + no_office + office_change = total on every slot; the last two are 0 outside the House bill slot", badIdentity.length === 0, badIdentity.map((r) => `${r.stage} ${r.fy}`).join(", "));
    const badDeo = D.residual.filter((r) => offices.reduce((a, o) => a + (slotOf(o, r.stage, r.fy)?.php ?? 0), 0) !== r.deo_php);
    check("Σ offices' php equals deo_php on every slot (so Σ offices + residual = total)", badDeo.length === 0, badDeo.map((r) => `${r.stage} ${r.fy}`).join(", "));
    const h3 = D.residual.find((r) => r.stage === "hgab3")!, nepR = D.residual.find((r) => r.stage === "nep")!;
    check("HGAB 3R total ₱587,075,661,000 and FY2027 NEP total ₱643,953,276,000", h3.total_php === EXPECTED_DISTRICTS.hgab3_total && nepR.total_php === EXPECTED_DISTRICTS.nep_total, `${peso(h3.total_php)} / ${peso(nepR.total_php)}`);
    check("HGAB 3R slot has no unmatched money (every printed DEO joined)", h3.unmatched_php === 0 && h3.unmatched_labels.length === 0, `${peso(h3.unmatched_php)} ${h3.unmatched_labels.join(", ")}`);
    const gaaTotalsPath = resolve(GAA, "yearly_totals.json");
    if (existsSync(gaaTotalsPath)) {
      const yt = readJson<{ data: Array<{ year: number; amount: number }> }>(gaaTotalsPath);
      const badGaa = D.residual.filter((r) => r.stage === "gaa" && r.total_php !== Math.round(yt.data.find((d) => d.year === r.fy)?.amount ?? NaN) * 1000);
      check("GAA slot totals equal yearly_totals.json ×1000", badGaa.length === 0, badGaa.map((r) => String(r.fy)).join(", "));
    } else {
      process.stdout.write(`  · GAA yearly totals comparison skipped (${gaaTotalsPath} not found)\n`);
    }
    const residualLeak = D.residual.filter((r) => r.unmatched_labels.some((l) => /^central office$/i.test(l) || /regional office/i.test(l)));
    check("unmatched_labels never contain Central Office or regional labels", residualLeak.length === 0);
    const noDivide = offices.filter((o) => o.tier === "B").every((o) => o.years.every((y) => y.php == null || Number.isInteger(y.php)));
    check("Tier B figures are whole, undivided amounts", noDivide);

    // FY2027 block: bridge identity per office and tie-out to the parquet by printed office label.
    const withBlock = offices.filter((o) => o.fy2027);
    const badBridge = withBlock.filter((o) => {
      const f = o.fy2027!, b = f.bridge;
      if (!b || b.house_stage !== "hgab3") return true;
      const identity = b.house_only.php - b.nep_only.php + b.increased.php - b.decreased.php + b.scope_review.php;
      return identity !== b.net_php || b.net_php !== (f.hgab3_php ?? 0) - (f.nep_php ?? 0) || f.hgab3_php !== slotOf(o, "hgab3", 2027)?.php;
    });
    check("per-office bridge identity holds and nets to hgab3 − nep (hgab3 equals the hgab3 slot)", badBridge.length === 0, badBridge.map((o) => o.id).join(", "));
    const dp = resolve(OUT, "dpwh", "projects.parquet");
    lens = await recomputeLens(c, resolve(SRC, "DEO2LEG/outputs/deo_leg_crosswalk.json"), dp);
    const heldOut = lens ? [...lens.change.keys(), ...lens.noOffice] : [...D.office_change.row_ids, ...D.no_office.row_ids];
    const heldOutSql = heldOut.length ? `WHERE id NOT IN (${heldOut.map((x) => `'${q(x)}'`).join(", ")})` : "";
    if (existsSync(dp)) {
      const byOffice = new Map((await rows(`SELECT office, sum(nep_php), sum(hgab2_php), sum(hgab3_php), count(*) FROM read_parquet('${q(dp)}') ${heldOutSql} GROUP BY 1`)).map((r) => [String(r[0]), r.slice(1).map((v) => (v == null ? null : num(v)))]));
      const badTie = withBlock.filter((o) => {
        const label = slotOf(o, "hgab3", 2027)?.matched_label;
        const p = label ? byOffice.get(label) : undefined;
        return !p || p[0] !== o.fy2027!.nep_php || p[1] !== o.fy2027!.hgab2_php || p[2] !== o.fy2027!.hgab3_php;
      });
      check("fy2027 nep/hgab2/hgab3 equal the parquet sums for the printed office label, office-change and no-office lines left out", badTie.length === 0, badTie.map((o) => o.id).join(", "));
      const nepOps = withBlock.reduce((a, o) => a + (o.fy2027!.nep_php ?? 0), 0);
      const parquetNep = [...byOffice.values()].reduce((a, p) => a + (p[0] ?? 0), 0);
      const nonDeoNep = [...byOffice].filter(([l]) => /^central office$/i.test(l) || /regional office/i.test(l)).reduce((a, [, p]) => a + (p[0] ?? 0), 0);
      const changeNep = num((await rows(`SELECT coalesce(sum(nep_php), 0) FROM read_parquet('${q(dp)}') WHERE id IN (${heldOut.map((x) => `'${q(x)}'`).join(", ") || "''"})`))[0][0]);
      check(`Σ offices' fy2027.nep_php + Central Office + regional + office change and no office (${peso(changeNep)}) = NEP operations total ₱572,924,074,000`,
        nepOps + nonDeoNep === parquetNep && parquetNep + changeNep === EXPECTED.dpwh.nep && changeNep === D.office_change.nep_php + D.no_office.nep_php, `${peso(nepOps)} + ${peso(nonDeoNep)} + ${peso(changeNep)}`);
      const labels = new Set([...byOffice.keys()].filter((l) => !/^central office$/i.test(l) && !/regional office/i.test(l)));
      const joined = new Set(withBlock.map((o) => slotOf(o, "hgab3", 2027)?.matched_label));
      check(`every printed DEO in the parquet is on a card (${labels.size} labels)`, [...labels].every((l) => joined.has(l)), [...labels].filter((l) => !joined.has(l)).join(", "));
      await checkLens(D, lens);
    }

    // Cards: headline sums, attribution, co-served, labels.
    const ledgerOffices = (d: DistrictCard) => d.office_ids.map((o) => D.offices[o]).filter((o) => o && o.kind !== "regional_group" && (o.years.some((y) => y.php != null) || o.fy2027));
    const badHeadline = D.districts.filter((d) => {
      const lo = ledgerOffices(d);
      return d.headline.fy2026_gaa_php !== sumOrNull(lo.map((o) => slotOf(o, "gaa", 2026)?.php)) || d.headline.fy2027_nep_php !== sumOrNull(lo.map((o) => slotOf(o, "nep", 2027)?.php)) || d.headline.fy2027_hgab3_php !== sumOrNull(lo.map((o) => slotOf(o, "hgab3", 2027)?.php));
    });
    check("headline sums equal the serving offices' undivided values", badHeadline.length === 0, badHeadline.map((d) => d.id).join(", "));
    const badAttr = D.districts.filter((d) => {
      const tiers = [...new Set(ledgerOffices(d).map((o) => o.tier))];
      const want = !tiers.length ? "none" : tiers.length > 1 ? "mixed" : tiers[0];
      return d.attribution !== want || (want === "none") !== (d.headline.fy2026_gaa_php == null && d.headline.fy2027_nep_php == null && d.headline.fy2027_hgab3_php == null);
    });
    check("attribution is A/B/mixed by the serving offices' tiers, none only when no ledger exists", badAttr.length === 0, badAttr.map((d) => d.id).join(", "));
    const badCo = D.districts.filter((d) => {
      const want = [...new Set(d.office_ids.flatMap((o) => (D.offices[o]?.kind === "regional_group" ? [] : D.offices[o]?.district_ids ?? [])))].filter((x) => x !== d.id).sort();
      return JSON.stringify(want) !== JSON.stringify(d.co_served_district_ids);
    });
    check("co_served_district_ids lists every other district sharing an engineering office", badCo.length === 0, badCo.map((d) => d.id).join(", "));
    const badLabel = D.districts.filter((d) => d.label !== `${d.jurisdiction}, ${d.district_label}` || !/ District$/.test(d.district_label));
    check('labels read "<Jurisdiction>, <Nth|Lone> District"', badLabel.length === 0, badLabel.map((d) => d.label).join("; "));

    // Representatives.
    const reps = D.districts.map((d) => d.representative);
    const resolved = reps.filter((r): r is Representative => !!r && r.status === "resolved");
    const ambiguous = reps.filter((r): r is Representative => !!r && r.status === "ambiguous");
    const seatJoined = (r: Representative | null) => !!r && (r.status === "resolved" ? r.juris_id != null : !!r.candidates?.length && r.candidates.every((x) => x.juris_id != null));
    const matched = reps.filter(seatJoined).length;
    const unmatchedNames = D.districts.filter((d) => !seatJoined(d.representative)).flatMap((d) => d.representative
      ? (d.representative.status === "resolved" ? [d.representative.name] : (d.representative.candidates ?? []).filter((x) => x.juris_id == null).map((x) => `${x.name} (candidate)`))
      : [`${d.label}: no representative`]);
    check(`representatives joined to bills.juris.ph on ≥ ${EXPECTED_DISTRICTS.min_matched} of 254 seats (${matched} joined; unmatched: ${unmatchedNames.join("; ") || "none"})`,
      matched >= EXPECTED_DISTRICTS.min_matched && D.representatives_source.matched === matched && D.representatives_source.unmatched === EXPECTED_DISTRICTS.districts - matched,
      `index says ${D.representatives_source.matched}/${D.representatives_source.unmatched}`);
    check("every resolved representative carries a member code and congress.gov.ph profile; ambiguous seats carry ≥ 2 candidates and choose none",
      resolved.every((r) => r.member_code && r.profile_url) && ambiguous.every((r) => (r.candidates?.length ?? 0) >= 2 && r.member_code == null && r.juris_id == null && r.portrait_url == null));
    const portraits = [...resolved, ...ambiguous.flatMap((r) => r.candidates ?? [])].filter((r) => r.portrait_url);
    check(`every portrait carries attribution and licence (${portraits.length} portraits)`, portraits.every((r) => r.portrait_attribution && r.portrait_license && r.portrait_url!.startsWith("https://juris-assets.bettergov.ph/")));
    if (PROBE_PORTRAITS && portraits[0]?.portrait_url) {
      // The portal is served with Cross-Origin-Embedder-Policy: require-corp, so cross-origin images need
      // Cross-Origin-Resource-Policy (or CORS). Reported, not asserted: the asset host is outside this tree.
      try {
        const res = await fetch(portraits[0].portrait_url, { method: "HEAD" });
        const corp = res.headers.get("cross-origin-resource-policy"), acao = res.headers.get("access-control-allow-origin");
        process.stdout.write(`  · portrait host probe: HTTP ${res.status}; Cross-Origin-Resource-Policy ${corp ?? "absent"}; Access-Control-Allow-Origin ${acao ?? "absent"} — ${corp || acao ? "embeddable under COEP require-corp" : "BLOCKED under this site's COEP require-corp until the host sends Cross-Origin-Resource-Policy: cross-origin"}\n`);
      } catch (e) {
        process.stdout.write(`  · portrait host probe failed: ${(e as Error).message}\n`);
      }
    }
    const jurisCache = resolve(OUT, "juris-authors.json");
    check("juris-authors.json cached with the fetched_at the index cites", existsSync(jurisCache) && readJson<{ fetched_at: string }>(jurisCache).fetched_at === D.representatives_source.fetched_at);
    check("representatives_source notice says no per-member page exists and names the directory URL", /no per-member page/i.test(D.representatives_source.notice) && D.representatives_source.url === "https://bills.juris.ph/api/authors" && D.representatives_source.congress === 20);
    check("scope notes separate the whole-department GAA/NEP basis from the project-only House bill figures, ≤ 25 words each", D.scope_notes.length >= 3 && D.scope_notes.some((s) => /whole department/i.test(s)) && D.scope_notes.some((s) => /named projects only/i.test(s)) && D.scope_notes.every((s) => words(s) <= 25),
      D.scope_notes.filter((s) => words(s) > 25).map((s) => `${words(s)} words: ${s}`).join("; "));
    const longNotes = offices.flatMap((o) => o.notes.filter((n) => words(n) > 25).map((n) => `${o.id}: ${n}`));
    check("office notes are plain sentences of at most 25 words", longNotes.length === 0, longNotes.slice(0, 3).join("; "));
    for (const r of D.residual) process.stdout.write(`  ${r.stage.padEnd(5)} FY${r.fy}: residual ${((1 - r.deo_php / r.total_php) * 100).toFixed(1)}% · unmatched ${peso(r.unmatched_php)}${r.unmatched_labels.length ? ` (${r.unmatched_labels.length} labels)` : ""}\n`);
  }

  await verifyLeaderboard(overview, c, lens);
  await verifyLineDownloads(c);
  verifyLineSources();
  verifyWholeBillSummary();
  verifyNepBrowserGap();
  verifyDpwhProjectsVsWhole();

  await verifyChangesList(overview, c);
  verifyNotIgnorantPage();
  await verifyLetters(overview, c);
  await verifyHistory(c);
  await verifyMpbYears(c);
  verifyMpbCompare(check, { out: OUT, words, readerCopyHits });
  await verifyContractors(c, check, { out: OUT, gaa: GAA, contracts: CONTRACTS, words, readerCopyHits });
  verifyMpbBoards(check, { out: OUT, words, readerCopyHits });
  verifyMpbDocuments(check, { out: OUT, readerCopyHits });
  await verifyParties(c, check, { out: OUT, words, readerCopyHits });
  await verifyLocations(overview, c);
  await verifyRedFlags(c, check, { out: OUT, words, readerCopyHits });
  await verifyFap(c, check, { out: OUT, data: resolve(GAA, ".."), words, readerCopyHits });
  await verifyDocuments(c, check, { out: OUT });

  if (D1_MODE === "local") await verifyD1(overview, c);

  c.closeSync(); db.closeSync();
  process.stdout.write(`\n${checks - failures}/${checks} checks passed${failures ? ` — ${failures} FAILED` : ""}\n`);
  if (failures) process.exit(1);
}

// ---------------------------------------------------------------------------
// Office lens (DEO2LEG/README.md condition 3), recomputed on its own code path
// ---------------------------------------------------------------------------
//
// The source's rule (analysis/web/buildCongressIndex.mjs `classifyRow`): a 2027 DPWH line belongs to an office group
// only when every side that lists an office names offices of that one group (group = engineering offices serving the
// same district set). No group at all is residual (Central/regional); anything else is `office_change`, held out of
// every office and of the residual. Written again here from the rule, not imported from the builder.

const EXPECTED_LENS = {
  group: 13_547, residual: 3_996, office_change: 67, cross: 10, one_side: 57, nep: 4_076_737_000, hgab3: 3_667_373_000,
  /** Third-reading repeated_key sides whose grouped records repeat no office: `no_office`, residual as upstream. */
  no_office: ["house-reading:12949", "house-reading:15005", "house-reading:8092"], no_office_house: 199_000_000,
  /** The source's own figures (its congressModel test pins the residual and office change). */
  upstream: { residual_rows: 3_999, residual_nep: 447_727_490_000, residual_house: 408_582_191_000, office_change_rows: 67, card_rows: 13_547, card_house: 174_826_097_000 },
};
type LensKind = "group" | "residual" | "office_change" | "no_office" | "no_stage";
interface LensCheck {
  kind: Map<string, LensKind>;
  group: Map<string, string>;
  change: Map<string, { cross: boolean; oneSide: boolean; nep: number; h2: number; h3: number; offices: Set<string> }>;
  noOffice: string[];
  officeGroup: Map<string, string>;
  label: Map<string, string>;
  amounts: Map<string, { nep: number; h3: number; trace: string }>;
}

/** project_offices.mjs canonicalOffice(), written out again for the verifier. */
function lensCanonical(v: unknown): string {
  if (v == null || v === "") return "";
  let t = String(v).normalize("NFKC").trim().replace(/\s+/g, " ");
  for (let before = ""; before !== t;) { before = t; t = t.replace(/(\p{L})\s*ñ\s*(\p{L})/gu, "$1ñ$2"); }
  if (/District Engineering Office$/i.test(t)) t = t.replace(/\s*-\s*/g, " ").replace(/\s+/g, " ");
  t = t.replace(/^(Regional Office )([IVXLC]+)([AB])$/i, (_m, a: string, b: string, l: string) => `${a}${b.toUpperCase()}-${l.toUpperCase()}`);
  for (const [bad, good] of [[/Marindugue/gi, "Marinduque"], [/Siguijor/gi, "Siquijor"], [/Occidenatal/gi, "Occidental"], [/Batagas/gi, "Batangas"], [/Ilolilo/gi, "Iloilo"]] as Array<[RegExp, string]>) t = t.replace(bad, good);
  return t;
}

async function recomputeLens(c: DuckDBConnection, crosswalkPath: string, parquetPath: string): Promise<LensCheck | null> {
  if (!existsSync(crosswalkPath) || !existsSync(parquetPath)) return null;
  const cw = readJson<{ offices: Record<string, { name: string; type: string; aliases?: string[]; legislativeDistrictIds?: string[]; evidence?: { inAllocationTable?: boolean } }> }>(crosswalkPath);
  const joinKey = (name: string) => lensCanonical(name || "").replace(/\bsub[\s-]*deo\b/gi, "sub district engineering office").replace(/\bDEO\b/gi, "district engineering office")
    .replace(/[-\u2010-\u2015]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const engineering = Object.entries(cw.offices).filter(([, o]) => o.type === "district_engineering_office" || o.type === "sub_district_engineering_office");
  const byKey = new Map<string, Set<string>>();
  for (const [id, o] of engineering) for (const n of [o.name, ...(o.aliases ?? [])]) { const k = joinKey(n); if (k) byKey.set(k, (byKey.get(k) ?? new Set()).add(id)); }
  const officeGroup = new Map(engineering.filter(([, o]) => o.evidence?.inAllocationTable && (o.legislativeDistrictIds ?? []).length)
    .map(([id, o]) => [id, `office-group:${[...o.legislativeDistrictIds!].sort().join("+")}`] as [string, string]));
  const resolveName = (name: string) => {
    const ids = [...(byKey.get(joinKey(name)) ?? [])];
    const groups = [...new Set(ids.map((i) => officeGroup.get(i)).filter((g): g is string => !!g))];
    return groups.length === 1 ? { group: groups[0], offices: ids.filter((i) => officeGroup.get(i) === groups[0]) } : null;
  };
  type Side = { office?: string; office_canonical?: string; records?: Side[] } | null | undefined;
  const out: LensCheck = { kind: new Map(), group: new Map(), change: new Map(), noOffice: [], officeGroup, label: new Map(), amounts: new Map() };
  const all = (await c.runAndReadAll(`SELECT id, office, trace, nep_php, hgab2_php, hgab3_php, record_json FROM read_parquet('${q(parquetPath)}')`)).getRows();
  for (const r of all) {
    const id = String(r[0]);
    const rec = JSON.parse(String(r[6])) as { third?: Side; nep?: Side };
    // A side with grouped records is read from its records only, as the source does.
    const namesOf = (side: Side): string[] => (side ? (side.records ?? [side]).map((x) => x?.office_canonical ?? x?.office ?? "").filter((x) => x !== "") : []);
    const sides = [rec.third, rec.nep].filter((x) => x);
    const names = sides.flatMap(namesOf);
    const resolved = names.map(resolveName);
    const groups = new Set(resolved.filter((x) => x).map((x) => x!.group));
    const some = resolved.some((x) => !x);
    const kind: LensKind = !sides.length ? "no_stage" : !names.length ? "no_office" : groups.size === 1 && !some ? "group" : groups.size === 0 ? "residual" : "office_change";
    out.kind.set(id, kind);
    out.label.set(id, String(r[1]));
    out.amounts.set(id, { nep: r[3] == null ? 0 : num(r[3]), h3: r[5] == null ? 0 : num(r[5]), trace: String(r[2]) });
    if (kind === "group") out.group.set(id, [...groups][0]);
    if (kind === "no_office") out.noOffice.push(id);
    if (kind === "office_change") out.change.set(id, {
      cross: groups.size > 1, oneSide: some, nep: r[3] == null ? 0 : num(r[3]), h2: r[4] == null ? 0 : num(r[4]), h3: r[5] == null ? 0 : num(r[5]),
      offices: new Set(resolved.flatMap((x) => x?.offices ?? [])),
    });
  }
  return out;
}

async function checkLens(D: DistrictIndex, L: LensCheck | null): Promise<void> {
  if (!L) { process.stdout.write("  · office lens recomputation skipped (no crosswalk under --src)\n"); return; }
  const n = (k: LensKind) => [...L.kind.values()].filter((x) => x === k).length;
  const change = [...L.change.entries()];
  const sumOf = (f: (x: (typeof change)[number][1]) => number) => change.reduce((a, [, x]) => a + f(x), 0);
  const E = EXPECTED_LENS;
  check(`office lens recomputed: group ${n("group").toLocaleString("en-US")}, residual ${n("residual").toLocaleString("en-US")}, office change ${n("office_change")} (${change.filter(([, x]) => x.cross).length} cross-district, ${change.filter(([, x]) => x.oneSide).length} one side), no office ${n("no_office")}, no stage ${n("no_stage")}`,
    n("group") === E.group && n("residual") === E.residual && n("office_change") === E.office_change && n("no_office") === E.no_office.length && n("no_stage") === 0
      && change.filter(([, x]) => x.cross).length === E.cross && change.filter(([, x]) => x.oneSide).length === E.one_side && sumOf((x) => x.nep) === E.nep && sumOf((x) => x.h3) === E.hgab3);
  const noOff = [...L.noOffice].sort();
  const noOffHouse = noOff.reduce((a, id) => a + L.amounts.get(id)!.h3, 0), noOffNep = noOff.reduce((a, id) => a + L.amounts.get(id)!.nep, 0);
  const h3SlotN = D.residual.find((r) => r.stage === "hgab3")!;
  check(`no-office lines are exactly ${E.no_office.join(", ")} (House ${peso(noOffHouse)}): residual, in the no_office summary and slot, in no office's figures`,
    JSON.stringify(noOff) === JSON.stringify([...E.no_office].sort()) && noOffHouse === E.no_office_house && JSON.stringify([...D.no_office.row_ids].sort()) === JSON.stringify(noOff)
      && D.no_office.rows === noOff.length && D.no_office.hgab3_php === noOffHouse && D.no_office.nep_php === noOffNep && h3SlotN.no_office_php === noOffHouse && h3SlotN.no_office_rows === noOff.length,
    noOff.join(", "));
  const officeOfLabelN = new Map(Object.values(D.offices).filter((o) => o.kind !== "regional_group").map((o) => [o.years.find((y) => y.stage === "hgab3")?.matched_label ?? "", o.id]));
  const wantNoteN = new Map<string, number>();
  for (const id of noOff) { const o = officeOfLabelN.get(L.label.get(id)!); if (o) wantNoteN.set(o, (wantNoteN.get(o) ?? 0) + 1); }
  const badNoteN = Object.values(D.offices).filter((o) => {
    const k = wantNoteN.get(o.id);
    const want = !k ? [] : [k === 1 ? "1 House bill line listed here has no office in the source data; it is left unassigned." : `${k} House bill lines listed here have no office in the source data; they are left unassigned.`];
    return JSON.stringify(o.notes.filter((x) => /no office in the source data/.test(x))) !== JSON.stringify(want);
  });
  check(`offices listing a no-office line carry the note (${wantNoteN.size} offices)`, badNoteN.length === 0, badNoteN.map((o) => o.id).join(", "));
  const OC = D.office_change;
  check(`office_change summary = the recomputed held-out lines (${OC.rows} lines, NEP ${peso(OC.nep_php)}, House ${peso(OC.hgab3_php)})`,
    JSON.stringify([...OC.row_ids].sort()) === JSON.stringify(change.map(([id]) => id).sort()) && OC.rows === change.length && OC.cross_district_rows === change.filter(([, x]) => x.cross).length
      && OC.one_side_rows === change.filter(([, x]) => x.oneSide).length && OC.nep_php === sumOf((x) => x.nep) && OC.hgab2_php === sumOf((x) => x.h2) && OC.hgab3_php === sumOf((x) => x.h3));
  const h3Slot = D.residual.find((r) => r.stage === "hgab3")!;
  check("the House bill residual slot carries the office-change House amount and line count", h3Slot.office_change_php === sumOf((x) => x.h3) && h3Slot.office_change_rows === change.length,
    `${peso(h3Slot.office_change_php)} / ${h3Slot.office_change_rows}`);
  // Booking: kept rows sit with an office of their group (by the House bill's office label); residual rows with Central/regional.
  const officeOfLabel = new Map(Object.values(D.offices).filter((o) => o.kind !== "regional_group").map((o) => [o.years.find((y) => y.stage === "hgab3")?.matched_label ?? "", o.id]));
  const badBooking = [...L.kind].filter(([id, k]) => {
    const office = officeOfLabel.get(L.label.get(id)!);
    if (k === "group") return !office || L.officeGroup.get(office) !== L.group.get(id);
    if (k === "residual") return office != null;
    return false;
  }).map(([id]) => id);
  check("every line kept with a group is booked to an office of that group; every residual line to Central Office or a regional office", badBooking.length === 0, badBooking.slice(0, 5).join(", "));
  const want = new Map<string, { rows: number; nep_php: number; hgab3_php: number; row_ids: string[] }>();
  for (const [id, x] of change) for (const o of x.offices) {
    const w = want.get(o) ?? { rows: 0, nep_php: 0, hgab3_php: 0, row_ids: [] };
    w.rows++; w.nep_php += x.nep; w.hgab3_php += x.h3; w.row_ids.push(id); want.set(o, w);
  }
  const badAnn = Object.values(D.offices).filter((o) => {
    const w = want.get(o.id), got = o.fy2027?.office_change;
    if (!o.fy2027) return !!w;
    const expect = w ? { ...w, row_ids: [...w.row_ids].sort() } : { rows: 0, nep_php: 0, hgab3_php: 0, row_ids: [] };
    const note = !w ? null : w.rows === 1 ? "1 project line changed office between the NEP and the House bill; it is not counted here." : `${w.rows} project lines changed office between the NEP and the House bill; they are not counted here.`;
    const noted = o.notes.filter((x) => /changed office between the NEP and the House bill/.test(x));
    return JSON.stringify(got) !== JSON.stringify(expect) || JSON.stringify(noted) !== JSON.stringify(note ? [note] : []);
  });
  check(`per office, the office-change annotation (lines, NEP, House, ids) and its note recomputed (${want.size} offices named)`, badAnn.length === 0, badAnn.map((o) => o.id).slice(0, 5).join(", "));

  // Against the source's own build, when the checkout is there.
  const builder = resolve(SRC, "analysis/web/buildCongressIndex.mjs");
  if (!existsSync(builder)) { process.stdout.write("  · comparison with the source's buildCongressIndex.mjs skipped (no --src checkout)\n"); return; }
  const mod = await import(pathToFileURL(builder).href) as { buildCongressIndex: (raw: unknown, builtAt: string, prov: null) => {
    residual: { row_ids: string[]; summary: { sources: { nep: { amount_php: number }; house: { amount_php: number } } } };
    office_change: { rows: Array<{ id: string }> }; reconciliation: { row_counts: { residual: number; office_change: number } };
  } };
  const raw = Object.fromEntries([["detail", "analysis/data/comparison_projects_2027.json"], ["overview", "analysis/data/comparison_overview_2027.json"], ["crosswalk", "DEO2LEG/outputs/deo_leg_crosswalk.json"]]
    .map(([k, f]) => [k, readJson<unknown>(resolve(SRC, f))]));
  const up = mod.buildCongressIndex(raw, "verify", null);
  const upChange = new Set(up.office_change.rows.map((r) => r.id)), upRes = new Set(up.residual.row_ids);
  // Ours: residual = Central/regional lines + no-office lines; district offices = h3 slot deo_php.
  const ourRes = [...L.kind].filter(([, k]) => k === "residual" || k === "no_office").map(([id]) => id);
  const ourResHouse = ourRes.reduce((a, id) => a + L.amounts.get(id)!.h3, 0), ourResNep = ourRes.reduce((a, id) => a + L.amounts.get(id)!.nep, 0);
  const slot = D.residual.find((r) => r.stage === "hgab3")!;
  const upCards = (up as unknown as { reconciliation: { row_counts: { cards: number }; cards_total: Record<string, number> } }).reconciliation;
  check(`the source's own build agrees in every cell: district offices ${upCards.row_counts.cards.toLocaleString("en-US")} lines / House ${peso(upCards.cards_total["sources.house.amount_php"])}, residual ${up.reconciliation.row_counts.residual.toLocaleString("en-US")} / ${peso(up.residual.summary.sources.house.amount_php)}, office change ${upChange.size} lines, same ids`,
    upChange.size === change.length && change.every(([id]) => upChange.has(id)) && upRes.size === ourRes.length && ourRes.every((id) => upRes.has(id))
      && up.residual.summary.sources.house.amount_php === ourResHouse && up.residual.summary.sources.nep.amount_php === ourResNep
      && slot.central_office_php + slot.regional_offices_php + slot.unmatched_php + slot.no_office_php === ourResHouse
      && upCards.row_counts.cards === n("group") && upCards.cards_total["sources.house.amount_php"] === slot.deo_php
      && upCards.row_counts.cards === E.upstream.card_rows && slot.deo_php === E.upstream.card_house
      && up.reconciliation.row_counts.residual === E.upstream.residual_rows && up.residual.summary.sources.nep.amount_php === E.upstream.residual_nep
      && up.residual.summary.sources.house.amount_php === E.upstream.residual_house && up.reconciliation.row_counts.office_change === E.upstream.office_change_rows,
    `ours: residual ${ourRes.length} ${peso(ourResHouse)}, offices ${peso(slot.deo_php)}`);
}

// ---------------------------------------------------------------------------
// Leaderboards (npm run build:hgab-leaderboard): leaderboard.json
// ---------------------------------------------------------------------------

const LEADERBOARD_CONTRACT = resolve(arg("leaderboard-contract", "src/lib/hgab-leaderboard.ts"));
const EXPECTED_LEADERBOARD = {
  held: { rows: 389, php: 10_517_119_000 }, fuzzy: { rows: 385, php: 10_395_246_000 }, ambiguous: { rows: 4, php: 121_873_000 },
  deo: { nep: 121_119_847_000, hgab3: 174_826_097_000 }, central: { nep: 447_574_490_000, hgab3: 408_230_191_000 }, regional: { nep: 153_000_000, hgab3: 153_000_000 },
  office_change: { nep: 4_076_737_000, hgab3: 3_667_373_000, rows: 67 }, no_office: { nep: 0, hgab3: 199_000_000, rows: 3 },
  without_office: 5, min_rows: 3, note_words: 20,
};
const OFFICE_KIND_LABELS = { deo: "District engineering offices (DEOs)", central: "Central Office", regional: "Regional offices" } as const;
/** docs/hgab-copy.md: say "NEP", "House bill", "as published". */
const COPY_RULES: ReadonlyArray<[string, RegExp]> = [
  ["printed", /\bprinted\b/i], ["President's proposal", /President[’']s (proposed|proposal)/i], ["proposal", /\bproposals?\b/i], ["HGAB", /\bHGAB\b/],
];
const copyHits = (text: string): string[] => COPY_RULES.filter(([, re]) => re.test(text)).map(([n]) => n);

/** Top-level field names of an exported interface in the leaderboard contract (with the fields it extends). */
function contractFields(src: string, name: string, indent = 2): string[] {
  const m = new RegExp(`export interface ${name}(?: extends (\\w+))? \\{([\\s\\S]*?)\\n\\}`).exec(src);
  if (!m) throw new Error(`interface ${name} not found in ${LEADERBOARD_CONTRACT}`);
  const own = [...m[2].matchAll(new RegExp(`^ {${indent}}([a-z0-9_]+)\\??:`, "gm"))].map((x) => x[1]);
  return m[1] ? [...contractFields(src, m[1]), ...own] : own;
}

// ---------------------------------------------------------------------------
// The line-by-line dataset as downloads (npm run build:hgab-lines): explorer/downloads/
// ---------------------------------------------------------------------------

/**
 * Proof of reference on the line-by-line pages: every line links the page that prints it in the House
 * bill and in the NEP (scripts/hgab-lines/nep_pages.py), and every linked PDF is in the tree.
 */
function verifyLineSources(): void {
  process.stdout.write("\nexplorer pages (proof of reference)\n");
  const dir = resolve(OUT, "explorer", "d");
  if (!existsSync(dir)) return;
  type Ref = [string, number, number, ...unknown[]];
  interface X { n: number; h: number; s: string; p?: Ref; q?: Ref }
  interface N { x?: X[]; c?: N[] }
  const lines: X[] = [];
  const walk = (ns: N[]) => ns.forEach((n) => { lines.push(...(n.x ?? [])); walk(n.c ?? []); });
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    for (const a of readJson<{ agencies: { tree: N[] }[] }>(resolve(dir, f)).agencies) walk(a.tree);
  }
  const hb = lines.filter((x) => x.h > 0);
  const hbMissing = hb.filter((x) => !x.p).length;
  check(`every House bill line links its House bill page (${hb.length.toLocaleString()} lines)`, hbMissing === 0, `${hbMissing} without`);
  const nep = lines.filter((x) => x.n > 0);
  const nepMissing = nep.filter((x) => !x.q).length;
  check(`at least 99.5% of NEP lines link their NEP page (${(nep.length - nepMissing).toLocaleString()} of ${nep.length.toLocaleString()})`,
    nepMissing <= nep.length * 0.005, `${nepMissing} without`);
  const houseOnly = lines.filter((x) => x.s === "house_only" && x.q);
  check("a House-bill-only line's NEP page is marked as the activity's table without it", houseOnly.every((x) => x.q?.[3] === "x"),
    `${houseOnly.filter((x) => x.q?.[3] !== "x").length} unmarked`);
  const docs = new Set(lines.flatMap((x) => [x.p?.[0], x.q?.[0]]).filter((d): d is string => !!d));
  const missingPdf = [...docs].filter((d) => !existsSync(resolve(OUT, "pdf", `${d}.pdf`)));
  check(`every linked PDF is in the tree (${[...docs].sort().join(", ")})`, missingPdf.length === 0, missingPdf.join(", "));
  const badPage = lines.filter((x) => [x.p, x.q].some((r) => r && !(Number.isInteger(r[1]) && r[1] >= 1))).length;
  check("every page reference has a PDF page from 1", badPage === 0, `${badPage} bad`);
}

/** index.json nep_departments: each NEP browser department total reconciles with the line-by-line NEP. */
function verifyNepBrowserGap(): void {
  const ix = readJson<{ departments: Array<{ id: string; nep: number; nep_dept?: string }>;
    nep_departments?: Record<string, { all_funds_php: number; automatic_php: number; automatic: { php: number }[]; new_here_php: number;
      elsewhere: { php: number }[]; explorer_id: string | null }> }>(resolve(OUT, "explorer", "index.json"));
  const nd = ix.nep_departments ?? {};
  const codes = Object.keys(nd);
  const bad = codes.filter((k) => {
    const r = nd[k];
    return r.automatic_php !== r.automatic.reduce((a, x) => a + x.php, 0)
      || r.automatic_php + r.new_here_php + r.elsewhere.reduce((a, x) => a + x.php, 0) !== r.all_funds_php;
  });
  check(`every NEP department's total = automatic appropriations + new appropriations kept here + agencies the bill files elsewhere (${codes.length} departments)`,
    codes.length > 30 && bad.length === 0, bad.join(", "));
  const linked = ix.departments.filter((d) => d.nep_dept);
  const off = linked.filter((d) => nd[d.nep_dept!]?.explorer_id !== d.id || d.nep < nd[d.nep_dept!].new_here_php);
  check(`each explorer department links its NEP department, and holds at least the new appropriations kept there (${linked.length})`,
    linked.length > 30 && off.length === 0, off.map((d) => d.id).join(", "));
}

/**
 * DPWH's project pages compare projects only; its explorer page has all of DPWH. The two reconcile through
 * the bill's two administration and support classes, which is what both pages now say.
 */
function verifyDpwhProjectsVsWhole(): void {
  const dpath = resolve(OUT, "explorer", "d", "department-of-public-works-and-highways.json");
  if (!existsSync(dpath)) return;
  interface N { k: string; l: string; x?: { n: number; h: number }[]; c?: N[] }
  const sum = (n: N): [number, number] => {
    let a = 0, b = 0;
    for (const x of n.x ?? []) { a += x.n; b += x.h; }
    for (const c of n.c ?? []) { const [p, q] = sum(c); a += p; b += q; }
    return [a, b];
  };
  const dept = readJson<{ nep: number; house: number; agencies: { tree: N[] }[] }>(dpath);
  const support: [number, number] = [0, 0];
  const walk = (ns: N[]) => ns.forEach((n) => {
    if (n.k === "class" && /^(General Administration and Support|Support to Operations)$/i.test(n.l)) {
      const [p, q] = sum(n); support[0] += p; support[1] += q;
    } else walk(n.c ?? []);
  });
  dept.agencies.forEach((a) => walk(a.tree));
  const ov = readJson<{ datasets: { key: string; totals: { nep_php: number; hgab3_php: number | null };
    printed?: { nep_new_appropriations_php: number | null; house_new_appropriations_php: number | null } | null }[] }>(resolve(OUT, "overview.json"));
  const ds = ov.datasets.find((d) => d.key === "dpwh");
  const t = ds?.totals;
  // The DPWH pages and the overview card headline "all of DPWH" from the documents' printed totals.
  check("DPWH: the printed whole-agency totals the DPWH pages headline equal all of DPWH in the explorer",
    ds?.printed?.nep_new_appropriations_php === dept.nep && ds?.printed?.house_new_appropriations_php === dept.house,
    `printed ${ds?.printed?.nep_new_appropriations_php} / ${ds?.printed?.house_new_appropriations_php} vs explorer ${dept.nep} / ${dept.house}`);
  check("DPWH: all of DPWH (explorer) minus administration and support = its projects (DPWH pages), in both documents",
    !!t && dept.nep - support[0] === t.nep_php && dept.house - support[1] === t.hgab3_php,
    t ? `NEP ${dept.nep} − ${support[0]} vs ${t.nep_php}; House ${dept.house} − ${support[1]} vs ${t.hgab3_php}` : "no dpwh dataset");
}

/** explorer/summary.json, the overview's whole-bill section: its figures agree with the explorer and the boards. */
function verifyWholeBillSummary(): void {
  process.stdout.write("\nexplorer/summary.json (the overview's whole-bill section)\n");
  const spath = resolve(OUT, "explorer", "summary.json");
  check("explorer/summary.json present (npm run build:hgab-lines)", existsSync(spath), spath);
  if (!existsSync(spath)) return;
  interface Row { label: string; nep_php: number; hgab3_php: number; delta_php: number; delta_pct: number | null; status?: string }
  const S = readJson<{
    totals: { house_bill_php: number; unprogrammed_php: number; house_bill_programmed_php: number; nep_php: number };
    moved: { raised_php: number; cut_php: number };
    lines: { total: number; differ: number; status: Record<string, number> };
    departments: { count: number; up: number; down: number; same: number; top_up: Row[]; top_down: Row[]; top_up_pct: Row[]; top_down_pct: Row[]; pct_floor_php: number };
    lines_up: Row[]; lines_down: Row[]; new_lines: { count: number; php: number; top: Row[] };
  }>(spath);
  const ix = readJson<{ house_total: number; nep_total: number; unprogrammed: number; lines: number }>(resolve(OUT, "explorer", "index.json"));
  const B = readJson<{ departments: Row[]; lines: Row[] }>(resolve(OUT, "explorer", "boards.json"));
  const T = S.totals;
  check("totals equal the explorer index, and without unprogrammed the House bill equals the NEP",
    T.house_bill_php === ix.house_total && T.nep_php === ix.nep_total && T.unprogrammed_php === ix.unprogrammed
      && T.house_bill_programmed_php === T.nep_php && S.lines.total === ix.lines,
    JSON.stringify(T));
  check(`what was raised or added equals what was cut or dropped (${S.moved.raised_php.toLocaleString()} pesos)`,
    S.moved.raised_php === S.moved.cut_php && S.moved.raised_php > 0, `${S.moved.raised_php} vs ${S.moved.cut_php}`);
  const st = S.lines.status;
  const sumStatus = Object.values(st).reduce((a, b) => a + b, 0);
  check("line statuses add up to every line, and the lines that differ are all but same and unprogrammed",
    sumStatus === S.lines.total && S.lines.differ === S.lines.total - (st.same ?? 0) - (st.unprogrammed ?? 0),
    `${sumStatus} vs ${S.lines.total}; differ ${S.lines.differ}`);
  const D = S.departments;
  const byDelta = [...B.departments].sort((a, b) => a.delta_php - b.delta_php);
  const big = B.departments.filter((d) => d.nep_php >= D.pct_floor_php && d.delta_pct != null).sort((a, b) => (a.delta_pct ?? 0) - (b.delta_pct ?? 0));
  const same = (a: Row[], b: Row[]) => JSON.stringify(a.map((r) => r.label)) === JSON.stringify(b.map((r) => r.label));
  check("the department counts and top lists are the leaderboards' (boards.json)",
    D.count === B.departments.length && D.up + D.down + D.same === D.count
      && D.up === B.departments.filter((d) => d.delta_php > 0).length
      && same(D.top_up, byDelta.slice(-5).reverse()) && same(D.top_down, byDelta.slice(0, 5))
      && same(D.top_up_pct, big.slice(-3).reverse()) && same(D.top_down_pct, big.slice(0, 3)),
    `up ${D.up}, down ${D.down}, same ${D.same}`);
  const both = B.lines.filter((l) => l.nep_php && l.hgab3_php).sort((a, b) => a.delta_php - b.delta_php);
  const added = B.lines.filter((l) => l.status === "house_only");
  check("the top lines and the new lines are the leaderboards' (boards.json)",
    same(S.lines_up, both.slice(-5).reverse()) && same(S.lines_down, both.slice(0, 5))
      && S.new_lines.count === added.length && S.new_lines.php === added.reduce((a, l) => a + l.hgab3_php, 0)
      && S.new_lines.top.every((l) => l.nep_php === 0),
    `${S.new_lines.count} new lines vs ${added.length}`);
}

async function verifyLineDownloads(c: DuckDBConnection): Promise<void> {
  process.stdout.write("\nexplorer/downloads (the line-by-line dataset)\n");
  const dir = resolve(OUT, "explorer", "downloads");
  const mpath = resolve(dir, "manifest.json");
  check("explorer/downloads/manifest.json present (npm run build:hgab-lines)", existsSync(mpath), mpath);
  if (!existsSync(mpath)) return;
  interface F { file: string; bytes: number; sha256: string }
  const M = readJson<{ totals: { house_bill_php: number; house_bill_unprogrammed_php: number; nep_php: number; lines: number; lines_vs_nep: number };
    readme: F; zip: F; files: { key: string; rows: number; csv: F; parquet?: F; columns: Record<string, string> }[] }>(mpath);
  const listed: F[] = [M.readme, M.zip, ...M.files.flatMap((f) => (f.parquet ? [f.csv, f.parquet] : [f.csv]))];
  const badFiles = listed.filter((f) => {
    const p = resolve(dir, f.file);
    return !existsSync(p) || statSync(p).size !== f.bytes || createHash("sha256").update(readFileSync(p)).digest("hex") !== f.sha256;
  });
  check(`every listed file is present with its size and SHA-256 (${listed.length} files)`, badFiles.length === 0, badFiles.map((f) => f.file).join(", "));
  const q = async (sql: string) => (await (await c.runAndReadAll(sql)).getRowObjects())[0] as Record<string, unknown>;
  const csvOf = (key: string) => `read_csv('${resolve(dir, `${key}.csv`).replace(/'/g, "''")}', header = true, sample_size = -1)`;
  const num = (v: unknown) => Number(v ?? 0);
  // Rows and headers equal the manifest; the CSV and the Parquet hold the same rows.
  const badRows: string[] = [];
  for (const f of M.files) {
    const r = await q(`SELECT count(*) AS n FROM ${csvOf(f.key)}`);
    const cols = (await (await c.runAndReadAll(`DESCRIBE SELECT * FROM ${csvOf(f.key)}`)).getRowObjects()).map((x) => String(x.column_name));
    if (num(r.n) !== f.rows || JSON.stringify(cols) !== JSON.stringify(Object.keys(f.columns))) badRows.push(`${f.key}: ${num(r.n)} rows`);
    if (f.parquet) {
      const p = await q(`SELECT count(*) AS n FROM read_parquet('${resolve(dir, f.parquet.file).replace(/'/g, "''")}')`);
      if (num(p.n) !== f.rows) badRows.push(`${f.parquet.file}: ${num(p.n)} rows`);
    }
  }
  check(`every file has the rows and columns its manifest entry and README list (${M.files.length} datasets)`, badRows.length === 0, badRows.join("; "));
  // Totals: the lines add up to the bill; against the NEP, the House side is the bill and NEP plus NEP-only is the NEP.
  const lines = await q(`SELECT sum(amount_php) AS h, count(*) AS n FROM ${csvOf("house-bill-2027-lines")}`);
  const vs = await q(`SELECT sum(house_bill_php) AS h, sum(nep_php) AS n FROM ${csvOf("house-bill-2027-lines-vs-nep")}`);
  const nepOnly = await q(`SELECT sum(nep_php) AS n FROM ${csvOf("nep-2027-lines-not-in-house-bill")}`);
  const unprog = M.totals.house_bill_unprogrammed_php;
  check(`lines add up to the House bill (${num(lines.h).toLocaleString()} pesos, ${num(lines.n).toLocaleString()} lines); against the NEP, the House side is the bill and NEP + NEP-only lines = the NEP; without unprogrammed the two are equal`,
    num(lines.h) === M.totals.house_bill_php && num(vs.h) === M.totals.house_bill_php && num(vs.n) + num(nepOnly.n) === M.totals.nep_php
      && M.totals.house_bill_php - unprog === M.totals.nep_php,
    `lines ${num(lines.h)}, vs-NEP house ${num(vs.h)}, NEP ${num(vs.n)} + ${num(nepOnly.n)} vs ${M.totals.nep_php}, unprogrammed ${unprog}`);
  // The zip holds the README and every CSV.
  const zip = readFileSync(resolve(dir, M.zip.file)).toString("latin1");
  const missingInZip = ["README.md", ...M.files.map((f) => f.csv.file)].filter((n) => !zip.includes(n));
  check("the zip holds README.md and every CSV", missingInZip.length === 0, missingInZip.join(", "));
}

async function verifyLeaderboard(overview: Overview, c: DuckDBConnection, lens: LensCheck | null): Promise<void> {
  process.stdout.write("\nleaderboard.json (leaderboards)\n");
  const path = resolve(OUT, "leaderboard.json");
  check("leaderboard.json present (npm run build:hgab-leaderboard)", existsSync(path), path);
  if (!existsSync(path)) return;
  const LB = { BOARDS, LEADERBOARD_SCHEMA, formatValue, rankByCongress, rankEntries, rankLines, rankMembers, rankRegions };
  type Entry = LeaderEntry;
  type Slice = LeaderSlice;
  const raw = readFileSync(path, "utf8");
  const L = JSON.parse(raw) as LeaderboardData;
  const D = readJson<DistrictIndex>(resolve(OUT, "districts.json"));
  const summary = readJson<Summary>(resolve(OUT, "dpwh", "summary.json"));
  const K = contractD1(CONTRACT);
  const src = readFileSync(LEADERBOARD_CONTRACT, "utf8");
  const sumOrNull = (xs: Array<number | null | undefined>) => { const p = xs.filter((x): x is number => x != null); return p.length ? p.reduce((a, b) => a + b, 0) : null; };
  const close = (a: number | null, b: number | null) => (a == null || b == null ? a === b : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)));
  const isInt = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v);
  const intOrNull = (v: unknown) => v === null || isInt(v);
  const finiteOrNull = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v));
  const strOrNull = (v: unknown) => v === null || typeof v === "string";
  const sameKeys = (o: object, keys: string[]) => JSON.stringify(Object.keys(o).sort()) === JSON.stringify([...keys].sort());
  const byLabel = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });
  const regionKey = (r: string | null) => (r == null ? null : r.replace(/^Region\s+/i, ""));

  // Header and schema (field lists parsed from the contract's interfaces).
  check("schema 1, fiscal year 2027, dataset dpwh, source commit equals districts.json and the overview",
    L.schema === LB.LEADERBOARD_SCHEMA && L.fiscal_year === 2027 && L.dataset === "dpwh" && L.source_commit === D.source_commit && L.source_commit === overview.source_commit && !Number.isNaN(Date.parse(L.built_at)),
    `${L.schema} ${L.fiscal_year} ${L.dataset} ${L.source_commit}`);
  const F = {
    data: contractFields(src, "LeaderboardData"), totals: contractFields(src, "LeaderboardData", 4), entry: contractFields(src, "LeaderEntry"),
    person: contractFields(src, "LeaderPerson"), slice: contractFields(src, "LeaderSlice"), region: contractFields(src, "LeaderRegion"),
  };
  const sliceOk = (s: Slice) => sameKeys(s, F.slice) && F.slice.every((k) => isInt(s[k as keyof Slice]) && s[k as keyof Slice] >= 0);
  const entryOk = (e: Entry) => sameKeys(e, F.entry) && typeof e.key === "string" && (e.tier === "A" || e.tier === "B") && K.regionOrder.includes(e.region) && typeof e.href === "string"
    && Array.isArray(e.offices) && e.offices.length > 0 && e.offices.every((o) => sameKeys(o, ["id", "name"]) && typeof o.id === "string" && typeof o.name === "string")
    && Array.isArray(e.people) && e.people.length > 0 && e.people.every((p) => sameKeys(p, F.person) && typeof p.district_id === "string" && typeof p.district === "string" && typeof p.jurisdiction === "string"
      && typeof p.district_label === "string" && typeof p.region === "string" && strOrNull(p.name) && ["resolved", "ambiguous", "missing"].includes(p.status) && strOrNull(p.portrait_url) && strOrNull(p.portrait_credit)
      && strOrNull(p.portrait_source_url) && strOrNull(p.profile_url) && strOrNull(p.juris_url) && intOrNull(p.bill_count) && Array.isArray(p.leadership_roles) && p.leadership_roles.every((x) => typeof x === "string") && typeof p.href === "string")
    && [e.nep_php, e.hgab3_php, e.delta_php, e.hgab3_rows, e.gaa_total_php].every(intOrNull) && finiteOrNull(e.delta_pct) && finiteOrNull(e.growth_pct)
    && [e.added_php, e.added_rows, e.held_php, e.held_rows, e.dropped_php, e.dropped_rows].every((v) => isInt(v) && v >= 0)
    && sameKeys(e.gaa, ["2020", "2021", "2022", "2023", "2024", "2025", "2026"]) && Object.values(e.gaa).every(intOrNull)
    && Array.isArray(e.gaa_years) && e.gaa_years.every(isInt) && sameKeys(e.congress, ["18", "19", "20"]) && Object.values(e.congress).every(intOrNull)
    && typeof e.reorganised === "boolean" && Array.isArray(e.reorganised_notes) && e.reorganised_notes.every((x) => typeof x === "string")
    && isInt(e.office_change_rows) && e.office_change_rows >= 0 && isInt(e.scope_rows) && e.scope_rows >= 0;
  const badEntries = L.entries.filter((e) => !entryOk(e));
  const badRegions = L.regions.filter((r) => !(sameKeys(r, F.region) && K.regionOrder.includes(r.region) && isInt(r.units) && isInt(r.districts) && isInt(r.delta_php) && intOrNull(r.gaa2026_php)
    && F.slice.every((k) => isInt(r[k as keyof Slice]) && r[k as keyof Slice] >= 0)));
  check(`every field the contract names, and only those, with the right types (${F.entry.length} per entry, ${F.person.length} per person, ${F.slice.length} per slice, ${F.region.length} per region)`,
    sameKeys(L, F.data.filter((k) => k !== "whole_bill" && k !== "mpb")) && sameKeys(L.totals, F.totals) && sameKeys(L.totals.by_office_kind, ["deo", "central", "regional", "office_change", "no_office"]) && sliceOk(L.totals.all)
      && [L.totals.by_office_kind.deo, L.totals.by_office_kind.central, L.totals.by_office_kind.regional].every(sliceOk)
      && [L.totals.by_office_kind.office_change, L.totals.by_office_kind.no_office].every(({ rows, ...rest }) => isInt(rows) && sliceOk(rest))
      && Array.isArray(L.totals.gaa_residual) && L.totals.gaa_residual.every((y) => sameKeys(y, ["fy", "total_php", "deo_php", "central_office_php", "regional_offices_php", "unmatched_php"]) && Object.values(y).every(isInt))
      && [L.totals.units, L.totals.units_tier_a, L.totals.units_tier_b, L.totals.districts].every(isInt) && sameKeys(L.credits, ["portraits", "representatives", "documents"])
      && Object.values(L.credits).every((s) => typeof s === "string" && s.trim().length > 0) && Array.isArray(L.notes) && L.notes.every((s) => typeof s === "string")
      && badEntries.length === 0 && badRegions.length === 0,
    `entries ${badEntries.slice(0, 3).map((e) => e.key).join(", ")} · regions ${badRegions.map((r) => r.region).join(", ")}`);
  const numbers: number[] = [];
  JSON.parse(raw, (_k, v) => { if (typeof v === "number") numbers.push(v); return v; });
  check(`no NaN or Infinity anywhere (${numbers.length.toLocaleString("en-US")} numbers)`, !/\b(NaN|Infinity)\b/.test(raw) && numbers.every(Number.isFinite));

  // The units, recomputed: connected components of engineering offices and the districts they serve.
  const ledger = Object.values(D.offices).filter((o) => o.kind !== "regional_group");
  const ledgerIds = new Set(ledger.map((o) => o.id));
  const servedDistricts = D.districts.filter((d) => d.office_ids.some((id) => ledgerIds.has(id)));
  const unserved = D.districts.filter((d) => !d.office_ids.some((id) => ledgerIds.has(id)));
  const comps: Array<{ offices: string[]; districts: string[] }> = [];
  const seen = new Set<string>();
  for (const start of ledger) {
    if (seen.has(`o:${start.id}`)) continue;
    const comp = { offices: [] as string[], districts: [] as string[] };
    const stack = [`o:${start.id}`];
    seen.add(stack[0]);
    while (stack.length) {
      const n = stack.pop()!;
      const id = n.slice(2);
      const next = n.startsWith("o:") ? (comp.offices.push(id), D.offices[id].district_ids.map((x) => `d:${x}`))
        : (comp.districts.push(id), D.districts.find((d) => d.id === id)!.office_ids.filter((x) => ledgerIds.has(x)).map((x) => `o:${x}`));
      for (const m of next) if (!seen.has(m)) { seen.add(m); stack.push(m); }
    }
    comps.push(comp);
  }
  const compKey = (c: { offices: string[]; districts: string[] }) => (c.districts.length === 1 ? c.districts[0] : `shared:${[...c.offices].sort().join("+")}`);
  const want = new Map(comps.map((x) => [compKey(x), x]));
  const entryOffices = L.entries.flatMap((e) => e.offices.map((o) => o.id));
  check(`every engineering office in exactly one entry, no regional grouping ranked (${ledger.length} offices)`,
    entryOffices.length === ledger.length && new Set(entryOffices).size === ledger.length && entryOffices.every((id) => ledgerIds.has(id)));
  const entryDistricts = L.entries.flatMap((e) => e.people.map((p) => p.district_id));
  check(`people are every district an engineering office serves, once each (${servedDistricts.length}); the other ${unserved.length} are listed as without an office`,
    entryDistricts.length === servedDistricts.length && new Set(entryDistricts).size === servedDistricts.length && servedDistricts.every((d) => entryDistricts.includes(d.id))
      && unserved.length === EXPECTED_LEADERBOARD.without_office && unserved.every((d) => d.attribution === "none")
      && JSON.stringify(L.totals.districts_without_office) === JSON.stringify(unserved.map((d) => ({ id: d.id, label: d.label })).sort((a, b) => byLabel(a.label, b.label)))
      && L.totals.districts === servedDistricts.length,
    `${entryDistricts.length} people, ${unserved.length} without an office`);
  const badUnits = L.entries.filter((e) => {
    const w = want.get(e.key);
    return !w || JSON.stringify([...w.offices].sort()) !== JSON.stringify(e.offices.map((o) => o.id).sort()) || JSON.stringify([...w.districts].sort()) !== JSON.stringify(e.people.map((p) => p.district_id).sort());
  });
  check(`entries are the ${comps.length} connected office–district groups, keyed by district id or "shared:" + sorted office ids`,
    L.entries.length === comps.length && new Set(L.entries.map((e) => e.key)).size === L.entries.length && badUnits.length === 0, badUnits.slice(0, 5).map((e) => e.key).join(", "));
  const badTier = L.entries.filter((e) => e.tier !== (e.people.length === 1 ? "A" : "B") || e.offices.some((o) => D.offices[o.id].tier !== e.tier)
    || e.people.some((p) => D.districts.find((d) => d.id === p.district_id)!.attribution !== e.tier));
  check(`tier A exactly for one-district groups, equal to every office's tier and district's attribution (A ${L.totals.units_tier_a}, B ${L.totals.units_tier_b})`,
    badTier.length === 0 && L.totals.units === L.entries.length && L.totals.units_tier_a === L.entries.filter((e) => e.tier === "A").length && L.totals.units_tier_a + L.totals.units_tier_b === L.totals.units,
    badTier.map((e) => e.key).join(", "));
  const badRegion = L.entries.filter((e) => e.offices.some((o) => regionKey(D.offices[o.id].region) !== e.region) || e.people.some((p) => p.region !== regionKey(D.districts.find((d) => d.id === p.district_id)!.region)));
  check("each entry's region is the region of all its offices; each person's region is the district's", badRegion.length === 0, badRegion.map((e) => e.key).join(", "));
  const badOrder = L.entries.filter((e) => e.people.some((p, i) => i > 0 && byLabel(e.people[i - 1].district, p.district) > 0) || e.href !== e.people[0].href
    || e.people.some((p) => p.href !== `/hgab/2027/districts/${encodeURIComponent(p.district_id)}`));
  check("people sorted by district label; entry href is the first district page", badOrder.length === 0, badOrder.map((e) => e.key).join(", "));

  // People: the districts.json representative fields.
  const badPeople = L.entries.flatMap((e) => e.people).filter((p) => {
    const d = D.districts.find((x) => x.id === p.district_id)!;
    const r = d.representative;
    const name = !r ? null : r.status === "ambiguous" ? (r.name || (r.candidates ?? []).map((x) => x.name).filter(Boolean).join(" / ") || null) : r.name;
    const expected = {
      district: d.label, jurisdiction: d.jurisdiction, district_label: d.district_label, name, status: r ? r.status : "missing",
      portrait_url: r?.portrait_url ?? null, portrait_credit: r?.portrait_url ? `${r.portrait_attribution} · ${r.portrait_license}` : null,
      portrait_source_url: r?.portrait_url ? r.portrait_source_url : null, profile_url: r?.profile_url ?? null, juris_url: r?.juris_url ?? null,
      bill_count: r?.bill_count ?? null, leadership_roles: r?.leadership_roles ?? [],
    };
    return (Object.keys(expected) as Array<keyof typeof expected>).some((k) => JSON.stringify(p[k]) !== JSON.stringify(expected[k]));
  });
  check("every person's name, status, portrait, credit, links, bill count and roles equal the districts.json representative", badPeople.length === 0, badPeople.slice(0, 5).map((p) => p.district_id).join(", "));

  // FY2027 figures, recomputed from the parquet by the office label the House bill lists.
  // Office-change lines (recomputed above when the crosswalk is there) are held out of every office and kind.
  const dp = resolve(OUT, "dpwh", "projects.parquet");
  const heldIds = lens ? [...lens.change.keys()] : D.office_change.row_ids;
  const noIds = lens ? lens.noOffice : D.no_office.row_ids;
  const inList = (ids: string[]) => `id IN (${ids.map((x) => `'${q(x)}'`).join(", ") || "''"})`;
  const ALL = (await c.runAndReadAll(`
    SELECT office, office_kind, trace, CASE WHEN ${inList(heldIds)} THEN 'office_change' WHEN ${inList(noIds)} THEN 'no_office' ELSE '' END, count(*), sum(nep_php), sum(hgab3_php),
           sum(coalesce(json_array_length(record_json->'$.third.records'), 1)) FILTER (hgab3_php IS NOT NULL)
    FROM read_parquet('${q(dp)}') GROUP BY 1, 2, 3, 4`)).getRows().map((r) => ({
    office: String(r[0]), kind: String(r[1]), trace: String(r[2]), held_out: String(r[3]), n: num(r[4]), nep: r[5] == null ? null : num(r[5]), h3: r[6] == null ? null : num(r[6]), records: r[7] == null ? 0 : num(r[7]),
  }));
  const P = ALL.filter((r) => r.held_out === ""), PO = ALL.filter((r) => r.held_out === "office_change"), PN = ALL.filter((r) => r.held_out === "no_office");
  const role = (trace: string) => { const t = K.traceGroups[trace]; return !t ? null : t.group === "house_only" ? (t.held ? "held" : "added") : t.group === "nep_only" ? "dropped" : null; };
  const sliceOf = (rows: typeof P): Slice => {
    const s: Slice = { nep_php: 0, hgab3_php: 0, added_php: 0, added_rows: 0, held_php: 0, held_rows: 0, dropped_php: 0, dropped_rows: 0 };
    for (const r of rows) {
      s.nep_php += r.nep ?? 0; s.hgab3_php += r.h3 ?? 0;
      const k = role(r.trace);
      if (k === "added") { s.added_php += r.h3 ?? 0; s.added_rows += r.n; }
      if (k === "held") { s.held_php += r.h3 ?? 0; s.held_rows += r.n; }
      if (k === "dropped") { s.dropped_php += r.nep ?? 0; s.dropped_rows += r.n; }
    }
    return s;
  };
  const labelOf = (id: string) => D.offices[id].years.find((y) => y.stage === "hgab3" && y.fy === 2027)?.matched_label ?? null;
  const officeRows = (id: string) => { const l = labelOf(id); return l ? P.filter((r) => r.office === l) : []; };
  const badBridge = ledger.filter((o) => {
    const s = sliceOf(officeRows(o.id)), b = o.fy2027?.bridge;
    return b ? s.added_rows + s.held_rows !== b.house_only.rows || s.added_php + s.held_php !== b.house_only.php || s.dropped_rows !== b.nep_only.rows || s.dropped_php !== b.nep_only.php
      : s.added_rows + s.held_rows + s.dropped_rows > 0;
  });
  check("per office, added + held equal the bridge's House-only cell and dropped its NEP-only cell (rows and pesos)", badBridge.length === 0, badBridge.map((o) => o.id).join(", "));
  const badFy = L.entries.filter((e) => {
    const rows = e.offices.flatMap((o) => officeRows(o.id));
    const perOffice = e.offices.map((o) => { const r = officeRows(o.id); return { nep: sumOrNull(r.map((x) => x.nep)), h3: sumOrNull(r.map((x) => x.h3)), rec: labelOf(o.id) && r.length ? r.reduce((a, x) => a + x.records, 0) : null }; });
    const nep = sumOrNull(perOffice.map((x) => x.nep)), h3 = sumOrNull(perOffice.map((x) => x.h3));
    const s = sliceOf(rows);
    return e.nep_php !== nep || e.hgab3_php !== h3 || e.nep_php !== sumOrNull(e.offices.map((o) => D.offices[o.id].fy2027?.nep_php)) || e.hgab3_php !== sumOrNull(e.offices.map((o) => D.offices[o.id].fy2027?.hgab3_php))
      || e.delta_php !== (nep != null && h3 != null ? h3 - nep : null) || !close(e.delta_pct, nep != null && h3 != null && nep > 0 ? ((h3 - nep) / nep) * 100 : null)
      || e.hgab3_rows !== sumOrNull(perOffice.map((x) => x.rec))
      || e.added_php !== s.added_php || e.added_rows !== s.added_rows || e.held_php !== s.held_php || e.held_rows !== s.held_rows || e.dropped_php !== s.dropped_php || e.dropped_rows !== s.dropped_rows;
  });
  check("per entry, NEP, House bill, change, percent change, House bill records and added / held / dropped recomputed from the parquet, office-change lines left out", badFy.length === 0, badFy.slice(0, 5).map((e) => e.key).join(", "));
  const changeOffices = lens ? [...lens.change.values()].map((x) => x.offices) : null;
  const badAnnot = L.entries.filter((e) => {
    const ids = new Set(e.offices.map((o) => o.id));
    const oc = changeOffices ? changeOffices.filter((set) => [...set].some((o) => ids.has(o))).length : new Set(e.offices.flatMap((o) => D.offices[o.id].fy2027?.office_change.row_ids ?? [])).size;
    const scope = e.offices.flatMap((o) => officeRows(o.id)).filter((r) => K.traceGroups[r.trace]?.group === "scope_review").reduce((a, r) => a + r.n, 0);
    return e.office_change_rows !== oc || e.scope_rows !== scope;
  });
  check(`per entry, office-change lines touching its offices and segment-scope lines recomputed (${L.entries.filter((e) => e.office_change_rows > 0).length} entries with office-change lines, ${L.entries.reduce((a, e) => a + e.scope_rows, 0)} scope lines)`,
    badAnnot.length === 0, badAnnot.slice(0, 5).map((e) => e.key).join(", "));

  // Enacted budgets, by Congress and growth (the district cards' rule).
  const gaaOf = (id: string, fy: number) => D.offices[id].years.find((y) => y.stage === "gaa" && y.fy === fy)?.php ?? null;
  const badGaa = L.entries.filter((e) => {
    const ids = e.offices.map((o) => o.id);
    const gaa = Object.fromEntries([2020, 2021, 2022, 2023, 2024, 2025, 2026].map((fy) => [String(fy), sumOrNull(ids.map((id) => gaaOf(id, fy)))]));
    const congress = Object.fromEntries(D.terms.map((t) => [String(t.congress), sumOrNull(ids.map((id) => sumOrNull(t.years.filter((fy) => fy !== 2027).map((fy) => gaaOf(id, fy)))))]));
    const mean = (cg: number) => {
      const yrs = D.terms.find((t) => t.congress === cg)!.years.filter((fy) => fy !== 2027);
      return sumOrNull(ids.map((id) => { const v = yrs.map((fy) => gaaOf(id, fy)).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }));
    };
    const m20 = mean(20), m18 = mean(18);
    return JSON.stringify(e.gaa) !== JSON.stringify(gaa) || e.gaa_total_php !== sumOrNull(Object.values(gaa)) || JSON.stringify(e.gaa_years) !== JSON.stringify(Object.keys(gaa).filter((k) => gaa[k] != null).map(Number))
      || JSON.stringify(e.congress) !== JSON.stringify(congress) || !close(e.growth_pct, m20 != null && m18 ? ((m20 - m18) / m18) * 100 : null);
  });
  check("per entry, GAA by year, total, years present, by-Congress subtotals and 18th→20th growth recomputed", badGaa.length === 0, badGaa.slice(0, 5).map((e) => e.key).join(", "));

  // Reorganisation: the offices' notes that record a change of office within 2020–2026, classified independently of
  // the builder. Every note must match one known pattern; "counts" = it moves earlier money to another office name.
  const yearRuns = /^(?:\d{4}(?:–\d{4})?)(?:, \d{4}(?:–\d{4})?)*$/;
  const inEnacted = (runs: string) => runs.split(", ").every((r) => r.split("–").map(Number).every((y) => y >= 2020 && y <= 2026));
  const NOTE_RULES: ReadonlyArray<[RegExp, (m: RegExpExecArray) => boolean]> = [
    [/^Not listed under this name in the (.+) enacted budgets?\.$/, (m) => yearRuns.test(m[1]) && inEnacted(m[1])],
    [/^(?:Before \d{4} this area was served by|The budget also lists an undivided) .+ \(enacted budgets? ([\d–, ]+?)(?:, 2027 NEP)?(?:, 2027 House bill)?\) is left unassigned, not split among its \d+ successors\.$/, (m) => yearRuns.test(m[1]) && inEnacted(m[1])],
    [/^(?:Before \d{4} this area was served by|The budget also lists an undivided) .+ \(2027 (?:NEP|House bill)(?:, 2027 House bill)?\) is left unassigned, not split among its \d+ successors\.$/, () => false],
    [/^Not listed under this name in the 2027 NEP\.$/, () => false],
    [/^No projects under this office in the 2027 House bill or the NEP\.$/, () => false],
    [/^A regional grouping, not an engineering office; /, () => false],
    [/^(?:1 project line changed office between the NEP and the House bill; it is|\d+ project lines changed office between the NEP and the House bill; they are) not counted here\.$/, () => false],
    [/^(?:1 House bill line listed here has no office in the source data; it is|\d+ House bill lines listed here have no office in the source data; they are) left unassigned\.$/, () => false],
  ];
  const unknownNotes: string[] = [];
  const counts = new Map<string, boolean>();
  for (const o of Object.values(D.offices)) for (const n of o.notes) {
    const rule = NOTE_RULES.map(([re, f]) => { const m = re.exec(n); return m ? f(m) : null; }).find((x) => x != null);
    if (rule == null) unknownNotes.push(`${o.id}: ${n}`); else counts.set(n, rule);
  }
  const allNotes = Object.values(D.offices).flatMap((o) => o.notes);
  check(`every office note matches a known pattern (${allNotes.length} notes on ${Object.values(D.offices).filter((o) => o.notes.length).length} offices; ${allNotes.filter((n) => counts.get(n)).length} record a 2020–2026 change of office)`,
    unknownNotes.length === 0, unknownNotes.join("; "));
  const badReorg = L.entries.filter((e) => {
    const want = [...new Set(e.offices.flatMap((o) => D.offices[o.id].notes.filter((n) => counts.get(n) === true)))];
    return JSON.stringify(e.reorganised_notes) !== JSON.stringify(want) || e.reorganised !== want.length > 0;
  });
  const reorgCount = L.entries.filter((e) => e.reorganised).length;
  check(`reorganised_notes = the offices' 2020–2026 change-of-office notes, verbatim, deduplicated, in office order; reorganised = any (${reorgCount} entries)`,
    badReorg.length === 0, badReorg.map((e) => e.key).join(", "));
  const historyBoards = ["growth", "decline"].map((id) => LB.BOARDS.find((b) => b.id === id));
  const leak = historyBoards.flatMap((b) => (b ? LB.rankEntries(L, b).rows.filter((r) => r.entry.reorganised || r.entry.congress["18"] == null || r.entry.congress["18"] / 3 < 500_000_000).map((r) => `${b.id}: ${r.entry.key}`) : [`missing board`]));
  check(`no reorganised entry, and none averaging under ₱500 million a year in 2020–2022, on growth or decline (${historyBoards.map((b) => `${b?.id} ${b ? LB.rankEntries(L, b).rows.length : 0} rows`).join(", ")})`,
    leak.length === 0, leak.join(", "));

  // Slices: entries = district offices; the three office kinds = everything = the DPWH summary.
  const eq = (a: Slice, b: Slice) => F.slice.every((k) => a[k as keyof Slice] === b[k as keyof Slice]);
  const entrySum = (es: Entry[]): Slice => {
    const s: Slice = { nep_php: 0, hgab3_php: 0, added_php: 0, added_rows: 0, held_php: 0, held_rows: 0, dropped_php: 0, dropped_rows: 0 };
    for (const e of es) { s.nep_php += e.nep_php ?? 0; s.hgab3_php += e.hgab3_php ?? 0; s.added_php += e.added_php; s.added_rows += e.added_rows; s.held_php += e.held_php; s.held_rows += e.held_rows; s.dropped_php += e.dropped_php; s.dropped_rows += e.dropped_rows; }
    return s;
  };
  const kinds = Object.fromEntries((Object.keys(OFFICE_KIND_LABELS) as Array<keyof typeof OFFICE_KIND_LABELS>).map((k) => [k, sliceOf(P.filter((r) => r.kind === OFFICE_KIND_LABELS[k]))])) as Record<keyof typeof OFFICE_KIND_LABELS, Slice>;
  const BK = L.totals.by_office_kind;
  const ocSlice = sliceOf(PO), noSlice = sliceOf(PN);
  check(`by_office_kind recomputed from the parquet, office-change (${PO.reduce((a, r) => a + r.n, 0)}) and no-office (${PN.reduce((a, r) => a + r.n, 0)}) lines as their own slices (the Camarines Norte Sub-DEO is a district office)`,
    eq(BK.deo, kinds.deo) && eq(BK.central, kinds.central) && eq(BK.regional, kinds.regional) && eq(BK.office_change, ocSlice) && BK.office_change.rows === PO.reduce((a, r) => a + r.n, 0)
      && eq(BK.no_office, noSlice) && BK.no_office.rows === PN.reduce((a, r) => a + r.n, 0)
      && (["office_change", "no_office"] as const).every((k) => BK[k].rows === EXPECTED_LEADERBOARD[k].rows && BK[k].nep_php === EXPECTED_LEADERBOARD[k].nep && BK[k].hgab3_php === EXPECTED_LEADERBOARD[k].hgab3)
      && ALL.every((r) => (Object.values(OFFICE_KIND_LABELS) as string[]).includes(r.kind))
      && P.some((r) => /sub district engineering office/i.test(r.office) && r.kind === OFFICE_KIND_LABELS.deo));
  check(`Σ entries = district offices on every slice field (NEP ${peso(BK.deo.nep_php)} → House ${peso(BK.deo.hgab3_php)})`, eq(entrySum(L.entries), BK.deo),
    JSON.stringify(entrySum(L.entries)));
  check(`district offices + Central Office + regional offices + no office + office change = all on every slice field, and all equals the DPWH totals (NEP ${peso(EXPECTED.dpwh.nep)}, House ${peso(EXPECTED.dpwh.hgab3)})`,
    F.slice.every((k) => BK.deo[k as keyof Slice] + BK.central[k as keyof Slice] + BK.regional[k as keyof Slice] + BK.no_office[k as keyof Slice] + BK.office_change[k as keyof Slice] === L.totals.all[k as keyof Slice])
      && L.totals.all.nep_php === summary.dataset.totals.nep_php && L.totals.all.hgab3_php === summary.dataset.totals.hgab3_php && L.totals.all.nep_php === EXPECTED.dpwh.nep && L.totals.all.hgab3_php === EXPECTED.dpwh.hgab3
      && (["deo", "central", "regional"] as const).every((k) => BK[k].nep_php === EXPECTED_LEADERBOARD[k].nep && BK[k].hgab3_php === EXPECTED_LEADERBOARD[k].hgab3),
    `${peso(L.totals.all.nep_php)} / ${peso(L.totals.all.hgab3_php)}`);
  const fuzzy = ALL.filter((r) => r.trace === "fuzzy_candidate"), amb = ALL.filter((r) => r.trace === "ambiguous");
  const tot = (rs: typeof P) => ({ rows: rs.reduce((a, r) => a + r.n, 0), php: rs.reduce((a, r) => a + (r.h3 ?? 0), 0) });
  check(`unconfirmed matches held out: ${EXPECTED_LEADERBOARD.held.rows} rows, ${peso(EXPECTED_LEADERBOARD.held.php)} (fuzzy ${EXPECTED_LEADERBOARD.fuzzy.rows} + ambiguous ${EXPECTED_LEADERBOARD.ambiguous.rows})`,
    L.totals.all.held_rows === EXPECTED_LEADERBOARD.held.rows && L.totals.all.held_php === EXPECTED_LEADERBOARD.held.php
      && JSON.stringify(tot(fuzzy)) === JSON.stringify(EXPECTED_LEADERBOARD.fuzzy) && JSON.stringify(tot(amb)) === JSON.stringify(EXPECTED_LEADERBOARD.ambiguous)
      && Object.entries(K.traceGroups).filter(([, t]) => t.held).map(([k]) => k).sort().join() === "ambiguous,fuzzy_candidate",
    `${L.totals.all.held_rows} rows ${peso(L.totals.all.held_php)}`);

  // Regions.
  const regionKeys = K.regionOrder.filter((r) => L.entries.some((e) => e.region === r));
  const badReg = L.regions.filter((r) => {
    const es = L.entries.filter((e) => e.region === r.region), s = entrySum(es);
    return !eq(r, s) || r.units !== es.length || r.districts !== es.reduce((a, e) => a + e.people.length, 0) || r.delta_php !== s.hgab3_php - s.nep_php || r.gaa2026_php !== sumOrNull(es.map((e) => e.gaa["2026"]));
  });
  check(`regions: one per region with entries, in REGION_ORDER, each the sum of its entries; together they equal the district offices (${L.regions.length} regions)`,
    JSON.stringify(L.regions.map((r) => r.region)) === JSON.stringify(regionKeys) && badReg.length === 0 && eq(entrySum(L.entries), (() => {
      const s = entrySum([]); for (const r of L.regions) for (const k of F.slice) s[k as keyof Slice] += r[k as keyof Slice]; return s;
    })()), badReg.map((r) => r.region).join(", "));

  // Whole-bill boards: their rows come from the line-by-line explorer (npm run build:hgab-lines), attached
  // here as the page's loader attaches them. Departments and agencies each add up to the bill's programmed
  // total and to the NEP's new appropriations; lines carry no DPWH, farm-to-market, HFEP or NIA projects.
  const wbPath = resolve(OUT, "explorer", "boards.json");
  const wbBoards = LB.BOARDS.filter((b) => b.kind === "lines");
  check(`explorer/boards.json present for the ${wbBoards.length} whole-bill boards (npm run build:hgab-lines)`, existsSync(wbPath), wbPath);
  if (existsSync(wbPath)) {
    const W = readJson<WholeBillData>(wbPath);
    L.whole_bill = W;
    const sum = (rows: WholeBillData["departments"], k: "nep_php" | "hgab3_php") => rows.reduce((a, r) => a + r[k], 0);
    check(`whole-bill departments and agencies each add up to the House bill's programmed total (${LB.formatValue(W.scope.hgab3_php, "php")}) and the NEP (${LB.formatValue(W.scope.nep_php, "php")})`,
      sum(W.departments, "hgab3_php") === W.scope.hgab3_php && sum(W.agencies, "hgab3_php") === W.scope.hgab3_php
        && sum(W.departments, "nep_php") === W.scope.nep_php && sum(W.agencies, "nep_php") === W.scope.nep_php
        && W.scope.hgab3_php === W.scope.nep_php,
      `departments ${sum(W.departments, "hgab3_php")} / ${sum(W.departments, "nep_php")}, agencies ${sum(W.agencies, "hgab3_php")} / ${sum(W.agencies, "nep_php")}`);
    const badRows = [...W.departments, ...W.agencies, ...W.lines].filter((r) => r.delta_php !== r.hgab3_php - r.nep_php || !r.href.startsWith("/hgab/2027/explorer/") || !r.label);
    check("whole-bill rows: change = House bill − NEP, a label, and an explorer link on every row", badRows.length === 0, badRows.slice(0, 3).map((r) => r.label).join("; "));
    // DPWH's administration and support lines stay (only its project list is left out), so DPWH is not tested by name.
    const infra = W.lines.filter((r) => /farm-to-market|health facilities enhancement/i.test(r.label) || /irrigation administration/i.test(r.sub));
    check(`whole-bill lines leave out farm-to-market, HFEP and NIA projects (${W.lines.length.toLocaleString()} lines)`, infra.length === 0, infra.slice(0, 3).map((r) => `${r.label} (${r.sub})`).join("; "));
  }

  // Boards: each returns at least three rows and leads with the true extreme of its eligible pool.
  const best = (vals: number[], order: "asc" | "desc") => (order === "asc" ? Math.min(...vals) : Math.max(...vals));
  // The multi-purpose building boards read mpb-boards/boards.json, as the page's loader attaches it.
  const mpbPath = resolve(OUT, "mpb-boards", "boards.json");
  const LM: LeaderboardData = existsSync(mpbPath) ? { ...L, mpb: decodeMpbBoards(readJson(mpbPath)) } : L;
  const boardResult = (b: (typeof LB.BOARDS)[number]): { ok: boolean; detail: string } => {
    if (b.kind === "mpb") {
      const r = rankMpb(LM, b);
      const pool = ((b.mpbSet && LM.mpb?.[b.mpbSet]) || []).map((x) => b.mpbMetric!(x)).filter((v): v is number => v != null && Number.isFinite(v) && v > 0);
      const n = r.rows.length;
      return {
        ok: n >= EXPECTED_LEADERBOARD.min_rows && r.eligible === pool.length && r.rows[0].value === Math.max(...pool)
          && r.rows.every((x, i) => i === 0 || x.value <= r.rows[i - 1].value),
        detail: `${n} rows; first ${r.rows[0] ? `${r.rows[0].row.label} ${LB.formatValue(r.rows[0].value, b.value)}` : "none"}`,
      };
    }
    if (b.kind === "lines") {
      const r = LB.rankLines(L, b);
      const set = (b.rowSet && L.whole_bill?.[b.rowSet]) || [];
      const pool = set.filter((x) => { const v = b.rowMetric!(x); return v != null && Number.isFinite(v) && (!b.rowKeep || b.rowKeep(x)); }).map((x) => b.rowMetric!(x)!);
      const n = r.rows.length;
      // One direction per board: an increases board holds no cut, a cuts board no increase.
      const oneSign = b.value === "php" || r.rows.every((x) => (b.order === "asc" ? x.value < 0 : x.value > 0));
      return {
        ok: n >= EXPECTED_LEADERBOARD.min_rows && r.eligible === pool.length && r.rows[0].value === best(pool, b.order) && oneSign
          && r.rows.every((x, i) => i === 0 || (b.order === "asc" ? x.value >= r.rows[i - 1].value : x.value <= r.rows[i - 1].value)),
        detail: `${n} rows; first ${r.rows[0] ? `${r.rows[0].row.label} ${LB.formatValue(r.rows[0].value, b.value)}` : "none"}`,
      };
    }
    if (b.kind === "ranking") {
      const r = LB.rankEntries(L, b);
      const pool = L.entries.filter((e) => { const v = b.metric!(e); return v != null && Number.isFinite(v) && (!b.keep || b.keep(e)); }).map((e) => b.metric!(e)!);
      const n = r.rows.length;
      return {
        ok: n >= EXPECTED_LEADERBOARD.min_rows && r.eligible === pool.length && r.rows[0].value === best(pool, b.order) && r.rows.every((x, i) => i === 0 || (b.order === "asc" ? x.value >= r.rows[i - 1].value : x.value <= r.rows[i - 1].value)),
        detail: `${n} rows; first ${r.rows[0] ? `${r.rows[0].entry.key} ${LB.formatValue(r.rows[0].value, b.value)}` : "none"}`,
      };
    }
    if (b.kind === "members") {
      const r = LB.rankMembers(L);
      const pool = L.entries.flatMap((e) => e.people).filter((p) => p.status === "resolved" && p.bill_count != null).map((p) => p.bill_count!);
      const n = r.rows.length;
      return { ok: n >= EXPECTED_LEADERBOARD.min_rows && r.eligible === pool.length && r.rows[0].value === Math.max(...pool), detail: `${n} rows; first ${r.rows[0]?.person.district_id} ${r.rows[0]?.value}` };
    }
    if (b.kind === "congress") {
      const terms = LB.rankByCongress(L);
      const n = Math.min(...terms.map((t) => t.rows.length));
      return {
        ok: terms.length === 3 && n >= EXPECTED_LEADERBOARD.min_rows && terms.every((t) => t.rows[0].value === Math.max(...L.entries.map((e) => e.congress[t.congress]).filter((v): v is number => v != null))),
        detail: terms.map((t) => `${t.congress}: ${t.rows.length} rows`).join(", "),
      };
    }
    if (b.kind === "regions") {
      const r = LB.rankRegions(L, b);
      const n = r.length;
      return {
        ok: n >= EXPECTED_LEADERBOARD.min_rows && r[0].value === best(L.regions.map((x) => b.regionMetric!(x)).filter((v): v is number => v != null), b.order),
        detail: `${n} rows; first ${r[0]?.region.region} ${LB.formatValue(r[0]?.value, b.value)}`,
      };
    }
    const n = [BK.deo, BK.central, BK.regional].filter((s) => s.nep_php > 0 && s.hgab3_php > 0).length;
    return { ok: n === 3, detail: `${n} office kinds with both figures` };
  };
  const aliasBad = Object.entries(BOARD_ALIASES).filter(([from, to]) => LB.BOARDS.some((b) => b.id === from) || !LB.BOARDS.some((b) => b.id === to));
  check(`retired board ids open a current board (${Object.keys(BOARD_ALIASES).join(", ")})`, aliasBad.length === 0, aliasBad.map(([f, t]) => `${f} → ${t}`).join("; "));
  for (const b of LB.BOARDS) {
    const { ok, detail } = boardResult(b);
    check(`board ${b.id}: at least ${EXPECTED_LEADERBOARD.min_rows} rows and the first is the ${b.order === "asc" ? "minimum" : "maximum"} of its pool (${detail})`, ok, detail);
  }
  const ranking = LB.BOARDS.filter((b) => b.kind === "ranking" && b.regionFilter);
  const badFilter = ranking.filter((b) => {
    const per = L.regions.map((r) => LB.rankEntries(L, b, { region: r.region }));
    return per.some((p, i) => p.rows.some((x) => x.entry.region !== L.regions[i].region)) || per.reduce((a, p) => a + p.eligible, 0) !== LB.rankEntries(L, b).eligible;
  });
  check(`?region= partitions every ranking board's rows by region (${ranking.length} boards)`, badFilter.length === 0, badFilter.map((b) => b.id).join(", "));

  // Enacted-budget residual, copied from districts.json; and the residual sentence every office-based board prints.
  const gaaSlots = D.residual.filter((r) => r.stage === "gaa");
  check(`totals.gaa_residual = districts.json residual for the ${gaaSlots.length} enacted years, and each year adds up`,
    JSON.stringify(L.totals.gaa_residual) === JSON.stringify(gaaSlots.map((r) => ({ fy: r.fy, total_php: r.total_php, deo_php: r.deo_php, central_office_php: r.central_office_php, regional_offices_php: r.regional_offices_php, unmatched_php: r.unmatched_php })))
      && L.totals.gaa_residual.every((y) => y.deo_php + y.central_office_php + y.regional_offices_php + y.unmatched_php === y.total_php)
      && JSON.stringify(L.totals.gaa_residual.map((y) => y.fy)) === JSON.stringify([2020, 2021, 2022, 2023, 2024, 2025, 2026]));
  // The whole-bill boards rank departments, agencies and lines, not offices: no district residual applies.
  const lines = LB.BOARDS.map((b) => [b.id, residualLine(LM, b), b.kind] as const);
  // The multi-purpose building boards say what no row carries: no contract, no barangay, no district office, no district.
  const MPB_RESIDUAL = /^(No contract found|No barangay in the title|Not under a district office|Not in any district): ₱/;
  const badLines = lines.filter(([id, t, kind]) => (id === "shift" || id === "bills" || kind === "lines") ? t !== null
    : (typeof t !== "string" || !(kind === "mpb" ? MPB_RESIDUAL : /^Not in any district: /).test(t) || /NaN|undefined|Infinity|—/.test(t)));
  check(`residualLine() gives a sentence for every office and multi-purpose building board, none for shift, bills and the whole-bill boards (${lines.filter(([, t]) => t).length} boards)`, badLines.length === 0, badLines.map(([id, t]) => `${id}: ${t}`).join("; "));

  // Reader-facing strings: credits and notes.
  const portraits = L.entries.flatMap((e) => e.people).filter((p) => p.portrait_url);
  const reps = D.districts.map((d) => d.representative).filter((r): r is Representative => !!r && !!r.portrait_url);
  check(`credits.portraits matches every portrait (${reps.length} in districts.json, ${portraits.length} on ranked seats: House of Representatives of the Philippines, public domain, Wikimedia Commons)`,
    L.credits.portraits === "Photos: House of Representatives of the Philippines, public domain, via Wikimedia Commons"
      && reps.every((r) => r.portrait_attribution === "House of Representatives of the Philippines" && r.portrait_license === "Public domain")
      && portraits.every((p) => p.portrait_credit === "House of Representatives of the Philippines · Public domain" && (p.portrait_source_url ?? "").startsWith("https://commons.wikimedia.org/")),
    L.credits.portraits);
  check("credits.representatives cites bills.juris.ph /api/authors and the 20th Congress directory; credits.documents names the NEP volume and House Bill 10858 third reading",
    /bills\.juris\.ph \/api\/authors/.test(L.credits.representatives) && /20th Congress directory/.test(L.credits.representatives)
      && /NEP 2027 Volume II-B/.test(L.credits.documents) && /House Bill 10858 Volume I-C \(third reading\)/.test(L.credits.documents));
  const reader = [L.credits.portraits, L.credits.representatives, ...L.notes];
  // credits.documents is a document citation and keeps its volume names, as document titles do; every other rule applies.
  const hits = [...reader.flatMap((t) => readerCopyHits(t).map((n) => `${n} in "${t}"`)),
    ...readerCopyHits(L.credits.documents).filter((n) => n !== "I-B/I-C/II-A/II-B").map((n) => `${n} in "${L.credits.documents}"`),
    ...[...reader, L.credits.documents].flatMap((t) => copyHits(t).map((n) => `${n} in "${t}"`))];
  check(`credits and notes use plain words and the section's wording (no ${[...BANNED_IN_READER_COPY.map(([n]) => n), ...COPY_RULES.map(([n]) => n)].join(", ")})`, hits.length === 0, hits.join("; "));
  check(`notes: 2 to 4 plain sentences of at most ${EXPECTED_LEADERBOARD.note_words} words`, L.notes.length >= 2 && L.notes.length <= 4 && L.notes.every((n) => n.trim().length > 0 && words(n) <= EXPECTED_LEADERBOARD.note_words),
    L.notes.map((n) => `${words(n)} words: ${n}`).join("; "));
  process.stdout.write(`  ${L.entries.length} entries (A ${L.totals.units_tier_a} · B ${L.totals.units_tier_b}) · ${L.totals.districts} districts ranked · ${L.regions.length} regions\n`);
}

// ---------------------------------------------------------------------------
// D1 layer (--d1=local): the hgab_* tables `npm run build:hgab-d1` writes
// ---------------------------------------------------------------------------

const EXPECTED_D1 = {
  tables: ["hgab_controls", "hgab_datasets", "hgab_dims", "hgab_districts", "hgab_documents", "hgab_meta", "hgab_offices", "hgab_projects", "hgab_reconciliation", "hgab_records", "hgab_regions", "hgab_residual"],
  indexes: ["hgab_districts_region", "hgab_projects_delta", "hgab_projects_group", "hgab_projects_house", "hgab_projects_office", "hgab_projects_region"],
  /** docs/hgab-api.md "Expected row counts"; hgab_dims is checked against the summaries instead. */
  rows: {
    hgab_meta: 1, hgab_datasets: 4, hgab_documents: 8, hgab_controls: 80, hgab_regions: 72, hgab_projects: 20_431, hgab_records: 20_431,
    hgab_reconciliation: 69, hgab_districts: 254, hgab_offices: 200, hgab_residual: 9,
  } as Record<string, number>,
  projects: { dpwh: 17_613, fmr: 1_059, hfep: 746, nia: 1_013 } as Record<DatasetKey, number>,
  controls: { dpwh: 46, fmr: 16, hfep: 12, nia: 6 } as Record<DatasetKey, number>,
  /** Unconfirmed matches (held = 1) sit inside house_only, as the pages count them: DPWH only. */
  held: { dpwh: { rows: 389, php: 10_517_119_000 }, fmr: { rows: 0, php: 0 }, hfep: { rows: 0, php: 0 }, nia: { rows: 0, php: 0 } } as Record<DatasetKey, { rows: number; php: number }>,
  pdfBase: "https://budget-assets.bettergov.ph/hgab/2027/pdf/",
  sampleRecordsPerDataset: 5,
};

type D1Row = Record<string, unknown>;

/** Run statements against the local D1 (one wrangler invocation) and return each statement's rows. */
function d1Local(statements: string[]): D1Row[][] {
  const sql = statements.map((s) => s.trim().replace(/;$/, "")).join(";\n");
  let out: string;
  try {
    out = execFileSync("npx", ["wrangler", "d1", "execute", "budget", "--local", "--json", "--command", sql],
      { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; message: string };
    throw new Error(`wrangler d1 execute --local failed: ${(err.stdout || err.stderr || err.message).trim().slice(0, 600)}`, { cause: e });
  }
  const parsed = JSON.parse(out) as Array<{ results: D1Row[]; success: boolean }> | { error?: { text?: string } };
  if (!Array.isArray(parsed)) throw new Error(`wrangler d1 execute --local: ${JSON.stringify(parsed).slice(0, 600)}`);
  if (parsed.length !== statements.length || parsed.some((r) => !r.success)) throw new Error(`wrangler returned ${parsed.length} results for ${statements.length} statements`);
  return parsed.map((r) => r.results);
}

/** Contract constants the D1 rows must agree with, read from src/lib/hgab.ts. */
function contractD1(path: string): {
  regionOrder: string[]; regionLabels: Record<string, { short: string; name: string }>;
  traceGroups: Record<string, { group: string; held: boolean }>; plainTerms: Record<string, string>;
} {
  const src = readFileSync(path, "utf8");
  const block = (re: RegExp, what: string) => {
    const m = re.exec(src);
    if (!m) throw new Error(`${what} not found in ${path}`);
    return m[1];
  };
  const regionOrder = [...block(/export const REGION_ORDER[^=]*=\s*\[([\s\S]*?)\];/, "REGION_ORDER").matchAll(/'([A-Z-]+)'/g)].map((m) => m[1]);
  const regionLabels: Record<string, { short: string; name: string }> = {};
  for (const m of block(/export const REGION_LABELS[^=]*=\s*\{([\s\S]*?)\n\};/, "REGION_LABELS").matchAll(/^\s*'?([A-Z-]+)'?:\s*\{\s*short:\s*'([^']*)',\s*name:\s*'([^']*)'\s*\},?\s*$/gm)) {
    regionLabels[m[1]] = { short: m[2], name: m[3] };
  }
  const traceGroups: Record<string, { group: string; held: boolean }> = {};
  for (const m of block(/export const TRACE_LABELS[^=]*=\s*\{([\s\S]*?)\n\};/, "TRACE_LABELS").matchAll(/^\s*([a-z0-9_]+):\s*\{.*?\bgroup:\s*'([a-z_]+)'(?:,\s*held:\s*(true|false))?/gm)) {
    traceGroups[m[1]] = { group: m[2], held: m[3] === "true" };
  }
  const plainTerms: Record<string, string> = {};
  for (const m of block(/export const PLAIN_TERMS[^=]*=\s*\{([\s\S]*?)\n\};/, "PLAIN_TERMS").matchAll(/^\s*([a-z_]+):\s*\{\s*term:\s*'([^']*)'/gm)) plainTerms[m[1]] = m[2];
  return { regionOrder, regionLabels, traceGroups, plainTerms };
}

const normVal = (v: unknown) => (typeof v === "bigint" ? Number(v) : v === undefined ? null : v);
const shortVal = (v: unknown) => { const s = typeof v === "string" ? JSON.stringify(v) : String(normVal(v)); return s.length > 80 ? `${s.slice(0, 77)}…` : s; };
/** Fields of `expected` that differ in `actual` (=== after bigint → number). */
function rowDiff(actual: D1Row | undefined, expected: Record<string, unknown>): string[] {
  if (!actual) return ["row missing"];
  return Object.keys(expected).filter((k) => normVal(actual[k]) !== normVal(expected[k])).map((k) => `${k}: D1 ${shortVal(actual[k])} vs ${shortVal(expected[k])}`);
}
const json = (v: unknown) => JSON.stringify(v);
const jsonOrNull = (v: unknown) => (v == null ? null : JSON.stringify(v));
const firstFew = (xs: string[], n = 3) => (xs.length > n ? `${xs.slice(0, n).join("; ")} … (+${xs.length - n} more)` : xs.join("; "));

interface MapJson {
  dataset: DatasetKey; house_stage: string; points_note: string; placeable: boolean; note: string; points: Array<{ id: string; lon: number; lat: number }>;
  regions: Array<{ key: string; label: string; nep_php: number | null; house_php: number | null; delta_php: number | null; nep_rows: number; house_rows: number; source_labels: string[] }>;
  not_on_map: { label: string; nep_php: number | null; house_php: number | null; nep_rows: number; house_rows: number } | null;
}
interface SummaryD1 {
  controls: Array<{
    id: string; label: string; group: string | null; nep_php: number | null; hgab2_php: number | null; hgab3_php: number | null; api_php: number | null;
    delta_php: number | null; reading_delta_php: number | null; nep_page: number | null; house_pages: number[];
  }>;
  dims: Record<string, Array<{ label: string; nep_php: number; house_php: number; nep_records: number; house_records: number }>>;
  readings: ({ third_only: Array<{ id: string }> } & Record<string, unknown>) | null;
}
interface RawOverview {
  built_at: string; source_repo: string; source_commit: string; fiscal_year: number;
  datasets: Array<Meta & { label: string; short: string; agency: string }>;
  documents: Array<{ key: string; title: string; stage: string; reading: number | null; volume: string | null; pages: unknown; sha256: string; bytes: number; source_url: string | null; notes: string | null }>;
  reconciliation: Recon[];
}

async function verifyD1(overview: Overview, c: DuckDBConnection): Promise<void> {
  process.stdout.write("\nD1 (local): hgab_* tables from npm run build:hgab-d1\n");
  const t0 = performance.now();
  const raw = readJson<RawOverview>(resolve(OUT, "overview.json"));
  const summaries = Object.fromEntries(DATASETS.map((k) => [k, readJson<SummaryD1>(resolve(OUT, k, "summary.json"))])) as Record<DatasetKey, SummaryD1>;
  const maps = Object.fromEntries(DATASETS.map((k) => [k, readJson<MapJson>(resolve(OUT, k, "map.json"))])) as Record<DatasetKey, MapJson>;
  const D = readJson<DistrictIndex>(resolve(OUT, "districts.json"));
  const K = contractD1(CONTRACT);
  const reload = "run: npm run build:hgab-d1 && npx wrangler d1 execute budget --local --file=data/hgab/2027/d1-import.sql";

  let tables: string[];
  try {
    tables = d1Local([`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'hgab%' ORDER BY name`])[0].map((r) => String(r.name));
  } catch (e) {
    check("local D1 reachable", false, `${(e as Error).message}\n      ${reload}`);
    return;
  }
  check(`the 12 contract tables are loaded (${EXPECTED_D1.tables.length})`, tables.join(",") === EXPECTED_D1.tables.join(","), `${tables.join(", ") || "none"} — ${reload}`);
  if (EXPECTED_D1.tables.some((t) => !tables.includes(t))) return;

  const sumHouse = (stageCol: string) => `coalesce(sum(${stageCol}), 0)`;
  const [
    indexes, counts, perDataset, meta, datasets, documents, controls, dims, regions, recon,
    sums, bridge, traceRows, orphans, districts, offices, residual, residualChecks, badOfficeRefs,
  ] = d1Local([
    `SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'hgab%' ORDER BY name`,
    `SELECT ${[...Object.keys(EXPECTED_D1.rows), "hgab_dims"].map((t) => `(SELECT count(*) FROM ${t}) AS ${t}`).join(", ")}`,
    `SELECT p.dataset, count(*) AS projects, (SELECT count(*) FROM hgab_records r WHERE r.dataset = p.dataset) AS records,
            (SELECT count(*) FROM hgab_controls x WHERE x.dataset = p.dataset) AS controls, count(p.lon) AS with_lonlat
       FROM hgab_projects p GROUP BY p.dataset ORDER BY p.dataset`,
    `SELECT * FROM hgab_meta`,
    `SELECT * FROM hgab_datasets ORDER BY sort`,
    `SELECT * FROM hgab_documents ORDER BY sort`,
    `SELECT * FROM hgab_controls ORDER BY dataset, sort`,
    `SELECT * FROM hgab_dims ORDER BY dataset, dim, sort`,
    `SELECT * FROM hgab_regions ORDER BY dataset, sort`,
    `SELECT * FROM hgab_reconciliation ORDER BY sort`,
    `SELECT dataset, ${sumHouse("nep_php")} AS nep, ${sumHouse("hgab2_php")} AS hgab2, ${sumHouse("hgab3_php")} AS hgab3, ${sumHouse("api_php")} AS api,
            count(nep_php) AS nep_n, count(hgab2_php) AS hgab2_n, count(hgab3_php) AS hgab3_n
       FROM hgab_projects GROUP BY dataset`,
    // The bridge, recomputed from the rows: every row in its TRACE_LABELS group, unconfirmed matches included, as the pages count them.
    `SELECT p.dataset, p.bridge_group, count(*) AS n,
            coalesce(sum(iif(d.house_stage = 'hgab3', p.hgab3_php, p.hgab2_php)), 0) AS house, coalesce(sum(p.nep_php), 0) AS nep,
            coalesce(sum(p.delta_php), 0) AS delta, coalesce(sum(p.held), 0) AS held_rows,
            coalesce(sum(iif(p.held = 1, iif(d.house_stage = 'hgab3', p.hgab3_php, p.hgab2_php), 0)), 0) AS held_php
       FROM hgab_projects p JOIN hgab_datasets d ON d.key = p.dataset GROUP BY p.dataset, p.bridge_group`,
    `SELECT dataset, trace, bridge_group, held, count(*) AS n FROM hgab_projects GROUP BY dataset, trace, bridge_group, held`,
    `SELECT (SELECT count(*) FROM hgab_records r WHERE NOT EXISTS (SELECT 1 FROM hgab_projects p WHERE p.dataset = r.dataset AND p.id = r.id)) AS records_without_project,
            (SELECT count(*) FROM hgab_projects p WHERE NOT EXISTS (SELECT 1 FROM hgab_records r WHERE r.dataset = p.dataset AND r.id = p.id)) AS projects_without_record`,
    `SELECT * FROM hgab_districts ORDER BY sort`,
    `SELECT * FROM hgab_offices`,
    `SELECT * FROM hgab_residual ORDER BY sort`,
    `SELECT r.fy, r.stage, r.total_php - (r.deo_php + r.central_office_php + r.regional_offices_php + r.unmatched_php + r.no_office_php + r.office_change_php) AS gap, r.deo_php,
            (SELECT coalesce(sum(json_extract(j.value, '$.php')), 0) FROM hgab_offices o, json_each(o.years_json) j
              WHERE json_extract(j.value, '$.fy') = r.fy AND json_extract(j.value, '$.stage') = r.stage) AS offices_php
       FROM hgab_residual r ORDER BY r.sort`,
    `SELECT d.id, j.value AS office_id FROM hgab_districts d, json_each(d.office_ids_json) j WHERE NOT EXISTS (SELECT 1 FROM hgab_offices o WHERE o.id = j.value)`,
  ]);

  // Shape and counts.
  check(`the 6 contract indexes exist`, EXPECTED_D1.indexes.every((i) => indexes.some((r) => r.name === i)), indexes.map((r) => String(r.name)).join(", "));
  const n = counts[0];
  const dimsExpected = DATASETS.reduce((a, k) => a + Object.values(summaries[k].dims).reduce((b, d) => b + d.length, 0), 0);
  const countBad = Object.entries(EXPECTED_D1.rows).filter(([t, want]) => num(n[t]) !== want).map(([t, want]) => `${t} ${n[t]} (contract ${want})`);
  check(`contract row counts: ${Object.entries(EXPECTED_D1.rows).map(([t, v]) => `${t.replace("hgab_", "")} ${v.toLocaleString("en-US")}`).join(", ")}`, countBad.length === 0, countBad.join("; "));
  check(`hgab_dims holds every summary dimension row (${dimsExpected})`, num(n.hgab_dims) === dimsExpected, `${n.hgab_dims}`);
  const perBad = DATASETS.filter((k) => {
    const r = perDataset.find((x) => x.dataset === k);
    return !r || num(r.projects) !== EXPECTED_D1.projects[k] || num(r.records) !== EXPECTED_D1.projects[k] || num(r.controls) !== EXPECTED_D1.controls[k];
  });
  check("projects, records and controls per dataset: 17,613/1,059/746/1,013 and 46/16/12/6", perBad.length === 0, perBad.map((k) => `${k}: ${JSON.stringify(perDataset.find((x) => x.dataset === k))}`).join("; "));
  check("every hgab_records row has a hgab_projects row and vice versa", num(orphans[0].records_without_project) === 0 && num(orphans[0].projects_without_record) === 0, JSON.stringify(orphans[0]));

  // hgab_meta.
  const m = meta[0];
  const terms = (() => { try { return JSON.parse(String(m?.terms_json)) as Record<string, { term: string; meaning: string }>; } catch { return null; } })();
  check("hgab_meta: fiscal year, built_at, source repo and commit equal overview.json",
    !!m && num(m.id) === 1 && num(m.fiscal_year) === raw.fiscal_year && m.built_at === raw.built_at && m.source_repo === raw.source_repo && m.source_commit === raw.source_commit,
    JSON.stringify(m ?? {}).slice(0, 300));
  check("hgab_meta.notice is the page notice in one paragraph (unofficial, published amounts, the No allegations disclaimer verbatim, link)",
    typeof m?.notice === "string" && !/\n/.test(m.notice) && /Independent and unofficial/.test(m.notice) && /not an official record/.test(m.notice)
    && m.notice.includes(disclaimerText(COMPARISON_DISCLAIMERS)) && /amounts published in the documents, not /.test(m.notice) && m.notice.includes("https://budget.bettergov.ph/hgab/2027/methodology#disclaimer"),
    String(m?.notice ?? "").slice(0, 200));
  check(`hgab_meta.terms_json is PLAIN_TERMS (${Object.keys(K.plainTerms).length} terms, keys and terms as in the contract)`,
    !!terms && Object.keys(terms).join(",") === Object.keys(K.plainTerms).join(",") && Object.entries(K.plainTerms).every(([k, t]) => terms[k]?.term === t && !!terms[k]?.meaning),
    terms ? Object.keys(terms).join(",") : "unparseable");

  // hgab_datasets: overview entry + summary readings + map.json.
  for (const [i, d] of raw.datasets.entries()) {
    const s = summaries[d.key], mp = maps[d.key];
    const readings = s.readings ? json({ ...s.readings, third_only: s.readings.third_only.map((r) => r.id) }) : null;
    const diff = rowDiff(datasets[i], {
      key: d.key, sort: i, label: d.label, short: d.short, agency: d.agency, dept_id: d.dept_id, summary: d.summary, one_row: d.one_row,
      caveats_json: json(d.caveats), grain: d.grain, scope: d.scope, controls_label: d.controls_label,
      has_readings: d.has_readings ? 1 : 0, has_map: d.has_map ? 1 : 0, house_stage: d.bridge.house_stage,
      nep_php: d.totals.nep_php, hgab2_php: d.totals.hgab2_php, hgab3_php: d.totals.hgab3_php, api_php: d.totals.api_php,
      nep_count: d.counts.nep, hgab2_count: d.counts.hgab2, hgab3_count: d.counts.hgab3, api_count: d.counts.api,
      printed_json: jsonOrNull(d.printed), bridge_json: json(d.bridge), documents_json: json(d.documents), readings_json: readings,
      not_on_map_json: jsonOrNull(mp.not_on_map), map_note: mp.note, points_note: mp.points_note, placeable: mp.placeable ? 1 : 0,
    });
    check(`hgab_datasets ${d.key}: every column equals overview.json, the summary readings (third_only as ids) and map.json`, diff.length === 0, firstFew(diff));
  }

  // hgab_documents, hgab_reconciliation: row for row.
  const docBad = raw.documents.flatMap((d, i) => rowDiff(documents[i], {
    key: d.key, sort: i, title: d.title, stage: d.stage, reading: d.reading, volume: d.volume, pages_json: jsonOrNull(d.pages),
    sha256: d.sha256, bytes: d.bytes, source_url: d.source_url, notes: d.notes, pdf_url: `${EXPECTED_D1.pdfBase}${d.key}.pdf`,
  }).map((x) => `${d.key} ${x}`));
  check(`hgab_documents equal the registry, pdf_url on ${EXPECTED_D1.pdfBase}<key>.pdf`, docBad.length === 0, firstFew(docBad));
  const reconBad = raw.reconciliation.flatMap((r, i) => rowDiff(recon[i], {
    sort: i, dataset: r.dataset, check_name: r.check, ours_php: r.ours_php, theirs_php: r.theirs_php, diff_php: r.diff_php, status: r.status, note: r.note,
  }).map((x) => `#${i} ${x}`));
  check("hgab_reconciliation equals overview.json reconciliation, row for row", reconBad.length === 0, firstFew(reconBad));

  // hgab_controls, hgab_dims: row for row against the summaries.
  const ctlBad: string[] = [], dimBad: string[] = [];
  for (const k of DATASETS) {
    const mine = controls.filter((r) => r.dataset === k);
    summaries[k].controls.forEach((x, i) => ctlBad.push(...rowDiff(mine[i], {
      dataset: k, id: x.id, sort: i, label: x.label, grp: x.group, nep_php: x.nep_php, hgab2_php: x.hgab2_php, hgab3_php: x.hgab3_php, api_php: x.api_php,
      delta_php: x.delta_php, reading_delta_php: x.reading_delta_php, nep_page: x.nep_page, house_pages_json: json(x.house_pages ?? []),
    }).map((d) => `${k}/${String(x.id)} ${d}`)));
    for (const [dim, list] of Object.entries(summaries[k].dims)) {
      const got = dims.filter((r) => r.dataset === k && r.dim === dim);
      if (got.length !== list.length) dimBad.push(`${k}.${dim}: ${got.length} rows vs ${list.length}`);
      list.forEach((x, i) => dimBad.push(...rowDiff(got[i], {
        dataset: k, dim, sort: i, label: x.label, nep_php: x.nep_php, house_php: x.house_php, nep_records: x.nep_records, house_records: x.house_records,
      }).map((d) => `${k}.${dim}#${i} ${d}`)));
    }
  }
  check("hgab_controls equal summary.json controls, row for row", ctlBad.length === 0, firstFew(ctlBad));
  check("hgab_dims equal summary.json dims, row for row", dimBad.length === 0, firstFew(dimBad));

  // Stage totals over hgab_projects.
  for (const d of overview.datasets) {
    const s = sums.find((r) => r.dataset === d.key);
    check(`${d.key}: Σ nep_php / hgab2_php / hgab3_php${d.key === "dpwh" ? " / api_php" : ""} over hgab_projects equal overview totals (${peso(d.totals.nep_php)} / ${peso(d.totals.hgab2_php)} / ${peso(d.totals.hgab3_php)})`,
      !!s && num(s.nep) === d.totals.nep_php && num(s.hgab2) === (d.totals.hgab2_php ?? 0) && num(s.hgab3) === (d.totals.hgab3_php ?? 0) && num(s.api) === (d.totals.api_php ?? 0),
      JSON.stringify(s ?? {}));
  }

  // Bridge recomputed from hgab_projects (unconfirmed matches counted in house_only, exactly as the pages and the workbench do).
  for (const d of overview.datasets) {
    const b = JSON.parse(String(datasets.find((r) => r.key === d.key)?.bridge_json ?? "null")) as Bridge | null;
    const cell = (g: BridgeGroup) => {
      const r = bridge.find((x) => x.dataset === d.key && x.bridge_group === g);
      const rows = r ? num(r.n) : 0, house = r ? num(r.house) : 0, nep = r ? num(r.nep) : 0, delta = r ? num(r.delta) : 0;
      switch (g) {
        case "house_only": return { rows, php: house, nep_php: null, house_php: house };
        case "nep_only": return { rows, php: nep, nep_php: nep, house_php: null };
        case "unchanged": return { rows, php: house, nep_php: nep, house_php: house };
        case "increased": return { rows, php: delta, nep_php: nep, house_php: house };
        case "decreased": return { rows, php: -delta, nep_php: nep, house_php: house };
        case "scope_review": return { rows, php: delta, nep_php: nep, house_php: house };
      }
    };
    const bad = b ? GROUPS.flatMap((g) => {
      const want = cell(g), got = b[g];
      return (["rows", "php", "nep_php", "house_php"] as const).filter((f) => normVal(got[f]) !== normVal(want[f])).map((f) => `${g}.${f} stored ${got[f]} vs rows ${want[f]}`);
    }) : ["bridge_json unparseable"];
    const ungrouped = bridge.filter((x) => x.dataset === d.key && x.bridge_group == null).reduce((a, x) => a + num(x.n), 0);
    const houseAll = bridge.filter((x) => x.dataset === d.key).reduce((a, x) => a + num(x.house), 0), nepAll = bridge.filter((x) => x.dataset === d.key).reduce((a, x) => a + num(x.nep), 0);
    check(`${d.key}: bridge recomputed from hgab_projects (rows and pesos per group, unconfirmed included) equals hgab_datasets.bridge_json, net ${peso(d.bridge.net_php)}`,
      bad.length === 0 && ungrouped === 0 && !!b && b.net_php === houseAll - nepAll && JSON.stringify(b) === JSON.stringify(d.bridge),
      `${firstFew(bad)}${ungrouped ? `; ${ungrouped} rows without a group` : ""}${b && b.net_php !== houseAll - nepAll ? `; net ${b.net_php} vs ${houseAll - nepAll}` : ""}`);
    const held = bridge.filter((x) => x.dataset === d.key).reduce<{ rows: number; php: number }>((a, x) => ({ rows: a.rows + num(x.held_rows), php: a.php + num(x.held_php) }), { rows: 0, php: 0 });
    const heldOutside = bridge.filter((x) => x.dataset === d.key && x.bridge_group !== "house_only").reduce((a, x) => a + num(x.held_rows), 0);
    const E = EXPECTED_D1.held[d.key];
    const ho = d.bridge.house_only;
    check(`${d.key}: unconfirmed matches (held = 1) all sit in house_only: ${held.rows.toLocaleString("en-US")} rows, ${peso(held.php)}${held.rows ? ` (house_only without them: ${(ho.rows - held.rows).toLocaleString("en-US")} rows, ${peso(ho.php - held.php)})` : ""}`,
      held.rows === E.rows && held.php === E.php && heldOutside === 0, `expected ${E.rows} rows ${peso(E.php)}; ${heldOutside} held rows outside house_only`);
  }
  const traceBad = traceRows.filter((r) => {
    const t = K.traceGroups[String(r.trace)];
    return !t || r.bridge_group !== t.group || num(r.held) !== (t.held ? 1 : 0);
  }).map((r) => `${r.dataset} ${r.trace} → ${r.bridge_group}/${r.held}`);
  check(`bridge_group and held equal the contract's TRACE_LABELS for every trace (${new Set(traceRows.map((r) => r.trace)).size} traces)`, traceBad.length === 0, firstFew(traceBad));

  // Regions: 18 per dataset in REGION_ORDER, equal to map.json, and regions + not_on_map = totals.
  for (const d of overview.datasets) {
    const mp = maps[d.key];
    const got = regions.filter((r) => r.dataset === d.key);
    const bad = K.regionOrder.flatMap((k, i) => {
      const r = mp.regions.find((x) => x.key === k);
      return rowDiff(got[i], {
        dataset: d.key, region_key: k, sort: i, label: K.regionLabels[k]?.short, name: K.regionLabels[k]?.name,
        nep_php: r?.nep_php ?? null, house_php: r?.house_php ?? null, delta_php: r?.delta_php ?? null,
        nep_rows: r?.nep_rows ?? 0, house_rows: r?.house_rows ?? 0, source_labels_json: json(r?.source_labels ?? []),
      }).map((x) => `${k} ${x}`);
    });
    check(`${d.key}: hgab_regions holds the 18 keys in REGION_ORDER with REGION_LABELS names, equal to map.json${mp.regions.length ? "" : " (map.json lists none: all empty)"}`,
      got.length === K.regionOrder.length && bad.length === 0, `${got.length} rows; ${firstFew(bad)}`);
    const stage = d.bridge.house_stage;
    const nom = mp.not_on_map;
    const sNep = got.reduce((a, r) => a + num(r.nep_php ?? 0), 0) + (nom?.nep_php ?? 0);
    const sHouse = got.reduce((a, r) => a + num(r.house_php ?? 0), 0) + (nom?.house_php ?? 0);
    const rNep = got.reduce((a, r) => a + num(r.nep_rows), 0) + (nom?.nep_rows ?? 0);
    const rHouse = got.reduce((a, r) => a + num(r.house_rows), 0) + (nom?.house_rows ?? 0);
    check(`${d.key}: Σ hgab_regions + not_on_map = NEP ${peso(d.totals.nep_php)} and House ${peso(d.totals[`${stage}_php`])}, records ${d.counts.nep.toLocaleString("en-US")} / ${(d.counts[stage] ?? 0).toLocaleString("en-US")}`,
      sNep === d.totals.nep_php && sHouse === d.totals[`${stage}_php`] && rNep === d.counts.nep && rHouse === d.counts[stage],
      `${peso(sNep)} / ${peso(sHouse)}; records ${rNep} / ${rHouse}`);
  }

  // hgab_projects: every row, column for column, against the parquet; derived columns against map.json and the contract.
  const projRows = d1Local([`SELECT * FROM hgab_projects`])[0];
  const byKey = new Map(projRows.map((r) => [`${String(r.dataset)}\u0000${String(r.id)}`, r]));
  const cols = contractColumns(CONTRACT).filter((col) => col !== "record_json");
  for (const k of DATASETS) {
    const mp = maps[k];
    const points = new Map(mp.points.map((p) => [p.id, p]));
    const labelKey = new Map<string, string>();
    for (const r of mp.regions) for (const l of r.source_labels) labelKey.set(l, r.key);
    const pq = (await c.runAndReadAll(`SELECT ${cols.join(", ")} FROM read_parquet('${q(resolve(OUT, k, "projects.parquet"))}')`)).getRowObjects();
    const colBad: string[] = [], derivedBad: string[] = [];
    let missing = 0;
    for (const p of pq) {
      const got = byKey.get(`${k}\u0000${String(p.id)}`);
      if (!got) { missing++; continue; }
      colBad.push(...rowDiff(got, Object.fromEntries(cols.map((col) => [col, p[col]]))).map((x) => `${String(p.id)} ${x}`));
      const pt = points.get(String(p.id));
      const t = K.traceGroups[String(p.trace)];
      derivedBad.push(...rowDiff(got, {
        house_php: normVal(p.hgab3_php) ?? normVal(p.hgab2_php), bridge_group: t?.group ?? null, held: t?.held ? 1 : 0,
        lon: pt?.lon ?? null, lat: pt?.lat ?? null, region_key: p.region == null ? null : labelKey.get(String(p.region)) ?? null,
      }).map((x) => `${String(p.id)} ${x}`));
    }
    const lonlat = projRows.filter((r) => r.dataset === k && r.lon != null).length;
    check(`${k}: all ${pq.length.toLocaleString("en-US")} hgab_projects rows equal the parquet in every column (${cols.length} columns, record_json aside)`,
      missing === 0 && colBad.length === 0 && pq.length === projRows.filter((r) => r.dataset === k).length, `${missing} missing; ${firstFew(colBad)}`);
    check(`${k}: house_php = hgab3 ?? hgab2, bridge_group/held from TRACE_LABELS, region_key from map.json labels, lon/lat on the ${mp.points.length.toLocaleString("en-US")} printed points`,
      derivedBad.length === 0 && lonlat === mp.points.length, `${lonlat} rows with lon/lat; ${firstFew(derivedBad)}`);
  }

  // Districts, offices, residual.
  const distBad = D.districts.flatMap((d, i) => {
    const got = districts[i];
    const diff = rowDiff(got, {
      id: d.id, sort: i, label: d.label, jurisdiction: d.jurisdiction, district_label: d.district_label, region: d.region, attribution: d.attribution,
      rep_name: d.representative?.name ?? null, rep_status: d.representative?.status ?? null, rep_json: jsonOrNull(d.representative),
      office_ids_json: json(d.office_ids), co_served_json: json(d.co_served_district_ids),
      fy2026_gaa_php: d.headline.fy2026_gaa_php, fy2027_nep_php: d.headline.fy2027_nep_php, fy2027_hgab3_php: d.headline.fy2027_hgab3_php,
    });
    const st = String(got?.search_text ?? "");
    const names = [d.label, d.representative?.name, ...(d.representative?.candidates ?? []).map((x) => x.name), ...d.office_ids.map((o) => D.offices[o]?.name)];
    if (!names.every((x) => !x || st.includes(x.toLowerCase().replace(/\s+/g, " ").trim()))) diff.push("search_text misses the label, a representative or an office name");
    if (st !== st.toLowerCase()) diff.push("search_text not lower-cased");
    if (d.region && K.regionLabels[String(got?.region_key)]?.short !== d.region) diff.push(`region_key ${String(got?.region_key)} for ${d.region}`);
    return diff.map((x) => `${d.id} ${x}`);
  });
  check(`hgab_districts equal districts.json cards (${D.districts.length}); search_text carries label, representatives incl. candidates, office names`, distBad.length === 0, firstFew(distBad));
  const officeById = new Map(offices.map((r) => [String(r.id), r]));
  const offBad = Object.values(D.offices).flatMap((o) => {
    const got = officeById.get(o.id);
    const diff = rowDiff(got, {
      id: o.id, name: o.name, kind: o.kind, region: o.region, tier: o.tier, district_ids_json: json(o.district_ids), years_json: json(o.years),
      by_congress_json: json(o.by_congress), fy2027_json: jsonOrNull(o.fy2027), notes_json: json(o.notes), aliases_json: json(o.aliases_used),
      office_change_rows: o.fy2027?.office_change.rows ?? null, office_change_nep_php: o.fy2027?.office_change.nep_php ?? null, office_change_hgab3_php: o.fy2027?.office_change.hgab3_php ?? null,
    });
    if (o.region && K.regionLabels[String(got?.region_key)]?.short !== o.region) diff.push(`region_key ${String(got?.region_key)} for ${o.region}`);
    return diff.map((x) => `${o.id} ${x}`);
  });
  check(`hgab_offices equal districts.json offices (${Object.keys(D.offices).length})`, offBad.length === 0 && offices.length === Object.keys(D.offices).length, firstFew(offBad));
  check("every hgab_districts office id exists in hgab_offices", badOfficeRefs.length === 0, firstFew(badOfficeRefs.map((r) => `${r.id}→${r.office_id}`)));
  const resBad = D.residual.flatMap((r, i) => rowDiff(residual[i], {
    fy: r.fy, stage: r.stage, sort: i, total_php: r.total_php, deo_php: r.deo_php, central_office_php: r.central_office_php,
    regional_offices_php: r.regional_offices_php, unmatched_php: r.unmatched_php, unmatched_labels_json: json(r.unmatched_labels),
    office_change_php: r.office_change_php, office_change_rows: r.office_change_rows, no_office_php: r.no_office_php, no_office_rows: r.no_office_rows,
  }).map((x) => `${r.stage} ${r.fy} ${x}`));
  check(`hgab_residual equals districts.json residual (${D.residual.length} slots)`, resBad.length === 0, firstFew(resBad));
  const idBad = residualChecks.filter((r) => num(r.gap) !== 0 || num(r.offices_php) !== num(r.deo_php)).map((r) => `${r.stage} ${r.fy}: gap ${r.gap}, Σ offices ${r.offices_php} vs deo ${r.deo_php}`);
  check("residual identity in D1: deo + central + regional + unmatched + no_office + office_change = total, and Σ hgab_offices years php = deo_php, every slot", idBad.length === 0, firstFew(idBad));

  // record_json: 20 random rows (5 per dataset) byte-equal to the parquet, plus the longest, one with a quote and one with non-ASCII text.
  const P = (k: string) => `read_parquet('${q(resolve(OUT, k, "projects.parquet"))}')`;
  const picks = (await c.runAndReadAll(`
    SELECT * FROM (${DATASETS.map((k) => `(SELECT dataset, id, record_json, 'random' AS why FROM ${P(k)} ORDER BY random() LIMIT ${EXPECTED_D1.sampleRecordsPerDataset})`).join(" UNION ALL ")})
    UNION ALL (SELECT dataset, id, record_json, 'longest' FROM (${DATASETS.map((k) => `SELECT dataset, id, record_json FROM ${P(k)}`).join(" UNION ALL ")}) ORDER BY strlen(record_json) DESC LIMIT 1)
    UNION ALL (SELECT dataset, id, record_json, 'single quote' FROM (${DATASETS.map((k) => `SELECT dataset, id, record_json FROM ${P(k)}`).join(" UNION ALL ")}) WHERE contains(record_json, '''') ORDER BY id LIMIT 1)
    UNION ALL (SELECT dataset, id, record_json, 'non-ASCII' FROM (${DATASETS.map((k) => `SELECT dataset, id, record_json FROM ${P(k)}`).join(" UNION ALL ")}) WHERE strlen(record_json) <> length(record_json) ORDER BY id LIMIT 1)
  `)).getRowObjects().map((r) => ({ dataset: String(r.dataset), id: String(r.id), json: String(r.record_json), why: String(r.why) }));
  const fetched = d1Local([`SELECT dataset, id, record_json FROM hgab_records WHERE ${picks.map((p) => `(dataset = '${q(p.dataset)}' AND id = '${q(p.id)}')`).join(" OR ")}`])[0];
  const fetchedBy = new Map(fetched.map((r) => [`${String(r.dataset)}\u0000${String(r.id)}`, String(r.record_json)]));
  const recBad = picks.filter((p) => {
    const got = fetchedBy.get(`${p.dataset}\u0000${p.id}`);
    return got == null || !Buffer.from(got, "utf8").equals(Buffer.from(p.json, "utf8"));
  }).map((p) => `${p.dataset}/${p.id} (${p.why})`);
  const random = picks.filter((p) => p.why === "random").length;
  const extra = picks.filter((p) => p.why !== "random").map((p) => `${p.why} ${p.dataset}/${p.id}, ${Buffer.byteLength(p.json).toLocaleString("en-US")} bytes`);
  check(`record_json byte-equal to the parquet: ${random} random rows (${EXPECTED_D1.sampleRecordsPerDataset} per dataset) + ${extra.join("; ")}`,
    random === EXPECTED_D1.sampleRecordsPerDataset * DATASETS.length && recBad.length === 0, firstFew(recBad));
  process.stdout.write(`  · D1 checks ran in ${((performance.now() - t0) / 1000).toFixed(1)}s\n`);
}

// ---------------------------------------------------------------------------
// Candidate changes (overview.json `candidate_changes`)
//
// The workbench Overview's "House vs. NEP: candidate changes" table, carried by
// the importer from main_overview_2027.json. Re-checked here three ways: field
// for field against the checkout's file (with --src), every cell recomputed
// from our own parquet rows, and the funding identity and Total row.
// ---------------------------------------------------------------------------

interface CcPopulation { count: number; comparison_rows: number | null; amount_php: number }
interface CcProgram {
  key: DatasetKey; label: string; count_unit: string; grain: string; house_stage: "hgab2" | "hgab3";
  sources: Record<"nep" | "house", { count: number; amount_php: number; facility_count: number | null }>;
  insertions: CcPopulation; deletions: CcPopulation; unchanged: CcPopulation;
  adjustments: {
    count: number; count_unit: string; increased_count: number; reduced_count: number; increased_php: number; reduced_php: number; net_php: number;
    increased_nep_php: number; increased_house_php: number; reduced_nep_php: number; reduced_house_php: number;
    events: { revised: number; added: number; dropped: number } | null;
  };
  scope_review: { count: number; nep_php: number; house_php: number; net_php: number; note: string } | null;
  delta_php: number;
}
interface CcTotals {
  programs: number; insertions: { count: number; amount_php: number }; deletions: { count: number; amount_php: number }; unchanged: { count: number; amount_php: number };
  increased: { count: number; nep_php: number; house_php: number; php: number }; decreased: { count: number; nep_php: number; house_php: number; php: number };
  scope_review: { count: number; nep_php: number; house_php: number; net_php: number };
  house: { count: number; amount_php: number }; nep: { count: number; amount_php: number }; delta_php: number;
}
interface CcBlock { source_file: string; source_sha256: string; source_built_at: string; direction: string; programs: CcProgram[]; totals: CcTotals }

/**
 * Every House amount on the page the site links. Text comes from `pdftotext -layout` (pages split on form
 * feeds, so page N is the PDF's Nth page, what #page=N opens); an amount matches as its comma-grouped
 * digits, not inside a longer number. Links come from src/lib/hgab-citations.ts, the module the pages,
 * the API and the MCP tools use, so this checks the links readers actually get.
 */
async function verifyHousePages(overview: Overview, c: DuckDBConnection): Promise<void> {
  process.stdout.write("\nHouse amounts on the pages the site links (pdftotext)\n");
  if (!CHECK_PDF) { process.stdout.write("  · skipped (--no-pdf)\n"); return; }
  try {
    execFileSync("pdftotext", ["-v"], { stdio: "ignore" });
  } catch {
    process.stdout.write("  · skipped: pdftotext is not installed (poppler-utils). Install it to check every House amount against the page the site links.\n");
    return;
  }
  const houseDocs = overview.documents.filter((d) => d.stage === "house");
  const absent = houseDocs.filter((d) => !existsSync(resolve(OUT, "pdf", `${d.key}.pdf`)));
  if (absent.length) { process.stdout.write(`  · skipped: ${absent.map((d) => d.key).join(", ")} not in ${OUT}/pdf (run the import without --no-pdf)\n`); return; }
  const text = new Map<string, string[]>();
  await Promise.all(houseDocs.map(async (d) => {
    const { stdout } = await execFileAsync("pdftotext", ["-layout", resolve(OUT, "pdf", `${d.key}.pdf`), "-"], { maxBuffer: 512 * 1024 * 1024 });
    text.set(d.key, stdout.split("\f"));
  }));
  process.stdout.write(`  ${houseDocs.map((d) => `${d.key} ${(text.get(d.key)!.length - 1).toLocaleString("en-US")} pp.`).join(" · ")}\n`);
  const on = (doc: string | null, page: number, amount: number | null): boolean => {
    const pages = doc ? text.get(doc) : undefined;
    if (!pages || amount == null || page < 1 || page > pages.length) return false;
    // "14,395,583,000", not inside "114,395,583,000" or "14,395,583,0001".
    return new RegExp(`(?<![\\d,.])${amount.toLocaleString("en-US")}(?!\\d|,\\d)`).test(pages[page - 1]);
  };
  const docOf = (k: string | null) => overview.documents.find((x) => x.key === k);
  const where = (cs: HouseCitation[]) => [...new Set(cs.map((x) => x.doc ?? "no document"))].join(" + ");

  for (const meta of overview.datasets) {
    const key = meta.key;
    const summary = readJson<Summary>(resolve(OUT, key, "summary.json"));
    // Program totals: each reading's amount, at each cited page, in the document controlCitations names.
    const cites = summary.controls.flatMap((ctl) => controlCitations(ctl, meta, overview.documents).map((cite) => ({ ctl, cite })));
    const missed = cites.filter(({ ctl, cite }) => !on(cite.doc, cite.page, cite.reading === 3 ? ctl.hgab3_php : ctl.hgab2_php));
    const wrongVolume = cites.filter(({ cite }) => docOf(cite.doc)?.volume !== (key === "dpwh" ? "I-C" : "I-B") || docOf(cite.doc)?.reading !== cite.reading);
    check(`${key}: every program total is on the page the site links (${cites.length} links, ${where(cites.map((x) => x.cite))})`,
      cites.length > 0 && missed.length === 0 && wrongVolume.length === 0,
      [...missed, ...wrongVolume].slice(0, 6).map(({ ctl, cite }) => `${ctl.id} "${ctl.label}" ${cite.reading}R ${cite.doc} p.${cite.page} ${peso(cite.reading === 3 ? ctl.hgab3_php : ctl.hgab2_php)}`).join("; "));

    // Project rows: houseCitations, the rule PageLinks, the record page and pdf_url use.
    const P = `read_parquet('${q(resolve(OUT, key, "projects.parquet"))}')`;
    const list = (await (await c.runAndReadAll(`SELECT id, reading_status, hgab2_php, hgab3_php, hgab2_page, hgab3_page, hgab2_doc, hgab3_doc FROM ${P} ORDER BY id`)).getRows())
      .map(([id, status, h2, h3, p2, p3, d2, d3]) => ({
        id: String(id), reading_status: status == null ? null : String(status),
        hgab2_php: h2 == null ? null : num(h2), hgab3_php: h3 == null ? null : num(h3),
        hgab2_page: p2 == null ? null : num(p2), hgab3_page: p3 == null ? null : num(p3),
        hgab2_doc: d2 == null ? null : String(d2), hgab3_doc: d3 == null ? null : String(d3),
      }));
    const rowCites = list.flatMap((r) => houseCitations(r, meta, overview.documents).map((cite) => ({ r, cite })));
    const amountOf = ({ r, cite }: (typeof rowCites)[number]) => (cite.reading === 3 ? r.hgab3_php : r.hgab2_php);
    // A link can come without an amount (a health-facility column blank in the House list): nothing to find on the page.
    const pageOnly = rowCites.filter((x) => amountOf(x) == null).length;
    const rowMissed = rowCites.filter((x) => amountOf(x) != null && !on(x.cite.doc, x.cite.page, amountOf(x)));
    const fmt = (xs: typeof rowMissed) => xs.slice(0, 6).map(({ r, cite }) => `${r.id} ${cite.reading}R ${cite.doc} p.${cite.page} ${peso(cite.reading === 3 ? r.hgab3_php : r.hgab2_php)}`).join("; ");
    if (key === "dpwh") {
      const offVolume = rowCites.filter(({ cite }) => docOf(cite.doc)?.volume !== "I-C" || docOf(cite.doc)?.reading !== cite.reading || cite.basis !== "read");
      const unexpected = rowMissed.filter(({ r }) => !GROUPED_PAGE_EXCEPTIONS.has(r.id) || r.reading_status !== "repeated_key");
      const excused = [...new Set(rowMissed.filter((m) => !unexpected.includes(m)).map(({ r }) => r.id))];
      check(`dpwh: every project amount is on its Volume I-C page in its reading's copy (${rowCites.length.toLocaleString("en-US")} links; ${excused.length} grouped repeated-key row${excused.length === 1 ? "" : "s"} excepted by id: ${excused.join(", ") || "none"})`,
        rowCites.length > 0 && unexpected.length === 0 && offVolume.length === 0, `${fmt(unexpected)}${offVolume.length ? ` · ${offVolume.length} links not to their reading's Volume I-C` : ""}`);
    } else {
      const paged = list.filter((r) => r.hgab2_page != null);
      const unpagedAmounts = list.filter((r) => r.hgab2_php != null && r.hgab2_page == null).length;
      const third = rowCites.filter(({ cite }) => cite.reading === 3);
      const read = rowCites.filter(({ cite }) => cite.reading === 2);
      const thirdOk = third.length === paged.length && third.every(({ cite }) => cite.basis === "same_page" && cite.doc === "hb10858-3r-vol-ib");
      const readOk = read.length === paged.length && read.every(({ cite }) => cite.basis === "read" && cite.doc === "hb10858-2r-vol-ib");
      check(`${key}: every list row's amount is on its page in the third-reading Volume I-B the site links (${third.length.toLocaleString("en-US")} links) and in the second-reading copy read (${read.length.toLocaleString("en-US")})${pageOnly ? `; ${pageOnly / 2} rows have a page and no House amount` : ""}`,
        paged.length > 0 && unpagedAmounts === 0 && thirdOk && readOk && rowMissed.length === 0,
        `${fmt(rowMissed)}${thirdOk ? "" : ` · ${third.length} third-reading links for ${paged.length} rows with a page`}${readOk ? "" : ` · ${read.length} second-reading links`}${unpagedAmounts ? ` · ${unpagedAmounts} House amounts without a page` : ""}`);
    }
  }
}

async function verifyCandidateChanges(c: DuckDBConnection): Promise<void> {
  process.stdout.write("\ncandidate changes (overview.json candidate_changes)\n");
  const raw = readJson<{ datasets: Meta[]; candidate_changes?: CcBlock }>(resolve(OUT, "overview.json"));
  const cc = raw.candidate_changes;
  check("candidate_changes present: House minus NEP, from main_overview_2027.json, the four programs in order, each with its counting unit",
    !!cc && cc.direction === "House minus NEP" && cc.source_file === "analysis/data/main_overview_2027.json" && /^[0-9a-f]{64}$/.test(cc.source_sha256)
      && cc.programs.map((p) => p.key).join(",") === DATASETS.join(",") && cc.programs.every((p) => p.count_unit.trim() !== "" && p.adjustments.count_unit.trim() !== ""),
    cc ? cc.programs.map((p) => `${p.key} (${p.count_unit})`).join(", ") : "missing — run npm run import:hgab");
  if (!cc) return;
  const P = cc.programs;

  // 1. Field for field against the checkout's main_overview_2027.json.
  const mainPath = resolve(SRC, "analysis/data/main_overview_2027.json");
  if (existsSync(mainPath)) {
    const hash = createHash("sha256").update(readFileSync(mainPath)).digest("hex");
    const main = readJson<{ built_at: string; workspaces: Array<Record<string, unknown>> }>(mainPath);
    check("source_sha256 and source_built_at equal the checkout's main_overview_2027.json", cc.source_sha256 === hash && cc.source_built_at === main.built_at, `${cc.source_sha256.slice(0, 12)} vs ${hash.slice(0, 12)}`);
    const at = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((v, k) => (v == null ? undefined : (v as Record<string, unknown>)[k]), o);
    const FIELDS = [
      "label", "count_unit", "grain", "delta_php",
      ...["nep", "house"].flatMap((s) => ["count", "amount_php", "facility_count"].map((f) => `sources.${s}.${f}`)),
      ...["insertions", "deletions", "unchanged"].flatMap((g) => ["count", "comparison_rows", "amount_php"].map((f) => `${g}.${f}`)),
      ...["count", "count_unit", "increased_count", "reduced_count", "increased_php", "reduced_php", "net_php",
        "increased_nep_php", "increased_house_php", "reduced_nep_php", "reduced_house_php", "events.revised", "events.added", "events.dropped"].map((f) => `adjustments.${f}`),
      ...["count", "nep_php", "house_php", "net_php", "note"].map((f) => `scope_review.${f}`),
    ];
    const bad: string[] = [];
    let compared = 0;
    for (const p of P) {
      const w = main.workspaces.find((x) => x.key === p.key);
      if (!w) { bad.push(`${p.key}: no workspace`); continue; }
      for (const f of FIELDS) {
        const theirs = at(w, f) ?? null, ours = at(p, f) ?? null;
        compared++;
        if (theirs !== ours) bad.push(`${p.key} ${f}: ${String(ours)} vs ${String(theirs)}`);
      }
      // Objects the source omits must be null here, never zeros.
      if (w.scope_review === undefined && p.scope_review !== null) bad.push(`${p.key} scope_review should be null`);
      if ((w.adjustments as { events?: unknown }).events === undefined && p.adjustments.events !== null) bad.push(`${p.key} events should be null`);
    }
    check(`every carried figure and label equals main_overview_2027.json (${compared} fields across ${P.length} programs; absent groups stay null)`, bad.length === 0, bad.slice(0, 8).join("; "));
  } else {
    process.stdout.write("  · main_overview_2027.json comparison skipped (no --src checkout)\n");
  }

  // 2. Every cell recomputed from our parquet rows (same trace partition as the bridge check above).
  for (const p of P) {
    const parquet = resolve(OUT, p.key, "projects.parquet");
    if (!existsSync(parquet)) { check(`${p.key}: projects.parquet present for the recomputation`, false, parquet); continue; }
    const h = `${p.house_stage}_php`;
    // Grouped DPWH rows carry their member records; every other row is one record.
    const members = (side: "nep" | "house") => p.key === "dpwh"
      ? `coalesce(json_array_length(record_json->'$.${side === "nep" ? "nep" : p.house_stage === "hgab3" ? "third" : "second"}.records'), 1)`
      : "1";
    const sql = `
      WITH t AS (SELECT *, CASE
        WHEN trace LIKE '%segment_scope_review%' THEN 'scope_review'
        WHEN trace LIKE '%house_only_candidate%' OR trace IN ('fuzzy_candidate', 'ambiguous') THEN 'house_only'
        WHEN trace LIKE '%nep_only_candidate%' THEN 'nep_only'
        WHEN trace LIKE '%candidate_increase%' THEN 'increased'
        WHEN trace LIKE '%candidate_decrease%' THEN 'decreased'
        WHEN trace LIKE '%amount_same%' THEN 'unchanged'
        WHEN ${h} IS NOT NULL AND nep_php IS NULL THEN 'house_only'
        WHEN nep_php IS NOT NULL AND ${h} IS NULL THEN 'nep_only'
        WHEN delta_php > 0 THEN 'increased' WHEN delta_php < 0 THEN 'decreased' ELSE 'unchanged' END g
        FROM read_parquet('${q(parquet)}'))
      SELECT g, count(*), coalesce(sum(${h}), 0), coalesce(sum(nep_php), 0), coalesce(sum(delta_php), 0),
             coalesce(sum(${members("house")}) FILTER (${h} IS NOT NULL), 0), coalesce(sum(${members("nep")}) FILTER (nep_php IS NOT NULL), 0)
      FROM t GROUP BY g`;
    const G: Record<string, { rows: number; house: number; nep: number; delta: number; houseRec: number; nepRec: number }> = {};
    for (const r of (await c.runAndReadAll(sql)).getRows()) {
      const [rows, house, nep, delta, houseRec, nepRec] = r.slice(1).map(num);
      G[String(r[0])] = { rows, house, nep, delta, houseRec, nepRec };
    }
    const g = (k: string) => G[k] ?? { rows: 0, house: 0, nep: 0, delta: 0, houseRec: 0, nepRec: 0 };
    const all = Object.values(G);
    const a = p.adjustments;
    const sr = p.scope_review;
    const cells: Array<[string, number | null, number]> = [
      ["insertions records", p.insertions.count, g("house_only").houseRec],
      ["insertions rows", p.insertions.comparison_rows ?? p.insertions.count, g("house_only").rows],
      ["insertions House PHP", p.insertions.amount_php, g("house_only").house],
      ["deletions records", p.deletions.count, g("nep_only").nepRec],
      ["deletions rows", p.deletions.comparison_rows ?? p.deletions.count, g("nep_only").rows],
      ["deletions NEP PHP", p.deletions.amount_php, g("nep_only").nep],
      ["unchanged records", p.unchanged.count, g("unchanged").houseRec],
      ["unchanged rows", p.unchanged.comparison_rows ?? p.unchanged.count, g("unchanged").rows],
      ["unchanged PHP (House)", p.unchanged.amount_php, g("unchanged").house],
      ["unchanged PHP (NEP)", p.unchanged.amount_php, g("unchanged").nep],
      ["increased pairs", a.increased_count, g("increased").rows],
      ["increased NEP", a.increased_nep_php, g("increased").nep],
      ["increased House", a.increased_house_php, g("increased").house],
      ["increased adjustment", a.increased_php, g("increased").delta],
      ["decreased pairs", a.reduced_count, g("decreased").rows],
      ["decreased NEP", a.reduced_nep_php, g("decreased").nep],
      ["decreased House", a.reduced_house_php, g("decreased").house],
      ["decreased adjustment", a.reduced_php, -g("decreased").delta],
      ["scope review pairs", sr?.count ?? 0, g("scope_review").rows],
      ["scope review NEP", sr?.nep_php ?? 0, g("scope_review").nep],
      ["scope review House", sr?.house_php ?? 0, g("scope_review").house],
      ["scope review net", sr?.net_php ?? 0, g("scope_review").delta],
      ["House records", p.sources.house.count, all.reduce((t, x) => t + x.houseRec, 0)],
      ["House PHP", p.sources.house.amount_php, all.reduce((t, x) => t + x.house, 0)],
      ["NEP records", p.sources.nep.count, all.reduce((t, x) => t + x.nepRec, 0)],
      ["NEP PHP", p.sources.nep.amount_php, all.reduce((t, x) => t + x.nep, 0)],
    ];
    const bad = cells.filter(([, x, y]) => x !== y);
    const split = p.insertions.comparison_rows != null && p.insertions.comparison_rows !== p.insertions.count
      ? ` · insertions ${p.insertions.count.toLocaleString("en-US")} ${p.count_unit} in ${p.insertions.comparison_rows.toLocaleString("en-US")} rows` : "";
    check(`${p.key}: every candidate-change cell recomputed from projects.parquet (${cells.length} figures${split})`, bad.length === 0, bad.map(([n, x, y]) => `${n} ${x} vs parquet ${y}`).join("; "));
  }

  // 3. Identities, partitions, types and the Total row.
  const idBad = P.filter((p) => p.insertions.amount_php - p.deletions.amount_php + p.adjustments.net_php + (p.scope_review?.net_php ?? 0) !== p.delta_php
    || p.sources.house.amount_php - p.sources.nep.amount_php !== p.delta_php
    || p.adjustments.net_php !== p.adjustments.increased_php - p.adjustments.reduced_php
    || p.adjustments.increased_house_php - p.adjustments.increased_nep_php !== p.adjustments.increased_php
    || p.adjustments.reduced_nep_php - p.adjustments.reduced_house_php !== p.adjustments.reduced_php);
  check("per program, insertions − deletions + net adjustments + scope-review net = House − NEP, and the pair bases tie to the adjustments", idBad.length === 0, idBad.map((p) => p.key).join(", "));
  const metaBad = P.filter((p) => {
    const m = raw.datasets.find((d) => d.key === p.key);
    const house = p.house_stage === "hgab3" ? m?.totals.hgab3_php : m?.totals.hgab2_php;
    const houseN = p.house_stage === "hgab3" ? m?.counts.hgab3 : m?.counts.hgab2;
    return !m || m.bridge.house_stage !== p.house_stage || house !== p.sources.house.amount_php || houseN !== p.sources.house.count
      || m.totals.nep_php !== p.sources.nep.amount_php || m.counts.nep !== p.sources.nep.count || m.bridge.net_php !== p.delta_php;
  });
  check("per program, House and NEP records and pesos equal the dataset's totals and counts, and House − NEP its bridge net", metaBad.length === 0, metaBad.map((p) => p.key).join(", "));
  const partBad = P.filter((p) => {
    const a = p.adjustments, ev = a.events, s = p.scope_review?.count ?? 0;
    if (ev) {
      // HFEP: changed funding-column records are revised columns plus columns on one side of a matched facility.
      return ev.revised + ev.added + ev.dropped !== a.count || p.sources.house.count !== p.insertions.count + p.unchanged.count + ev.revised + ev.dropped
        || p.sources.nep.count !== p.deletions.count + p.unchanged.count + ev.revised + ev.added;
    }
    return a.count !== a.increased_count + a.reduced_count || p.sources.house.count !== p.insertions.count + p.unchanged.count + a.count + s
      || p.sources.nep.count !== p.deletions.count + p.unchanged.count + a.count + s;
  });
  check("per program, House records = insertions + unchanged + changed + scope review, and NEP records likewise (HFEP: revised + one-sided columns)", partBad.length === 0, partBad.map((p) => p.key).join(", "));
  const intBad = P.filter((p) => {
    const a = p.adjustments;
    const nonNeg = [p.sources.nep.count, p.sources.nep.amount_php, p.sources.house.count, p.sources.house.amount_php,
      ...[p.insertions, p.deletions, p.unchanged].flatMap((x) => [x.count, x.amount_php, ...(x.comparison_rows == null ? [] : [x.comparison_rows])]),
      a.count, a.increased_count, a.reduced_count, a.increased_php, a.reduced_php, a.increased_nep_php, a.increased_house_php, a.reduced_nep_php, a.reduced_house_php,
      ...(p.scope_review ? [p.scope_review.count, p.scope_review.nep_php, p.scope_review.house_php] : [])];
    const signed = [a.net_php, p.delta_php, ...(p.scope_review ? [p.scope_review.net_php] : [])];
    return !nonNeg.every((v) => Number.isSafeInteger(v) && v >= 0) || !signed.every(Number.isSafeInteger);
  });
  check("every figure is an integer peso or count (gross figures non-negative; only nets signed)", intBad.length === 0, intBad.map((p) => p.key).join(", "));
  const nullBad = P.filter((p) => (p.scope_review === null) !== (p.key === "hfep") || (p.adjustments.events === null) !== (p.key !== "hfep")
    || (p.insertions.comparison_rows === null) !== (p.key === "hfep"));
  check("absent groups are null, not zero: HFEP has no scope review or comparison-row counts; only HFEP carries column events", nullBad.length === 0, nullBad.map((p) => p.key).join(", "));
  const S = (f: (p: CcProgram) => number) => P.reduce((t, p) => t + f(p), 0);
  const T = cc.totals;
  const want: CcTotals = {
    programs: P.length,
    insertions: { count: S((p) => p.insertions.count), amount_php: S((p) => p.insertions.amount_php) },
    deletions: { count: S((p) => p.deletions.count), amount_php: S((p) => p.deletions.amount_php) },
    unchanged: { count: S((p) => p.unchanged.count), amount_php: S((p) => p.unchanged.amount_php) },
    increased: { count: S((p) => p.adjustments.increased_count), nep_php: S((p) => p.adjustments.increased_nep_php), house_php: S((p) => p.adjustments.increased_house_php), php: S((p) => p.adjustments.increased_php) },
    decreased: { count: S((p) => p.adjustments.reduced_count), nep_php: S((p) => p.adjustments.reduced_nep_php), house_php: S((p) => p.adjustments.reduced_house_php), php: S((p) => p.adjustments.reduced_php) },
    scope_review: { count: S((p) => p.scope_review?.count ?? 0), nep_php: S((p) => p.scope_review?.nep_php ?? 0), house_php: S((p) => p.scope_review?.house_php ?? 0), net_php: S((p) => p.scope_review?.net_php ?? 0) },
    house: { count: S((p) => p.sources.house.count), amount_php: S((p) => p.sources.house.amount_php) },
    nep: { count: S((p) => p.sources.nep.count), amount_php: S((p) => p.sources.nep.amount_php) },
    delta_php: S((p) => p.delta_php),
  };
  check(`Total row is the sum of the ${P.length} programs, and its pesos reconcile: ${peso(T.insertions.amount_php)} − ${peso(T.deletions.amount_php)} + ${peso(T.increased.php)} − ${peso(T.decreased.php)} + ${peso(T.scope_review.net_php)} = ${peso(T.delta_php)} = House − NEP`,
    JSON.stringify(T) === JSON.stringify(want)
      && T.insertions.amount_php - T.deletions.amount_php + T.increased.php - T.decreased.php + T.scope_review.net_php === T.delta_php
      && T.house.amount_php - T.nep.amount_php === T.delta_php,
    JSON.stringify(T) === JSON.stringify(want) ? "identity fails" : "totals differ from the sum of programs");

  // The workbench's stricter DPWH split (its Highlights page), shown under the table: it partitions the same candidates.
  type Trace = { insertions: { comparison_rows: number; amount_php: number }; deletions: { comparison_rows: number; amount_php: number };
    unresolved_insertions: { comparison_rows: number; amount_php: number }; possible_replacements: { comparison_rows: number; amount_php: number };
    untraceable: { rows: number; amount_php: number } };
  const dp = P.find((p) => p.key === "dpwh") as (typeof P)[number] & { traceability?: Trace | null } | undefined;
  const t = dp?.traceability;
  check("DPWH's stricter count (no counterpart, plus held-out rows) partitions its insertion and deletion candidates",
    !!t && !!dp
      && t.insertions.comparison_rows + t.unresolved_insertions.comparison_rows === dp.insertions.comparison_rows
      && t.insertions.amount_php + t.unresolved_insertions.amount_php === dp.insertions.amount_php
      && t.deletions.comparison_rows + t.possible_replacements.comparison_rows === dp.deletions.comparison_rows
      && t.deletions.amount_php + t.possible_replacements.amount_php === dp.deletions.amount_php
      && t.untraceable.rows === t.unresolved_insertions.comparison_rows + t.possible_replacements.comparison_rows,
    t ? `${t.insertions.comparison_rows} + ${t.unresolved_insertions.comparison_rows} vs ${dp?.insertions.comparison_rows}` : "missing — run npm run import:hgab");
}

// ---------------------------------------------------------------------------
// "We are not ignorant" list (changes-list.json + changes-list.csv, npm run build:hgab-changes-list)
//
// Recomputed on the verifier's own path: the parquet rows through the same trace partition the bridge and
// candidate-change checks use (SQL, not TRACE_LABELS), the office groups from leaderboard.json (not the
// builder's union-find), the seat holders from districts.json. Then the CSV, parsed on its own, row for row.
// ---------------------------------------------------------------------------

/** RFC 4180 rows (quoted fields, doubled quotes, embedded newlines). */
function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); out.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); out.push(row); }
  return out;
}

/**
 * The static page (npm run build:hgab-not-ignorant): one item per list row,
 * numbered 1…N in order, each linking to its row's record page, built from
 * the current changes-list.json, with the counts line and the disclaimer.
 */
function verifyNotIgnorantPage(): void {
  process.stdout.write("\nwe-are-not-ignorant.html (static page)\n");
  const htmlPath = resolve(OUT, "we-are-not-ignorant.html");
  const listPath = resolve(OUT, "changes-list.json");
  check("we-are-not-ignorant.html present (npm run build:hgab-not-ignorant)", existsSync(htmlPath), htmlPath);
  if (!existsSync(htmlPath) || !existsSync(listPath)) return;
  const html = readFileSync(htmlPath, "utf8");
  const L = readJson<ChangesListData>(listPath);
  const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  check("carries the Worker's marker and was built from the current changes-list.json",
    html.includes("hgab-we-are-not-ignorant") && html.includes(L.built_at), "rerun npm run build:hgab-not-ignorant");
  const items = html.match(/<li class="hgab-wani-item /g)?.length ?? 0;
  check(`${items.toLocaleString("en-US")} items = ${L.rows.length.toLocaleString("en-US")} list rows`, items === L.rows.length);
  const nums = [...html.matchAll(/<span class="hgab-wani-n" aria-hidden="true">([\d,]+)<\/span>/g)].map((m) => Number(m[1].replace(/,/g, "")));
  const badNum = nums.findIndex((n, i) => n !== i + 1);
  check("numbered 1…N continuously, in list order", nums.length === L.rows.length && badNum === -1, badNum === -1 ? "" : `item ${badNum + 1} is numbered ${nums[badNum]}`);
  const hrefs = [...html.matchAll(/<a class="hgab-wani-ttl" href="([^"]*)">/g)].map((m) => unesc(m[1]));
  const badHref = hrefs.findIndex((h, i) => h !== L.rows[i]?.x);
  check("every item links to its own row's record page, in order", hrefs.length === L.rows.length && badHref === -1, badHref === -1 ? "" : `item ${badHref + 1}: ${hrefs[badHref]}`);
  const ins = html.match(/<li class="hgab-wani-item is-in"/g)?.length ?? 0;
  const insRows = L.rows.filter((r) => r.k === "inserted").length;
  check(`${ins.toLocaleString("en-US")} items marked inserted = ${insRows.toLocaleString("en-US")} inserted rows`, ins === insRows);
  check(`counts line says ${L.totals.records.toLocaleString("en-US")} projects`, html.includes(`${L.totals.records.toLocaleString("en-US")} inserted and adjusted projects`));
  check("footer carries the disclaimer", html.includes("the documents do not say who asked for any project") && html.includes("Matches are candidates, not findings"));
}

async function verifyChangesList(overview: Overview, c: DuckDBConnection): Promise<void> {
  process.stdout.write("\nchanges-list.json + changes-list.csv (We are not ignorant)\n");
  const jsonPath = resolve(OUT, "changes-list.json"), csvPath = resolve(OUT, "changes-list.csv");
  check("changes-list.json and changes-list.csv present (npm run build:hgab-changes-list)", existsSync(jsonPath) && existsSync(csvPath), `${jsonPath} / ${csvPath}`);
  if (!existsSync(jsonPath) || !existsSync(csvPath)) return;
  const L = readJson<ChangesListData>(jsonPath);
  const cc = readJson<{ candidate_changes?: CcBlock }>(resolve(OUT, "overview.json")).candidate_changes;
  const D = readJson<DistrictIndex>(resolve(OUT, "districts.json"));
  const LB = readJson<LeaderboardData>(resolve(OUT, "leaderboard.json"));
  if (!cc) { check("candidate_changes present for the list's reconciliation", false); return; }
  const rows = L.rows;
  // Status labels: TRACE_LABELS as written in the contract (label of each trace).
  const traceBlock = /export const TRACE_LABELS[^{]*\{([\s\S]*?)\n\};/.exec(readFileSync(CONTRACT, "utf8"))?.[1] ?? "";
  const traceLabels = new Map([...traceBlock.matchAll(/^\s*([a-z0-9_]+):\s*\{\s*label:\s*'([^']*)'/gm)].map((m) => [m[1], m[2]] as const));
  const keyOf = (p: string, id: string) => `${p}\u0000${id}`;

  check("schema 1, fiscal year 2027, source commit equals the overview and districts.json, a legend for every key the rows use",
    L.schema === CHANGES_LIST_SCHEMA && L.fiscal_year === 2027 && L.source_commit === overview.source_commit && L.source_commit === D.source_commit
      && JSON.stringify(L.legend) === JSON.stringify(CHANGES_LIST_LEGEND) && rows.every((r) => Object.keys(r).every((k) => k in L.legend)),
    `${L.schema} ${L.fiscal_year} ${L.source_commit}`);

  // 1. Every row from the parquet, and nothing else.
  const expected = new Map<string, { trace: string; kind: string; held: boolean; title: string; nep: number | null; house: number | null; delta: number | null; region: string | null; office: string | null; officeKind: string | null; records: number; nepPage: number | null; nepDoc: string | null; p2: number | null; p3: number | null; d2: string | null; d3: string | null }>();
  for (const p of cc.programs) {
    const h = `${p.house_stage}_php`;
    const members = p.key === "dpwh" ? `coalesce(json_array_length(record_json->'$.${p.house_stage === "hgab3" ? "third" : "second"}.records'), 1)` : "1";
    const sql = `
      WITH t AS (SELECT *, CASE
        WHEN trace LIKE '%segment_scope_review%' THEN 'scope_review'
        WHEN trace LIKE '%house_only_candidate%' OR trace IN ('fuzzy_candidate', 'ambiguous') THEN 'house_only'
        WHEN trace LIKE '%nep_only_candidate%' THEN 'nep_only'
        WHEN trace LIKE '%candidate_increase%' THEN 'increased'
        WHEN trace LIKE '%candidate_decrease%' THEN 'decreased'
        WHEN trace LIKE '%amount_same%' THEN 'unchanged'
        WHEN ${h} IS NOT NULL AND nep_php IS NULL THEN 'house_only'
        WHEN nep_php IS NOT NULL AND ${h} IS NULL THEN 'nep_only'
        WHEN delta_php > 0 THEN 'increased' WHEN delta_php < 0 THEN 'decreased' ELSE 'unchanged' END g
        FROM read_parquet('${q(resolve(OUT, p.key, "projects.parquet"))}'))
      SELECT id, g, trace IN ('fuzzy_candidate', 'ambiguous'), title, nep_php, ${h}, delta_php, region, office, office_kind,
             CASE WHEN ${h} IS NOT NULL THEN ${members} ELSE 0 END, nep_page, nep_doc, hgab2_page, hgab3_page, hgab2_doc, hgab3_doc, trace
      FROM t WHERE g IN ('house_only', 'increased', 'decreased')`;
    for (const r of (await c.runAndReadAll(sql)).getRows()) {
      const n = (v: unknown) => (v == null ? null : num(v)), s = (v: unknown) => (v == null ? null : String(v));
      expected.set(keyOf(p.key, String(r[0])), {
        trace: String(r[17]), kind: r[1] === "house_only" ? "inserted" : String(r[1]), held: r[2] === true, title: String(r[3] ?? ""), nep: n(r[4]), house: n(r[5]), delta: n(r[6]),
        region: s(r[7]), office: s(r[8]), officeKind: s(r[9]), records: num(r[10]), nepPage: n(r[11]), nepDoc: s(r[12]), p2: n(r[13]), p3: n(r[14]), d2: s(r[15]), d3: s(r[16]),
      });
    }
  }
  const seen = new Set<string>();
  const dup: string[] = [], extra: string[] = [], wrong: string[] = [];
  for (const r of rows) {
    const k = keyOf(r.p, r.i);
    if (seen.has(k)) dup.push(`${r.p} ${r.i}`);
    seen.add(k);
    const e = expected.get(k);
    if (!e) { extra.push(`${r.p} ${r.i}`); continue; }
    const diffs = [
      r.k !== e.kind && `kind ${r.k} vs ${e.kind}`, Boolean(r.u) !== e.held && `unconfirmed ${Boolean(r.u)} vs ${e.held}`, r.u !== undefined && r.u !== 1 && "u not 1",
      r.t !== e.title && "title", r.n !== e.nep && `NEP ${r.n} vs ${e.nep}`, r.h !== e.house && `House ${r.h} vs ${e.house}`,
      r.d !== (e.kind === "inserted" ? null : e.delta) && `change ${r.d} vs ${e.delta}`, r.r !== e.region && "region", r.o !== e.office && "office",
      (r.m ?? 1) !== (e.kind === "inserted" ? e.records : 1) && `lines ${r.m} vs ${e.records}`,
      r.x !== `/hgab/2027/${r.p}/p/${encodeURIComponent(r.i)}` && "record path",
      r.s !== traceLabels.get(e.trace) && `status "${r.s}" vs "${traceLabels.get(e.trace)}"`,
    ].filter(Boolean);
    if (diffs.length) wrong.push(`${r.p} ${r.i}: ${diffs.join(", ")}`);
  }
  const missing = [...expected.keys()].filter((k) => !seen.has(k)).map((k) => k.replace("\u0000", " "));
  check(`every insertion candidate, increase and decrease in the four parquets is listed once, field for field, and nothing else (${rows.length.toLocaleString("en-US")} rows; every id exists)`,
    rows.length === expected.size && !dup.length && !extra.length && !missing.length && !wrong.length,
    firstFew([...dup.map((x) => `duplicate ${x}`), ...extra.map((x) => `not in the parquet or not a change: ${x}`), ...missing.map((x) => `missing ${x}`), ...wrong]));

  // 2. Counts and pesos per program and kind = candidate_changes (and the file's own totals).
  const tally = (p: string, k: string) => {
    const xs = rows.filter((r) => r.p === p && r.k === k);
    return {
      rows: xs.length, records: xs.reduce((t, r) => t + (k === "inserted" ? (r.m ?? 1) : 1), 0),
      nep: xs.reduce((t, r) => t + (r.n ?? 0), 0), house: xs.reduce((t, r) => t + (r.h ?? 0), 0), delta: xs.reduce((t, r) => t + (r.d ?? 0), 0),
      heldRows: xs.filter((r) => r.u).length, heldPhp: xs.filter((r) => r.u).reduce((t, r) => t + (r.h ?? 0), 0),
    };
  };
  for (const p of cc.programs) {
    const a = p.adjustments, I = tally(p.key, "inserted"), U = tally(p.key, "increased"), R = tally(p.key, "decreased");
    const mine = L.programs.find((x) => x.key === p.key);
    const cells: Array<[string, number, number]> = [
      ["insertion records", I.records, p.insertions.count], ["insertion rows", I.rows, p.insertions.comparison_rows ?? p.insertions.count],
      ["insertion House", I.house, p.insertions.amount_php], ["insertion NEP", I.nep, 0],
      ["increased pairs", U.rows, a.increased_count], ["increased NEP", U.nep, a.increased_nep_php], ["increased House", U.house, a.increased_house_php], ["increased change", U.delta, a.increased_php],
      ["decreased pairs", R.rows, a.reduced_count], ["decreased NEP", R.nep, a.reduced_nep_php], ["decreased House", R.house, a.reduced_house_php], ["decreased change", -R.delta, a.reduced_php],
    ];
    const bad = cells.filter(([, x, y]) => x !== y);
    const own = !!mine && mine.house_stage === p.house_stage && (["inserted", "increased", "decreased"] as const).every((k) => {
      const t = tally(p.key, k), m = mine.kinds[k];
      return m.rows === t.rows && m.records === t.records && m.nep_php === t.nep && m.house_php === t.house && m.delta_php === t.delta && m.unconfirmed_rows === t.heldRows && m.unconfirmed_php === t.heldPhp;
    });
    check(`${p.key}: inserted ${I.records.toLocaleString("en-US")} lines in ${I.rows.toLocaleString("en-US")} rows ${peso(I.house)}${I.heldRows ? ` (${I.heldRows} unconfirmed, ${peso(I.heldPhp)})` : ""} · increased ${U.rows} ${peso(U.delta)} · decreased ${R.rows} −${peso(-R.delta)} — each equals candidate_changes and the file's totals`,
      bad.length === 0 && own, bad.map(([n, x, y]) => `${n} ${x} vs ${y}`).join("; ") || "programs[] totals differ");
  }
  const T = cc.totals;
  const records = rows.reduce((t, r) => t + (r.k === "inserted" ? (r.m ?? 1) : 1), 0);
  check(`totals: ${rows.length.toLocaleString("en-US")} rows, ${records.toLocaleString("en-US")} listed = ${T.insertions.count.toLocaleString("en-US")} insertions + ${T.increased.count} increases + ${T.decreased.count} decreases`,
    records === T.insertions.count + T.increased.count + T.decreased.count && L.totals.rows === rows.length && L.totals.records === records
      && L.totals.inserted_records === T.insertions.count && L.totals.adjusted_rows === T.increased.count + T.decreased.count,
    JSON.stringify(L.totals));
  // Inserted, then increased, then decreased; within each kind, House amount largest first (none last).
  const kindRank: Record<string, number> = { inserted: 0, increased: 1, decreased: 2 };
  const unsorted = rows.findIndex((r, i) => {
    if (i === 0) return false;
    const a = rows[i - 1];
    const ka = kindRank[a.k] ?? 9, kb = kindRank[r.k] ?? 9;
    return kb < ka || (kb === ka && (r.h ?? -1) > (a.h ?? -1));
  });
  check("sorted inserted → increased → decreased, each by House bill amount largest first (none last)", unsorted === -1, unsorted === -1 ? "" : `row ${unsorted}: ${rows[unsorted].i}`);

  // 3. Representatives: office label → office → its leaderboard group → districts.json seat holders, undivided.
  const officeOfLabel = new Map<string, string>();
  for (const o of Object.values(D.offices)) {
    const label = o.kind === "regional_group" ? null : o.years.find((y) => y.fy === 2027 && y.stage === "hgab3")?.matched_label ?? null;
    if (label && o.fy2027) officeOfLabel.set(label, o.id);
  }
  const entryOf = new Map<string, LeaderEntry>();
  for (const e of LB.entries) for (const o of e.offices) entryOf.set(o.id, e);
  const cards = new Map(D.districts.map((d) => [d.id, d] as const));
  const seatName = (rep: Representative | null) => displayName(!rep ? null : rep.status === "ambiguous" ? (rep.name || (rep.candidates ?? []).map((x) => x.name).filter(Boolean).join(" / ") || null) : rep.name);
  const officeChange = new Set(D.office_change.row_ids), noOffice = new Set(D.no_office.row_ids);
  const repBad: string[] = [], noRepBad: string[] = [];
  let withReps = 0, shared = 0, names = 0;
  for (const r of rows) {
    const e = expected.get(keyOf(r.p, r.i));
    if (!e) continue;
    if (r.p !== "dpwh") {
      if (r.o !== null || r.w !== null || r.tr !== null || r.ds !== null || r.rp !== null) noRepBad.push(`${r.p} ${r.i}: the list names no office, yet the row carries one`);
      continue;
    }
    const want = officeChange.has(r.i) ? "office_change" : noOffice.has(r.i) ? "no_office" : e.officeKind === "Central Office" ? "central" : e.officeKind === "Regional offices" ? "regional" : "office";
    if (r.w !== want) { (want === "office" ? repBad : noRepBad).push(`${r.i}: basis ${r.w}, expected ${want}`); continue; }
    if (want !== "office") {
      if (r.tr !== null || r.ds !== null || r.rp !== null) noRepBad.push(`${r.i} (${want}) lists districts or representatives`);
      continue;
    }
    const officeId = officeOfLabel.get(r.o ?? "");
    const entry = officeId ? entryOf.get(officeId) : undefined;
    if (!entry) { repBad.push(`${r.i}: office "${r.o}" is in no leaderboard group`); continue; }
    const ds = [...entry.people].sort((a, b) => a.district.localeCompare(b.district, "en", { numeric: true })).map((p) => cards.get(p.district_id));
    if (ds.some((d) => !d)) { repBad.push(`${r.i}: a district of ${officeId} is not in districts.json`); continue; }
    const wantReps = ds.map((d) => seatName(d!.representative));
    const wantDs = districtsServedText(ds as DistrictCard[]);
    if (r.tr !== entry.tier || JSON.stringify(r.rp) !== JSON.stringify(wantReps) || r.ds !== wantDs || (entry.tier === "B") !== (wantReps.length > 1)) {
      repBad.push(`${r.i}: ${r.tr} "${r.ds}" ${JSON.stringify(r.rp)} vs ${entry.tier} "${wantDs}" ${JSON.stringify(wantReps)}`);
    }
    withReps++; names += wantReps.length; if (entry.tier === "B") shared++;
  }
  check(`every representative listed is the districts.json seat holder of a district the office's group serves, all of them, in order (${withReps.toLocaleString("en-US")} DPWH rows, ${shared.toLocaleString("en-US")} under shared offices; ${names.toLocaleString("en-US")} names)`,
    repBad.length === 0 && withReps > 0, firstFew(repBad));
  const basis = (w: string) => rows.filter((r) => r.w === w).length;
  check(`no representative on Central Office (${basis("central").toLocaleString("en-US")}), regional (${basis("regional")}), office-change (${basis("office_change")}) or no-office (${basis("no_office")}) lines, nor on the three lists`,
    noRepBad.length === 0 && rows.filter((r) => r.p === "dpwh" && officeChange.has(r.i)).every((r) => r.w === "office_change"), firstFew(noRepBad));

  // 4. The CSV, parsed on its own: header, BOM, row for row with the JSON, sums again.
  const text = readFileSync(csvPath, "utf8");
  const table = parseCsv(text.startsWith("\uFEFF") ? text.slice(1) : text).filter((x) => !(x.length === 1 && x[0] === ""));
  const [head, ...body] = table;
  const col = new Map(head.map((h, i) => [h, i]));
  const cell = (row: string[], k: string) => row[col.get(k)!] ?? "";
  const int = (s: string) => (s === "" ? null : /^-?\d+$/.test(s) ? Number(s) : NaN);
  check(`CSV: UTF-8 with BOM, snake_case header of ${CHANGES_LIST_CSV_COLUMNS.length} columns, ${body.length.toLocaleString("en-US")} rows = the JSON's`,
    text.startsWith("\uFEFF") && head.join(",") === CHANGES_LIST_CSV_COLUMNS.join(",") && body.length === rows.length && body.every((x) => x.length === head.length),
    `${head.join(",").slice(0, 80)} · ${body.length} rows`);
  const csvBad: string[] = [];
  body.forEach((x, i) => {
    const r = rows[i];
    if (!r) return;
    const e = expected.get(keyOf(r.p, r.i));
    const meta = overview.datasets.find((d) => d.key === r.p);
    const third = e && meta ? houseCitations({ hgab2_page: e.p2, hgab3_page: e.p3, hgab2_doc: e.d2, hgab3_doc: e.d3 }, meta, overview.documents).filter((z) => z.reading === 3) : [];
    const want: Record<string, string | number | null> = {
      program: CHANGE_PROGRAM_LABELS[r.p], kind: r.k, status_label: r.s, unconfirmed_match: r.u ? "yes" : "", title: r.t, detail: r.pa ?? "",
      region: r.r ?? "", province: r.pv ?? "", office: r.o ?? "", tier: r.tr ?? "", districts_served: r.ds ?? "",
      representatives_of_those_districts: r.rp ? r.rp.join("; ") : "", record_id: r.i, record_url: `${CHANGES_LIST_SITE}${r.x}`,
      no_district_reason: r.w === null ? NO_DISTRICT_REASON.list : r.w === "office" ? "" : NO_DISTRICT_REASON[r.w],
      nep_document: r.n == null ? "" : e?.nepDoc ?? "", house_document: third[0]?.doc ?? "",
    };
    const nums: Record<string, number | null> = {
      nep_php: r.n, house_php: r.h, change_php: r.d, house_lines: r.h == null ? null : (r.m ?? 1),
      nep_page: r.n == null ? null : e?.nepPage ?? null, house_page: third[0]?.page ?? null,
    };
    const diffs = [
      ...Object.entries(want).filter(([k, v]) => cell(x, k) !== String(v ?? "")).map(([k]) => k),
      ...Object.entries(nums).filter(([k, v]) => int(cell(x, k)) !== v).map(([k]) => k),
      r.h != null && third.length !== 1 && "house page",
    ].filter(Boolean);
    if (diffs.length) csvBad.push(`line ${i + 2} (${r.i}): ${diffs.join(", ")}`);
  });
  check("CSV and JSON agree row for row: every text cell, exact integer pesos (empty = null), the absolute record link, the NEP page and the third-reading House page the site links",
    csvBad.length === 0, firstFew(csvBad));
  const csvSum = (p: string, k: string, f: string) => body.filter((x) => cell(x, "program") === p && cell(x, "kind") === k).reduce((t, x) => t + (int(cell(x, f)) ?? 0), 0);
  const csvSumBad = cc.programs.filter((p) => {
    const l = CHANGE_PROGRAM_LABELS[p.key], a = p.adjustments;
    return csvSum(l, "inserted", "house_lines") !== p.insertions.count || csvSum(l, "inserted", "house_php") !== p.insertions.amount_php
      || csvSum(l, "increased", "change_php") !== a.increased_php || csvSum(l, "decreased", "change_php") !== -a.reduced_php
      || csvSum(l, "increased", "house_php") !== a.increased_house_php || csvSum(l, "decreased", "nep_php") !== a.reduced_nep_php;
  });
  check("CSV sums per program and kind, read from the file alone, equal candidate_changes", csvSumBad.length === 0, csvSumBad.map((p) => p.key).join(", "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// ---------------------------------------------------------------------------
// Letters to representatives (letters/, npm run build:hgab-letters)
// ---------------------------------------------------------------------------

async function verifyLetters(overview: Overview, c: DuckDBConnection): Promise<void> {
  process.stdout.write("\nletters/ (write to your representative)\n");
  const dir = resolve(OUT, "letters");
  const indexPath = resolve(dir, "index.json");
  check("letters/index.json present (npm run build:hgab-letters)", existsSync(indexPath), indexPath);
  if (!existsSync(indexPath)) return;
  const ix = readJson<LetterIndex>(indexPath);
  const D = readJson<DistrictIndex>(resolve(OUT, "districts.json"));
  const LB = readJson<LeaderboardData>(resolve(OUT, "leaderboard.json"));
  const CL = readJson<ChangesListData>(resolve(OUT, "changes-list.json"));
  check(`schema ${LETTER_SCHEMA}, built from the current source commit`, ix.schema === LETTER_SCHEMA && ix.source_commit === overview.source_commit);
  const ids = ix.letters.map((l) => l.district_id);
  check(`one letter per district: ${ix.letters.length} = ${D.districts.length}, slugs unique and derived from the district id`,
    ix.letters.length === D.districts.length && new Set(ids).size === ids.length && D.districts.every((d) => ids.includes(d.id))
    && new Set(ix.letters.map((l) => l.slug)).size === ix.letters.length && ix.letters.every((l) => l.slug === letterSlug(l.district_id)));
  const missing = ix.letters.flatMap((l) => (["json", "txt", "pdf"] as const).filter((e) => !existsSync(resolve(dir, `${l.slug}.${e}`))).map((e) => `${l.slug}.${e}`));
  check("every letter has its JSON, text and PDF", missing.length === 0, firstFew(missing));
  const stray = readdirSync(dir).filter((f) => f !== "index.json" && !ix.letters.some((l) => f.startsWith(`${l.slug}.`)));
  check("no stray files in letters/", stray.length === 0, firstFew(stray));
  if (missing.length) return;

  // Expected groups and annexes, read again: office labels from districts.json, lines from the list and the parquet.
  const entryOf = new Map<string, LeaderEntry>();
  for (const e of LB.entries) for (const p of e.people) entryOf.set(p.district_id, e);
  const labelOf = new Map<string, string>();
  for (const o of Object.values(D.offices)) {
    const l = o.years.find((y) => y.fy === 2027 && y.stage === "hgab3" && y.matched_label)?.matched_label;
    if (l && o.kind !== "regional_group") labelOf.set(o.id, l);
  }
  const listed = new Map<string, string[]>();
  for (const r of CL.rows) if (r.p === "dpwh" && r.w === "office" && r.o) listed.set(r.o, [...(listed.get(r.o) ?? []), r.i]);
  const dropped = new Map<string, string[]>();
  for (const r of (await c.runAndReadAll(`SELECT id, office FROM read_parquet('${q(resolve(OUT, "dpwh", "projects.parquet"))}') WHERE trace = 'nep_only_candidate' AND office IS NOT NULL`)).getRows()) {
    dropped.set(String(r[1]), [...(dropped.get(String(r[1])) ?? []), String(r[0])]);
  }
  const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
  const cards = new Map(D.districts.map((d) => [d.id, d] as const));

  const bad: Record<string, string[]> = { recipients: [], annexes: [], figures: [], text: [], pdf: [], disclaimer: [], copies: [] };
  const inLetters = new Set<string>();
  for (const l of ix.letters) {
    const L = readJson<LetterData>(resolve(dir, `${l.slug}.json`));
    const e = entryOf.get(l.district_id) ?? null;
    // Recipients: own seat first, then the group's other districts, names as districts.json lists them.
    const want = e ? [l.district_id, ...e.people.map((p) => p.district_id).filter((x) => x !== l.district_id)] : [l.district_id];
    const names = (id: string) => { const r = cards.get(id)?.representative; return !r ? [] : r.status === "ambiguous" ? (r.candidates ?? []).map((x) => x.name) : [r.name]; };
    if (L.recipients.map((r) => r.district_id).join() !== want.join() || !L.recipients[0]?.own || L.recipients.slice(1).some((r) => r.own)
      || L.recipients.some((r) => r.names.join("|") !== names(r.district_id).filter(Boolean).join("|"))) bad.recipients.push(l.slug);
    // Annexes.
    const labels = (e?.offices ?? []).map((o) => labelOf.get(o.id) ?? "");
    const wantList = labels.flatMap((x) => listed.get(x) ?? []), wantDrop = labels.flatMap((x) => dropped.get(x) ?? []);
    if (!same([...L.inserted, ...L.adjusted].map((r) => r.i), wantList) || !same(L.dropped.map((r) => r.i), wantDrop)) bad.annexes.push(l.slug);
    for (const r of [...L.inserted, ...L.adjusted]) inLetters.add(r.i);
    // Figures = the leaderboard entry.
    const f = L.figures;
    if (e ? !f || f.nep_php !== e.nep_php || f.house_php !== e.hgab3_php || f.inserted_rows !== e.added_rows + e.held_rows || f.inserted_php !== e.added_php + e.held_php
      || f.unconfirmed_rows !== e.held_rows || f.dropped_rows !== e.dropped_rows || f.dropped_php !== e.dropped_php || L.tier !== e.tier : f !== null || L.tier !== null) bad.figures.push(l.slug);
    // The text file is the current composition; the PDF was printed after the JSON was written.
    const doc = composeLetter(L);
    const text = letterText(doc);
    if (readFileSync(resolve(dir, `${l.slug}.txt`), "utf8") !== `\uFEFF${text}`) bad.text.push(l.slug);
    // Copied to the Speaker, the Majority Leader and the Committee on Appropriations, right after the enclosures.
    const at = doc.blocks.findIndex((b) => b.kind === "copies"), cc = doc.blocks[at];
    if (!cc || cc.kind !== "copies" || doc.blocks[at - 1]?.kind !== "enclosures" || JSON.stringify(cc.items) !== JSON.stringify(COPY_FURNISHED)
      || !text.includes(["Copy furnished:", ...COPY_FURNISHED.map((x) => `  ${x}`)].join("\n"))) bad.copies.push(l.slug);
    const pdf = resolve(dir, `${l.slug}.pdf`);
    if (!readFileSync(pdf).subarray(0, 5).equals(Buffer.from("%PDF-")) || statSync(pdf).mtimeMs < statSync(resolve(dir, `${l.slug}.json`)).mtimeMs) bad.pdf.push(l.slug);
    // Plain words, not the technical paragraphs: the link to the full disclaimer, who asked, candidates, offices, shared totals.
    const plain = [`${LETTER_SITE}${DISCLAIMERS_PATH}`, "do not say who asked for any project", LETTER_CREDIT,
      ...(L.figures ? ["not a finding of wrongdoing", "not to any representative", "are not in this letter"] : []),
      ...(L.tier === "B" ? ["shared and not split", "may be in any of these districts"] : [])];
    if (plain.some((x) => !text.includes(x)) || /API snapshot|attribution tiers|upstream uncertainty/i.test(text)) bad.disclaimer.push(l.slug);
  }
  check("recipients: the district's own seat first, then every other district its DPWH office group serves, names as districts.json lists them", bad.recipients.length === 0, firstFew(bad.recipients));
  check("annexes: exactly the group's office lines of changes-list.json and its deletion candidates in the parquet", bad.annexes.length === 0, firstFew(bad.annexes));
  check("figures and tier equal the group's leaderboard entry (none for districts with no engineering office)", bad.figures.length === 0, firstFew(bad.figures));
  const officeRows = CL.rows.filter((r) => r.p === "dpwh" && r.w === "office").length;
  check(`every office line of the list is in a letter: ${inLetters.size.toLocaleString("en-US")} = ${officeRows.toLocaleString("en-US")}`, inLetters.size === officeRows);
  check("every text file = letterText(composeLetter(json)), UTF-8 with BOM (rerun npm run build:hgab-letters)", bad.text.length === 0, firstFew(bad.text));
  check("every PDF is a PDF printed after its JSON", bad.pdf.length === 0, firstFew(bad.pdf));
  check("every letter copies the Speaker, the Majority Leader and the Committee on Appropriations, after the enclosures", bad.copies.length === 0, firstFew(bad.copies));
  check("every letter states the disclaimers in plain words, links the full disclaimer, credits the template, and quotes none of the technical paragraphs", bad.disclaimer.length === 0, firstFew(bad.disclaimer));
}

// ---------------------------------------------------------------------------
// Budget history (history.json + history.csv), recomputed on the verifier's own path: enacted budgets from
// the row-level extracts (the builder reads the PAP tables), the tracker sheets parsed again, the FY2027 NEP
// and House bill from their files, and what Volumes I-A, I-B and I-C publish.
// ---------------------------------------------------------------------------

async function verifyHistory(c: DuckDBConnection): Promise<void> {
  process.stdout.write("\nhistory.json + history.csv (Budget history)\n");
  const jsonPath = resolve(OUT, "history.json"), csvPath = resolve(OUT, "history.csv");
  check("history.json and history.csv present (npm run build:hgab-history)", existsSync(jsonPath) && existsSync(csvPath), `${jsonPath} / ${csvPath}`);
  if (!existsSync(jsonPath) || !existsSync(csvPath)) return;
  const H = readJson<HistoryData>(jsonPath);
  const N = HISTORY_COLUMNS.length;
  const ix = (key: string) => HISTORY_COLUMNS.findIndex((x) => x.key === key);
  const same = (a: number | null, b: number | null) => (a ?? 0) === (b ?? 0);
  const fmtCell = (v: number | null) => (v == null ? "null" : peso(v));

  check("schema 1; columns and series exactly as the contract lists them",
    H.schema === HISTORY_SCHEMA && JSON.stringify(H.columns) === JSON.stringify(HISTORY_COLUMNS)
      && JSON.stringify(H.series.map((x) => [x.key, x.label, x.parts.map((p) => [p.key, p.label])]))
        === JSON.stringify(HISTORY_SERIES.map((x) => [x.key, x.label, x.parts.map((p) => [p.key, p.label])])));

  // Shape: integer pesos, series = sum of parts, foreign ≤ amount, uncounted series carry no project counts.
  const bad: string[] = [];
  for (const s of H.series) {
    const def = HISTORY_SERIES.find((d) => d.key === s.key)!;
    for (const arr of [s.php, s.projects, s.foreign_php, ...s.parts.flatMap((p) => [p.php, p.projects, p.foreign_php])]) {
      if (arr.length !== N || arr.some((v) => v != null && !(Number.isSafeInteger(v) && v >= 0))) bad.push(`${s.key}: bad cells`);
    }
    for (let i = 0; i < N; i++) {
      const parts = s.parts.map((p) => p.php[i]).filter((v): v is number => v != null);
      const sum = parts.length ? parts.reduce((a, b) => a + b, 0) : null;
      if (sum !== s.php[i]) bad.push(`${s.key} ${HISTORY_COLUMNS[i].key}: ${fmtCell(s.php[i])} ≠ parts ${fmtCell(sum)}`);
      if (s.foreign_php[i] != null && (s.php[i] == null || s.foreign_php[i]! > s.php[i]!)) bad.push(`${s.key} ${HISTORY_COLUMNS[i].key}: foreign-assisted exceeds the amount`);
      if (!def.counted && s.projects[i] != null) bad.push(`${s.key}: a one-line program carries a project count`);
    }
  }
  check("integer pesos; every series equals the sum of its parts; foreign-assisted within the amount; DepEd and DOH uncounted", bad.length === 0, bad.slice(0, 4).join("; "));

  const part = (sk: string, pk: string) => H.series.find((s) => s.key === sk)!.parts.find((p) => p.key === pk)!;
  const defs = HISTORY_SERIES.flatMap((s) => s.parts.map((p) => ({ s, p })));

  // 1. Enacted budgets FY2020–FY2026 from the row-level extracts.
  const DATA = resolve(GAA, "..");
  const extracts = ["18", "07", "13"].map((d) => resolve(DATA, d, "full_extract.csv"));
  if (!extracts.every((x) => existsSync(x))) {
    check("GAA extracts present for the enacted-budget recomputation", false, extracts.filter((x) => !existsSync(x)).join(", "));
  } else {
    await c.run(`CREATE OR REPLACE TABLE hy_gaa AS
      SELECT department AS dept, CAST(year AS INTEGER) AS fy, prexc_fpap_id AS code, SUM(CAST(ROUND(TRY_CAST(amt AS DOUBLE) * 1000) AS BIGINT)) AS php
      FROM read_csv([${extracts.map((x) => `'${x}'`).join(", ")}], all_varchar = true, header = true, union_by_name = true)
      WHERE prexc_fpap_id NOT LIKE '%\\_%' ESCAPE '\\'
      GROUP BY ALL HAVING SUM(CAST(ROUND(TRY_CAST(amt AS DOUBLE) * 1000) AS BIGINT)) > 0`);
    const where = (p: HistoryPartDef) => p.foreign
      ? "dept = '18' AND code LIKE '3%' AND substr(code, 7, 1) = '3'"
      : `dept = '${p.codes!.dept}' AND (${p.codes!.prefixes.map((x) => `code LIKE '${x}%'`).join(" OR ")})`;
    const off: string[] = [];
    let cells = 0;
    for (const { s, p } of defs) {
      if (!p.codes && !p.foreign) continue;
      const got = new Map((await c.runAndReadAll(`SELECT fy, SUM(php), COUNT(*) FROM hy_gaa WHERE ${where(p)} GROUP BY fy`)).getRows().map((r) => [Number(r[0]), { php: Number(r[1]), n: Number(r[2]) }] as const));
      const J = part(s.key, p.key);
      for (const col of HISTORY_COLUMNS.filter((x) => x.stage === "gaa")) {
        const i = ix(col.key), g = got.get(col.fy) ?? null;
        cells++;
        if ((g?.php ?? null) !== J.php[i]) off.push(`${s.key}:${p.key} ${col.key} ${fmtCell(g?.php ?? null)} vs ${fmtCell(J.php[i])}`);
        if (s.counted && (g?.n ?? null) !== J.projects[i]) off.push(`${s.key}:${p.key} ${col.key} ${g?.n ?? null} vs ${J.projects[i]} projects`);
      }
    }
    check(`every enacted-budget cell equals the row-level GAA extracts (${cells} cells, amounts and project counts)`, off.length === 0, off.slice(0, 4).join("; "));
  }

  // 2. FY2026 NEP, House and Senate: the tracker's sheets, parsed again.
  const sheets = new Map<string, string[][]>();
  for (const [k, f] of Object.entries(PBC_FILES)) if (existsSync(resolve(PBC, f))) sheets.set(k, parseCsv(readFileSync(resolve(PBC, f), "utf8").replace(/^\uFEFF/, "")));
  if (sheets.size !== Object.keys(PBC_FILES).length) {
    check("People's Budget Coalition sheets present (--pbc)", false, PBC);
  } else {
    const off: string[] = [];
    const amount = (s: string | undefined) => { const t = (s ?? "").trim(); return t === "" ? null : Number(t.replace(/[,+]/g, "")); };
    for (const { s, p } of defs) {
      if (!p.pbc) continue;
      const table = sheets.get(p.pbc.sheet)!, head = table[0].map((h) => h.trim());
      const rows = table.slice(1).filter((r) => p.pbc!.rows.test((r[0] ?? "").trim()));
      const sum = (col: string) => { const vs = rows.map((r) => amount(r[head.indexOf(col)])).filter((v): v is number => v != null); return vs.length ? vs.reduce((a, b) => a + b, 0) : null; };
      const J = part(s.key, p.key);
      for (const [col, key] of [[PBC_COLUMNS.nep, "nep-2026"], [PBC_COLUMNS.house, "house-2026"], [PBC_COLUMNS.senate, "senate-2026"]] as const) {
        if (sum(col) !== J.php[ix(key)]) off.push(`${s.key}:${p.key} ${key} ${fmtCell(sum(col))} vs ${fmtCell(J.php[ix(key)])}`);
      }
      if (!same(sum(PBC_COLUMNS.gaa2025), J.php[ix("gaa-2025")])) off.push(`${s.key}:${p.key} tracker GAA2025 ${fmtCell(sum(PBC_COLUMNS.gaa2025))} vs FY2025 ${fmtCell(J.php[ix("gaa-2025")])}`);
    }
    for (const s of H.series.filter((x) => !HISTORY_SERIES.find((d) => d.key === x.key)!.parts.some((p) => p.pbc))) {
      for (const key of ["nep-2026", "house-2026", "senate-2026"]) if (s.php[ix(key)] != null) off.push(`${s.key} ${key}: a figure with no tracker row`);
    }
    check("FY2026 NEP, House and Senate cells equal the tracker's rows; its GAA2025 column equals our FY2025", off.length === 0, off.slice(0, 4).join("; "));
  }

  // 3. FY2027 NEP (DBM extract) and House bill (DPWH lines, third reading).
  const nepFiles = ["18", "07", "13"].map((d) => resolve(DATA, "2027", d, "line_items.parquet"));
  const parquet = resolve(OUT, "dpwh", "projects.parquet");
  if (nepFiles.every((x) => existsSync(x)) && existsSync(parquet)) {
    const off: string[] = [];
    for (const { s, p } of defs) {
      const J = part(s.key, p.key);
      if (p.codes || p.foreign) {
        const w = p.foreign ? "department_id = '18' AND fpap_code LIKE '3%' AND substr(fpap_code, 7, 1) = '3'"
          : `department_id = '${p.codes!.dept}' AND (${p.codes!.prefixes.map((x) => `fpap_code LIKE '${x}%'`).join(" OR ")})`;
        const v = (await c.runAndReadAll(`SELECT SUM(amount) FROM read_parquet([${nepFiles.map((x) => `'${x}'`).join(", ")}], union_by_name = true) WHERE fy = 2027 AND ${w}`)).getRows()[0][0];
        const nep = v == null ? null : Number(v);
        if (nep !== J.php[ix("nep-2027")]) off.push(`${s.key}:${p.key} NEP ${fmtCell(nep)} vs ${fmtCell(J.php[ix("nep-2027")])}`);
      }
      if (s.department === "DPWH") {
        const rows = (await c.runAndReadAll(`SELECT program, pap, hgab3_php, CASE WHEN hgab3_php IS NOT NULL THEN coalesce(json_array_length(record_json->'$.third.records'), 1) ELSE 0 END FROM read_parquet('${parquet}')`)).getRows()
          .filter((r) => p.house && (!p.house.program || p.house.program.test(String(r[0] ?? ""))) && (!p.house.pap || p.house.pap.test(String(r[1] ?? ""))) && r[2] != null);
        const house = rows.length ? rows.reduce((a, r) => a + Number(r[2]), 0) : null;
        const lines = rows.length ? rows.reduce((a, r) => a + Number(r[3]), 0) : null;
        if (house !== J.php[ix("house-2027")] || lines !== J.projects[ix("house-2027")]) off.push(`${s.key}:${p.key} House ${fmtCell(house)}/${lines} vs ${fmtCell(J.php[ix("house-2027")])}/${J.projects[ix("house-2027")]}`);
      }
    }
    for (const x of DEPED_EXTRA_LINES) {
      const dept = HISTORY_SERIES.find((d) => d.key === x.series)!.parts[0].codes!.dept;
      const v = (await c.runAndReadAll(`SELECT SUM(amount) FROM read_parquet([${nepFiles.map((f) => `'${f}'`).join(", ")}], union_by_name = true) WHERE fy = 2027 AND department_id = '${dept}' AND fpap_code = '${x.code}'`)).getRows()[0][0];
      const got = (H.extras ?? []).find((e) => e.key === x.key)?.nep_php ?? null;
      if ((v == null ? null : Number(v)) !== got) off.push(`${x.key}: NEP ${fmtCell(v == null ? null : Number(v))} vs ${fmtCell(got)}`);
    }
    check("FY2027 NEP cells and DepEd's other lines equal the DBM extract; DPWH House-bill cells and line counts equal the parquet", off.length === 0, off.slice(0, 4).join("; "));
  } else {
    check("FY2027 NEP extracts and dpwh/projects.parquet present", false);
  }

  // 4. What the House bill publishes: Volume I-A program lines, the Volume I-C BIP subtotal, the Volume I-B provision.
  const text = (pdf: string) => (existsSync(pdf) ? execFileSync("pdftotext", ["-layout", pdf, "-"], { maxBuffer: 512 * 1024 * 1024 }).toString("utf8") : null);
  if (!CHECK_PDF) {
    process.stdout.write("  · published-volume checks skipped (--no-pdf)\n");
  } else {
    const ia = text(resolve(OUT, "pdf", "hb10858-3r-vol-ia.pdf"));
    check("Volume I-A present (pdf/hb10858-3r-vol-ia.pdf)", ia != null);
    if (ia) {
      const off: string[] = [];
      for (const { s, p } of defs.filter((x) => x.p.printed)) {
        const hits = ia.split("\n").filter((l) => p.printed!.test(l));
        const total = hits.length === 1 ? Number(p.printed!.exec(hits[0])![3].replace(/,/g, "")) : null;
        if (total == null || total !== part(s.key, p.key).php[ix("house-2027")]) off.push(`${s.key}: ${hits.length} lines, ${fmtCell(total)} vs ${fmtCell(part(s.key, p.key).php[ix("house-2027")])}`);
      }
      check("DepEd and DOH House-bill cells equal their program lines in Volume I-A", off.length === 0, off.join("; "));

      // The pages the cards and the data point to. pdftotext ends each page with a form feed; odd pages carry the
      // department's running head, which bounds its pages (± 1 for the even pages either side).
      const pages = ia.split("\f");
      const HEAD: Record<string, string> = { "07": "DEPARTMENT OF EDUCATION", "13": "DEPARTMENT OF HEALTH" };
      const span = (dept: string) => {
        const at = pages.flatMap((t, i) => (t.split("\n").slice(0, 3).some((l) => new RegExp(`^\\s*${HEAD[dept]}\\s+\\d+\\s*$`).test(l)) ? [i + 1] : []));
        return at.length ? [Math.min(...at) - 1, Math.max(...at) + 1] as const : null;
      };
      const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pageOff: string[] = [];
      for (const pr of H.printed) {
        const def = defs.find((d) => d.s.key === pr.series && d.p.label === pr.label);
        const onPage = def?.p.printed ? [...(pages[pr.page - 1] ?? "").matchAll(new RegExp(def.p.printed.source, "gm"))].length : 0;
        if (onPage !== 1) pageOff.push(`${pr.series}: p.${pr.page} has ${onPage} program lines`);
        const m = pr.provision_page == null ? null
          : new RegExp(`^\\s*\\d+\\s+\\d+\\.\\s+${escRe(pr.label)}\\.\\s+The amount([^\\n]*)`, "m").exec(pages[pr.provision_page - 1] ?? "");
        const stated = m ? /\(P([\d,]+)\)/.exec(m[1]) : null;
        if (!m) pageOff.push(`${pr.series}: no special provision on p.${pr.provision_page}`);
        else if (stated && Number(stated[1].replace(/,/g, "")) !== pr.total_php) pageOff.push(`${pr.series}: the provision states ₱${stated[1]}, the line ${peso(pr.total_php)}`);
      }
      check("each program line and its special provision are on the pages history.json links to; a stated amount equals the line", pageOff.length === 0, pageOff.join("; "));

      // DepEd's other lines for school facilities: each printed once within DepEd's pages, its expense classes adding
      // up to its total, which with its page must be what history.json has.
      const exOff: string[] = [];
      const ex = H.extras ?? [];
      if (JSON.stringify(ex.map((x) => [x.series, x.key, x.label, x.plain])) !== JSON.stringify(DEPED_EXTRA_LINES.map((x) => [x.series, x.key, x.label, x.plain]))) exOff.push("history.json's extras differ from the contract");
      for (const x of DEPED_EXTRA_LINES) {
        const r = span(HISTORY_SERIES.find((d) => d.key === x.series)!.parts[0].codes!.dept);
        if (!r) { exOff.push(`${x.key}: no ${x.series} pages found`); continue; }
        const hits = pages.flatMap((t, i) => (i + 1 >= r[0] && i + 1 <= r[1]
          ? [...t.matchAll(new RegExp(x.printed.source, "gm"))].map((m) => ({ page: i + 1, nums: m.slice(1).map((v) => Number(v.replace(/,/g, ""))) }))
          : []));
        const h = hits.length === 1 ? hits[0] : null, total = h ? h.nums[h.nums.length - 1] : null;
        const got = ex.find((e) => e.key === x.key);
        if (!h || h.nums.slice(0, -1).reduce((a, b) => a + b, 0) !== total || total !== got?.house_php || h.page !== got?.page) {
          exOff.push(`${x.key}: ${hits.length} lines in pp.${r[0]}–${r[1]}, ${fmtCell(total)} p.${h?.page ?? "—"} vs ${fmtCell(got?.house_php ?? null)} p.${got?.page ?? "—"}`);
        }
      }
      check(`DepEd's other lines for school facilities (${DEPED_EXTRA_LINES.length}): each printed once in DepEd's pages of Volume I-A, amount and page as history.json has them`, exOff.length === 0, exOff.join("; "));

      // The DOH card's note: its Quick Response Fund's provision also names emergency supplies and staff, and the
      // World Bank health project (loan 9781-PH) is printed once, as its program line, with no provision.
      const r = span("13");
      const flat = r ? pages.slice(r[0] - 1, r[1]).join("\n").split("\n").map((l) => l.replace(/^\s*\d+\s+/, "").replace(/\s+\d+\s*$/, "")).join(" ").replace(/\s+/g, " ") : "";
      const qrf = /\d+\. Quick Response Fund\. The amount (.{0,1200})/.exec(flat)?.[1] ?? "";
      const named = ["repair of health facilities", "emergency health commodities/supplies", "emergency engagement of health personnel"].every((w) => qrf.includes(w));
      const wb = (ia.match(/Health System Resilience Project/g) ?? []).length;
      check("DOH's note: its Quick Response Fund's provision also names emergency supplies and staff; the World Bank health project has no provision in Volume I-A",
        r != null && named && wb === 1, `${r ? "" : "no DOH pages; "}${named ? "" : "the Quick Response Fund provision changed; "}${wb} mentions of the World Bank project`);
    }
    const ic = text(resolve(OUT, "pdf", "hb10858-3r-vol-ic.pdf"));
    if (ic) {
      const m = [...ic.matchAll(/^\s*\d*\s*Basic Infrastructure Program \(BIP\)\s+([\d,]+)\s*\d*\s*$/gm)];
      const bip = H.series.find((s) => s.key === "bip")!.php[ix("house-2027")];
      check("BIP's House-bill total equals the subtotal Volume I-C publishes", m.length === 1 && Number(m[0][1].replace(/,/g, "")) === bip, `${m.length} lines; ${m[0]?.[1] ?? "—"} vs ${fmtCell(bip)}`);
    }
    const ib = text(resolve(OUT, "pdf", "hb10858-3r-vol-ib.pdf"));
    if (ib) {
      const norm = (x: string) => x.replace(/\s+\d+\s*$/gm, "").replace(/^\s*\d+\s+/gm, "").replace(/\s+/g, " ").trim();
      const flat = norm(ib);
      const q = HISTORY_DEFINITIONS.find((d) => d.key === "bip")!.quote!;
      check("BIP's definition is word for word the special provision published in Volume I-B", flat.includes(norm(q.text)));
    }
  }

  // 4b. The 2027 project lists the cards open: the same exact filters the Projects view applies, re-queried here.
  {
    const off: string[] = [];
    for (const def of HISTORY_SERIES) {
      const J = H.series.find((x) => x.key === def.key)!;
      if (!def.list2027) { if (J.list2027) off.push(`${def.key}: a list the contract does not define`); continue; }
      const L = J.list2027;
      if (!L || L.dataset !== def.list2027.dataset || JSON.stringify(L.params) !== JSON.stringify(def.list2027.params)) { off.push(`${def.key}: list missing or filters differ`); continue; }
      if (Object.keys(L.params).some((k) => !["program", "pap", "zone"].includes(k))) off.push(`${def.key}: a filter the Projects view does not read`);
      const pq = resolve(OUT, L.dataset, "projects.parquet");
      const cond = Object.entries(L.params).map(([k, v]) => `${k} = '${v.replace(/'/g, "''")}'`);
      const r = (await c.runAndReadAll(`SELECT SUM(nep_php), SUM(hgab3_php), COUNT(nep_php), COUNT(hgab3_php) FROM read_parquet('${pq}')${cond.length ? ` WHERE ${cond.join(" AND ")}` : ""}`)).getRows()[0].map((v) => Number(v ?? 0));
      if (r[0] !== L.nep_php || r[1] !== L.house_php || r[2] !== L.nep_rows || r[3] !== L.house_rows) off.push(`${def.key}: list ${peso(r[0])}/${peso(r[1])} ${r[2]}/${r[3]} rows vs ${peso(L.nep_php)}/${peso(L.house_php)} ${L.nep_rows}/${L.house_rows}`);
      const nepCell = J.php[ix("nep-2027")] ?? 0, houseCell = J.php[ix("house-2027")] ?? 0;
      if (L.nep_php + L.unlisted_php + L.nep_list_gap_php !== nepCell || L.house_php + L.unlisted_php !== houseCell) off.push(`${def.key}: list + unlisted ≠ the line's 2027 cells`);
      if (J.department === "DPWH" && (L.unlisted_php !== 0 || L.nep_list_gap_php !== 0)) off.push(`${def.key}: a DPWH list must be the whole line`);
    }
    check("every card's 2027 project list re-queries to its figures (DOH: plus operating costs and the documented NEP list gap)", off.length === 0, off.slice(0, 4).join("; "));
  }

  // 4c. DepEd's and DOH's "every enacted budget" links search the GAA explorer by name: the name must still be the
  // published description of the series' program code in every year it has an amount (a rename would break the link).
  {
    const off: string[] = [];
    for (const def of HISTORY_SERIES.filter((d) => d.gaaHistory)) {
      const h = def.gaaHistory!, codes = def.parts.flatMap((p) => p.codes?.prefixes ?? []);
      const dir = resolve(GAA, "..", h.dept, "fpaps");
      if (!existsSync(dir)) { off.push(`${def.key}: ${dir} missing`); continue; }
      const rows = (await c.runAndReadAll(`SELECT DISTINCT year, description FROM read_parquet('${dir}/*/*.parquet', hive_partitioning = true) WHERE code IN (${codes.map((x) => `'${x}'`).join(", ")}) AND amount > 0`)).getRows();
      const misses = rows.filter((r) => !String(r[1] ?? "").toLowerCase().includes(h.q.toLowerCase()));
      if (!rows.length || misses.length) off.push(`${def.key}: "${h.q}" not in ${misses.map((r) => `FY${r[0]} "${r[1]}"`).join(", ") || "any year"}`);
    }
    check("DepEd's and DOH's enacted-budget links search by a name every year publishes", off.length === 0, off.join("; "));
  }

  // 5. The CSV, parsed on its own.
  const rows = parseCsv(readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "")).filter((r) => r.length > 1);
  const expected: string[][] = [];
  for (const s of H.series) {
    const outs = [...s.parts.map((p) => ({ label: p.label, php: p.php, projects: p.projects })), ...(s.parts.length > 1 ? [{ label: "Total", php: s.php, projects: s.projects }] : [])];
    for (const o of outs) HISTORY_COLUMNS.forEach((col, i) => expected.push([s.label, o.label, s.department, String(col.fy), col.stage, col.label, o.php[i] == null ? "" : String(o.php[i]), o.projects[i] == null ? "" : String(o.projects[i]), col.source]));
  }
  check("history.csv: the header, then one row per part and column, amounts exact", JSON.stringify(rows[0]) === JSON.stringify([...HISTORY_CSV_COLUMNS])
    && rows.length - 1 === expected.length && expected.every((e, i) => JSON.stringify(e) === JSON.stringify(rows[i + 1])), `${rows.length - 1} rows vs ${expected.length}`);

  // 6. Reader copy: plain words, sentences of at most 20 words.
  const copy = [...HISTORY_SERIES.map((s) => s.plain), ...HISTORY_DEFINITIONS.flatMap((d) => d.plain), ...DEPED_EXTRA_LINES.map((x) => x.plain)];
  const hits = copy.flatMap((t) => readerCopyHits(t).map((h) => `${h} in "${t.slice(0, 40)}…"`));
  const long = copy.flatMap((t) => t.split(/(?<=[.!?])\s+/)).filter((x) => x.split(/\s+/).length > 20);
  check("history reader copy: no technical words, no sentence over 20 words", hits.length === 0 && long.length === 0, [...hits, ...long].slice(0, 3).join("; "));
}

// ---------------------------------------------------------------------------
// Multi-purpose buildings map (mpb-years/), recomputed on the verifier's own path: the enacted-budget lines from
// the row-level extract (the builder reads the PAP tables), the FY2027 lines from projects.parquet, the chart
// totals from history.json, and the placement rules from the files themselves.
// ---------------------------------------------------------------------------

async function verifyMpbYears(c: DuckDBConnection): Promise<void> {
  process.stdout.write("\nmpb-years/ (Multi-purpose buildings map)\n");
  const dir = resolve(OUT, "mpb-years");
  const files = ["lines.json", "summary.json", "districts.geojson", "lines.csv"].map((f) => resolve(dir, f));
  check("lines.json, summary.json, districts.geojson and lines.csv present (npm run build:hgab-mpb-years)", files.every((f) => existsSync(f)), dir);
  if (!files.every((f) => existsSync(f))) return;
  const raw = readJson<MpbLinesFile>(files[0]);
  const S = readJson<MpbSummary>(files[1]);
  const D = decodeMpbLines(raw);
  const H = readJson<HistoryData>(resolve(OUT, "history.json"));
  const districts = readJson<{ districts: Array<{ id: string }> }>(resolve(OUT, "districts.json")).districts.map((d) => d.id).sort();

  check("schema 1, source commit pinned, and the same build as summary.json", raw.schema === 1 && /^[0-9a-f]{40}$/.test(raw.source_commit)
    && raw.source_commit === S.source.commit && raw.built_at === S.built_at, `${raw.source_commit} / ${raw.built_at} vs ${S.built_at}`);
  check("the district dictionary is our 254 legislative districts", JSON.stringify(D.districts.map((d) => d.id).sort()) === JSON.stringify(districts));
  const geo = readJson<{ features: Array<{ properties: { id: string } }> }>(files[2]);
  check("districts.geojson: one outline per legislative district", JSON.stringify(geo.features.map((f) => f.properties.id).sort()) === JSON.stringify(districts), `${geo.features.length} outlines`);

  // 1. Enacted budgets FY2020–FY2026: every line on a multi-purpose building PAP, from the row-level extract.
  const PREFIXES = ["300226", "300220", "300103", "300104"];
  const extract = resolve(GAA, "full_extract.csv");
  const gaaRows = (await c.runAndReadAll(`SELECT CAST(year AS INTEGER) fy, prexc_fpap_id code, SUM(CAST(ROUND(CAST(amt AS DOUBLE) * 1000) AS BIGINT)) php
      FROM read_csv('${q(extract)}', all_varchar = true, header = true)
      WHERE (${PREFIXES.map((x) => `prexc_fpap_id LIKE '${x}%'`).join(" OR ")}) AND prexc_fpap_id NOT LIKE '%\\_%' ESCAPE '\\'
      GROUP BY 1, 2 HAVING SUM(CAST(amt AS DOUBLE)) > 0`)).getRows();
  const fromExtract = new Map(gaaRows.map((r) => [`gaa:${num(r[0])}:${String(r[1])}`, num(r[2])]));
  const papLines = D.lines.filter((l) => l.fy >= 2020 && l.fy < 2027 && l.rule !== "title");
  const off: string[] = [];
  for (const l of papLines) if (fromExtract.get(l.id) !== l.gaa) off.push(`${l.id}: ${peso(l.gaa)} vs extract ${peso(fromExtract.get(l.id))}`);
  const ours = new Set(papLines.map((l) => l.id));
  for (const id of fromExtract.keys()) if (!ours.has(id)) off.push(`${id} missing`);
  check(`enacted budgets: the ${papLines.length.toLocaleString("en-US")} lines on multi-purpose building PAPs are exactly the extract's, amount for amount`, off.length === 0, off.slice(0, 4).join("; "));
  // FY2015–FY2018: every line, amount for amount, from the GAA history release's yearly files (summed per code), and
  // in FY2018 every code with an amount on a multi-purpose building PAP.
  const HIST = resolve(arg("gaa-history", "data/gaa-history"));
  const histYears = [2015, 2016, 2017, 2018];
  const histFiles = histYears.map((y) => resolve(HIST, "parquet", `gaa-${y}.parquet`));
  if (histFiles.every((f) => existsSync(f))) {
    const hr = (await c.runAndReadAll(`SELECT fy, fpap_code, SUM(amount) FROM read_parquet([${histFiles.map((f) => `'${q(f)}'`).join(", ")}], union_by_name = true)
        WHERE department_id = '18' GROUP BY 1, 2`)).getRows();
    const hist = new Map(hr.map((r) => [`gaa:${num(r[0])}:${String(r[1])}`, num(r[2])]));
    const offH: string[] = [];
    const histLines = D.lines.filter((l) => l.fy >= 2015 && l.fy <= 2018);
    for (const l of histLines) if (hist.get(l.id) !== l.gaa) offH.push(`${l.id}: ${peso(l.gaa)} vs release ${peso(hist.get(l.id))}`);
    const pap18 = new Set(D.lines.filter((l) => l.fy === 2018 && l.rule !== "title").map((l) => l.id));
    for (const [id, php] of hist) if (id.startsWith("gaa:2018:") && php > 0 && PREFIXES.some((x) => id.slice(9).startsWith(x)) && !pap18.has(id)) offH.push(`${id} missing`);
    check(`FY2015–FY2018: the ${histLines.length.toLocaleString("en-US")} lines equal the GAA history release, amount for amount; FY2018's multi-purpose building PAP lines are all in`,
      offH.length === 0 && histLines.length > 0, offH.slice(0, 4).join("; "));
  } else check("FY2015–FY2018 GAA history release present (--gaa-history)", false, HIST);

  // FY2019: the two multi-purpose building PAP headings, read here from the technical GAA's text with a plain regex
  // (not the builder's parser), against the FY2019 PAP lines.
  const t19 = resolve(HIST, "text", "2019", "32c79a9eba5fd2a5144e522c.txt");
  if (existsSync(t19)) {
    const txt = readFileSync(t19, "utf8").split("\n");
    const printed = (pap: string) => {
      const at = txt.findIndex((l) => l.startsWith(`${pap}000000000`));
      for (let k = at; at >= 0 && k < at + 12; k++) {
        const m = /(\d{1,3}(?:,\d{3})+)\s*$/.exec(txt[k]);
        if (m) return Number(m[1].replace(/,/g, ""));
      }
      return null;
    };
    const heads = ["300103", "300104"].map(printed);
    const ours = D.lines.filter((l) => l.fy === 2019 && l.rule !== "title").reduce((a, l) => a + (l.gaa ?? 0), 0);
    const want = heads.every((h) => h != null) ? heads.reduce((a, b) => a! + b!, 0)! : null;
    check(`FY2019: the multi-purpose building PAP lines add up to the two headings the technical GAA prints (${peso(want)})`, want === ours, `${peso(ours)} vs ${peso(want)}`);
  } else check("FY2019 technical GAA text present", false, t19);

  const titleOnly = D.lines.filter((l) => l.rule === "title");
  const badTitle = titleOnly.filter((l) => !/multi[\W_]*purpose/i.test(l.title) || (l.code && PREFIXES.some((x) => l.code!.startsWith(x))));
  check(`the ${titleOnly.length.toLocaleString("en-US")} lines in by title name a multi-purpose building and sit on other lines`, badTitle.length === 0, badTitle.slice(0, 3).map((l) => l.id).join("; "));

  // 2. FY2027: every DPWH row on the BIP multi-purpose building PAP, amounts as projects.parquet has them.
  const MPB_PAP = "BIP - Multi-Purpose Buildings/ Facilities to support Social Services";
  const parquet = resolve(OUT, "dpwh", "projects.parquet");
  const pq = new Map((await c.runAndReadAll(`SELECT id, pap, nep_php, hgab3_php FROM read_parquet('${q(parquet)}')`)).getRows()
    .map((r) => [String(r[0]), { pap: String(r[1]), nep: r[2] == null ? null : num(r[2]), house: r[3] == null ? null : num(r[3]) }]));
  const y27 = D.lines.filter((l) => l.fy === 2027);
  const off27: string[] = [];
  for (const l of y27) {
    const r = pq.get(l.id);
    if (!r) { off27.push(`${l.id} not in projects.parquet`); continue; }
    if (r.nep !== l.nep || r.house !== l.house) off27.push(`${l.id}: amounts differ`);
    if ((r.pap === MPB_PAP) !== (l.rule !== "title")) off27.push(`${l.id}: PAP rule disagrees`);
  }
  const ids27 = new Set(y27.map((l) => l.id));
  for (const [id, r] of pq) if (r.pap === MPB_PAP && !ids27.has(id)) off27.push(`${id} missing`);
  check(`FY2027: ${y27.length.toLocaleString("en-US")} lines; every BIP multi-purpose building row is in, amounts as projects.parquet has them`, off27.length === 0, off27.slice(0, 4).join("; "));

  // Each line's title links to where it is printed (lineSource: proof the line exists), and each link holds its line:
  //   FY2020–FY2026: the GAA browser's project (data/18/fpaps.json, under the Office of the Secretary), amount for amount;
  //   FY2015–FY2018: the GAA records the link searches by code (its department and scope), amount for amount;
  //   FY2019: the page of the technical GAA it opens prints its code (the text keeps a form feed between pages);
  //   FY2027: its row in the bicam report's DPWH list (Jason, 2026-12-28: "The DPWH projects need to point to the bicam
  //   dpwh"), a row of that list (data/bicam/2027/programs/dpwh/projects.parquet) and of our House bill projects.
  {
    const offS: string[] = [];
    const bicamPq = resolve(GAA, "..", "bicam/2027/programs/dpwh/projects.parquet");
    const bicamIds = existsSync(bicamPq)
      ? new Set((await c.runAndReadAll(`SELECT id FROM read_parquet('${q(bicamPq)}')`)).getRows().map((r) => String(r[0])))
      : null;
    if (!bicamIds) offS.push(`${bicamPq} not found (npm run build:bicam)`);
    const fp = new Map(readJson<{ data: Array<{ id: string; years: Record<string, { amount: number }> }> }>(resolve(GAA, "fpaps.json")).data
      .map((x) => [x.id, x.years]));
    const DEPT = "Department of Public Works and Highways (DPWH)";
    const SCOPE = "current_new_appropriations";
    const recs = histFiles.every((f) => existsSync(f))
      ? new Map((await c.runAndReadAll(`SELECT fy, fpap_code, SUM(amount) FROM read_parquet([${histFiles.map((f) => `'${q(f)}'`).join(", ")}], union_by_name = true)
          WHERE department_dsc = '${q(DEPT)}' AND budget_scope = '${SCOPE}' GROUP BY 1, 2`)).getRows().map((r) => [`${num(r[0])}|${String(r[1])}`, num(r[2])]))
      : new Map<string, number>();
    const pages19 = existsSync(t19) ? readFileSync(t19, "utf8").split("\f") : [];
    const doc19 = (S.inputs.gaa_history as { "2019_text"?: { document?: string } } | undefined)?.["2019_text"]?.document;
    if (doc19 !== GAA_2019_DOCUMENT) offS.push(`GAA_2019_DOCUMENT is not the document the build read (${doc19})`);
    for (const l of D.lines) {
      const s = lineSource(l);
      if (!s) { offS.push(`${l.id}: no link`); continue; }
      const u = new URL(s.href, "https://budget.bettergov.ph");
      if (l.fy === 2027) {
        if (s.external || u.pathname !== "/bicam/2027/d/department-of-public-works-and-highways" || u.searchParams.get("item") !== `dpwh:${l.id}`
          || !pq.has(l.id) || !bicamIds?.has(`dpwh:${l.id}`)) offS.push(`${l.id}: bicam row link`);
      } else if (l.fy >= 2020) {
        const m = /^\/gaa\/(\d{4})\/18\/18-001\/(18-001-[^/]+)$/.exec(u.pathname);
        if (m) m[2] = decodeURIComponent(m[2]);
        const amt = m && Number(m[1]) === l.fy ? fp.get(m[2])?.[String(l.fy)]?.amount : undefined;
        if (s.external || amt == null || Math.round(amt * 1000) !== l.gaa) offS.push(`${l.id}: GAA browser ${u.pathname} ${peso(amt == null ? null : amt * 1000)}`);
      } else if (l.fy === 2019) {
        const page = Number(/^#page=(\d+)$/.exec(u.hash)?.[1]);
        if (!s.external || !s.href.startsWith(`${GAA_2019_DOCUMENT}#`) || !pages19[page - 1]?.includes(l.code!)) offS.push(`${l.id}: page ${page}`);
      } else {
        const p = u.searchParams;
        const ok = !s.external && u.pathname === `/gaa/${l.fy}/records` && p.get("view") === "records" && p.get("department") === DEPT
          && p.get("scope") === SCOPE && p.get("q") === l.code && recs.get(`${l.fy}|${l.code}`) === l.gaa;
        if (!ok) offS.push(`${l.id}: records ${peso(recs.get(`${l.fy}|${l.code}`))}`);
      }
    }
    const n = (f: (fy: number) => boolean) => D.lines.filter((l) => f(l.fy)).length.toLocaleString("en-US");
    check(`every line links to where it is printed: ${n((y) => y >= 2020 && y < 2027)} to the GAA browser, ${n((y) => y < 2019)} to the GAA records, `
      + `${n((y) => y === 2019)} to their page of the FY2019 technical GAA, ${n((y) => y === 2027)} to their row in the bicam report's DPWH list; each holds its line`,
      offS.length === 0 && pages19.length > 1500 && recs.size > 0, offS.slice(0, 4).join("; "));
  }

  // 3. Per budget: the summary from the lines, and the PAP lines equal the multi-purpose page's chart.
  const mpb = H.series.find((x) => x.key === "mpb")!;
  const colOf = (key: string) => HISTORY_COLUMNS.findIndex((x) => x.key === key);
  const offB: string[] = [];
  for (const b of S.budgets) {
    const amt = (l: (typeof D.lines)[number]) => (b.stage === "gaa" ? l.gaa : b.stage === "nep" ? l.nep : l.house);
    const sel = D.lines.filter((l) => l.fy === b.fy && amt(l) != null);
    const php = sel.reduce((a, l) => a + amt(l)!, 0);
    const pap = sel.filter((l) => l.rule !== "title").reduce((a, l) => a + amt(l)!, 0);
    const levels = Object.fromEntries(Object.keys(b.levels).map((k) => [k, sel.filter((l) => l.level === k).length]));
    if (sel.length !== b.lines || php !== b.php || pap !== b.pap_php || JSON.stringify(levels) !== JSON.stringify(b.levels)) offB.push(`${b.key}: summary differs from the lines`);
    // The chart starts in FY2020; earlier budgets have no column on it.
    if (colOf(b.key) >= 0 && pap !== mpb.php[colOf(b.key)]) offB.push(`${b.key}: PAP lines ${peso(pap)} vs chart ${peso(mpb.php[colOf(b.key)])}`);
    if (colOf(b.key) < 0 && b.fy >= 2020) offB.push(`${b.key}: no chart column`);
  }
  check(`the ${S.budgets.length} budgets: summary.json recomputes from lines.json, and from FY2020 the multi-purpose building lines equal the chart`, offB.length === 0 && S.budgets.length === 14, offB.join("; "));
  check("every check the builder ran passed", S.checks.length > 0 && S.checks.every((x) => x.ok), S.checks.filter((x) => !x.ok).map((x) => x.key).join(", "));
  const sha = (f: string) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const outOff = (["lines.json", "districts.geojson", "lines.csv"] as const).filter((f) => S.outputs?.[f]?.sha256 !== sha(resolve(dir, f)));
  check("summary.json records the SHA-256 of lines.json, districts.geojson and lines.csv (the CSV link's ?v=)", outOff.length === 0, outOff.join(", "));

  // 4. Placement: one level per line; GPS lines carry points, others a place; everything inside the Philippines.
  // Kalayaan (Palawan) lies west of 116°E, outside the GPS screen but inside the country.
  const inPh = (lng: number, lat: number) => lng > 112 && lng < 127 && lat > 4 && lat < 22;
  const offP: string[] = [];
  for (const l of D.lines) {
    if (l.level === "gps" ? !(l.pts && l.pts.length && l.pts.every(([a, b]) => inPh(a, b))) : l.pts != null) offP.push(`${l.id}: GPS points`);
    if (l.level !== "gps" && l.level !== "none" && l.place < 0) offP.push(`${l.id}: no place`);
    if (l.district >= D.districts.length) offP.push(`${l.id}: district index`);
    if (l.basis == null && l.district >= 0) offP.push(`${l.id}: district with no basis`);
  }
  for (const p of D.places) if (!inPh(p.lng, p.lat)) offP.push(`place ${p.key} outside the Philippines`);
  check("placement: GPS lines carry points, every other mapped line a place, all inside the Philippines", offP.length === 0, offP.slice(0, 4).join("; "));
  const marks = mapMarks(D, D.lines.filter((l) => l.fy < 2027 || l.house != null), "house");
  const marked = marks.reduce((a, m) => a + m.properties.lines, 0);
  const mappable = D.lines.filter((l) => (l.fy < 2027 || l.house != null) && l.level !== "none").length;
  check(`the map's marks stand for every mapped line once (${marked.toLocaleString("en-US")})`, marked === mappable, `${marked} vs ${mappable}`);
  // Marks side by side (src/lib/mpb-dodge.ts), checked by a separate sweep at the country's scale, where groups are
  // only for want of room, and street zoom: no mark covers another; each mark is drawn once, on its own or in one
  // group; a mark on its own is where the title puts it or has a line from there; a group counts its places' lines and
  // each GPS line once, and none counts nothing.
  const layoutOff: string[] = [];
  const layoutAt: string[] = [];
  for (const z of [6, 9, DETAIL_FROM, DETAIL_FROM + 1, SPREAD_FROM, 16]) {
    const L = layoutMarks(marks, z);
    const pts = L.points.map((p) => {
      const k = p.properties.kind;
      const r = k === "group" ? groupRadius(p.properties.lines) : k === "gps" ? dotRadius(z + 1) : markRadius(k, p.properties.lines);
      return { c: toWorld(p.geometry.coordinates, z), r };
    }).sort((a, b) => a.c[0] - b.c[0]);
    let over = 0;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length && pts[j].c[0] - pts[i].c[0] < 64; j++) {
        if (Math.hypot(pts[j].c[0] - pts[i].c[0], pts[j].c[1] - pts[i].c[1]) < pts[i].r + pts[j].r) over++;
      }
    }
    if (over) layoutOff.push(`zoom ${z}: ${over} overlaps`);
    const members = new Map<number, number[]>();
    L.drawnBy.forEach((p, i) => {
      const list = members.get(p);
      if (list) list.push(i); else members.set(p, [i]);
    });
    if (L.drawnBy.some((p) => p < 0 || p >= L.points.length)) layoutOff.push(`zoom ${z}: a mark not drawn`);
    const from = new Set(L.leaders.map((l) => `${l.properties.place}/${l.properties.line}@${l.geometry.coordinates[0].join(",")}`));
    let wrong = 0;
    L.points.forEach((p, k) => {
      const ms = members.get(k) ?? [];
      if (p.properties.kind === "group") {
        const placeLines = ms.filter((i) => marks[i].properties.kind !== "gps").reduce((a, i) => a + marks[i].properties.lines, 0);
        const gpsLines = new Set(ms.filter((i) => marks[i].properties.kind === "gps").map((i) => marks[i].properties.line)).size;
        if (p.properties.lines !== placeLines + gpsLines || p.properties.marks !== ms.length || p.properties.lines === 0) wrong++;
        return;
      }
      const m = marks[ms[0]];
      const home = m.geometry.coordinates;
      if (ms.length !== 1 || (p !== m && !from.has(`${m.properties.place}/${m.properties.line}@${home.join(",")}`))) wrong++;
    });
    if (wrong) layoutOff.push(`zoom ${z}: ${wrong} points wrong`);
    const groups = L.points.filter((p) => p.properties.kind === "group").length;
    layoutAt.push(`${z}: ${L.points.length.toLocaleString("en-US")} marks, ${groups.toLocaleString("en-US")} groups`);
  }
  check(`marks side by side: none covers another at zooms ${layoutAt.join("; ")}`, layoutOff.length === 0, layoutOff.slice(0, 3).join("; "));

  // 5. The CSV: one row per line, the amounts exact; and the page's own CSV builder agrees on the header.
  const rows = parseCsv(readFileSync(files[3], "utf8").replace(/^\uFEFF/, "")).filter((r) => r.length > 1);
  const head = rows[0];
  const ix = (k: string) => head.indexOf(k);
  const csvOff: string[] = [];
  if (rows.length - 1 !== D.lines.length) csvOff.push(`${rows.length - 1} rows vs ${D.lines.length} lines`);
  const byId = new Map(D.lines.map((l) => [l.id, l]));
  for (const r of rows.slice(1)) {
    const l = byId.get(r[ix("line_id")]);
    const n = (v: string) => (v === "" ? null : Number(v));
    if (!l || n(r[ix("gaa_php")]) !== l.gaa || n(r[ix("nep_php")]) !== l.nep || n(r[ix("house_bill_php")]) !== l.house) { csvOff.push(`row ${r[ix("line_id")]}`); if (csvOff.length > 3) break; }
  }
  const pageHead = linesCsv(D, D.lines.slice(0, 1)).split("\n")[0].split(",");
  const shared = ["fiscal_year", "line_id", "title", "gaa_php", "nep_php", "house_bill_php", "legislative_district_id"];
  check("lines.csv: one row per line, amounts exact; the page's CSV has the same core columns", csvOff.length === 0 && shared.every((k) => head.includes(k) && pageHead.includes(k)), csvOff.join("; "));

  // 6. Repeats: the same-title key on known pairs, and groups that partition what they cover.
  const same = (a: string, b: string) => titleKey(a) === titleKey(b);
  const keyOk = same("Construction of Multi-Purpose Building (Phase I), Brgy. Batasan Hills, Quezon City", "Construction of Multipurpose Building, Barangay Batasan Hills, Quezon City")
    && same("Construction of MPB, Brgy. Bail, Santo Tomas, La Union (16.272957˚, 120.419588˚)", "Construction of Multi - Purpose Bldg., Barangay Bail, Santo Tomas, La Union")
    && same("Construction of Multi-Purpose Building, Barangay Niño", "Construction of Multi-Purpose Building, Barangay Nino")
    && !same("Construction of Multi-Purpose Building, Barangay Bail", "Completion of Multi-Purpose Building, Barangay Bail")
    && !same("Construction of Multi-Purpose Building (Covered Court), Brgy. X", "Construction of Multi-Purpose Building (Barangay Hall), Brgy. X");
  const house = D.lines.filter((l) => l.fy < 2027 || l.house != null);
  const offR: string[] = [];
  for (const kind of ["title", "barangay"] as const) {
    const gs = repeatGroups(D, house, "house", kind);
    const seen = new Set<number>();
    for (const g of gs) {
      if (g.lines.length < 2) offR.push(`${kind} ${g.key}: one line`);
      for (const l of g.lines) { if (seen.has(l.i)) offR.push(`${kind}: line ${l.id} twice`); seen.add(l.i); }
      if (kind === "title" && new Set(g.lines.map((l) => l.tkey)).size !== 1) offR.push(`title ${g.key}: mixed keys`);
      if (kind === "barangay" && g.lines.some((l) => l.place !== g.place || D.places[l.place].level !== "barangay")) offR.push(`barangay ${g.key}: lines elsewhere`);
    }
  }
  check("repeats: the same-title key matches spelling, MPB/Bldg./Brgy., phases and GPS, not a different work or building; groups are disjoint, two lines or more",
    keyOk && offR.length === 0, keyOk ? offR.slice(0, 3).join("; ") : "titleKey on a known pair");

  // 7. Reader copy: plain words, sentences of at most 20 words.
  const copy = [...Object.values(LEVEL_LABELS), ...Object.values(FLAG_TEXT), ...Object.values(PLACED_LABELS), ...Object.values(CLASS_LABELS),
    ...Object.values(REPEAT_LABELS)];
  const hits = copy.flatMap((t) => readerCopyHits(t).map((h) => `${h} in "${t.slice(0, 40)}…"`));
  const long = copy.flatMap((t) => t.split(/(?<=[.!?])\s+/)).filter((x) => x.split(/\s+/).length > 20);
  check("map reader copy: no technical words, no sentence over 20 words", hits.length === 0 && long.length === 0 && MPB_YEARS.length === 13, [...hits, ...long].slice(0, 3).join("; "));
}
// Project placements (locations.json, npm run build:hgab-locations)
// ---------------------------------------------------------------------------

async function verifyLocations(overview: Overview, c: DuckDBConnection): Promise<void> {
  process.stdout.write("\nlocations.json (projects placed in each district)\n");
  const path = resolve(OUT, "locations.json");
  check("locations.json present (npm run build:hgab-locations)", existsSync(path), path);
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  const L = JSON.parse(text) as LocationsData;
  const D = readJson<DistrictIndex>(resolve(OUT, "districts.json"));
  check(`schema ${LOCATIONS_SCHEMA}, built from the current source commit, lens commit pinned`,
    L.schema === LOCATIONS_SCHEMA && L.source_commit === overview.source_commit && /^[0-9a-f]{40}$/.test(L.lens_commit));

  const traceGroup = new Map<string, { group: string; held: boolean }>();
  const block = /export const TRACE_LABELS[^{]*\{([\s\S]*?)\n\};/.exec(readFileSync(CONTRACT, "utf8"))?.[1] ?? "";
  for (const m of block.matchAll(/^\s*([a-z0-9_]+):\s*\{\s*label:\s*'[^']*',\s*group:\s*'([a-z_]+)'(?:,\s*held:\s*(true|false))?/gm)) traceGroup.set(m[1], { group: m[2], held: m[3] === "true" });
  const KIND: Record<string, string> = { house_only: "inserted", increased: "increased", decreased: "decreased", scope_review: "scope_review", unchanged: "unchanged", nep_only: "dropped" };

  const rows = (await c.runAndReadAll(`SELECT id, trace, office, office_kind, nep_php, hgab3_php FROM read_parquet('${resolve(OUT, "dpwh", "projects.parquet").replace(/'/g, "''")}')`)).getRows();
  const P = new Map(rows.map((r) => [String(r[0]), {
    trace: String(r[1]), office: r[2] == null ? null : String(r[2]), kind: r[3] == null ? null : String(r[3]),
    nep: r[4] == null ? null : Number(r[4]), house: r[5] == null ? null : Number(r[5]),
  }]));
  const seen = new Set<string>();
  const bad: string[] = [];
  for (const l of L.lines) {
    if (seen.has(l.id) || !P.has(l.id)) bad.push(`${l.id}: duplicate or not in the parquet`);
    seen.add(l.id);
    const inDistrict = (DISTRICT_BASES as readonly string[]).includes(l.basis);
    if (!(LOCATION_BASES as readonly string[]).includes(l.basis)) bad.push(`${l.id}: basis ${l.basis}`);
    else if (l.review ? !(l.basis === "title_psgc" && l.district == null && l.flags.includes("office_location_mismatch")) : l.flags.includes("office_location_mismatch")) bad.push(`${l.id}: review ${l.review} as ${l.basis}, district ${l.district}, flags ${l.flags.join(" ")}`);
    else if (!l.review && (inDistrict ? !(l.district && l.district === l.target && D.districts.some((d) => d.id === l.district)) : l.district != null)) bad.push(`${l.id}: ${l.basis} with district ${l.district}, target ${l.target}`);
    else if (l.basis === "deo" && !l.target.startsWith("office-group:")) bad.push(`${l.id}: deo target ${l.target}`);
    else if ((l.basis === "title_psgc") !== (l.gate != null) || (l.basis !== "title_psgc" && l.place != null)) bad.push(`${l.id}: gate/place on a ${l.basis} line`);
  }
  check(`every DPWH line placed exactly once: ${L.lines.length.toLocaleString()} = ${P.size.toLocaleString()}`, L.lines.length === P.size && seen.size === P.size);
  check("basis, district, target, gate and place consistent on every line", bad.length === 0, firstFew(bad));

  const sumCell = (ids: string[]): LocatedCell => ids.reduce((a, id) => {
    const r = P.get(id)!;
    return { rows: a.rows + 1, nep_php: a.nep_php + (r.nep ?? 0), house_php: a.house_php + (r.house ?? 0) };
  }, { rows: 0, nep_php: 0, house_php: 0 });
  const same = (x: LocatedCell, y: LocatedCell) => x.rows === y.rows && x.nep_php === y.nep_php && x.house_php === y.house_php;
  const byBasis = (b: string) => L.lines.filter((l) => l.basis === b).map((l) => l.id);
  check("totals per basis recomputed from the parquet", LOCATION_BASES.every((b) => same(L.totals[b], sumCell(byBasis(b)))),
    LOCATION_BASES.map((b) => `${b} ${L.totals[b].rows}`).join(", "));
  check(`held out for review recomputed (every office/location mismatch): ${LOCATION_REVIEWS.map((r) => `${r} ${L.held_out[r].rows}`).join(", ")}`,
    LOCATION_REVIEWS.every((r) => same(L.held_out[r], sumCell(L.lines.filter((l) => l.review === r).map((l) => l.id)))));

  const loc = new Map(L.lines.map((l) => [l.id, l]));
  const badD: string[] = [];
  const placedIds = new Map<string, string[]>();
  for (const l of L.lines) if (l.district) (placedIds.get(l.district) ?? placedIds.set(l.district, []).get(l.district)!).push(l.id);
  check(`one entry per district with placed lines (${placedIds.size})`, L.districts.length === placedIds.size && L.districts.every((d) => placedIds.has(d.district)));
  for (const d of L.districts) {
    const ids = placedIds.get(d.district) ?? [];
    if (d.ids.length !== ids.length || !ids.every((id) => d.ids.includes(id))) { badD.push(`${d.district}: ids`); continue; }
    const order = d.ids.every((id, i) => i === 0 || (P.get(d.ids[i - 1])!.house ?? -1) >= (P.get(id)!.house ?? -1));
    if (!order) badD.push(`${d.district}: not House amount largest first`);
    if (!same(d.all, sumCell(ids))) badD.push(`${d.district}: all`);
    for (const [k, cl] of Object.entries(d.kinds)) if (!same(cl, sumCell(ids.filter((id) => KIND[traceGroup.get(P.get(id)!.trace)?.group ?? ""] === k)))) badD.push(`${d.district}: kind ${k}`);
    for (const b of ["title_psgc", "deo_to_leg"] as const) if (!same(d.by_basis[b], sumCell(ids.filter((id) => loc.get(id)!.basis === b)))) badD.push(`${d.district}: basis ${b}`);
    const held = ids.filter((id) => traceGroup.get(P.get(id)!.trace)?.held);
    if (d.unconfirmed.rows !== held.length || d.unconfirmed.php !== held.reduce((a, id) => a + (P.get(id)!.house ?? 0), 0)) badD.push(`${d.district}: unconfirmed`);
    const parts = Object.values(d.by_office);
    if (parts.reduce((a, x) => a + x.rows, 0) !== d.all.rows || parts.reduce((a, x) => a + x.house_php, 0) !== d.all.house_php) badD.push(`${d.district}: by_office parts`);
    const central = sumCell(ids.filter((id) => P.get(id)!.kind === "Central Office")), regional = sumCell(ids.filter((id) => P.get(id)!.kind === "Regional offices"));
    if (!same(d.by_office.central, central) || !same(d.by_office.regional, regional)) badD.push(`${d.district}: central/regional`);
  }
  check("each district's cells, kinds, bases, offices and order recomputed from the parquet", badD.length === 0, firstFew(badD));

  const badO = L.offices.filter((o) => Object.values(o.per_district).reduce((a, x) => a + x.rows, 0) + o.elsewhere.rows + o.shared.rows + o.unplaced.rows + o.held_out.rows !== o.all.rows
    || Object.keys(o.per_district).some((id) => !D.districts.some((d) => d.id === id))).map((o) => o.group);
  check("each office group: placed in its districts + elsewhere + shared + region only + held out = its lines", badO.length === 0, firstFew(badO));
  const out = new Set([...D.office_change.row_ids, ...D.no_office.row_ids]);
  const deoLines = [...P].filter(([id, r]) => r.kind === "District engineering offices (DEOs)" && !out.has(id)).length;
  const inGroups = L.offices.reduce((a, o) => a + o.all.rows, 0);
  check(`every DEO line (office-change and no-office aside) in exactly one office group: ${inGroups.toLocaleString()} = ${deoLines.toLocaleString()}`, inGroups === deoLines);
  check("lens flags counted from the lines", (Object.keys(L.flags) as Array<keyof typeof L.flags>).every((f) => L.flags[f] === L.lines.filter((l) => l.flags.includes(f)).length));

  const names = D.districts.flatMap((d) => [d.representative?.name, ...((d.representative as { candidates?: Array<{ name: string }> } | null)?.candidates ?? []).map((x) => x.name)])
    .filter((n): n is string => Boolean(n && n.length > 4));
  const named = [...new Set(names)].filter((n) => text.includes(n));
  check("no representative's name anywhere in locations.json", named.length === 0, firstFew(named));
  check("notes are plain sentences of at most 20 words; upstream's not-claimed statement kept",
    L.notes.every((n) => words(n) <= 20) && /does not establish|nothing here establishes/i.test(L.lens.not_claimed));

  // "Projects placed in each district" (`?view=list-legislative`, src/lib/hgab-placed.ts): the banner's cells add up
  // to every line; each card's kinds add up to its total, and what the card shows per kind adds up to its net change;
  // the sort keeps districts with nothing placed last; the disclaimer says what a placement is not.
  const T = placedTotals(L);
  const cellSum = (cs: LocatedCell[]) => cs.reduce((a, c) => ({ rows: a.rows + c.rows, nep_php: a.nep_php + c.nep_php, house_php: a.house_php + c.house_php }), { rows: 0, nep_php: 0, house_php: 0 });
  check(`placed list: placed in one district + shared office + region + unassigned + held out = every line (${T.total.rows.toLocaleString()})`,
    same(cellSum([T.placed, T.shared, T.region, T.unassigned, T.held]), T.total) && T.total.rows === P.size);
  const badK = L.districts.filter((d) => {
    const kinds = PLACED_KIND_ROWS.map((r) => d.kinds[r.kind]);
    const shown = PLACED_KIND_ROWS.reduce((a, r) => a + (r.sign === '−' ? -1 : r.sign === '' ? 0 : 1) * Math.abs(kindPhp(r.kind, d.kinds[r.kind])) * (r.sign === '±' ? Math.sign(kindPhp(r.kind, d.kinds[r.kind])) : 1), 0);
    return !same(cellSum(kinds), d.all) || shown !== placedNet(d) || d.kinds.unchanged.house_php !== d.kinds.unchanged.nep_php;
  }).map((d) => d.district);
  check("placed list: each card's six kinds add up to its total, and the signed amounts to its net change", badK.length === 0, firstFew(badK));
  const placedMap = new Map(L.districts.map((d) => [d.district, d] as const));
  const sorted = sortPlaced(D.districts, placedMap, "house");
  const firstEmpty = sorted.findIndex((c) => !placedMap.has(c.id));
  check(`placed list: ${(D.districts.length - placedMap.size).toLocaleString()} districts with nothing placed sort last; the rest by House bill amount`,
    (firstEmpty < 0 || sorted.slice(firstEmpty).every((c) => !placedMap.has(c.id)))
      && sorted.slice(0, firstEmpty < 0 ? sorted.length : firstEmpty).every((c, i, a) => i === 0 || placedMap.get(a[i - 1].id)!.all.house_php >= placedMap.get(c.id)!.all.house_php));
  const pb = DISCLAIMER_PLACEMENTS.body;
  check("placed list: the disclaimer says how lines are placed, that a placement can be wrong and is no site, and names no one",
    /title names/.test(pb) && /can be wrong/.test(pb) && /not a verified construction site/.test(pb)
      && /does not establish that any representative requested/.test(pb) && /irregularity or/.test(pb) && /not spending/.test(pb)
      && readerCopyHits(pb).length === 0);
}

