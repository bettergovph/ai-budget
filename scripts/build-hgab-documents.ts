/**
 * npm run build:hgab-documents — supporting documents and review flags for every DPWH project in the FY2027 House
 * bill, tied to our project rows, for the Review screen. Docs: docs/hgab-documents.md.
 *
 * Reads (snapshots in data/hgab/2027/documents/sources/; --fetch refreshes them)
 *   hgab-document-coverage.json             research.bettergov.ph: Proposal types, Senate files per House bill row
 *   flags.json                              research.bettergov.ph: review flags and missing-document flags per row
 *   dpwh-in-depth-data.json + shards        research.bettergov.ph: Proposal records with file links (projects-*),
 *                                           POW first-page title scan of Senate folders (hgabPowResults-*)
 *   supporting-documents-file-links.jsonl   R2: every Senate-provided file
 *   r4a-tracker.xlsx                        R2: Region IV-A's own folder-code list (inside the Senate files)
 *   data/hgab/2027/dpwh/projects.parquet    our DPWH rows (House bill third reading; api.id = Proposal code)
 *   late/                                   the late documents: DPWH's amendment workbooks and lump-sum request
 *                                           (the provenance explorer's update_oo2_dpwh/, pinned) and the manifest of
 *                                           their redacted files on R2 (late/uploads.json, upload-files.ts); see
 *                                           src/lib/hgab-late-documents.ts and scripts/hgab-late-documents/late.ts
 *   house-portal/                           the House transparency portal's index (download_index.json, the team's,
 *                                           received 2026-12-28), review.json as published at the House stage, and the
 *                                           bicam report's DPWH lines (bicam/2027/programs/dpwh/projects.parquet); see
 *                                           src/lib/hgab-house-portal.ts and scripts/hgab-house-portal/portal.ts
 * Writes data/hgab/2027/documents/
 *   projects.parquet   one row per House bill row (DocumentProject, src/lib/hgab-documents.ts), sorted by project_id
 *   files.parquet      one row per file tied to a row (DocumentFile), sorted by project_id
 *   manifest.json      sources with SHA-256, counts, and every reconciliation below
 *   late.json          the late documents for the team's report: every row of the four lists, the projects they reach
 *                      and each project's documents and automatic review before and after (LateIndex)
 *   bicam.parquet      one row per bicam DPWH line: its documents and red flag at the bicam stage, and what changed
 *
 * Fails unless: every research row ties to exactly one of our rows (merged duplicates add up to the peso);
 * recomputing the missing-document flags from the research links alone reproduces flags.json on every row, and the
 * flag counts reproduce its summary; the file-type rule reproduces the research site's Senate types; every shard
 * matches its published SHA-256; and no folder or file is tied to two rows.
 *
 *   npm run build:hgab-documents -- --fetch
 *   npm run build:hgab-documents -- --fetch-late     only the late documents' upstream snapshot (sources/late/)
 *   npm run build:hgab-documents -- --late-plan      accept a planned upload manifest (keys only): a preview, never publish
 */
import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import ExcelJS from "exceljs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import {
  AMOUNT_FLAG_RE, AUTO_REVIEW, FROM_LATE, FROM_PORTAL, FROM_PROPOSAL, FROM_SENATE, ourRegionName, uncoveredId, COMPLETE_AT, HOUSE_ONLY_TRACES, OUR_NEP_FLAGS, autoRules, autoScore, DETAIL_SHARD_ROWS, DOCUMENTS_DIR, DOCUMENTS_SCHEMA, FOLDER_CODE_RE, FOLDER_REVIEWS, NAMED_TYPES,
  PROPOSAL_TYPE_MAP, REVIEW_INDEX_PATH, detailShardPath, flagCode, flagFamily, missingCode, parseHgabId, senateFileType,
  type DetailFile, type DocumentFile, type DocumentProject, type JoinMethod, type LinkMethod, type NamedType, type ProposalLink,
  type ReviewDetailShard, type ReviewFlag, type ReviewIndex, type ReviewIndexOffice, type ReviewIndexRow,
} from "../src/lib/hgab-documents";
import { LATE_INDEX_PATH, LATE_LISTS, LATE_RECEIVED, LATE_SCHEMA, LATE_SOURCE, lateSourceUrl, type LateIndex, type LateProject } from "../src/lib/hgab-late-documents";
import { readLate, type LateRead } from "./hgab-late-documents/late";
import { readPortal, tiePortal } from "./hgab-house-portal/portal";
import { readScicom } from "./hgab-scicom/read-workbook";
import {
  SCICOM_FLAGS, SCICOM_INDEX_PATH, SCICOM_SCHEMA, SCICOM_SOURCE, scicomFlag, scicomFlagNote, tieScicom,
  type ScicomDetail, type ScicomEntry as ScicomEntryT, type ScicomIndex, type ScicomRow, type ScicomTie,
} from "../src/lib/hgab-scicom";
import {
  BICAM_CHANGES, BICAM_DOCUMENTS_PATH, BICAM_UPDATE_PATH, HOUSE_SNAPSHOT_DIR, OUT_OF_BICAM, PORTAL_SOURCE, bicamChange, type BicamChange, type BicamUpdate,
} from "../src/lib/hgab-house-portal";

const RESEARCH = "https://research.bettergov.ph/static/nep-preview";
export const SOURCES = {
  coverage: { file: "hgab-document-coverage.json", url: `${RESEARCH}/hgab-document-coverage.json` },
  flags: { file: "flags.json", url: `${RESEARCH}/flags.json` },
  inDepth: { file: "dpwh-in-depth-data.json", url: `${RESEARCH}/dpwh-in-depth-data.json` },
  links: { file: "supporting-documents-file-links.jsonl", url: "https://budget-assets.bettergov.ph/hgab/2027/dpwh/supporting-documents-file-links.jsonl" },
  tracker: {
    file: "r4a-tracker.xlsx",
    url: "https://budget-assets.bettergov.ph/hgab/2027/dpwh/supporting-documents/Region%20IV-A/R4A_FY%202027%20DPWH%20HGAB%20Tracker%20and%20List.xlsx",
  },
} as const;
/** The in-depth file's shards we read. */
const SHARD_KEYS = ["projects", "hgabPowResults"] as const;

interface Args { out: string; fetch: boolean; fetchLate: boolean; latePlan: boolean }
function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const get = (k: string) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  return { out: resolve(get("out") ?? "data/hgab/2027"), fetch: argv.includes("--fetch"), fetchLate: argv.includes("--fetch-late"), latePlan: argv.includes("--late-plan") };
}

const log = (s: string) => process.stdout.write(`${s}\n`);
const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const md5 = (path: string) => createHash("md5").update(readFileSync(path)).digest("hex");
const readJson = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
function ensure(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`build-hgab-documents: ${msg}`);
}
/** Letters and digits only: drops the stray characters the PDF text left in some titles. */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "");
const tokens = (s: string) => new Set(s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean));
function jaccard(a: string, b: string): number {
  const x = tokens(a), y = tokens(b);
  let n = 0;
  for (const t of x) if (y.has(t)) n++;
  return n / (x.size + y.size - n || 1);
}
const uniq = <T,>(xs: Iterable<T>) => [...new Set(xs)];
const byNamedOrder = (xs: Iterable<string>) => { const s = new Set(xs); return NAMED_TYPES.filter((t) => s.has(t)); };
const sameSet = (a: Iterable<string>, b: Iterable<string>) => uniq(a).sort().join("|") === uniq(b).sort().join("|");
const folderOf = (path: string) => FOLDER_CODE_RE.exec(path)?.[1] ?? null;

// --- Source shapes ------------------------------------------------------------------------------------------------

interface CovDoc { fileLinkId: number; documentName: string; documentType: string; url: string; path: string }
interface CovRow {
  hgabId: string; title: string; office: string; region: string; amountPesos: number;
  proposalDocumentsMatched: boolean; proposalDocumentSources: string[]; proposalDocumentTypes: string[]; proposalMatchedFileRecords: number;
  senateHgabDocumentsMatched: boolean; senateDocumentTypes: string[]; senateDocuments: CovDoc[];
}
interface Coverage { generatedAtUtc: string; denominatorProjectRows: number; projects: CovRow[] }
interface FlagRow {
  hgabId: string; existingReviewFlags: string[]; missingDocumentFlags: string[];
  detailedFlagEvidence: { label: string; evidence: string; source: string }[];
  flagsOverviewMatch: boolean; detailedQueueMatch: boolean;
}
interface Flags { generatedAtUtc: string; summary: { existingReviewFlagOccurrences: number; combinedFlagCounts: Record<string, number> }; projects: FlagRow[] }
interface Shard { path: string; itemCount: number; sha256: string }
interface InDepth { generatedAtUtc: string; arrayShards: Record<string, Shard[]> }
interface ProposalRec { code: string; name: string; office: string; region: string; allocationPesos: number; documentLinks: { type: string; url: string }[] }
interface PowResult { code: string; matchStatus: string; hgabId: string | null }
interface LinkRow { id: number; region: string; path: string; url: string; bytes: number; sha256: string }
interface TrackerRow { code: string; title: string; amount_php: number; office: string }
interface OurRow { id: string; title: string; amount: number; page: number; office: string; apiId: string | null; doc: string | null; program: string; pap: string | null; trace: string; region: string }
/** A House bill line outside the research site's coverage: our row, and the id the reviewer gives it (uncoveredId). */
interface Uncovered { hgab_id: string; seq: number; row: OurRow }

