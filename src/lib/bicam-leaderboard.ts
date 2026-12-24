/**
 * FY2027 bicam leaderboards (`/bicam/2027/leaderboard`): the boards and their data, drawn with the House bill
 * leaderboards' pieces (src/components/HgabLeaderboardBits.tsx) and rules (src/lib/hgab-leaderboard.ts), in the Senate
 * leaderboards' shape (src/lib/senate-leaderboard.ts). Jason, 2026-12-23: "Merge 162. Then let's work on the
 * leaderboards".
 *
 * The bicameral conference committee report (ratified 2026-12-23) is the last version: each board ranks what it changes
 * from the House bill, and every row carries the NEP, House bill, Senate and bicam amounts.
 *
 * - DPWH boards rank the House leaderboard's groups of district engineering offices and the legislative districts they
 *   serve (Lone / Shared, never split), with the same people: amounts belong to offices, not people. Their figures are
 *   each entry's `bicam` block (scripts/bicam/build_leaderboard.py): the bicam DPWH project list's rows under the label
 *   the House bill lists for the office. Central Office and regional offices are never ranked; each board footnotes them.
 * - Legislative-district boards rank each legislative district by the bicam's DPWH projects placed in it, as the
 *   Legislative Districts list places them (`placed_entries`, `entrySet: 'placed'`): each project counts once, no amount
 *   is shared, and a row is the district and its representative. Jason, 2026-12-23: "create a leaderboard for the
 *   legislative list". Their figures are the list's own (`placed`), checked against it when the file is built.
 * - Whole-bill boards rank departments, agencies (the General Summary) and budget items (a line's amounts added up across
 *   its places, outside DPWH) by the bicam's change: the committee report's amount minus the House bill's.
 */
import { BICAM_LEADERBOARD_ROOT } from './bicam-section';
import { dataUrl } from './data-url';
import { cached, getJson } from './hgab';
import {
  formatValue, type BoardDef, type BoardSection, type BoardShare, type BoardStages, type LeaderEntry, type LeaderRegion,
  type LeaderboardData, type ShareFormat, type StageAmounts, type WholeBillRow,
} from './hgab-leaderboard';

export { BICAM_LEADERBOARD_ROOT };

/** An office group's (or a region's) DPWH projects in the bicam report (build_leaderboard.py's `block`). */
export interface BicamBlock {
  /** Projects with a bicam amount. */
  projects: number;
  house_rows: number;
  nep_php: number | null;
  house_php: number;
  senate_php: number;
  bicam_php: number;
  /** bicam − House bill. */
  change_php: number;
  change_pct: number | null;
  /**
   * Restored from House: House bill projects the Senate removed that the bicam restores, at the bicam's amount. Files
   * built before 2026-12-24 evening also count the NEP projects it restores.
   */
  put_back_php: number;
  put_back_rows: number;
  /** Restored from NEP: projects only the NEP had that the bicam restores (files built before 2026-12-24 evening have none). */
  nep_put_back_php?: number;
  nep_put_back_rows?: number;
  /**
   * Left out: House bill projects the Senate removed that the bicam doesn't restore, at the House bill's amount. Files
   * built before 2026-12-24 evening count every House bill project with no bicam amount.
   */
  left_out_php: number;
  left_out_rows: number;
  /** House bill projects the Senate kept that the bicam removes, at the House bill's amount (none in older files). */
  bicam_removed_php?: number;
  bicam_removed_rows?: number;
  /** Projects the Senate inserted (no House bill line) that the bicam keeps (its amount) or drops (the Senate's). */
  senate_kept_php: number;
  senate_kept_rows: number;
  senate_dropped_php: number;
  senate_dropped_rows: number;
  /** Projects only the committee report lists. */
  report_only_php: number;
  report_only_rows: number;
  /** House bill projects with no NEP line (candidate insertions): all, kept (bicam amount), left out (House amount). */
  inserted_php: number;
  inserted_rows: number;
  inserted_kept_php: number;
  inserted_kept_rows: number;
  inserted_left_php: number;
  inserted_left_rows: number;
  /** Projects in both at a higher or lower bicam amount: the differences. */
  raised_php: number;
  raised_rows: number;
  reduced_php: number;
  reduced_rows: number;
}
/**
 * An office group: its own projects (`bicam`) and the Central Office projects placed in the districts it serves
 * (`central`, by the place their titles name; files built before 2026-12-24 evening have none). On a legislative district
 * row, `bicam` is every project placed in it and `central` the Central Office ones among them.
 */
export type BicamLeaderEntry = LeaderEntry & { bicam: BicamBlock; central?: BicamBlock };
/** A legislative district's figures as the Legislative Districts list shows them (districts.json `placed`). */
export interface BicamPlacedFigures {
  rows: number;
  /** House bill projects the Senate removed that the bicam restores (the list's "Restored from House"; NEP projects restored are "added"). */
  put_back_rows: number; put_back_php: number;
  /** House bill projects the Senate removed that the bicam doesn't restore. */
  left_out_rows: number; left_out_php: number;
  /** House bill projects the Senate kept that the bicam removes (files built before 2026-12-24 evening have none). */
  bicam_removed_rows?: number; bicam_removed_php?: number;
  /** Projects the House bill doesn't have: Senate-added kept, new in the report, NEP restored. */
  added_rows: number; added_php: number;
  by_office: Record<'own' | 'other_deo' | 'central' | 'regional', { rows: number; house_php: number; senate_php: number; bicam_php: number }>;
}
/** A legislative district on the district boards: the place fields only (no office, tier 'A'), its projects' `bicam` block and the list's figures. */
export type BicamPlacedEntry = BicamLeaderEntry & { placed: BicamPlacedFigures };
/** The list's figures summed over the projects placed in a district, or over those placed in none. */
export interface BicamPlacedSums {
  rows: number; house_php: number; senate_php: number; bicam_php: number; change_php: number;
  put_back_rows: number; put_back_php: number; left_out_rows: number; left_out_php: number; added_rows: number; added_php: number;
  bicam_removed_rows?: number; bicam_removed_php?: number;
  /** Under the DPWH Central Office in the bicam report. */
  central_rows: number; central_php: number;
}
/** A region: its office groups' projects and their districts' Central Office projects (`central`; none in older files). */
export type BicamLeaderRegion = LeaderRegion & { bicam: BicamBlock | null; central?: BicamBlock | null };
export type BicamLeaderboardData = LeaderboardData & {
  entries: BicamLeaderEntry[];
  regions: BicamLeaderRegion[];
  totals: LeaderboardData['totals'] & {
    bicam: { all: BicamBlock; deo: BicamBlock; central: BicamBlock; other: BicamBlock; placed?: BicamPlacedSums; not_placed?: BicamPlacedSums };
  };
  /** Files built before 2026-12-23 night have none. */
  placed_entries?: BicamPlacedEntry[];
};

