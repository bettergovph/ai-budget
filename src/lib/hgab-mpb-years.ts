/**
 * Multi-purpose buildings map (`/gaa/multi-purpose/map`, "Map of every line" in the Multi-purpose buildings
 * menu): every multi-purpose building line in
 * every budget we hold, the FY2015 to FY2026 enacted budgets (GAA), the FY2027 NEP and the House bill, on one map.
 * Earlier budgets do not list multi-purpose buildings by name (docs/hgab-mpb-years.md).
 *
 * The data is `hgab/2027/mpb-years/` (`npm run build:hgab-mpb-years`, scripts/hgab-mpb-years/):
 *
 *   lines.json         every line, compact: one array per line, with dictionaries for places, offices, PAPs and
 *                      legislative districts (MpbLinesFile)
 *   summary.json       per budget: lines, pesos, the scope rule, how lines were placed, the reconciliation with the
 *                      multi-purpose page's chart; checks; the pinned source files (MpbSummary)
 *   districts.geojson  legislative district outlines (the source's PSGC2LEG build, simplified)
 *   lines.csv          every line, every budget
 *
 * Which lines: the source workbench's MPB rule, a union. PAP: the budget's own multi-purpose building lines (BIP and
 * SIPAG from FY2022, the Local Program's before that; FY2027 BIP), the same codes as the chart on the multi-purpose
 * page, so they add up to it. Title: a title that names a multi-purpose building or hall, under any PAP.
 *
 * Where a line goes, first that works: GPS published in its title; the barangay, town, city or province its title
 * names (the map draws the centre of that place, not the site); the area of its DPWH office; its region; nowhere.
 * FY2027 placements are the source's own MPB lens.
 *
 * Pure: no React, no DOM, no MapLibre, and no import of hgab.ts (it reads import.meta.env), so scripts and the
 * Worker can use it.
 */

/** The region keys of hgab.ts's RegionKey, repeated here so this file needs nothing from hgab.ts. */
export type RegionKey =
  | 'NCR' | 'CAR' | 'I' | 'II' | 'III' | 'IV-A' | 'MIMAROPA' | 'V' | 'VI' | 'VII' | 'VIII'
  | 'IX' | 'X' | 'XI' | 'XII' | 'XIII' | 'BARMM' | 'NIR';

export const MPB_MAP_ROOT = '/gaa/multi-purpose/map';
export const MPB_MAP_TITLE = 'Multi-purpose buildings map';
const BASE = 'hgab/2027/mpb-years';
export const MPB_LINES_PATH = `${BASE}/lines.json`;
export const MPB_SUMMARY_PATH = `${BASE}/summary.json`;
export const MPB_DISTRICTS_PATH = `${BASE}/districts.geojson`;
export const MPB_CSV_PATH = `${BASE}/lines.csv`;
export const MPB_CSV_NAME = 'bettergov-multi-purpose-buildings-2015-2027.csv';

/**
 * The Senate committee report on HB 10858 for the 2027 House bill lines (Jason, 2026-11-23: "We need to add the Senate
 * CR on the MPB pages"): a sidecar to lines.json, from the Senate report pipeline's DPWH mapping
 * (data/senate-cr/2027/dpwh_senate.csv, `npm run build:senate-cr`), by `npm run build:mpb-senate`. One row per House bill
 * line: its Senate amount, status and report page. The report adds no DPWH project, so there are no other lines.
 */
export const MPB_SENATE_PATH = `${BASE}/senate.json`;
export const MPB_SENATE_CSV_PATH = `${BASE}/senate.csv`;
export const MPB_SENATE_CSV_NAME = 'bettergov-multi-purpose-buildings-2027-senate-committee-report.csv';
/** The Senate report pipeline's statuses for a House bill project (renamed: same amount, the Senate's own name). */
export const MPB_SENATE_STATUSES = ['unchanged', 'renamed', 'cut', 'reduced', 'raised'] as const;
export type MpbSenateStatus = (typeof MPB_SENATE_STATUSES)[number];
export interface MpbSenateTally { lines: number; php: number }
export interface MpbSenateFile {
  schema: 1;
  built_at: string;
  /** The mapping read, and the lines it was joined to. */
  source: { file: string; sha256: string; lines_built_at: string };
  statuses: typeof MPB_SENATE_STATUSES;
  /** [line id, Senate amount (pesos; 0 when cut), status index, the report's page or null], one per House bill line. */
  rows: Array<[string, number, number, number | null]>;
  totals: {
    house: MpbSenateTally;
    senate: MpbSenateTally;
    /** House bill lines the report cuts to zero, at their House bill amounts; and those the House inserted. */
    cut: MpbSenateTally;
    cut_inserted: MpbSenateTally;
    /** House insertions the report keeps, at their Senate amounts. */
    kept_inserted: MpbSenateTally;
    by_status: Record<MpbSenateStatus, MpbSenateTally>;
  };
  checks: Array<{ key: string; ok: boolean; detail: string }>;
  outputs: Record<'senate.csv', { sha256: string; bytes: number }>;
}
export const mpbSenateCsvPath = (f: Pick<MpbSenateFile, 'outputs'>) => `${MPB_SENATE_CSV_PATH}?v=${f.outputs['senate.csv'].sha256.slice(0, 12)}`;

/**
 * The bicameral conference committee report for the 2027 lines (Jason, 2026-12-27: "We need our infrastructure pages to
 * now include the bicam values as well"): a sidecar to lines.json (and to flood control's), by `npm run build:infra-bicam`
 * (scripts/infra-bicam/build.py) from the bicam's DPWH list (data/bicam/2027/programs/dpwh/projects.parquet). One row per
 * 2027 line of the map (the House bill's and the NEP's): its bicam amount, status and the report's page. Then the report's
 * lines the map has none for (`extra`, in lines.json's format; the Senate's additions and the report's own), placed by
 * the map's rule; `applyMpbBicam` adds them.
 */
