/**
 * The bicameral conference (`/bicam/2027`): every line of the FY2027 budget with its NEP, House bill, Senate and
 * bicameral amounts, line by line and project by project.
 *
 * Static data (R2 `bicam/2027/`, scripts/bicam/build_bicam.py): `overview.json` (the files: volumes, departments,
 * annexes, totals) and `d/<dept>.json` (one department's tree). **Since 2026-12-23 the bicam is final** (`BICAM_FINAL`):
 * every amount is the committee report's, in the static data like the House bill's and the Senate's (`b` on every line,
 * project and heading, `bicam` on agencies, departments and annexes; scripts/bicam/add_final.py). Before, the team
 * encoded it live: D1's edit log (src/worker/bicam.ts), an item's amount its newest entry's, else the starting
 * version's. The log stays as the history of how it was encoded; `staticValues` gives the page and the API the same
 * shape from the static amounts. Integer pesos throughout.
 */
import { dataUrl } from './data-url';

export const BICAM_FY = 2027;
export const BICAM_ROOT = `/bicam/${BICAM_FY}`;
/** The executive report on the committee report (BicamReport.tsx); public since 2026-12-29, linked from the House bill's review report. */
export const BICAM_REPORT_ROOT = `${BICAM_ROOT}/report`;
/** When both chambers ratified the bicameral conference committee report (budget-stage.ts's "Ratification"). */
export const BICAM_RATIFIED = '2026-12-23';
/** The encoders' own address: no site header, Clerk sign-in (Jason, 2026-12-11: "a different url"). */
export const BICAM_EDITOR_ROOT = `${BICAM_ROOT}/editor`;
/** "Live Bicam" while the conference sat; "Bicam" since it ended (Jason, 2026-12-15). */
export const BICAM_TITLE = 'Bicam';
export const BICAM_API = `/api/bicam/${BICAM_FY}`;
/**
 * The bicam is final (2026-12-23; Jason: "instead of edit entries it can now be hardcoded the same way with our house,
 * senate, versions ... This makes our bicam static from now on instead of relying on bicam_logs"): amounts come from
 * the static data, the pages don't poll the log, and the editor doesn't write.
 */
export const BICAM_FINAL = true;
const BASE = `bicam/${BICAM_FY}`;

export type Base = 'house' | 'senate';
export const BASE_LABEL: Record<Base, string> = { house: 'House bill', senate: 'Senate' };
/**
 * Until an admin chooses, amounts start from the House bill's (Jason, 2026-12-12: "let the numbers default to the hgab
 * version"; at first the Senate's).
 */
export const DEFAULT_BASE: Base = 'house';

// --------------------------------------------------------------------------------------------------------------------
// Static data

/** A line: an expense class at the deepest level the bill prints. */
export interface BLine {
  id: string;
  /** 1 personnel, 2 maintenance and other operating, 3 financial, 6 capital; 0 a reconciling line. */
  e: '0' | '1' | '2' | '3' | '6';
  n: number;
  h: number;
  s: number;
  /** The bicameral amount: the committee report's (scripts/bicam/add_final.py). */
  b: number;
  /** House bill page: [document, PDF page, printed page, line]. */
  p?: [string, number, number, number];
  /** NEP page: [document, PDF page, printed page]. */
  q?: [string, number, number];
  /** The Senate's Annex A page (PDF page) that prints this line's amendment. */
  sp?: number | null;
  /** The project annex this line is covered by. */
  z?: string;
  /** From the DepEd non-implementing schools list. */
  a?: 1;
  /** Only in: the NEP (the House dropped it), the House bill, the Senate (it inserts it); `rest`: the Senate's total
   *  less its lines; `projects`: a line made for projects the House bill has no line for; `bicam`: the bicameral
   *  matrix's change to a heading it gives only a total for, until its line items are out (scripts/bicam/unitemized-2027.json);
   *  `gaa`: a line the bicameral conference committee report (the GAA as enrolled) itemizes and no version here has
   *  (scripts/bicam/gaa-2027.json, 2026-12-23). */
  o?: 'nep' | 'house' | 'senate' | 'rest' | 'projects' | 'bicam' | 'gaa';
  /** The committee report's page: [GAA document, PDF page] (scripts/bicam/add_pages.py; add_gaa.py for `gaa` lines). */
  gp?: [string, number];
  /** A `bicam` line's matrix row, as printed. */
  m?: string;
  /** The projects the line breaks down into (farm-to-market roads, NIA, HFEP): its bicameral amount follows theirs. */
  pj?: BProject[];
}

