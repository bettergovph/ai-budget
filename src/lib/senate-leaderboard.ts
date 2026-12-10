/**
 * FY2027 Senate leaderboards (`/senate/2027/leaderboard/<version slug>`): the boards and their data, drawn with the
 * House bill leaderboards' pieces (src/components/HgabLeaderboardBits.tsx) and rules (src/lib/hgab-leaderboard.ts).
 * Jason, 2026-11-21: "Next is work on leaderboards, our reports are a good start": the boards rank what the executive
 * report analyses.
 *
 * Each Senate version (src/lib/senate-versions.ts) has its own leaderboards: its data (`senate/2027/<key>/
 * leaderboard.json`), its address, and its name in the boards' subtitles, notes and images. Board ids and titles
 * are the same in every version.
 *
 * - DPWH boards rank the House leaderboard's groups of district engineering offices and the legislative districts they
 *   serve (Lone / Shared, never split), with the same people: amounts belong to offices, not people. Their figures are
 *   each entry's `senate` block (scripts/senate-cr/build_leaderboard.py): the Senate DPWH rows under the label the House
 *   bill lists for the office. Central Office and regional offices are never ranked; each board footnotes them.
 * - Whole-bill boards rank departments, agencies (the General Summary) and budget lines (Annex A, outside DPWH) by the
 *   Senate's change: the version's amount minus the House bill's. No offices, districts or people.
 */
import { dataUrl } from './data-url';
import { cached, getJson } from './hgab';
import {
  formatValue, type BoardDef, type BoardSection, type BoardShare, type BoardStages, type LeaderEntry, type LeaderRegion,
  type LeaderboardData, type ShareFormat, type StageAmounts, type WholeBillRow,
} from './hgab-leaderboard';
import { SENATE_BASE, SENATE_ROOT } from './senate';
import { senateVersionPath, type SenateVersion, type SenateVersionKey } from './senate-versions';

/** The section; without a version it opens the newest (useSenateVersion). */
export const SENATE_LEADERBOARD_ROOT = `${SENATE_ROOT}/leaderboard`;

/** An office group's (or a region's) Senate figures. */
export interface SenateBlock {
  projects: number;
  house_php: number;
  senate_php: number;
  nep_php: number | null;
  change_php: number;
  removed_php: number;
  removed_rows: number;
  removed_share: number | null;
  inserted_php: number;
  inserted_rows: number;
  inserted_removed_php: number;
  inserted_removed_rows: number;
  inserted_kept_php: number;
  inserted_kept_rows: number;
  raised_php: number;
  raised_rows: number;
  renamed_rows: number;
  /** DPWH projects the Senate version inserts with no House bill line (new, or NEP projects it restores): counted in
   * `senate_php` and `change_php`. None in the committee report. */
  senate_added_php: number;
  senate_added_rows: number;
}
export type SenateLeaderEntry = LeaderEntry & { senate: SenateBlock };
export type SenateLeaderRegion = LeaderRegion & { senate: SenateBlock | null };
export type SenateLeaderboardData = LeaderboardData & {
  entries: SenateLeaderEntry[];
  regions: SenateLeaderRegion[];
  totals: LeaderboardData['totals'] & { senate: { all: SenateBlock; deo: SenateBlock; central: SenateBlock; other: SenateBlock } };
};

/** One version's leaderboards (build_leaderboard.py, run once per version). */
export const loadSenateLeaderboard = (v: SenateVersion) =>
  cached(`senate:${v.key}:leaderboard`, () =>
    getJson<SenateLeaderboardData>(dataUrl(`${SENATE_BASE}/${v.key}/leaderboard.json`), `Could not load the leaderboards of ${v.name}`));

/** `/senate/2027/leaderboard/<version slug>[/<board>]`, with the region and the image shape in the query. */
export function senateLeaderboardPath(v: SenateVersion, boardId?: string, opts: { region?: string | null; format?: ShareFormat | null } = {}): string {
  const q = new URLSearchParams();
  if (opts.region) q.set('region', opts.region);
  if (opts.format && opts.format !== 'portrait') q.set('format', opts.format);
  const s = q.toString();
  return `${senateVersionPath('leaderboard', v, boardId)}${s ? `?${s}` : ''}`;
}

