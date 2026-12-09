/**
 * Foreign-assisted projects in the Senate's versions (`/senate/2027/foreign-assisted`): the House bill page's 65
 * projects (`/hgab/2027/foreign-assisted`, src/lib/hgab-fap.ts) with each Senate version's amount, and the
 * unprogrammed "Support to Foreign-Assisted Projects" each version lists project by project.
 *
 * Built by scripts/senate-cr/build_fap.py (run.sh, after build_compare.py) into R2 `senate/2027/compare/fap.json`
 * and `fap.csv`:
 *   - a project's amount in a version is the sum of its lines in that version's explorer files (a changed line's
 *     Senate amount, else the House bill's), split into loan proceeds and the government counterpart as in the bill;
 *   - `standby` is the version's unprogrammed purpose for the project (matched by department, then loan number or
 *     name); two listed purposes have no programmed project (`items[].project` null);
 *   - the build stops unless the House side equals the House page's total and DPWH's projects equal the DPWH project
 *     data's foreign-assisted rows in every version.
 */
import { cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { SENATE_BASE, SENATE_ROOT } from './senate';
import type { SenateVersionKey } from './senate-versions';

export const SENATE_FAP_ROOT = `${SENATE_ROOT}/foreign-assisted`;
export const SENATE_FAP_TITLE = 'Foreign-assisted projects';
export const SENATE_FAP_CSV_PATH = `${SENATE_BASE}/compare/fap.csv`;
export const SENATE_FAP_CSV_NAME = 'bettergov-senate-2027-foreign-assisted-projects.csv';

type ByVersion = Record<SenateVersionKey, number>;

export interface SenateFapPart {
  nep_php: number;
  house_php: number;
  by: ByVersion;
}

export interface SenateFapProject extends SenateFapPart {
  /** The House page's project key. */
  key: string;
  department: string;
  dept_short: string;
  /** The department's explorer page (`/senate/2027/explorer/<slug>`). */
  dept_slug: string | null;
  agency: string;
  title: string;
  lenders: string[];
  loan: SenateFapPart;
  gop: SenateFapPart;
  /** The version's unprogrammed purpose for this project (0 when it lists none). */
  standby: ByVersion;
  volume: 'I-A' | 'I-B';
  pdf_page: number;
  /** The DPWH project's House bill row (`house-reading:N`), which its Senate record takes. */
  dpwh_id: string | null;
}

export interface SenateFapDepartment {
  department: string;
  dept_short: string;
  dept_slug: string | null;
  projects: number;
  nep_php: number;
  house_php: number;
  by: ByVersion;
  standby: ByVersion;
}

export interface SenateFapStandbyItem {
  /** The purpose's letter in the version ("A", "AF"). */
  letter: string;
  /** The department as the purpose names it ("DPWH", "BFAR"). */
  dept: string;
  /** The House page's short name for it ("DA" for BFAR). */
  dept_short: string;
  title: string;
  php: number;
  /** The page of the version's Annex A that prints it. */
  page: number;
  /** The programmed project it stands by for (its title), or null when the bill has none. */
  project: string | null;
}

export interface SenateFapData {
  schema: 1;
  built_at: string;
  versions: SenateVersionKey[];
  totals: SenateFapPart & {
    projects: number;
    loan: SenateFapPart;
    gop: SenateFapPart;
    /** Projects whose amount in the version differs from the House bill's. */
    changed: ByVersion;
  };
  unprogrammed: {
    /** The House bill's purpose "3. Support to Foreign-Assisted Projects", one amount, no list. */
    house_lump_php: number;
    by: Record<SenateVersionKey, {
      /** What the version leaves of the House bill's purpose (0: removed). */
      lump_php: number;
      listed_php: number;
      /** The version's own total line for its purpose, when it prints one (the committee report doesn't). */
      printed_total_php: number | null;
      items: SenateFapStandbyItem[];
      matched: number;
    }>;
  };
  departments: SenateFapDepartment[];
  projects: SenateFapProject[];
  checks: string[];
  sources: Record<SenateVersionKey, string>;
}

export const loadSenateFap = () =>
  cached('senate:fap', () => getJson<SenateFapData>(dataUrl(`${SENATE_BASE}/compare/fap.json`), 'Could not load the foreign-assisted projects'));