export const MPB_BICAM_PATH = `${BASE}/bicam.json`;
export const MPB_BICAM_CSV_PATH = `${BASE}/bicam.csv`;
export const MPB_BICAM_CSV_NAME = 'bettergov-multi-purpose-buildings-2027-bicam.csv';
/** The bicam's statuses (src/lib/bicam.ts MOVE_LABEL, plus `same` and `nep_only`). */
export const MPB_BICAM_STATUSES = ['same', 'put_back', 'stays_removed', 'removed', 'new_amount', 'house_amount', 'senate_amount', 'nep_only',
  'put_back_nep', 'kept_insertion', 'insertion_new_amount', 'added'] as const;
export type MpbBicamStatus = (typeof MPB_BICAM_STATUSES)[number];
/**
 * Where a line the map has none for first appears: the Senate's version, the bicam report, the NEP (read into scope by
 * the report's title), or the House bill under another program (flood control: a sea wall it lists under bridges).
 */
export const MPB_BICAM_ORIGINS = ['senate', 'report', 'nep', 'house'] as const;
export type MpbBicamOrigin = (typeof MPB_BICAM_ORIGINS)[number];
export const BICAM_ORIGIN_LABEL: Record<MpbBicamOrigin, string> = {
  senate: 'Added by the Senate', report: 'New in the bicam report', nep: 'NEP line restored', house: 'House bill line under another program',
};
export interface MpbBicamTally { lines: number; php: number }
export interface MpbBicamFile {
  schema: 1;
  built_at: string;
  topic: 'mpb' | 'flood';
  report: string;
  source: { file: string; sha256: string; lines_built_at: string };
  statuses: typeof MPB_BICAM_STATUSES;
  origins: typeof MPB_BICAM_ORIGINS;
  /** The report's PDF volumes the pages are in (bicam/2027/pdf/<doc>.pdf). */
  docs: string[];
  /** [line id, bicam amount (0: not in the report), status index, the report's page or null, its volume or null]. */
  rows: Array<[string, number, number, number | null, number | null]>;
  /** The report's lines the map has none for, in lines.json's format (no NEP or House bill amount). */
  extra: MpbLinesFile;
  /** Beside `extra.rows`, row for row: [bicam amount, status index, origin index, page or null, volume or null]. */
  extra_rows: Array<[number, number, number, number | null, number | null]>;
  totals: {
    bicam: MpbBicamTally;
    house: MpbBicamTally;
    /** House bill lines the report funds, at its amounts; those it doesn't (at their House bill amounts). */
    kept_house: MpbBicamTally;
    dropped_house: MpbBicamTally;
    /** House insertions (no matching NEP line) it drops, at their House bill amounts; those it keeps, at its amounts. */
    dropped_inserted: MpbBicamTally;
    kept_inserted: MpbBicamTally;
    /** The map's lines it funds, and the lines the map has none for. */
    map_bicam: MpbBicamTally;
    extra: MpbBicamTally;
    by_status: Record<MpbBicamStatus, MpbBicamTally>;
    by_origin: Record<MpbBicamOrigin, MpbBicamTally>;
    extra_levels: Partial<Record<MpbLevel, number>>;
    /** Flood control: the report's printed Flood Management Program, and the foreign-assisted flood projects it prints apart. */
    program_php?: number;
    foreign_assisted?: MpbBicamTally;
  };
  checks: Array<{ key: string; ok: boolean; detail: string }>;
  outputs: Record<'bicam.csv', { sha256: string; bytes: number }>;
}
export const bicamCsvPath = (path: string, f: Pick<MpbBicamFile, 'outputs'>) => `${path}?v=${f.outputs['bicam.csv'].sha256.slice(0, 12)}`;

/**
 * Put the bicam's amount, status and page on each 2027 line of the map (null when the report has none), then add the
 * report's lines the map has none for (`cls` 'bicam_only': no NEP, House bill or Senate amount here), their places
 * joined to the map's by key and their districts by id. Run once per decoded data.
 */
export function applyMpbBicam(data: MpbData, f: MpbBicamFile): void {
  const byId = new Map(f.rows.map((r) => [r[0], r]));
  const pageOf = (page: number | null, doc: number | null) => (page != null && doc != null ? { doc: f.docs[doc], page } : null);
  for (const l of data.lines) {
    if (l.fy !== 2027) continue;
    const r = byId.get(l.id);
    if (!r) continue;
    l.bicam = r[1] > 0 ? r[1] : null;
    l.bicamStatus = f.statuses[r[2]];
    l.bicamPage = pageOf(r[3], r[4]);
  }
  const extra = decodeMpbLines(f.extra);
  const placeIx = new Map(data.places.map((p) => [p.key, p.i]));
  const placeOf = extra.places.map((p) => {
    const have = placeIx.get(p.key);
    if (have != null) return have;
    const i = data.places.length;
    data.places.push({ ...p, i, districts: p.districts.map((d) => data.districtIndex.get(extra.districts[d].id) ?? -1).filter((d) => d >= 0) });
    placeIx.set(p.key, i);
    return i;
  });
  extra.lines.forEach((l, k) => {
    const [php, st, origin, page, doc] = f.extra_rows[k];
    const district = l.district >= 0 ? data.districtIndex.get(extra.districts[l.district].id) ?? -1 : -1;
    const place = l.place >= 0 ? placeOf[l.place] : -1;
    data.lines.push({
      ...l, i: data.lines.length, place, district, cls: 'bicam_only', bicam: php > 0 ? php : null, bicamStatus: f.statuses[st],
      bicamOrigin: f.origins[origin], bicamPage: pageOf(page, doc),
      tkey: `${titleKey(l.title)}|${place >= 0 ? `p${place}` : `o${l.office ?? ''}`}`,
    });
  });
}