/** "The Senate committee report": a version's name at the start of a sentence. */
export const nameAtStart = (v: SenateVersion) => `${v.name[0].toUpperCase()}${v.name.slice(1)}`;

/**
 * What each version's notes and images cite (scripts/senate-cr/versions.py, `docs`): its documents, as the images'
 * source line names them, and the annex that lists DPWH projects (A-4 in the committee report; A-5 on second reading,
 * after the DepEd annexes).
 */
const CITES: Record<SenateVersionKey, { doc: string; dpwhAnnex: string }> = {
  cr: { doc: 'Senate committee report on HB 10858', dpwhAnnex: 'Annex A-4' },
  r2: { doc: 'Senate version of HB 10858 on second reading', dpwhAnnex: 'Annex A-5' },
  r3: { doc: 'Senate version of HB 10858 approved on third reading', dpwhAnnex: 'Annex A-5' },
};

/** "Senate committee report on HB 10858": the version's documents, for the masthead and the images' source line. */
export const senateVersionDoc = (v: SenateVersion) => CITES[v.key].doc;

/** The version's Annex A, every amended line outside the program annexes (the PDF's key, for senatePdfUrl). */
export const senateAnnexA = (v: SenateVersion) => `senate-${v.key}-annex-a`;

export function senateBoardSections(v: SenateVersion): ReadonlyArray<{ key: BoardSection; label: string; blurb: string }> {
  return [
    { key: 'senate-picture', label: 'The big picture', blurb: 'The Senate’s DPWH changes by region.' },
    { key: 'senate-dpwh', label: '2027: the Senate against the House bill', blurb: `DPWH projects by DPWH office (DEO), as the House bill lists them, in ${v.name}.` },
    { key: 'senate-wholebill', label: '2027: the whole bill in the Senate, by department', blurb: `Departments, agencies and budget lines: ${v.name} against the House bill. Not tied to any district.` },
  ];
}

const S = (e: LeaderEntry) => (e as SenateLeaderEntry).senate;
const SR = (r: LeaderRegion) => (r as SenateLeaderRegion).senate;
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const php = (v: number | null | undefined) => formatValue(v ?? null, 'php');

const peopleNote = (v: SenateVersion) =>
  `Amounts are for the DPWH office serving each legislative district, as the House bill lists it. ${nameAtStart(v)} does not say why it removes or raises a project, or who asked for it.`;
const SHARED_NOTE = 'A DPWH office that serves several legislative districts is shown with all of them. Its amount is not split.';
const INSERTED_NOTE = '“Inserted by the House” means the House bill project has no matching line in the NEP: a candidate, not a confirmed insertion.';
/** `inserts`: the version inserts DPWH projects of its own (senate_added_rows), which count in an office's Senate amount. */
const scopeNote = (v: SenateVersion, inserts: boolean) =>
  `Every House bill DPWH project under the office, as ${v.name} (${CITES[v.key].dpwhAnnex}) changes it${inserts ? ', and the projects it inserts there' : ''}. The House bill boards leave out projects whose office changed between the NEP and the House bill, so a few offices’ House bill totals differ slightly.`;
const insertsNote = (v: SenateVersion) =>
  `The Senate amount includes the DPWH projects ${v.name} inserts under the office, which have no House bill line.`;
const wholeNote = (v: SenateVersion) => `The General Summary of ${v.name} against the House bill, department by department, every line added up.`;
const LINE_NOTE = 'A budget line is one amount Annex A prints: a program, activity or project and its expense class. DPWH projects have their own boards and are left out; Annex A prints some amounts at more than one level.';
const PCT_FLOOR_NOTE = 'Only departments and funds with ₱1 billion or more in the House bill, so small budgets do not dominate.';

/** "Not in any district": what the Central Office and regional offices carry, for a DPWH board's footnote. */
function outside(d: LeaderboardData, what: (b: SenateBlock) => number, text: (v: string) => string): string | null {
  const t = (d as SenateLeaderboardData).totals.senate;
  if (!t) return null;
  const v = what(t.central) + what(t.other);
  return v ? text(formatValue(v, 'php')) : null;
}
const removedOutside = (d: LeaderboardData) =>
  outside(d, (b) => b.removed_php, (v) => `Not in any district: ${v} removed from projects under the DPWH Central Office and regional offices.`);
