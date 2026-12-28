/**
 * Insertions (`/bicam/2027/insertions`, BicamInsertions.tsx): every project of the four project lists (DPWH, farm-to-market
 * roads, NIA, HFEP), and every line in the department budgets, that the NEP had no amount for and a later version funds,
 * by where it first appeared: the House bill, the Senate's version or the bicameral conference committee report.
 * Jason, 2026-12-27: "Create a dedicated bicam insertions page not just for DPWH but all the other annexes as well (just
 * add tabs to separate them)", then "Can we also include insertions not just in the bicam but also was made in the house
 * and senate? We need to know where it originated. So basically a filter for house, senate, bicam against the NEP".
 *
 * Built by scripts/bicam/build_insertions.py (run.sh) into R2 `bicam/2027/insertions.json` and `.csv`. The build checks
 * each list against its program page (summary.json) and the report summary (report.json: the bicam's new items, the House
 * and Senate insertions in the project lists).
 */
import { cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { BICAM_ROOT } from './bicam';
import type { BicamProgramKey } from './bicam-section';

export const BICAM_INSERTIONS_ROOT = `${BICAM_ROOT}/insertions`;
export const BICAM_INSERTIONS_TITLE = 'Insertions';
export const BICAM_INSERTIONS_CSV_PATH = 'bicam/2027/insertions.csv';
export const BICAM_INSERTIONS_CSV_NAME = 'bettergov-bicam-2027-insertions.csv';

/** The page's tabs after the overview: the four project lists, then every other budget line. */
export type InsertionTab = BicamProgramKey | 'other';
export const INSERTION_TABS: readonly InsertionTab[] = ['dpwh', 'fmr', 'nia', 'hfep', 'other'];
export const INSERTION_TAB_LABEL: Record<InsertionTab, string> = {
  dpwh: 'DPWH', fmr: 'Farm-to-market roads', nia: 'Irrigation (NIA)', hfep: 'Health facilities', other: 'Other lines',
};
/** What a tab's rows are grouped by in its table. */
export const INSERTION_GROUP_LABEL: Record<InsertionTab, string> = {
  dpwh: 'District engineering office', fmr: 'Region', nia: 'Office or region', hfep: 'Province', other: 'Department',
};

/** The first version with an amount for it (the NEP has none): the House bill, the Senate's version, the bicam report. */
export type InsertionOrigin = 'house' | 'senate' | 'bicam';
export const INSERTION_ORIGINS: readonly InsertionOrigin[] = ['house', 'senate', 'bicam'];
export const ORIGIN_LABEL: Record<InsertionOrigin, string> = { house: 'House bill', senate: 'Senate', bicam: 'Bicam report' };
/** What became of it in the bicam report: funded (for a House insertion, the Senate had it too); a House insertion the
 *  Senate removed and the report restored; not in the report. */
export type InsertionStatus = 'kept' | 'restored' | 'dropped';

export interface Tally { n: number; bicam: number }
export interface StatusTally extends Tally {
  /** The amount in the version that inserted it. */
  at: number;
}
export interface OriginTally extends Record<InsertionStatus, StatusTally> {
  n: number;
  /** The amount in the version that inserted them. */
  at: number;
}
export type OriginTallies = Record<InsertionOrigin, OriginTally>;
/** A list's whole budget in each version, the NEP the baseline (Jason, 2026-12-28: "add the NEP values as it's our baseline
 *  of comparison on how things moved"). The other lines' is the rest of the programmed budget, which is the same in all four
 *  versions. `count`: its projects (the other lines: printed lines) with an amount in each version; `changed`: those whose
 *  amount in the report isn't the NEP's (added, removed, raised or cut). */
export interface Whole {
  nep: number; house: number; senate: number; bicam: number;
  count: { nep: number; house: number; senate: number; bicam: number };
  changed: number;
}
export interface InsertionTabSummary {
  key: InsertionTab;
  title: string;
  /** The whole list in the report (its projects with budget, and its total); null for the other lines. */
  of: Tally | null;
  /** The whole list in every version; for the other lines, the rest of the programmed budget. */
  whole: Whole;
  origins: OriginTallies;
}
/** A row: `cols` names the fields; the `str_cols` fields are indexes into `strs`. */
export type InsertionRow = [
  id: string, tab: InsertionTab, from: InsertionOrigin, status: InsertionStatus, title: string, region: number,
  office: number | null, line: number | null, dept: number, agency: number | null, house: number, senate: number, bicam: number,
  doc: number, page: number, exp: string | null,
];
export interface LeftOut { n: number; house: number; senate: number; bicam: number }
export interface BicamInsertions {
  built_at: string;
  fy: number;
  /** Every list and line. */
  all: OriginTallies;
  /** The four project lists. */
  lists: OriginTallies;
  tabs: InsertionTabSummary[];
  /** The four lists' whole budget, and the whole programmed budget's, in every version. */
  whole: { lists: Whole; all: Whole };
  dept_names: Record<string, string>;
  /** Labels readers confuse with insertions, and what the build leaves out, counted apart. */
  not_counted: {
    /** In the NEP only (neither chamber had it); the bicam restored it. */
    put_back_nep: Tally & { tabs: Record<BicamProgramKey, Tally> };
    /** Both chambers had it; the bicam set an amount neither chamber had ("New" in the program pages' short labels). */
    new_amount: Tally & { tabs: Record<BicamProgramKey, Tally & { above: number; below: number; senate: number }> };
    /** In the NEP, not the House bill; the Senate put it back (report.json counts these as Senate insertions). */
    senate_nep: Tally & { senate: number; tabs: Record<BicamProgramKey, Tally & { senate: number }> };
    /** `<why>:<origin>`: `ua` unprogrammed appropriations, `rest` the Senate's changes we can't place on a line,
     *  `unitemized` the bicam's changes to a heading it gives only a total for. */
    left_out: Record<string, LeftOut>;
    /** An expense class a version adds to a line the NEP funds (Capital Outlays beside the NEP's PS and MOOE): the line is
     *  the NEP's, so not an insertion (2026-12-28). By origin, and the rows (as `rows`). */
    new_class: { origins: OriginTallies; rows: InsertionRow[] };
  };
  cols: string[];
  str_cols: string[];
  strs: string[];
  rows: InsertionRow[];
  checks: string[];
}

export const loadBicamInsertions = () =>
  cached('bicam:2027:insertions', () => getJson<BicamInsertions>(dataUrl('bicam/2027/insertions.json'), 'Could not load the insertions'));
