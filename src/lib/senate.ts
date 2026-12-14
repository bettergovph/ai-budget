/**
 * The FY2027 Senate section (`/senate/2027`): the Senate's versions of House Bill 10858 (the committee report, then
 * the version amended on second reading, ...; `senate-versions.ts`), against the House bill they amend, with the NEP
 * alongside for reference.
 *
 * Data: `npm run build:senate` parses each version's PDFs into `data/senate/2027/<version key>/` (R2
 * `senate/2027/<key>/`), every version in the same files, and `compare/<program>/projects.parquet` side by side:
 *   overview.json          whole-bill totals, the four programs, counts, the report's documents
 *   departments.json       the General Summary by department and agency (pesos)
 *   lines/<dept id>.json   Annex A: what the Senate changed in one department, line by line
 *   explorer/<dept id>.json  the Senate amount of every House bill explorer line that changed
 *   <program>/projects.parquet, summary.json  every House project with its Senate amount, plus insertions
 *   provisions.json        Annex B: amendments to the special and general provisions
 *   pdf/<key>.pdf          the report itself, for page links
 * Docs: docs/senate-cr-2027.md. Integer pesos throughout; "Senate" means the committee report, not a
 * passed Senate bill.
 */
import { titleCase } from './hgab-explorer';
import { dataUrl } from './data-url';
import { shortPhp } from './format';
import { cached, getJson, type DatasetKey } from './hgab';
import { HUB_VIEWS } from './hgab-ui';
import { SENATE_CURRENT, SENATE_VERSIONS, type SenateVersion, type SenateVersionKey } from './senate-versions';

export const SENATE_YEAR = 2027;
export const SENATE_BASE = `senate/${SENATE_YEAR}`;
export const SENATE_ROOT = `/senate/${SENATE_YEAR}`;
export const SENATE_EXPLORER_ROOT = `${SENATE_ROOT}/explorer`;
export const SENATE_PROVISIONS_ROOT = `${SENATE_ROOT}/provisions`;
/** The downloadable dataset: files, checksums, the source PDFs and the build's checks (build_downloads.py). */
export const SENATE_DATA_ROOT = `${SENATE_ROOT}/data`;
/** The executive report: unlinked for now (no menu, not in the sitemap, noindex). */
export const SENATE_REPORT_ROOT = `${SENATE_ROOT}/report`;

/**
 * Nothing here has been reviewed by a person yet. While true, every Senate page and the Senate column on the
 * House bill pages carry the "Under citizen review" banner. Set false once the maintainer says it is reviewed.
 */
export const SENATE_UNDER_REVIEW = true;

/** What the section calls the Senate's newest version, in reader copy. */
export const SENATE_DOC = {
  short: 'Senate',
  label: `Senate ${SENATE_CURRENT.short}`,
  long: `${SENATE_CURRENT.name[0].toUpperCase()}${SENATE_CURRENT.name.slice(1)} of House Bill 10858`,
  plain:
    "The Senate's amendments to the House bill: first its Committee on Finance's report, then the amendments the Senate adopted on second reading, and the bill it approved on third reading. Both chambers then settle one text in the bicameral conference.",
};

export function senatePdfUrl(docKey: string, page?: number | null): string {
  const base = dataUrl(`${SENATE_BASE}/pdf/${docKey}.pdf`);
  return page ? `${base}#page=${page}` : base;
}

export const SENATE_PROGRAMS: readonly DatasetKey[] = ['dpwh', 'fmr', 'hfep', 'nia'];

/**
 * A DPWH project the Senate inserts with none of our documents (the data's `undocumented`). Jason, 2026-12-10: "Instead
 * of "UNDOCUMENTED" call it "PENDING DOCUMENTS". Only change the label", with a description that the Senate's document
 * submissions to its official portals are pending, and that we are waiting for them with the commitment to receive them.
 */
export const SENATE_PENDING_DOCS = {
  label: 'Pending documents',
  help: 'The Senate’s documents for this project are pending submission to its official portals. We are waiting for them, and we already have the commitment to receive them.',
} as const;

/** A program's views, named as the House bill section's (HUB_VIEWS); the Senate pages have no map or readings. */
// No "Changes" view: the project lists filter by change (2026-11-21).
export const SENATE_PROGRAM_VIEWS = HUB_VIEWS.filter((v) => v.key === 'overview' || v.key === 'projects');

export function senateProgramPath(key: DatasetKey, view?: string): string {
  return view && view !== 'overview' ? `${SENATE_ROOT}/${key}?view=${view}` : `${SENATE_ROOT}/${key}`;
}