/** A project in a project annex, in any version. */
export interface BProject {
  id: string;
  /** Title (the Senate's where it renames it), and the House bill's when different. */
  t: string;
  ht?: string;
  n: number;
  h: number;
  s: number;
  b: number;
  /** In the Senate's version: unchanged, renamed, raised, reduced, cut, added, restored (from the NEP), nep_only. */
  st?: string;
  r?: string;
  of?: string;
  hp?: [string, number];
  np?: [string, number];
  sp?: [string, number];
  /** A Senate insertion whose documents are pending. */
  u?: 1;
  /** `gaa`: in the bicameral conference committee report only (2026-12-23). */
  o?: 'gaa';
  /** The committee report's page: [GAA document, PDF page]. */
  gp?: [string, number];
  /** How the committee report prints it when it reworded it or split it into several lines (one per such line;
   *  scripts/bicam/relink-2027.json, add_pages.py). */
  gt?: string[];
  /** The number of lines the report prints it as, when it split it. */
  gs?: number;
}

export type BItem = BLine | BProject;
export const isProject = (x: BItem): x is BProject => 't' in x;

export interface BNode {
  k: string;
  l: string;
  n: number;
  h: number;
  s: number;
  b: number;
  c?: BNode[];
  x?: BItem[];
  new?: 1;
  /** The DPWH section built from its project annex. */
  pj?: 1;
}

export interface BAgency { id: string; no: string | null; name: string; nep: number; house: number; senate: number; bicam: number; new?: 1 }
export interface BDept {
  id: string; roman: string; name: string; volume: string; nep: number; house: number; senate: number;
  /** The committee report's total; `decided` items whose amount differs from the House bill's, `carried` the rest. */
  bicam: number; decided: number; carried: number;
  lines: number; projects: number; agencies: (BAgency & { tree: BNode[] })[];
}
export interface BDeptRow extends Omit<BDept, 'agencies'> { bytes: number; agencies: BAgency[] }
export interface BAnnex {
  key: string; title: string; dept: string; senate_doc: string; house_doc: string; projects: number;
  nep: number; house: number; senate: number; bicam: number; status: Record<string, number>;
}
export interface BOverview {
  schema: 1;
  built_at: string;
  fy: number;
  senate: { key: string; label: string; date: string; documents: { key: string; role: string; title: string }[] };
  /** The NEP's programmed total: Congress can't appropriate more than the President proposes. */
  cap: number;
  totals: { programmed: Record<'nep' | 'house' | 'senate' | 'bicam', number>; unprogrammed: Record<'nep' | 'house' | 'senate' | 'bicam', number> };
  /** Since the bicam is final: where its amounts come from, and the edit log they were frozen from. */
  final?: { source: string; set_on: string; log: { seq: number; at: string } };
  volumes: { key: string; name: string; depts: string[] }[];
  annexes: BAnnex[];
  depts: BDeptRow[];
  checks: string[];
}

const memo = new Map<string, Promise<unknown>>();
async function getJson<T>(path: string): Promise<T> {
  if (!memo.has(path)) {
    memo.set(path, fetch(dataUrl(`${BASE}/${path}`)).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
      return r.json();
    }).catch((e) => { memo.delete(path); throw e; }));
  }
  return memo.get(path) as Promise<T>;
}
export const loadOverview = () => getJson<BOverview>('overview.json');
export const loadDept = (id: string) => getJson<BDept>(`d/${id}.json`);

/** When the bicam's amounts were set: the last entry of the edit log they were frozen from. */
export const finalAt = (o: BOverview | null | undefined) => o?.final?.log.at ?? '2026-12-23T06:12:28.000Z';
/**
 * A department's static amounts in the shape the page and the API read (an item's "newest entry"): every line and
 * project at the committee report's amount, decided where it differs from the House bill's, carried over where it's the
 * same. A line its projects set has none of its own: it follows them, as it did in the log.
 */