function curl(url: string, out: string): void {
  log(`  fetching ${url}`);
  execFileSync("curl", ["-sSfL", "-A", "bettergov-ai-reports/1.0", "-o", out, url], { stdio: "inherit" });
}
function fetchSources(dir: string): void {
  mkdirSync(resolve(dir, "shards"), { recursive: true });
  for (const s of Object.values(SOURCES)) curl(s.url, resolve(dir, s.file));
  const inDepth = readJson<InDepth>(resolve(dir, SOURCES.inDepth.file));
  for (const k of SHARD_KEYS) for (const s of inDepth.arrayShards[k]) curl(`${RESEARCH}/${s.path}`, resolve(dir, "shards", basename(s.path)));
  fetchLate(dir);
}
/** The late documents, at the pinned commit (uploads.json is ours: upload-files.ts writes it). */
function fetchLate(dir: string): void {
  for (const f of LATE_SOURCE.files) {
    mkdirSync(resolve(dir, "late", f, ".."), { recursive: true });
    curl(lateSourceUrl(f), resolve(dir, "late", f));
  }
}
function readShards<T>(dir: string, inDepth: InDepth, key: (typeof SHARD_KEYS)[number]): T[] {
  return inDepth.arrayShards[key].flatMap((s) => {
    const p = resolve(dir, "shards", basename(s.path));
    ensure(existsSync(p), `${basename(s.path)} not in ${dir}/shards; run with --fetch`);
    ensure(sha256(p) === s.sha256, `${basename(s.path)} doesn't match the SHA-256 the in-depth file publishes`);
    const items = readJson<T[]>(p);
    ensure(items.length === s.itemCount, `${basename(s.path)}: ${items.length} items, the in-depth file says ${s.itemCount}`);
    return items;
  });
}

async function readTracker(path: string): Promise<TrackerRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet("List");
  ensure(ws, "tracker has no List sheet");
  const out: TrackerRow[] = [];
  const text = (v: ExcelJS.CellValue): string => (v == null ? "" : typeof v === "object" && "result" in v ? String(v.result ?? "") : String(v));
  ws.eachRow((row) => {
    const m = FOLDER_CODE_RE.exec(text(row.getCell(1).value).trim());
    if (!m) return;
    // Columns: A code, I title, J amount in thousand pesos, L implementing office.
    out.push({ code: m[1], title: text(row.getCell(9).value).trim(), amount_php: Math.round(Number(text(row.getCell(10).value)) * 1000), office: text(row.getCell(12).value).trim() });
  });
  return out;
}

async function readOurs(c: DuckDBConnection, path: string): Promise<OurRow[]> {
  const r = await c.runAndReadAll(`SELECT id, title, hgab3_php, hgab3_page, coalesce(office, ''), json_extract_string(record_json, '$.api.id'),
    hgab3_doc, coalesce(program, ''), pap, coalesce(trace, ''), coalesce(region, '') FROM read_parquet('${path}') WHERE hgab3_php IS NOT NULL`);
  return (r.getRows() as unknown[][]).map(([id, title, amt, page, office, api, doc, program, pap, trace, region]) => ({
    id: String(id), title: String(title), amount: Number(amt), page: Number(page), office: String(office), apiId: api == null ? null : String(api),
    doc: doc == null ? null : String(doc), program: String(program), pap: pap == null ? null : String(pap), trace: String(trace),
    region: ourRegionName(String(region)),
  }));
}

// --- 1. Research rows → our rows ----------------------------------------------------------------------------------

function joinRows(cov: CovRow[], ours: OurRow[]): Map<string, { row: OurRow; method: JoinMethod }> {
  const out = new Map<string, { row: OurRow; method: JoinMethod }>();
  const used = new Set<string>();
  const key = (page: number, amt: number, t: string) => `${page}|${amt}|${t}`;
  const exact = new Map<string, OurRow[]>(), folded = new Map<string, OurRow[]>();
  for (const o of ours) {
    for (const [m, k] of [[exact, key(o.page, o.amount, o.title.trim().toLowerCase())], [folded, key(o.page, o.amount, fold(o.title))]] as const) {
      m.set(k, [...(m.get(k) ?? []), o]);
    }
  }
  const page = (h: string) => parseHgabId(h)!.page;
  // Exact: same page, amount and title.
  for (const r of cov) {
    const hit = exact.get(key(page(r.hgabId), r.amountPesos, r.title.trim().toLowerCase())) ?? [];
    if (hit.length === 1 && !used.has(hit[0].id)) { out.set(r.hgabId, { row: hit[0], method: "exact" }); used.add(hit[0].id); }
  }
  // Title clean-up: stray characters from the PDF text, or the title repeated with coordinates; same page and amount.
  for (const r of cov) {
    if (out.has(r.hgabId)) continue;
    const p = page(r.hgabId), f = fold(r.title);
    let hit = (folded.get(key(p, r.amountPesos, f)) ?? []).filter((o) => !used.has(o.id));
    if (hit.length !== 1) {
      hit = ours.filter((o) => !used.has(o.id) && o.page === p && o.amount === r.amountPesos && f.length > 20 && (f.includes(fold(o.title)) || fold(o.title).includes(f)));
    }
    if (hit.length === 1) { out.set(r.hgabId, { row: hit[0], method: "title_cleanup" }); used.add(hit[0].id); }
  }
  // Merged duplicates: the bill lists one project on two lines; our import keeps one row with their sum. Accept
  // only when every research row on that row adds up to it to the peso.
  const groups = new Map<string, CovRow[]>();
  for (const r of cov.filter((x) => !out.has(x.hgabId))) {
    const p = page(r.hgabId);
    const cands = ours.filter((o) => !used.has(o.id) && Math.abs(o.page - p) <= 2 && o.office === r.office && o.amount > r.amountPesos && jaccard(o.title, r.title) >= 0.8)
      .sort((a, b) => jaccard(b.title, r.title) - jaccard(a.title, r.title));
    if (cands[0]) groups.set(cands[0].id, [...(groups.get(cands[0].id) ?? []), r]);
  }
  for (const [id, rs] of groups) {
    const o = ours.find((x) => x.id === id)!;
    ensure(rs.length >= 2 && rs.reduce((s, r) => s + r.amountPesos, 0) === o.amount,
      `merged duplicate ${id} (₱${o.amount}) doesn't add up: ${rs.map((r) => `${r.hgabId} ₱${r.amountPesos}`).join(", ")}`);
    for (const r of rs) out.set(r.hgabId, { row: o, method: "merged_duplicate" });
    used.add(id);
  }
  const missing = cov.filter((r) => !out.has(r.hgabId));
  ensure(missing.length === 0, `${missing.length} research rows tie to none of our rows: ${missing.slice(0, 5).map((r) => r.hgabId).join(", ")}`);
  return out;
}

// --- 2. Senate folders → rows -------------------------------------------------------------------------------------

interface FolderLink { code: string; hgabId: string; method: Exclude<LinkMethod, "proposal"> }

function linkFolders(cov: CovRow[], links: LinkRow[], pow: PowResult[], tracker: TrackerRow[]) {
  const folders = new Map<string, LinkRow[]>();
  let noCode = 0;
  for (const l of links) {
    const c = folderOf(l.path);
    if (!c) { noCode++; continue; }
    folders.set(c, [...(folders.get(c) ?? []), l]);
  }
  const rowIds = new Set(cov.map((r) => r.hgabId));
  const out = new Map<string, FolderLink>();
  for (const r of cov) {
    for (const d of r.senateDocuments) {
      const c = folderOf(d.path);
      ensure(c, `research file ${d.fileLinkId} has no folder code`);
      const prev = out.get(c);
      ensure(!prev || prev.hgabId === r.hgabId, `folder ${c} tied to ${prev?.hgabId} and ${r.hgabId}`);
      out.set(c, { code: c, hgabId: r.hgabId, method: "research" });
    }
  }
  const hasFiles = new Set([...out.values()].map((l) => l.hgabId));

  // POW title scan: a folder the coverage file left untied, whose POW names a row that has no Senate files.
  const powByCode = new Map<string, PowResult>();
  for (const p of pow) { const c = folderOf(p.code); if (c) powByCode.set(c, p); }
  let powAgrees = 0, powRowHasFiles = 0, powConflicts = 0;
  const powClaims = new Map<string, string[]>();
  for (const [c, p] of powByCode) {
    // Exact title matches only: a relaxed match tied 12254 (Makiling) to Milagrosa.
    if (!p.hgabId || p.matchStatus !== "exact_title_match") continue;
    ensure(rowIds.has(p.hgabId), `POW scan of ${c} names unknown row ${p.hgabId}`);
    const linked = out.get(c);
    if (linked) { if (linked.hgabId === p.hgabId) powAgrees++; else powConflicts++; continue; }
    if (!folders.has(c)) continue;
    if (hasFiles.has(p.hgabId)) { powRowHasFiles++; continue; }
    powClaims.set(p.hgabId, [...(powClaims.get(p.hgabId) ?? []), c]);
  }
  for (const [hgabId, codes] of powClaims) for (const c of codes) out.set(c, { code: c, hgabId, method: "pow_title" });
  ensure(powConflicts === 0, `the POW scan and the coverage file tie ${powConflicts} folders to different rows`);
  for (const l of out.values()) hasFiles.add(l.hgabId);

  // Region IV-A's tracker: a folder code with a title and amount that name exactly one row, unless the POW scan
  // names another row. Where the coverage file already tied the folder, its link stands (it comes from the POW).
  const byTitleAmount = new Map<string, CovRow[]>();
  for (const r of cov) {
    const k = `${fold(r.title)}|${r.amountPesos}`;
    byTitleAmount.set(k, [...(byTitleAmount.get(k) ?? []), r]);
  }
  const trackerDisagrees: { code: string; tracker: string; linked: string }[] = [];
  let trackerAmbiguous = 0, trackerRowHasFiles = 0, trackerPowDisagrees = 0, trackerPowAgrees = 0;
  const trackerClaims = new Map<string, string>();
  for (const t of tracker) {
    const hits = (byTitleAmount.get(`${fold(t.title)}|${t.amount_php}`) ?? []).filter((r) => r.region === "Region IV-A");
    const linked = out.get(t.code);
    if (linked) {
      if (!hits.some((r) => r.hgabId === linked.hgabId)) trackerDisagrees.push({ code: t.code, tracker: hits[0]?.hgabId ?? `${t.title} ₱${t.amount_php}`, linked: linked.hgabId });
      continue;
    }
    if (!folders.has(t.code)) continue;
    if (hits.length !== 1) { trackerAmbiguous++; continue; }
    const p = powByCode.get(t.code);
    if (p?.hgabId && p.hgabId !== hits[0].hgabId) { trackerPowDisagrees++; continue; }
    if (p?.hgabId) trackerPowAgrees++;
    if (hasFiles.has(hits[0].hgabId) || trackerClaims.has(hits[0].hgabId)) { trackerRowHasFiles++; continue; }
    trackerClaims.set(hits[0].hgabId, t.code);
    out.set(t.code, { code: t.code, hgabId: hits[0].hgabId, method: "tracker" });
  }

  // Disputes between a tied folder and the tracker are settled by reading the POW (FOLDER_REVIEWS); a new one
  // fails the build until someone reads it.
  const unsettled = trackerDisagrees.filter((d) => !FOLDER_REVIEWS[d.code]);
  ensure(unsettled.length === 0, `tracker disagrees on folders nobody has read: ${unsettled.map((d) => `${d.code} (tracker ${d.tracker}, tied ${d.linked})`).join("; ")}`);
  const unused = Object.keys(FOLDER_REVIEWS).filter((c) => !trackerDisagrees.some((d) => d.code === c));
  ensure(unused.length === 0, `FOLDER_REVIEWS lists folders that are no longer disputed: ${unused.join(", ")}`);
  const moved: { code: string; from: string; to: string }[] = [];
  for (const d of trackerDisagrees) {
    const r = FOLDER_REVIEWS[d.code];
    ensure(rowIds.has(r.hgabId) && (r.hgabId === d.linked || r.hgabId === d.tracker), `FOLDER_REVIEWS ${d.code} names neither disputed row`);
    if (r.hgabId !== d.linked) moved.push({ code: d.code, from: d.linked, to: r.hgabId });
    out.set(d.code, { code: d.code, hgabId: r.hgabId, method: "reviewed" });
  }
  return {
    folders, links: out, noCode,
    pow: { agrees_with_coverage: powAgrees, row_already_has_files: powRowHasFiles, tied: [...out.values()].filter((l) => l.method === "pow_title").length },
    tracker: {
      codes: tracker.length, ambiguous: trackerAmbiguous, pow_names_another_row: trackerPowDisagrees, pow_agrees: trackerPowAgrees,
      row_already_has_files: trackerRowHasFiles, disputes_reviewed: trackerDisagrees.length, reviewed_moved: moved,
    },
  };
}