export const loadBicamLeaderboard = () =>
  cached('bicam:leaderboard', () => getJson<BicamLeaderboardData>(dataUrl('bicam/2027/leaderboard.json'), 'Could not load the bicam leaderboards'));

/** `/bicam/2027/leaderboard[/<board>]`, with the region and the image shape in the query. */
export function bicamLeaderboardPath(boardId?: string, opts: { region?: string | null; format?: ShareFormat | null } = {}): string {
  const q = new URLSearchParams();
  if (opts.region) q.set('region', opts.region);
  if (opts.format && opts.format !== 'portrait') q.set('format', opts.format);
  const s = q.toString();
  return `${BICAM_LEADERBOARD_ROOT}${boardId ? `/${boardId}` : ''}${s ? `?${s}` : ''}`;
}

/** The masthead's line and the images' source documents. */
export const BICAM_DOC = 'Bicameral conference committee report on HB 10858';

export const BICAM_BOARD_SECTIONS: ReadonlyArray<{ key: BoardSection; label: string; blurb: string }> = [
  { key: 'bicam-picture', label: 'The big picture', blurb: 'The bicam’s DPWH changes by region.' },
  { key: 'bicam-dpwh', label: '2027: BICAM DPWH Projects', blurb: 'DPWH projects by DPWH office (DEO), as the House bill lists them, in the bicam report.' },
  { key: 'bicam-districts', label: '2027: legislative districts in the bicam', blurb: 'The bicam report’s DPWH projects placed in each legislative district, as in the Legislative Districts list. Each project counts once, so no amount is shared.' },
  { key: 'bicam-wholebill', label: '2027: the whole bill in the bicam, by department', blurb: 'Departments, agencies and budget items: the bicam report against the House bill. Not tied to any district.' },
];

const B = (e: LeaderEntry) => (e as BicamLeaderEntry).bicam;
/** A row's Central Office projects placed in its districts (none in older files). */
const C = (e: LeaderEntry) => (e as BicamLeaderEntry).central;
/** A district board row's list figures (zero on a row without them). */
const P = (e: LeaderEntry): BicamPlacedFigures => (e as BicamPlacedEntry).placed ?? NO_PLACED;
const NO_PLACED: BicamPlacedFigures = {
  rows: 0, put_back_rows: 0, put_back_php: 0, left_out_rows: 0, left_out_php: 0, bicam_removed_rows: 0, bicam_removed_php: 0,
  added_rows: 0, added_php: 0,
  by_office: { own: { rows: 0, house_php: 0, senate_php: 0, bicam_php: 0 }, other_deo: { rows: 0, house_php: 0, senate_php: 0, bicam_php: 0 }, central: { rows: 0, house_php: 0, senate_php: 0, bicam_php: 0 }, regional: { rows: 0, house_php: 0, senate_php: 0, bicam_php: 0 } },
};
const BR = (r: LeaderRegion) => (r as BicamLeaderRegion).bicam;
const CR = (r: LeaderRegion) => (r as BicamLeaderRegion).central;
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const php = (v: number | null | undefined) => formatValue(v ?? null, 'php');
const inProjects = (n: number) => `in ${plural(n, 'project', 'projects')}`;

/**
 * A row's figure in two parts (Jason, 2026-12-24: "We have bicam leaderboards that still use deo numbers without central
 * office … add the central and deo or legislative district amounts in the per leaderboard image as well so it's clear"):
 * the projects its DPWH district offices list (DEO) and the House bill's Central Office projects placed in its districts by
 * the place their titles name (Central). An office group's `bicam` block is its own projects, so the two add; a
 * legislative district's `bicam` block already holds both, so its DEO part is the rest.
 */
interface Parts { deo: number; central: number; total: number }
type Figure = (b: BicamBlock) => number;
function parts(e: LeaderEntry, f: Figure): Parts {
  const c = C(e);
  const cv = c ? f(c) : 0;
  if ((e as BicamPlacedEntry).placed) {
    const t = f(B(e));
    return { deo: t - cv, central: cv, total: t };
  }
  const d = f(B(e));
  return { deo: d, central: cv, total: d + cv };
}
const total = (e: LeaderEntry, f: Figure) => parts(e, f).total;
/** A region: its office groups' projects plus their districts' Central Office projects. */
function regionTotal(r: LeaderRegion, f: Figure): number | null {
  const b = BR(r);
  if (!b) return null;
  const c = CR(r);
  return f(b) + (c ? f(c) : 0);
}
/** "DEO ₱4.89B + Central ₱2.78B" (the parts add up to the row's amount); a change as "DEO +₱1.20B · Central −₱300M". */
function splitText(p: Parts, kind: 'php' | 'signed_php' | 'count'): string {
  return `DEO ${formatValue(p.deo, kind)} ${kind === 'signed_php' ? '·' : '+'} Central ${formatValue(p.central, kind)}`;
}
const split = (f: Figure, kind: 'php' | 'signed_php' | 'count' = 'php') => (e: LeaderEntry) => splitText(parts(e, f), kind);
/** A region's DEO and Central parts, for the line under its name. */
const regionSplit = (f: Figure, kind: 'php' | 'signed_php' = 'php') => (r: LeaderRegion) => {
  const b = BR(r);
  if (!b) return null;
  const c = CR(r);
  const d = f(b);
  const cv = c ? f(c) : 0;
  return splitText({ deo: d, central: cv, total: d + cv }, kind);
};