/**
 * The Senate committee report as one more budget for the map's year bars and placement table, counted from the lines
 * once `applyMpbSenate` has run: the House bill lines it keeps, at its amounts, placed as they are; the ones it cuts are
 * the "listed at ₱0" (the report prints them at ₱0). Offices split across codes are the House bill's (`house`).
 */
export function senateBudgetStat(data: MpbData, house: MpbBudgetStat, f: Pick<MpbSenateFile, 'totals'>): MpbBudgetStat {
  const kept = data.lines.filter((l) => l.fy === 2027 && l.senate != null);
  const sum = (xs: MpbLine[]) => xs.reduce((a, l) => a + (l.senate ?? 0), 0);
  const pap = kept.filter((l) => l.rule !== 'title'), title = kept.filter((l) => l.rule === 'title');
  const levels = Object.fromEntries(Object.keys(house.levels).map((k) => [k, 0])) as Record<MpbLevel, number>;
  const flags = Object.fromEntries(Object.keys(data.flagBits).map((k) => [k, 0])) as Record<MpbFlag, number>;
  for (const l of kept) {
    levels[l.level]++;
    for (const [k, bit] of Object.entries(data.flagBits) as Array<[MpbFlag, number]>) if (l.flags & bit) flags[k]++;
  }
  return {
    key: 'senate-2027', fy: 2027, stage: 'senate', lines: kept.length, php: sum(kept),
    pap_lines: pap.length, pap_php: sum(pap), title_only_lines: title.length, title_only_php: sum(title), history_php: null,
    source: 'The Senate committee report on House Bill 10858 (Annex A-4)', pap_rule: true, listed_at_zero: f.totals.cut.lines,
    multi_office_lines: house.multi_office_lines, levels,
    with_district: kept.filter((l) => l.district >= 0).length,
    districts: new Set(kept.filter((l) => l.district >= 0).map((l) => l.district)).size, flags,
  };
}

/**
 * The bicam report as one more budget for the map's year bars and placement table, once `applyMpbBicam` has run: the
 * lines it funds, at its amounts, where they are placed; the House bill lines it doesn't fund are "listed at ₱0".
 */
export function bicamBudgetStat(data: MpbData, house: MpbBudgetStat, f: Pick<MpbBicamFile, 'totals'>): MpbBudgetStat {
  const kept = data.lines.filter((l) => l.fy === 2027 && l.bicam != null);
  const sum = (xs: MpbLine[]) => xs.reduce((a, l) => a + (l.bicam ?? 0), 0);
  const pap = kept.filter((l) => l.rule !== 'title'), title = kept.filter((l) => l.rule === 'title');
  const levels = Object.fromEntries(Object.keys(house.levels).map((k) => [k, 0])) as Record<MpbLevel, number>;
  const flags = Object.fromEntries(Object.keys(data.flagBits).map((k) => [k, 0])) as Record<MpbFlag, number>;
  for (const l of kept) {
    levels[l.level]++;
    for (const [k, bit] of Object.entries(data.flagBits) as Array<[MpbFlag, number]>) if (l.flags & bit) flags[k]++;
  }
  return {
    key: 'bicam-2027', fy: 2027, stage: 'bicam', lines: kept.length, php: sum(kept),
    pap_lines: pap.length, pap_php: sum(pap), title_only_lines: title.length, title_only_php: sum(title), history_php: null,
    source: 'The bicameral conference committee report on House Bill 10858', pap_rule: true, listed_at_zero: f.totals.dropped_house.lines,
    multi_office_lines: house.multi_office_lines, levels,
    with_district: kept.filter((l) => l.district >= 0).length,
    districts: new Set(kept.filter((l) => l.district >= 0).map((l) => l.district)).size, flags,
  };
}

/** Put the Senate's amount, status and page on each FY2027 House bill line (a cut line's amount is null). */
export function applyMpbSenate(data: MpbData, f: MpbSenateFile): void {
  const byId = new Map(f.rows.map((r) => [r[0], r]));
  for (const l of data.lines) {
    if (l.fy !== 2027 || l.house == null) continue;
    const r = byId.get(l.id);
    if (!r) continue;
    l.senate = r[1] > 0 ? r[1] : null;
    l.senateStatus = f.statuses[r[2]];
    l.senatePage = r[3];
  }
}
/** lines.csv, column by column (the build's CSV_COLUMNS, in order; verify:hgab checks the header). */
export const MPB_CSV_FIELDS: ReadonlyArray<{ name: string; about: string }> = [
  { name: 'fiscal_year', about: 'The budget year.' },
  { name: 'line_id', about: 'The line’s id: gaa:<year>:<UACS code> in a GAA, the comparison row in 2027.' },
  { name: 'title', about: 'The line’s title, with spacing and garbled characters cleaned.' },
  { name: 'title_as_published', about: 'The title as printed, when cleaning changed it.' },
  { name: 'gaa_php', about: 'The amount in the enacted budget, in pesos (2015 to 2026).' },
  { name: 'nep_php', about: 'The amount in the 2027 NEP, in pesos.' },
  { name: 'house_bill_php', about: 'The amount in the House bill, in pesos.' },
  { name: 'fy2027_comparison', about: 'in_both, house_bill_only or nep_only: a match between the two documents, a candidate, not a confirmed change.' },
  { name: 'uacs_code', about: 'The UACS code the GAA prints (GAA lines only).' },
  { name: 'pap', about: 'The heading the line sits under, as the budget prints it.' },
  { name: 'scope_rule', about: 'Why it counts: pap (a multi-purpose building budget line), title (its title names one), or pap+title.' },
  { name: 'dpwh_office', about: 'The DPWH office that carries the line, as the budget lists it.' },
  { name: 'region', about: 'The region its title or office places it in; blank when none.' },
  { name: 'placed_by', about: 'What placed it: GPS in the title, the barangay, town, city or province it names, the DPWH office, or the region.' },
  { name: 'place', about: 'The place it sits at.' },
  { name: 'place_psgc', about: 'The place’s PSGC code, when it is a named place.' },
  { name: 'longitude', about: 'Where it is drawn: the GPS point, else the place’s centre.' },
  { name: 'latitude', about: 'As longitude.' },
  { name: 'gps_points', about: 'Every GPS point the title prints, longitude,latitude; separated by semicolons.' },
  { name: 'legislative_district', about: 'Today’s legislative district its place lies in, or its office serves alone.' },
  { name: 'legislative_district_id', about: 'The same district’s id on this site.' },
  { name: 'district_from', about: 'How the district was found: title (its place), gps, or deo (the office’s one district).' },
  { name: 'flags', about: 'Notes on the reading, such as text_repaired, gps_not_drawn or office_elsewhere.' },
  { name: 'nep_pdf_page', about: 'The page of the published NEP the line is printed on (2027).' },
  { name: 'house_bill_pdf_page', about: 'The page of the published House bill the line is printed on (2027).' },
  { name: 'gaa_pdf_page', about: 'The page of DBM’s technical GAA for DPWH the line is printed on (2019).' },
];
/** The full CSV's path, versioned by its checksum: the data host caches CSV for hours, so a rebuilt file needs a new URL. */
export const mpbCsvPath = (s: Pick<MpbSummary, 'outputs'>) => `${MPB_CSV_PATH}?v=${s.outputs['lines.csv'].sha256.slice(0, 12)}`;