export function staticValues(dept: BDept, at: string): Values {
  const m: Values = new Map();
  for (const a of dept.agencies) {
    for (const { x } of walkItems(a.tree)) {
      if (!isProject(x) && x.pj?.length) continue;
      m.set(x.id, { seq: 0, item: x.id, dept: dept.id, value: x.b, approved: x.b !== x.h ? 1 : 2, text: null, nep: x.n, house: x.h, senate: x.s, at });
    }
  }
  return m;
}

export const UNPROGRAMMED = 'unprogrammed-appropriations';

// --------------------------------------------------------------------------------------------------------------------
// Live data

export interface BEntry {
  seq: number;
  item: string;
  dept: string | null;
  label: string;
  value: number | null;
  /** 0 a draft; 1 decided by the conference; 2 carried over unchanged from the starting version. The public sees only
   *  approved (1 or 2) amounts. */
  approved?: 0 | 1 | 2;
  /** The item's approval before this entry (an entry that withdraws an approval reaches the public too). */
  prev_approved?: 0 | 1 | 2;
  text: string | null;
  prev: number | null;
  prev_text: string | null;
  nep: number | null;
  house: number | null;
  senate: number | null;
  /** Only for editors; the public's entries have neither. */
  note?: string;
  name?: string;
  at: string;
  undoes: number | null;
}
/** An item's newest entry. */
export type BValue = Pick<BEntry, 'seq' | 'item' | 'dept' | 'value' | 'approved' | 'text' | 'nep' | 'house' | 'senate' | 'name' | 'at' | 'note'>;
export interface BState { fy: number; seq: number; entries: number; items: BValue[]; recent: BEntry[] }
export interface BMe { editor: boolean; admin: boolean; name: string | null }

export class BicamApiError extends Error {
  status: number;
  code: string;
  body: Record<string, unknown>;
  constructor(status: number, code: string, msg: string, body: Record<string, unknown> = {}) {
    super(msg);
    this.status = status; this.code = code; this.body = body;
  }
}

async function api<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body) headers['Content-Type'] = 'application/json';
  const r = await fetch(`${BICAM_API}/${path}`, { ...init, headers, cache: 'no-store' });
  const body = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok) throw new BicamApiError(r.status, String(body.error ?? 'failed'), String(body.message ?? `The server answered ${r.status}.`), body);
  return body as T;
}
/** Reads: with an editor's token, every entry's encoder and note; without, what the public sees. */
export const fetchState = (token?: string | null) => api<BState>('state', {}, token);
export const fetchLogSince = (seq: number, token?: string | null) => api<{ entries: BEntry[]; more: boolean }>(`log?since=${seq}&limit=1000`, {}, token);
export const fetchLog = (q: { before?: number; item?: string; dept?: string; limit?: number }, token?: string | null) => {
  const p = new URLSearchParams();
  if (q.before != null) p.set('before', String(q.before));
  if (q.item) p.set('item', q.item);
  if (q.dept) p.set('dept', q.dept);
  p.set('limit', String(q.limit ?? 200));
  return api<{ entries: BEntry[]; more: boolean }>(`log?${p}`, {}, token);
};
export const fetchMe = (token: string | null) => api<BMe>('me', {}, token);
export interface EditBody {
  item: string; dept: string; label: string; nep: number; house: number; senate: number;
  value: number | null; approved: boolean; carried?: boolean; note: string; prev: number;
}
export const postEdit = (b: EditBody, token: string | null) =>
  api<{ entry: BEntry; unchanged?: boolean }>('edit', { method: 'POST', body: JSON.stringify(b) }, token);
export const postUndo = (seq: number, token: string | null) =>
  api<{ entry: BEntry }>('undo', { method: 'POST', body: JSON.stringify({ seq }) }, token);
export interface BulkEntry { item: string; label: string; nep: number; house: number; senate: number; value: number | null; prev: number }
/** Carries lines over at their starting amounts, or takes a carry-over back; at most 500 a call. */
export const postBulk = (dept: string, mode: 'carry' | 'uncarry', entries: BulkEntry[], token: string | null) =>
  api<{ entries: BEntry[]; written: number; skipped: string[] }>('bulk', { method: 'POST', body: JSON.stringify({ dept, mode, entries }) }, token);
/**
 * A department the conference decided but whose posting is delayed while the encoders reconcile it: the encoders'
 * toggle (Jason, 2026-12-13), and who set it when.
 */