// What the boards rank, from a block.
const bicamOf: Figure = (b) => b.bicam_php;
const changeOf: Figure = (b) => b.bicam_php - b.house_php;
const restoredOf: Figure = (b) => b.put_back_php;
const restoredRowsOf: Figure = (b) => b.put_back_rows;
const leftOf: Figure = (b) => b.left_out_php;
const leftRowsOf: Figure = (b) => b.left_out_rows;
const removedOf: Figure = (b) => b.bicam_removed_php ?? 0;
const removedRowsOf: Figure = (b) => b.bicam_removed_rows ?? 0;
const addedOf: Figure = (b) => b.senate_kept_php + b.report_only_php + (b.nep_put_back_php ?? 0);
const insKeptOf: Figure = (b) => b.inserted_kept_php;
const insKeptRowsOf: Figure = (b) => b.inserted_kept_rows;
const overNepOf: Figure = (b) => b.bicam_php - (b.nep_php ?? 0);

const PEOPLE_NOTE = 'Amounts are for the DPWH office serving each legislative district, as the House bill lists it. The bicam report does not say why it restores, removes or changes a project, or who asked for it.';
const SHARED_NOTE = 'A DPWH office that serves several legislative districts is shown with all of them. Its amount is not split.';
const INSERTED_NOTE = '“Added by the House” means the House bill project has no matching line in the NEP: a candidate, not a confirmed insertion.';
/** Jason, 2026-12-24: "Let's change "put back" to "restored from house" if it was restored from house". */
const RESTORED_NOTE = '“Restored from House” means the House bill had the project, the Senate removed it, and the bicam report gives it an amount again. NEP projects the House bill dropped that the bicam report restores are “restored from NEP” and are not counted here.';
/** Left out, in Jason's words (2026-12-24): "cut by Senate from House, not restored in Bicam". */
const LEFT_OUT_NOTE = '“Left out” means the House bill had the project, the Senate removed it, and the bicam report does not restore it. House bill projects the Senate kept that the bicam report removes are not counted here; they count in the change from the House bill.';
const SCOPE_NOTE = 'Every DPWH project under the office in the House bill, the Senate’s version or the bicam report (Annex A-5). The House bill boards leave out projects whose office changed between the NEP and the House bill, so a few offices’ House bill totals differ slightly.';
const WHOLE_NOTE = 'The General Summary of the bicam report against the House bill, department by department, every line added up.';
const LINE_NOTE = 'A budget item is a program, activity or project with its expense class, added up across the places it lists (so a move from the Central Office to the regions shows as its net change). DPWH projects have their own boards and are left out.';
const PCT_FLOOR_NOTE = 'Only departments and funds with ₱1 billion or more in the House bill, so small budgets do not dominate.';
/** Every DEO board: the DEO's projects and its districts' Central Office projects, the two under each amount. */
const CENTRAL_NOTE = 'Each amount is the DEO’s own projects plus the DPWH Central Office projects placed in the districts it serves, as in the Legislative Districts list (by the place each title names); each row shows the two parts. Central Office projects the House bill doesn’t have, and those whose titles name no single district, are in neither.';
const REGION_CENTRAL_NOTE = 'Each region: its DEOs’ projects plus the Central Office projects whose titles name a district they serve.';
const DISTRICT_SPLIT_NOTE = 'Each row shows two parts: DEO, the projects district offices list for the district; Central, the Central Office projects whose titles name it.';
/** The boards whose projects the House bill doesn't have: a Central Office one is placed in no district. */
const UNPLACED_NOTE = 'Central Office projects the House bill doesn’t have are placed in no district (a project the House bill doesn’t have is placed by its office, and the Central Office serves no single district), so these amounts are the district offices’ only.';

/**
 * "Not in any district": what the Central Office and regional offices carry, less the Central Office projects the rows
 * count (placed in a district a DEO serves), for a DPWH board's footnote.
 */
function outside(d: LeaderboardData, what: Figure, text: (v: string) => string, kind: 'php' | 'signed_php' | 'count' = 'php'): string | null {
  const x = d as BicamLeaderboardData;
  const t = x.totals.bicam;
  if (!t) return null;
  const counted = x.entries.reduce((a, e) => {
    const c = C(e);
    return a + (c ? what(c) : 0);
  }, 0);
  const v = what(t.central) + what(t.other) - counted;
  return v ? text(formatValue(v, kind)) : null;
}
const changeOutside = (d: LeaderboardData) =>
  outside(d, changeOf, (v) => `Not in any district: ${v} change under the Central Office and regional offices.`, 'signed_php');

const houseToBicam = (r: WholeBillRow) => `${php(r.hgab3_php)} → ${php(r.bicam_php)}`;

