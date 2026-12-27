/**
 * Insertions in the bicam (`/bicam/2027/insertions`, BicamInsertions.tsx): every project of the four project lists (DPWH,
 * farm-to-market roads, NIA, HFEP) and every other item in the department budgets that the bicameral conference committee
 * report funds but that neither the NEP, the House bill nor the Senate's version has. Jason, 2026-12-27: "Create a
 * dedicated bicam insertions page not just for DPWH but all the other annexes as well (just add tabs to separate them)".
 *
 * Built by scripts/bicam/build_insertions.py (run.sh) into R2 `bicam/2027/insertions.json` and `.csv`. The four lists'
 * projects are the program pages' "Bicam report only" (`added`); the build checks each list against its summary.json and
 * the whole against report.json's new items.
 */
import { cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { BICAM_ROOT } from './bicam';
import type { BicamProgramKey } from './bicam-section';

export const BICAM_INSERTIONS_ROOT = `${BICAM_ROOT}/insertions`;
export const BICAM_INSERTIONS_TITLE = 'Insertions in the bicam';
export const BICAM_INSERTIONS_CSV_PATH = 'bicam/2027/insertions.csv';
export const BICAM_INSERTIONS_CSV_NAME = 'bettergov-bicam-2027-insertions.csv';

/** The page's tabs after the overview: the four project lists, then every other budget item. */
export type InsertionTab = BicamProgramKey | 'other';
export const INSERTION_TABS: readonly InsertionTab[] = ['dpwh', 'fmr', 'nia', 'hfep', 'other'];
export const INSERTION_TAB_LABEL: Record<InsertionTab, string> = {
  dpwh: 'DPWH', fmr: 'Farm-to-market roads', nia: 'Irrigation (NIA)', hfep: 'Health facilities', other: 'Other items',
};
/** What a tab's rows are grouped by in its table. */
export const INSERTION_GROUP_LABEL: Record<InsertionTab, string> = {
  dpwh: 'District engineering office', fmr: 'Region', nia: 'Office or region', hfep: 'Province', other: 'Department',
};

export interface Tally { n: number; bicam: number }
export interface NamedTally extends Tally { name: string }
export interface InsertionTabSummary extends Tally {
  key: InsertionTab;
  title: string;
  /** The whole list in the report (its projects with budget, and its total); null for the other items. */
  of: Tally | null;
  regions: NamedTally[];
  /** DEOs for DPWH, provinces for HFEP, regions for farm-to-market roads, offices (or regions) for NIA, departments for the rest. */
  groups: NamedTally[];
  /** Program lines (DPWH, NIA) or the heading above an item (the rest). */
  lines: NamedTally[];
}
/** A row: `cols` names the fields. */
export type InsertionRow = [
  id: string, tab: InsertionTab, title: string, region: string, office: string | null, line: string | null,
  dept: string, agency: string | null, bicam: number, doc: string, page: number, exp: string | null,
];
export interface BicamInsertions {
  built_at: string;
  fy: number;
  total: Tally;
  /** The four project lists. */
  lists: Tally;
  tabs: InsertionTabSummary[];
  regions: Array<NamedTally & { tabs: Partial<Record<InsertionTab, Tally>> }>;
  dept_names: Record<string, string>;
  /** Labels readers confuse with insertions, counted apart. */
  not_counted: {
    /** In the NEP only (neither chamber had it); the bicam restored it. */
    put_back_nep: Tally & { tabs: Record<BicamProgramKey, Tally> };
    /** Both chambers had it; the bicam set an amount neither chamber had ("New" in the program pages' short labels). */
    new_amount: Tally & { tabs: Record<BicamProgramKey, Tally & { above: number; below: number; senate: number }> };
  };
  cols: string[];
  rows: InsertionRow[];
  checks: string[];
}

export const loadBicamInsertions = () =>
  cached('bicam:2027:insertions', () => getJson<BicamInsertions>(dataUrl('bicam/2027/insertions.json'), 'Could not load the insertions'));