export function delayedOf(values: Values, dept: string): BValue | null {
  const v = values.get(`set:delayed:${dept}`);
  return v && v.text === 'on' ? v : null;
}
export const DELAYED_LABEL = 'Decided, posting delayed';
export const DELAYED_TEXT =
  'The bicameral conference has decided this department’s budget. Posting it here is delayed while BetterGov reconciles ' +
  'the figures; until then its lines may still read as pending or carried over.';

export const postSetting = (key: string, value: Base | 'on' | null, prev: number, token: string | null) =>
  api<{ entry: BEntry }>('settings', { method: 'POST', body: JSON.stringify({ key, value, prev }) }, token);

/** Every item's newest entry, by item; settings included (`set:base`, `set:base:<dept>`). */
export type Values = Map<string, BValue>;
export function applyEntries(values: Values, entries: Iterable<BEntry | BValue>): Values {
  const next = new Map(values);
  for (const e of entries) {
    const cur = next.get(e.item);
    if (!cur || cur.seq < e.seq) next.set(e.item, e);
  }
  return next;
}

export function baseFor(values: Values, dept: string): Base {
  const d = values.get(`set:base:${dept}`)?.text;
  if (d === 'house' || d === 'senate') return d;
  const g = values.get('set:base')?.text;
  return g === 'house' || g === 'senate' ? g : DEFAULT_BASE;
}
export const globalBase = (values: Values): Base => {
  const g = values.get('set:base')?.text;
  return g === 'house' || g === 'senate' ? g : DEFAULT_BASE;
};
export const startOf = (x: { h: number; s: number }, base: Base) => (base === 'house' ? x.h : x.s);

/** An item's own bicameral amount: its newest entry's, else where it starts. */
export function itemValue(x: BItem, values: Values, base: Base): number {
  const v = values.get(x.id);
  if (v && v.value != null) return v.value;
  if (!isProject(x) && x.pj?.length) return lineFromProjects(x, values, base);
  return startOf(x, base);
}
/** A line its projects break down: where it starts, moved by what its projects move. */
export function lineFromProjects(x: BLine, values: Values, base: Base): number {
  let v = startOf(x, base);
  for (const p of x.pj ?? []) {
    const e = values.get(p.id);
    if (e && e.value != null) v += e.value - startOf(p, base);
  }
  return v;
}
export const isEdited = (x: BItem, values: Values) => values.get(x.id)?.value != null;
/** An encoder approved its amount (Jason, 2026-12-12: "a checkbox to approve it"). A line its projects set is approved
 *  when every one of them is. */
export function isApproved(x: BItem, values: Values): boolean {
  if (!isProject(x) && x.pj?.length) return x.pj.every((p) => isApproved(p, values));
  const v = values.get(x.id);
  return !!v && v.value != null && (v.approved === 1 || v.approved === 2);
}
/** Decided by the conference (a line its projects set: any of them). */
export function isDecided(x: BItem, values: Values): boolean {
  if (!isProject(x) && x.pj?.length) return x.pj.some((p) => isDecided(p, values));
  const v = values.get(x.id);
  return !!v && v.value != null && v.approved === 1;
}
/** Carried over unchanged (a line its projects set: all of them). */
export function isCarried(x: BItem, values: Values): boolean {
  if (!isProject(x) && x.pj?.length) return x.pj.every((p) => isCarried(p, values));
  const v = values.get(x.id);
  return !!v && v.value != null && v.approved === 2;
}
export const isEditable = (x: BItem) => isProject(x) || !x.pj?.length;

export interface Sums { n: number; h: number; s: number; b: number }
/** A node's NEP, House, Senate and bicameral totals, memoised per values map. */
export function nodeSums(node: BNode, values: Values, base: Base, cache: WeakMap<object, Sums>): Sums {
  const hit = cache.get(node);
  if (hit) return hit;
  const t: Sums = { n: node.n, h: node.h, s: node.s, b: 0 };
  for (const x of node.x ?? []) t.b += itemValue(x, values, base);
  for (const c of node.c ?? []) t.b += nodeSums(c, values, base, cache).b;
  cache.set(node, t);
  return t;
}