/**
 * The program's project list filtered to one value. The DPWH list is the reviewer's, so it reads the reviewer's
 * steps (`s=region:Region I`) and `sv=` for the Senate status; the other three read `status=`, `region=`, ….
 */
export function senateListPath(key: DatasetKey, param: 'status' | 'region' | 'office' | 'program' | 'pap', value: string): string {
  const base = senateProgramPath(key, 'projects');
  if (key !== 'dpwh') return `${base}&${param}=${encodeURIComponent(value)}`;
  if (param === 'status') return `${base}&sv=${encodeURIComponent(value)}`;
  return `${base}&s=${encodeURIComponent(`${param === 'pap' ? 'program' : param}:${value}`)}`;
}

export function senateRecordPath(key: DatasetKey, id: string): string {
  return `${SENATE_ROOT}/${key}/p/${encodeURIComponent(id)}`;
}

export function senateExplorerPath(deptId?: string): string {
  return deptId ? `${SENATE_EXPLORER_ROOT}/${deptId}` : SENATE_EXPLORER_ROOT;
}

const absolute = (u: string) => (u.startsWith('http') ? u : `${window.location.origin}${u}`);

/** Absolute URL of a program's project parquet in one Senate version (for DuckDB-Wasm); the newest by default. */
export function senateProjectsUrl(key: DatasetKey, v: SenateVersionKey = SENATE_CURRENT.key): string {
  return absolute(dataUrl(`${SENATE_BASE}/${v}/${key}/projects.parquet`));
}

/** Absolute URL of a program's projects in every Senate version, side by side (build_compare.py). */
export function senateCompareUrl(key: DatasetKey): string {
  return absolute(dataUrl(`${SENATE_BASE}/compare/${key}/projects.parquet`));
}

// ---------------------------------------------------------------------------
// Status of a project in the committee report
// ---------------------------------------------------------------------------

/**
 * A project's status in a Senate version. `untouched` is not in the data: an `unchanged` row the version's files don't
 * print at all (`listed` false; Jason, 2026-12-09: "untouched meaning not existing in any of the files"), told apart
 * from one they print with the House bill's name and amount (`statusOf`). `dropped`: an earlier version's insertion the
 * newest doesn't have (the side-by-side table only).
 */
export type SenateStatus = 'cut' | 'reduced' | 'raised' | 'added' | 'restored' | 'renamed' | 'unchanged' | 'untouched' | 'dropped' | 'nep_only';
export const SENATE_STATUS_ORDER: readonly SenateStatus[] = ['cut', 'reduced', 'raised', 'added', 'restored', 'renamed', 'unchanged', 'untouched', 'dropped', 'nep_only'];

/** A row's status for display: `untouched` when the version leaves it unchanged without printing it. */
export function statusOf(r: { status: SenateStatus; listed?: boolean | null }): SenateStatus {
  return r.status === 'unchanged' && r.listed === false ? 'untouched' : r.status;
}

/** SQL for a status filter value, on a table with `status` and `listed` (untouched and unchanged split by `listed`). */
export function statusSql(v: string): string {
  if (v === 'untouched') return "(status = 'unchanged' AND NOT coalesce(listed, false))";
  if (v === 'unchanged') return "(status = 'unchanged' AND coalesce(listed, false))";
  return `status = '${v.replace(/'/g, "''")}'`;
}