const PLACED_NOTE = 'A district’s projects are placed as in the Legislative Districts list: a House bill project where the House bill’s cards place it (the place its title names, or a DPWH office that serves only that district), a project the House bill doesn’t have by its office when that office serves only one district. Each project counts once, so no amount is shared.';
const PLACED_PEOPLE_NOTE = 'A placement is where the documents put the work, not who asked for it. The representative shown holds the seat in the 20th Congress; nothing here says a representative requested, sponsored or controlled a project.';
/** "Not in any district": what no district holds (Central Office and shared-office projects whose titles name no one district). */
function notPlaced(d: LeaderboardData, what: (t: BicamPlacedSums) => number, text: (v: string) => string, kind: 'php' | 'signed_php' = 'php'): string | null {
  const t = (d as BicamLeaderboardData).totals.bicam?.not_placed;
  if (!t) return null;
  const v = what(t);
  return v ? text(formatValue(v, kind)) : null;
}

/**
 * Colours as the Senate boards' (Jason, 2026-11-25): what the bicam left out or removed is red (`tone: 'down'`), what it
 * restored or added green ('up'), changes by their sign, and "Biggest DPWH budgets" each office by its bicam amount against the
 * House bill's ('change').
 * Titles (Jason, 2026-12-23: "I want titles simplified … Make it straight forward", e.g. "BICAM REPORT" over "DPWH
 * budgets per region"): the kicker is only "Bicam report", the title a few plain words, no "How the bicam changed …";
 * the subtitle keeps the exact definition. Jason, 2026-12-24: "put back" is "restored from House" when the House bill had
 * it, and the district boards say "legislative district" ("Biggest DPWH budgets by legislative district", …). Every DEO,
 * region and legislative district board counts the Central Office projects placed in its districts and shows the DEO and
 * Central parts (`parts`), except those whose projects the House bill doesn't have, which no Central Office one reaches.
 */
