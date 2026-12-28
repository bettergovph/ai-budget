/**
 * The Bicam section's pages beside the browser (`/bicam/2027`): their addresses, the committee report's documents, and
 * the figures the Overview and Foreign-assisted pages read (bicam/2027/report.json, built by
 * scripts/bicam/report-2027/build_report.py from the bicam data; the hidden executive report reads the same file).
 * Jason, 2026-12-23: "Under bicam we now need a subnav to have our pages similar to the Senate".
 */
import { cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { BICAM_ROOT } from './bicam';

export const BICAM_OVERVIEW = `${BICAM_ROOT}/overview`;
export const BICAM_FAP_ROOT = `${BICAM_ROOT}/foreign-assisted`;
/** The leaderboards (BicamLeaderboard.tsx, src/lib/bicam-leaderboard.ts). */
export const BICAM_LEADERBOARD_ROOT = `${BICAM_ROOT}/leaderboard`;
/** The district pages (BicamDistricts.tsx, BicamDistrict.tsx, src/lib/bicam-districts.ts). */
export const BICAM_DISTRICTS_ROOT = `${BICAM_ROOT}/districts`;
/** The views of the districts index, as the House bill's and the Senate's: overview, every district's offices, projects placed. */
export const BICAM_DISTRICT_VIEWS = [
  { key: 'overview', label: 'Overview' },
  { key: 'list', label: 'District Engineering Offices' },
  { key: 'list-legislative', label: 'Legislative Districts' },
] as const;
export type BicamDistrictView = (typeof BICAM_DISTRICT_VIEWS)[number]['key'];
export const bicamDistrictsHref = (view: BicamDistrictView = 'overview') =>
  view === 'overview' ? BICAM_DISTRICTS_ROOT : `${BICAM_DISTRICTS_ROOT}?view=${view}`;
export const bicamDeptPath = (id: string) => `${BICAM_ROOT}/d/${id}`;
/** The Browser's menu (Jason, 2026-12-23: "The browser needs its own dropdown as well for the Volume I-A, Volume I-B,
 * Annexes: A-1 (FMR), A-3 (HFEP), A-4 (NIA), A-5 (DPWH), Changed in the Bicam report"; "we just need to link it to the
 * browser sections"): the General Summary, its volume sections (`#vol-ia`, the summary table's volume rows), the annex
 * pages and the "Changed" page, all BicamApp's. */
export const BICAM_BROWSER = [
  { key: 'summary', label: 'General Summary', to: BICAM_ROOT },
  { key: 'vol-ia', label: 'Volume I-A', to: `${BICAM_ROOT}#vol-ia` },
  { key: 'vol-ib', label: 'Volume I-B', to: `${BICAM_ROOT}#vol-ib` },
  { key: 'annex-fmr', label: 'Annex A-1 (FMR)', to: `${BICAM_ROOT}/annex/fmr` },
  { key: 'annex-hfep', label: 'Annex A-3 (HFEP)', to: `${BICAM_ROOT}/annex/hfep` },
  { key: 'annex-nia', label: 'Annex A-4 (NIA)', to: `${BICAM_ROOT}/annex/nia` },
  { key: 'annex-dpwh', label: 'Annex A-5 (DPWH)', to: `${BICAM_ROOT}/annex/dpwh` },
  { key: 'changed', label: 'Changed in the bicam report', to: `${BICAM_ROOT}/approved` },
] as const;

export const BICAM_ABOUT = [
  { key: 'sources', label: 'Sources', to: `${BICAM_ROOT}/sources` },
  { key: 'methodology', label: 'Methodology', to: `${BICAM_ROOT}/methodology` },
  { key: 'data', label: 'Download data', to: `${BICAM_ROOT}/data` },
] as const;
export type BicamAboutKey = (typeof BICAM_ABOUT)[number]['key'];

/**
 * The bicameral conference committee report (the GAA as enrolled), as published: on R2 at bicam/2027/pdf/, byte for byte
 * the files as received (`file`; SHA-256 of both checked 2026-12-23).
 */
export const BICAM_DOCS: ReadonlyArray<{ key: string; title: string; about: string; file: string; pages: number; sha256: string }> = [
  { key: 'gaa2027-general-summary', title: 'Conference committee report and General Summary', file: 'general-summary.pdf', pages: 9,
    about: 'The conference committee’s report on HB 10858 and the budget’s totals by department and fund.',
    sha256: 'f4c4169da999e835768a0cf0d8cc6e05e27e51e02f802478e6c606b4d0fff661' },
  { key: 'gaa2027-vol-ia', title: 'Volume I-A', file: 'gaa-vol-1a.pdf', pages: 1278,
    about: 'The departments and agencies, first part: every line with its amount.',
    sha256: '9095622667ccebfe0ccea2b801c19087ed6e9a51cdc64b4066522f09210a0f2f' },
  { key: 'gaa2027-vol-ib', title: 'Volume I-B', file: 'gaa-vol-1b.pdf', pages: 1318,
    about: 'The departments and agencies, second part, the special purpose funds, and the project lists for farm-to-market roads, health facilities and irrigation, and DepEd’s schools.',
    sha256: '2a64cf6b2fc4385e0b4471c3b4d3737d4c490fb759b5dee45119d3517dbb8b2e' },
  { key: 'gaa2027-vol-ic', title: 'Volume I-C', file: 'gaa-vol-1c.pdf', pages: 1058,
    about: 'DPWH’s programs and projects, one by one.',
    sha256: '15789a4b85d7ecd76a740bc1acd94fb72cad5541b37617a836ab2848ff85853f' },
  { key: 'gaa2027-vol-ii', title: 'Volume II', file: 'gaa-vol-2.pdf', pages: 611,
    about: 'Performance information: each agency’s outcome and output indicators.',
    sha256: '29f8d4f6f9ec6561834900dc0c9044b6ca98da88784c3f0e31d2f033058dc41d' },
];
export const bicamDocUrl = (key: string, page?: number) => `${dataUrl(`bicam/2027/pdf/${key}.pdf`)}${page ? `#page=${page}` : ''}`;

export type BicamProgramKey = 'dpwh' | 'fmr' | 'hfep' | 'nia';
export const BICAM_PROGRAMS: readonly BicamProgramKey[] = ['dpwh', 'fmr', 'hfep', 'nia'];
export const BICAM_PROGRAM_NAME: Record<BicamProgramKey, string> = {
  dpwh: 'DPWH projects', fmr: 'Farm-to-market roads', hfep: 'Health facilities (HFEP)', nia: 'Irrigation (NIA)',
};

export interface Versions { nep: number; house: number; senate: number; bicam: number }
export interface Count extends Versions { n: number }
export type Followed = 'house' | 'senate' | 'between' | 'neither' | 'same' | 'both_changed';
export interface BicamProgram extends Count {
  /** Its projects with an amount in each version, as its program page counts them (build_report.py, 2026-12-28). */
  count?: Versions;
  kept: Count; raised: Count; cut: Count; removed: Count; senate_added_kept: Count; senate_added_dropped: Count; new: Count;
  house_inserted: Count; house_inserted_removed: Count;
}
export interface FapProject extends Versions { id: string; dept: string; department: string; agency: string; label: string; where?: string; followed: Followed; type?: string }
type ByKind = Record<'all' | BicamProgramKey, Count>;
/** report.json, the parts these pages read. */
export interface BicamFigures {
  built_at: string;
  totals: Record<'total' | 'programmed' | 'unprogrammed', Versions>;
  /** Projects (the four lists) and printed lines with an amount in each version (build_report.py, 2026-12-28). The NEP's
   *  five unprogrammed lines are the ones it prints (Volume III); our NEP data has none. */
  counts?: {
    programmed: { projects: Versions; lines: Versions; lines_changed: number };
    unprogrammed: { lines: Versions };
    total: { projects: Versions; lines: Versions };
  };
  departments: Array<Versions & { id: string; roman: string | null; name: string }>;
  dept_followed: Record<string, Followed>;
  followed: Record<'lines' | 'activities' | BicamProgramKey, Record<Followed, { n: number; amount: number }>>;
  programs: Record<BicamProgramKey, BicamProgram>;
  foreign_assisted: Count & {
    /** Its lines with an amount in each version (build_report.py, 2026-12-28). */
    count?: Versions;
    by_department: Array<Count & { department: string }>;
    unprogrammed: Versions;
    largest: FapProject[];
    /** Every project (build_report.py, 2026-12-23); older files have only `largest`. */
    projects?: FapProject[];
  };
  insertions?: {
    put_back: { by_kind: ByKind; stays_removed: ByKind; at_house: ByKind; house_inserted: ByKind };
    senate: { all: ByKind; kept: ByKind; new_amount: ByKind; removed: ByKind };
    house: { all: ByKind; kept: ByKind; changed: ByKind; removed: ByKind; senate_removed: ByKind };
    bicam_only: { by_kind: ByKind; nep_put_back: ByKind };
  };
}
/**
 * The NEP's unprogrammed appropriations. Our NEP data has none (its fund-101 lines leave them out), so report.json's NEP
 * side reads 0 there; the NEP prints ₱111,984,494,000 (Volume III, "XLV. Unprogrammed Appropriations"; Volume I, Table
 * II), the same as the House bill's and the report's (RED_FLAG_UNPROGRAMMED.exact in hgab-redflags.ts). Never a House
 * addition.
 */
export const NEP_UNPROGRAMMED = 111_984_494_000;
export const UNPROGRAMMED_ID = 'unprogrammed-appropriations';
/** A department's NEP total, unprogrammed appropriations included. */
export const deptNep = (d: { id: string; nep: number }) => (d.id === UNPROGRAMMED_ID ? NEP_UNPROGRAMMED : d.nep);
/** The NEP's totals, unprogrammed appropriations included: the same ₱4.61 trillion as the House bill. */
export const nepTotals = (T: BicamFigures['totals']): Record<'total' | 'programmed' | 'unprogrammed', number> => ({
  programmed: T.programmed.nep, unprogrammed: NEP_UNPROGRAMMED, total: T.programmed.nep + NEP_UNPROGRAMMED,
});
/**
 * The NEP's automatic appropriations: ₱2,706,103,999,000, its fund-104 lines (₱2,581,483,002,000 under "Automatic
 * Appropriations" and ₱124,620,997,000 inside agency budgets, such as retirement and life insurance premiums and special
 * accounts; summed from NEP-FY2027.csv, 2026-12-23). The NEP's ₱7,200,186,000,000 is its new appropriations (fund 101,
 * ₱4,494,082,001,000, the bicam report's programmed total) plus these; unprogrammed appropriations are outside it, as the
 * 2026 budget's ₱6.793 trillion left them out. Standing laws set automatic appropriations, so no version of the bill
 * carries them: the whole budget with the bicam report is its new appropriations plus the NEP's automatic ones.
 */
export const NEP_AUTOMATIC = 2_706_103_999_000;
/** The two largest automatic appropriations in the NEP: the National Tax Allotment for LGUs and interest on the debt. */
export const NEP_AUTOMATIC_NTA = 1_319_834_557_000;
export const NEP_AUTOMATIC_INTEREST = 1_114_256_000_000;
/** The whole budget as the NEP counts it: programmed new appropriations plus automatic appropriations. */
export const wholeBudget = (programmed: number) => programmed + NEP_AUTOMATIC;
/** The version a bicam figure is set against (the overview's "Compare with"; Jason, 2026-12-23: the bicam summary
 *  compares across the other versions, the NEP first). */
export type BicamVs = 'nep' | 'house' | 'senate';
export const BICAM_VS: readonly BicamVs[] = ['nep', 'house', 'senate'];
export const BICAM_VS_LABEL: Record<BicamVs, string> = { nep: 'NEP', house: 'House bill', senate: 'Senate' };
/** A department's total in the version compared with (the NEP's with its unprogrammed appropriations). */
export const deptIn = (d: Versions & { id: string }, vs: BicamVs) => (vs === 'nep' ? deptNep(d) : d[vs]);

// The same cache key as the executive report's loader: one fetch for both.
export const loadBicamFigures = () => cached('bicam:2027:report', () => getJson<BicamFigures>(dataUrl('bicam/2027/report.json'), 'Could not load the bicam figures'));

