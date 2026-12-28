/**
 * Bicam ("Live Bicam" until the conference ended, 2026-12-15): the FY2027 budget line by line, the NEP, the House bill and the Senate's version beside the bicameral
 * amount ("Bicam"; Jason first called it SGAB, then "change the sgab to just bicam") the team encodes, live. Jason, 2026-12-11: "a line by line encoder of the adjustments to be made during
 * the bicam ... display the NEP, HGAB, SENATE, then the SGAB (bicam) value ... defaulted to its HGAB or Senate values",
 * the annexes too ("ALL items from the versions ... even if they're removed"), every edit logged, "navigatable per how
 * the files are"; then "a public view and editor view", the editor "does not need the header and have a different url",
 * and "make the input visible immediately instead of inline editing".
 *
 * One component, two modes:
 *   public  /bicam/2027[/d/<dept> | /annex/<key> | /changes]          the site's header, read only, no encoder's names
 *   editor  /bicam/2027/editor[/d/<dept> | /annex/<key> | /log]       no site header, Clerk sign-in, an input per amount
 * Pages: src/pages/Bicam.tsx (public), src/pages/BicamEditor.tsx (the sign-in gate). Data: src/lib/bicam.ts;
 * docs/bicam-2027.md.
 */
import {
  createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type KeyboardEvent as ReactKeyboardEvent, type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BicamHeader } from './BicamBits';
import SiteFooter from './SiteFooter';
import { Check, Dropdown, PanelFoot } from './FilterDropdown';
import { PageChanges } from './PageChanges';
import { useMember } from '../lib/hgab-review-member';
import type { PageChange } from '../lib/page-changes';
import {
  BASE_LABEL, BICAM_EDITOR_ROOT, BICAM_FINAL, BICAM_ROOT, BICAM_TITLE, BicamApiError, finalAt, staticValues, CLASS_LABEL, STATUS_LABEL, UNPROGRAMMED,
  bicamMove, MOVE_GROUPS, MOVE_LABEL, MOVE_TITLE, type BicamMove,
  applyEntries, baseFor, deptDecided, deptTotal, editedCount, itemDecided, nodeDecided, sumDecided, fetchLog, fetchLogSince, fetchMe, fetchState, globalBase, isEditable,
  isApproved, isCarried, isDecided, isEdited, isProject, itemLabel, approvalCounts, postBulk, nodePublic, publicValue, itemValue, loadDept, loadOverview, nodeSums, parseAmount, pdfHref, peso, postEdit,
  postSetting, postUndo, short, signedShort, startOf, walkItems,
  type BAnnex, type BDept, type BEntry, type BItem, type BLine, type BMe, type BNode, type BOverview, type BProject,
  DELAYED_LABEL, DELAYED_TEXT, delayedOf,
  type Base, type Decided, type PublicSums, type Sums, type Values,
} from '../lib/bicam';
import '../bicam.css';

export type BicamMode = 'public' | 'editor';

/** Corrections to a department page's figures (and its annex's, which reads the same file), newest first. */
const PAGE_CHANGES: Record<string, readonly PageChange[]> = {
  'department-of-public-works-and-highways': [
    {
      date: '2026-12-28',
      text: 'DPWH’s projects now sit under the headings the bicam report prints them under (Volume I-C): its seven programs, then activity, region and office, with Central Office projects under National Capital Region as the report prints them. They sat under the House bill’s and the Senate’s headings, some of them under a second, all-capitals “CONVERGENCE AND SPECIAL SUPPORT PROGRAM”. Multi-Purpose Buildings/Facilities to support Social Services: ₱98,714,674,000, the report’s figure, was ₱83,546,744,000 plus ₱14,757,930,000 under the second heading. Network Development ₱100.98B, was ₱113.75B; Bridge ₱37.00B, was ₱38.51B; Flood Management ₱87.85B, was ₱89.29B plus ₱150M under a heading of its own; Convergence and Special Support ₱275.41B, was ₱237.16B plus ₱37.55B; Asset Preservation ₱84.10B, was ₱84.07B; Locally-Funded Projects ₱8.09B, was ₱8.06B as “Local Program”. Foreign-Assisted Projects (₱15.65B) get their own program, as in the report; they sat under the programs they fund and a “National Building Program” heading. Every program equals the report’s Volume I-C total, and every activity, region and office equals Volume I-B’s. One road follows Volume I-B: Olutanga’s ₱35M circumferential road, which Volume I-C prints under Region XI and Volume I-B under Region IX. The DPWH total and every project’s amount don’t change, nor do the DPWH list, districts and leaderboards.',
    },
  ],
};

// --------------------------------------------------------------------------------------------------------------------
// Live state

interface Paths { root: string; dept: (id: string) => string; annex: (key: string) => string; log: string }
interface Live {
  mode: BicamMode;
  editorView: boolean;
  paths: Paths;
  overview: BOverview | null;
  error: string | null;
  values: Values;
  recent: BEntry[];
  seq: number;
  entries: number;
  online: boolean;
  me: BMe | null;
  canEdit: boolean;
  /** Items others changed in the last seconds, for a flash. */
  flashes: Map<string, number>;
  token: () => Promise<string | null>;
  /** Sets an amount (a draft) or, with `approved`, approves (or withdraws approval of) one. */
  edit: (x: BItem, dept: string, label: string, value: number | null, opts?: { note?: string; approved?: boolean }) => Promise<boolean>;
  undo: (seq: number) => Promise<boolean>;
  /** Carries lines over at their starting amounts (approved, not decided), or takes a carry-over back. */
  carry: (dept: string, list: { x: BItem; label: string }[], mode: 'carry' | 'uncarry') => Promise<void>;
  /** A setting: `base…` (admins), `delayed:<dept>` (any encoder). */
  setBase: (key: string, value: Base | 'on' | null) => Promise<void>;
  toast: (msg: string, kind?: 'ok' | 'error') => void;
  /** A department's file; with the bicam final, its static amounts join `values`. */
  loadDept: (id: string) => Promise<BDept>;
}
const LiveContext = createContext<Live | null>(null);
const useLive = () => useContext(LiveContext)!;

function useBicamLive(mode: BicamMode): Live & { toasts: { id: number; msg: string; kind: string }[] } {
  const member = useMember();
  const editorView = mode === 'editor';
  const [overview, setOverview] = useState<BOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Values>(new Map());
  const [pending, setPending] = useState<Map<string, { value: number | null; approved: 0 | 1 }>>(new Map());
  const [recent, setRecent] = useState<BEntry[]>([]);
  // The bicam is final: nothing to connect to, so it starts online.
  const [online, setOnline] = useState(BICAM_FINAL);
  const [me, setMe] = useState<BMe | null>(null);
  const [flashes, setFlashes] = useState<Map<string, number>>(new Map());
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: string }[]>([]);
  const [entries, setEntries] = useState(0);
  const seqRef = useRef(0);
  const mine = useRef(new Set<number>());
  const [seq, setSeq] = useState(0);
  const overviewRef = useRef<BOverview | null>(null);

  // The editor's session token (locally without Clerk, "dev"); the public sends none.
  const token = useCallback(async (): Promise<string | null> => {
    if (!editorView) return null;
    if (!member.enabled) return 'dev';
    return member.userId ? member.getToken() : null;
  }, [editorView, member]);

  const toast = useCallback((msg: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, msg, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 8000 : 3500);
  }, []);

  const take = useCallback((es: BEntry[]) => {
    if (!es.length) return;
    setValues((v) => applyEntries(v, es));
    setRecent((r) => [...[...es].reverse(), ...r].filter((e, i, a) => a.findIndex((y) => y.seq === e.seq) === i).slice(0, 50));
    const top = Math.max(...es.map((e) => e.seq));
    if (top > seqRef.current) { setEntries((n) => n + es.filter((e) => e.seq > seqRef.current).length); seqRef.current = top; setSeq(top); }
    const theirs = es.filter((e) => !mine.current.has(e.seq));
    if (theirs.length) {
      const now = Date.now();
      setFlashes((f) => { const n = new Map(f); for (const e of theirs) n.set(e.item, now); return n; });
    }
  }, []);

  useEffect(() => {
    let off = false;
    loadOverview().then((o) => { if (!off) { overviewRef.current = o; setOverview(o); } }).catch((e) => { if (!off) setError(String(e.message ?? e)); });
    // The bicam is final: its amounts are in the static data; the log isn't read.
    if (BICAM_FINAL) return () => { off = true; };
    (async () => {
      try {
        const s = await fetchState(await token());
        if (off) return;
        setValues(applyEntries(new Map(), s.items));
        setRecent(s.recent);
        setEntries(s.entries);
        seqRef.current = s.seq; setSeq(s.seq);
        setOnline(true);
      } catch (e) {
        if (!off) { setOnline(false); setError(e instanceof BicamApiError ? e.message : String(e)); }
      }
    })();
    return () => { off = true; };
  }, [token]);

  // Live: new entries every few seconds (the public's less often, and through the edge cache; less in a background tab).
  useEffect(() => {
    if (BICAM_FINAL) return;
    let stop = false;
    let timer = 0;
    const every = editorView ? 4000 : 10000;
    const tick = async () => {
      if (stop) return;
      try {
        const { entries: es } = await fetchLogSince(seqRef.current, await token());
        take(es);
        setOnline(true);
      } catch {
        setOnline(false);
      }
      timer = window.setTimeout(tick, document.hidden ? 30000 : every);
    };
    timer = window.setTimeout(tick, every);
    return () => { stop = true; window.clearTimeout(timer); };
  }, [take, token, editorView]);

  // Flashes fade.
  useEffect(() => {
    if (!flashes.size) return;
    const t = window.setTimeout(() => setFlashes((f) => {
      const now = Date.now();
      const n = new Map([...f].filter(([, at]) => now - at < 6000));
      return n.size === f.size ? f : n;
    }), 2000);
    return () => window.clearTimeout(t);
  }, [flashes]);

  // Who is editing: checked by the Worker. Only the editor asks.
  useEffect(() => {
    if (!editorView) return;
    let off = false;
    (async () => {
      try {
        const m = await fetchMe(await token());
        if (!off) setMe(m);
      } catch {
        if (!off) setMe({ editor: false, admin: false, name: null });
      }
    })();
    return () => { off = true; };
  }, [editorView, token]);

  const effective = useMemo(() => {
    if (!pending.size) return values;
    const n = new Map(values);
    for (const [item, p] of pending) {
      const cur = n.get(item);
      n.set(item, { ...(cur ?? { seq: 0, item, dept: null, text: null, nep: null, house: null, senate: null, at: '' }), ...p });
    }
    return n;
  }, [values, pending]);

  const edit = useCallback(async (x: BItem, dept: string, label: string, value: number | null, opts: { note?: string; approved?: boolean } = {}) => {
    const cur = values.get(x.id);
    const note = opts.note ?? '';
    // A new amount is a draft: setting one clears an approval; approving names the amount it approves.
    const approved = !!opts.approved && value != null;
    if ((cur?.value ?? null) === value && ((cur?.approved ?? 0) > 0) === approved && !note) return true;
    setPending((p) => new Map(p).set(x.id, { value, approved: approved ? 1 : 0 }));
    try {
      const r = await postEdit({ item: x.id, dept, label, nep: x.n, house: x.h, senate: x.s, value, approved, note, prev: cur?.seq ?? 0 }, await token());
      mine.current.add(r.entry.seq);
      take([r.entry]);
      return true;
    } catch (e) {
      if (e instanceof BicamApiError && e.status === 409 && e.body.current) {
        take([e.body.current as BEntry]);
        toast(e.message, 'error');
      } else {
        toast(e instanceof Error ? e.message : String(e), 'error');
      }
      return false;
    } finally {
      setPending((p) => { const n = new Map(p); n.delete(x.id); return n; });
    }
  }, [values, take, toast, token]);

  const undo = useCallback(async (s: number) => {
    try {
      const r = await postUndo(s, await token());
      mine.current.add(r.entry.seq);
      take([r.entry]);
      toast('Undone.');
      return true;
    } catch (e) {
      if (e instanceof BicamApiError && e.body.current) take([e.body.current as BEntry]);
      toast(e instanceof Error ? e.message : String(e), 'error');
      return false;
    }
  }, [take, toast, token]);

  const carry = useCallback(async (dept: string, list: { x: BItem; label: string }[], mode: 'carry' | 'uncarry') => {
    const base = baseFor(values, dept);
    const entries = list.map(({ x, label }) => ({
      item: x.id, label, nep: x.n, house: x.h, senate: x.s,
      value: mode === 'carry' ? startOf(x, base) : null, prev: values.get(x.id)?.seq ?? 0,
    }));
    let written = 0; let skipped = 0;
    try {
      for (let i = 0; i < entries.length; i += 400) {
        const r = await postBulk(dept, mode, entries.slice(i, i + 400), await token());
        for (const e of r.entries) mine.current.add(e.seq);
        take(r.entries);
        written += r.written; skipped += r.skipped.length;
        if (entries.length > 400) toast(`${mode === 'carry' ? 'Carrying over' : 'Taking back'}: ${Math.min(i + 400, entries.length).toLocaleString()} of ${entries.length.toLocaleString()}…`);
      }
      toast(`${mode === 'carry' ? 'Carried over' : 'Took back the carry-over of'} ${written.toLocaleString()} ${written === 1 ? 'line' : 'lines'}${skipped ? `; ${skipped.toLocaleString()} changed meanwhile and were left as they are` : ''}.`);
    } catch (e) {
      toast(`${e instanceof Error ? e.message : String(e)}${written ? ` (${written.toLocaleString()} done before it stopped)` : ''}`, 'error');
    }
  }, [values, take, toast, token]);

  const setBase = useCallback(async (key: string, value: Base | 'on' | null) => {
    try {
      const r = await postSetting(key, value, values.get(`set:${key}`)?.seq ?? 0, await token());
      mine.current.add(r.entry.seq);
      take([r.entry]);
    } catch (e) {
      if (e instanceof BicamApiError && e.body.current) take([e.body.current as BEntry]);
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  }, [values, take, toast, token]);

  const loadDeptLive = useCallback(async (id: string) => {
    const d = await loadDept(id);
    if (BICAM_FINAL) {
      const sv = staticValues(d, finalAt(overviewRef.current));
      setValues((v) => { const n = new Map(v); for (const [k, e] of sv) n.set(k, e); return n; });
    }
    return d;
  }, []);

  const paths = useMemo<Paths>(() => {
    const root = editorView ? BICAM_EDITOR_ROOT : BICAM_ROOT;
    return { root, dept: (id) => `${root}/d/${id}`, annex: (key) => `${root}/annex/${key}`, log: `${root}/${editorView ? 'log' : 'changes'}` };
  }, [editorView]);

  return {
    mode, editorView, paths, overview, error, values: effective, recent, seq, entries, online, me,
    canEdit: !BICAM_FINAL && editorView && !!me?.editor, flashes, token, edit, undo, carry, setBase, toast, toasts, loadDept: loadDeptLive,
  };
}

