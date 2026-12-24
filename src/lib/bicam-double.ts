/**
 * Double appropriations in DPWH, followed into the bicam (`/bicam/2027/double-appropriations`, BicamDouble.tsx): the
 * Senate page's 116 pairs (src/lib/senate-double.ts: the Center for National Budget's 50 and the 66 we found), each line
 * with its amount in the bicameral conference committee report, and the pairs that became double in the bicam (Jason,
 * 2026-12-23: "Let's add the duplicates page like the one we have in the senate but make one for the bicam").
 *
 * Built by scripts/bicam/build_double.py (run.sh) into R2 `bicam/2027/double-appropriations.json` and `.csv`. Every line
 * with budget in the bicam was found in the report itself: `bicam_page` is the PDF page that prints it, `bicam_title` its
 * printed wording.
 */
import { cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { BICAM_ROOT } from './bicam';
import type { DoubleLine, DoubleSource, DoubleStatus } from './senate-double';

export const BICAM_DOUBLE_ROOT = `${BICAM_ROOT}/double-appropriations`;
export const BICAM_DOUBLE_TITLE = 'Double appropriations in DPWH';
export const BICAM_DOUBLE_CSV_PATH = 'bicam/2027/double-appropriations.csv';
export const BICAM_DOUBLE_CSV_NAME = 'bettergov-bicam-2027-double-appropriations.csv';

export type BicamDoubleStage = 'nep' | 'house' | 'senate' | 'bicam';
export type BicamDoubleStatus = DoubleStatus | 'redoubled' | 'bicam_new' | 'bicam_cut_one' | 'bicam_merged' | 'bicam_cut_all';

export interface BicamDoubleLine extends DoubleLine {
  /** The line's row in the bicam's DPWH projects (`dpwh:` + this is the Browser's item id); null for a merged line the report doesn't print. */
  bicam_id: string | null;
  /** Null: not in the bicam (a NEP line no version funds). 0: not funded. */
  bicam_php: number | null;
  /** The report's PDF page that prints the line. */
  bicam_page: number | null;
  /** The line as the report prints it. */
  bicam_title: string | null;
  /** The report words it differently from the latest version before it (spelling, coordinates and the province aside). */
  bicam_reworded: boolean;
  bicam_move: string | null;
}

export interface BicamDoublePair {
  n: number;
  source: DoubleSource;
  match: string[] | null;
  poster_page: number | null;
  name: string;
  note: string | null;
  /** The Senate page's result, and where it said the pair started; null for a pair that became double in the bicam. */
  senate_result: DoubleStatus | null;
  senate_origin: 'nep' | 'house' | 'senate' | null;
  origin: BicamDoubleStage;
  status: BicamDoubleStatus;
  stages: Record<BicamDoubleStage, { n: number; php: number }>;
  smaller_php: number;
  /** The largest distance between the lines' printed coordinates (the report's wording first), when two or more print them. */
  coords_m: number | null;
  lines: BicamDoubleLine[];
}

export interface BicamDoubleData {
  version: 'bicam';
  built: string;
  senate_version: string;
  source: { title: string; pages: string; by: string };
  docs: Record<BicamDoubleStage, { key: string; offset: number }>;
  summary: {
    pairs: number;
    by_status: Partial<Record<BicamDoubleStatus, number>>;
    by_origin: Record<BicamDoubleStage, { n: number; still: number; cnb: number; bettergov: number }>;
    by_source: Record<DoubleSource, { n: number; still: number }>;
    /** Double in the bicam: still, redoubled and bicam_new. */
    still: { n: number; php: number; smaller_php: number };
    senate_still: { n: number; php: number };
  };
  pairs: BicamDoublePair[];
  checks: string[];
}

export const loadBicamDouble = () =>
  cached('bicam:2027:double', () => getJson<BicamDoubleData>(dataUrl('bicam/2027/double-appropriations.json'), 'Could not load the double appropriations'));

/** Double in the bicam: two or more of the pair's lines carry budget in the report. */
export const DOUBLE_IN_BICAM: ReadonlySet<BicamDoubleStatus> = new Set(['still', 'redoubled', 'bicam_new']);

/** Reader labels. Pairs fixed before the bicam keep who fixed them, whatever the report did with the line left. */
export const BICAM_DOUBLE_STATUS: Record<BicamDoubleStatus, { label: string; short: string; tone: 'still' | 'apart' | 'fixed' | 'gone' }> = {
  still: { label: 'Still double: double in the Senate version and in the bicam', short: 'Still double', tone: 'still' },
  redoubled: { label: 'Double again: fixed before, the bicam funds two lines again', short: 'Double again', tone: 'still' },
  bicam_new: { label: 'Made double by the bicam', short: 'New in the bicam', tone: 'still' },
  named_apart: { label: 'Worded as two projects: both funded, worded as different works', short: 'Worded apart', tone: 'apart' },
  bicam_cut_one: { label: 'Fixed by the bicam: one line cut', short: 'Fixed by the bicam', tone: 'fixed' },
  bicam_merged: { label: 'Fixed by the bicam: one line left, at a higher amount', short: 'Fixed by the bicam', tone: 'fixed' },
  bicam_cut_all: { label: 'Removed by the bicam: every line cut', short: 'Removed by the bicam', tone: 'gone' },
  senate_cut_one: { label: 'Fixed by the Senate: one line cut', short: 'Fixed by the Senate', tone: 'fixed' },
  senate_merged: { label: 'Fixed by the Senate: merged into one line', short: 'Fixed by the Senate', tone: 'fixed' },
  senate_cut_all: { label: 'Fixed by the Senate: every line cut', short: 'Fixed by the Senate', tone: 'fixed' },
  house_merged: { label: 'Fixed by the House: merged into one line, at their combined amount', short: 'Fixed by the House', tone: 'fixed' },
  house_dropped: { label: 'Fixed by the House: kept one line', short: 'Fixed by the House', tone: 'fixed' },
};

export const BICAM_DOUBLE_ORIGIN: Record<BicamDoubleStage, { label: string; short: string }> = {
  nep: { label: 'Started in the NEP', short: 'NEP' },
  house: { label: 'Started in the House', short: 'House' },
  senate: { label: 'Started in the Senate', short: 'Senate' },
  bicam: { label: 'Started in the bicam', short: 'Bicam' },
};
