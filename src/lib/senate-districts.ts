/**
 * The Senate's district pages, one Senate version at a time (`/senate/2027/districts/<version slug>`,
 * `/senate/2027/districts/<version slug>/<district id>`; src/lib/senate-versions.ts). Jason (2026-11-23): "Next is do
 * the district, similar to HGAB's district pages."
 *
 * The pages read the House bill's district index (`hgab/2027/districts.json`: districts, offices, tiers,
 * representatives) beside the version's Senate layer `senate/2027/<version key>/districts.json`
 * (scripts/senate-cr/build_districts.py): each DPWH office's House bill and Senate amounts, the version's status for its
 * projects (from the second reading on, with the projects the Senate inserts), the House insertions it cuts and keeps,
 * its largest cuts, the money on no district card, each region, and the projects placed in each legislative district.
 * Office figures follow the House pages' rules (DEO lens; an office that serves several districts is shown whole, never
 * split; office-change and no-office lines held out). The old unversioned `senate/2027/districts.json` is the committee
 * report's, kept for the live site; nothing here reads it. Pure.
 */
import { createContext, useContext } from 'react';
import { dataUrl } from './data-url';
import { cached, getJson, loadHgabDistricts, type HgabDistrictIndex } from './hgab';
import { SENATE_BASE, SENATE_ROOT } from './senate';
import { SENATE_CURRENT, senateVersionPath, type SenateVersion, type SenateVersionKey } from './senate-versions';

/** The districts index with no version: it opens the newest (the sub-nav links here). */
export const SENATE_DISTRICTS_ROOT = `${SENATE_ROOT}/districts`;
/** One version's Senate layer: R2 `senate/2027/<key>/districts.json`. */
export const senateDistrictsDataPath = (v: SenateVersion) => `${SENATE_BASE}/${v.key}/districts.json`;
/** A version's districts index, `/senate/2027/districts/<slug>`; with no version, `/senate/2027/districts`. */
export const senateDistrictsRoot = (v?: SenateVersion | null) => (v ? senateVersionPath('districts', v) : SENATE_DISTRICTS_ROOT);
/** A district's page in a version (the newest unless given): `/senate/2027/districts/<slug>/<encoded id>`. */
export const senateDistrictPath = (id: string, v: SenateVersion = SENATE_CURRENT) => senateVersionPath('districts', v, encodeURIComponent(id));

/** The views of the districts index, as the House bill's: overview, every district's offices, projects placed. */
export const SENATE_DISTRICT_VIEWS = [
  { key: 'overview', label: 'Overview' },
  { key: 'list', label: 'District Engineering Offices' },
  { key: 'list-legislative', label: 'Legislative Districts' },
] as const;
export type SenateDistrictView = (typeof SENATE_DISTRICT_VIEWS)[number]['key'];
/** A view of a version's index; with no version, of `/senate/2027/districts` (the sub-nav's, which opens the newest). */
export const senateDistrictsHref = (view: SenateDistrictView = 'overview', v?: SenateVersion | null) => {
  const root = senateDistrictsRoot(v);
  return view === 'overview' ? root : `${root}?view=${view}`;
};

/** A version in a heading or a table column: "Senate committee report", "Senate 2nd reading". */
export const versionHeading = (v: SenateVersion) => `Senate ${v.short[0].toLowerCase()}${v.short.slice(1)}`;
/** A version opening a sentence: "The Senate committee report", "The Senate version on second reading". */
export const versionNameCap = (v: SenateVersion) => `${v.name[0].toUpperCase()}${v.name.slice(1)}`;