export const MPB_YEARS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027] as const;
export type MpbYear = (typeof MPB_YEARS)[number];
/** The first budget with a multi-purpose building line (FY2018, the Local Program); FY2015–FY2017 are in by title only. */
export const PAP_RULE_FROM = 2018;
/**
 * FY2027 is shown at one stage at a time; the NEP, the House bill and the Senate committee report are compared, never
 * added. The Senate needs the sidecar applied (`applyMpbSenate`); without it the stage holds no line.
 */
export type Stage2027 = 'house' | 'nep' | 'senate' | 'bicam';

export type MpbLevel = 'gps' | 'barangay' | 'municipality' | 'city' | 'province' | 'deo' | 'region' | 'none';
export type MpbBasis = 'title' | 'gps' | 'deo' | null;
export type MpbRule = 'pap' | 'title' | 'pap+title';
/** `bicam_only`: a line only the bicam report has here (added by the Senate, or new in the report); applyMpbBicam adds them. */
export type MpbClass = 'house_only' | 'nep_only' | 'paired' | 'bicam_only' | null;

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

export interface MpbLinesFile {
  schema: 1;
  built_at: string;
  source_commit: string;
  budgets: Array<{ key: string; fy: number; stage: 'gaa' | 'nep' | 'house' }>;
  levels: MpbLevel[];
  bases: MpbBasis[];
  rules: MpbRule[];
  classes: MpbClass[];
  flag_bits: Record<MpbFlag, number>;
  regions: RegionKey[];
  /** [id, label, region index] */
  districts: Array<[string, string, number]>;
  offices: string[];
  paps: string[];
  place_cols: string[];
  /** [key, level index, label, lng, lat, region index, district indexes] */
  places: Array<[string, number, string, number, number, number, number[]]>;
  cols: string[];
  /** One array per line in `cols` order; trailing nulls are dropped. */
  rows: unknown[][];
}

export type MpbFlag =
  | 'gps_not_drawn' | 'gps_district_differs' | 'office_elsewhere' | 'maguindanao_successor' | 'text_repaired' | 'gps_wider_reader';

export interface MpbBudgetStat {
  key: string;
  fy: number;
  stage: 'gaa' | 'nep' | 'house' | 'senate' | 'bicam';
  lines: number;
  php: number;
  pap_lines: number;
  pap_php: number;
  title_only_lines: number;
  title_only_php: number;
  /** The multi-purpose page's chart for this budget (BIP + SIPAG + Local Program); equals `pap_php`. */
  history_php: number | null;
  /** Where the budget's lines come from (FY2015–FY2018 the GAA history release, FY2019 the technical GAA's text). */
  source: string;
  /** False where the budget has no multi-purpose building line (FY2015–FY2017): lines are in by title only. */
  pap_rule: boolean;
  /** Items named for multi-purpose buildings that the source lists at ₱0 (left out). */
  listed_at_zero: number;
  /** Lines whose code the source splits over more than one office (the largest is shown). */
  multi_office_lines: number;
  levels: Record<MpbLevel, number>;
  with_district: number;
  districts: number;
  flags: Record<MpbFlag, number>;
}

export interface MpbSummary {
  schema: 1;
  built_at: string;
  source: {
    repo: string;
    commit: string;
    files: Record<string, string>;
    methods: Record<string, string>;
  };
  inputs: Record<string, unknown>;
  budgets: MpbBudgetStat[];
  totals: { lines: number; places: number; gps_points: number };
  text_repairs: Record<string, number>;
  gaa_place_status: Record<string, number>;
  checks: Array<{ key: string; ok: boolean; detail: string }>;
  /** SHA-256 and size of each file the build wrote beside this one. */
  outputs: Record<'lines.json' | 'districts.geojson' | 'lines.csv', { sha256: string; bytes: number }>;
}

// ---------------------------------------------------------------------------
// Decoded
// ---------------------------------------------------------------------------

export interface MpbPlace {
  i: number;
  key: string;
  level: MpbLevel;
  label: string;
  lng: number;
  lat: number;
  region: RegionKey | null;
  /** Legislative district indexes (MpbData.districts). */
  districts: number[];
}

export interface MpbDistrict {
  i: number;
  id: string;
  label: string;
  region: RegionKey | null;
}