const houseOutside = (d: LeaderboardData) => {
  const t = (d as SenateLeaderboardData).totals.senate;
  const added = t ? t.central.senate_added_php + t.other.senate_added_php : 0;
  return outside(d, (b) => b.house_php, (v) =>
    `Not in any district: ${v} of House bill DPWH projects under the Central Office and regional offices${added ? `, and ${php(added)} in projects the Senate inserts there` : ''}.`);
};

const houseToSenate = (r: WholeBillRow) => `${php(r.hgab3_php)} → ${php(r.senate_php)}`;

/**
 * Colours (Jason, 2026-11-25: "I want the highlight/emphasis of what was changed by the Senate"): boards of what the
 * Senate removed are red (`tone: 'down'`), its new lines green ('up'), changes by their sign, and "Biggest DPWH budgets
 * after the Senate" each office by its Senate amount against the House bill's ('change'). The images colour each
 * row's Senate amount the same way.
 *
 * Titles in plain words (Jason, 2026-11-25: titles like "Largest share of the House bill budget the Senate removes" are
 * "too complex for some filipinos"): about seven everyday words, past tense, "Senate" in each, "%" not "share",
 * "biggest amount" not "most budget"; "removed" for DPWH projects taken out (the Removed status), "cut" for budgets
 * that shrink. The subtitle under each keeps the exact definition.
 */
