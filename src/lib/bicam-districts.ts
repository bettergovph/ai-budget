/**
 * The bicam's district pages (`/bicam/2027/districts`, `/bicam/2027/districts/<district id>`). Jason, 2026-12-23: "Let's
 * add the districts pages", after the Senate's (src/lib/senate-districts.ts).
 *
 * The pages read the House bill's district index (`hgab/2027/districts.json`: districts, offices, tiers, representatives)
 * beside the bicam layer `bicam/2027/districts.json` (scripts/bicam/build_districts.py): each DPWH office's House bill,
 * Senate and bicam amounts, what the bicam report does with its projects against the House bill (unchanged, restored
 * from House, raised, reduced, left out, removed in the bicam) and the projects it has that the House bill doesn't (the
 * Senate's it keeps, its own, NEP projects it restores), the House insertions it keeps, its largest projects restored,
 * left out, removed and new, the budget on
 * no district card, each region, and the projects placed in each legislative district. Office figures follow the House
 * pages' rules (DEO lens; an office that serves several districts is shown whole, never split; office-change and
 * no-office lines held out). Pure.
 */
import { createContext, useContext } from 'react';
import { dataUrl } from './data-url';
import { cached, getJson, loadHgabDistricts, type HgabDistrictIndex, type OfficeHistory } from './hgab';
import { BICAM_DISTRICTS_ROOT, bicamDistrictsHref } from './bicam-section';
import { bicamProgramList } from './bicam-programs';

export { BICAM_DISTRICTS_ROOT, BICAM_DISTRICT_VIEWS, bicamDistrictsHref, type BicamDistrictView } from './bicam-section';
export const BICAM_DISTRICTS_DATA = 'bicam/2027/districts.json';
/** A district's page: `/bicam/2027/districts/<encoded id>`. */
export const bicamDistrictPath = (id: string) => `${BICAM_DISTRICTS_ROOT}/${encodeURIComponent(id)}`;
/** The projects placed in each district, opened at a district's anchor. */
export const bicamPlacedHref = (anchor?: string) => `${bicamDistrictsHref('list-legislative')}${anchor ? `#${anchor}` : ''}`;

/** The 2027 House bill label an office's bicam projects carry (the project list's office filter). */
const officeLabel = (o: OfficeHistory) => o.years.find((y) => y.fy === 2027 && y.stage === 'hgab3')?.matched_label ?? o.name;
/** Every project of an office in the bicam's DPWH project list. */
export const officeProjectsHref = (o: OfficeHistory) => bicamProgramList('dpwh', 'office', officeLabel(o));

/** The document the figures come from, for source lines. */
export const BICAM_DPWH_SOURCE = 'the bicameral conference committee report on House Bill 10858 (Annex A-5, DPWH)';
/** A page footer's sources: the bicam report, the Senate's version and the House bill, then the page's `rest`. */
export const bicamDistrictSources = (rest: string) =>
  `SOURCES: BICAMERAL CONFERENCE COMMITTEE REPORT ON HOUSE BILL 10858 (ANNEX A-5); SENATE VERSION, THIRD READING; HOUSE BILL 10858, THIRD READING; ${rest}`;

/**
 * What the bicam report does with an office's projects, against the House bill. The last four are projects the House
 * bill doesn't have: the Senate's insertions the report keeps, the report's own, NEP projects it restores, and the
 * Senate's insertions it drops (in neither the House bill nor the report). Jason, 2026-12-24: "put back" is "restored
 * from House" when the House bill had it, and left out is "cut by Senate from House, not restored in Bicam"; a House bill
 * project the Senate kept and the bicam removes is `bicam_removed` (files built before 2026-12-24 evening count it as
 * left out and have no `bicam_removed`).
 */