/**
 * What the conference has decided, for the public view (Jason, 2026-12-11: "it should be zeroed out or use '--' to
 * indicate that it's still pending"): only approved items count (2026-12-12), in the editor too (its progress). `b` their bicameral amounts, `h`/`s` the House
 * and Senate amounts of the same items (so a change is measured on what was decided), `k` how many are decided, `t` how
 * many there are.
 */
export interface Decided { b: number; h: number; s: number; k: number; c: number; t: number }
export const NONE: Decided = { b: 0, h: 0, s: 0, k: 0, c: 0, t: 0 };
const add = (a: Decided, d: Decided): Decided => ({ b: a.b + d.b, h: a.h + d.h, s: a.s + d.s, k: a.k + d.k, c: a.c + d.c, t: a.t + d.t });
export function itemDecided(x: BItem, values: Values): Decided {
  if (!isProject(x) && x.pj?.length) return x.pj.reduce((a, p) => add(a, itemDecided(p, values)), NONE);
  const e = values.get(x.id);
  if (!e || e.value == null || !(e.approved === 1 || e.approved === 2)) return { ...NONE, t: 1 };
  return { b: e.value, h: x.h, s: x.s, k: e.approved === 1 ? 1 : 0, c: e.approved === 2 ? 1 : 0, t: 1 };
}
export function nodeDecided(node: BNode, values: Values, cache: WeakMap<object, Decided>): Decided {
  const hit = cache.get(node);
  if (hit) return hit;
  let t = NONE;
  for (const x of node.x ?? []) t = add(t, itemDecided(x, values));
  for (const c of node.c ?? []) t = add(t, nodeDecided(c, values, cache));
  cache.set(node, t);
  return t;
}
/** A department's decisions from the log alone (each entry carries its item's House and Senate amounts). */
export function deptDecided(dept: string, values: Values): Decided {
  let t = NONE;
  for (const v of values.values()) {
    if (v.dept !== dept || v.value == null || !(v.approved === 1 || v.approved === 2) || v.item.startsWith('set:')) continue;
    t = add(t, { b: v.value, h: v.house ?? 0, s: v.senate ?? 0, k: v.approved === 1 ? 1 : 0, c: v.approved === 2 ? 1 : 0, t: 0 });
  }
  return t;
}
export const sumDecided = (ds: Decided[]) => ds.reduce(add, NONE);

/**
 * The public's amount for an item: its approved amount, else where it starts (a line its projects set: where it starts,
 * moved by its approved projects). The public's totals add these up: the whole budget as it stands, decided lines at
 * their decisions and the rest at their starting amounts (Jason, 2026-12-12: "it should sum all and not just the
 * changes"). A pending item itself still reads —.
 */
export function publicValue(x: BItem, values: Values, base: Base): number {
  if (!isProject(x) && x.pj?.length) {
    let v = startOf(x, base);
    for (const p of x.pj) {
      const e = values.get(p.id);
      if (e && e.value != null && (e.approved === 1 || e.approved === 2)) v += e.value - startOf(p, base);
    }
    return v;
  }
  const e = values.get(x.id);
  return e && e.value != null && (e.approved === 1 || e.approved === 2) ? e.value : startOf(x, base);
}
export interface PublicSums { b: number; k: number; c: number; t: number }
export function nodePublic(node: BNode, values: Values, base: Base, cache: WeakMap<object, PublicSums>): PublicSums {
  const hit = cache.get(node);
  if (hit) return hit;
  const r: PublicSums = { b: 0, k: 0, c: 0, t: 0 };
  for (const x of node.x ?? []) {
    const d = itemDecided(x, values);
    r.b += publicValue(x, values, base); r.k += d.k; r.c += d.c; r.t += d.t;
  }
  for (const c of node.c ?? []) {
    const d = nodePublic(c, values, base, cache);
    r.b += d.b; r.k += d.k; r.c += d.c; r.t += d.t;
  }
  cache.set(node, r);
  return r;
}

/**
 * A department's bicameral total without its file: where it starts plus what each of its edited items moves. Each entry
 * carries its item's House and Senate amounts, so any starting version works.
 */
