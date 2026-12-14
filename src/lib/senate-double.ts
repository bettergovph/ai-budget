/**
 * Double appropriations in DPWH (`/senate/2027/double-appropriations`): the 50 pairs in the Center for National Budget's
 * list "Double Appropriations - NEP 2027, GAB 2" (pp. 53-56), each followed from the NEP through the House bill to the
 * latest Senate version: where it became double (who made it so) and where it ends.
 *
 * Built by scripts/senate-cr/build_double_appropriations.py (run.sh) from scripts/senate-cr/double_appropriations_pairs.json
 * into R2 `senate/2027/compare/double-appropriations.json` and `.csv`. Pages are PDF pages; the CNB list and the printed
 * documents number NEP Vol. II-B pages PDF - 4 and House Vol. I-C pages PDF - 8 (`docs[*].offset`).
 */
import { cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { SENATE_BASE, SENATE_ROOT } from './senate';
import type { SenateVersionKey } from './senate-versions';

export const SENATE_DOUBLE_ROOT = `${SENATE_ROOT}/double-appropriations`;
export const SENATE_DOUBLE_TITLE = 'Double appropriations in DPWH';
export const SENATE_DOUBLE_CSV_PATH = `${SENATE_BASE}/compare/double-appropriations.csv`;
export const SENATE_DOUBLE_CSV_NAME = 'bettergov-senate-2027-double-appropriations.csv';

export type DoubleStage = 'nep' | 'house' | 'senate';
export type DoubleStatus = 'still' | 'named_apart' | 'senate_cut_one' | 'senate_merged' | 'senate_cut_all' | 'house_merged' | 'house_dropped';

export interface DoubleLine {
  /** Our row id in the latest version's DPWH projects; `record` false for a NEP line the House dropped (no page). */
  id: string;
  record: boolean;
  title: string;
  /** The Senate's wording, when it rewords the line. */
  senate_title: string | null;
  office: string;
  nep_php: number | null;
  nep_page: number | null;
  house_php: number | null;
  house_page: number | null;
  /** Null: not in the Senate version (a NEP line the House dropped). 0: cut. */
  senate_php: number | null;
  senate_page: number | null;
  senate_status: string;
  /** Printed in the Senate's DPWH annex; false means kept at the House amount. */
  listed: boolean;
  /** One of two House lines our project list merges into one row; its amounts are read from the pages. */
  merged_row: boolean;
}

export type DoubleSource = 'cnb' | 'bettergov';

export interface DoublePair {
  n: number;
  /** cnb: the Center for National Budget's list; bettergov: found in our own data (find_double_appropriations.py). */
  source: DoubleSource;
  /** How we matched a found pair: 'same name', 'same road and chainage', 'same place, coordinates N m apart'. */
  match: string[] | null;
  /** The CNB list's page; null for a pair we found. */
  poster_page: number | null;
  name: string;
  note: string | null;
  origin: DoubleStage;
  status: DoubleStatus;
  stages: Record<DoubleStage, { n: number; php: number }>;
  smaller_php: number;
  /** The largest distance between the lines' printed coordinates (Senate wording first), when two or more print them. */
  coords_m?: number | null;
  /** At least one of those coordinates comes from the Senate's wording. */
  coords_from_senate?: boolean | null;
  lines: DoubleLine[];
}

export interface DoubleData {
  version: SenateVersionKey;
  built: string;
  source: { title: string; pages: string; by: string };
  docs: Record<DoubleStage, { key: string; offset: number }>;
  summary: {
    pairs: number;
    by_status: Partial<Record<DoubleStatus, number>>;
    by_origin: Record<DoubleStage, { n: number; still: number; cnb: number; bettergov: number }>;
    by_source: Record<DoubleSource, { n: number; still: number }>;
    still: { n: number; php: number; smaller_php: number };
  };
  pairs: DoublePair[];
  checks: string[];
}

/**
 * Fills what an older file lacks, so the page never breaks on a cached copy: the site and the data deploy separately, and
 * a browser may hold the previous JSON for a few minutes (2026-12-14: the page went blank on a file without `by_source`).
 * Counts by source are always recomputed from the pairs.
 */
export function normalizeDouble(d: DoubleData): DoubleData {
  const pairs = d.pairs.map((p) => ({ ...p, source: p.source ?? 'cnb', match: p.match ?? null }));
  const still = (p: DoublePair) => p.status === 'still';
  const bySource = (src: DoubleSource) => ({ n: pairs.filter((p) => p.source === src).length, still: pairs.filter((p) => p.source === src && still(p)).length });
  const byOrigin = (o: DoubleStage) => ({
    n: pairs.filter((p) => p.origin === o).length,
    still: pairs.filter((p) => p.origin === o && still(p)).length,
    cnb: pairs.filter((p) => p.origin === o && p.source === 'cnb').length,
    bettergov: pairs.filter((p) => p.origin === o && p.source === 'bettergov').length,
  });
  return {
    ...d,
    pairs,
    summary: {
      ...d.summary,
      by_source: { cnb: bySource('cnb'), bettergov: bySource('bettergov') },
      by_origin: { nep: byOrigin('nep'), house: byOrigin('house'), senate: byOrigin('senate') },
    },
  };
}

export const loadSenateDouble = () =>
  cached('senate:double', async () =>
    normalizeDouble(await getJson<DoubleData>(dataUrl(`${SENATE_BASE}/compare/double-appropriations.json`), 'Could not load the double appropriations')));

/** Reader labels. `resolved` groups the statuses where the pair no longer has two funded lines. */
export const DOUBLE_STATUS: Record<DoubleStatus, { label: string; short: string; tone: 'still' | 'apart' | 'fixed' | 'gone' }> = {
  still: { label: 'Still double', short: 'Still double', tone: 'still' },
  named_apart: { label: 'Named as two sites', short: 'Two sites', tone: 'apart' },
  senate_cut_one: { label: 'Fixed by the Senate: one line cut', short: 'Fixed by the Senate', tone: 'fixed' },
  senate_merged: { label: 'Fixed by the Senate: merged into one line', short: 'Fixed by the Senate', tone: 'fixed' },
  senate_cut_all: { label: 'Removed by the Senate: every line cut', short: 'Removed by the Senate', tone: 'gone' },
  house_merged: { label: 'Fixed by the House: merged into one line, at their combined amount', short: 'Fixed by the House', tone: 'fixed' },
  house_dropped: { label: 'Fixed by the House: kept one line', short: 'Fixed by the House', tone: 'fixed' },
};

export const DOUBLE_ORIGIN: Record<DoubleStage, { label: string; who: string }> = {
  nep: { label: 'Started in the NEP', who: 'the President’s budget proposal, prepared by the Department of Budget and Management' },
  house: { label: 'Started in the House', who: 'the House of Representatives' },
  senate: { label: 'Started in the Senate', who: 'the Senate' },
};