export const BICAM_OFFICE_STATUSES = [
  'unchanged', 'put_back', 'raised', 'reduced', 'left_out', 'bicam_removed', 'senate_kept', 'report_only', 'nep_put_back', 'senate_dropped',
] as const;
export type BicamOfficeStatus = (typeof BICAM_OFFICE_STATUSES)[number];
/** The statuses of projects the House bill doesn't have (₱0 there). */
export const BICAM_ONLY_STATUSES: readonly BicamOfficeStatus[] = ['senate_kept', 'report_only', 'nep_put_back', 'senate_dropped'];
/** The projects the bicam report has that the House bill doesn't (the "Not in House bill" column). */
export const BICAM_ADDED_STATUSES = ['senate_kept', 'report_only', 'nep_put_back'] as const;
/** Projects with no amount in the bicam report. */
export const NOT_IN_BICAM: readonly BicamOfficeStatus[] = ['left_out', 'bicam_removed', 'senate_dropped'];
export const BICAM_STATUS_WORDS: Record<BicamOfficeStatus, { label: string; plain: string }> = {
  unchanged: { label: 'Unchanged', plain: 'the same amount as in the House bill' },
  put_back: { label: 'Restored from House', plain: 'the Senate removed it; the bicam report restores it' },
  raised: { label: 'Raised', plain: 'more than in the House bill' },
  reduced: { label: 'Reduced', plain: 'less than in the House bill' },
  left_out: { label: 'Left out', plain: 'the Senate removed it; the bicam report does not restore it' },
  bicam_removed: { label: 'Removed in the bicam', plain: 'the Senate kept it; the bicam report removes it' },
  senate_kept: { label: 'Senate-added, kept', plain: 'not in the House bill; the Senate added it and the bicam report keeps it' },
  report_only: { label: 'New in the bicam', plain: 'in neither the House bill nor the Senate’s version' },
  nep_put_back: { label: 'Restored from NEP', plain: 'in the NEP only; the bicam report restores it' },
  senate_dropped: { label: 'Senate-added, dropped', plain: 'the Senate added it; the bicam report drops it' },
};

export interface BicamTally { rows: number; house_php: number; senate_php: number; bicam_php: number }

/**
 * Each status's colour on cards and bars, in the House panel's colours (hgab.css `.is-…`): left out and removed in the
 * bicam read as a deletion, a reduction as a decrease; restored from House in the Senate pages' "restored" teal; the Senate's insertions kept in its blue
 * (senate-districts.css); the bicam's own projects and NEP projects it restores in violet (bicam-districts.css).
 */
export const BICAM_STATUS_GROUP: Record<BicamOfficeStatus, string> = {
  put_back: 'senate_restored', left_out: 'nep_only', bicam_removed: 'nep_only', reduced: 'decreased', raised: 'increased', senate_kept: 'senate_added',
  report_only: 'bicam_new', nep_put_back: 'bicam_new', unchanged: 'unchanged', senate_dropped: 'nep_only',
};
/** The order statuses show on a card: what moved first, unchanged last (the Senate's dropped insertions are in neither). */
export const CARD_STATUSES: readonly BicamOfficeStatus[] = ['put_back', 'left_out', 'bicam_removed', 'reduced', 'raised', 'senate_kept', 'report_only', 'nep_put_back', 'unchanged'];
/** A card table's row (BicamDistrictBits StatusTable). */
export interface StatusRow { key: BicamOfficeStatus; group: string; label: string; sub: string; t: BicamTally }
export const statusRows = (get: (s: BicamOfficeStatus) => BicamTally | undefined, statuses: readonly BicamOfficeStatus[] = CARD_STATUSES): StatusRow[] =>
  statuses.map((s) => ({
    key: s, group: BICAM_STATUS_GROUP[s], label: BICAM_STATUS_WORDS[s].label, sub: BICAM_STATUS_WORDS[s].plain,
    t: get(s) ?? { rows: 0, house_php: 0, senate_php: 0, bicam_php: 0 },
  }));