const boardsOf = (v: SenateVersion, inserts: boolean): BoardDef[] => [
  // The big picture
  {
    id: 'regions-removed', section: 'senate-picture', kind: 'regions', value: 'php', order: 'desc', tone: 'down',
    kicker: '2027 Senate · DPWH projects · by region',
    title: 'Budget the Senate removed, per region',
    subtitle: `DPWH projects ${v.name} removes, by the region of their district office.`,
    regionMetric: (r) => SR(r)?.removed_php ?? null,
    notes: [scopeNote(v, inserts)], regionFilter: false, residual: removedOutside,
  },
  {
    id: 'regions-removed-share', section: 'senate-picture', kind: 'regions', value: 'share', order: 'desc', tone: 'down',
    kicker: '2027 Senate · DPWH projects · by region',
    title: '% of budget the Senate removed, per region',
    subtitle: `The part of each region’s House bill DPWH budget (district offices) ${v.name} removes.`,
    regionMetric: (r) => (SR(r)?.removed_share == null ? null : SR(r)!.removed_share! / 100),
    notes: [scopeNote(v, inserts)], regionFilter: false, residual: removedOutside,
  },

  // 2027: the Senate against the House bill
  {
    id: 'removed', section: 'senate-dpwh', kind: 'ranking', value: 'php', order: 'desc', tone: 'down',
    kicker: '2027 Senate · DPWH projects removed',
    title: 'Biggest amount removed by the Senate',
    subtitle: `House bill DPWH projects ${v.name} removes (no budget), by DPWH office.`,
    metric: (e) => S(e).removed_php, keep: (e) => S(e).removed_rows > 0,
    detail: (e) => `in ${plural(S(e).removed_rows, 'project', 'projects')}`,
    notes: [peopleNote(v), SHARED_NOTE, scopeNote(v, inserts)], regionFilter: true, residual: removedOutside,
  },
  {
    id: 'removed-share', section: 'senate-dpwh', kind: 'ranking', value: 'share', order: 'desc', tone: 'down',
    kicker: '2027 Senate · DPWH projects removed',
    title: 'Biggest % of budget removed by the Senate',
    subtitle: `The part of each office’s House bill DPWH budget ${v.name} removes.`,
    // `share` values are fractions (formatValue prints them as percent); the data's removed_share is a percent.
    metric: (e) => (S(e).removed_share == null ? null : S(e).removed_share! / 100), keep: (e) => S(e).house_php >= 1_000_000_000 && S(e).removed_rows > 0,
    detail: (e) => `${php(S(e).removed_php)} of ${php(S(e).house_php)}`,
    notes: ['Only offices with at least ₱1 billion in the House bill.', peopleNote(v), SHARED_NOTE], regionFilter: true, residual: removedOutside,
  },
  {
    id: 'removed-count', section: 'senate-dpwh', kind: 'ranking', value: 'count', order: 'desc', tone: 'down',
    kicker: '2027 Senate · DPWH projects removed',
    title: 'Most projects removed by the Senate',
    subtitle: `House bill DPWH projects ${v.name} removes, counted by DPWH office.`,
    metric: (e) => S(e).removed_rows, keep: (e) => S(e).removed_rows > 0,
    detail: (e) => `${php(S(e).removed_php)} of ${php(S(e).house_php)}`,
    notes: [peopleNote(v), SHARED_NOTE], regionFilter: true, residual: removedOutside,
  },
  {
    id: 'insertions-removed', section: 'senate-dpwh', kind: 'ranking', value: 'php', order: 'desc', tone: 'down',
    kicker: '2027 Senate · House insertions removed',
    title: 'Biggest amount removed from House-added projects',
    subtitle: `House bill projects with no matching NEP line that ${v.name} removes, by DPWH office.`,
    metric: (e) => S(e).inserted_removed_php, keep: (e) => S(e).inserted_removed_rows > 0,
    detail: (e) => `${plural(S(e).inserted_removed_rows, 'project', 'projects')} of ${S(e).inserted_rows.toLocaleString('en-US')} inserted`,
    notes: [INSERTED_NOTE, peopleNote(v), SHARED_NOTE], regionFilter: true,
    residual: (d) => outside(d, (b) => b.inserted_removed_php, (v) => `Not in any district: ${v} in House insertions removed under the Central Office and regional offices.`),
  },
  {
    id: 'insertions-kept', section: 'senate-dpwh', kind: 'ranking', value: 'php', order: 'desc',
    kicker: '2027 Senate · House insertions kept',
    title: 'Biggest amount kept for House-added projects',
    subtitle: `House bill projects with no matching NEP line that stay in ${v.name}, by DPWH office.`,
    metric: (e) => S(e).inserted_kept_php, keep: (e) => S(e).inserted_kept_rows > 0,
    detail: (e) => `in ${plural(S(e).inserted_kept_rows, 'project', 'projects')}`,
    notes: [INSERTED_NOTE, peopleNote(v), SHARED_NOTE], regionFilter: true,
    residual: (d) => outside(d, (b) => b.inserted_kept_php, (v) => `Not in any district: ${v} in House insertions kept under the Central Office and regional offices.`),
  },
  {
    id: 'senate-largest', section: 'senate-dpwh', kind: 'ranking', value: 'php', order: 'desc', tone: 'change',
    kicker: '2027 Senate · DPWH projects',
    title: 'Biggest DPWH budgets after the Senate',
    subtitle: `DPWH offices ranked by their project total in ${v.name}.`,
    metric: (e) => S(e).senate_php, keep: (e) => S(e).senate_php > 0,
    detail: (e) => `House bill ${php(S(e).house_php)}${S(e).senate_added_rows ? ` · ${php(S(e).senate_added_php)} inserted` : ''}`,
    notes: [peopleNote(v), SHARED_NOTE, scopeNote(v, inserts)], regionFilter: true, residual: houseOutside,
  },
  {
    id: 'over-nep', section: 'senate-dpwh', kind: 'ranking', value: 'signed_php', order: 'desc',
    kicker: '2027 Senate · DPWH projects · Senate minus NEP',
    title: 'Biggest increases over the President’s budget',
    subtitle: `The DPWH total for each office in ${v.name} minus the NEP’s.`,
    metric: (e) => (S(e).nep_php != null ? S(e).senate_php - (S(e).nep_php ?? 0) : null), keep: (e) => S(e).nep_php != null && S(e).senate_php - (S(e).nep_php ?? 0) > 0,
    detail: (e) => `NEP ${php(S(e).nep_php)} → ${php(S(e).senate_php)}`,
    notes: [
      'The NEP figure is every NEP project under the office, including those the House bill dropped.',
      ...(inserts ? [insertsNote(v)] : []), peopleNote(v), SHARED_NOTE,
    ],
    regionFilter: true,
  },

  // 2027: the whole bill in the Senate
  {
    id: 'departments-increase', section: 'senate-wholebill', kind: 'lines', value: 'signed_php', order: 'desc',
    kicker: '2027 Senate · whole bill · by department',
    title: 'Departments the Senate increased the most',
    subtitle: `${nameAtStart(v)} minus the House bill for each department and fund (General Summary).`,
    rowSet: 'departments', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php > 0, rowDetail: houseToSenate,
    notes: [wholeNote(v)], regionFilter: false,
  },
  {
    id: 'departments-cuts', section: 'senate-wholebill', kind: 'lines', value: 'signed_php', order: 'asc',
    kicker: '2027 Senate · whole bill · by department',
    title: 'Departments the Senate cut the most',
    subtitle: `Departments and funds whose total is lower in ${v.name} than in the House bill.`,
    rowSet: 'departments', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php < 0, rowDetail: houseToSenate,
    notes: [wholeNote(v)], regionFilter: false,
  },
  {
    id: 'departments-increase-pct', section: 'senate-wholebill', kind: 'lines', value: 'pct', order: 'desc',
    kicker: '2027 Senate · whole bill · by department',
    title: 'Departments the Senate increased the most, in %',
    subtitle: 'The Senate’s change as a share of each department’s House bill total.',
    rowSet: 'departments', rowMetric: (r) => r.delta_pct, rowKeep: (r) => r.hgab3_php >= 1_000_000_000 && r.delta_php > 0, rowDetail: houseToSenate,
    notes: [PCT_FLOOR_NOTE, wholeNote(v)], regionFilter: false,
  },
  {
    id: 'departments-cuts-pct', section: 'senate-wholebill', kind: 'lines', value: 'pct', order: 'asc',
    kicker: '2027 Senate · whole bill · by department',
    title: 'Departments the Senate cut the most, in %',
    subtitle: 'The Senate’s cut as a share of each department’s House bill total.',
    rowSet: 'departments', rowMetric: (r) => r.delta_pct, rowKeep: (r) => r.hgab3_php >= 1_000_000_000 && r.delta_php < 0, rowDetail: houseToSenate,
    notes: [PCT_FLOOR_NOTE, wholeNote(v)], regionFilter: false,
  },
  {
    id: 'agencies-increase', section: 'senate-wholebill', kind: 'lines', value: 'signed_php', order: 'desc',
    kicker: '2027 Senate · whole bill · by agency',
    title: 'Agencies the Senate increased the most',
    subtitle: `${nameAtStart(v)} minus the House bill for each agency (General Summary).`,
    rowSet: 'agencies', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php > 0, rowDetail: houseToSenate,
    notes: [wholeNote(v)], regionFilter: false,
  },
  {
    id: 'agencies-cuts', section: 'senate-wholebill', kind: 'lines', value: 'signed_php', order: 'asc',
    kicker: '2027 Senate · whole bill · by agency',
    title: 'Agencies the Senate cut the most',
    subtitle: `Agencies whose total is lower in ${v.name} than in the House bill.`,
    rowSet: 'agencies', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php < 0, rowDetail: houseToSenate,
    notes: [wholeNote(v)], regionFilter: false,
  },
  {
    id: 'lines-increase', section: 'senate-wholebill', kind: 'lines', value: 'signed_php', order: 'desc',
    kicker: '2027 Senate · whole bill · budget lines',
    title: 'Budget items the Senate increased the most',
    subtitle: 'The largest increases Annex A prints for a line already in the House bill.',
    rowSet: 'lines', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php > 0 && r.status !== 'senate_new', rowDetail: houseToSenate,
    notes: [LINE_NOTE], regionFilter: false,
  },
  {
    id: 'lines-cuts', section: 'senate-wholebill', kind: 'lines', value: 'signed_php', order: 'asc',
    kicker: '2027 Senate · whole bill · budget lines',
    title: 'Budget items the Senate cut the most',
    subtitle: 'The largest cuts Annex A prints, outside DPWH projects.',
    rowSet: 'lines', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php < 0, rowDetail: houseToSenate,
    notes: [LINE_NOTE], regionFilter: false,
  },
  {
    id: 'lines-new', section: 'senate-wholebill', kind: 'lines', value: 'php', order: 'desc', tone: 'up',
    kicker: '2027 Senate · whole bill · budget lines',
    title: 'Biggest new items the Senate added',
    subtitle: 'Annex A lines with no House bill amount: what the Senate adds, outside DPWH projects.',
    rowSet: 'lines', rowMetric: (r) => r.senate_php ?? null, rowKeep: (r) => r.status === 'senate_new' && (r.senate_php ?? 0) > 0,
    rowDetail: (r) => `Senate ${php(r.senate_php)}`,
    notes: [LINE_NOTE], regionFilter: false,
  },
];