export const SENATE_STATUS: Record<SenateStatus, { label: string; plural: string; help: string; tone: string }> = {
  cut: {
    label: 'Removed', plural: 'removed', tone: 'var(--negative)',
    help: 'In the House bill; the Senate removes it (no budget).',
  },
  reduced: {
    label: 'Reduced', plural: 'reduced', tone: '#b06a12',
    help: 'In both, with a smaller budget in the Senate.',
  },
  raised: {
    label: 'Raised', plural: 'raised', tone: 'var(--positive)',
    help: 'In both, with a bigger budget in the Senate.',
  },
  added: {
    // "New Senate project" (Jason, 2026-12-09; "Documented addition" since 2026-11-21): the Senate's own projects, listed in
    // its annexes. A DPWH one with none of our documents is also flagged Pending documents (`undocumented`, SENATE_PENDING_DOCS).
    label: 'New Senate project', plural: 'new Senate projects', tone: '#2f6fb3',
    help: 'Not in the House bill; the Senate adds it and lists it in its annex. Some revise a House project it removes (a corrected name or new coordinates).',
  },
  restored: {
    label: 'Restored from the NEP', plural: 'restored from the NEP', tone: '#1f7f86',
    help: 'In the NEP but not in the House bill; the Senate puts it back.',
  },
  renamed: {
    // "Wording edited (same amount)", not "Renamed" (Jason, 2026-12-14): readers took "renamed" for a new or different
    // project; the Senate only edits the wording, mostly adding stations or coordinates. Data key stays `renamed`.
    label: 'Wording edited (same amount)', plural: 'with wording edited', tone: '#6b5bb3',
    help: 'The same line at the same amount: the Senate only edits its wording, usually adding stations, coordinates or a corrected place name.',
  },
  unchanged: {
    label: 'Listed, unchanged', plural: 'listed unchanged', tone: 'var(--ink-3)',
    help: "Printed in the Senate's annex with the House bill's name and amount. In program totals, \"unchanged\" also counts the untouched projects.",
  },
  untouched: {
    label: 'Untouched', plural: 'untouched', tone: '#9a9389',
    help: "In none of the Senate version's files, so at its House bill name and amount.",
  },
  dropped: {
    label: 'Insertion dropped', plural: 'insertions dropped', tone: 'var(--negative)',
    help: "An earlier Senate version inserted it; the newest doesn't have it.",
  },
  nep_only: {
    label: 'NEP only', plural: 'in the NEP only', tone: '#8a8a8a',
    help: 'In the NEP, with no matching line in the House bill (a deletion candidate on the House bill pages), so not in the Senate either.',
  },
};

// ---------------------------------------------------------------------------
// Data files
// ---------------------------------------------------------------------------

export interface SenateAmounts {
  house: number | null;
  increase: number | null;
  decrease: number | null;
  net: number | null;
  senate: number | null;
}

export interface SenateDocument { key: string; title: string; file: string; sha256: string }

export interface SenateProgramRow {
  key: DatasetKey;
  label: string;
  agency: string;
  house_php: number;
  senate_php: number;
  change_php: number;
  nep_php: number;
  status: Partial<Record<SenateStatus, { count: number; nep_php: number; house_php: number; senate_php: number }>>;
}

export interface SenateOverview {
  fiscal_year: number;
  built_at: string;
  report: { title: string; committee: string; prepared: string };
  /** The version this overview is (versions.py `public`): its key, names, date and documents by role. */
  version?: { key: SenateVersionKey; slug: string; label: string; short: string; name: string; title: string; source: string; date: string;
    documents: Array<{ key: string; role: string; title: string }> };
  totals: Record<string, SenateAmounts>;
  programs: SenateProgramRow[];
  departments_changed: number;
  departments: number;
  annex_a: Record<string, number>;
  provisions: number;
  documents: SenateDocument[];
  biggest: Array<{ id: string; name: string; net: number; nep: number | null; house: number; senate: number }>;
}

export interface SenateAgency extends SenateAmounts { no: string; name: string }
export interface SenateDept extends SenateAmounts {
  /** The NEP's new appropriations for the department (from the House bill explorer's matching). */
  nep: number | null;
  roman: string | null;
  name: string;
  id: string | null;
  agencies: SenateAgency[];
  changed_rows: number;
}
export interface SenateDepartments { built_at: string; totals: Record<string, SenateAmounts>; departments: SenateDept[] }

/** One Annex A row: an amount the Senate changes, or inserts, in the House bill. */
export interface SenateLineRow extends SenateAmounts {
  /** The NEP amount of the House bill line the row cites, when the line is matched and the NEP has it. */
  nep: number | null;
  agency: string | null;
  agency_no: string | null;
  kind: 'class' | 'object';
  context: string;
  label: string;
  deleted: boolean;
  instruction: string | null;
  /** exact | exact_nearby | new_class | new | unmatched | ref_only | no_hb_table */
  status: string;
  /** House bill: [document key, PDF page, printed page, cited line(s)]. */
  hb: [string | null, number | null, number | null, string | null];
  hb_label: string | null;
  hb_path: string | null;
  senate_page: number;
}
export interface SenateLines { id: string; roman: string; name: string; rows: SenateLineRow[] }

/** One version's own figures for an Annex A line (build_compare.py `merge_lines`). */
export interface SenateLineVersion {
  senate: number | null; net: number | null; increase: number | null; decrease: number | null;
  deleted: boolean; status: string; instruction: string | null; senate_page: number;
}
/** An Annex A line across versions: its words and House bill figures, the newest version's figures that has it, and `by`
 * each version's (absent: that version leaves the line at its House bill amount, or doesn't have it). */