/** [bicam item id (`dpwh:…`), title, amount]: the bicam amount, or the House bill's for a project left out or removed. */
export type BicamTop = [string, string, number];
export interface BicamOffice extends BicamTally {
  /** Rows and pesos include the projects the House bill doesn't have (BICAM_ONLY_STATUSES). */
  status: Record<BicamOfficeStatus, BicamTally>;
  /** The House insertions (no matching NEP line): not kept (left out or removed, at House bill amounts) and kept (at the bicam's). */
  inserted: { rows: number; house_php: number; left_rows: number; left_php: number; kept_rows: number; kept_php: number };
  top_put_back: BicamTop[];
  top_left_out: BicamTop[];
  /** Removed in the bicam (files built before 2026-12-24 evening have none). */
  top_bicam_removed?: BicamTop[];
  /** The office's largest projects the House bill doesn't have, in the report (Senate-added kept, new, NEP restored). */
  top_new: BicamTop[];
}
/** The House bill's own projects' statuses (files built before the bicam's additions were placed, 2026-12-23, placed only these). */
export const HOUSE_STATUSES = ['put_back', 'left_out', 'bicam_removed', 'reduced', 'raised', 'unchanged'] as const;
export type HouseStatus = (typeof HOUSE_STATUSES)[number];
/**
 * A legislative district's placed projects: the bicam report's. A House bill project sits where the House bill's cards
 * place it; a project the House bill doesn't have is placed by its office when that office serves only one district.
 */
export interface BicamPlaced extends BicamTally {
  put_back_rows: number; put_back_php: number; left_out_rows: number; left_out_php: number;
  /** Removed in the bicam (files built before 2026-12-24 evening have none). */
  bicam_removed_rows?: number; bicam_removed_php?: number;
  /** The projects the House bill doesn't have (Senate-added kept, new in the report, NEP restored); files built before 2026-12-23 night have none. */
  added_rows?: number; added_php?: number;
  /** One tally per status (files built before 2026-12-23 evening have none; before 2026-12-23 night, the House bill's only). */
  status?: Partial<Record<BicamOfficeStatus, BicamTally>>;
  /**
   * The office that lists them, split as the House bill's Legislative Districts cards split it: the district's own office,
   * another district office, the DPWH Central Office, a regional office. A House bill project is placed by the place its
   * title names, so a Central Office project can be placed in a district. They add up to the district's figures.
   */
  by_office?: Record<PlacedOffice, BicamTally>;
  /** How they were placed: the place the title names, or an office that serves only this district. */
  by_basis?: Record<PlacedBasis, BicamTally>;
}
/** A placed project's office, in the House bill's words (HgabDistrictsPlaced's OFFICE_LABELS). */
export const PLACED_OFFICES = ['own', 'other_deo', 'central', 'regional'] as const;
export type PlacedOffice = (typeof PLACED_OFFICES)[number];
export const PLACED_OFFICE_WORDS: Record<PlacedOffice, { label: string; short: string; plain: string }> = {
  own: { label: 'Own district', short: 'its own DPWH office', plain: 'Listed under the district’s own DPWH office (in the House bill; in the bicam report for a project the House bill doesn’t have)' },
  other_deo: { label: 'Another district office', short: 'another district office', plain: 'Listed in the House bill under a DPWH district office that does not serve this district, or whose line changed office or has none' },
  central: { label: 'Central Office', short: 'the DPWH Central Office', plain: 'Listed in the House bill under the DPWH Central Office; placed here by the place its title names' },
  regional: { label: 'Regional office', short: 'a DPWH regional office', plain: 'Listed in the House bill under a DPWH regional office' },
};
export const PLACED_BASES = ['title_psgc', 'deo_to_leg'] as const;
export type PlacedBasis = (typeof PLACED_BASES)[number];
export const PLACED_BASIS_WORDS: Record<PlacedBasis, { short: string; plain: string }> = {
  title_psgc: { short: 'the place the title names', plain: 'Placed by the place the project’s title names' },
  deo_to_leg: { short: 'an office that serves only here', plain: 'Placed by its DPWH office, which serves only this district' },
};