export interface MpbLine {
  i: number;
  /** `gaa:<fy>:<UACS code>` for the enacted budgets, the comparison row id for FY2027. */
  id: string;
  fy: number;
  /** The UACS code (enacted budgets). */
  code: string | null;
  title: string;
  office: string | null;
  pap: string;
  rule: MpbRule;
  level: MpbLevel;
  /** Index into MpbData.places, or -1. A GPS line keeps the place its title names, for its label. */
  place: number;
  /** Index into MpbData.districts, or -1. */
  district: number;
  basis: MpbBasis;
  region: RegionKey | null;
  flags: number;
  gaa: number | null;
  pts: Array<[number, number]> | null;
  nep: number | null;
  house: number | null;
  cls: MpbClass;
  nepPage: number | null;
  housePage: number | null;
  /** FY2019: the page of DBM's technical GAA for DPWH its code is printed on (GAA_2019_DOCUMENT). */
  gaaPage: number | null;
  /**
   * FY2027 House bill lines, once `applyMpbSenate` has run: the Senate committee report's amount (null when the report
   * cuts the line to zero), its status there and the report's page. Undefined until then, and on every other line.
   */
  senate?: number | null;
  senateStatus?: MpbSenateStatus;
  senatePage?: number | null;
  /**
   * FY2027 lines, once `applyMpbBicam` has run: the bicam report's amount (null when the report has none), its status,
   * the report's page, and (lines only the report has) where the line first appears.
   */
  bicam?: number | null;
  bicamStatus?: MpbBicamStatus;
  bicamPage?: { doc: string; page: number } | null;
  bicamOrigin?: MpbBicamOrigin;
  /** Lower-case title, place and office, for the search box. */
  search: string;
  /** The same-title key (titleKey) with the place, or the office when the title names none. */
  tkey: string;
}

export interface MpbData {
  builtAt: string;
  sourceCommit: string;
  lines: MpbLine[];
  places: MpbPlace[];
  districts: MpbDistrict[];
  districtIndex: Map<string, number>;
  flagBits: Record<MpbFlag, number>;
}

export function decodeMpbLines(f: MpbLinesFile): MpbData {
  const region = (i: number) => (i >= 0 ? f.regions[i] ?? null : null);
  const places: MpbPlace[] = f.places.map(([key, level, label, lng, lat, r, ds], i) => ({
    i, key, level: f.levels[level], label, lng, lat, region: region(r), districts: ds,
  }));
  const districts: MpbDistrict[] = f.districts.map(([id, label, r], i) => ({ i, id, label, region: region(r) }));
  const c = Object.fromEntries(f.cols.map((k, i) => [k, i])) as Record<string, number>;
  const at = (row: unknown[], k: string) => (row.length > c[k] ? row[c[k]] : null);
  const lines: MpbLine[] = f.rows.map((row, i) => {
    const fy = at(row, 'fy') as number;
    const rawId = String(at(row, 'id'));
    const place = (at(row, 'place') as number | null) ?? -1;
    const office = at(row, 'office') as number | null;
    const title = at(row, 'title') as string;
    const officeName = office != null && office >= 0 ? f.offices[office] : null;
    const cls = at(row, 'class') as number | null;
    return {
      i,
      id: fy < 2027 ? `gaa:${fy}:${rawId}` : rawId,
      fy,
      code: fy < 2027 ? rawId : null,
      title,
      office: officeName,
      pap: f.paps[at(row, 'pap') as number],
      rule: f.rules[at(row, 'rule') as number],
      level: f.levels[at(row, 'level') as number],
      place,
      district: (at(row, 'district') as number | null) ?? -1,
      basis: f.bases[(at(row, 'basis') as number | null) ?? 0],
      region: region((at(row, 'region') as number | null) ?? -1),
      flags: (at(row, 'flags') as number | null) ?? 0,
      gaa: at(row, 'gaa_php') as number | null,
      pts: (at(row, 'pts') as Array<[number, number]> | null) ?? null,
      nep: at(row, 'nep_php') as number | null,
      house: at(row, 'house_php') as number | null,
      cls: cls == null ? null : f.classes[cls],
      nepPage: at(row, 'nep_page') as number | null,
      housePage: at(row, 'house_page') as number | null,
      gaaPage: at(row, 'gaa_page') as number | null,
      search: `${title} ${place >= 0 ? f.places[place][2] : ''} ${officeName ?? ''}`.toLowerCase(),
      tkey: `${titleKey(title)}|${place >= 0 ? `p${place}` : `o${officeName ?? ''}`}`,
    };
  });
  return {
    builtAt: f.built_at,
    sourceCommit: f.source_commit,
    lines,
    places,
    districts,
    districtIndex: new Map(districts.map((d) => [d.id, d.i])),
    flagBits: f.flag_bits,
  };
}

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

export interface MpbSelection {
  years: ReadonlySet<number>;
  stage: Stage2027;
}

/** The line's amount in its year: the enacted amount, or the chosen FY2027 stage's (null when not in it). */
export function lineAmount(l: MpbLine, stage: Stage2027): number | null {
  if (l.fy < 2027) return l.gaa;
  return stage === 'house' ? l.house : stage === 'senate' ? l.senate ?? null : stage === 'bicam' ? l.bicam ?? null : l.nep;
}

export const inSelection = (l: MpbLine, s: MpbSelection) => s.years.has(l.fy) && lineAmount(l, s.stage) != null;

/** The year bar for FY2027 at the chosen stage, the enacted budget otherwise. */
export function budgetKey(fy: number, stage: Stage2027): string {
  return fy < 2027 ? `gaa-${fy}` : `${stage}-2027`;
}

/**
 * The same-title key: a title with case, accents, punctuation, "multi-purpose"/"MPB"/"Bldg."/"Brgy." spellings,
 * phase numbers and printed GPS set aside, so "Construction of Multi-Purpose Building (Phase I), Brgy. Batasan Hills"
 * and "Construction of Multipurpose Building, Barangay Batasan Hills" match. Words that change the work (construction,
 * completion, repair) stay: those lines meet in the same barangay instead.
 */
