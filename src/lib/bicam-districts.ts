/**
 * The bicam's district pages (`/bicam/2027/districts`, `/bicam/2027/districts/<district id>`). Jason, 2026-12-23: "Let's
 * add the districts pages", after the Senate's (src/lib/senate-districts.ts).
 *
 * The pages read the House bill's district index (`hgab/2027/districts.json`: districts, offices, tiers, representatives)
 * beside the bicam layer `bicam/2027/districts.json` (scripts/bicam/build_districts.py): each DPWH office's House bill,
 * Senate and bicam amounts, what the bicam report does with its projects against the House bill (unchanged, put back,
 * raised, reduced, left out) and the projects it has that the House bill doesn't (the Senate's it keeps, its own, NEP
 * projects it puts back), the House insertions it keeps, its largest projects put back, left out and new, the budget on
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
 * bill doesn't have: the Senate's insertions the report keeps, the report's own, NEP projects it puts back, and the
 * Senate's insertions it drops (in neither the House bill nor the report).
 */
export const BICAM_OFFICE_STATUSES = [
  'unchanged', 'put_back', 'raised', 'reduced', 'left_out', 'senate_kept', 'report_only', 'nep_put_back', 'senate_dropped',
] as const;
export type BicamOfficeStatus = (typeof BICAM_OFFICE_STATUSES)[number];
/** The statuses of projects the House bill doesn't have (₱0 there). */
export const BICAM_ONLY_STATUSES: readonly BicamOfficeStatus[] = ['senate_kept', 'report_only', 'nep_put_back', 'senate_dropped'];
/** Projects with no amount in the bicam report. */
export const NOT_IN_BICAM: readonly BicamOfficeStatus[] = ['left_out', 'senate_dropped'];
export const BICAM_STATUS_WORDS: Record<BicamOfficeStatus, { label: string; plain: string }> = {
  unchanged: { label: 'Unchanged', plain: 'the same amount as in the House bill' },
  put_back: { label: 'Put back', plain: 'the Senate removed it; the bicam report puts it back' },
  raised: { label: 'Raised', plain: 'more than in the House bill' },
  reduced: { label: 'Reduced', plain: 'less than in the House bill' },
  left_out: { label: 'Left out', plain: 'in the House bill, not in the bicam report' },
  senate_kept: { label: 'Senate-added, kept', plain: 'not in the House bill; the Senate added it and the bicam report keeps it' },
  report_only: { label: 'New in the bicam', plain: 'in neither the House bill nor the Senate’s version' },
  nep_put_back: { label: 'NEP project put back', plain: 'in the NEP only; the bicam report puts it back' },
  senate_dropped: { label: 'Senate-added, dropped', plain: 'the Senate added it; the bicam report leaves it out' },
};

export interface BicamTally { rows: number; house_php: number; senate_php: number; bicam_php: number }
/** [bicam item id (`dpwh:…`), title, amount]: the bicam amount, or the House bill's for a project left out. */
export type BicamTop = [string, string, number];
export interface BicamOffice extends BicamTally {
  /** Rows and pesos include the projects the House bill doesn't have (BICAM_ONLY_STATUSES). */
  status: Record<BicamOfficeStatus, BicamTally>;
  /** The House insertions (no matching NEP line): left out (at House bill amounts) and kept (at the bicam's). */
  inserted: { rows: number; house_php: number; left_rows: number; left_php: number; kept_rows: number; kept_php: number };
  top_put_back: BicamTop[];
  top_left_out: BicamTop[];
  /** The office's largest projects the House bill doesn't have, in the report (Senate-added kept, new, NEP put back). */
  top_new: BicamTop[];
}
export interface BicamPlaced extends BicamTally { put_back_rows: number; put_back_php: number; left_out_rows: number; left_out_php: number }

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
  regions: Record<string, BicamTally & { offices: number; districts: number; put_back_rows: number; put_back_php: number; left_out_rows: number; left_out_php: number }>;
  /** Projects placed in each legislative district (locations.json): House bill projects only. */
  placed: Record<string, BicamPlaced>;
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
/** The projects the bicam report has that the House bill doesn't: the Senate's it keeps, its own, NEP projects put back. */
export const bicamAdds = (o: BicamOffice): BicamTally => (['senate_kept', 'report_only', 'nep_put_back'] as const).map((s) => officeStatus(o, s)).reduce(plus, NO_TALLY);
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
    const add = bicamAdds(o);
    return {
      rows: a.rows + o.rows, house_rows: a.house_rows + houseRows(o), bicam_rows: a.bicam_rows + bicamRows(o),
      house_php: a.house_php + o.house_php, senate_php: a.senate_php + o.senate_php, bicam_php: a.bicam_php + o.bicam_php,
      put_back_rows: a.put_back_rows + pb.rows, put_back_php: a.put_back_php + pb.bicam_php,
      left_out_rows: a.left_out_rows + lo.rows, left_out_php: a.left_out_php + lo.house_php,
      added_rows: a.added_rows + add.rows, added_php: a.added_php + add.bicam_php,
    };
  }, {
    rows: 0, house_rows: 0, bicam_rows: 0, house_php: 0, senate_php: 0, bicam_php: 0,
    put_back_rows: 0, put_back_php: 0, left_out_rows: 0, left_out_php: 0, added_rows: 0, added_php: 0,
  });
}

/** The offices' figures added up, by House index office id; null when none has a bicam figure. */
export function sumOfficeIds(d: BicamDistrictsFile, ids: readonly string[]): BicamTally | null {
  const offices = [...new Set(ids)].map((id) => d.offices[id]).filter(Boolean);
  if (!offices.length) return null;
  return offices.reduce<BicamTally>((a, o) => plus(a, o), NO_TALLY);
}

/** The data for the House district cards drawn on the bicam pages (src/components/BicamDistrictBits.tsx). */
export const BicamDistrictsContext = createContext<BicamDistrictsData | null>(null);
export function useBicamDistricts(): BicamDistrictsData | null {
  return useContext(BicamDistrictsContext);
}