export interface BicamDistrictsFile {
  schema: 1;
  built_at: string;
  source_commit: string | null;
  /** The House district index this was built against. */
  house_districts_built_at: string;
  statuses: BicamOfficeStatus[];
  /** By the House index's office id. */
  offices: Record<string, BicamOffice>;
  /** Every office together: the budget on district cards. */
  deo: BicamTally;
  /** The budget on no district card, as the House index splits it. */
  residual: Record<'central_office' | 'regional_offices' | 'unmatched' | 'office_change' | 'no_office', BicamTally>;
  unmatched_labels: string[];
  /** The DPWH program: offices plus the budget on no card. */
  total: BicamTally;
  regions: Record<string, BicamTally & {
    offices: number; districts: number; put_back_rows: number; put_back_php: number; left_out_rows: number; left_out_php: number;
    bicam_removed_rows?: number; bicam_removed_php?: number;
  }>;
  /** The bicam report's projects placed in each legislative district (see BicamPlaced). */
  placed: Record<string, BicamPlaced>;
  /**
   * The projects placed in no district: House bill projects the House bill's cards don't place, and the projects the House
   * bill doesn't have under a shared office, the Central Office or a regional office (files built before 2026-12-23 night have none).
   */
  not_placed?: Record<'house' | 'added_shared' | 'added_central' | 'added_regional' | 'added_other', BicamTally>;
  checks: string[];
}

export interface BicamDistrictsData { house: HgabDistrictIndex; bicam: BicamDistrictsFile }

/** The House index beside the bicam layer (cached). */
export function loadBicamDistricts(): Promise<BicamDistrictsData> {
  return cached('bicam-districts:2027', async () => {
    const [house, bicam] = await Promise.all([
      loadHgabDistricts(),
      getJson<BicamDistrictsFile>(dataUrl(BICAM_DISTRICTS_DATA), 'Could not load the bicam report by district'),
    ]);
    return { house, bicam };
  });
}

const NO_TALLY: BicamTally = { rows: 0, house_php: 0, senate_php: 0, bicam_php: 0 };
const plus = (a: BicamTally, b: BicamTally): BicamTally => ({
  rows: a.rows + b.rows, house_php: a.house_php + b.house_php, senate_php: a.senate_php + b.senate_php, bicam_php: a.bicam_php + b.bicam_php,
});
/** An office's figures for one status (zero when the file has none). */
export const officeStatus = (o: BicamOffice, s: BicamOfficeStatus): BicamTally => o.status[s] ?? NO_TALLY;
/** The projects the bicam report has that the House bill doesn't: the Senate's it keeps, its own, NEP projects restored. */
export const bicamAdds = (o: BicamOffice): BicamTally => BICAM_ADDED_STATUSES.map((s) => officeStatus(o, s)).reduce(plus, NO_TALLY);
/** An office's House bill projects: its rows, less the ones the House bill doesn't have. */
export const houseRows = (o: BicamOffice) => o.rows - BICAM_ONLY_STATUSES.reduce((a, s) => a + officeStatus(o, s).rows, 0);
/** An office's projects in the bicam report: its rows, less the ones the report leaves out. */
export const bicamRows = (o: BicamOffice) => o.rows - NOT_IN_BICAM.reduce((a, s) => a + officeStatus(o, s).rows, 0);
/** One status on every district card. */
export const statusOnCards = (d: BicamDistrictsFile, s: BicamOfficeStatus): BicamTally => Object.values(d.offices).map((o) => officeStatus(o, s)).reduce(plus, NO_TALLY);
/** The projects the bicam report adds on district cards: every office's. */
export const addsOnCards = (d: BicamDistrictsFile): BicamTally => Object.values(d.offices).map(bicamAdds).reduce(plus, NO_TALLY);