export type SenateLineMerged = SenateLineRow & { by: Partial<Record<SenateVersionKey, SenateLineVersion>> };
export interface SenateLinesMerged { id: string; roman: string; name: string; versions: SenateVersionKey[]; rows: SenateLineMerged[] }

/** Every version's Annex A rows for a department in one list (compare/lines/<dept>.json). */
export const loadSenateLinesMerged = (id: string) =>
  cached(`senate:compare:lines:${id}`, async () => {
    const f = await getJson<SenateLinesMerged>(dataUrl(`${SENATE_BASE}/compare/lines/${id}.json`), "Could not load this department's Senate changes");
    const newest = [...f.versions].reverse();
    return { ...f, rows: f.rows.map((r) => ({ ...r, ...r.by[newest.find((k) => r.by[k])!]! })) };
  });

/** A line's amount in a version: its own, else the House bill's (the version leaves it as it is), else null (it doesn't
 * have the line). */
export function lineAmountIn(r: SenateLineMerged, k: SenateVersionKey): number | null {
  const x = r.by[k];
  return x ? x.senate : r.house;
}

/** The Senate amount of the House bill explorer's lines, for one department. */
export interface SenateExplorerDept {
  id: string;
  roman: string;
  house: number;
  senate: number | null;
  agencies: Record<string, { house: number; senate: number | null; lines_delta: number; above: number; new_lines: number | null }>;
  /** "<doc>:<pdf page>:<line>:<class>" -> Senate pesos, for lines whose amount changes. */
  lines: Record<string, number>;
  /** Lines under a heading the Senate changes, whose own amount the report does not give. */
  above: string[];
}

export interface SenateProject {
  id: string;
  house_id: string | null;
  status: SenateStatus;
  /** The version's annex prints the row (false: untouched, at its House bill amount). */
  listed?: boolean | null;
  title: string;
  hb_title: string | null;
  renamed: boolean;
  region: string | null;
  office: string | null;
  program: string | null;
  pap: string | null;
  nep_php: number | null;
  house_php: number | null;
  senate_php: number;
  change_php: number;
  replaces_id: string | null;
  house_doc: string | null;
  house_page: number | null;
  nep_doc: string | null;
  nep_page: number | null;
  senate_doc: string;
  senate_page: number | null;
  /** How the row was matched; `rename_pair`, `restored_nep`, `possible_duplicate`, `same_facility` (scripts/senate-cr/pairs.py). */
  matched_by?: string | null;
  /** The project it was paired with or looks like, and what to check. */
  check_id?: string | null;
  check_note?: string | null;
}

export interface SenateDimRow { label: string; nep_php: number; house_php: number; senate_php: number; count: number; changed: number }

export interface SenateProgramSummary {
  key: DatasetKey;
  label: string;
  agency: string;
  built_at: string;
  house_php: number;
  senate_php: number;
  change_php: number;
  nep_php: number;
  status: SenateProgramRow['status'];
  regions: SenateDimRow[];
  programs: SenateDimRow[];
  offices: SenateDimRow[] | null;
  top: Partial<Record<SenateStatus, Array<Pick<SenateProject, 'id' | 'house_id' | 'title' | 'hb_title' | 'region' | 'office' | 'nep_php' | 'house_php' | 'senate_php' | 'change_php' | 'status' | 'senate_page'>>>>;
  senate_doc: string;
}

export interface SenateProvision {
  part: 'special' | 'general';
  dept: string | null;
  agency: string | null;
  volume: string | null;
  hb_page: number | null;
  line_ref: string;
  instruction: string;
  amended_text: string;
  senate_pdf_page: number;
  dept_id: string | null;
  hb_doc: string | null;
  /** The House bill PDF page of `hb_page`. */
  hb_pdf_page: number | null;
}

/** A file of one Senate version (the newest by default). */
const get = <T,>(p: string, what: string, v: SenateVersionKey = SENATE_CURRENT.key) =>
  getJson<T>(dataUrl(`${SENATE_BASE}/${v}/${p}`), `Could not load ${what}`);