export function titleKey(title: string): string {
  let t = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  t = t.replace(/\(?\s*-?\d{1,3}\.\d{3,}\s*[°˚º]?\s*[nsew]?\s*[,;/ ]\s*-?\d{1,3}\.\d{3,}\s*[°˚º]?\s*[nsew]?\s*\)?/g, ' ');
  t = t.replace(/\bmulti\s*-?\s*purpose\b|\bmultipurpose\b/g, 'multipurpose');
  t = t.replace(/\bmpb\b/g, 'multipurpose building');
  t = t.replace(/\bbldg\b/g, 'building');
  t = t.replace(/\b(?:brgy|bgy)\b/g, 'barangay');
  t = t.replace(/\bphase\s*(?:[ivx]+|\d+)\b/g, ' ');
  return t.replace(/[^a-z0-9]+/g, ' ').trim();
}

/** '' every line; 'title' the same title at the same place more than once; 'barangay' a barangay with more than one line. */
export type RepeatMode = '' | 'title' | 'barangay';

export interface MpbGroup {
  kind: Exclude<RepeatMode, ''>;
  key: string;
  lines: MpbLine[];
  /** Budgets (years) the group has lines in, ascending. */
  years: number[];
  php: number;
  /** The place the lines share (the barangay, or the title's place), or -1. */
  place: number;
}

const barangayOf = (data: MpbData, l: MpbLine) => (l.place >= 0 && data.places[l.place].level === 'barangay' ? l.place : -1);

/**
 * Repeats among a set of lines: the same title at the same place more than once, or more than one line in a barangay
 * (only lines whose title names a barangay). Amounts add across years; FY2027 counts at the chosen stage only.
 * Sorted by budgets, then lines, then pesos.
 */
export function repeatGroups(data: MpbData, lines: readonly MpbLine[], stage: Stage2027, kind: Exclude<RepeatMode, ''>): MpbGroup[] {
  const by = new Map<string, MpbLine[]>();
  for (const l of lines) {
    const k = kind === 'title' ? l.tkey : String(barangayOf(data, l));
    if (k === '-1') continue;
    const g = by.get(k);
    if (g) g.push(l); else by.set(k, [l]);
  }
  const out: MpbGroup[] = [];
  for (const [key, ls] of by) {
    if (ls.length < 2) continue;
    ls.sort((a, b) => a.fy - b.fy || a.i - b.i);
    out.push({
      kind, key, lines: ls,
      years: [...new Set(ls.map((l) => l.fy))],
      php: ls.reduce((a, l) => a + (lineAmount(l, stage) ?? 0), 0),
      place: kind === 'barangay' ? Number(key) : ls[ls.length - 1].place,
    });
  }
  return out.sort((a, b) => b.years.length - a.years.length || b.lines.length - a.lines.length || b.php - a.php);
}

/** Only the lines in a repeat group of that kind. */
export function onlyRepeats(data: MpbData, lines: readonly MpbLine[], stage: Stage2027, kind: Exclude<RepeatMode, ''>): MpbLine[] {
  const keep = new Set(repeatGroups(data, lines, stage, kind).flatMap((g) => g.lines.map((l) => l.i)));
  return lines.filter((l) => keep.has(l.i));
}

export interface MpbFilters {
  q: string;
  region: RegionKey | '';
  /** 'exact' = GPS, 'place' = barangay to province, 'office' = office area or region, 'none'. */
  placed: '' | 'exact' | 'place' | 'office' | 'none';
  rule: '' | 'pap' | 'title';
  /** District index, or -1. */
  district: number;
  /** Place index, or -1. */
  place: number;
  /** Repeats only (applied after the other filters, over the lines they select). */
  repeat: RepeatMode;
}
export const NO_FILTERS: MpbFilters = { q: '', region: '', placed: '', rule: '', district: -1, place: -1, repeat: '' };

export const PLACED_GROUP: Record<MpbLevel, MpbFilters['placed']> = {
  gps: 'exact', barangay: 'place', municipality: 'place', city: 'place', province: 'place', deo: 'office', region: 'office', none: 'none',
};

export function filterLines(data: MpbData, s: MpbSelection, f: MpbFilters): MpbLine[] {
  const q = f.q.trim().toLowerCase();
  const words = q ? q.split(/\s+/) : [];
  return data.lines.filter((l) => {
    if (!inSelection(l, s)) return false;
    if (f.region && l.region !== f.region) return false;
    if (f.placed && PLACED_GROUP[l.level] !== f.placed) return false;
    if (f.rule === 'pap' && l.rule === 'title') return false;
    if (f.rule === 'title' && l.rule !== 'title') return false;
    if (f.district >= 0 && l.district !== f.district) return false;
    if (f.place >= 0 && l.place !== f.place) return false;
    return words.every((w) => l.search.includes(w));
  });
}

export type MpbSort = 'year' | 'amount' | 'title';
export function sortLines(lines: MpbLine[], sort: MpbSort, stage: Stage2027): MpbLine[] {
  const amt = (l: MpbLine) => lineAmount(l, stage) ?? 0;
  const out = [...lines];
  if (sort === 'amount') out.sort((a, b) => amt(b) - amt(a) || b.fy - a.fy || a.i - b.i);
  else if (sort === 'title') out.sort((a, b) => a.title.localeCompare(b.title) || b.fy - a.fy);
  else out.sort((a, b) => b.fy - a.fy || amt(b) - amt(a) || a.i - b.i);
  return out;
}

// ---------------------------------------------------------------------------
// Map features
// ---------------------------------------------------------------------------