const BOARDS_DEF: BoardDef[] = [
  // The big picture
  {
    id: 'regions-change', section: 'bicam-picture', kind: 'regions', value: 'signed_php', order: 'desc',
    kicker: 'Bicam report',
    title: 'DPWH budgets per region',
    subtitle: 'The bicam report’s DPWH projects minus the House bill’s, by region: its DEOs and the Central Office projects placed in their districts.',
    regionMetric: (r) => regionTotal(r, changeOf),
    regionDetail: regionSplit(changeOf, 'signed_php'),
    notes: [REGION_CENTRAL_NOTE, SCOPE_NOTE], regionFilter: false, residual: changeOutside,
  },
  {
    id: 'regions-put-back', section: 'bicam-picture', kind: 'regions', value: 'php', order: 'desc', tone: 'up',
    kicker: 'Bicam report',
    title: 'Restored from House per region',
    subtitle: 'House bill DPWH projects the Senate removed that the bicam report restores, by region: its DEOs and the Central Office projects placed in their districts.',
    regionMetric: (r) => regionTotal(r, restoredOf),
    regionDetail: regionSplit(restoredOf),
    notes: [REGION_CENTRAL_NOTE, RESTORED_NOTE, SCOPE_NOTE], regionFilter: false,
    residual: (d) => outside(d, restoredOf, (v) => `Not in any district: ${v} restored from House under the Central Office and regional offices.`),
  },
  {
    id: 'regions-left-out', section: 'bicam-picture', kind: 'regions', value: 'php', order: 'desc', tone: 'down',
    kicker: 'Bicam report',
    title: 'Left out per region',
    subtitle: 'House bill DPWH projects the Senate removed that the bicam report does not restore, by region: its DEOs and the Central Office projects placed in their districts.',
    regionMetric: (r) => regionTotal(r, leftOf),
    regionDetail: regionSplit(leftOf),
    notes: [REGION_CENTRAL_NOTE, LEFT_OUT_NOTE, SCOPE_NOTE], regionFilter: false,
    residual: (d) => outside(d, leftOf, (v) => `Not in any district: ${v} of House bill projects left out under the Central Office and regional offices.`),
  },

  // 2027: BICAM DPWH Projects
  {
    id: 'bicam-largest', section: 'bicam-dpwh', kind: 'ranking', value: 'php', order: 'desc', tone: 'change',
    kicker: 'Bicam report',
    title: 'Biggest DPWH budgets',
    subtitle: 'DPWH offices ranked by their projects in the bicam report plus the Central Office projects in the districts they serve.',
    metric: (e) => total(e, bicamOf), keep: (e) => total(e, bicamOf) > 0,
    detail: split(bicamOf),
    notes: [CENTRAL_NOTE, PEOPLE_NOTE, SHARED_NOTE, SCOPE_NOTE], regionFilter: true,
    residual: (d) => outside(d, bicamOf, (v) => `Not in any district: ${v} under the Central Office and regional offices.`),
  },
  {
    id: 'increase', section: 'bicam-dpwh', kind: 'ranking', value: 'signed_php', order: 'desc',
    kicker: 'Bicam report',
    title: 'Biggest DPWH increases',
    subtitle: 'Each office’s DPWH projects in the bicam report minus the House bill’s, with the Central Office projects in the districts it serves.',
    metric: (e) => total(e, changeOf), keep: (e) => total(e, changeOf) > 0,
    detail: split(changeOf, 'signed_php'),
    notes: [CENTRAL_NOTE, PEOPLE_NOTE, SHARED_NOTE, SCOPE_NOTE], regionFilter: true, residual: changeOutside,
  },
  {
    id: 'cuts', section: 'bicam-dpwh', kind: 'ranking', value: 'signed_php', order: 'asc',
    kicker: 'Bicam report',
    title: 'Biggest DPWH cuts',
    subtitle: 'DPWH offices whose projects, with the Central Office projects in the districts they serve, add up to less in the bicam report than in the House bill.',
    metric: (e) => total(e, changeOf), keep: (e) => total(e, changeOf) < 0,
    detail: split(changeOf, 'signed_php'),
    notes: [CENTRAL_NOTE, PEOPLE_NOTE, SHARED_NOTE, SCOPE_NOTE], regionFilter: true, residual: changeOutside,
  },
  {
    id: 'put-back', section: 'bicam-dpwh', kind: 'ranking', value: 'php', order: 'desc', tone: 'up',
    kicker: 'Bicam report',
    title: 'Biggest amounts restored from House',
    subtitle: 'House bill DPWH projects the Senate removed that the bicam report restores, by DPWH office, with the Central Office projects in the districts it serves.',
    metric: (e) => total(e, restoredOf), keep: (e) => total(e, restoredRowsOf) > 0,
    detail: split(restoredOf),
    notes: [CENTRAL_NOTE, RESTORED_NOTE, PEOPLE_NOTE, SHARED_NOTE], regionFilter: true,
    residual: (d) => outside(d, restoredOf, (v) => `Not in any district: ${v} restored from House under the Central Office and regional offices.`),
  },
  {
    id: 'put-back-count', section: 'bicam-dpwh', kind: 'ranking', value: 'count', order: 'desc', tone: 'up',
    kicker: 'Bicam report',
    title: 'Most projects restored from House',
    subtitle: 'House bill DPWH projects the Senate removed that the bicam report restores, counted by DPWH office, with the Central Office projects in the districts it serves.',
    metric: (e) => total(e, restoredRowsOf), keep: (e) => total(e, restoredRowsOf) > 0,
    detail: split(restoredRowsOf, 'count'),
    notes: [CENTRAL_NOTE, RESTORED_NOTE, PEOPLE_NOTE, SHARED_NOTE], regionFilter: true,
    residual: (d) => outside(d, restoredRowsOf, (v) => `Not in any district: ${v} projects restored from House under the Central Office and regional offices.`, 'count'),
  },
  {
    id: 'left-out', section: 'bicam-dpwh', kind: 'ranking', value: 'php', order: 'desc', tone: 'down',
    kicker: 'Bicam report',
    title: 'Biggest amounts left out',
    subtitle: 'House bill DPWH projects the Senate removed that the bicam report does not restore, by DPWH office, with the Central Office projects in the districts it serves.',
    metric: (e) => total(e, leftOf), keep: (e) => total(e, leftRowsOf) > 0,
    detail: split(leftOf),
    notes: [CENTRAL_NOTE, LEFT_OUT_NOTE, PEOPLE_NOTE, SHARED_NOTE, SCOPE_NOTE], regionFilter: true,
    residual: (d) => outside(d, leftOf, (v) => `Not in any district: ${v} of House bill projects left out under the Central Office and regional offices.`),
  },
  {
    id: 'senate-kept', section: 'bicam-dpwh', kind: 'ranking', value: 'php', order: 'desc', tone: 'up',
    kicker: 'Bicam report',
    title: 'Senate inserted projects',
    subtitle: 'DPWH projects the Senate inserted, with no House bill line, that stay in the bicam report, by DPWH office.',
    metric: (e) => B(e).senate_kept_php, keep: (e) => B(e).senate_kept_rows > 0,
    detail: (e) => inProjects(B(e).senate_kept_rows),
    notes: [UNPLACED_NOTE, PEOPLE_NOTE, SHARED_NOTE], regionFilter: true,
    residual: (d) => outside(d, (b) => b.senate_kept_php, (v) => `Not in any district: ${v} in Senate insertions kept under the Central Office and regional offices.`),
  },
  {
    id: 'report-only', section: 'bicam-dpwh', kind: 'ranking', value: 'php', order: 'desc', tone: 'up',
    kicker: 'Bicam report',
    title: 'New bicam inserted projects',
    subtitle: 'DPWH projects only the bicam report lists, in neither the House bill nor the Senate’s version, by DPWH office.',
    metric: (e) => B(e).report_only_php, keep: (e) => B(e).report_only_rows > 0,
    detail: (e) => inProjects(B(e).report_only_rows),
    notes: [UNPLACED_NOTE, PEOPLE_NOTE, SHARED_NOTE], regionFilter: true,
    residual: (d) => outside(d, (b) => b.report_only_php, (v) => `Not in any district: ${v} in projects new in the bicam report under the Central Office and regional offices.`),
  },
  {
    id: 'insertions-kept', section: 'bicam-dpwh', kind: 'ranking', value: 'php', order: 'desc',
    kicker: 'Bicam report',
    title: 'House-added projects kept',
    subtitle: 'House bill projects with no matching NEP line that stay in the bicam report, at its amount, by DPWH office, with the Central Office projects in the districts it serves.',
    metric: (e) => total(e, insKeptOf), keep: (e) => total(e, insKeptRowsOf) > 0,
    detail: split(insKeptOf),
    notes: [CENTRAL_NOTE, INSERTED_NOTE, PEOPLE_NOTE, SHARED_NOTE], regionFilter: true,
    residual: (d) => outside(d, insKeptOf, (v) => `Not in any district: ${v} in House insertions kept under the Central Office and regional offices.`),
  },
  {
    id: 'over-nep', section: 'bicam-dpwh', kind: 'ranking', value: 'signed_php', order: 'desc',
    kicker: 'Bicam report',
    title: 'Biggest increases over the NEP',
    subtitle: 'Each office’s DPWH projects in the bicam report minus the NEP’s, with the Central Office projects in the districts it serves.',
    metric: (e) => (B(e).nep_php != null ? total(e, overNepOf) : null),
    keep: (e) => B(e).nep_php != null && total(e, overNepOf) > 0,
    detail: split(overNepOf, 'signed_php'),
    notes: [CENTRAL_NOTE, 'The NEP figure is every NEP project under the office, including those the House bill dropped.', PEOPLE_NOTE, SHARED_NOTE],
    regionFilter: true,
  },

  // 2027: legislative districts in the bicam (the Legislative Districts list's placed projects)
  {
    id: 'districts-largest', section: 'bicam-districts', kind: 'ranking', entrySet: 'placed', value: 'php', order: 'desc', tone: 'change',
    kicker: 'Bicam report',
    title: 'Biggest DPWH budgets by legislative district',
    subtitle: 'Legislative districts ranked by the bicam report’s DPWH projects placed in them.',
    metric: (e) => total(e, bicamOf), keep: (e) => total(e, bicamOf) > 0,
    detail: split(bicamOf),
    notes: [DISTRICT_SPLIT_NOTE, PLACED_NOTE, PLACED_PEOPLE_NOTE], regionFilter: true,
    residual: (d) => notPlaced(d, (t) => t.bicam_php, (v) => `Not in any district: ${v} under the Central Office or a shared office, in no single district.`),
  },
  {
    id: 'districts-increase', section: 'bicam-districts', kind: 'ranking', entrySet: 'placed', value: 'signed_php', order: 'desc',
    kicker: 'Bicam report',
    title: 'Biggest legislative district increases',
    subtitle: 'The bicam report’s DPWH projects placed in each legislative district, over the House bill’s amounts for that district.',
    metric: (e) => total(e, changeOf), keep: (e) => total(e, changeOf) > 0,
    detail: split(changeOf, 'signed_php'),
    notes: [DISTRICT_SPLIT_NOTE, PLACED_NOTE, PLACED_PEOPLE_NOTE], regionFilter: true,
    residual: (d) => notPlaced(d, (t) => t.change_php, (v) => `Not in any district: the bicam report changes DPWH projects placed in no district by ${v}.`, 'signed_php'),
  },
  {
    id: 'districts-cuts', section: 'bicam-districts', kind: 'ranking', entrySet: 'placed', value: 'signed_php', order: 'asc',
    kicker: 'Bicam report',
    title: 'Biggest legislative district cuts',
    subtitle: 'Legislative districts whose placed DPWH projects add up to less in the bicam report than the House bill’s amounts.',
    metric: (e) => total(e, changeOf), keep: (e) => total(e, changeOf) < 0,
    detail: split(changeOf, 'signed_php'),
    notes: [DISTRICT_SPLIT_NOTE, PLACED_NOTE, PLACED_PEOPLE_NOTE], regionFilter: true,
    residual: (d) => notPlaced(d, (t) => t.change_php, (v) => `Not in any district: the bicam report changes DPWH projects placed in no district by ${v}.`, 'signed_php'),
  },
  {
    id: 'districts-put-back', section: 'bicam-districts', kind: 'ranking', entrySet: 'placed', value: 'php', order: 'desc', tone: 'up',
    kicker: 'Bicam report',
    title: 'Most amounts restored by legislative district',
    subtitle: 'House bill DPWH projects the Senate removed that the bicam report restores (restored from House), by the legislative district they are placed in.',
    metric: (e) => total(e, restoredOf), keep: (e) => P(e).put_back_rows > 0,
    detail: split(restoredOf),
    notes: [DISTRICT_SPLIT_NOTE, RESTORED_NOTE, PLACED_NOTE, PLACED_PEOPLE_NOTE], regionFilter: true,
    residual: (d) => notPlaced(d, (t) => t.put_back_php, (v) => `Not in any district: ${v} restored from House in projects placed in no district.`),
  },
  {
    id: 'districts-left-out', section: 'bicam-districts', kind: 'ranking', entrySet: 'placed', value: 'php', order: 'desc', tone: 'down',
    kicker: 'Bicam report',
    title: 'Most amounts left out by legislative district',
    subtitle: 'House bill DPWH projects the Senate removed that the bicam report does not restore, by the legislative district they are placed in.',
    metric: (e) => total(e, leftOf), keep: (e) => P(e).left_out_rows > 0,
    detail: split(leftOf),
    notes: [
      '“Left out” means the House bill had the project, the Senate removed it, and the bicam report does not restore it. House bill projects the Senate kept that the bicam report removes are on “Most amounts removed in the bicam by legislative district”.',
      DISTRICT_SPLIT_NOTE, PLACED_NOTE, PLACED_PEOPLE_NOTE,
    ],
    regionFilter: true,
    residual: (d) => notPlaced(d, (t) => t.left_out_php, (v) => `Not in any district: ${v} of House bill projects left out, placed in no district.`),
  },
  {
    id: 'districts-bicam-removed', section: 'bicam-districts', kind: 'ranking', entrySet: 'placed', value: 'php', order: 'desc', tone: 'down',
    kicker: 'Bicam report',
    title: 'Most amounts removed in the bicam by legislative district',
    subtitle: 'House bill DPWH projects the Senate kept that the bicam report removes, by the legislative district they are placed in.',
    metric: (e) => total(e, removedOf), keep: (e) => total(e, removedRowsOf) > 0,
    detail: split(removedOf),
    notes: [
      'Each project is in both the House bill and the Senate’s version; the bicam report has no amount for it. Projects the Senate removed that the bicam report does not restore are on “Most amounts left out by legislative district”.',
      DISTRICT_SPLIT_NOTE, PLACED_NOTE, PLACED_PEOPLE_NOTE,
    ],
    regionFilter: true,
    residual: (d) => notPlaced(d, (t) => t.bicam_removed_php ?? 0, (v) => `Not in any district: ${v} of House bill projects removed in the bicam, placed in no district.`),
  },
  {
    id: 'districts-added', section: 'bicam-districts', kind: 'ranking', entrySet: 'placed', value: 'php', order: 'desc', tone: 'up',
    kicker: 'Bicam report',
    title: 'Most DPWH budgets not in the House bill',
    subtitle: 'DPWH projects the House bill doesn’t have, inserted by the Senate or in the bicam report, by the legislative district they are placed in.',
    metric: (e) => total(e, addedOf), keep: (e) => P(e).added_rows > 0,
    detail: (e) => inProjects(P(e).added_rows),
    notes: [
      'Projects the House bill doesn’t have: inserted by the Senate (or restored from the NEP by the Senate) and kept, new in the bicam report, or NEP projects the bicam report restores (restored from NEP). Each is placed by its DPWH office when that office serves only one district.',
      UNPLACED_NOTE, PLACED_NOTE, PLACED_PEOPLE_NOTE,
    ],
    regionFilter: true,
    residual: (d) => notPlaced(d, (t) => t.added_php, (v) => `Not in any district: ${v} not in the House bill, under the Central Office or a shared office.`),
  },
  {
    id: 'districts-central', section: 'bicam-districts', kind: 'ranking', entrySet: 'placed', value: 'php', order: 'desc', tone: 'change',
    kicker: 'Bicam report',
    title: 'Central Office projects by legislative district',
    subtitle: 'DPWH Central Office projects in the bicam report, by the legislative district their titles name.',
    metric: (e) => P(e).by_office.central.bicam_php, keep: (e) => P(e).by_office.central.rows > 0,
    detail: (e) => inProjects(P(e).by_office.central.rows),
    notes: ['The Central Office lists these projects, not a district office; each is placed by the place its title names.', PLACED_NOTE, PLACED_PEOPLE_NOTE],
    regionFilter: true,
    residual: (d) => notPlaced(d, (t) => t.central_php, (v) => `Not in any district: ${v} of Central Office projects whose titles name no single district.`),
  },

  // 2027: the whole bill in the bicam
  {
    id: 'departments-increase', section: 'bicam-wholebill', kind: 'lines', value: 'signed_php', order: 'desc',
    kicker: 'Bicam report',
    title: 'Biggest department increases',
    subtitle: 'The bicam report minus the House bill for each department and fund (General Summary).',
    rowSet: 'departments', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php > 0, rowDetail: houseToBicam,
    notes: [WHOLE_NOTE], regionFilter: false,
  },
  {
    id: 'departments-cuts', section: 'bicam-wholebill', kind: 'lines', value: 'signed_php', order: 'asc',
    kicker: 'Bicam report',
    title: 'Biggest department cuts',
    subtitle: 'Departments and funds whose total is lower in the bicam report than in the House bill.',
    rowSet: 'departments', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php < 0, rowDetail: houseToBicam,
    notes: [WHOLE_NOTE], regionFilter: false,
  },
  {
    id: 'departments-increase-pct', section: 'bicam-wholebill', kind: 'lines', value: 'pct', order: 'desc',
    kicker: 'Bicam report',
    title: 'Biggest department increases, in %',
    subtitle: 'The bicam’s change as a share of each department’s House bill total.',
    rowSet: 'departments', rowMetric: (r) => r.delta_pct, rowKeep: (r) => r.hgab3_php >= 1_000_000_000 && r.delta_php > 0, rowDetail: houseToBicam,
    notes: [PCT_FLOOR_NOTE, WHOLE_NOTE], regionFilter: false,
  },
  {
    id: 'departments-cuts-pct', section: 'bicam-wholebill', kind: 'lines', value: 'pct', order: 'asc',
    kicker: 'Bicam report',
    title: 'Biggest department cuts, in %',
    subtitle: 'The bicam’s cut as a share of each department’s House bill total.',
    rowSet: 'departments', rowMetric: (r) => r.delta_pct, rowKeep: (r) => r.hgab3_php >= 1_000_000_000 && r.delta_php < 0, rowDetail: houseToBicam,
    notes: [PCT_FLOOR_NOTE, WHOLE_NOTE], regionFilter: false,
  },
  {
    id: 'agencies-increase', section: 'bicam-wholebill', kind: 'lines', value: 'signed_php', order: 'desc',
    kicker: 'Bicam report',
    title: 'Biggest agency increases',
    subtitle: 'The bicam report minus the House bill for each agency (General Summary).',
    rowSet: 'agencies', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php > 0, rowDetail: houseToBicam,
    notes: [WHOLE_NOTE], regionFilter: false,
  },
  {
    id: 'agencies-cuts', section: 'bicam-wholebill', kind: 'lines', value: 'signed_php', order: 'asc',
    kicker: 'Bicam report',
    title: 'Biggest agency cuts',
    subtitle: 'Agencies whose total is lower in the bicam report than in the House bill.',
    rowSet: 'agencies', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php < 0, rowDetail: houseToBicam,
    notes: [WHOLE_NOTE], regionFilter: false,
  },
  {
    id: 'lines-increase', section: 'bicam-wholebill', kind: 'lines', value: 'signed_php', order: 'desc',
    kicker: 'Bicam report',
    title: 'Biggest item increases',
    subtitle: 'The largest increases the bicam report makes to items already in the House bill, outside DPWH projects.',
    rowSet: 'lines', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php > 0 && r.status !== 'bicam_new', rowDetail: houseToBicam,
    notes: [LINE_NOTE], regionFilter: false,
  },
  {
    id: 'lines-cuts', section: 'bicam-wholebill', kind: 'lines', value: 'signed_php', order: 'asc',
    kicker: 'Bicam report',
    title: 'Biggest item cuts',
    subtitle: 'The largest cuts the bicam report makes to House bill items, outside DPWH projects.',
    rowSet: 'lines', rowMetric: (r) => r.delta_php, rowKeep: (r) => r.delta_php < 0, rowDetail: houseToBicam,
    notes: [LINE_NOTE], regionFilter: false,
  },
  {
    id: 'lines-new', section: 'bicam-wholebill', kind: 'lines', value: 'php', order: 'desc', tone: 'up',
    kicker: 'Bicam report',
    title: 'Biggest new items',
    subtitle: 'Budget items with no House bill amount: added by the Senate and kept, or new in the bicam report. Outside DPWH projects.',
    rowSet: 'lines', rowMetric: (r) => r.bicam_php ?? null, rowKeep: (r) => r.status === 'bicam_new' && (r.bicam_php ?? 0) > 0,
    rowDetail: (r) => (r.senate_php ? `Senate ${php(r.senate_php)}` : 'Only in the bicam report'),
    notes: [LINE_NOTE], regionFilter: false,
  },
];