export interface SenateDownloadFile { file: string; bytes: number; sha256: string; url: string }
export interface SenateDownloadCheck { check: string; ours: number | string; printed: number | string; difference: number | null; ok: boolean; source: string; note: string; blocking?: boolean }
export interface SenateDownloads {
  title: string;
  built_at: string;
  source_commit: string | null;
  sources: Array<{ key: string; title: string; original_file: string; sha256: string; bytes: number; url: string }>;
  tables: Array<{ name: string; about: string; rows: number; columns: string[] }>;
  checks: { run: number; passed: number; blocking_failed?: number; file: string };
  under_citizen_review: boolean;
  files: SenateDownloadFile[];
  check_rows: SenateDownloadCheck[];
}
// Every loader reads one Senate version, the newest unless given.
type V = SenateVersionKey;
const NOW = SENATE_CURRENT.key;
export const loadSenateDownloads = (v: V = NOW) => cached(`senate:${v}:downloads`, () => get<SenateDownloads>('downloads/index.json', 'the Senate dataset', v));

export const loadSenateOverview = (v: V = NOW) => cached(`senate:${v}:overview`, () => get<SenateOverview>('overview.json', 'the Senate overview', v));
export const loadSenateDepartments = (v: V = NOW) =>
  cached(`senate:${v}:departments`, () => get<SenateDepartments>('departments.json', 'the Senate by department', v));
export const loadSenateLines = (id: string, v: V = NOW) =>
  cached(`senate:${v}:lines:${id}`, () => get<SenateLines>(`lines/${id}.json`, "this department's Senate changes", v));
export const loadSenateExplorer = (id: string, v: V = NOW) =>
  cached(`senate:${v}:explorer:${id}`, () => get<SenateExplorerDept>(`explorer/${id}.json`, "this department's Senate amounts", v));
export const loadSenateProgram = (key: DatasetKey, v: V = NOW) =>
  cached(`senate:${v}:program:${key}`, () => get<SenateProgramSummary>(`${key}/summary.json`, "this program's Senate summary", v));
export const loadSenateProvisions = (v: V = NOW) =>
  cached(`senate:${v}:provisions`, () => get<{ built_at: string; amendments: SenateProvision[] }>('provisions.json', 'the Senate amendments to provisions', v));

/** versions.json (build_compare.py): every version's totals and programs, and what the newest changed. */
export interface SenateVersionsFile {
  fiscal_year: number;
  built_at: string;
  current: V;
  versions: Array<{
    key: V; slug: string; label: string; short: string; name: string; title: string; source: string; date: string;
    documents: Array<{ key: string; role: string; title: string }>;
    built_at: string;
    totals: Record<string, SenateAmounts>;
    programs: Array<Pick<SenateProgramRow, 'key' | 'label' | 'nep_php' | 'house_php' | 'senate_php' | 'status'>>;
    departments_changed: number;
    provisions: number;
  }>;
  changes: Partial<Record<V, { from: V; programs: Record<DatasetKey, Partial<Record<string, { count: number; house_php: number; from_php: number; to_php: number }>>> }>>;
}
export const loadSenateVersions = () =>
  cached('senate:versions', () => getJson<SenateVersionsFile>(dataUrl(`${SENATE_BASE}/versions.json`), 'Could not load the Senate versions'));

/** The explorer's key for a House bill line: document, PDF page, line, expense class. */
export function lineKey(p: [string, number, number, number] | undefined, e: string): string | null {
  return p ? `${p[0]}:${p[1]}:${p[3]}:${e}` : null;
}

/** A Senate lookup for the explorer tree: the Senate amount of a line, or null when the report doesn't give it. */
export interface SenateLookup {
  value: (p: [string, number, number, number] | undefined, e: string, house: number) => number | null;
}

export function senateLookup(d: SenateExplorerDept): SenateLookup {
  const above = new Set(d.above);
  return {
    value(p, e, house) {
      const k = lineKey(p, e);
      if (!k) return house;
      if (k in d.lines) return d.lines[k];
      return above.has(k) ? null : house;
    },
  };
}

/** "Committee report" figures by program, in the order the section lists them. */
export const PROGRAM_SHORT: Record<DatasetKey, string> = {
  dpwh: 'DPWH', fmr: 'Farm-to-market roads', hfep: 'Health facilities', nia: 'Irrigation',
};

/** Where readers report a wrong Senate figure: this repo's issues, with the page filled in. */
export function senateReportUrl(page: string): string {
  const body = [`Page: ${page}`, '', 'The line or project:', '', 'What is wrong:', '',
    'What the Senate committee report shows, with its annex and page:', ''].join('\n');
  return `https://github.com/bettergovph/ai-budget/issues/new?${new URLSearchParams({ title: 'Senate report: ', body })}`;
}