export type MarkKind = 'gps' | 'place' | 'area';
export interface MarkProps {
  kind: MarkKind;
  /** Lines this mark stands for (a line with several GPS points counts once, at its first point). */
  lines: number;
  php: number;
  /** Place index (place and area marks), or -1. */
  place: number;
  /** Line index (GPS marks), or -1. */
  line: number;
  level: MpbLevel;
}
export interface MarkFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: MarkProps;
}

/**
 * The map's marks for a set of lines: a dot per GPS point; one ring per place a title names (barangay, town,
 * city, province), sized by its lines; one badge per office area or region. Lines placed nowhere are left out.
 */
export function mapMarks(data: MpbData, lines: readonly MpbLine[], stage: Stage2027): MarkFeature[] {
  const out: MarkFeature[] = [];
  const byPlace = new Map<number, { lines: number; php: number }>();
  for (const l of lines) {
    const php = lineAmount(l, stage) ?? 0;
    if (l.level === 'gps' && l.pts) {
      l.pts.forEach(([lng, lat], k) => out.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: { kind: 'gps', lines: k === 0 ? 1 : 0, php: k === 0 ? php : 0, place: l.place, line: l.i, level: 'gps' },
      }));
    } else if (l.level !== 'none' && l.place >= 0) {
      const a = byPlace.get(l.place) ?? { lines: 0, php: 0 };
      a.lines += 1;
      a.php += php;
      byPlace.set(l.place, a);
    }
  }
  for (const [i, a] of byPlace) {
    const p = data.places[i];
    out.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      properties: { kind: p.level === 'deo' || p.level === 'region' ? 'area' : 'place', lines: a.lines, php: a.php, place: i, line: -1, level: p.level },
    });
  }
  return out;
}

/** Pesos per legislative district for a set of lines (lines with no district are left out). */
export function districtTotals(data: MpbData, lines: readonly MpbLine[], stage: Stage2027): Float64Array {
  const t = new Float64Array(data.districts.length);
  for (const l of lines) if (l.district >= 0) t[l.district] += lineAmount(l, stage) ?? 0;
  return t;
}

/**
 * Five classes for the district shading, at quantiles of the districts that have any amount (0 = none). The
 * breaks are rounded to two significant figures so the key reads cleanly.
 */
export function shadeBreaks(totals: Float64Array): number[] {
  const vals = [...totals].filter((v) => v > 0).sort((a, b) => a - b);
  if (!vals.length) return [];
  const round2 = (v: number) => {
    const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1);
    return Math.round(v / p) * p;
  };
  const qs = [0.2, 0.4, 0.6, 0.8].map((q) => round2(vals[Math.min(vals.length - 1, Math.floor(q * vals.length))]));
  return [...new Set(qs)].sort((a, b) => a - b);
}
export const shadeClass = (v: number, breaks: readonly number[]) => (v <= 0 ? 0 : 1 + breaks.filter((b) => v >= b).length);

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

export const LEVEL_LABELS: Record<MpbLevel, string> = {
  gps: 'GPS published in the title',
  barangay: 'Barangay named in the title',
  municipality: 'Town named in the title',
  city: 'City named in the title',
  province: 'Province named in the title',
  deo: 'Area of its DPWH office',
  region: 'Its region',
  none: 'Not on the map',
};
export const LEVEL_SHORT: Record<MpbLevel, string> = {
  gps: 'GPS', barangay: 'Barangay', municipality: 'Town', city: 'City', province: 'Province', deo: 'Office area', region: 'Region', none: 'Not mapped',
};
export const REPEAT_LABELS: Record<Exclude<RepeatMode, ''>, string> = {
  title: 'Same title, same place, more than once',
  barangay: 'Barangays with more than one line',
};
export const PLACED_LABELS: Record<Exclude<MpbFilters['placed'], ''>, string> = {
  exact: 'GPS in the title',
  place: 'Place named in the title',
  office: 'Office area or region only',
  none: 'Not on the map',
};

export const FLAG_TEXT: Record<MpbFlag, string> = {
  gps_not_drawn: 'A GPS pair in the title lies outside the country or out at sea, so it is not drawn.',
  gps_district_differs: 'The GPS point lies in another legislative district than the place the title names.',
  office_elsewhere: 'The place in the title lies outside the area of the DPWH office that holds the line.',
  maguindanao_successor: '“Maguindanao” read as the province that holds the town today (Maguindanao del Norte or del Sur).',
  text_repaired: 'Garbled characters in the published text were repaired (for example “Las Pi±as” to “Las Piñas”).',
  gps_wider_reader: 'The GPS pair uses a space, slash, N/E letters or ˚; we read it as published.',
};

export function lineFlags(l: MpbLine, bits: Record<MpbFlag, number>): MpbFlag[] {
  return (Object.keys(bits) as MpbFlag[]).filter((k) => l.flags & bits[k]);
}

/** "DPWH Cebu 3rd DEO", "DPWH Central Office", "DPWH Regional Office IX". */
export function officeShort(name: string | null): string | null {
  if (!name) return null;
  const s = name
    .replace(/\s*-\s*Proper$/i, '')
    .replace(/Sub-District Engineering Office/i, 'Sub-DEO')
    .replace(/District Engineering Office/i, 'DEO');
  return /^DPWH\b/.test(s) ? s : `DPWH ${s}`;
}

export const CLASS_LABELS: Record<Exclude<MpbClass, null>, string> = {
  house_only: 'In the House bill only',
  nep_only: 'In the NEP only',
  paired: 'In the NEP and the House bill',
  bicam_only: 'Not in the House bill: added by the Senate or in the bicam report',
};

/** The record page of a FY2027 line (its NEP and House bill pages, with the PDFs). */
/** DBM's technical GAA for DPWH, FY2019: the map reads its text (the build's TEXT_2019); a FY2019 line links to its page. */
export const GAA_2019_DOCUMENT = 'https://www.dbm.gov.ph/wp-content/uploads/GAA/GAA2019/TechGAA2019/DPWH/A.pdf';
/** The department as the GAA records print it (the records page's department filter). */
const GAA_RECORDS_DPWH = 'Department of Public Works and Highways (DPWH)';