/**
 * What each board's share image prints (hgab-share-render.ts, BoardShare), kept short so the image has room for more rows
 * (Jason, 2026-12-24: "reduce and tighten the disclaimer, it eats too much space so we can make room for more entries";
 * then "make the disclaimer smaller still and make things more compact"): one short disclaimer, one line on what DEO and
 * Central mean, a one-line source, and the compact footer (`compact`: smaller type). The page keeps every note.
 */
const SHARE_DISCLAIMER = 'Amounts belong to DPWH offices, not representatives; not proof of wrongdoing.';

/** A district board's image: that a placement is not a request. */
const PLACED_SHARE_DISCLAIMER = 'Placed where the documents put the work, not by who asked; not proof of wrongdoing.';
/** What the two parts under each amount are. */
const CENTRAL_SHARE_NOTE = 'DEO: the office’s projects. Central: Central Office projects whose titles name a district it serves.';
const DISTRICT_SHARE_NOTE = 'DEO: district offices’ projects placed here. Central: Central Office projects whose titles name the district.';
const UNPLACED_SHARE_NOTE = 'District offices only: Central Office projects not in the House bill are placed in no district.';
/** Boards whose projects the House bill doesn't have: no Central part. */
const UNPLACED_BOARDS = new Set(['senate-kept', 'report-only', 'districts-added']);

