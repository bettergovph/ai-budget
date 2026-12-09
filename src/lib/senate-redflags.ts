/**
 * Red flags in the Senate (`/senate/2027/red-flags`): the People's Budget Coalition's red-flag basket (the House bill
 * page `/hgab/2027/1T-redflags`, src/lib/hgab-redflags.ts) followed through every Senate version in our own data, and
 * the DPWH projects with red flags in the project reviewer that each version removes.
 *
 * Built by scripts/senate-cr/build_redflags.py (run.sh, after build_compare.py) into R2 `senate/2027/compare/
 * redflags.json` and `redflags.csv`. Lines are keyed as in hgab-redflags.ts, whose names, groups and reasons the page
 * reads; this file carries the amounts. "Taken back" counts, line by line, how much of the House's increase on each
 * line it raised a version removes, at most the increase itself: a cut below the NEP on one line doesn't offset
 * another line's increase.
 */
import { cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { SENATE_BASE, SENATE_ROOT } from './senate';
import type { SenateVersionKey } from './senate-versions';
import type { RedFlagGroupKey } from './hgab-redflags';

export const SENATE_RED_FLAGS_ROOT = `${SENATE_ROOT}/red-flags`;
export const SENATE_RED_FLAGS_TITLE = 'Red flags in the Senate';
export const SENATE_RED_FLAGS_CSV_PATH = `${SENATE_BASE}/compare/redflags.csv`;
export const SENATE_RED_FLAGS_CSV_NAME = 'bettergov-senate-2027-red-flags.csv';

type ByVersion<T = number> = Record<SenateVersionKey, T>;

export interface SenateRedFlagLine {
  key: string;
  group: RedFlagGroupKey;
  /** line: our explorer lines; change: PBC's level moved by our change; dpwh: DPWH programs; provision: TUPAD's special
   *  provision; pbc: PBC's own tally, no Senate figure. */
  kind: 'line' | 'change' | 'dpwh' | 'provision' | 'pbc';
  nep: number;
  house: number;
  /** Null for PBC's own tally. */
  by: ByVersion | null;
  /** The pages of each version's document that print the line's amendments, and that document's key. */
  pages: Partial<ByVersion<number[]>>;
  doc: Partial<ByVersion<string>>;
  /** Lines a version inserts under the same heading, counted in `by`. */
  new_rows: Partial<ByVersion<{ title: string; php: number; page: number }[]>>;
  /** DPWH: the programs, and what each version inserts in them (counted in `by`). */
  programs?: string[];
  inserted?: ByVersion;
  inserted_n?: ByVersion;
  /** TUPAD: a version that gives TUPAD and the Government Internship Program their own provisions. */
  parts?: Partial<ByVersion<{ tupad: number; gip: number }>>;
  /** `change` lines: our own amounts, whose change moves PBC's level. */
  ours?: { nep: number; house: number; by: ByVersion };
  dept?: string;
}

export interface SenateTakenBack {
  /** The lines the House raised over the NEP, and by how much in all. */
  lines: number;
  added: number;
  by: ByVersion<{ back: number; share: number | null; to_nep: number; partly: number; kept: number; higher: number }>;
}

export interface SenateRedFlagGroup {
  key: RedFlagGroupKey;
  name: string;
  short: string;
  lines: number;
  nep: number;
  house: number;
  by: ByVersion;
  taken_back: SenateTakenBack;
  /** Lines with no Senate figure, left out of the group's totals. */
  left_out: string[];
}

export interface SenateFlagSet {
  n: number;
  house: number;
  by: ByVersion<{ removed_n: number; removed: number; senate: number }>;
}

export interface SenateRedFlagsData {
  schema: 1;
  built_at: string;
  versions: SenateVersionKey[];
  lines: SenateRedFlagLine[];
  groups: SenateRedFlagGroup[];
  unprogrammed: { nep: number; house: number; by: ByVersion };
  programmed: { nep: number; house: number; by: ByVersion };
  all: { nep: number; house: number; by: ByVersion };
  taken_back: SenateTakenBack;
  projects: {
    all: SenateFlagSet;
    insertion: SenateFlagSet;
    no_key_documents: SenateFlagSet;
    five_plus: SenateFlagSet;
    /** House bill projects whose documents were checked (the sets above), of all of them. */
    checked: number;
    projects: number;
    inserted: ByVersion<{ n: number; senate: number; undocumented_n: number; undocumented: number }>;
  };
  checks: string[];
  sources: ByVersion<string>;
}

export const loadSenateRedFlags = () =>
  cached('senate:redflags', () => getJson<SenateRedFlagsData>(dataUrl(`${SENATE_BASE}/compare/redflags.json`), 'Could not load the red flags'));

/** Where a line ends in a version, against the NEP and what the House did. */
export type SenateRedFlagEnd = 'to_nep' | 'partly' | 'kept' | 'higher' | 'restored' | 'partly_restored' | 'cut_further' | 'same' | 'raised' | 'cut';
export const SENATE_RED_FLAG_END: Record<SenateRedFlagEnd, string> = {
  to_nep: 'Back to the NEP or below',
  partly: 'Partly taken back',
  kept: 'Kept',
  higher: 'Raised further',
  restored: 'Back to the NEP or above',
  partly_restored: 'Partly restored',
  cut_further: 'Cut further',
  same: 'Same',
  raised: 'Raised',
  cut: 'Cut',
};

export function redFlagEnd(nep: number, house: number, v: number): SenateRedFlagEnd {
  if (house > nep) return v <= nep ? 'to_nep' : v < house ? 'partly' : v === house ? 'kept' : 'higher';
  if (house < nep) return v >= nep ? 'restored' : v > house ? 'partly_restored' : v === house ? 'kept' : 'cut_further';
  return v === house ? 'same' : v > house ? 'raised' : 'cut';
}