/** Where a line is printed: a page on this site (`external` false) or DBM's own document. */
export interface LineSource { href: string; external: boolean; label: string }

/**
 * Where a line is printed, so a reader can check that it exists (Jason, 2026-11-06: "link them as well to prove that
 * they exist"). Each budget's line links to its source as the site holds it:
 *   - 2027: its row in the bicam report's DPWH list, with its NEP, House bill, Senate and bicam amounts and pages (Jason,
 *     2026-12-28: "The DPWH projects need to point to the bicam dpwh"). Every NEP and House bill DPWH project is a row of
 *     that list, so a line the bicam left out opens there too, marked as left out;
 *   - FY2020–FY2026: the project in the GAA browser (DBM's GAA extract; every map line is under the Office of the
 *     Secretary, agency 001, and verify:hgab checks each code is there);
 *   - FY2015–FY2018: its record in the GAA records, found by its code (DBM's spreadsheet, the file named);
 *   - FY2019: its page of DBM's technical GAA (the build checks the code is printed on it).
 */
export function lineSource(l: Pick<MpbLine, 'fy' | 'id' | 'code' | 'gaaPage'> & Partial<Pick<MpbLine, 'cls'>>): LineSource | null {
  // Its row in the bicam's DPWH browser (src/lib/bicam-programs.ts bicamItemPath; no import: that module loads the bicam's).
  if (l.fy === 2027 || l.cls === 'bicam_only') {
    return {
      href: `/bicam/2027/d/department-of-public-works-and-highways?item=${encodeURIComponent(`dpwh:${l.id}`)}`, external: false,
      label: 'Its row in the bicam report’s DPWH list: its NEP, House bill, Senate and bicam amounts and pages',
    };
  }
  if (!l.code) return null;
  // The id as the browser keys it (a few codes carry the extract's trailing spaces, so it is encoded).
  if (l.fy >= 2020) return { href: `/gaa/${l.fy}/18/18-001/${encodeURIComponent(`18-001-${l.code}`)}`, external: false, label: `The project in the FY${l.fy} GAA browser` };
  if (l.fy === 2019) {
    return l.gaaPage
      ? { href: `${GAA_2019_DOCUMENT}#page=${l.gaaPage}`, external: true, label: `Page ${l.gaaPage} of DBM’s FY2019 GAA for DPWH` }
      : null;
  }
  const q = new URLSearchParams({ scope: 'current_new_appropriations', view: 'records', department: GAA_RECORDS_DPWH, q: l.code });
  return { href: `/gaa/${l.fy}/records?${q}`, external: false, label: `Its record in the FY${l.fy} GAA records` };
}

// ---------------------------------------------------------------------------
// CSV of the lines on screen
// ---------------------------------------------------------------------------

const cell = (v: unknown): string => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const MPB_CSV_COLUMNS = [
  'fiscal_year', 'line_id', 'title', 'gaa_php', 'nep_php', 'house_bill_php', 'senate_php', 'senate_status', 'bicam_php', 'bicam_status',
  'fy2027_comparison', 'uacs_code', 'pap',
  'scope_rule', 'dpwh_office', 'region', 'placed_by', 'place', 'longitude', 'latitude', 'gps_points',
  'legislative_district', 'legislative_district_id', 'district_from', 'flags',
  'same_title_lines', 'same_barangay_lines', 'same_title_key',
] as const;

/**
 * The lines as CSV (UTF-8, BOM added by the caller's Blob): integer pesos, empty = none, never 0. `extra` appends
 * columns after the standard ones (the page adds each line's matched DPWH contract).
 */
export function linesCsv(
  data: MpbData, lines: readonly MpbLine[], extra?: { columns: readonly string[]; cells: (l: MpbLine) => unknown[] },
): string {
  // Group sizes among the lines being written, so a spreadsheet can sort and group the repeats.
  const tCount = new Map<string, number>();
  const bCount = new Map<number, number>();
  for (const l of lines) {
    tCount.set(l.tkey, (tCount.get(l.tkey) ?? 0) + 1);
    const b = barangayOf(data, l);
    if (b >= 0) bCount.set(b, (bCount.get(b) ?? 0) + 1);
  }
  const rows = lines.map((l) => {
    const p = l.place >= 0 ? data.places[l.place] : null;
    const d = l.district >= 0 ? data.districts[l.district] : null;
    const at = l.pts?.[0] ?? (p && l.level !== 'none' ? [p.lng, p.lat] : null);
    return [
      l.fy, l.id, l.title, l.gaa, l.nep, l.house, l.senate ?? null, l.senateStatus ?? null, l.bicam ?? null, l.bicamStatus ?? null,
      l.cls === 'house_only' ? 'house_bill_only' : l.cls === 'nep_only' ? 'nep_only' : l.cls === 'paired' ? 'in_both' : l.cls === 'bicam_only' ? 'bicam_only' : null,
      l.code, l.pap, l.rule, l.office, l.region, LEVEL_LABELS[l.level], p?.label ?? null, at?.[0] ?? null, at?.[1] ?? null,
      l.pts ? l.pts.map(([a, b]) => `${a},${b}`).join(';') : null,
      d?.label ?? null, d?.id ?? null, l.basis, lineFlags(l, data.flagBits).join(';') || null,
      tCount.get(l.tkey) ?? 1, barangayOf(data, l) >= 0 ? bCount.get(barangayOf(data, l)) ?? 1 : null, l.tkey,
      ...(extra ? extra.cells(l) : []),
    ].map(cell).join(',');
  });
  return [[...MPB_CSV_COLUMNS, ...(extra?.columns ?? [])].join(','), ...rows].join('\n') + '\n';
}