/** Program key from a route parameter, or null. */
export function programKey(v: string | undefined): DatasetKey | null {
  return SENATE_PROGRAMS.includes(v as DatasetKey) ? (v as DatasetKey) : null;
}

/** A project row from DuckDB (BIGINT arrives as bigint) as plain numbers. */
export function coerceSenateProject(r: Record<string, unknown>): SenateProject {
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    ...(r as unknown as SenateProject),
    nep_php: num(r.nep_php), house_php: num(r.house_php), senate_php: Number(r.senate_php ?? 0), change_php: Number(r.change_php ?? 0),
    house_page: num(r.house_page), nep_page: num(r.nep_page), senate_page: num(r.senate_page),
  };
}

/** "+1.2B", "−340.5M", "0"; null when either side is missing. */
export function signedShort(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v === 0) return '0';
  return `${v > 0 ? '+' : '−'}${shortPhp(Math.abs(v))}`;
}

/** "+12.3%" of a base; empty when there is no base to divide by. */
export function signedPctText(v: number | null | undefined, base: number | null | undefined): string {
  if (v == null || !base) return '';
  const p = (v / base) * 100;
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)}%`;
}

/** A KPI cell for the Senate committee report minus a base (the House bill or the NEP): amount, percent. */
export function changeKpi(label: string, senate: number | null | undefined, base: number | null | undefined, what: string) {
  const v = senate != null && base != null ? senate - base : null;
  const pct = signedPctText(v, base);
  return {
    label,
    value: signedShort(v),
    tone: v ? (v > 0 ? ('up' as const) : ('down' as const)) : undefined,
    sub: `${pct ? `${pct} · ` : ''}Senate minus ${what}`,
  };
}

/** Acronyms the report prints in its all-caps names, kept when the name is set in title case. */
const ACRONYMS = new Set(['UP', 'PGH', 'NCPAG', 'GRIT', 'DRRM', 'TVUP', 'XDP', 'PH', 'ICT', 'DOH', 'DEPED', 'CHED', 'TESDA', 'AFP', 'PNP',
  'BFP', 'DILG', 'LGU', 'LGUS', 'SUC', 'SUCS', 'NCR', 'CAR', 'BARMM', 'MIMAROPA', 'CALABARZON', 'SOCCSKSARGEN', 'PCC', 'PCIC', 'NIA', 'DPWH', 'ADB', 'JICA',
  'DAR', 'DA', 'DOTR', 'DOE', 'DENR', 'DSWD', 'DICT', 'DTI', 'DOST', 'DOF', 'DND', 'DFA', 'IBRD', 'WB', 'AIIB', 'KEDCF', 'EDCF', 'PRDP', 'SU',
  'PLUS', 'GOP', 'PBBM', 'NSCR', 'MMSP', 'LRT', 'MRT', 'PDIC', 'PHILHEALTH', 'PHIC', 'SBFP', 'AICS', 'MAIFIP', 'HFEP', 'FMR', 'BCIB', 'LLRN']);
/** The report's all-caps names in title case, keeping acronyms and short words in parentheses ("(CAL)"). */
export function nameCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  const src = s.split(/(\s+)/), out = titleCase(s).split(/(\s+)/);
  if (src.length !== out.length) return out.join('');
  return out.map((w, i) => {
    const pieces = src[i].split('-').map((x) => x.replace(/[^\p{L}]/gu, '')).filter(Boolean);
    // Kept as printed: acronyms, words in parentheses ("(CAL)"), loan numbers ("4432-PHI") and lettered items ("AK.").
    const keep = (pieces.length && pieces.every((x) => ACRONYMS.has(x))) || /^\(\p{L}{2,6}\)[,.;:]?$/u.test(src[i]) || /\d/.test(src[i]) || (/^[A-Z]{1,2}\.$/.test(src[i]) && src[i] !== "NO.");
    return keep ? src[i] : w;
  }).join('');
}

/** One Senate version's page for a project: the document and PDF page that print it, null when the version doesn't. */
export interface VersionPage { version: SenateVersion; doc: string | null; page: number | null; status: string | null }

/** Every version's page of a side-by-side row (`<key>_doc`, `<key>_page`, `<key>_status`), oldest first. */
export function versionPages(r: Record<string, unknown>): VersionPage[] {
  return SENATE_VERSIONS.map((v) => ({
    version: v,
    doc: (r[`${v.key}_doc`] as string | null) ?? null,
    page: r[`${v.key}_page`] != null ? Number(r[`${v.key}_page`]) : null,
    status: (r[`${v.key}_status`] as string | null) ?? null,
  }));
}