// --- 3. Proposal records → rows -----------------------------------------------------------------------------------

/**
 * The row's Proposal record: our pairing (api.id), else a record with the row's exact title. Accepted only when the
 * research site lists Proposal documents for the row and the record's file types are exactly those.
 */
function linkProposals(cov: CovRow[], joined: Map<string, { row: OurRow }>, recs: ProposalRec[]) {
  const byCode = new Map(recs.map((r) => [r.code, r]));
  const byTitle = new Map<string, ProposalRec[]>();
  for (const r of recs) byTitle.set(fold(r.name), [...(byTitle.get(fold(r.name)) ?? []), r]);
  const out = new Map<string, { rec: ProposalRec; how: ProposalLink }>();
  let unlinked = 0, typesDiffer = 0, pairedButNotListed = 0;
  for (const r of cov) {
    const paired = joined.get(r.hgabId)!.row.apiId;
    const viaPair = paired ? byCode.get(paired) : undefined;
    if (!r.proposalDocumentsMatched) {
      if (viaPair?.documentLinks.length) pairedButNotListed++;
      continue;
    }
    const types = (x: ProposalRec) => x.documentLinks.map((d) => d.type);
    if (viaPair && sameSet(types(viaPair), r.proposalDocumentTypes)) { out.set(r.hgabId, { rec: viaPair, how: "pairing" }); continue; }
    if (viaPair) typesDiffer++;
    const t = (byTitle.get(fold(r.title)) ?? []).filter((x) => sameSet(types(x), r.proposalDocumentTypes));
    if (t.length === 1) { out.set(r.hgabId, { rec: t[0], how: "title" }); continue; }
    unlinked++;
  }
  return { links: out, unlinked, typesDiffer, pairedButNotListed };
}

// --- 4. Flags -----------------------------------------------------------------------------------------------------

function reviewFlags(f: FlagRow): ReviewFlag[] {
  return f.existingReviewFlags.map((label) => ({
    ...flagCode(label),
    label,
    evidence: uniq(f.detailedFlagEvidence.filter((e) => e.label === label).map((e) => e.evidence)),
  }));
}
const missingOf = (present: readonly string[]) => NAMED_TYPES.filter((t) => !present.includes(t)).map((t) => `Missing ${t}`);