/**
 * What each board's share image prints (hgab-share-render.ts, BoardShare): the version's documents as the source,
 * the board's address in that version, a short people note and disclaimer for the office boards, and file names with
 * the version's key (`bettergov-senate-cr-2027-…`, as before versions, and `bettergov-senate-r2-2027-…`).
 */
const SHARE_DISCLAIMER = 'Figures belong to DPWH offices, not to representatives. A Senate change is a document comparison, not evidence of wrongdoing.';

function shareOf(v: SenateVersion, b: BoardDef): BoardShare {
  const c = CITES[v.key];
  return {
    source: b.kind === 'lines'
      ? `Source: ${c.doc} (General Summary, Annex A) and House Bill 10858`
      : `Source: ${c.doc} (${c.dpwhAnnex}) and House Bill 10858, DPWH project lists`,
    path: (region) => senateLeaderboardPath(v, b.id, { region: b.regionFilter ? region : null }),
    note: `Amounts are for the DPWH office serving each district, as the House bill lists it. ${nameAtStart(v)} does not say why it removes a project.`,
    disclaimer: SHARE_DISCLAIMER,
    filePrefix: `bettergov-senate-${v.key}-2027`,
  };
}

/**
 * The NEP, House bill and Senate amounts each image prints with its rows, for reference (Jason, 2026-11-25: "for the
 * graphic we need to show the nep, house, senate amounts so there's a reference"): the office's DPWH projects, the
 * region's, or the department's, agency's or line's. A Senate-only line has no House bill amount; a line or agency the
 * NEP data does not match has no NEP amount (a dash, explained on the image).
 */