/** A department's approvals from the log alone: decided by the conference, and carried over. */
export function approvalCounts(d: string | { id: string; decided?: number; carried?: number }, values: Values): { decided: number; carried: number } {
  // A department row of the static data counts them itself (the bicam is final).
  if (typeof d !== 'string' && d.decided != null) return { decided: d.decided, carried: d.carried ?? 0 };
  const dept = typeof d === 'string' ? d : d.id;
  let decided = 0; let carried = 0;
  for (const v of values.values()) {
    if (v.dept !== dept || v.value == null || v.item.startsWith('set:')) continue;
    if (v.approved === 1) decided++; else if (v.approved === 2) carried++;
  }
  return { decided, carried };
}

export function deptTotal(d: { id: string; house: number; senate: number; bicam?: number }, values: Values, approvedOnly = false): number {
  // The static data's (the bicam is final).
  if (BICAM_FINAL && d.bicam != null) return d.bicam;
  const base = baseFor(values, d.id);
  let t = base === 'house' ? d.house : d.senate;
  for (const v of values.values()) {
    if (v.dept !== d.id || v.value == null || v.item.startsWith('set:') || (approvedOnly && !(v.approved === 1 || v.approved === 2))) continue;
    t += v.value - ((base === 'house' ? v.house : v.senate) ?? 0);
  }
  return t;
}
export function editedCount(dept: string, values: Values, approvedOnly = false): number {
  let n = 0;
  for (const v of values.values()) {
    if (v.dept === dept && v.value != null && !v.item.startsWith('set:') && (!approvedOnly || v.approved === 1 || v.approved === 2)) n++;
  }
  return n;
}

// --------------------------------------------------------------------------------------------------------------------
// Numbers

const fmt = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 });
export const peso = (v: number | null | undefined) => (v == null ? '—' : fmt.format(v));
export function short(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (a >= 1e12) return `${sign}₱${(a / 1e12).toFixed(3)}T`;
  if (a >= 1e9) return `${sign}₱${(a / 1e9).toFixed(a >= 1e11 ? 0 : 2)}B`;
  if (a >= 1e6) return `${sign}₱${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`;
  if (a >= 1e3) return `${sign}₱${(a / 1e3).toFixed(0)}K`;
  return `${sign}₱${a}`;
}
export const signedShort = (v: number) => (v === 0 ? '0' : v > 0 ? `+${short(v)}` : short(v));

/**
 * What an editor typed, in pesos: "1,234,000", "1.5B", "250M", "75k"; a leading "=" or "+"/"-" before a number is a
 * change to `from` ("+5M" adds ₱5M). Null when it isn't a number.
 */