/** The annex that lists a version's DPWH projects (scripts/senate-cr/versions.py `docs`, role `dpwh`). */
const DPWH_ANNEX: Partial<Record<SenateVersionKey, string>> = { cr: 'Annex A-4', r2: 'Annex A-5', r3: 'Annex A-5' };
export const dpwhAnnex = (v: SenateVersion) => DPWH_ANNEX[v.key] ?? 'its DPWH annex';
/** The document the district figures come from, for source lines (versions.py `title`). */
const DPWH_SOURCE: Partial<Record<SenateVersionKey, string>> = {
  cr: 'the Senate committee report on House Bill 10858',
  r2: 'the Senate committee report (including amendments) on House Bill 10858, for third reading',
  r3: 'the Senate committee report (including amendments) on House Bill 10858, approved on third reading',
};
export const versionSource = (v: SenateVersion) => `${DPWH_SOURCE[v.key] ?? `${v.name} of House Bill 10858`} (${dpwhAnnex(v)})`;
/** A page footer's sources: the version's document and the House bill, then the page's `rest`. */
export const senateDistrictSources = (v: SenateVersion, rest: string) =>
  `SOURCES: ${versionSource(v).replace(/^the /, '').toUpperCase()}; HOUSE BILL 10858, THIRD READING; ${rest}`;

/**
 * What a version does with an office's projects. `added` and `restored` (second reading on) are projects the House bill
 * doesn't have: the Senate's own, and NEP lines the House left out that the Senate puts back. Pages show them only when
 * a version has any, so the committee report's look as before.
 */
export const SENATE_OFFICE_STATUSES = ['unchanged', 'renamed', 'cut', 'reduced', 'raised', 'added', 'restored'] as const;
export type SenateOfficeStatus = (typeof SENATE_OFFICE_STATUSES)[number];
/** The statuses of projects the House bill doesn't have (₱0 there). */
export const SENATE_ONLY_STATUSES: readonly SenateOfficeStatus[] = ['added', 'restored'];
export const SENATE_STATUS_WORDS: Record<SenateOfficeStatus, { label: string; plain: (v: SenateVersion) => string }> = {
  unchanged: { label: 'Unchanged', plain: (v) => `not changed in ${v.name}, so its House bill title and amount stand` },
  renamed: { label: 'Wording edited (same amount)', plain: (v) => `same amount; ${v.name} adds stations, coordinates or a corrected name` },
  raised: { label: 'Raised', plain: (v) => `${v.name} gives it more` },
  reduced: { label: 'Reduced', plain: (v) => `${v.name} gives it less` },
  cut: { label: 'Cut to ₱0', plain: (v) => `${v.name} removes it` },
  added: { label: 'Inserted by the Senate', plain: (v) => `not in the House bill; ${v.name} adds it` },
  restored: { label: 'Restored from the NEP', plain: (v) => `in the NEP but not in the House bill; ${v.name} puts it back` },
};

export interface SenateTally { rows: number; house_php: number; senate_php: number }
export interface SenateOffice extends SenateTally {
  /** Rows and pesos include the projects the Senate adds (`added`, `restored`: ₱0 in the House bill). */
  status: Record<SenateOfficeStatus, SenateTally>;
  /** The House insertions (no matching NEP line): cut (at House bill amounts) and kept (at the version's). */
  inserted: { rows: number; house_php: number; cut_rows: number; cut_php: number; kept_rows: number; kept_php: number };
  /** Its largest projects the version cuts: [House bill row id, title, House bill amount]. */
  top_cut: Array<[string, string, number]>;
}
export interface SenatePlaced { rows: number; house_php: number; senate_php: number; cut_rows: number; cut_php: number }

export interface SenateDistrictsFile {
  schema: 1;
  built_at: string;
  source_commit: string | null;
  /** The House district index this was built against. */
  house_districts_built_at: string;
  statuses: SenateOfficeStatus[];
  /** By the House index's office id. */
  offices: Record<string, SenateOffice>;
  /** Every office together: the money on district cards. */
  deo: SenateTally;
  /** The money on no district card, as the House index splits it. */
  residual: Record<'central_office' | 'regional_offices' | 'unmatched' | 'office_change' | 'no_office', SenateTally>;
  unmatched_labels: string[];
  /** The DPWH program: offices plus the money on no card. */
  total: SenateTally;
  regions: Record<string, { offices: number; districts: number; rows: number; house_php: number; senate_php: number; cut_rows: number; cut_php: number }>;
  /** Projects placed in each legislative district (locations.json): House bill projects only. */
  placed: Record<string, SenatePlaced>;
  checks: string[];
}