function shareOf(b: BoardDef): BoardShare {
  if (b.entrySet === 'placed') {
    return {
      source: 'Source: Bicam report (Annex A-5), House Bill 10858, Senate version; placed by title and DPWH office',
      path: (region) => bicamLeaderboardPath(b.id, { region: b.regionFilter ? region : null }),
      note: UNPLACED_BOARDS.has(b.id) ? UNPLACED_SHARE_NOTE : b.id === 'districts-central' ? '' : DISTRICT_SHARE_NOTE,
      disclaimer: PLACED_SHARE_DISCLAIMER,
      filePrefix: 'bettergov-bicam-2027',
      compact: true,
    };
  }
  return {
    source: b.kind === 'lines'
      ? 'Source: Bicam report (General Summary), House Bill 10858, Senate version'
      : 'Source: Bicam report (Annex A-5), House Bill 10858, Senate version',
    path: (region) => bicamLeaderboardPath(b.id, { region: b.regionFilter ? region : null }),
    note: b.kind !== 'ranking' ? '' : UNPLACED_BOARDS.has(b.id) ? UNPLACED_SHARE_NOTE : CENTRAL_SHARE_NOTE,
    disclaimer: SHARE_DISCLAIMER,
    filePrefix: 'bettergov-bicam-2027',
    compact: true,
  };
}