/** A district's offices with their bicam figures (an office may serve several districts; it is never split). */
export function districtOffices(d: BicamDistrictsData, officeIds: readonly string[]) {
  return officeIds.map((id) => ({ id, house: d.house.offices[id], bicam: d.bicam.offices[id] })).filter((x) => x.house && x.bicam);
}

/** Several offices' bicam figures added up (a district with more than one office). */
export function sumOffices(offices: ReadonlyArray<{ bicam: BicamOffice }>) {
  return offices.reduce((a, { bicam: o }) => {
    const pb = officeStatus(o, 'put_back');
    const lo = officeStatus(o, 'left_out');
    const rm = officeStatus(o, 'bicam_removed');
    const add = bicamAdds(o);
    return {
      rows: a.rows + o.rows, house_rows: a.house_rows + houseRows(o), bicam_rows: a.bicam_rows + bicamRows(o),
      house_php: a.house_php + o.house_php, senate_php: a.senate_php + o.senate_php, bicam_php: a.bicam_php + o.bicam_php,
      put_back_rows: a.put_back_rows + pb.rows, put_back_php: a.put_back_php + pb.bicam_php,
      left_out_rows: a.left_out_rows + lo.rows, left_out_php: a.left_out_php + lo.house_php,
      bicam_removed_rows: a.bicam_removed_rows + rm.rows, bicam_removed_php: a.bicam_removed_php + rm.house_php,
      added_rows: a.added_rows + add.rows, added_php: a.added_php + add.bicam_php,
    };
  }, {
    rows: 0, house_rows: 0, bicam_rows: 0, house_php: 0, senate_php: 0, bicam_php: 0,
    put_back_rows: 0, put_back_php: 0, left_out_rows: 0, left_out_php: 0, bicam_removed_rows: 0, bicam_removed_php: 0, added_rows: 0, added_php: 0,
  });
}

/** The offices' figures added up, by House index office id; null when none has a bicam figure. */
export function sumOfficeIds(d: BicamDistrictsFile, ids: readonly string[]): BicamTally | null {
  const offices = [...new Set(ids)].map((id) => d.offices[id]).filter(Boolean);
  if (!offices.length) return null;
  return offices.reduce<BicamTally>((a, o) => plus(a, o), NO_TALLY);
}

// ---------------------------------------------------------------------------------------------------------------------
// The two lists' layouts and order (Jason, 2026-12-23: "Both district views should have the table and card view")
// ---------------------------------------------------------------------------------------------------------------------

/** How a list draws: cards (the default) or one table (`layout=table`). */
export type BicamLayout = 'cards' | 'table';
export const layoutOf = (params: URLSearchParams): BicamLayout => (params.get('layout') === 'table' ? 'table' : 'cards');

/** What a list is ordered by: region (then name), name, or a figure. `tsort`/`tdir` in the address, apart from the
 * District Engineering Offices cards' own `sort`. */