export function parseAmount(raw: string, from: number): number | null {
  const s = raw.trim().replace(/[₱,\s]/g, '').replace(/^php/i, '');
  if (!s) return null;
  const m = /^([+-]?)(\d+(?:\.\d+)?)([kmbt]?)$/i.exec(s);
  if (!m) return null;
  const mult = { '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[m[3].toLowerCase() as '' | 'k' | 'm' | 'b' | 't'];
  const v = Math.round(Number(m[2]) * mult);
  if (!Number.isSafeInteger(v)) return null;
  return m[1] === '+' ? from + v : m[1] === '-' ? from - v : v;
}

export const CLASS_LABEL: Record<string, string> = { '0': '', '1': 'PS', '2': 'MOOE', '3': 'FinEx', '6': 'CO' };
export const STATUS_LABEL: Record<string, string> = {
  unchanged: 'Same in both', renamed: 'Wording edited by the Senate (same amount)', raised: 'Raised by the Senate', reduced: 'Reduced by the Senate',
  cut: 'Removed by the Senate', added: 'Inserted by the Senate', restored: 'Restored from NEP by the Senate', nep_only: 'NEP only',
};

/**
 * What the bicameral conference did with a project, against the House bill and the Senate's version (Jason, 2026-12-23:
 * "we have the label "Removed by the Senate" but which eventually made it to bicam, we need to add multiple labels for
 * those various transitions"). From the four amounts; null where there's nothing to say (the same in all three, or in
 * the NEP only and not in the report). The Senate's own step keeps its label (`st`, STATUS_LABEL).
 */
export type BicamMove =
  | 'put_back' | 'put_back_nep' | 'stays_removed' | 'removed' | 'kept_insertion' | 'insertion_new_amount' | 'added'
  | 'senate_amount' | 'house_amount' | 'new_amount';
export function bicamMove(x: { n: number; h: number; s: number; b: number }, b = x.b): BicamMove | null {
  const { n, h, s } = x;
  if (!h && !s) return b ? (n ? 'put_back_nep' : 'added') : null;
  if (!b) return h && !s ? 'stays_removed' : 'removed';
  if (h && !s) return 'put_back';
  if (!h) return b === s ? 'kept_insertion' : 'insertion_new_amount';
  if (b === h && b === s) return null;
  if (b === s) return 'senate_amount';
  if (b === h) return 'house_amount';
  return 'new_amount';
}
/** In the order the filter lists them. */
export const MOVE_LABEL: Record<BicamMove, string> = {
  put_back: 'Restored from House',
  stays_removed: 'Stays removed in the bicam',
  removed: 'Removed in the bicam',
  kept_insertion: 'Kept in the bicam',
  insertion_new_amount: 'Kept in the bicam, new amount',
  senate_amount: 'Senate amount in the bicam',
  house_amount: 'House amount in the bicam',
  new_amount: 'New amount in the bicam',
  put_back_nep: 'Restored from NEP',
  added: 'Bicam report only',
};
/** The labels, grouped as the filters list them (the annexes; the report's Insertions page). */
export const MOVE_GROUPS: ReadonlyArray<{ title: string; keys: BicamMove[] }> = [
  { title: 'Removed by the Senate', keys: ['put_back', 'stays_removed'] },
  { title: 'In the Senate’s version', keys: ['removed', 'kept_insertion', 'insertion_new_amount'] },
  { title: 'The House bill and the Senate differ', keys: ['senate_amount', 'house_amount', 'new_amount'] },
  { title: 'Neither the House bill nor the Senate', keys: ['put_back_nep', 'added'] },
];
export const MOVE_TITLE: Record<BicamMove, string> = {
  put_back: 'The House bill had it and the Senate removed it; the bicam report restores it.',
  stays_removed: 'The Senate removed it, and the bicam report doesn’t have it either.',
  removed: 'In the Senate’s version, but not in the bicam report.',
  kept_insertion: 'In the Senate’s version but not the House bill (inserted, or restored from the NEP, by the Senate); the bicam report keeps it at the Senate’s amount.',
  insertion_new_amount: 'In the Senate’s version but not the House bill (inserted, or restored from the NEP, by the Senate); the bicam report keeps it at another amount.',
  senate_amount: 'The House bill and the Senate differ; the bicam report takes the Senate’s amount.',
  house_amount: 'The House bill and the Senate differ; the bicam report takes the House bill’s amount.',
  new_amount: 'The bicam report’s amount is neither the House bill’s nor the Senate’s.',
  put_back_nep: 'In the NEP only (neither the House bill nor the Senate had it); the bicam report restores it.',
  added: 'In the bicameral conference committee report (the GAA as enrolled), but not a project in the NEP, the House bill or the Senate’s version as we read them: the conference added it, or renamed or moved one of theirs.',
};

export const pdfHref = (doc: string, page: number) => {
  const folder = doc.startsWith('senate-') ? 'senate/2027/pdf' : doc.startsWith('gaa2027-') ? 'bicam/2027/pdf' : 'hgab/2027/pdf';
  return `${dataUrl(`${folder}/${doc}.pdf`)}#page=${page}`;
};
export const senateDocKey = (o: BOverview, role: string) => o.senate.documents.find((d) => d.role === role)?.key ?? null;

/** Every item of a department, depth first, with its node path. */
export function* walkItems(nodes: BNode[], path: BNode[] = []): Generator<{ x: BItem; path: BNode[]; parent?: BLine }> {
  for (const n of nodes) {
    const here = [...path, n];
    for (const x of n.x ?? []) {
      yield { x, path: here };
      if (!isProject(x)) for (const p of x.pj ?? []) yield { x: p, path: here, parent: x };
    }
    if (n.c) yield* walkItems(n.c, here);
  }
}

/** How an item reads in the log: its heading path's last two labels and its class, or a project's title. */
export function itemLabel(x: BItem, path: BNode[], agency: string): string {
  if (isProject(x)) return x.t;
  const heads = path.slice(-3).map((n) => n.l).join(' › ');
  return [agency, heads, CLASS_LABEL[x.e]].filter(Boolean).join(' › ');
}
