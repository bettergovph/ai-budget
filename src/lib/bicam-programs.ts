/**
 * The four project lists in the bicameral conference committee report, one page each (`/bicam/2027/<program>`, the
 * Senate's program pages' shape; Jason, 2026-12-23: "Those are table view, reports, charts, summaries per particular
 * annex. See our senate version's pages for references"). Data: bicam/2027/programs/<program>/ (summary.json and
 * projects.parquet), built by scripts/bicam/build_programs.py from the bicam data and the Senate build's project lists.
 */
import { dataUrl } from './data-url';
import { BICAM_ROOT, MOVE_GROUPS, MOVE_LABEL, MOVE_TITLE, type BicamMove } from './bicam';
import type { BicamProgramKey, Count } from './bicam-section';

export const BICAM_PROGRAM_VIEWS = [
  { key: 'overview', label: 'Overview' },
  { key: 'projects', label: 'Projects' },
] as const;
export type BicamProgramView = (typeof BICAM_PROGRAM_VIEWS)[number]['key'];

export function bicamProgramPath(key: BicamProgramKey, view?: string): string {
  return view && view !== 'overview' ? `${BICAM_ROOT}/${key}?view=${view}` : `${BICAM_ROOT}/${key}`;
}
/** The project list filtered: `region`, `program`, `pap`, `office`, `mv` (a label), `st` (the Senate's status). */
export function bicamProgramList(key: BicamProgramKey, param: string, value: string): string {
  return `${bicamProgramPath(key, 'projects')}&${param}=${encodeURIComponent(value)}`;
}
export const bicamProgramUrl = (key: BicamProgramKey, file: string) => dataUrl(`bicam/2027/programs/${key}/${file}`);
/** Absolute URL of a program's project parquet, for DuckDB-Wasm (it reads a bare `/data/...` path as a local file and hangs). */
export const bicamProgramParquet = (key: BicamProgramKey) => {
  const u = bicamProgramUrl(key, 'projects.parquet');
  return u.startsWith('http') ? u : `${window.location.origin}${u}`;
};
/** The project's row in the Browser (its department's tree), where its headings and history are. */
export const bicamItemPath = (dept: string, id: string) => `${BICAM_ROOT}/d/${dept}?item=${encodeURIComponent(id)}`;
export const PROGRAM_DEPT: Record<BicamProgramKey, string> = {
  dpwh: 'department-of-public-works-and-highways', fmr: 'department-of-agriculture', hfep: 'department-of-health',
  nia: 'budgetary-support-to-government-corporations',
};
/** As the House bill and Senate sections name them. */
export const BICAM_PROGRAM_TITLE: Record<BicamProgramKey, string> = {
  dpwh: 'DPWH national infrastructure', fmr: 'DA farm-to-market roads', hfep: 'DOH Health Facilities Enhancement Program', nia: 'NIA irrigation',
};

/** A label key in the data: the Browser's (`bicamMove`), or the same in all three, or NEP only and not in the report. */
export type ProgramMove = BicamMove | 'same' | 'nep_only';
export const PROGRAM_MOVE_LABEL: Record<ProgramMove, string> = { ...MOVE_LABEL, same: 'Same in all three', nep_only: 'NEP only' };
export const PROGRAM_MOVE_TITLE: Record<ProgramMove, string> = {
  ...MOVE_TITLE,
  same: 'The House bill, the Senate and the bicam report have the same amount.',
  nep_only: 'In the NEP only: neither the House bill, the Senate nor the bicam report has it.',
};
/** The filter's and the overview table's groups: the Browser's, then the projects nothing happened to. */
export const PROGRAM_MOVE_GROUPS: ReadonlyArray<{ title: string; keys: ProgramMove[] }> = [
  ...MOVE_GROUPS,
  { title: 'Nothing to settle', keys: ['same', 'nep_only'] },
];

export interface ProgramTotal { count: number; nep_php: number; house_php: number; senate_php: number; bicam_php: number; changed: number }
export interface ProgramDim extends ProgramTotal { label: string }
export interface ProgramParts {
  kept: Count; raised: Count; cut: Count; removed: Count; senate_added_kept: Count; senate_added_dropped: Count; new: Count; nep_put_back: Count;
}
export interface BicamProgramSummary extends ProgramTotal {
  built_at: string;
  key: BicamProgramKey;
  agency: string;
  title: string;
  senate_doc: string;
  house_doc: string;
  parts: ProgramParts;
  moves: Partial<Record<ProgramMove, ProgramTotal>>;
  senate_status: Record<string, ProgramTotal>;
  regions: ProgramDim[];
  /** Program lines (HFEP: the kind of budget). */
  programs: ProgramDim[];
  /** DPWH and NIA only. */
  offices: ProgramDim[] | null;
}

const memo = new Map<string, Promise<BicamProgramSummary>>();
export function loadBicamProgram(key: BicamProgramKey): Promise<BicamProgramSummary> {
  if (!memo.has(key)) {
    memo.set(key, fetch(bicamProgramUrl(key, 'summary.json')).then((r) => {
      if (!r.ok) throw new Error(`Could not load the ${key} project list (${r.status})`);
      return r.json() as Promise<BicamProgramSummary>;
    }).catch((e) => { memo.delete(key); throw e; }));
  }
  return memo.get(key)!;
}