export type ListSortKey = 'region' | 'name' | 'rows' | 'house' | 'senate' | 'bicam' | 'change' | 'put_back' | 'left_out' | 'bicam_removed' | 'added' | PlacedOffice;
export type ListDir = 'asc' | 'desc';
export interface ListSort { key: ListSortKey; dir: ListDir }
const SORT_KEYS: readonly ListSortKey[] = ['region', 'name', 'rows', 'house', 'senate', 'bicam', 'change', 'put_back', 'left_out', 'bicam_removed', 'added', ...PLACED_OFFICES];
export const DEFAULT_LIST_SORT: ListSort = { key: 'region', dir: 'asc' };
/** A column's first click: names A to Z, figures largest first. */
export const firstDir = (key: ListSortKey): ListDir => (key === 'region' || key === 'name' ? 'asc' : 'desc');
export function listSortOf(params: URLSearchParams): ListSort {
  const key = SORT_KEYS.find((k) => k === params.get('tsort')) ?? DEFAULT_LIST_SORT.key;
  const dir = params.get('tdir') === 'asc' || params.get('tdir') === 'desc' ? (params.get('tdir') as ListDir) : firstDir(key);
  return { key, dir };
}
/** The sort menu: the orders a reader asks for most. A column header can set any other. */
/** `offices`: the District Engineering Offices list only; `placed`: the Legislative Districts list only. */
export const LIST_SORT_PRESETS: ReadonlyArray<ListSort & { label: string; offices?: boolean; placed?: boolean }> = [
  { key: 'region', dir: 'asc', label: 'Region' },
  { key: 'bicam', dir: 'desc', label: 'Largest bicam amount' },
  { key: 'change', dir: 'desc', label: 'Biggest increase from the House bill' },
  { key: 'change', dir: 'asc', label: 'Biggest cut from the House bill' },
  { key: 'put_back', dir: 'desc', label: 'Most budget restored from House' },
  { key: 'left_out', dir: 'desc', label: 'Most budget left out' },
  { key: 'bicam_removed', dir: 'desc', label: 'Most budget removed in the bicam' },
  { key: 'added', dir: 'desc', label: 'Most budget not in the House bill' },
  { key: 'own', dir: 'desc', label: 'Largest own district amount (bicam)', placed: true },
  { key: 'central', dir: 'desc', label: 'Largest Central Office amount (bicam)', placed: true },
  { key: 'name', dir: 'asc', label: 'Name' },
];
export const LIST_SORT_COLUMNS: Record<ListSortKey, string> = {
  region: 'Region', name: 'Name', rows: 'Projects', house: 'House bill', senate: 'Senate', bicam: 'Bicam', change: 'Change',
  put_back: 'Restored from House', left_out: 'Left out', bicam_removed: 'Removed in the bicam', added: 'Not in the House bill',
  own: 'Own district (bicam)', other_deo: 'Another district office (bicam)', central: 'Central Office (bicam)', regional: 'Regional office (bicam)',
};

/** A list row's figures: a district's placed projects, or an office group's projects. */
export interface ListFigures extends BicamTally {
  put_back_php: number; left_out_php: number; bicam_removed_php?: number; added_php?: number; by_office?: Record<PlacedOffice, BicamTally>;
}
export function listMetric(f: ListFigures | null, key: ListSortKey): number | null {
  if (!f) return null;
  switch (key) {
    case 'rows': return f.rows;
    case 'house': return f.house_php;
    case 'senate': return f.senate_php;
    case 'bicam': return f.bicam_php;
    case 'change': return f.bicam_php - f.house_php;
    case 'put_back': return f.put_back_php;
    case 'left_out': return f.left_out_php;
    case 'bicam_removed': return f.bicam_removed_php ?? null;
    case 'added': return f.added_php ?? null;
    case 'own': case 'other_deo': case 'central': case 'regional': return f.by_office?.[key]?.bicam_php ?? null;
    default: return null;
  }
}
/** Orders a list by a figure; rows with none go last, ties by name. */
export function sortByFigure<T>(items: readonly T[], figures: (t: T) => ListFigures | null, name: (t: T) => string, s: ListSort): T[] {
  const sign = s.dir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const x = listMetric(figures(a), s.key);
    const y = listMetric(figures(b), s.key);
    if (x == null || y == null) return x == null && y == null ? name(a).localeCompare(name(b), 'en', { numeric: true }) : x == null ? 1 : -1;
    return sign * (x - y) || name(a).localeCompare(name(b), 'en', { numeric: true });
  });
}

/** The data for the House district cards drawn on the bicam pages (src/components/BicamDistrictBits.tsx). */
export const BicamDistrictsContext = createContext<BicamDistrictsData | null>(null);
export function useBicamDistricts(): BicamDistrictsData | null {
  return useContext(BicamDistrictsContext);
}
