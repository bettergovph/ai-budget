/**
 * The bicam data's quality checks (`/bicam/2027/data#checks`, BicamAbout.tsx). Jason, 2026-12-24: "For the Bicam, we are
 * missing our quality checks, sample and total checks like what we used to do before. Let's introduce those so we can
 * verify our numbers".
 *
 * Built by scripts/bicam/verify_bicam.py (run.sh's last step) into R2 `bicam/2027/checks.json` and `checks.csv`: it reads
 * the report's PDFs again and checks the built files against them: the General Summary (its own sums, and every
 * department and agency of ours against it), the totals the project lists print, every page link, seeded random samples
 * both ways, and the files against each other.
 */
import { cached, getJson } from './hgab';
import { dataUrl } from './data-url';

export const BICAM_CHECKS_JSON = 'bicam/2027/checks.json';
export const BICAM_CHECKS_CSV = 'bicam/2027/checks.csv';

export interface BicamCheckRow {
  check: string;
  ours: number | string | null;
  printed: number | string | null;
  ok: boolean;
  source: string;
  note?: string;
  difference?: number;
  /** false: shown, not counted (page links, samples, the DPWH page's program grouping). */
  blocking?: boolean;
  /** A difference broken down: each part's budget (signed, as ours − printed), project count and what it is. */
  why?: { php: number; n: number; text: string }[];
  /** The parts add up to the difference, to the peso. */
  explained?: boolean;
}

export interface BicamCheckGroup {
  key: string;
  title: string;
  about: string;
  rows: BicamCheckRow[];
}

export interface BicamChecks {
  schema: number;
  built_at: string;
  source_commit: string | null;
  summary: {
    total_checks: number;
    total_passed: number;
    page_links: number;
    page_links_ok: number;
    page_links_next: number;
    with_budget_no_page: number;
    sample_forward: { n: number; ok: number };
    sample_reverse: { n: number; ok: number; pool: number };
    seed: number;
  };
  groups: BicamCheckGroup[];
}

export const loadBicamChecks = () =>
  cached('bicam:2027:checks', () => getJson<BicamChecks>(dataUrl(BICAM_CHECKS_JSON), 'Could not load the bicam checks'));