// --- Main ---------------------------------------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = parseArgs();
  const dir = resolve(args.out, DOCUMENTS_DIR), src = resolve(dir, "sources");
  if (args.fetch) fetchSources(src);
  else if (args.fetchLate) fetchLate(src);
  for (const s of Object.values(SOURCES)) ensure(existsSync(resolve(src, s.file)), `${s.file} not in ${src}; run with --fetch`);
  const projectsPath = resolve(args.out, "dpwh/projects.parquet");
  ensure(existsSync(projectsPath), `${projectsPath} not found`);

  const cov = readJson<Coverage>(resolve(src, SOURCES.coverage.file));
  const flags = readJson<Flags>(resolve(src, SOURCES.flags.file));
  const inDepth = readJson<InDepth>(resolve(src, SOURCES.inDepth.file));
  const proposals = readShards<ProposalRec>(src, inDepth, "projects");
  const pow = readShards<PowResult>(src, inDepth, "hgabPowResults");
  const links = readFileSync(resolve(src, SOURCES.links.file), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as LinkRow);
  const tracker = await readTracker(resolve(src, SOURCES.tracker.file));
  const db = await DuckDBInstance.create();
  const c = await db.connect();
  const ours = await readOurs(c, projectsPath);
  log(`coverage ${cov.projects.length} rows (${cov.generatedAtUtc}); flags ${flags.projects.length} (${flags.generatedAtUtc}); `
    + `Proposal records ${proposals.length}, POW scans ${pow.length} (${inDepth.generatedAtUtc}); ${links.length} Senate files; tracker ${tracker.length} codes; our DPWH rows ${ours.length}`);

  // The two research files describe the same rows.
  const flagById = new Map(flags.projects.map((f) => [f.hgabId, f]));
  ensure(cov.projects.length === cov.denominatorProjectRows && flags.projects.length === cov.projects.length
    && cov.projects.every((r) => flagById.has(r.hgabId)) && new Set(cov.projects.map((r) => r.hgabId)).size === cov.projects.length,
  "coverage and flags don't list the same House bill rows");
  ensure(cov.projects.every((r) => parseHgabId(r.hgabId)), "an hgabId doesn't read as HB10858-3-<page>-<row>");

  // The file-type rule reproduces the research site's Senate types (one known exception: "POW_…_PDC.pdf").
  const typeMisses = cov.projects.flatMap((r) => r.senateDocuments).filter((d) => senateFileType(d.documentName) !== d.documentType);
  ensure(typeMisses.length <= 1, `file-type rule differs from the research site on ${typeMisses.length} files: ${typeMisses.slice(0, 5).map((d) => d.documentName).join(", ")}`);

  const joined = joinRows(cov.projects, ours);
  // The House bill's other DPWH lines: in the reviewer too, with their documents not checked yet (the maintainer,
  // 2026-11-24, after "Metro Manila Priority Bridges Seismic Improvement Project … PH-P272" was missing).
  const usedOurs = new Set([...joined.values()].map((j) => j.row.id));
  const uncovered: Uncovered[] = ours.filter((o) => o.amount > 0 && !usedOurs.has(o.id)).map((row) => {
    const hgabId = uncoveredId(row.id, row.page);
    ensure(hgabId, `${row.id} (page ${row.page}) has no reviewer id`);
    return { hgab_id: hgabId, seq: parseHgabId(hgabId)!.seq, row };
  });
  ensure(new Set(uncovered.map((u) => u.hgab_id)).size === uncovered.length, "two uncovered lines share a reviewer id");
  const F = linkFolders(cov.projects, links, pow, tracker);
  const P = linkProposals(cov.projects, joined, proposals);
  const linkById = new Map(links.map((l) => [l.id, l]));

  // The House transparency portal (src/lib/hgab-house-portal.ts): each folder on its House bill row. Its listing names
  // each folder's project, so it also ties our untied Senate folders and moves the few tied to another row.
  const portalDir = resolve(src, PORTAL_SOURCE.dir);
  for (const f of [PORTAL_SOURCE.index, PORTAL_SOURCE.before, PORTAL_SOURCE.bicam]) ensure(existsSync(resolve(portalDir, f)), `${f} not in ${portalDir}`);
  const portal = readPortal(resolve(portalDir, PORTAL_SOURCE.index));
  const hgabsByProject = new Map<string, string[]>();
  for (const [h, j] of joined) hgabsByProject.set(j.row.id, [...(hgabsByProject.get(j.row.id) ?? []), h]);
  for (const v of hgabsByProject.values()) v.sort((a, b) => parseHgabId(a)!.seq - parseHgabId(b)!.seq);
  const senateTie = new Map([...F.links.values()].map((l) => [l.code, joined.get(l.hgabId)!.row.id]));
  const PT = tiePortal(portal.folders, ours.filter((o) => o.amount > 0), senateTie);
  const uncoveredIds = new Set(uncovered.map((u) => u.row.id));
  const onUncovered = [...PT.ties.values()].filter((t) => uncoveredIds.has(t.projectId));
  ensure(onUncovered.length === 0, `House portal folders on lines outside the document check (decide how to show them first): ${onUncovered.map((t) => t.code).join(", ")}`);
  /** A portal folder's House bill row: our project's row (of a merged duplicate, the one our Senate copies chose, else the first). */
  // A folder we settled by reading its program of work (FOLDER_REVIEWS) keeps that row: where the portal's label
  // disagrees (pairs swapped between two neighbouring projects), the document inside is the better evidence.
  const portalRow = new Map<string, string>();
  const portalVsPow: { code: string; portal: string; pow: string }[] = [];
  for (const t of PT.ties.values()) {
    const hs = hgabsByProject.get(t.projectId);
    ensure(hs?.length, `House portal folder ${t.code} names ${t.projectId}, which no research row has`);
    const prior = F.links.get(t.code)?.hgabId;
    const row = prior && hs.includes(prior) ? prior : hs[0];
    const read = FOLDER_REVIEWS[t.code]?.hgabId;
    if (read && read !== row) portalVsPow.push({ code: t.code, portal: row, pow: read });
    portalRow.set(t.code, read ?? row);
  }
  const portalMoved: { code: string; from: string; to: string; method: string }[] = [];
  const portalTied: { code: string; hgab_id: string; files: number }[] = [];
  let portalTiedSenate = 0;
  for (const [code, hgabId] of portalRow) {
    if (!F.folders.has(code)) continue;
    const prior = F.links.get(code);
    if (prior?.hgabId === hgabId) continue;
    if (prior) portalMoved.push({ code, from: prior.hgabId, to: hgabId, method: prior.method });
    else { portalTiedSenate++; portalTied.push({ code, hgab_id: hgabId, files: F.folders.get(code)!.length }); }
    F.links.set(code, { code, hgabId, method: "portal_listing" });
  }

  // Files per row: the research site's own list for its folders, every file in the folder for the others, and the
  // Proposal record's links.
  const files: DocumentFile[] = [];
  const fileOwner = new Map<number, string>();
  const projectId = (h: string) => joined.get(h)!.row.id;
  const addSenate = (hgabId: string, code: string, l: LinkRow, type: string, method: LinkMethod) => {
    const prev = fileOwner.get(l.id);
    ensure(!prev || prev === hgabId, `file ${l.id} tied to ${prev} and ${hgabId}`);
    if (prev) return;
    fileOwner.set(l.id, hgabId);
    files.push({
      hgab_id: hgabId, project_id: projectId(hgabId), source: "senate", folder_code: code, file_link_id: l.id,
      doc_type: (NAMED_TYPES as readonly string[]).includes(type) ? (type as NamedType) : "Other", source_type: type,
      name: l.path.split("/").pop()!, url: l.url, path: l.path, bytes: l.bytes, sha256: l.sha256,
      archived: /\/archive\//i.test(l.path), link_method: method,
    });
  };
  // A folder the coverage file tied keeps its file list and types, on the row FOLDER_REVIEWS gives it if disputed.
  const researchFolders = new Set<string>();
  for (const r of cov.projects) {
    for (const d of r.senateDocuments) {
      const l = linkById.get(d.fileLinkId);
      ensure(l && l.url === d.url, `research file ${d.fileLinkId} isn't in the file index as published`);
      const fl = F.links.get(folderOf(d.path)!)!;
      researchFolders.add(fl.code);
      addSenate(fl.hgabId, fl.code, l, d.documentType, fl.method);
    }
  }
  for (const fl of F.links.values()) {
    if (researchFolders.has(fl.code)) continue;
    for (const l of F.folders.get(fl.code)!) addSenate(fl.hgabId, fl.code, l, senateFileType(l.path.split("/").pop()!), fl.method);
  }
  for (const [hgabId, { rec }] of P.links) {
    for (const d of rec.documentLinks) {
      files.push({
        hgab_id: hgabId, project_id: projectId(hgabId), source: "proposal", folder_code: rec.code, file_link_id: null,
        doc_type: PROPOSAL_TYPE_MAP[d.type] ?? "Other", source_type: d.type, name: decodeURIComponent(d.url.split("/").pop()!),
        url: d.url, path: null, bytes: null, sha256: null, archived: false, link_method: "proposal",
      });
    }
  }

  // The late documents: DPWH's amendment workbooks' files, redacted, on the projects their rows reach.
  const L = readLate(resolve(src, "late"), new Map(cov.projects.map((r) => [r.hgabId, { hgab_id: r.hgabId, title: r.title, amount: r.amountPesos }])), args.latePlan);
  for (const [hgabId, fs] of L.filesByProject) {
    ensure(joined.has(hgabId), `late documents: ${hgabId} is outside the research rows`);
    for (const f of fs) {
      files.push({
        hgab_id: hgabId, project_id: projectId(hgabId), source: "late", folder_code: `${f.list}/${f.folder}`, file_link_id: null,
        doc_type: f.doc_type, source_type: f.doc_type, name: f.name, url: f.url, path: f.key, bytes: f.bytes, sha256: f.sha256,
        archived: false, link_method: "late",
      });
    }
  }

  // The House portal's files that aren't among our Senate copies of the same folder (same name: the same document;
  // our copy stays, as it opens in the reviewer). Linked to Congress's redacted copy.
  let portalSameAsSenate = 0;
  for (const f of portal.folders) {
    const hgabId = portalRow.get(f.code);
    if (!hgabId) continue;
    const copies = new Set((F.folders.get(f.code) ?? []).map((l) => l.path.split("/").pop()!.toLowerCase()));
    for (const d of f.docs) {
      if (copies.has(d.file_name.toLowerCase())) { portalSameAsSenate++; continue; }
      const type = senateFileType(d.file_name);
      files.push({
        hgab_id: hgabId, project_id: projectId(hgabId), source: "portal", folder_code: f.code, file_link_id: null,
        doc_type: type, source_type: d.label, name: d.file_name, url: d.document_url, path: d.path, bytes: d.size_bytes, sha256: d.sha256,
        archived: /\/archive\//i.test(d.path), link_method: "portal",
      });
    }
  }

  // Per row.
  const filesByRow = new Map<string, DocumentFile[]>();
  for (const f of files) filesByRow.set(f.hgab_id, [...(filesByRow.get(f.hgab_id) ?? []), f]);
  const parityMisses: string[] = [];
  // The key documents by source, for the reviewer and the team's report: the House bill's (Senate copies) and the NEP's
  // (DPWH Transparency). Together they make `named`.
  const namedBySource = new Map<string, NamedBySource>();
  const projects: DocumentProject[] = cov.projects.map((r) => {
    const f = flagById.get(r.hgabId)!;
    const j = joined.get(r.hgabId)!;
    const { page, seq } = parseHgabId(r.hgabId)!;
    const proposalNamed = r.proposalDocumentTypes.map((t) => PROPOSAL_TYPE_MAP[t]).filter(Boolean);
    const upstreamNamed = byNamedOrder([...proposalNamed, ...r.senateDocumentTypes]);
    const rowFiles = filesByRow.get(r.hgabId) ?? [];
    const senate = rowFiles.filter((x) => x.source === "senate");
    const late = rowFiles.filter((x) => x.source === "late");
    const lateNamed = byNamedOrder(late.map((x) => x.doc_type));
    const portalFiles = rowFiles.filter((x) => x.source === "portal");
    const portalNamed = byNamedOrder(portalFiles.map((x) => x.doc_type));
    // A row that lost a folder on review counts only the Senate files it still has; otherwise the research site's
    // Senate types stand (170 rows have types but no file list).
    const lostFolder = F.tracker.reviewed_moved.some((d) => d.from === r.hgabId) || portalMoved.some((d) => d.from === r.hgabId);
    const named = byNamedOrder([...proposalNamed, ...(lostFolder ? [] : r.senateDocumentTypes), ...senate.map((x) => x.doc_type), ...lateNamed, ...portalNamed]);
    namedBySource.set(r.hgabId, { senate: byNamedOrder([...(lostFolder ? [] : r.senateDocumentTypes), ...senate.map((x) => x.doc_type)]), proposal: byNamedOrder(proposalNamed), late: lateNamed, portal: portalNamed });
    const missingUpstream = missingOf(upstreamNamed);
    if (missingUpstream.join("|") !== f.missingDocumentFlags.join("|")) parityMisses.push(r.hgabId);
    const prop = P.links.get(r.hgabId);
    const notes: string[] = [];
    if (r.senateHgabDocumentsMatched && r.senateDocuments.length === 0) notes.push("senate_matched_without_files");
    if (r.proposalDocumentsMatched && !prop) notes.push("proposal_types_without_files");
    if (r.proposalDocumentsMatched && f.existingReviewFlags.includes("No listed DPWH Transparency documents")) notes.push("proposal_documents_via_nep_counterpart");
    if (F.tracker.reviewed_moved.some((d) => d.from === r.hgabId)) notes.push("senate_folder_moved_to_another_row");
    if (F.tracker.reviewed_moved.some((d) => d.to === r.hgabId)) notes.push("senate_folder_moved_from_another_row");
    if (new Set(rowFiles.filter((x) => x.source === "senate").map((x) => x.folder_code)).size > 1) notes.push("several_senate_folders");
    return {
      // The region from our reading (by office): the research site's carries the heading above an NCR office onto it.
      hgab_id: r.hgabId, project_id: j.row.id, join_method: j.method, page, seq, title: r.title, office: r.office, region: j.row.region, region_upstream: r.region,
      amount_php: r.amountPesos, project_amount_php: j.row.amount,
      proposal_types: r.proposalDocumentTypes, proposal_sources: r.proposalDocumentSources, proposal_file_records: r.proposalMatchedFileRecords,
      proposal_code: prop?.rec.code ?? null, proposal_link: prop?.how ?? null, proposal_files: rowFiles.length - senate.length - late.length - portalFiles.length,
      senate_types: uniq(senate.map((x) => x.doc_type)).sort(), senate_folders: uniq(senate.map((x) => x.folder_code)).sort(),
      senate_files: senate.length, senate_matched_without_files: r.senateHgabDocumentsMatched && r.senateDocuments.length === 0,
      late_files: late.length, late_types: lateNamed, portal_files: portalFiles.length, portal_types: portalNamed,
      named_present: named, named_present_upstream: upstreamNamed,
      complete: named.length >= COMPLETE_AT, complete_upstream: upstreamNamed.length >= COMPLETE_AT,
      missing_flags: missingOf(named), missing_flags_upstream: missingUpstream,
      review_flags: reviewFlags(f), flags_overview_match: f.flagsOverviewMatch, detailed_queue_match: f.detailedQueueMatch, notes,
    };
  });
  ensure(parityMisses.length === 0, `missing-document flags from the research links differ from flags.json on ${parityMisses.length} rows: ${parityMisses.slice(0, 5).join(", ")}`);

  // Flag occurrences and counts reproduce flags.json's own summary.
  const occ = projects.reduce((s, p) => s + p.review_flags.length, 0);
  ensure(occ === flags.summary.existingReviewFlagOccurrences, `review flag occurrences ${occ} vs flags.json ${flags.summary.existingReviewFlagOccurrences}`);
  const combined = new Map<string, number>();
  for (const p of projects) for (const l of [...p.review_flags.map((x) => x.label), ...p.missing_flags_upstream]) combined.set(l, (combined.get(l) ?? 0) + 1);
  const combinedMiss = Object.entries(flags.summary.combinedFlagCounts).filter(([k, v]) => combined.get(k) !== v);
  ensure(combinedMiss.length === 0 && combined.size === Object.keys(flags.summary.combinedFlagCounts).length,
    `flag counts differ from flags.json: ${combinedMiss.slice(0, 5).map(([k, v]) => `${k} ${combined.get(k)} vs ${v}`).join("; ")}`);

  // Write.
  const order = (a: { project_id: string; hgab_id: string }, b: { project_id: string; hgab_id: string }) =>
    a.project_id.localeCompare(b.project_id, "en", { numeric: true }) || a.hgab_id.localeCompare(b.hgab_id);
  projects.sort(order);
  files.sort((a, b) => order(a, b) || a.source.localeCompare(b.source) || a.folder_code.localeCompare(b.folder_code)
    || Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
  await writeParquet(c, resolve(dir, "projects.parquet"), projects, {
    hgab_id: "VARCHAR", project_id: "VARCHAR", join_method: "VARCHAR", page: "INTEGER", seq: "INTEGER", title: "VARCHAR", office: "VARCHAR",
    region: "VARCHAR", region_upstream: "VARCHAR", amount_php: "BIGINT", project_amount_php: "BIGINT", proposal_types: "VARCHAR[]", proposal_sources: "VARCHAR[]",
    proposal_file_records: "INTEGER", proposal_code: "VARCHAR", proposal_link: "VARCHAR", proposal_files: "INTEGER",
    senate_types: "VARCHAR[]", senate_folders: "VARCHAR[]", senate_files: "INTEGER",
    senate_matched_without_files: "BOOLEAN", late_files: "INTEGER", late_types: "VARCHAR[]", portal_files: "INTEGER", portal_types: "VARCHAR[]", named_present: "VARCHAR[]", named_present_upstream: "VARCHAR[]", complete: "BOOLEAN",
    complete_upstream: "BOOLEAN", missing_flags: "VARCHAR[]", missing_flags_upstream: "VARCHAR[]",
    review_flags: "STRUCT(code VARCHAR, label VARCHAR, value BIGINT, evidence VARCHAR[])[]", flags_overview_match: "BOOLEAN",
    detailed_queue_match: "BOOLEAN", notes: "VARCHAR[]",
  });
  await writeParquet(c, resolve(dir, "files.parquet"), files, {
    hgab_id: "VARCHAR", project_id: "VARCHAR", source: "VARCHAR", folder_code: "VARCHAR", file_link_id: "INTEGER", doc_type: "VARCHAR",
    source_type: "VARCHAR", name: "VARCHAR", url: "VARCHAR", path: "VARCHAR", bytes: "BIGINT", sha256: "VARCHAR", archived: "BOOLEAN",
    link_method: "VARCHAR",
  });

  // The bicam stage: review.json as published at the House stage, and the bicam report's DPWH lines.
  const before = readJson<ReviewIndex>(resolve(portalDir, PORTAL_SOURCE.before));
  const bicamLines = (await (await c.run(`SELECT id, move, bicam_php FROM read_parquet('${resolve(portalDir, PORTAL_SOURCE.bicam)}') ORDER BY id`)).getRowObjectsJson())
    .map((r) => ({ id: String(r.id), move: String(r.move), bicam_php: r.bicam_php == null ? null : Number(r.bicam_php) }));
  // SCICOM's flagged projects (src/lib/hgab-scicom.ts): each entry tied to a House bill row, or left untied with why.
  const scicomEntries = await readScicom(resolve(src, SCICOM_SOURCE.dir, SCICOM_SOURCE.file));
  const unknownReason = scicomEntries.filter((e) => !scicomFlag(e.reason)).map((e) => e.reason);
  ensure(unknownReason.length === 0, `SCICOM reasons with no flag in SCICOM_FLAGS: ${uniq(unknownReason).join("; ")}`);
  const scicomRows: ScicomRow[] = [
    ...projects.map((p) => ({ hgab_id: p.hgab_id, title: p.title, amount: p.amount_php, proposal_code: p.proposal_code })),
    ...uncovered.map((u) => ({ hgab_id: u.hgab_id, title: u.row.title, amount: u.row.amount, proposal_code: null })),
  ];
  const scicom = tieScicom(scicomEntries, scicomRows);
  const reviewer = writeReviewer(args.out, projects, files, joined, namedBySource, uncovered, {
    coverage: cov.generatedAtUtc, flags: flags.generatedAtUtc, in_depth: inDepth.generatedAtUtc,
  }, { before, beforeMd5: md5(resolve(portalDir, PORTAL_SOURCE.before)), bicamLines, bicamMd5: md5(resolve(portalDir, PORTAL_SOURCE.bicam)) }, scicom.ties);
  const scicomIndex = writeScicom(args.out, scicomEntries, scicom, new Map(scicomRows.map((r) => [r.hgab_id, r.amount])));
  await writeParquet(c, resolve(args.out, BICAM_DOCUMENTS_PATH), reviewer.bicamDocs, {
    id: "VARCHAR", hgab_ids: "VARCHAR[]", key_docs: "INTEGER", docs_mask: "INTEGER", files: "INTEGER", portal_files: "INTEGER",
    red_flag: "BOOLEAN", red_flags: "INTEGER", change: "VARCHAR", key_docs_before: "INTEGER", files_before: "INTEGER", red_flag_before: "BOOLEAN",
  });
  // documents/bicam-update.json: what the House portal changed and fixed, for the report's Bicam update page.
  const portalTitle = new Map(portal.folders.map((f) => [f.code, f]));
  const houseRows = new Set(before.rows.map((r) => r[1]));
  const extra = bicamLines.filter((l) => l.bicam_php != null && !(l.id.startsWith("dpwh:") && houseRows.has(l.id.slice(5))));
  const update: BicamUpdate = {
    schema: 1, built_at: new Date().toISOString(), as_of: PORTAL_SOURCE.received,
    snapshot: { dir: HOUSE_SNAPSHOT_DIR, review_md5: md5(resolve(portalDir, PORTAL_SOURCE.before)), built_at: before.built_at },
    portal: {
      folders: portal.folders.length, listing_without_code: portal.without_code, files_listed: portal.folders.reduce((s, f) => s + f.docs.length, 0),
      files_failed: portal.folders.reduce((s, f) => s + f.failed, 0), same_as_senate_copy: portalSameAsSenate,
      files_added: files.filter((f) => f.source === "portal").length, rows_with_files: new Set(files.filter((f) => f.source === "portal").map((f) => f.hgab_id)).size,
    },
    ties: {
      title_amount: [...PT.ties.values()].filter((t) => t.how === "title_amount").length, title: [...PT.ties.values()].filter((t) => t.how === "title").length,
      senate_tie: [...PT.ties.values()].filter((t) => t.how === "senate_tie").length, untied: PT.untied.length,
    },
    moved: portalMoved.map((m) => ({ code: m.code, portal_title: portalTitle.get(m.code)?.title ?? "", files: F.folders.get(m.code)?.length ?? 0, from: m.from, to: m.to })),
    tied: portalTied.sort((a, b) => a.code.localeCompare(b.code)),
    kept_by_pow: portalVsPow,
    untied: PT.untied.map((f) => ({ code: f.code, title: f.title, amount: f.amount, region: f.region, files: f.docs.length })),
    extra_lines: {
      lines: extra.length, amount_php: extra.reduce((s, l) => s + (l.bicam_php ?? 0), 0),
      by_move: extra.reduce<Record<string, { lines: number; amount_php: number }>>((m, l) => {
        const x = (m[l.move] ??= { lines: 0, amount_php: 0 });
        x.lines++; x.amount_php += l.bicam_php ?? 0;
        return m;
      }, {}),
    },
  };
  writeFileSync(resolve(args.out, BICAM_UPDATE_PATH), JSON.stringify(update));

  // The late documents' before and after stay at the House stage (review.json as published then): the late update's own
  // story, which the House portal's files (the bicam stage) don't rewrite.
  const late = writeLate(args.out, L, new Map(before.rows.map((r) => [r[0], r])), new Set(Object.keys(before.auto?.rows ?? {})));

  const count = <T,>(xs: T[], k: (x: T) => string) => { const m: Record<string, number> = {}; for (const x of xs) m[k(x)] = (m[k(x)] ?? 0) + 1; return m; };
  const folderLinks = [...F.links.values()];
  const senateFiles = files.filter((f) => f.source === "senate");
  const rowsWith = (pred: (f: DocumentFile) => boolean) => new Set(files.filter(pred).map((f) => f.hgab_id)).size;
  const manifest = {
    schema: DOCUMENTS_SCHEMA,
    built_at: new Date().toISOString(),
    sources: {
      ...Object.fromEntries(Object.entries(SOURCES).map(([k, s]) => [k, { url: s.url, file: `sources/${s.file}`, sha256: sha256(resolve(src, s.file)) }])),
      late: { repo: LATE_SOURCE.repo, commit: LATE_SOURCE.commit, files: L.sources },
      shards: SHARD_KEYS.flatMap((k) => inDepth.arrayShards[k].map((s) => ({ url: `${RESEARCH}/${s.path}`, file: `sources/shards/${basename(s.path)}`, sha256: s.sha256 }))),
    },
    source_generated_at: { coverage: cov.generatedAtUtc, flags: flags.generatedAtUtc, in_depth: inDepth.generatedAtUtc },
    /** MD5 of each output, for `?v=` links: R2 caches Parquet for a day and isn't purged. */
    outputs: Object.fromEntries(["projects.parquet", "files.parquet", "bicam.parquet"].map((f) => [f, { md5: md5(resolve(dir, f)), bytes: statSync(resolve(dir, f)).size }])),
    rows: projects.length,
    our_rows: new Set(projects.map((p) => p.project_id)).size,
    join_methods: count(projects, (p) => p.join_method),
    files: { total: files.length, by_method: count(files, (f) => f.link_method), rows_with_any: filesByRow.size },
    senate: {
      files_in_index: links.length,
      files_without_folder_code: F.noCode,
      folders: F.folders.size,
      folders_tied: count(folderLinks, (l) => l.method),
      folders_untied: F.folders.size - folderLinks.length,
      files_tied: senateFiles.length,
      rows_with_files: { research: rowsWith((f) => f.link_method === "research"), all: rowsWith((f) => f.source === "senate") },
      rows_matched_without_files: projects.filter((p) => p.senate_matched_without_files).length,
      pow_scan: F.pow,
      tracker: F.tracker,
    },
    proposal: {
      rows_with_documents: cov.projects.filter((r) => r.proposalDocumentsMatched).length,
      rows_with_files: P.links.size,
      by_link: count([...P.links.values()], (x) => x.how),
      rows_types_without_files: P.unlinked,
      paired_record_types_differ: P.typesDiffer,
      paired_but_research_lists_none: P.pairedButNotListed,
      files: files.filter((f) => f.source === "proposal").length,
    },
    late,
    scicom: {
      workbook: { file: `sources/${SCICOM_SOURCE.dir}/${SCICOM_SOURCE.file}`, sheet: SCICOM_SOURCE.sheet, sha256: SCICOM_SOURCE.sha256, received: SCICOM_SOURCE.received },
      ...scicomIndex.totals, reasons: scicomIndex.reasons,
    },
    house_portal: {
      index: { file: `sources/${PORTAL_SOURCE.dir}/${PORTAL_SOURCE.index}`, sha256: sha256(resolve(portalDir, PORTAL_SOURCE.index)), received: PORTAL_SOURCE.received },
      folders: portal.folders.length, listing_without_code: portal.without_code,
      files_listed: portal.folders.reduce((s, f) => s + f.docs.length, 0), files_failed: portal.folders.reduce((s, f) => s + f.failed, 0),
      folders_tied: count([...PT.ties.values()], (t) => t.how), folders_untied: PT.untied.map((f) => `${f.code} ${f.title.slice(0, 60)} (₱${f.amount})`),
      same_as_senate_copy: portalSameAsSenate, files_added: files.filter((f) => f.source === "portal").length,
      rows_with_files: rowsWith((f) => f.source === "portal"),
      senate_folders_tied: portalTiedSenate, senate_folders_moved: portalMoved, read_pow_overrides_portal: portalVsPow,
      before: { file: `sources/${PORTAL_SOURCE.dir}/${PORTAL_SOURCE.before}`, md5: md5(resolve(portalDir, PORTAL_SOURCE.before)), built_at: before.built_at },
      bicam: { file: `sources/${PORTAL_SOURCE.dir}/${PORTAL_SOURCE.bicam}`, md5: md5(resolve(portalDir, PORTAL_SOURCE.bicam)), lines: bicamLines.length },
      stage: reviewer.stage,
    },
    documents: {
      complete_upstream: projects.filter((p) => p.complete_upstream).length,
      complete: projects.filter((p) => p.complete).length,
      missing_upstream: count(projects.flatMap((p) => p.missing_flags_upstream), (x) => x),
      missing: count(projects.flatMap((p) => p.missing_flags), (x) => x),
    },
    review_flags: {
      occurrences: occ,
      rows_with_flags: projects.filter((p) => p.review_flags.length > 0).length,
      rows_without_exact_record: projects.filter((p) => !p.flags_overview_match && !p.detailed_queue_match).length,
      flags_without_evidence: projects.reduce((s, p) => s + p.review_flags.filter((x) => x.evidence.length === 0).length, 0),
      by_code: Object.fromEntries(Object.entries(count(projects.flatMap((p) => p.review_flags), (x) => x.code)).sort((a, b) => b[1] - a[1])),
    },
    notes: count(projects.flatMap((p) => p.notes), (x) => x),
    reviewer,
  };
  writeFileSync(resolve(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  log(JSON.stringify({ join: manifest.join_methods, files: manifest.files, senate: manifest.senate, proposal: manifest.proposal, documents: { complete_upstream: manifest.documents.complete_upstream, complete: manifest.documents.complete } }, null, 2));
  log(`late documents: ${JSON.stringify(late)}`);
  log(`SCICOM: ${JSON.stringify(scicomIndex.totals)}`);
  log(`House portal: ${JSON.stringify({ ...manifest.house_portal, senate_folders_moved: portalMoved.length, folders_untied: PT.untied.length })}`);
  log(`wrote ${dir}/projects.parquet (${projects.length}), files.parquet (${files.length}), manifest.json, late.json`);
}

// --- 5. The reviewer's files ---------------------------------------------------------------------------------------

/** review.json (every row, compact) and detail/<NN>.json (files and flag evidence per row), for the Review screen. */
/** A row's key documents found in each source: Senate copies (the House bill's) and DPWH Transparency (the NEP's). */
interface NamedBySource { senate: readonly string[]; proposal: readonly string[]; late: readonly string[]; portal: readonly string[] }
/** The bicam stage's inputs: review.json as published at the House stage, and the bicam report's DPWH lines. */
interface StageInput { before: ReviewIndex; beforeMd5: string; bicamLines: { id: string; move: string; bicam_php: number | null }[]; bicamMd5: string }
/** A row of documents/bicam.parquet. */
interface BicamDocRow {
  id: string; hgab_ids: string[]; key_docs: number; docs_mask: number; files: number; portal_files: number; red_flag: boolean; red_flags: number;
  change: BicamChange; key_docs_before: number; files_before: number; red_flag_before: boolean;
}
const namedMask = (types: readonly string[]) => NAMED_TYPES.reduce((m, t, i) => (types.includes(t) ? m | (1 << i) : m), 0);

function writeReviewer(
  out: string, projects: DocumentProject[], files: DocumentFile[], joined: Map<string, { row: OurRow }>, namedBySource: ReadonlyMap<string, NamedBySource>,
  uncovered: readonly Uncovered[], generated: Record<string, string>, stage: StageInput, scicomTies: readonly ScicomTie[],
) {
  const districts = readJson<{ districts: { id: string; label: string }[]; offices: Record<string, { name: string; district_ids: string[]; tier: string | null }> }>(resolve(out, "districts.json"));
  const label = new Map(districts.districts.map((d) => [d.id, d.label]));
  // districts.json names offices "Abra DEO"; our rows "Abra District Engineering Office".
  const short = (name: string) => name.replace(/\bDistrict Engineering Office\b/i, "DEO").replace(/\bSub-District Engineering Office\b/i, "SDEO").trim();
  // The bill's typos, fixed as build-hgab-districts.ts fixes them; names compared on letters and digits only.
  const typos = (n: string) => n.replace(/Marindugue/gi, "Marinduque").replace(/Siguijor/gi, "Siquijor").replace(/Occidenatal/gi, "Occidental")
    .replace(/Batagas/gi, "Batangas").replace(/Ilolilo/gi, "Iloilo");
  const officeKey = (n: string) => fold(short(typos(n)));
  const officeByName = new Map(Object.values(districts.offices).map((o) => [officeKey(o.name), o]));
  const idx = <T,>(list: T[], key: (x: T) => string) => { const m = new Map(list.map((x, i) => [key(x), i])); return (k: string) => m.get(k)!; };

  const officeNames = uniq([...projects.map((p) => p.office), ...uncovered.map((u) => u.row.office)]).sort();
  const offices: ReviewIndexOffice[] = officeNames.map((name) => {
    const o = officeByName.get(officeKey(name));
    const ds = (o?.district_ids ?? []).map((id) => label.get(id)).filter((x): x is string => !!x);
    return { name, districts: ds, tier: ds.length === 0 ? null : ds.length === 1 ? "A" : "B" };
  });
  const deoWithout = offices.filter((o) => /Engineering Office/i.test(o.name) && o.districts.length === 0).map((o) => o.name);
  ensure(deoWithout.length === 0, `DPWH offices with no legislative district in districts.json: ${deoWithout.join(", ")}`);
  const regions = uniq([...projects.map((p) => p.region), ...uncovered.map((u) => u.row.region)]).sort();
  const programs = uniq([...projects.map((p) => joined.get(p.hgab_id)!.row.program), ...uncovered.map((u) => u.row.program)]).sort();

  // Flags: the research site's review flags, then our missing-document flags (with our links).
  const flagLabel = (l: string) => AMOUNT_FLAG_RE.exec(l)?.[1] ?? l;
  const seen = new Map<string, { label: string; n: number }>();
  for (const p of projects) for (const f of p.review_flags) {
    const x = seen.get(f.code) ?? { label: flagLabel(f.label), n: 0 };
    x.n++;
    seen.set(f.code, x);
  }
  const flagsIdx: ReviewIndex["flags"] = [...seen].sort((a, b) => b[1].n - a[1].n).map(([code, x]) => {
    const family = flagFamily(code);
    ensure(family, `flag ${code} ("${x.label}") is in no FLAG_FAMILIES family`);
    return { code, label: x.label, family, n: x.n };
  });
  // Our NEP comparison beside the research site's insertion flag (OUR_NEP_FLAGS).
  const ourHouseOnly = (p: DocumentProject) => HOUSE_ONLY_TRACES.includes(joined.get(p.hgab_id)!.row.trace);
  const researchInsertion = (p: DocumentProject) => p.review_flags.some((f) => f.code === "potential-nep-insertion");
  const ourNep = (p: DocumentProject) => [
    ...(ourHouseOnly(p) ? [OUR_NEP_FLAGS.houseOnly.code] : []),
    ...(ourHouseOnly(p) !== researchInsertion(p) ? [OUR_NEP_FLAGS.disagree.code] : []),
  ];
  // Uncovered lines: ours only (the research site has no row to disagree with).
  const uncoveredNep = (u: Uncovered) => (HOUSE_ONLY_TRACES.includes(u.row.trace) ? [OUR_NEP_FLAGS.houseOnly.code] : []);
  for (const f of [OUR_NEP_FLAGS.houseOnly, OUR_NEP_FLAGS.disagree]) {
    const n = projects.filter((p) => ourNep(p).includes(f.code)).length + uncovered.filter((u) => uncoveredNep(u).includes(f.code)).length;
    flagsIdx.push({ code: f.code, label: f.label, family: "nep", n, source: "bettergov", note: f.note });
  }
  for (const t of NAMED_TYPES) {
    const code = missingCode(t), lab = `Missing ${t}`;
    flagsIdx.push({ code, label: lab, family: "documents", n: projects.filter((p) => p.missing_flags.includes(lab)).length,
      computed: true, n_upstream: projects.filter((p) => p.missing_flags_upstream.includes(lab)).length, source: "bettergov" });
  }
  // SCICOM's flags: one per reason, on the rows its entries are tied to (src/lib/hgab-scicom.ts; since 2026-12-28).
  const scicomBy = new Map<string, ScicomTie[]>();
  for (const t of scicomTies) scicomBy.set(t.hgab_id, [...(scicomBy.get(t.hgab_id) ?? []), t]);
  const scicomCodes = (id: string): string[] => uniq((scicomBy.get(id) ?? []).map((t) => scicomFlag(t.entry.reason)!.code));
  for (const f of SCICOM_FLAGS) {
    const n = [...scicomBy.keys()].filter((id) => scicomCodes(id).includes(f.code)).length;
    flagsIdx.push({ code: f.code, label: f.label, family: "scicom", n, source: "scicom", note: scicomFlagNote(f.reason) });
  }
  const scicomDetail = (id: string): ScicomDetail[] | undefined => {
    const ts = scicomBy.get(id);
    return ts?.map((t) => ({
      flag: scicomFlag(t.entry.reason)!.code, reason: t.entry.reason, batch: t.entry.batch, code: t.entry.code, title: t.entry.title,
      amount: t.entry.amount, how: t.how, similarity: Math.round(t.similarity * 1000) / 1000, note: t.note ?? null,
    }));
  };
  const flagAt = idx(flagsIdx, (f) => f.code), officeAt = idx(offices, (o) => o.name), regionAt = idx(regions, (r) => r), programAt = idx(programs, (r) => r);

  const filesBy = new Map<string, DocumentFile[]>();
  for (const f of files) filesBy.set(f.hgab_id, [...(filesBy.get(f.hgab_id) ?? []), f]);
  const ordered = [...projects].sort((a, b) => a.seq - b.seq);
  const rows: ReviewIndexRow[] = ordered.map((p) => [
    p.hgab_id, p.project_id, p.title, officeAt(p.office), regionAt(p.region), programAt(joined.get(p.hgab_id)!.row.program), p.amount_php,
    uniq([...p.review_flags.map((f) => flagAt(f.code)), ...ourNep(p).map(flagAt), ...p.missing_flags.map((l) => flagAt(flagCode(l).code)), ...scicomCodes(p.hgab_id).map(flagAt)]),
    namedMask(p.named_present),
    filesBy.get(p.hgab_id)?.length ?? 0,
    (p.senate_files > 0 ? FROM_SENATE : 0) | (p.proposal_files > 0 ? FROM_PROPOSAL : 0) | (p.late_files > 0 ? FROM_LATE : 0) | (p.portal_files > 0 ? FROM_PORTAL : 0),
    namedMask(namedBySource.get(p.hgab_id)!.senate), namedMask(namedBySource.get(p.hgab_id)!.proposal), p.senate_files, p.proposal_files,
    // The late documents, kept apart (only the team's report says where they came from; 2026-12-06).
    namedMask(namedBySource.get(p.hgab_id)!.late), p.late_files,
    // The House transparency portal's files beyond our Senate copies (2026-12-28).
    namedMask(namedBySource.get(p.hgab_id)!.portal), p.portal_files,
  ] as ReviewIndexRow).concat(uncovered.map((u): ReviewIndexRow => [
    u.hgab_id, u.row.id, u.row.title, officeAt(u.row.office), regionAt(u.row.region), programAt(u.row.program), u.row.amount,
    [...uncoveredNep(u), ...scicomCodes(u.hgab_id)].map(flagAt), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ])).sort((a, b) => parseHgabId(a[0])!.seq - parseHgabId(b[0])!.seq);
  const unchecked = new Set(uncovered.map((u) => u.hgab_id));
  // Automatic review (AUTO_REVIEW): every rule each row meets, and its score.
  const autoRows: Record<string, { r: number[]; s: number }> = {};
  for (const r of rows) {
    // Nobody looked for an uncovered line's documents, so "none found" says nothing about it.
    if (unchecked.has(r[0])) continue;
    const codes = autoRules({ docs: r[8], files: r[9] });
    if (codes.length) autoRows[r[0]] = { r: codes.map((c) => AUTO_REVIEW.rules.findIndex((x) => x.code === c)), s: autoScore(codes) };
  }
  // The bicam stage: each row's documents and red flag at the House stage (review.json as published then), what the
  // House portal changed (BICAM_CHANGES), and what the bicam report did to the project.
  const beforeRows = new Map(stage.before.rows.map((r) => [r[0], r]));
  const beforeAuto = new Set(Object.keys(stage.before.auto?.rows ?? {}));
  const lineById = new Map(stage.bicamLines.map((l) => [l.id, l]));
  const moves = uniq(stage.bicamLines.map((l) => l.move).filter((m) => m !== "same")).sort();
  const changeOf = new Map<string, BicamChange>();
  const bicamRowsOut: NonNullable<ReviewIndex["bicam"]>["rows"] = {};
  const inBicam = new Set<string>();
  for (const r of rows) {
    const line = lineById.get(`dpwh:${r[1]}`);
    ensure(line, `${r[0]} (${r[1]}) is not a bicam DPWH line`);
    const b = beforeRows.get(r[0]);
    ensure(b, `${r[0]} is not in review.json as published at the House stage`);
    const bAuto = beforeAuto.has(r[0]);
    const change: BicamChange = unchecked.has(r[0]) ? "unchecked"
      : bicamChange({ docs: b[8], files: b[9], auto: bAuto }, { docs: r[8], files: r[9], auto: !!autoRows[r[0]] });
    changeOf.set(r[0], change);
    if (!OUT_OF_BICAM.has(line.move)) inBicam.add(r[0]);
    bicamRowsOut[r[0]] = [BICAM_CHANGES.indexOf(change), b[8], b[9], bAuto ? 1 : 0, line.move === "same" ? -1 : moves.indexOf(line.move), line.bicam_php];
  }
  const beforeN = new Map(stage.before.flags.map((f) => [f.code, f.n]));
  flagsIdx.forEach((f, i) => {
    f.n_house = beforeN.get(f.code) ?? 0;
    f.n_bicam = rows.filter((r) => inBicam.has(r[0]) && r[7].includes(i)).length;
  });
  // documents/bicam.parquet: every bicam DPWH line; a House project's rows (two for a merged duplicate) combined.
  const rowsByProject = new Map<string, ReviewIndexRow[]>();
  for (const r of rows) rowsByProject.set(r[1], [...(rowsByProject.get(r[1]) ?? []), r]);
  const keys = (m: number) => NAMED_TYPES.reduce((n, _, i) => n + ((m >> i) & 1), 0);
  const bicamDocs: BicamDocRow[] = stage.bicamLines.map((l) => {
    const rs = l.id.startsWith("dpwh:") ? rowsByProject.get(l.id.slice(5)) ?? [] : [];
    if (!rs.length) {
      return { id: l.id, hgab_ids: [], key_docs: 0, docs_mask: 0, files: 0, portal_files: 0, red_flag: false, red_flags: 0, change: "new_in_bicam",
        key_docs_before: 0, files_before: 0, red_flag_before: false };
    }
    const mask = rs.reduce((m, r) => m | r[8], 0), maskBefore = rs.reduce((m, r) => m | beforeRows.get(r[0])![8], 0);
    const change = rs.map((r) => changeOf.get(r[0])!).sort((a, b) => BICAM_CHANGES.indexOf(a) - BICAM_CHANGES.indexOf(b))[0];
    return {
      id: l.id, hgab_ids: rs.map((r) => r[0]), key_docs: keys(mask), docs_mask: mask, files: rs.reduce((n, r) => n + r[9], 0),
      portal_files: rs.reduce((n, r) => n + (r[18] ?? 0), 0), red_flag: rs.every((r) => !!autoRows[r[0]]),
      red_flags: uniq(rs.flatMap((r) => r[7])).length, change,
      key_docs_before: keys(maskBefore), files_before: rs.reduce((n, r) => n + beforeRows.get(r[0])![9], 0), red_flag_before: rs.every((r) => beforeAuto.has(r[0])),
    };
  });
  const countBy = <T,>(xs: readonly T[], k: (x: T) => string) => { const m: Record<string, number> = {}; for (const x of xs) m[k(x)] = (m[k(x)] ?? 0) + 1; return m; };
  const stageSummary = {
    changes: countBy([...changeOf.values()], (c) => c),
    changes_in_bicam: countBy([...changeOf].filter(([h]) => inBicam.has(h)).map(([, c]) => c), (c) => c),
    rows_in_bicam: inBicam.size,
    auto_before: beforeAuto.size, auto_after: Object.keys(autoRows).length,
    auto_in_bicam: { before: [...inBicam].filter((h) => beforeAuto.has(h)).length, after: [...inBicam].filter((h) => autoRows[h]).length },
    bicam_lines: bicamDocs.length, bicam_lines_by_change: countBy(bicamDocs, (d) => d.change),
  };

  const index: ReviewIndex = {
    schema: DOCUMENTS_SCHEMA, built_at: new Date().toISOString(), source_generated_at: generated, named_types: NAMED_TYPES,
    flags: flagsIdx, offices, regions, programs, rows,
    auto: {
      method: AUTO_REVIEW.method, status: AUTO_REVIEW.status, note: AUTO_REVIEW.note,
      rules: AUTO_REVIEW.rules.map((x) => ({ ...x, team_flags: [...x.team_flags] })), bands: AUTO_REVIEW.bands.map((b) => ({ ...b })), rows: autoRows,
    },
    unchecked: {
      note: "Outside research.bettergov.ph's document check (foreign-assisted projects and small facility lines): nobody has looked for these projects' documents yet.",
      rows: uncovered.map((u) => u.hgab_id).sort(),
    },
    bicam: {
      as_of: PORTAL_SOURCE.received,
      note: "The bicam stage: documents as the House transparency portal lists them (received 2026-12-28), against review.json as published at the House stage.",
      house_stage: { built_at: stage.before.built_at, md5: stage.beforeMd5 },
      bicam_source: { file: "bicam/2027/programs/dpwh/projects.parquet", md5: stage.bicamMd5 },
      changes: BICAM_CHANGES, moves, rows: bicamRowsOut,
    },
  };
  writeFileSync(resolve(out, REVIEW_INDEX_PATH), JSON.stringify(index));

  const shards = new Map<string, ReviewDetailShard>();
  for (const p of ordered) {
    const our = joined.get(p.hgab_id)!.row;
    const path = detailShardPath(p.seq);
    const shard = shards.get(path) ?? {};
    shard[p.hgab_id] = {
      page: p.page, bill_doc: our.doc, bill_page: our.page, pap: our.pap, join_method: p.join_method, proposal_code: p.proposal_code,
      proposal_types_without_files: p.notes.includes("proposal_types_without_files"),
      flags: p.review_flags, missing_upstream: p.missing_flags_upstream, notes: p.notes,
      files: (filesBy.get(p.hgab_id) ?? []).map((f): DetailFile => [f.source, f.link_method, f.doc_type, f.source_type, f.name, f.url, f.bytes, f.archived, f.folder_code]),
      ...(scicomBy.has(p.hgab_id) ? { scicom: scicomDetail(p.hgab_id) } : {}),
    };
    shards.set(path, shard);
  }
  for (const u of uncovered) {
    const path = detailShardPath(u.seq);
    const shard = shards.get(path) ?? {};
    shard[u.hgab_id] = {
      page: u.row.page, bill_doc: u.row.doc, bill_page: u.row.page, pap: u.row.pap, join_method: "not_covered", proposal_code: null,
      proposal_types_without_files: false, flags: [], missing_upstream: [], notes: ["documents_not_checked"], files: [],
      ...(scicomBy.has(u.hgab_id) ? { scicom: scicomDetail(u.hgab_id) } : {}),
    };
    shards.set(path, shard);
  }
  rmSync(resolve(out, DOCUMENTS_DIR, "detail"), { recursive: true, force: true });
  mkdirSync(resolve(out, DOCUMENTS_DIR, "detail"), { recursive: true });
  for (const [path, shard] of shards) writeFileSync(resolve(out, path), JSON.stringify(shard));
  // For the late documents' before and after (writeLate).
  const rowsById = new Map(rows.map((r) => [r[0], r]));
  const autoById = new Set(Object.keys(autoRows));
  return {
    rowsById, autoById, bicamDocs, stage: stageSummary,
    scicom: { rows: scicomBy.size, by_flag: Object.fromEntries(SCICOM_FLAGS.map((f) => [f.code, flagsIdx[flagAt(f.code)].n])) },
    auto_review: {
      method: AUTO_REVIEW.method,
      projects: Object.keys(index.auto!.rows).length,
      php: rows.filter((r) => index.auto!.rows[r[0]]).reduce((s, r) => s + r[6], 0),
      by_rule: Object.fromEntries(AUTO_REVIEW.rules.map((x, i) => [x.code, Object.values(index.auto!.rows).filter((a) => a.r.includes(i)).length])),
    },
    nep_comparison: {
      ours_house_only: projects.filter(ourHouseOnly).length,
      research_potential_insertion: projects.filter(researchInsertion).length,
      both: projects.filter((p) => ourHouseOnly(p) && researchInsertion(p)).length,
      ours_only: projects.filter((p) => ourHouseOnly(p) && !researchInsertion(p)).length,
      research_only: projects.filter((p) => !ourHouseOnly(p) && researchInsertion(p)).length,
    },
    uncovered: {
      rows: uncovered.length, php: uncovered.reduce((s, u) => s + u.row.amount, 0),
      foreign_assisted: uncovered.filter((u) => u.row.pap === "Foreign-assisted projects").length,
    },
    index: { file: REVIEW_INDEX_PATH.replace(`${DOCUMENTS_DIR}/`, ""), rows: rows.length, bytes: statSync(resolve(out, REVIEW_INDEX_PATH)).size },
    detail: { shards: shards.size, rows_per_shard: DETAIL_SHARD_ROWS, bytes: [...shards.keys()].reduce((s, k) => s + statSync(resolve(out, k)).size, 0) },
  };
}

/**
 * documents/scicom.json (ScicomIndex): every SCICOM entry, the House bill row we tie it to (or why none), and the counts
 * by reason. `amountOf`: each House bill row's amount.
 */
function writeScicom(out: string, entries: readonly ScicomEntryT[], tied: ReturnType<typeof tieScicom>, amountOf: ReadonlyMap<string, number>): ScicomIndex {
  const tieOf = new Map(tied.ties.map((t) => [t.entry, t])), untiedOf = new Map(tied.untied.map((u) => [u.entry, u]));
  const list: ScicomIndex["entries"] = entries.map((e) => {
    const t = tieOf.get(e), u = untiedOf.get(e);
    ensure(!!t !== !!u, `SCICOM row ${e.sheet_row}: tied ${!!t}, untied ${!!u}`);
    return {
      ...e, flag: scicomFlag(e.reason)!.code, hgab_id: t?.hgab_id ?? null, how: t?.how ?? null,
      similarity: Math.round((t?.similarity ?? u!.similarity) * 1000) / 1000, note: t ? t.note ?? null : u!.note,
    };
  });
  const php = (ids: Iterable<string>) => [...ids].reduce((s, id) => s + amountOf.get(id)!, 0);
  const rowsOf = (xs: typeof list) => new Set(xs.flatMap((x) => (x.hgab_id ? [x.hgab_id] : [])));
  const index: ScicomIndex = {
    schema: SCICOM_SCHEMA, built_at: new Date().toISOString(), received: SCICOM_SOURCE.received,
    source: { name: SCICOM_SOURCE.name, file: SCICOM_SOURCE.file, sheet: SCICOM_SOURCE.sheet, sha256: SCICOM_SOURCE.sha256, entries: entries.length },
    note: "SCICOM's flagged DPWH projects, each tied by us to a House bill line (by DPWH's proposal code, the title, the amount and the stations, or by hand), or left untied when the House bill has no such project.",
    reasons: SCICOM_FLAGS.map((f) => {
      const xs = list.filter((x) => x.flag === f.code), rows = rowsOf(xs);
      return { reason: f.reason, flag: f.code, label: f.label, entries: xs.length, scicom_php: xs.reduce((s, x) => s + x.amount, 0), tied: xs.filter((x) => x.hgab_id).length, rows: rows.size, php: php(rows) };
    }),
    totals: {
      entries: list.length, tied: list.filter((x) => x.hgab_id).length, untied: list.filter((x) => !x.hgab_id).length,
      rows: rowsOf(list).size, php: php(rowsOf(list)), reviewed: list.filter((x) => x.how === "reviewed" || (!x.hgab_id && x.similarity === 0)).length,
      agree_with_workbook: list.filter((x) => x.hgab_id && x.hgab_id === x.their_hgab_id).length,
    },
    entries: list,
  };
  writeFileSync(resolve(out, SCICOM_INDEX_PATH), JSON.stringify(index));
  return index;
}

// --- 6. The late documents, for the team's report ------------------------------------------------------------------

/**
 * documents/late.json (LateIndex): every row of the four lists, the projects they reach, and each project's key
 * documents, files and automatic review without the late files (`before`) and with them (`after`), at the House stage
 * (review.json as published on 2026-12-06; `rowsById` and `autoById` are that file's since 2026-12-28).
 */
function writeLate(out: string, L: LateRead, rowsById: ReadonlyMap<string, ReviewIndexRow>, autoById: ReadonlySet<string>) {
  const projects: LateProject[] = [];
  const at = new Map<string, number[]>();
  L.rows.forEach((r, i) => { for (const id of r.hgab_ids) at.set(id, [...(at.get(id) ?? []), i]); });
  for (const [hgabId, idx] of [...at].sort((a, b) => parseHgabId(a[0])!.seq - parseHgabId(b[0])!.seq)) {
    const r = rowsById.get(hgabId);
    ensure(r, `late documents: ${hgabId} is not in review.json`);
    const lateDocs = r[15] ?? 0, lateFiles = r[16] ?? 0;
    // Without the late files: the other sources' key documents (the research site's types included) and files.
    const beforeDocs = (r[11] ?? 0) | (r[12] ?? 0), beforeFiles = r[9] - lateFiles;
    projects.push({
      hgab_id: hgabId, rows: idx, late_files: L.filesByProject.get(hgabId)?.length ?? 0, late_docs: lateDocs,
      before: { docs: beforeDocs, files: beforeFiles, auto: autoRules({ docs: beforeDocs, files: beforeFiles }).length > 0 },
      after: { docs: r[8], files: r[9], auto: autoById.has(hgabId) },
    });
  }
  const filesIn = (rs: LateIndex["rows"]) => uniq(rs.flatMap((r) => r.files.map((f) => `${r.list === "oo1" ? "oo1" : "oo2"}|${f.path}|${f.url}`)));
  const index: LateIndex = {
    schema: LATE_SCHEMA, built_at: new Date().toISOString(), received: LATE_RECEIVED,
    source: { repo: LATE_SOURCE.repo, commit: LATE_SOURCE.commit, files: L.sources },
    lists: LATE_LISTS.map(({ key }) => {
      const rs = L.rows.filter((r) => r.list === key);
      const fs = filesIn(rs);
      return { key, ...L.counts[key], projects: uniq(rs.flatMap((r) => r.hgab_ids)).length, files: fs.length, published: fs.filter((f) => !f.endsWith("|null")).length };
    }),
    rows: L.rows,
    projects,
    totals: {
      rows: L.rows.length, projects: projects.length, files: filesIn(L.rows).length, published: filesIn(L.rows).filter((f) => !f.endsWith("|null")).length,
      auto_before: projects.filter((p) => p.before.auto).length, auto_after: projects.filter((p) => p.after.auto).length,
      budget_php: projects.reduce((s, p) => s + rowsById.get(p.hgab_id)![6], 0),
    },
  };
  writeFileSync(resolve(out, LATE_INDEX_PATH), JSON.stringify(index));
  return { lists: index.lists, totals: index.totals, files_tied: [...L.filesByProject.values()].reduce((s, f) => s + f.length, 0) };
}

async function writeParquet<T extends object>(c: DuckDBConnection, out: string, rows: T[], columns: Record<keyof T & string, string>): Promise<void> {
  const tmp = `${out}.ndjson`;
  writeFileSync(tmp, rows.map((r) => JSON.stringify(r)).join("\n"));
  const cols = Object.entries(columns).map(([k, t]) => `'${k}': '${t}'`).join(", ");
  await c.run(`COPY (SELECT * FROM read_json('${tmp}', format = 'newline_delimited', columns = {${cols}})) TO '${out}' (FORMAT PARQUET, COMPRESSION ZSTD, ROW_GROUP_SIZE 2048)`);
  rmSync(tmp);
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1); });