/**
 * The NEP, House bill, Senate and bicam amounts each image prints with its rows, for reference (as the Senate boards'
 * three; Jason, 2026-11-25: "for the graphic we need to show the nep, house, senate amounts so there's a reference").
 * An item with no House bill amount shows a dash there, and one the Senate did not have a dash for the Senate.
 */
const entryStages = (e: LeaderEntry): StageAmounts => ({ nep: B(e).nep_php, house: B(e).house_php, senate: B(e).senate_php, bicam: B(e).bicam_php });
/** A DEO board row: the DEO's and its districts' Central Office projects together, in each version. */
const withCentralStages = (e: LeaderEntry): StageAmounts => {
  const b = B(e);
  const c = C(e);
  if (!c) return entryStages(e);
  return {
    nep: b.nep_php == null && c.nep_php == null ? null : (b.nep_php ?? 0) + (c.nep_php ?? 0),
    house: b.house_php + c.house_php, senate: b.senate_php + c.senate_php, bicam: b.bicam_php + c.bicam_php,
  };
};
/** A region: its DEOs' and their districts' Central Office projects together, in each version. */
const regionStages = (r: LeaderRegion): StageAmounts | null => {
  const s = BR(r);
  if (!s) return null;
  const c = CR(r);
  if (!c) return { nep: s.nep_php, house: s.house_php, senate: s.senate_php, bicam: s.bicam_php };
  return {
    nep: s.nep_php == null && c.nep_php == null ? null : (s.nep_php ?? 0) + (c.nep_php ?? 0),
    house: s.house_php + c.house_php, senate: s.senate_php + c.senate_php, bicam: s.bicam_php + c.bicam_php,
  };
};
const rowStages = (r: WholeBillRow): StageAmounts => {
  const isNew = r.status === 'bicam_new';
  return { nep: r.nep_php, house: isNew ? null : r.hgab3_php, senate: isNew && !r.senate_php ? null : r.senate_php ?? null, bicam: r.bicam_php ?? null };
};
const DASH_NOTE = 'A dash (—) means that version has no matching item.';

function stagesOf(b: BoardDef): BoardStages {
  if (b.kind === 'regions') return { region: regionStages };
  if (b.kind === 'lines') return { row: rowStages, dropDetail: true, note: b.rowSet === 'lines' ? DASH_NOTE : undefined };
  // Every row's line under the value is its DEO and Central parts (or its project count), so the image keeps it. The
  // amounts in each version match the board: DEO + Central, except where no Central Office project is counted.
  return { entry: b.entrySet === 'placed' || UNPLACED_BOARDS.has(b.id) ? entryStages : withCentralStages };
}

/** Made once, so each board stays the same object (the image redraws on a new one). */
export const BICAM_BOARDS: readonly BoardDef[] = BOARDS_DEF.map((b) => ({ ...b, share: shareOf(b), stages: stagesOf(b) }));

export const bicamBoardById = (id: string | undefined) => (id ? BICAM_BOARDS.find((b) => b.id === id) : undefined);