// --------------------------------------------------------------------------------------------------------------------
// Small parts

const SMALL = new Set(['of', 'and', 'the', 'for', 'in', 'on', 'to', 'a']);
function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().split(/(\s+)/).map((w, i) => (i > 0 && SMALL.has(w) ? w : w.replace(/(^\(?|-)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()))).join('')
    .replace(/\b(Dpwh|Deped|Doh|Da|Dar|Dilg|Dotr|Dswd|Ict|Nia|Afp|Ndrrm|Sucs?|Lgus?)\b/g, (m) => m.toUpperCase());
}

function ago(at: string): string {
  const s = Math.max(0, (Date.now() - Date.parse(at)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

function Diff({ v }: { v: number }) {
  if (v === 0) return <span className="bc-diff bc-diff-zero">0</span>;
  return <span className={`bc-diff ${v > 0 ? 'bc-up' : 'bc-down'}`}>{signedShort(v)}</span>;
}

// Final (Jason, 2026-12-23: "replace the "decided" with what actually changed in the bicam report"): readers see
// changed / unchanged, the committee report's amount against the House bill's; decided / carried over were the
// encoders' approvals while the conference sat (the log and the editor keep them).
const W = BICAM_FINAL
  ? { k: 'changed', K: 'Changed', c: 'unchanged', C: 'Unchanged' }
  : { k: 'decided', K: 'Decided', c: 'carried over', C: 'Carried over' };

/**
 * The public's bicameral cells. A total is the whole amount as it stands: decided lines at their decisions, the rest at
 * their starting amounts (Jason, 2026-12-12: "it should sum all and not just the changes"), with how much is decided;
 * grey while nothing under it is. A line not decided yet carries over its starting amount, in grey ("the pending lines
 * can carry over the previous values now"; it read — before).
 */
function PublicCells({ b, h, s, k, c = 0, of, item = false, bold = false }: {
  b: number; h: number; s: number; k: number; c?: number; of?: number; item?: boolean; bold?: boolean;
}) {
  // Final: an item's highlight says it changed; "unchanged" under 66,823 amounts would only be noise.
  const caption = item ? (c && !BICAM_FINAL ? 'carried over' : null) : approvalCaption(k, c, of);
  return (<>
    <td className={`num bc-col-bicam ${bold ? 'bc-sum' : ''} ${!k && !c ? 'bc-unset' : ''} ${item && k ? 'bc-decided' : ''}`}
      title={BICAM_FINAL ? (item ? (k ? 'Changed in the bicam report: it differs from the House bill’s amount' : 'Unchanged: the House bill’s amount')
        : 'The bicam report’s amounts, added up')
        : item ? (k ? 'Decided by the bicameral conference' : c ? 'Approved, carried over unchanged from where it starts' : 'Not decided yet: carried over from where it starts')
        : 'Decided lines at their decisions, the rest at their starting amounts'}>
      {peso(b)}
      {caption && <span className="bc-who">{caption}</span>}
    </td>
    <td className="num"><Diff v={b - h} /></td><td className="num"><Diff v={b - s} /></td>
  </>);
}

/**
 * Carry a group over (Jason, 2026-12-13: "agencies/groups that aren't debated. We need to mass approve them as well but
 * not as 'decided' but rather as carried over from the previous version"): every pending line under a heading or an
 * agency, at its starting amount. Lines already approved, and lines with a draft, are left as they are. And back.
 */
function CarryButtons({ nodes, dept, agency, label, base }: { nodes: BNode[]; dept: string; agency: string; label: string; base: Base }) {
  const { values, carry } = useLive();
  const [busy, setBusy] = useState(false);
  const { pending, carried } = useMemo(() => {
    const p: { x: BItem; label: string }[] = [];
    const c: { x: BItem; label: string }[] = [];
    for (const { x, path } of walkItems(nodes)) {
      if (!isEditable(x)) continue;
      const e = values.get(x.id);
      const it = { x, label: itemLabel(x, path, titleCase(agency)) };
      if (e && e.value != null && e.approved === 2) c.push(it);
      else if (!e || (e.value == null && !(e.approved === 1 || e.approved === 2))) p.push(it);
    }
    return { pending: p, carried: c };
  }, [nodes, values, agency]);
  if (!pending.length && !carried.length) return null;
  const go = async (mode: 'carry' | 'uncarry') => {
    const list = mode === 'carry' ? pending : carried;
    const sum = list.reduce((a, { x }) => a + startOf(x, base), 0);
    const differ = list.filter(({ x }) => x.h !== x.s).length;
    const text = mode === 'carry'
      ? `Carry over ${list.length.toLocaleString()} pending ${list.length === 1 ? 'line' : 'lines'} under “${label}” at the ${BASE_LABEL[base]}’s amounts (₱${peso(sum)} in all)?\n\n`
        + `They count as approved, carried over (not decided), and go public.${differ ? ` ${differ.toLocaleString()} of them differ between the House bill and the Senate.` : ''} Lines already approved or with a draft are left as they are.`
      : `Take back the carry-over of ${list.length.toLocaleString()} ${list.length === 1 ? 'line' : 'lines'} under “${label}”? They go back to pending.`;
    if (!window.confirm(text)) return;
    setBusy(true);
    await carry(dept, list, mode);
    setBusy(false);
  };
  return (
    <span className="bc-carry">
      {pending.length > 0 && (
        <button type="button" className="bc-carry-btn" disabled={busy} onClick={() => void go('carry')}
          title="Approve every pending line under this heading at its starting amount, as carried over (not debated)">
          {busy ? 'Working…' : `Carry over ${pending.length.toLocaleString()}`}
        </button>
      )}
      {carried.length > 0 && (
        <button type="button" className="bc-link bc-uncarry" disabled={busy} onClick={() => void go('uncarry')}
          title="Take back the carry-over of the lines under this heading">undo {carried.length.toLocaleString()}</button>
      )}
    </span>
  );
}

/** The editor's two changes in one cell, House above Senate, so the apply and approve controls fit. */
function DiffsCell({ b, h, s }: { b: number; h: number; s: number }) {
  return <td className="num bc-diffs"><span title="vs House"><Diff v={b - h} /></span><span title="vs Senate"><Diff v={b - s} /></span></td>;
}

/** How much under a heading is approved: "40 of 120 approved · 3 decided", "✓ all approved · 3 decided". */
function approvalCaption(k: number, c: number, of?: number): string | null {
  const a = k + c;
  if (!a) return null;
  const decided = k ? ` · ${k.toLocaleString()} decided` : '';
  if (of == null) return `${k.toLocaleString()} ${W.k}${c ? ` · ${c.toLocaleString()} ${W.c}` : ''}`;
  // Final: every line is settled, so only the changes are worth a caption.
  if (BICAM_FINAL) return k ? `${k.toLocaleString()} changed` : null;
  return a >= of ? `✓ all approved${decided}` : `${a.toLocaleString()} of ${of.toLocaleString()} approved${decided}`;
}

/** The editor's progress under a heading: how many of its lines are approved (decided or carried over). */
function Progress({ d }: { d: Decided }) {
  if (!d.t || (BICAM_FINAL && !d.k)) return null;
  const all = d.k + d.c >= d.t;
  return <span className={`bc-who bc-progress ${all ? 'all' : ''}`}>{approvalCaption(d.k, d.c, d.t) ?? `0 of ${d.t.toLocaleString()} approved`}</span>;
}

function Toasts({ toasts }: { toasts: { id: number; msg: string; kind: string }[] }) {
  return (
    <div className="bc-toasts" role="status" aria-live="polite">
      {toasts.map((t) => <div key={t.id} className={`bc-toast bc-toast-${t.kind}`}>{t.msg}</div>)}
    </div>
  );
}

// --------------------------------------------------------------------------------------------------------------------
// The frame: top bar, the files, the view

function TopBar() {
  const { overview, values, online, me, setBase, seq, editorView, recent } = useLive();
  const member = useMember();
  if (!overview) return null;
  const prog = overview.depts.filter((d) => d.id !== UNPROGRAMMED);
  const ua = overview.depts.find((d) => d.id === UNPROGRAMMED);
  const bicam = prog.reduce((a, d) => a + deptTotal(d, values), 0);
  const uaBicam = ua ? deptTotal(ua, values) : 0;
  const room = overview.cap - bicam;
  const base = globalBase(values);
  const last = recent.find((e) => !e.item.startsWith('set:'));
  return (
    <div className="bc-topbar">
      <div className="bc-totals">
        <div className="bc-total">
          <span className="bc-total-k">NEP (the ceiling)</span>
          <span className="bc-total-v">{short(overview.cap)}</span>
        </div>
        <div className="bc-total">
          <span className="bc-total-k">House bill</span>
          <span className="bc-total-v">{short(overview.totals.programmed.house)}</span>
        </div>
        <div className="bc-total">
          <span className="bc-total-k">Senate</span>
          <span className="bc-total-v">{short(overview.totals.programmed.senate)}</span>
        </div>
        {!editorView && (() => {
          // The whole bill as it stands (decided lines at their decisions, the rest at their starting amounts), against
          // the ceiling, and how many lines are decided.
          const pub = prog.reduce((a, d) => a + deptTotal(d, values, true), 0);
          const left = overview.cap - pub;
          const k = overview.depts.reduce((a, x) => a + approvalCounts(x, values).decided, 0);
          return (
            <>
              <div className="bc-total bc-total-bicam">
                <span className="bc-total-k">Bicam</span>
                <span className="bc-total-v" title={BICAM_FINAL ? `₱${peso(pub)}: the bicam report’s amounts` : `₱${peso(pub)}: decided lines at their decisions, the rest at the ${BASE_LABEL[base]}’s`}>{short(pub)}</span>
              </div>
              <div className={`bc-total ${left < 0 ? 'bc-over' : left === 0 ? 'bc-even' : 'bc-under'}`}>
                <span className="bc-total-k">{left < 0 ? 'Over the ceiling' : left === 0 ? 'At the ceiling' : 'Under the ceiling'}</span>
                <span className="bc-total-v" title={`₱${peso(Math.abs(left))}`}>{left === 0 ? '₱0' : short(Math.abs(left))}</span>
              </div>
              <div className="bc-total" title={BICAM_FINAL ? 'Lines and projects where the committee report’s amount differs from the House bill’s' : undefined}>
                <span className="bc-total-k">{BICAM_FINAL ? 'Changed in the bicam report' : 'Decided so far'}</span>
                <span className="bc-total-v">{k.toLocaleString()} {k === 1 ? 'line' : 'lines'}</span>
              </div>
              {(() => {
                const c = overview.depts.reduce((a, x) => a + approvalCounts(x, values).carried, 0);
                return c ? (
                  <div className="bc-total" title={BICAM_FINAL ? 'Lines and projects the bicam report left at the House bill’s amount' : 'Lines approved unchanged from where they start: not debated by the conference'}>
                    <span className="bc-total-k">{W.C}</span>
                    <span className="bc-total-v">{c.toLocaleString()} {c === 1 ? 'line' : 'lines'}</span>
                  </div>
                ) : null;
              })()}
            </>
          );
        })()}
        {editorView && <>
        <div className="bc-total bc-total-approved">
          <span className="bc-total-k">Approved (public)</span>
          <span className="bc-total-v">{sumDecided(overview.depts.map((x) => deptDecided(x.id, values))).k.toLocaleString()}</span>
        </div>
        {(() => {
          // Amounts set but not approved: the public doesn't see them (Jason, 2026-12-12: "I have made changes on the
          // live site but it's not showing up in the public pages").
          let n = 0;
          for (const e of values.values()) if (e.value != null && !(e.approved === 1 || e.approved === 2) && !e.item.startsWith('set:')) n++;
          return (
            <div className={`bc-total ${n ? 'bc-total-drafts' : ''}`} title="Amounts set but not approved yet: the public doesn’t see them until someone ticks Approve">
              <span className="bc-total-k">Drafts, not public</span>
              <span className="bc-total-v">{n.toLocaleString()}</span>
            </div>
          );
        })()}
        <div className="bc-total bc-total-bicam">
          <span className="bc-total-k">Bicam</span>
          <span className="bc-total-v" title={`₱${peso(bicam)}`}>{short(bicam)}</span>
        </div>
        <div className={`bc-total ${room < 0 ? 'bc-over' : room === 0 ? 'bc-even' : 'bc-under'}`}>
          <span className="bc-total-k">{room < 0 ? 'Over the ceiling' : room === 0 ? 'At the ceiling' : 'Under the ceiling'}</span>
          <span className="bc-total-v" title={`₱${peso(Math.abs(room))}`}>{room === 0 ? '₱0' : short(Math.abs(room))}</span>
        </div>
        <div className="bc-total bc-total-ua">
          <span className="bc-total-k">Unprogrammed</span>
          <span className="bc-total-v" title={`₱${peso(uaBicam)}`}>{short(uaBicam)}</span>
        </div>
        </>}
      </div>
      <div className="bc-controls">
        {/* Only an admin switches it; an encoder reads which version (a greyed-out menu looked like a placeholder:
            Jason, 2026-12-12). To take the Senate's amount on a line, an encoder uses its Senate button. */}
        {editorView && me?.admin && (
          <label className="bc-base">
            <span>Start from</span>
            <select value={base} onChange={(e) => void setBase('base', e.target.value as Base)}
              title="Every line and project the encoders haven’t set starts from this version.">
              <option value="house">House bill</option>
              <option value="senate">Senate’s version</option>
            </select>
          </label>
        )}
        {editorView && !me?.admin && (
          <span className="bc-base" title="Every line and project nobody has set starts from this version. Only an admin switches it; on a line, the Senate button takes the Senate’s amount.">
            Starts from the <b>{BASE_LABEL[base]}</b><span className="bc-base-note">(admins switch this)</span>
          </span>
        )}
        {/* The editor's "Live" pulses; since the conference ended (2026-12-15) the public's said "Up to date"; since the
            report (2026-12-23) the amounts are fixed: "Final". */}
        {BICAM_FINAL ? (
          <span className="bc-live bc-still on" title={`The committee report’s amounts, set on ${overview.final?.set_on ?? '2026-12-23'}`}>
            <span className="bc-dot" />Final
          </span>
        ) : (
          <span className={`bc-live bc-pulse ${online ? 'on' : 'off'} ${editorView ? '' : 'bc-still'}`}
            title={online ? `${editorView ? 'Live' : 'Up to date'}: entry #${seq}` : 'Offline: retrying'}>
            <span className="bc-dot" />{online ? (editorView ? 'Live' : 'Up to date') : 'Offline'}
          </span>
        )}
        {!editorView && last && <span className="bc-me">Last change {ago(last.at)}</span>}
        {editorView && me && (
          <span className="bc-me">
            {me.name} · {me.admin ? 'admin' : 'encoder'}
            {member.userId && <button type="button" className="bc-link" onClick={member.signOut}>Sign out</button>}
          </span>
        )}
      </div>
    </div>
  );
}

function Files({ onPick }: { onPick?: () => void }) {
  const { overview, values, recent, paths, editorView } = useLive();
  const { pathname } = useLocation();
  if (!overview) return null;
  const rows = new Map(overview.depts.map((d) => [d.id, d]));
  const on = (to: string) => (pathname === to || pathname.startsWith(`${to}/`) ? 'on' : '');
  return (
    <nav className="bc-files" aria-label="Files">
      <Link to={paths.root} className={`bc-file ${pathname === paths.root ? 'on' : ''}`} onClick={onPick}>General Summary</Link>
      {overview.volumes.map((v) => (
        <div key={v.key} className="bc-vol">
          <div className="bc-vol-h">{v.name}</div>
          {v.depts.map((id) => {
            const d = rows.get(id)!;
            const n = BICAM_FINAL ? approvalCounts(d, values).decided : editedCount(id, values, true);
            return (
              <Link key={id} to={paths.dept(id)} className={`bc-file ${on(paths.dept(id))}`} onClick={onPick}>
                <span className="bc-roman">{d.roman}</span>
                <span className="bc-file-name">{titleCase(d.name)}{delayedOf(values, id) && <span className="bc-delayed-dot" title={DELAYED_LABEL} aria-label={DELAYED_LABEL} />}</span>
                {n > 0 && <span className="bc-count" title={`${n} ${BICAM_FINAL ? 'changed in the bicam report' : editorView ? 'approved' : 'decided'}`}>{n}</span>}
              </Link>
            );
          })}
        </div>
      ))}
      <div className="bc-vol">
        <div className="bc-vol-h">Annexes (projects)</div>
        {overview.annexes.map((a) => (
          <Link key={a.key} to={paths.annex(a.key)} className={`bc-file ${on(paths.annex(a.key))}`} onClick={onPick}>
            <span className="bc-roman">{a.senate_doc.replace('Annex ', '')}</span>
            <span className="bc-file-name">{a.title}</span>
          </Link>
        ))}
      </div>
      <Link to={`${paths.root}/approved`} className={`bc-file ${on(`${paths.root}/approved`)}`} onClick={onPick}>{BICAM_FINAL ? 'Changed in the bicam report' : 'Approved so far'}</Link>
      <Link to={paths.log} className={`bc-file ${on(paths.log)}`} onClick={onPick}>{editorView ? 'Edit log' : 'Every change'}</Link>
      {recent.length > 0 && (
        <div className="bc-recent">
          <div className="bc-vol-h">{editorView ? 'Latest edits' : 'Latest changes'}</div>
          {recent.filter((e) => editorView || !e.item.startsWith('set:')).slice(0, 6).map((e) => (
            <Link key={e.seq} className="bc-recent-row" onClick={onPick}
              to={e.dept && !e.item.startsWith('set:') ? `${paths.dept(e.dept)}?item=${encodeURIComponent(e.item)}` : paths.log}>
              {e.name && <><span className="bc-recent-who">{e.name}</span> </>}<span className="bc-recent-when">{ago(e.at)}</span>
              <span className="bc-recent-what">{e.label || e.item}</span>
              <span className="bc-recent-val">{e.item.startsWith('set:') ? `→ ${e.text ?? 'default'}` : e.value == null ? '→ back to start' : `→ ${short(e.value)}`}</span>
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}

function Shell({ mode }: { mode: BicamMode }) {
  const live = useBicamLive(mode);
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  // The sticky header's height, so the files and the tables' column heads stick just below it.
  const head = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = head.current;
    if (!el) return;
    const ro = new ResizeObserver(() => page.current?.style.setProperty('--bc-head-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { paths, editorView, overview } = live;
  const rest = pathname.slice(paths.root.length).replace(/^\/+|\/+$/g, '');
  const [kind, key] = rest.split('/');
  let view: ReactNode;
  if (!rest) view = <Summary />;
  else if (kind === 'd' && key) view = <DeptView deptId={key} />;
  else if (kind === 'annex' && key) view = <AnnexView annexKey={key} />;
  else if (kind === (editorView ? 'log' : 'changes')) view = <LogView />;
  else if (kind === 'approved') view = <ApprovedView />;
  else view = <p className="bc-empty">No such page. <Link to={paths.root}>Back to the General Summary</Link>.</p>;
  const senate = overview ? `${overview.senate.label}, ${overview.senate.date}` : '';
  return (
    <LiveContext.Provider value={live}>
      <div className={`bc-page bc-mode-${mode}`} ref={page}>
        {!editorView && <BicamHeader crumb={BICAM_TITLE} />}
        <div className="bc-head" ref={head}>
          <div className="bc-head-title">
            <button type="button" className="bc-menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>Files</button>
            {editorView ? (
              <>
                <Link to="/" className="bc-brand">BetterGov.ph</Link>
                <h1>{BICAM_TITLE} · editor</h1>
                <span className="bc-head-sub">NEP · House bill (HB 10858) · Senate ({senate}) · the bicameral amounts</span>
                <Link to={BICAM_ROOT} className="bc-public-link" target="_blank" rel="noopener">The public view ↗</Link>
              </>
            ) : (
              // The section's sub-nav names the page (Jason, 2026-12-23: "remove the bicam browser header and "report
              // out" notice to save space"): only the totals stay; the title is for screen readers.
              <h1 className="visually-hidden">{BICAM_TITLE}: the 2027 budget in the bicameral conference committee report, line by line</h1>
            )}
          </div>
          <TopBar />
        </div>
        {live.error && !overview && <p className="bc-error">{live.error}</p>}
        {live.error && overview && <p className="bc-warn">The live amounts couldn’t load: {live.error} The page shows each version’s amounts only.</p>}
        <div className={`bc-body ${menu ? 'bc-menu-open' : ''}`}>
          <Files onPick={() => setMenu(false)} />
          <main className="bc-main">{overview ? view : !live.error && <p className="bc-empty">Loading…</p>}</main>
        </div>
        {!editorView && <SiteFooter />}
        <Toasts toasts={live.toasts} />
      </div>
    </LiveContext.Provider>
  );
}

export default function BicamApp({ mode }: { mode: BicamMode }) {
  return <Shell mode={mode} />;
}

// --------------------------------------------------------------------------------------------------------------------
// General Summary

function Summary() {
  const { overview, values, paths, editorView } = useLive();
  const [exporting, setExporting] = useState<string | null>(null);
  // The section menu's "Volume I-A" / "Volume I-B" link to the summary's volume rows (`#vol-ia`): scroll there, under
  // the sticky header (the rows' scroll-margin-top), as the router doesn't.
  // "General Summary" from the same menu goes back to the top.
  const { hash, key } = useLocation();
  const firstVisit = useRef(true);
  useEffect(() => {
    const first = firstVisit.current;
    firstVisit.current = false;
    if (!hash) { if (!first) window.scrollTo({ top: 0 }); return; }
    const t = window.setTimeout(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' }), 50);
    return () => window.clearTimeout(t);
  }, [hash, key]);
  const o = overview!;
  const rows = new Map(o.depts.map((d) => [d.id, d]));
  const prog = o.depts.filter((d) => d.id !== UNPROGRAMMED);
  const bicamProg = prog.reduce((a, d) => a + deptTotal(d, values), 0);
  // The public's: decided lines at their decisions, the rest at their starting amounts (drafts left out).
  const pubProg = prog.reduce((a, d) => a + deptTotal(d, values, true), 0);
  const base = BASE_LABEL[globalBase(values)];
  const exportAll = async () => {
    setExporting('Starting…');
    try {
      const lines: string[][] = [csvHead(editorView)];
      for (const [i, d] of o.depts.entries()) {
        setExporting(`${i + 1} of ${o.depts.length}: ${titleCase(d.name)}`);
        const dd = await loadDept(d.id);
        lines.push(...deptCsvRows(dd, BICAM_FINAL ? staticValues(dd, finalAt(o)) : values, editorView));
      }
      download(`bettergov-bicam-2027-all-lines.csv`, lines);
    } finally {
      setExporting(null);
    }
  };
  return (
    <div className="bc-summary">
      <div className="bc-view-head">
        <h2>General Summary</h2>
        {editorView ? (
          <p className="bc-note">
            Every department in the order the bill prints it, in pesos. The bicameral amount of every line starts
            from the {base}’s amount until an encoder sets it; a department can start from the other version. Congress
            can’t appropriate more than the NEP’s programmed total, so the bicameral programmed total is shown against it.
          </p>
        ) : (
          <>
            <p className="bc-note">
              The House and the Senate passed different versions of the 2027 budget. Their bicameral conference has
              settled them into one, in its committee report, which both chambers ratified on 23 December; the President
              signs it into law and may veto items. Every amount here follows the
              report, line by line and project by project; highlighted where the report changed the {base}’s amount,
              the rest unchanged. A total is the whole budget. Congress can’t appropriate more than the NEP’s
              programmed total.
            </p>
            {o.depts.reduce((a, d) => a + approvalCounts(d, values).decided, 0) === 0 && <p className="bc-notice">No decisions from the bicameral conference yet: every line carries over the {base}’s amount.</p>}
          </>
        )}
        <div className="bc-actions">
          <button type="button" className="bc-btn" disabled={!!exporting} onClick={() => void exportAll()}>
            {exporting ? `Preparing the CSV: ${exporting}` : 'Download every line (CSV)'}
          </button>
        </div>
      </div>
      <table className="bc-table bc-sum-table">
        <thead>
          <tr><th>Department</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th><th className="num bc-col-bicam">Bicam</th><th className="num">vs House</th><th className="num">vs Senate</th><th className="num">{editorView ? 'Approved' : W.K}</th></tr>
        </thead>
        <tbody>
          {o.volumes.map((v) => (
            <Fragment key={v.key}>
              <tr className="bc-sum-vol" id={v.key}><td colSpan={8}>{v.name}</td></tr>
              {v.depts.map((id) => {
                const d = rows.get(id)!;
                const b = deptTotal(d, values);
                const n = BICAM_FINAL ? approvalCounts(d, values).decided : editedCount(id, values, true);
                const own = baseFor(values, id);
                return (
                  <tr key={id} className={id === UNPROGRAMMED ? 'bc-sum-ua' : ''}>
                    <td><Link to={paths.dept(id)}><span className="bc-roman">{d.roman}</span> {titleCase(d.name)}</Link>
                      {editorView && own !== globalBase(values) && <span className="bc-chip">starts from {BASE_LABEL[own]}</span>}
                      {delayedOf(values, id) && <span className="bc-chip bc-chip-delayed" title={DELAYED_TEXT}>{DELAYED_LABEL}</span>}</td>
                    <td className="num">{id === UNPROGRAMMED ? peso(o.totals.unprogrammed.nep) : peso(d.nep)}</td>
                    <td className="num">{peso(d.house)}</td>
                    <td className="num">{peso(d.senate)}</td>
                    {editorView ? (<>
                      <td className={`num bc-col-bicam ${n ? '' : 'bc-unset'}`}>{peso(b)}</td>
                      <td className="num"><Diff v={b - d.house} /></td>
                      <td className="num"><Diff v={b - d.senate} /></td>
                    </>) : (() => { const ac = approvalCounts(d, values); return <PublicCells b={deptTotal(d, values, true)} h={d.house} s={d.senate} k={ac.decided} c={ac.carried} />; })()}
                    <td className="num">{n || ''}</td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Programmed appropriations</td>
            <td className="num">{peso(o.totals.programmed.nep)}</td>
            <td className="num">{peso(o.totals.programmed.house)}</td>
            <td className="num">{peso(o.totals.programmed.senate)}</td>
            {editorView ? (<>
              <td className="num bc-col-bicam">{peso(bicamProg)}</td>
              <td className="num"><Diff v={bicamProg - o.totals.programmed.house} /></td>
              <td className="num"><Diff v={bicamProg - o.totals.programmed.senate} /></td>
            </>) : <PublicCells b={pubProg} h={o.totals.programmed.house} s={o.totals.programmed.senate}
              k={prog.reduce((a, d) => a + approvalCounts(d, values).decided, 0)} c={prog.reduce((a, d) => a + approvalCounts(d, values).carried, 0)} bold />}
            <td />
          </tr>
          {(() => {
            const tot = editorView ? bicamProg : pubProg;
            return (
              <tr className={tot > o.cap ? 'bc-over' : ''}>
                <td colSpan={4}>{tot > o.cap ? 'Over the NEP’s programmed total by' : tot < o.cap ? 'Under the NEP’s programmed total by' : 'At the NEP’s programmed total'}</td>
                <td className="num bc-col-bicam">{peso(Math.abs(o.cap - tot))}</td>
                <td colSpan={3} />
              </tr>
            );
          })()}
        </tfoot>
      </table>
      <h3 className="bc-h3">Annexes: the projects</h3>
      <table className="bc-table">
        <thead><tr><th>Annex</th><th className="num">Projects</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th>{BICAM_FINAL && <th className="num bc-col-bicam">Bicam</th>}</tr></thead>
        <tbody>
          {o.annexes.map((a: BAnnex) => (
            <tr key={a.key}>
              <td><Link to={paths.annex(a.key)}>{a.title}</Link> <span className="bc-muted">Senate {a.senate_doc} · House {a.house_doc}</span></td>
              <td className="num">{a.projects.toLocaleString()}</td>
              <td className="num">{peso(a.nep)}</td><td className="num">{peso(a.house)}</td><td className="num">{peso(a.senate)}</td>
              {BICAM_FINAL && <td className="num bc-col-bicam">{peso(a.bicam)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// --------------------------------------------------------------------------------------------------------------------
// A department, an annex

// Jason, 2026-12-11: "we don't need the "removed by senate" and "inserted by senate", "dropped by the house"".
type Filter = 'all' | 'nep' | 'differ' | 'unapproved' | 'decided' | 'carried' | 'approved';
const FILTERS: { key: Filter; label: string; title: string; editor?: true }[] = [
  { key: 'all', label: 'All', title: 'Every line' },
  // Jason, 2026-12-12: "we need the NEP ≠ House as well".
  { key: 'nep', label: 'NEP ≠ House', title: 'Where the House bill changed the NEP' },
  { key: 'differ', label: 'House ≠ Senate', title: 'Where the House bill and the Senate disagree: what the conference has to settle' },
  { key: 'unapproved', label: 'To approve', title: 'Lines and projects not approved yet', editor: true },
  { key: 'decided', label: W.K, title: BICAM_FINAL ? 'Lines and projects the bicam report changed from the House bill’s amount' : 'Lines and projects the bicameral conference decided' },
  { key: 'carried', label: W.C, title: BICAM_FINAL ? 'Lines and projects the bicam report left at the House bill’s amount' : 'Lines approved unchanged from where they start: not debated by the conference' },
];
const asFilter = (f: string | null): Filter => (f === 'edited' ? 'decided' : f === 'approved' || FILTERS.some((x) => x.key === f) ? (f as Filter) : 'all');

function itemMatches(x: BItem, f: Filter, values: Values): boolean {
  switch (f) {
    case 'all': return true;
    case 'nep': return x.n !== x.h;
    case 'differ': return x.h !== x.s;
    case 'approved': return isApproved(x, values);
    case 'decided': return isDecided(x, values);
    case 'carried': return isCarried(x, values);
    case 'unapproved': return isEditable(x) && !isApproved(x, values);
  }
}

/**
 * An annex's label filter (Jason, 2026-12-23: "For the annexes I would like to have those labels as part of the filters
 * as well", then "The senate dropdown can be removed. The bicam multiple-choice options"): what the bicam did with a
 * project (bicamMove), any of the checked labels. URL `mv`, comma-separated.
 */
type Tags = ReadonlySet<string>;
const tagsOn = (t?: Tags): t is Tags => !!t && t.size > 0;
const tagOk = (x: BItem, t: Tags): boolean => isProject(x) && t.has(bicamMove(x) ?? '');

interface ViewOpts { filter: Filter; q: string; focus: ((n: BNode, x?: BItem) => boolean) | null; tags?: Tags }

/** Which nodes and items show under a filter, a search or an annex's focus: a node shows when anything under it does. */
function visibility(d: BDept, o: ViewOpts, values: Values) {
  const show = new WeakSet<object>();
  const q = o.q.trim().toLowerCase();
  const tags = tagsOn(o.tags) ? o.tags : null;
  const active = o.filter !== 'all' || !!q || !!o.focus || !!tags;
  // With labels picked, a line shows only through its projects (lines have no labels).
  const ok = (x: BItem) => itemMatches(x, o.filter, values) && (!tags || tagOk(x, tags));
  const match = (x: BItem, path: BNode[]) => {
    if (o.focus && !o.focus(path[path.length - 1], x)) return false;
    if (!ok(x) && (isProject(x) || !x.pj?.some(ok))) return false;
    if (!q) return true;
    const text = isProject(x) ? `${x.t} ${x.ht ?? ''} ${x.of ?? ''} ${x.r ?? ''}` : '';
    return text.toLowerCase().includes(q) || path.some((n) => n.l.toLowerCase().includes(q))
      || (!isProject(x) && !!x.pj?.some((p) => p.t.toLowerCase().includes(q)));
  };
  let count = 0;
  for (const a of d.agencies) {
    const walk = (nodes: BNode[], path: BNode[]): boolean => {
      let seen = false;
      for (const n of nodes) {
        const here = [...path, n];
        let mine = false;
        for (const x of n.x ?? []) if (match(x, here)) { show.add(x); mine = true; count++; }
        if (n.c && walk(n.c, here)) mine = true;
        if (mine) { show.add(n); seen = true; }
      }
      return seen;
    };
    if (walk(a.tree, [{ k: 'agency', l: a.name, n: 0, h: 0, s: 0, b: 0 }])) show.add(a);
  }
  // Opening everything that matches: a filter or a search, when that's few enough rows to draw.
  return { show, active, count, auto: (o.filter !== 'all' || !!q || !!tags) && count <= 1500 };
}

function nodeKeys(d: BDept): WeakMap<object, string> {
  const keys = new WeakMap<object, string>();
  d.agencies.forEach((a, i) => {
    keys.set(a, `a${i}`);
    const walk = (nodes: BNode[], pre: string) => nodes.forEach((n, j) => { keys.set(n, `${pre}.${j}`); if (n.c) walk(n.c, `${pre}.${j}`); });
    walk(a.tree, `a${i}`);
  });
  return keys;
}

const ITEM_LIMIT = 200;

function DeptView({ deptId, focus, annex, fixedFilter, embedded = false }: {
  deptId: string; focus?: ViewOpts['focus']; annex?: BAnnex;
  /** The Approved page's sections: a filter of their own, and no header or toolbar. */
  fixedFilter?: Filter; embedded?: boolean;
}) {
  const { overview, values, paths, editorView, canEdit, loadDept: loadDeptLive } = useLive();
  const [loaded, setLoaded] = useState<{ id: string; dept?: BDept; err?: string } | null>(null);
  const [params, setParams] = useSearchParams();
  const filter = fixedFilter ?? asFilter(params.get('f'));
  const tagMv = annex && BICAM_FINAL ? params.get('mv') : null;
  const tags = useMemo<Tags | undefined>(() => {
    const t = new Set((tagMv ?? '').split(',').filter((k) => k in MOVE_LABEL));
    return t.size ? t : undefined;
  }, [tagMv]);
  const [q, setQ] = useState(params.get('q') ?? '');
  const [more, setMore] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<{ x: BItem; label: string } | null>(null);
  const target = params.get('item');
  const row = overview?.depts.find((d) => d.id === deptId);

  useEffect(() => {
    let off = false;
    loadDeptLive(deptId).then((d) => { if (!off) setLoaded({ id: deptId, dept: d }); })
      .catch((e) => { if (!off) setLoaded({ id: deptId, err: String(e.message ?? e) }); });
    return () => { off = true; };
  }, [deptId, loadDeptLive]);
  const dept = loaded?.id === deptId ? loaded.dept ?? null : null;
  const err = loaded?.id === deptId ? loaded.err ?? null : null;

  const keys = useMemo(() => (dept ? nodeKeys(dept) : new WeakMap<object, string>()), [dept]);
  // Opening: the agencies of a small department; an annex's own headings (and, for a few lines, everything); a linked
  // item's headings. What the reader opens and closes after that is theirs, until the page or the linked item changes.
  const opening = useMemo(() => {
    const open = new Set<string>();
    if (!dept) return open;
    if (dept.agencies.length <= 3) dept.agencies.forEach((a) => open.add(keys.get(a)!));
    if (focus) {
      const few = visibility(dept, { filter: 'all', q: '', focus }, new Map()).count <= 60;
      for (const a of dept.agencies) {
        for (const { x, path } of walkItems(a.tree)) {
          if (!focus(path[path.length - 1], x)) continue;
          if (few) { for (const n of path) open.add(keys.get(n)!); if (!isProject(x)) open.add(`pj:${x.id}`); }
          else open.add(keys.get(path[0])!);
        }
      }
    }
    if (target) {
      for (const [ai, a] of dept.agencies.entries()) {
        for (const { x, path, parent } of walkItems(a.tree)) {
          if (x.id !== target) continue;
          open.add(`a${ai}`);
          for (const n of path) open.add(keys.get(n)!);
          if (parent) open.add(`pj:${parent.id}`);
        }
      }
    }
    return open;
  }, [dept, keys, target, focus]);
  const [opened, setOpened] = useState<{ from: Set<string>; set: Set<string> } | null>(null);
  const expanded = opened?.from === opening ? opened.set : opening;
  const setExpanded = (f: (e: Set<string>) => Set<string>) => setOpened({ from: opening, set: f(expanded) });
  useEffect(() => {
    if (!target || !dept) return;
    const t = window.setTimeout(() => document.querySelector(`[data-item="${CSS.escape(target)}"]`)?.scrollIntoView({ block: 'center' }), 150);
    return () => window.clearTimeout(t);
  }, [target, dept, expanded]);

  const base = baseFor(values, deptId);
  const cache = useMemo(() => new WeakMap<object, Sums>(), [values, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const dcache = useMemo(() => new WeakMap<object, Decided>(), [values]); // eslint-disable-line react-hooks/exhaustive-deps
  const pcache = useMemo(() => new WeakMap<object, PublicSums>(), [values, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const vis = useMemo(() => (dept ? visibility(dept, { filter, q, focus: focus ?? null, tags }, values) : null),
    // The changed filter follows the values; the rest don't.
    [dept, filter, q, focus, tags, ['approved', 'unapproved', 'decided', 'carried'].includes(filter) ? values : null]); // eslint-disable-line react-hooks/exhaustive-deps
  // The annex's projects (DPWH's are items; the others' sit under the line they make up), for the label filters' counts.
  const annexProjects = useMemo(() => {
    const out: BProject[] = [];
    if (!dept || !annex || !focus) return out;
    for (const a of dept.agencies) {
      for (const { x, path, parent } of walkItems(a.tree)) if (isProject(x) && focus(path[path.length - 1], parent ?? x)) out.push(x);
    }
    return out;
  }, [dept, annex, focus]);

  if (err) return <p className="bc-error">{err}</p>;
  if (!dept || !row || !vis) return <p className="bc-empty">Loading {row ? titleCase(row.name) : 'the department'}…</p>;

  const toggle = (k: string) => setExpanded((e) => { const n = new Set(e); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const isOpen = (k: string) => (vis.auto ? !expanded.has(`closed:${k}`) : expanded.has(k));
  const toggleOpen = (k: string) => (vis.auto ? toggle(`closed:${k}`) : toggle(k));
  const setFilter = (f: Filter) => { const p = new URLSearchParams(params); if (f === 'all') p.delete('f'); else p.set('f', f); p.delete('item'); setParams(p, { replace: true }); };
  const setTags = (mv: string[]) => {
    const p = new URLSearchParams(params);
    if (mv.length) p.set('mv', mv.join(',')); else p.delete('mv');
    p.delete('st'); p.delete('item');
    setParams(p, { replace: true });
  };
  // A line's projects that show under the filter, the search and the labels (all of them otherwise).
  const shownProjects = (x: BLine) => x.pj!.filter((p) => !vis.active || ((itemMatches(p, filter, values) || !!q) && (!tags || tagOk(p, tags))));
  const deptBicam = dept.agencies.reduce((a, ag) => a + ag.tree.reduce((b, n) => b + nodeSums(n, values, base, cache).b, 0), 0);
  const totals = focus ? annexTotals(dept, focus, values, base) : { n: dept.nep, h: dept.house, s: dept.senate, b: deptBicam };

  const rows: ReactNode[] = [];
  const pushNode = (n: BNode, depth: number, agency: string, path: BNode[]) => {
    if (vis.active && !vis.show.has(n)) return;
    const k = keys.get(n)!;
    const open = isOpen(k);
    const t = nodeSums(n, values, base, cache);
    rows.push(
      <tr key={k} className={`bc-node bc-k-${n.k} ${n.k === 'senate' ? 'bc-ins' : ''}`}>
        <td className="bc-label" style={{ paddingLeft: `${0.5 + depth * 1.1}rem` }}>
          <button type="button" className="bc-caret" aria-expanded={open} onClick={() => toggleOpen(k)}>{open ? '▾' : '▸'}</button>
          <span className="bc-node-l">{n.l}</span>
          {n.k === 'senate' && <span className="bc-chip bc-chip-senate">Senate</span>}
          {n.new && <span className="bc-chip">not in the House tables</span>}
        </td>
        <td className="num">{peso(t.n)}</td><td className="num">{peso(t.h)}</td><td className="num">{peso(t.s)}</td>
        {editorView ? (<>
          <td className="num bc-col-bicam bc-sum">{peso(t.b)}<Progress d={nodeDecided(n, values, dcache)} /></td>
          <DiffsCell b={t.b} h={t.h} s={t.s} />
        </>) : (() => { const np = nodePublic(n, values, base, pcache); return <PublicCells b={np.b} h={t.h} s={t.s} k={np.k} c={np.c} of={np.t} bold />; })()}
        <td className="bc-act">{canEdit && <CarryButtons nodes={[n]} dept={deptId} agency={agency} label={n.l} base={base} />}</td>
      </tr>,
    );
    if (!open) return;
    const items = (n.x ?? []).filter((x) => !vis.active || vis.show.has(x));
    const lim = more.has(k) ? items.length : ITEM_LIMIT;
    for (const x of items.slice(0, lim)) pushItem(x, depth + 1, agency, [...path, n]);
    if (items.length > lim) {
      rows.push(
        <tr key={`${k}:more`} className="bc-more"><td colSpan={8} style={{ paddingLeft: `${0.5 + (depth + 1) * 1.1}rem` }}>
          <button type="button" className="bc-link" onClick={() => setMore((m) => new Set(m).add(k))}>Show all {items.length.toLocaleString()} ({(items.length - lim).toLocaleString()} more)</button>
        </td></tr>,
      );
    }
    for (const c of n.c ?? []) pushNode(c, depth + 1, agency, [...path, n]);
  };
  const pushItem = (x: BItem, depth: number, agency: string, path: BNode[]) => {
    const label = itemLabel(x, path, titleCase(agency));
    rows.push(<ItemRow key={x.id} x={x} depth={depth} dept={deptId} base={base} label={label} target={x.id === target}
      onPanel={() => setPanel({ x, label })} pjOpen={!isProject(x) && !!x.pj?.length ? isOpen(`pj:${x.id}`) : undefined}
      onPj={() => toggleOpen(`pj:${x.id}`)} />);
    if (!isProject(x) && x.pj?.length && isOpen(`pj:${x.id}`)) {
      const ps = shownProjects(x);
      const k = `pj:${x.id}`;
      const lim = more.has(k) ? ps.length : ITEM_LIMIT;
      for (const p of ps.slice(0, lim)) {
        const pl = itemLabel(p, path, titleCase(agency));
        rows.push(<ItemRow key={p.id} x={p} depth={depth + 1} dept={deptId} base={base} label={pl} target={p.id === target}
          onPanel={() => setPanel({ x: p, label: pl })} />);
      }
      if (ps.length > lim) rows.push(
        <tr key={`${k}:more`} className="bc-more"><td colSpan={8} style={{ paddingLeft: `${0.5 + (depth + 1) * 1.1}rem` }}>
          <button type="button" className="bc-link" onClick={() => setMore((m) => new Set(m).add(k))}>Show all {ps.length.toLocaleString()} projects</button>
        </td></tr>,
      );
    }
  };

  for (const a of dept.agencies) {
    if (vis.active && !vis.show.has(a)) continue;
    // An annex starts at its own headings: its agency's totals would be the whole department's.
    if (focus) { for (const n of a.tree) pushNode(n, 0, a.name, []); continue; }
    const k = keys.get(a)!;
    const open = isOpen(k);
    const t = a.tree.reduce((acc, n) => { const s = nodeSums(n, values, base, cache); return { n: acc.n + s.n, h: acc.h + s.h, s: acc.s + s.s, b: acc.b + s.b }; }, { n: 0, h: 0, s: 0, b: 0 });
    const ad = sumDecided(a.tree.map((n) => nodeDecided(n, values, dcache)));
    const ap = a.tree.reduce((acc, n) => { const d = nodePublic(n, values, base, pcache); return { b: acc.b + d.b, k: acc.k + d.k, c: acc.c + d.c, t: acc.t + d.t }; }, { b: 0, k: 0, c: 0, t: 0 });
    rows.push(
      <tr key={k} className="bc-agency">
        <td className="bc-label">
          <button type="button" className="bc-caret" aria-expanded={open} onClick={() => toggleOpen(k)}>{open ? '▾' : '▸'}</button>
          {a.no && <span className="bc-roman">{a.no}.</span>} {titleCase(a.name)}
          {a.new && <span className="bc-chip bc-chip-senate">Senate</span>}
        </td>
        <td className="num">{peso(t.n)}</td><td className="num">{peso(t.h)}</td><td className="num">{peso(t.s)}</td>
        {editorView ? (<>
          <td className="num bc-col-bicam bc-sum">{peso(t.b)}<Progress d={ad} /></td>
          <DiffsCell b={t.b} h={t.h} s={t.s} />
        </>) : <PublicCells b={ap.b} h={t.h} s={t.s} k={ap.k} c={ap.c} of={ap.t} bold />}
        <td className="bc-act">{canEdit && <CarryButtons nodes={a.tree} dept={deptId} agency={a.name} label={titleCase(a.name)} base={base} />}</td>
      </tr>,
    );
    if (open) for (const n of a.tree) pushNode(n, 1, a.name, []);
  }

  const volume = overview!.volumes.find((v) => v.key === dept.volume)?.name;
  const filters = FILTERS.filter((f) => editorView || !f.editor)
    ;
  return (
    <div className="bc-dept">
      {!embedded && <div className="bc-view-head">
        <div className="bc-crumbs"><Link to={paths.root}>General Summary</Link> › {annex ? `${annex.senate_doc} · ${annex.house_doc}` : volume}</div>
        <h2>{annex ? annex.title : <><span className="bc-roman">{dept.roman}.</span> {titleCase(dept.name)}</>}</h2>
        {delayedOf(values, deptId) && (
          <p className="bc-delayed" role="status"><span className="bc-delayed-tag">{DELAYED_LABEL}</span> {DELAYED_TEXT}</p>
        )}
        <div className="bc-dept-totals">
          <span><b>NEP</b> {peso(totals.n)}</span><span><b>House bill</b> {peso(totals.h)}</span><span><b>Senate</b> {peso(totals.s)}</span>
          {editorView ? (<>
            <span className="bc-dept-bicam"><b>Bicam</b> {peso(totals.b)}</span>
            <span><b>vs House</b> <Diff v={totals.b - totals.h} /></span><span><b>vs Senate</b> <Diff v={totals.b - totals.s} /></span>
          </>) : (() => {
            // The whole department (or annex) as it stands: decided lines at their decisions, the rest as they start.
            const d = focus ? annexPublic(dept, focus, values, base)
              : dept.agencies.flatMap((a) => a.tree).reduce((acc, n) => { const x = nodePublic(n, values, base, pcache); return { b: acc.b + x.b, k: acc.k + x.k, c: acc.c + x.c, t: acc.t + x.t }; }, { b: 0, k: 0, c: 0, t: 0 });
            return (<>
              <span className="bc-dept-bicam"><b>Bicam</b> {peso(d.b)} <span className="bc-muted">({approvalCaption(d.k, d.c, d.t) ?? (BICAM_FINAL ? 'unchanged from the House bill' : 'none approved yet')})</span></span>
              <span><b>vs House</b> <Diff v={d.b - totals.h} /></span><span><b>vs Senate</b> <Diff v={d.b - totals.s} /></span>
            </>);
          })()}
        </div>
        <div className="bc-toolbar">
          <div className="bc-filters" role="group" aria-label="Show">
            {filters.map((f) => (
              <button key={f.key} type="button" title={f.title} className={`bc-filter ${filter === f.key ? 'on' : ''}`} onClick={() => setFilter(f.key)}>{f.label}</button>
            ))}
          </div>
          {annex && BICAM_FINAL && annexProjects.length > 0 && (
            <LabelFilter projects={annexProjects.filter((p) => itemMatches(p, filter, values))} on={tags} onChange={setTags} />
          )}
          <input className="bc-search" type="search" placeholder={annex ? 'Find a project, a place, an office' : 'Find a line or heading'}
            value={q} onChange={(e) => setQ(e.target.value)} />
          <DeptBase deptId={deptId} />
          {canEdit && <DelayedToggle deptId={deptId} />}
          <button type="button" className="bc-btn" onClick={() => download(`bettergov-bicam-2027-${deptId}${annex ? `-${annex.key}` : ''}.csv`, [csvHead(editorView), ...deptCsvRows(dept, values, editorView, focus ?? undefined)])}>CSV</button>
        </div>
        {(filter !== 'all' || q.trim() || tags) && (() => {
          // What matches, added up: the rows it shows (a line's matching projects in place of the line).
          const m = { lines: 0, projects: 0, n: 0, h: 0, s: 0, b: 0 };
          const add = (x: BItem) => {
            m[isProject(x) ? 'projects' : 'lines']++;
            m.n += x.n; m.h += x.h; m.s += x.s; m.b += editorView ? itemValue(x, values, base) : publicValue(x, values, base);
          };
          for (const a of dept.agencies) {
            for (const { x, parent } of walkItems(a.tree)) {
              if (parent || !vis.show.has(x)) continue;
              const ps = !isProject(x) && x.pj?.length ? shownProjects(x) : [];
              if (ps.length) ps.forEach(add); else add(x);
            }
          }
          const what = [m.lines && `${m.lines.toLocaleString()} ${m.lines === 1 ? 'line' : 'lines'}`,
            m.projects && `${m.projects.toLocaleString()} ${m.projects === 1 ? 'project' : 'projects'}`].filter(Boolean).join(' and ');
          return (
            <div className="bc-match" role="status">
              <span className="bc-match-n">{what || 'Nothing'} {m.lines + m.projects === 1 ? 'matches' : 'match'}{m.lines + m.projects > 0 && !vis.auto ? ' (open the headings to see them)' : ''}</span>
              {m.lines + m.projects > 0 && (<>
                <span><b>NEP</b> {peso(m.n)}</span><span><b>House bill</b> {peso(m.h)}</span><span><b>Senate</b> {peso(m.s)}</span>
                <span className="bc-dept-bicam"><b>Bicam</b> {peso(m.b)}</span>
                <span><b>vs House</b> <Diff v={m.b - m.h} /></span><span><b>vs Senate</b> <Diff v={m.b - m.s} /></span>
              </>)}
            </div>
          );
        })()}
        {canEdit ? (
          <p className="bc-note bc-keys">Every amount starts at the {BASE_LABEL[base]}’s. <b>NEP</b>, <b>House</b> or <b>Senate</b> applies that version’s amount, or type one (pesos, or 1.5B, 250M, +5M; Enter saves and goes to the next line, ↑ ↓ move, Esc puts it back). Then tick <b>Approve</b>: <b>only approved amounts are public</b>; until then a line is a draft. Changing an approved amount takes its approval away until it’s approved again. <b>Carry over</b> on an agency or heading approves every pending line under it at its starting amount, as carried over (not debated).</p>
        ) : !editorView && BICAM_FINAL ? (
          <p className="bc-note bc-keys">Every bicam amount is the bicameral conference committee report’s: <span className="bc-decided-key">highlighted</span> where the report changed the {BASE_LABEL[base]}’s amount; the rest are unchanged. A total adds up its lines.</p>
        ) : !editorView && (
          <p className="bc-note bc-keys">A bicam amount in <span className="bc-unset">grey</span> is pending: it carries over the {BASE_LABEL[base]}’s amount until the conference acts on it. In black, it’s approved: <span className="bc-decided-key">highlighted</span> where the bicameral conference decided it, “carried over” where it was approved unchanged. A total is the whole amount as it stands.</p>
        )}
      </div>}
      <div className="bc-table-wrap">
        <table className="bc-table bc-tree">
          <thead>
            <tr>
              <th>{annex ? 'Program › activity › region › office › project' : 'Line'}</th>
              <th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th>
              <th className="num bc-col-bicam">Bicam</th>
              {editorView ? <th className="num" title="The bicam amount against the House bill’s, and against the Senate’s">vs House · Senate</th> : <><th className="num">vs House</th><th className="num">vs Senate</th></>}
              <th className="bc-act-h-ro" />
            </tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
        {rows.length === 0 && <p className="bc-empty">Nothing matches.</p>}
      </div>
      {!embedded && PAGE_CHANGES[deptId] && <PageChanges changes={PAGE_CHANGES[deptId]} className="bco-changes" />}
      {panel && <ItemPanel x={panel.x} label={panel.label} dept={deptId} base={base} onClose={() => setPanel(null)} />}
    </div>
  );
}

/**
 * Approved so far (Jason, 2026-12-13: "In the public view, we need the line items (while maintaining the grouping) of
 * what was approved by us"): every department with approvals, its lines in the bill's grouping, decided and carried
 * over, or either.
 */
function ApprovedView() {
  const { overview, values, paths, editorView } = useLive();
  // Since the bicam is final every item is approved: the page opens on what the conference changed.
  const [mode, setMode] = useState<'approved' | 'decided' | 'carried'>(BICAM_FINAL ? 'decided' : 'approved');
  const o = overview!;
  const all = o.depts.map((d) => ({ d, ...approvalCounts(d, values) }));
  const rows = all.filter((r) => (mode === 'decided' ? r.decided : mode === 'carried' ? r.carried : r.decided + r.carried) > 0);
  // Every department's counts, not just the ones listed under this filter.
  const tot = all.reduce((a, r) => ({ decided: a.decided + r.decided, carried: a.carried + r.carried }), { decided: 0, carried: 0 });
  return (
    <div className="bc-approved">
      <div className="bc-view-head">
        <div className="bc-crumbs"><Link to={paths.root}>General Summary</Link> › {BICAM_FINAL ? 'Changed in the bicam report' : 'Approved so far'}</div>
        <h2>{BICAM_FINAL ? 'Changed in the bicam report' : 'Approved so far'}</h2>
        {BICAM_FINAL ? (
          <p className="bc-note">
            Every line and project the bicam report <b>changed</b>, where its amount differs from the House bill’s,
            department by department, in the bill’s grouping: {tot.decided.toLocaleString()} changed; the other {tot.carried.toLocaleString()} are
            <b> unchanged</b>, at the House bill’s amount.
          </p>
        ) : <p className="bc-note">
          Every line {editorView ? 'the encoders approved' : 'BetterGov’s encoders approved'}, department by department, in the bill’s grouping:
          <b> decided</b> by the bicameral conference, or <b>carried over</b> unchanged where the conference didn’t debate it.
          {' '}{tot.decided.toLocaleString()} decided and {tot.carried.toLocaleString()} carried over so far.
        </p>}
        <div className="bc-filters" role="group" aria-label="Show">
          {(BICAM_FINAL ? [['decided', 'Changed'], ['carried', 'Unchanged']] as const : [['approved', 'All approved'], ['decided', 'Decided'], ['carried', 'Carried over']] as const).map(([k, l]) => (
            <button key={k} type="button" className={`bc-filter ${mode === k ? 'on' : ''}`} onClick={() => setMode(k)}>{l}</button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? <p className="bc-empty">Nothing {mode === 'carried' ? W.c : mode === 'decided' ? W.k : 'approved'} yet.</p> : rows.map((r) => (
        <ApprovedDept key={`${r.d.id}:${mode}`} id={r.d.id} title={`${r.d.roman}. ${titleCase(r.d.name)}`} decided={r.decided} carried={r.carried}
          mode={mode} href={paths.dept(r.d.id)} open={r.decided > 0 && mode !== 'carried' ? true : r.decided + r.carried <= 300} />
      ))}
    </div>
  );
}

/** One department on the Approved page: its file loads when it's opened. */
function ApprovedDept({ id, title, decided, carried, mode, href, open: initial }: {
  id: string; title: string; decided: number; carried: number; mode: Filter; href: string; open: boolean;
}) {
  const [open, setOpen] = useState(initial);
  const { values } = useLive();
  const delayed = !!delayedOf(values, id);
  return (
    <details className="bc-approved-dept" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        <span className="bc-approved-name">{title}</span>
        {delayed && <span className="bc-chip bc-chip-delayed" title={DELAYED_TEXT}>{DELAYED_LABEL}</span>}
        <span className="bc-muted">{decided.toLocaleString()} {W.k} · {carried.toLocaleString()} {W.c}</span>
        <Link to={href} className="bc-approved-open" onClick={(e) => e.stopPropagation()}>Open the department →</Link>
      </summary>
      {open && <DeptView deptId={id} fixedFilter={mode} embedded />}
    </details>
  );
}

function annexTotals(d: BDept, focus: NonNullable<ViewOpts['focus']>, values: Values, base: Base): Sums {
  const t: Sums = { n: 0, h: 0, s: 0, b: 0 };
  for (const a of d.agencies) {
    for (const { x, path, parent } of walkItems(a.tree)) {
      if (parent) continue;
      if (!focus(path[path.length - 1], x)) continue;
      if (!isProject(x) && x.pj?.length) {
        for (const p of x.pj) { t.n += p.n; t.h += p.h; t.s += p.s; t.b += itemValue(p, values, base); }
      } else {
        t.n += x.n; t.h += x.h; t.s += x.s; t.b += itemValue(x, values, base);
      }
    }
  }
  return t;
}

function annexPublic(d: BDept, focus: NonNullable<ViewOpts['focus']>, values: Values, base: Base): PublicSums {
  const t: PublicSums = { b: 0, k: 0, c: 0, t: 0 };
  for (const a of d.agencies) {
    for (const { x, path, parent } of walkItems(a.tree)) {
      if (parent || !focus(path[path.length - 1], x)) continue;
      const dd = itemDecided(x, values);
      t.b += publicValue(x, values, base); t.k += dd.k; t.c += dd.c; t.t += dd.t;
    }
  }
  return t;
}

/**
 * The encoders' toggle (Jason, 2026-12-13: "a toggle from the editor that says that the budget has been decided but
 * delayed on our end due to some reconciliation difficulties"): the public sees a notice on the department.
 */
function DelayedToggle({ deptId }: { deptId: string }) {
  const { values, setBase } = useLive();
  // What the encoder just set, shown until the log has it.
  const [pending, setPending] = useState<boolean | null>(null);
  const on = delayedOf(values, deptId);
  const checked = pending ?? !!on;
  return (
    <label className={`bc-delayed-toggle ${checked ? 'on' : ''}`}
      title={on ? `On since ${new Date(on.at).toLocaleString('en-PH')}${on.name ? `, by ${on.name}` : ''}. The public sees: ${DELAYED_TEXT}` : `Tell the public: ${DELAYED_TEXT}`}>
      <input type="checkbox" checked={checked} disabled={pending !== null}
        onChange={async (e) => { const v = e.target.checked; setPending(v); await setBase(`delayed:${deptId}`, v ? 'on' : null); setPending(null); }} />
      {DELAYED_LABEL}
    </label>
  );
}

/** An annex's bicam labels, the reviewer's multiple-choice dropdown (ReviewFilterBar.tsx): any checked label. */
function LabelFilter({ projects, on, onChange }: { projects: BProject[]; on?: Tags; onChange: (mv: string[]) => void }) {
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const p of projects) { const m = bicamMove(p); if (m) c.set(m, (c.get(m) ?? 0) + 1); }
    return c;
  }, [projects]);
  const checked = (Object.keys(MOVE_LABEL) as BicamMove[]).filter((k) => on?.has(k));
  const toggle = (k: BicamMove) => onChange(checked.includes(k) ? checked.filter((x) => x !== k) : [...checked, k]);
  const max = Math.max(1, projects.length);
  return (
    <div className="bc-rv">
      <Dropdown label="Bicam label" count={checked.length} active={checked.length > 0} wide={MOVE_GROUPS.filter((g) => g.keys.some((k) => counts.get(k) || on?.has(k))).length > 1}>
        <p className="rv-dd-note">What the bicam report did with each project, against the House bill and the Senate’s version.</p>
        <div className="rv-dd-cols">
          {MOVE_GROUPS.map((g) => {
            const keys = g.keys.filter((k) => counts.get(k) || on?.has(k));
            return keys.length > 0 && (
              <div key={g.title} className="rv-dd-group">
                <h3>{g.title}</h3>
                {keys.map((k) => (
                  <Check key={k} checked={!!on?.has(k)} onChange={() => toggle(k)} label={MOVE_LABEL[k]} note={MOVE_TITLE[k]}
                    k={counts.get(k) ?? 0} max={max} />
                ))}
              </div>
            );
          })}
        </div>
        <PanelFoot>
          <span>Projects with any checked label.</span>
          {checked.length > 0 && <button type="button" onClick={() => onChange([])}>Clear</button>}
        </PanelFoot>
      </Dropdown>
    </div>
  );
}

function DeptBase({ deptId }: { deptId: string }) {
  const { values, me, setBase, editorView } = useLive();
  const own = values.get(`set:base:${deptId}`)?.text as Base | null | undefined;
  const g = globalBase(values);
  if (!editorView || !me?.admin) {
    return own ? <span className="bc-chip">Starts from the {BASE_LABEL[own]}</span> : null;
  }
  return (
    <label className="bc-base">
      <span>Start from</span>
      <select value={own ?? ''} onChange={(e) => void setBase(`base:${deptId}`, (e.target.value || null) as Base | null)}>
        <option value="">Like the whole bill ({BASE_LABEL[g]})</option>
        <option value="house">House bill</option>
        <option value="senate">Senate’s version</option>
      </select>
    </label>
  );
}

function AnnexView({ annexKey }: { annexKey: string }) {
  const { overview, paths } = useLive();
  const annex = overview!.annexes.find((a) => a.key === annexKey);
  // DPWH: the section built from its annex; the others: the lines their projects break down.
  const focus = useMemo<ViewOpts['focus']>(() => (annexKey === 'dpwh'
    ? (_n, x) => !!x && isProject(x)
    : (_n, x) => !!x && !isProject(x) && x.z === annexKey && !!x.pj?.length), [annexKey]);
  if (!annex) return <p className="bc-empty">No such annex. <Link to={paths.root}>Back to the General Summary</Link>.</p>;
  return <DeptView key={`annex-${annexKey}`} deptId={annex.dept} focus={focus} annex={annex} />;
}

// --------------------------------------------------------------------------------------------------------------------
// One line or project

/** The committee report (the GAA as enrolled) by volume, on R2 at bicam/2027/pdf/. */
const GAA_DOC: Record<string, string> = {
  'gaa2027-vol-ia': 'Bicam report (GAA as enrolled), Volume I-A',
  'gaa2027-vol-ib': 'Bicam report (GAA as enrolled), Volume I-B',
  'gaa2027-vol-ic': 'Bicam report (GAA as enrolled), Volume I-C',
  'gaa2027-vol-ii': 'Bicam report (GAA as enrolled), Volume II',
};

function Pages({ x }: { x: BItem }) {
  const { overview } = useLive();
  const links: ReactNode[] = [];
  if (isProject(x)) {
    if (x.np) links.push(<a key="n" href={pdfHref(x.np[0], x.np[1])} target="_blank" rel="noopener noreferrer">NEP p.{x.np[1]}</a>);
    if (x.hp) links.push(<a key="h" href={pdfHref(x.hp[0], x.hp[1])} target="_blank" rel="noopener noreferrer">House p.{x.hp[1]}</a>);
    if (x.sp) links.push(<a key="s" href={pdfHref(x.sp[0], x.sp[1])} target="_blank" rel="noopener noreferrer">Senate p.{x.sp[1]}</a>);
  } else {
    if (x.q) links.push(<a key="n" href={pdfHref(x.q[0], x.q[1])} target="_blank" rel="noopener noreferrer">NEP p.{x.q[2]}</a>);
    if (x.p) links.push(<a key="h" href={pdfHref(x.p[0], x.p[1])} target="_blank" rel="noopener noreferrer">House p.{x.p[2]}{x.p[3] ? ` l.${x.p[3]}` : ''}</a>);
    const annexA = overview ? overview.senate.documents.find((d) => d.role === 'annex_a')?.key : null;
    if (x.sp && annexA) links.push(<a key="s" href={pdfHref(annexA, x.sp)} target="_blank" rel="noopener noreferrer">Senate Annex A p.{x.sp}</a>);
  }
  if (x.gp) links.push(<a key="b" href={pdfHref(x.gp[0], x.gp[1])} target="_blank" rel="noopener noreferrer" title={`${GAA_DOC[x.gp[0]] ?? 'The bicameral conference committee report'}, PDF page ${x.gp[1]}`}>Bicam report p.{x.gp[1]}</a>);
  if (!links.length) return null;
  return <span className="bc-pages">{links.map((l, i) => <Fragment key={i}>{i > 0 && ' · '}{l}</Fragment>)}</span>;
}

const GAA_ONLY = 'In the bicameral conference committee report (the GAA as enrolled), but not a line or project in the House bill or the Senate’s version as we read them: the conference added it, or renamed or moved one of theirs.';

function ItemTags({ x }: { x: BItem }) {
  const tags: ReactNode[] = [];
  if (isProject(x)) {
    if (x.st && x.st !== 'unchanged' && x.st !== 'renamed') tags.push(<span key="st" className={`bc-chip bc-st-${x.st}`}>{STATUS_LABEL[x.st] ?? x.st}</span>);
    if (x.u) tags.push(<span key="u" className="bc-chip" title="The Senate’s documents for this project are pending submission to its official portals.">Pending documents</span>);
    // What the bicam did with it, after the Senate's label (a project the Senate removed may be back in the report).
    const mv = BICAM_FINAL ? bicamMove(x) : null;
    if (mv) tags.push(<span key="mv" className={`bc-chip bc-mv bc-mv-${mv}`} title={MOVE_TITLE[mv]}>{MOVE_LABEL[mv]}</span>);
    if (x.o === 'gaa' && mv !== 'added') tags.push(<span key="o" className="bc-chip bc-chip-bicam" title={GAA_ONLY}>Bicam report only</span>);
  } else {
    if (x.o === 'senate') tags.push(<span key="o" className="bc-chip bc-chip-senate">Senate insertion</span>);
    if (x.o === 'nep') tags.push(<span key="o" className="bc-chip bc-st-nep_only">NEP only</span>);
    if (x.o === 'house') tags.push(<span key="o" className="bc-chip">House only</span>);
    if (x.o === 'rest') tags.push(<span key="o" className="bc-chip" title="What the Senate’s printed total for this agency differs from its lines by: rows Annex A prints that we couldn’t place on a line.">Reconciling line</span>);
    if (x.o === 'projects') tags.push(<span key="o" className="bc-chip">projects only</span>);
    if (x.o === 'bicam') tags.push(<span key="o" className="bc-chip bc-chip-bicam" title={`The bicameral conference’s matrix gives “${x.m ?? 'this heading'}” only as a total. Until its line items are out, this line carries the difference between that total and the lines and projects under this heading (pending ones at their starting amounts); it goes back to 0 as they’re itemized.`}>Not yet itemized</span>);
    if (x.o === 'gaa') tags.push(<span key="o" className="bc-chip bc-chip-bicam" title={GAA_ONLY}>Bicam report only</span>);
    if (x.a) tags.push(<span key="a" className="bc-chip">school list</span>);
  }
  return <>{tags}</>;
}

function ItemRow({ x, depth, dept, base, label, target, onPanel, pjOpen, onPj }: {
  x: BItem; depth: number; dept: string; base: Base; label: string; target: boolean;
  onPanel: () => void; pjOpen?: boolean; onPj?: () => void;
}) {
  const { values, canEdit, edit, flashes, editorView } = useLive();
  const v = itemValue(x, values, base);
  const entry = values.get(x.id);
  const edited = isEdited(x, values);
  const editable = canEdit && isEditable(x);
  const flash = flashes.has(x.id);
  const childEdited = !isProject(x) && !!x.pj?.some((p) => isEdited(p, values));
  const approved = isApproved(x, values);
  const carried = isCarried(x, values);
  const set = (value: number | null) => void edit(x, dept, label, value);
  const approve = (on: boolean) => void edit(x, dept, label, v, { approved: on });
  return (
    <tr data-item={x.id} className={`bc-item ${isProject(x) ? 'bc-proj' : 'bc-line'} ${edited ? 'bc-edited' : ''} ${editorView && approved ? 'bc-approved' : ''} ${flash ? 'bc-flash' : ''} ${target ? 'bc-target' : ''} ${x.h !== x.s ? 'bc-differs' : ''}`}>
      <td className="bc-label" style={{ paddingLeft: `${0.5 + depth * 1.1}rem` }}>
        {pjOpen !== undefined && <button type="button" className="bc-caret" aria-expanded={pjOpen} onClick={onPj} title="Its projects">{pjOpen ? '▾' : '▸'}</button>}
        {isProject(x) ? (
          <span className="bc-proj-t">
            {x.t}
            {x.ht && <span className="bc-ht" title="The House bill’s title">House: {x.ht}</span>}
            {x.gs ? <span className="bc-ht" title="How the bicameral conference committee report prints it">Bicam report: printed as {x.gs} lines</span>
              : x.gt?.map((t, i) => <span key={i} className="bc-ht" title="How the bicameral conference committee report prints it">Bicam report: {t}</span>)}
          </span>
        ) : (
          <span className="bc-class">{x.o === 'bicam' && x.m ? <>Matrix: {x.m}</> : CLASS_LABEL[x.e] || 'Line'}{x.pj?.length ? <span className="bc-muted"> · {x.pj.length.toLocaleString()} projects</span> : null}</span>
        )}
        <ItemTags x={x} />
        <Pages x={x} />
      </td>
      <td className="num">{peso(x.n)}</td>
      <td className="num">{peso(x.h)}</td>
      <td className="num">{peso(x.s)}</td>
      {!editorView ? (() => { const dd = itemDecided(x, values); return <PublicCells item b={publicValue(x, values, base)} h={x.h} s={x.s} k={dd.k} c={dd.c && !dd.k ? 1 : 0} />; })() : (<>
      <td className={`num bc-col-bicam ${editable ? 'bc-editable' : ''} ${edited || childEdited ? '' : 'bc-unset'}`}>
        {editable ? <AmountInput value={v} onSave={set} x={x} />
          : <span className={childEdited ? 'bc-from-pj' : ''} title={!isProject(x) && x.pj?.length ? 'Its projects set it.' : undefined}>{peso(v)}</span>}
        {editable && (
          <span className="bc-apply">
            {/* Jason, 2026-12-12: "an apply button on either house or senate button to indicate which one", "a checkbox to
                approve it"; then the NEP too ("we need the NEP ≠ House as well included and support changes"). The button
                whose amount the line has is lit. */}
            <button type="button" className={`bc-apply-btn ${v === x.n ? 'on' : ''}`} onClick={() => set(x.n)}
              title={`Apply the NEP’s amount (${peso(x.n)})`} aria-pressed={v === x.n}>NEP</button>
            <button type="button" className={`bc-apply-btn ${v === x.h ? 'on' : ''}`} onClick={() => set(x.h)}
              title={`Apply the House bill’s amount (${peso(x.h)})`} aria-pressed={v === x.h}>House</button>
            <button type="button" className={`bc-apply-btn ${v === x.s ? 'on' : ''}`} onClick={() => set(x.s)}
              title={`Apply the Senate’s amount (${peso(x.s)})`} aria-pressed={v === x.s}>Senate</button>
          </span>
        )}
        {editable && (
          <span className="bc-apply">
            <label className={`bc-approve ${approved ? 'on' : ''} ${carried ? 'carried' : ''}`}
              title={carried ? 'Carried over unchanged (not debated): the public sees this amount. Untick to withdraw.'
                : approved ? 'Approved: the public sees this amount. Untick to withdraw.' : `Approve ${peso(v)}: the public will see it`}>
              <input type="checkbox" checked={approved} onChange={(e) => approve(e.target.checked)} />{carried ? 'Carried over' : 'Approve'}
            </label>
          </span>
        )}
        {editorView && !editable && !isProject(x) && x.pj?.length ? (
          <span className={`bc-approve-ro ${approved ? 'on' : ''}`}>{carried ? '✓ carried over' : approved ? '✓ approved' : 'by its projects'}</span>
        ) : null}
        {entry && entry.value != null && !(entry.approved === 1 || entry.approved === 2) && (
          <span className="bc-draft" title="Saved, but the public doesn’t see it until someone ticks Approve">Draft · not public until approved</span>
        )}
        {entry && entry.value != null && (entry.name
          ? <span className="bc-who" title={`${entry.name}, ${new Date(entry.at).toLocaleString('en-PH')}${entry.note ? `: ${entry.note}` : ''}`}>{entry.name} · {ago(entry.at)}</span>
          : <span className="bc-who" title={new Date(entry.at).toLocaleString('en-PH')}>changed {ago(entry.at)}</span>)}
      </td>
      <DiffsCell b={v} h={x.h} s={x.s} />
      </>)}
      <td className="bc-act">
        <button type="button" className="bc-more-btn" title={canEdit ? 'History, notes, remove, back to start' : 'History'} onClick={onPanel}>⋯</button>
      </td>
    </tr>
  );
}

/**
 * The editor's amount: an input, always there (Jason, 2026-12-11: "make the input visible immediately"). Focus selects
 * it; Enter saves and goes to the next one; ↑ ↓ save and move; Esc puts the amount back. A blur saves too.
 */
function AmountInput({ value, onSave, x }: { value: number; onSave: (v: number | null) => void; x: BItem }) {
  // What the editor is typing; null when they aren't, so others' edits show as they arrive. The ref is read by the
  // handlers: Enter saves and moves the focus, and the blur that follows must not save again.
  const [draft, setDraftState] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const setDraft = (d: string | null) => { draftRef.current = d; setDraftState(d); };
  const justFocused = useRef(false);
  const [bad, setBad] = useState(false);
  const commit = (): boolean => {
    const d = draftRef.current;
    if (d == null) return true;
    const t = d.trim();
    if (t === '' || t === peso(value)) { setDraft(null); return true; }
    const v = parseAmount(t, value);
    if (v == null) { setBad(true); return false; }
    setDraft(null);
    if (v !== value) onSave(v);
    return true;
  };
  const move = (dir: 1 | -1) => {
    const cells = [...document.querySelectorAll<HTMLInputElement>('input[data-bicam-cell]')];
    const me = cells.findIndex((c) => c.dataset.bicamCell === x.id);
    cells[me + dir]?.focus();
  };
  const onKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); if (commit()) move(1); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (commit()) move(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Escape') { e.preventDefault(); setDraft(peso(value)); setBad(false); e.currentTarget.select(); }
  };
  return (
    <input className={`bc-input ${bad ? 'bad' : ''} ${draft != null && draft !== peso(value) ? 'dirty' : ''}`}
      data-bicam-cell={x.id} value={draft ?? peso(value)} inputMode="decimal" aria-label="Bicameral amount, pesos" autoComplete="off"
      onFocus={(e) => { setDraft(peso(value)); setBad(false); e.currentTarget.select(); justFocused.current = true; }}
      // The click that focused it would put the caret down and lose the selection.
      onMouseUp={(e) => { if (justFocused.current) { e.preventDefault(); justFocused.current = false; } }}
      onChange={(e) => { setDraft(e.target.value); setBad(false); justFocused.current = false; }}
      onKeyDown={onKey}
      onBlur={() => { justFocused.current = false; if (!commit()) { setDraft(null); setBad(false); } }} />
  );
}

function ItemPanel({ x, label, dept, base, onClose }: { x: BItem; label: string; dept: string; base: Base; onClose: () => void }) {
  const { values, canEdit, edit, undo, seq, token, editorView } = useLive();
  const [hist, setHist] = useState<BEntry[] | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const v = itemValue(x, values, base);
  const entry = values.get(x.id);
  useEffect(() => {
    let off = false;
    (async () => {
      try { const r = await fetchLog({ item: x.id, limit: 100 }, await token()); if (!off) setHist(r.entries); } catch { if (!off) setHist([]); }
    })();
    return () => { off = true; };
  }, [x.id, seq, token]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const save = async (value: number | null) => {
    setBusy(true);
    const ok = await edit(x, dept, label, value, { note: note.trim() });
    setBusy(false);
    if (ok) { setText(''); setNote(''); }
  };
  const typed = text.trim() ? parseAmount(text, v) : null;
  return (
    <div className="bc-panel-bg" onClick={onClose}>
      <aside className="bc-panel" role="dialog" aria-label="History" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="bc-panel-x" onClick={onClose} aria-label="Close">×</button>
        <h3>{isProject(x) ? x.t : label}</h3>
        {isProject(x) && <p className="bc-muted">{[x.of, x.r].filter(Boolean).join(', ')}{x.st ? ` · ${STATUS_LABEL[x.st] ?? x.st}` : ''}{BICAM_FINAL && bicamMove(x) ? ` · ${MOVE_LABEL[bicamMove(x)!]}` : ''}</p>}
        {!isProject(x) && <p className="bc-muted">{label}</p>}
        <p><Pages x={x} /></p>
        <dl className="bc-panel-amounts">
          <div><dt>NEP</dt><dd>{peso(x.n)}</dd></div>
          <div><dt>House bill</dt><dd>{peso(x.h)}</dd></div>
          <div><dt>Senate</dt><dd>{peso(x.s)}</dd></div>
          <div className="bc-dept-bicam"><dt>Bicam</dt><dd>{BICAM_FINAL || editorView || entry?.value != null ? peso(v) : '— pending'}</dd></div>
        </dl>
        <p className="bc-muted">
          {BICAM_FINAL
            ? (v !== x.h
              ? (x.h ? <>The committee report’s amount: the conference changed the House bill’s ({peso(x.h)}).</>
                : <>The committee report’s amount; the House bill didn’t have it.</>)
              : <>The committee report’s amount: the House bill’s, unchanged.</>)
            : entry?.value != null
            ? <>{entry.name ? `Set by ${entry.name}` : 'Changed in the bicameral conference'}, {new Date(entry.at).toLocaleString('en-PH')}.</>
            : editorView ? <>Unchanged so far: the {BASE_LABEL[base]}’s amount ({peso(startOf(x, base))}).</>
              : <>Pending: the bicameral conference hasn’t decided it yet.</>}
        </p>
        {canEdit && isEditable(x) && (
          <form className="bc-panel-form" onSubmit={(e) => { e.preventDefault(); if (typed != null) void save(typed); }}>
            <label>New amount (pesos; 1.5B, 250M, +5M)
              <input value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" placeholder={peso(v)} />
            </label>
            {text.trim() && <span className="bc-muted">{typed == null ? 'Not a number.' : `= ₱${peso(typed)}`}</span>}
            <label>Note (what the conference decided, and where; only encoders see it)
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} />
            </label>
            <div className="bc-panel-btns">
              <button type="submit" className="bc-btn bc-btn-primary" disabled={busy || typed == null}>Save</button>
              <button type="button" className="bc-btn" disabled={busy} onClick={() => void save(x.n)}>NEP ({short(x.n)})</button>
              <button type="button" className="bc-btn" disabled={busy} onClick={() => void save(x.h)}>House ({short(x.h)})</button>
              <button type="button" className="bc-btn" disabled={busy} onClick={() => void save(x.s)}>Senate ({short(x.s)})</button>
              <button type="button" className="bc-btn" disabled={busy} onClick={() => void save(0)}>Remove (0)</button>
              <button type="button" className="bc-btn" disabled={busy || entry?.value == null} onClick={() => void save(null)}>Back to start</button>
              <button type="button" className={`bc-btn ${isApproved(x, values) ? '' : 'bc-btn-approve'}`} disabled={busy}
                onClick={async () => { setBusy(true); await edit(x, dept, label, v, { approved: !isApproved(x, values), note: note.trim() }); setBusy(false); setNote(''); }}>
                {isApproved(x, values) ? 'Withdraw approval' : `Approve ${short(v)}`}
              </button>
            </div>
          </form>
        )}
        {editorView && !isEditable(x) && <p className="bc-note">Its projects set this line: edit them, and the line follows.</p>}
        <h4>History</h4>
        {hist == null ? <p className="bc-muted">Loading…</p> : hist.length === 0 ? <p className="bc-muted">No changes yet.</p> : (
          <ol className="bc-hist">
            {hist.map((e, i) => (
              <li key={e.seq}>
                <span className="bc-muted">#{e.seq} · {new Date(e.at).toLocaleString('en-PH')}</span> {e.name && <b>{e.name}</b>}{' '}
                {e.prev == null ? 'start' : peso(e.prev)} → {e.value == null ? 'back to start' : peso(e.value)}
                {e.approved === 1 && <span className="bc-chip bc-chip-ok">approved</span>}
                {e.approved === 2 && <span className="bc-chip bc-chip-ok">carried over</span>}
                {!(e.approved === 1 || e.approved === 2) && (e.prev_approved === 1 || e.prev_approved === 2) && <span className="bc-chip">approval withdrawn</span>}
                {e.undoes && <span className="bc-chip">undo of #{e.undoes}</span>}
                {e.note && <div className="bc-hist-note">{e.note}</div>}
                {canEdit && i === 0 && entry?.seq === e.seq && <button type="button" className="bc-link" onClick={() => void undo(e.seq)}>Undo</button>}
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}

// --------------------------------------------------------------------------------------------------------------------
// The log: every edit (editors), every change (the public)

function LogView() {
  const { canEdit, undo, values, seq, overview, paths, editorView, token } = useLive();
  const [entries, setEntries] = useState<BEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [dept, setDept] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const r = await fetchLog({ dept: dept || undefined, limit: 200 }, await token());
        if (!off) { setEntries(editorView ? r.entries : r.entries.filter((e) => !e.item.startsWith('set:'))); setMore(r.more); }
      } catch { if (!off) setEntries([]); }
    })();
    return () => { off = true; };
  }, [dept, seq, token, editorView]);
  const loadMore = async () => {
    if (!entries?.length) return;
    const r = await fetchLog({ dept: dept || undefined, before: entries[entries.length - 1].seq, limit: 200 }, await token());
    setEntries([...entries, ...(editorView ? r.entries : r.entries.filter((e) => !e.item.startsWith('set:')))]); setMore(r.more);
  };
  const names = new Map(overview!.depts.map((d) => [d.id, titleCase(d.name)]));
  const csv = () => download(`bettergov-bicam-2027-${editorView ? 'edit-log' : 'changes'}.csv`, [
    ['entry', 'at', ...(editorView ? ['encoder'] : []), 'department', 'item', 'what', 'from', 'to', 'approved', 'nep', 'house', 'senate', ...(editorView ? ['note'] : []), 'undoes'],
    ...(entries ?? []).map((e) => [String(e.seq), e.at, ...(editorView ? [e.name ?? ''] : []), e.dept ?? '', e.item, e.label,
      e.prev == null ? (e.prev_text ?? '') : String(e.prev), e.value == null ? (e.text ?? '') : String(e.value), e.approved === 1 ? 'decided' : e.approved === 2 ? 'carried over' : 'no',
      String(e.nep ?? ''), String(e.house ?? ''), String(e.senate ?? ''), ...(editorView ? [e.note ?? ''] : []), String(e.undoes ?? '')]),
  ]);
  return (
    <div className="bc-log">
      <div className="bc-view-head">
        <h2>{editorView ? 'Edit log' : 'Every change'}</h2>
        <p className="bc-note">{editorView
          ? 'Every edit, newest first, drafts and approvals. Nothing is deleted: an undo is an entry of its own.'
          : 'Every decision of the bicameral conference on a line or a project, as approved by BetterGov’s encoders, newest first. A correction is a decision of its own.'}</p>
        <div className="bc-toolbar">
          <select value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">Every department</option>
            {overview!.depts.map((d) => <option key={d.id} value={d.id}>{d.roman}. {titleCase(d.name)}</option>)}
          </select>
          <button type="button" className="bc-btn" onClick={csv} disabled={!entries?.length}>CSV (shown entries)</button>
        </div>
      </div>
      {entries == null ? <p className="bc-empty">Loading…</p> : entries.length === 0 ? <p className="bc-empty">No changes yet.</p> : (
        <table className="bc-table bc-log-table">
          <thead><tr><th>#</th><th>When</th>{editorView && <th>Who</th>}<th>What</th><th className="num">From</th><th className="num">To</th>{editorView && <><th>Approved</th><th>Note</th><th /></>}</tr></thead>
          <tbody>
            {entries.map((e) => {
              const setting = e.item.startsWith('set:');
              const latest = values.get(e.item)?.seq === e.seq;
              return (
                <tr key={e.seq}>
                  <td className="num">{e.seq}</td>
                  <td title={e.at}>{new Date(e.at).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                  {editorView && <td>{e.name}</td>}
                  <td>
                    {e.dept && !setting
                      ? <button type="button" className="bc-link" onClick={() => navigate(`${paths.dept(e.dept!)}?item=${encodeURIComponent(e.item)}`)}>{e.label || e.item}</button>
                      : e.label || e.item}
                    {e.dept && <div className="bc-muted">{names.get(e.dept)}</div>}
                    {!editorView && e.undoes && <span className="bc-chip">correction</span>}
                  </td>
                  <td className="num">{setting ? (e.prev_text ?? 'default') : e.prev == null ? 'start' : peso(e.prev)}</td>
                  <td className="num">{setting ? (e.text ?? 'default') : !editorView && !(e.approved === 1 || e.approved === 2) ? 'withdrawn: pending again' : e.value == null ? 'back to start' : peso(e.value)}</td>
                  {editorView && (
                    <>
                      <td>{e.approved === 1 ? <span className="bc-chip bc-chip-ok">approved</span> : e.approved === 2 ? <span className="bc-chip bc-chip-ok">carried over</span> : (e.prev_approved === 1 || e.prev_approved === 2) ? <span className="bc-chip">withdrawn</span> : ''}</td>
                      <td>{e.note}{e.undoes && <span className="bc-chip">undo of #{e.undoes}</span>}</td>
                      <td>{canEdit && latest && <button type="button" className="bc-link" onClick={() => void undo(e.seq)}>Undo</button>}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {more && <button type="button" className="bc-btn" onClick={() => void loadMore()}>Older entries</button>}
    </div>
  );
}

// --------------------------------------------------------------------------------------------------------------------
// CSV

// The public's bicam column is the amount as it stands (a line not decided carries over its starting amount).
// Final: `changed` (yes where the bicam report's amount differs from the House bill's) instead of when and whether approved.
const csvHead = (full: boolean) => ['department', 'agency', 'headings', 'item_id', 'kind', 'class', 'title', 'nep', 'house', 'senate', 'bicam',
  ...(BICAM_FINAL ? ['changed'] : ['changed_at', full ? 'approved' : 'decided']), 'senate_label', ...(BICAM_FINAL ? ['bicam_label'] : []),
  ...(full ? ['edited_by', 'note'] : [])];
function deptCsvRows(d: BDept, values: Values, full: boolean, focus?: ViewOpts['focus']): string[][] {
  const base = baseFor(values, d.id);
  const out: string[][] = [];
  for (const a of d.agencies) {
    for (const { x, path, parent } of walkItems(a.tree)) {
      if (focus && !focus(path[path.length - 1], parent ?? x)) continue;
      const e = values.get(x.id);
      const set = e?.value != null;
      out.push([
        d.name, a.name, path.map((n) => n.l).join(' > '), x.id, isProject(x) || parent ? 'project' : 'line',
        isProject(x) ? '' : CLASS_LABEL[(x as BLine).e], isProject(x) ? (x as BProject).t : '',
        String(x.n), String(x.h), String(x.s),
        full ? String(itemValue(x, values, base)) : String(publicValue(x, values, base)),
        ...(BICAM_FINAL ? [publicValue(x, values, base) !== x.h ? 'yes' : 'no'] : [set ? e!.at : '', isApproved(x, values) ? 'yes' : 'no']),
        isProject(x) && x.st ? STATUS_LABEL[x.st] ?? x.st : '',
        ...(BICAM_FINAL ? [isProject(x) ? (() => { const m = bicamMove(x); return m ? MOVE_LABEL[m] : ''; })() : ''] : []), ...(full ? [set ? e!.name ?? '' : '', set ? e!.note ?? '' : ''] : []),
      ]);
    }
  }
  return out;
}
function download(name: string, rows: string[][]) {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const blob = new Blob([`\uFEFF${rows.map((r) => r.map(esc).join(',')).join('\n')}\n`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