export interface SenateDistrictsData { house: HgabDistrictIndex; senate: SenateDistrictsFile; version: SenateVersion }

/** One version's districts: the House index beside the version's Senate layer (cached per version). */
export function loadSenateDistricts(v: SenateVersion): Promise<SenateDistrictsData> {
  return cached(`senate-districts:${v.key}`, async () => {
    const [house, senate] = await Promise.all([
      loadHgabDistricts(),
      getJson<SenateDistrictsFile>(dataUrl(senateDistrictsDataPath(v)), `Failed to load ${v.name} by district`),
    ]);
    return { house, senate, version: v };
  });
}

const NO_TALLY: SenateTally = { rows: 0, house_php: 0, senate_php: 0 };
/** An office's figures for one status (zero when the version's file has none). */
export const officeStatus = (o: SenateOffice, s: SenateOfficeStatus): SenateTally => o.status[s] ?? NO_TALLY;
const plus = (a: SenateTally, b: SenateTally): SenateTally => ({ rows: a.rows + b.rows, house_php: a.house_php + b.house_php, senate_php: a.senate_php + b.senate_php });
/** The projects the Senate adds to an office (inserted, or restored from the NEP): none in the House bill. */
export const senateOnly = (o: SenateOffice): SenateTally => SENATE_ONLY_STATUSES.map((s) => officeStatus(o, s)).reduce(plus, NO_TALLY);
/** An office's House bill projects: its rows, less the ones the Senate adds. */
export const houseRows = (o: SenateOffice) => o.rows - senateOnly(o).rows;
/** The projects the Senate adds on district cards: every office's. */
export const senateOnlyOnCards = (d: SenateDistrictsFile): SenateTally => Object.values(d.offices).map(senateOnly).reduce(plus, NO_TALLY);

/** A district's offices with their Senate figures (an office may serve several districts; it is never split). */
export function districtOffices(d: SenateDistrictsData, officeIds: readonly string[]) {
  return officeIds.map((id) => ({ id, house: d.house.offices[id], senate: d.senate.offices[id] })).filter((x) => x.house && x.senate);
}

/** Several offices' Senate figures added up (a district with more than one office); `house_rows` leaves out what the Senate adds. */
export function sumOffices(offices: ReadonlyArray<{ senate: SenateOffice }>) {
  return offices.reduce((a, { senate: o }) => ({
    rows: a.rows + o.rows, house_rows: a.house_rows + houseRows(o), house_php: a.house_php + o.house_php, senate_php: a.senate_php + o.senate_php,
    cut_rows: a.cut_rows + o.status.cut.rows, cut_php: a.cut_php + o.status.cut.house_php,
    added_rows: a.added_rows + senateOnly(o).rows, added_php: a.added_php + senateOnly(o).senate_php,
  }), { rows: 0, house_rows: 0, house_php: 0, senate_php: 0, cut_rows: 0, cut_php: 0, added_rows: 0, added_php: 0 });
}

/** The offices' House bill and Senate figures added up, by House index office id; null when none has a Senate figure. */
export function sumOfficeIds(d: SenateDistrictsFile, ids: readonly string[]): SenateTally | null {
  const offices = [...new Set(ids)].map((id) => d.offices[id]).filter(Boolean);
  if (!offices.length) return null;
  return offices.reduce<SenateTally>((a, o) => ({ rows: a.rows + o.rows, house_php: a.house_php + o.house_php, senate_php: a.senate_php + o.senate_php }),
    { rows: 0, house_php: 0, senate_php: 0 });
}

/** The version's data for the House district cards drawn on the Senate pages (src/components/SenateDistrictBits.tsx). */
export const SenateDistrictsContext = createContext<SenateDistrictsData | null>(null);
export function useSenateDistricts(): SenateDistrictsData | null {
  return useContext(SenateDistrictsContext);
}