const entryStages = (e: LeaderEntry): StageAmounts => ({ nep: S(e).nep_php, house: S(e).house_php, senate: S(e).senate_php });
const regionStages = (r: LeaderRegion): StageAmounts | null => {
  const s = SR(r);
  return s ? { nep: s.nep_php, house: s.house_php, senate: s.senate_php } : null;
};
const rowStages = (r: WholeBillRow): StageAmounts => ({ nep: r.nep_php, house: r.status === 'senate_new' ? null : r.hgab3_php, senate: r.senate_php ?? null });
const DASH_NOTE = 'A dash (—) means that version has no matching line.';
/** Boards whose line under the value only repeats the three amounts: the image leaves it out. */
const DETAIL_REPEATS = new Set(['senate-largest', 'over-nep']);

function stagesOf(b: BoardDef): BoardStages {
  if (b.kind === 'regions') return { region: regionStages };
  if (b.kind === 'lines') return { row: rowStages, dropDetail: true, note: b.rowSet === 'departments' ? undefined : DASH_NOTE };
  return { entry: entryStages, dropDetail: DETAIL_REPEATS.has(b.id) };
}

const BOARDS = new Map<string, readonly BoardDef[]>();

/** Whether a version's data has DPWH projects the Senate inserts (none in the committee report). */
export const senateInserts = (d: SenateLeaderboardData | null | undefined) => (d?.totals.senate.all.senate_added_rows ?? 0) > 0;

/**
 * A version's boards, made once per version so each board stays the same object (the image redraws on a new one).
 * `inserts` (senateInserts) adds the Senate's own DPWH projects to the notes; without them the notes read as before.
 */
export function senateBoards(v: SenateVersion, inserts = false): readonly BoardDef[] {
  const key = `${v.key}:${inserts}`;
  let boards = BOARDS.get(key);
  if (!boards) {
    boards = boardsOf(v, inserts).map((b) => ({ ...b, share: shareOf(v, b), stages: stagesOf(b) }));
    BOARDS.set(key, boards);
  }
  return boards;
}

export function senateBoardById(v: SenateVersion, id: string | undefined, inserts = false): BoardDef | undefined {
  return id ? senateBoards(v, inserts).find((b) => b.id === id) : undefined;
}
