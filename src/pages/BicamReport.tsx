/**
 * `/bicam/2027/report/*`: an executive report on the bicameral conference committee report (the GAA as enrolled,
 * "BICAM Report (H.B. No. 10858)"), in the shape of the Senate's (SenateReport.tsx) and the House bill review report's:
 * a bar, pages on the left, cards and tables (hgab-review-report.css, senate.css). Jason, 2026-12-23: "make me the
 * bicam report page similar to our other report pages". Public since 2026-12-29 (Jason: "Public, linked from review
 * report"): in the sitemap, linked from the House bill's project red-flag report (and linking to it), not in a menu.
 *
 * Every figure comes from bicam/2027/report.json (scripts/bicam/report-2027/build_report.py; the Insertions page's project
 * list from report-insertions.json, beside it), built from the reconciled
 * report: each line's and project's NEP, House bill, Senate (third reading) and bicam amounts, the departments against
 * the General Summary, and the Bicam page before and after the update of 23 December. Nothing about encoders: no
 * names, no drafts.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import * as fmt from '../lib/format';
import { HGAB_ROOT, cached, getJson } from '../lib/hgab';
import { dataUrl } from '../lib/data-url';
import { BICAM_REPORT_ROOT, BICAM_ROOT, MOVE_GROUPS, MOVE_LABEL, MOVE_TITLE, STATUS_LABEL, type BicamMove } from '../lib/bicam';
import { nameCase } from '../lib/senate';
import { downloadCsv } from '../lib/csv';
import { longDate, type PageChange } from '../lib/page-changes';
import { PageChanges } from '../components/PageChanges';
import { Check, Dropdown, PanelFoot } from '../components/FilterDropdown';
import '../hgab-review-report.css';
import '../senate.css';
import '../bicam-report.css';


type Followed = 'house' | 'senate' | 'between' | 'neither' | 'same' | 'both_changed';
interface Amounts { nep: number; house: number; senate: number; bicam: number; before: number }
interface Dept extends Amounts { id: string; roman: string | null; name: string }
/** A line (named by its most specific heading, with fund source and expense class; `context` the program above it,
 *  `where` its region and office) or a project (its title; `region`, `office`). */
interface Item {
  id: string; dept: string; department: string; agency: string; label: string; context?: string; where?: string;
  nep: number; house: number; senate: number; bicam: number; followed: Followed; type?: string; region?: string; office?: string; was?: number; n?: number;
  /** A project's Senate label and what the bicam did with it (the Bicam page's labels). */
  st?: string; move?: BicamMove;
}
/** Where an item sits, under its name: department, agency (when it isn't the department's own name), program, place. */
function itemSub(x: Item) {
  const parts = [nameCase(x.department)];
  if (x.agency && x.agency.toLowerCase() !== x.department.toLowerCase() && !x.region) parts.push(nameCase(x.agency));
  if (x.context && x.context.toLowerCase() !== x.agency.toLowerCase()) parts.push(nameCase(x.context));
  if (x.where) parts.push(nameCase(x.where));
  if (x.region) parts.push(x.office ? `${x.region}, ${x.office}` : x.region);
  if (x.type && x.type !== 'line') parts.push(TYPE_NAME[x.type]);
  return parts.join(' · ');
}
interface Cell { n: number; house: number; senate: number; bicam: number }
interface Program {
  n: number; nep: number; house: number; senate: number; bicam: number;
  kept: Cell; raised: Cell; cut: Cell; removed: Cell; new: Cell;
  senate_added_kept: Cell; senate_added_dropped: Cell; house_inserted: Cell; house_inserted_removed: Cell;
}
interface Group { name: string; n: number; house: number; senate: number; bicam: number; removed_n: number; new_n: number }
interface Sums { n: number; nep: number; house: number; senate: number; bicam: number }
type ByKind = Record<'all' | 'dpwh' | 'fmr' | 'hfep' | 'nia', Sums>;
interface Report {
  built_at: string;
  senate_version: { key: string; label: string; date: string } | null;
  ceiling: number;
  totals: Record<'total' | 'programmed' | 'unprogrammed', Amounts>;
  departments: Dept[];
  dept_followed: Record<string, Followed>;
  followed: Record<'activities' | 'lines' | 'dpwh' | 'fmr' | 'hfep' | 'nia', Record<Followed, { n: number; amount: number }>>;
  big_vs_house: Item[];
  big_vs_senate: Item[];
  programs: Record<'dpwh' | 'fmr' | 'hfep' | 'nia', Program>;
  dpwh: { raised: Item[]; removed: Item[]; new: Item[]; programs: Group[]; regions: Group[] };
  foreign_assisted: {
    n: number; nep: number; house: number; senate: number; bicam: number;
    by_department: Array<{ department: string; n: number; nep: number; house: number; senate: number; bicam: number }>;
    unprogrammed: { nep: number; house: number; senate: number; bicam: number };
    largest: Item[];
  };
  new_items: { n: number; amount: number; groups: Array<{ department: string; type: string; n: number; amount: number }>; largest: Item[] };
  dropped: { n: number; house: number; groups: Array<{ department: string; type: string; n: number; amount: number }>; largest: Item[] };
  /** The four project lists by what each chamber and the report did (insertions, and what the Senate removed). */
  insertions?: {
    put_back: { by_kind: ByKind; stays_removed: ByKind; at_house: ByKind; house_inserted: ByKind; regions: Array<{ name: string } & Sums>; largest: Item[] };
    senate: { all: ByKind; kept: ByKind; new_amount: ByKind; removed: ByKind; largest_kept: Item[]; largest_removed: Item[] };
    house: { all: ByKind; kept: ByKind; changed: ByKind; removed: ByKind; senate_removed: ByKind; largest_removed: Item[] };
    bicam_only: { by_kind: ByKind; nep_put_back: ByKind; largest: Item[] };
  };
  update: {
    set_on: string; items: number; changed_on_page: number; carried_changed: number; delayed_flags_off: number;
    entries: { first: number; corrections: number; already: number };
    status_before: Record<'decided' | 'carried over' | 'pending' | 'new', number>;
    status_after: Record<'decided' | 'carried over' | 'decided_at_house', number>;
    overridden: { n: number; placeholders: number; by_department: Array<{ department: string; n: number; change: number }>; largest: Item[] };
  };
  source: { dpwh_projects: number; dpwh_total: number; fmr_total: number; agencies: Array<{ name: string; no: string }> };
  checks: { departments: number; departments_match: number; grand_total_match: boolean };
}

const loadReport = () => cached('bicam:2027:report', () => getJson<Report>(dataUrl('bicam/2027/report.json'), 'Could not load the bicam report'));

const TITLE = 'What the bicameral conference changed in the 2027 budget';
const PAGES: ReadonlyArray<{ slug: string; label: string; note: string }> = [
  { slug: '', label: 'Overview', note: '' },
  { slug: 'bill', label: 'The whole bill', note: 'The totals, and every department in the NEP, the House bill, the Senate’s version and the report.' },
  { slug: 'whose', label: 'House or Senate?', note: 'Where the two chambers disagreed, whose amount the conference kept, line by line and project by project.' },
  { slug: 'largest', label: 'Largest changes', note: 'The lines the conference moved most from the House bill, and from the Senate’s version.' },
  { slug: 'programs', label: 'Infrastructure programs', note: 'DPWH, farm-to-market roads, health facilities and irrigation, project by project.' },
  { slug: 'dpwh', label: 'DPWH', note: 'DPWH by program and region, and the projects raised, removed and added.' },
  { slug: 'foreign-assisted', label: 'Foreign-assisted projects', note: 'Less programmed budget for loan-funded projects, more in Unprogrammed Appropriations.' },
  { slug: 'insertions', label: 'Insertions and restored projects', note: 'Projects each chamber inserted, the ones the Senate removed that the report restores, and the report’s own.' },
  { slug: 'new-and-dropped', label: 'New and dropped', note: 'What the report has that neither chamber had, and the House items it doesn’t fund.' },
  { slug: 'update', label: 'Our update', note: 'What changed on the Bicam page on 23 December, and the encoders’ decisions the report overrode.' },
  { slug: 'about', label: 'About this report', note: 'Where every figure comes from, and what it does not say.' },
];
const reportPath = (slug: string) => (slug ? `${BICAM_REPORT_ROOT}/${slug}` : BICAM_REPORT_ROOT);

// A true minus for the rare negative (an encoder's entry on the Our update page), as `signed` has.
const php = (v: number | null | undefined) => (v == null ? '—' : v < 0 ? `−${fmt.shortPhp(-v)}` : fmt.shortPhp(v));
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt.shortPhp(Math.abs(v))}`;
const trillion = (v: number) => `${(v / 1e12).toFixed(3)}T`;
const n = (v: number) => v.toLocaleString('en-US');
const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(0)}%` : '—');
const deptChange = (r: Report, id: string) => { const d = r.departments.find((x) => x.id === id); return d ? d.bicam - d.house : 0; };
const itemPath = (x: { dept: string; id: string }) => `${BICAM_ROOT}/d/${x.dept}?item=${encodeURIComponent(x.id)}`;
const PROGRAM_NAME = { dpwh: 'DPWH projects', fmr: 'Farm-to-market roads (DA)', hfep: 'Health facilities (DOH HFEP)', nia: 'Irrigation (NIA)' } as const;
const TYPE_NAME: Record<string, string> = { line: 'Line', dpwh: 'DPWH project', fmr: 'Farm-to-market road', hfep: 'Health facility', nia: 'NIA project' };
const FOLLOWED: Record<Followed, string> = {
  house: 'House', senate: 'Senate', between: 'In between', neither: 'Neither', same: 'Both agreed', both_changed: 'Changed both',
};
const FOLLOWED_NOTE: Record<Followed, string> = {
  house: 'the House bill’s amount', senate: 'the Senate’s amount', between: 'an amount between the two',
  neither: 'more than both, or less than both', same: 'the amount both chambers had', both_changed: 'a different amount from the one both chambers had',
};

/** The House bill's project red-flag report (REPORT_ROOT in hgab-review-report.ts; not imported, to keep that module out of this page). */
const REVIEW_REPORT_ROOT = `${HGAB_ROOT}/review/report`;
/** When the figures were built, in Philippine time. */
const builtAt = (iso: string) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Manila' });

/** This report's changes, newest first. */
const REPORT_CHANGES: readonly PageChange[] = [
  {
    // Jason, 2026-12-29: the House bill review report goes public and links here ("Public, linked from review report").
    date: '2026-12-29',
    text: 'Made public: this report is now open to everyone, and it links to and from the House bill’s project red-flag report (DPWH projects’ documents, red flags ' +
      'and members’ reviews). Its figures, first set on 23 December 2026, now include every correction to the Bicam pages since, each logged on its page: DPWH ' +
      'projects the report prints in other words (23 and 27 December); DPWH projects under the report’s own program headings (24 and 28 December); lines in the ' +
      'Senate’s annexes we had counted as first in the bicam report (27 and 28 December); an expense class a version adds to an NEP line, no longer an insertion ' +
      '(28 December); and health facilities per component (28 December).',
  },
];

export default function BicamReport() {
  const { pathname } = useLocation();
  const [s, setS] = useState<{ r: Report | null; err: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    loadReport().then((r) => { if (live) setS({ r, err: null }); }).catch((e) => { if (live) setS({ r: null, err: String(e?.message || e) }); });
    return () => { live = false; };
  }, []);
  const page = pathname.slice(BICAM_REPORT_ROOT.length).replace(/^\/+|\/+$/g, '').split('/')[0];
  useEffect(() => {
    window.scrollTo(0, 0);
    const pg = PAGES.find((x) => x.slug && x.slug === page);
    document.title = `${pg ? `${pg.label} · ` : ''}${TITLE} · BetterGov.ph`;
  }, [page]);
  const r = s?.r ?? null;

  return (
    <div className="rr-app">
      <header className="rr-bar">
        <Link to="/" className="rr-brand"><img src="https://assets.bettergov.ph/logos/png/horizontal-primary.png" alt="BetterGov.ph" /></Link>
        <div className="rr-bar-title">
          <h1><Link to={BICAM_REPORT_ROOT}>{TITLE}</Link></h1>
          <span>Executive report · FY2027 bicameral conference committee report · HB 10858</span>
        </div>
        <nav className="rr-bar-links" aria-label="Report">
          <Link to={BICAM_ROOT} className="rr-btn">Bicam page</Link>
          <Link to={REVIEW_REPORT_ROOT} className="rr-btn">Project red-flag report</Link>
          <Link to={`${BICAM_ROOT}/changes`} className="rr-btn">Log</Link>
        </nav>
      </header>
      <div className="rr-layout">
        <nav className="rr-toc" aria-label="Report pages">
          <p className="rr-toc-h">Pages</p>
          <ol>
            {PAGES.map((pg) => (
              <li key={pg.slug}>
                <NavLink to={reportPath(pg.slug)} end={!pg.slug} className={({ isActive }) => (isActive ? 'is-on' : undefined)}>{pg.label}</NavLink>
              </li>
            ))}
          </ol>
        </nav>
        <main className="rr-main">
          <div className="rr-notice">
            <p className="rr-stamp">
              <b>Under citizen review</b> · figures as of {r ? <time dateTime={r.built_at}>{builtAt(r.built_at)}</time> : '…'} (Philippine time)
              {REPORT_CHANGES[0] && <> · <a href="#changes">Updated {longDate(REPORT_CHANGES[0].date)}</a></>}
            </p>
            <p>
              Our reading of the bicameral conference committee report: the General Appropriations Act as enrolled (House Bill 10858, Volumes I-A, I-B,
              I-C and II, and the General Summary), against the House bill and the Senate’s version ({r?.senate_version?.label.toLowerCase() ?? 'third reading'}).
              Every department adds up to the report’s General Summary to the peso. Line by line, the match between versions is ours: before you cite one,
              check it in the report.
            </p>
            <p>Both chambers ratified the report on 23 December 2026; the President may veto items when he signs it.</p>
          </div>
          {s?.err ? <div className="rr-gate"><h2>We couldn’t load the report</h2><p>{s.err}</p></div>
            : !r ? <div className="rr-gate"><span role="status">Loading the report…</span></div> : (
              <Routes>
                <Route index element={<Overview r={r} />} />
                <Route path="bill" element={<BillPage r={r} />} />
                <Route path="whose" element={<WhosePage r={r} />} />
                <Route path="largest" element={<LargestPage r={r} />} />
                <Route path="programs" element={<ProgramsPage r={r} />} />
                <Route path="dpwh" element={<DpwhPage r={r} />} />
                <Route path="foreign-assisted" element={<ForeignAssistedPage r={r} />} />
                <Route path="insertions" element={<InsertionsPage r={r} />} />
                <Route path="new-and-dropped" element={<NewDroppedPage r={r} />} />
                <Route path="update" element={<UpdatePage r={r} />} />
                <Route path="about" element={<AboutPage r={r} />} />
                <Route path="*" element={<PageHead title="No such page"><p><Link to={BICAM_REPORT_ROOT}>Back to the overview</Link></p></PageHead>} />
              </Routes>
            )}
          <PageChanges changes={REPORT_CHANGES} className="rr-changes" title="Changes to this report" />
        </main>
      </div>
    </div>
  );
}

// --- Pieces, as the Senate report's ---------------------------------------------------------------------------------

function PageHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="rr-head">
      <h2>{title}</h2>
      {children && <div className="rr-lede">{children}</div>}
    </header>
  );
}

function Card({ label, value, note, tone, to }: { label: string; value: string; note?: ReactNode; tone?: 'up' | 'down'; to?: string }) {
  const body = <><span className="rr-card-l">{label}</span><b className="rr-card-v">{value}</b>{note && <span className="rr-card-n">{note}</span>}</>;
  const cls = `rr-card${tone ? ` sr-${tone}` : ''}`;
  return to ? <Link className={cls} to={to}>{body}</Link> : <div className={cls}>{body}</div>;
}

function Chg({ v, base }: { v: number | null; base?: number | null }) {
  if (v == null) return <span className="rr-muted">—</span>;
  if (v === 0) return <span className="rr-muted">0</span>;
  return (
    <span className={`sr-chg ${v < 0 ? 'is-down' : 'is-up'}`}>
      {signed(v)}{base ? <small> {v > 0 ? '+' : '−'}{Math.abs((v / base) * 100).toFixed(1)}%</small> : null}
    </span>
  );
}

function Finding({ head, children }: { head: ReactNode; children: ReactNode }) {
  return <li><b>{head}</b> {children}</li>;
}

function Whose({ f }: { f: Followed }) {
  return <span className={`bcr-whose is-${f}`} title={`The report has ${FOLLOWED_NOTE[f]}`}>{FOLLOWED[f]}</span>;
}

/** An amount cell: "—" for nothing in that version. */
function Amt({ v }: { v: number }) {
  return <td className="num">{v ? php(v) : <span className="rr-muted">—</span>}</td>;
}

/** One line or project: its name (linked to the Bicam page), where it is, and its amounts by version. */
function ItemTable({ rows, show = 'house', was = false }: { rows: Item[]; show?: 'house' | 'senate'; was?: boolean }) {
  return (
    <div className="rr-table-wrap">
      <table className="rr-table">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col" className="num">NEP</th>
            <th scope="col" className="num">House bill</th>
            <th scope="col" className="num">Senate</th>
            {was && <th scope="col" className="num" title="What the Bicam page had, approved by an encoder">Encoded before</th>}
            <th scope="col" className="num">Report</th>
            <th scope="col" className="num">{was ? 'Change' : show === 'house' ? 'vs House' : 'vs Senate'}</th>
            {!was && <th scope="col">Kept</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td>
                <Link to={itemPath(x)}>{nameCase(x.label)}</Link>
                <span className="rr-sub">{itemSub(x)}</span>
              </td>
              <Amt v={x.nep} />
              <Amt v={x.house} />
              <Amt v={x.senate} />
              {was && <td className="num">{php(x.was ?? 0)}</td>}
              <td className="num"><b>{php(x.bicam)}</b></td>
              <td className="num"><Chg v={was ? x.bicam - (x.was ?? 0) : x.bicam - (show === 'house' ? x.house : x.senate)} /></td>
              {!was && <td><Whose f={x.followed} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// --- Overview ---------------------------------------------------------------------------------------------------------

function Overview({ r }: { r: Report }) {
  const t = r.totals;
  const L = r.followed.activities;
  const differ = L.house.n + L.senate.n + L.between.n + L.neither.n;
  const dp = r.programs.dpwh;
  const byHouse = [...r.departments].filter((d) => d.id !== 'unprogrammed-appropriations').sort((a, b) => (b.bicam - b.house) - (a.bicam - a.house));
  const up = byHouse.slice(0, 3);
  const down = byHouse.slice(-3).reverse();
  const deptF = Object.values(r.dept_followed);
  const dpwhDept = r.departments.find((d) => d.id === 'department-of-public-works-and-highways')!;
  // The foreign-assisted finding covers Unprogrammed's support to foreign-assisted projects.
  const big = r.big_vs_house.filter((x) => !(x.dept === 'unprogrammed-appropriations' && /Foreign-Assisted/.test(x.label))).slice(0, 3);
  return (
    <>
      <PageHead title="Overview">
        <p>
          What the bicameral conference committee report changes in the House bill and the Senate’s version, and what the data shows. Every line and project is
          on the <Link to={BICAM_ROOT}>Bicam page</Link>, at the report’s amount.
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Total new appropriations, report" value={trillion(t.total.bicam)} note={`${t.total.bicam === t.total.house ? 'the House bill’s, to the peso' : `${signed(t.total.bicam - t.total.house)} vs the House bill`}; ${signed(t.total.bicam - t.total.senate)} vs the Senate`} to={reportPath('bill')} />
          <Card label="Programmed, against the NEP ceiling" value={trillion(t.programmed.bicam)} note={t.programmed.bicam === r.ceiling ? 'exactly at the ceiling' : `${signed(t.programmed.bicam - r.ceiling)} vs the ceiling`} to={reportPath('bill')} />
          <Card label="Activities where the chambers disagreed" value={n(differ)} note={`the report keeps the Senate’s in ${n(L.senate.n)}, the House’s in ${n(L.house.n)}`} to={reportPath('whose')} />
          <Card label="DPWH projects, report" value={php(dp.bicam)} tone={dp.bicam < dp.house ? 'down' : 'up'} note={`House bill ${php(dp.house)}; Senate ${php(dp.senate)}`} to={reportPath('dpwh')} />
        </div>
        <h3 className="rr-h3">Key findings</h3>
        <ul className="sr-findings">
          <Finding head={t.total.bicam === t.total.house ? 'The same total as the House bill, different lines.' : 'A different total.'}>
            The report’s new appropriations are {trillion(t.total.bicam)}: programmed {trillion(t.programmed.bicam)}{t.programmed.bicam === r.ceiling ? ', exactly the NEP’s ceiling,' : ''} and
            unprogrammed {php(t.unprogrammed.bicam)}{t.unprogrammed.bicam === t.unprogrammed.house ? ' (the House bill’s total; the Senate had ' + php(t.unprogrammed.senate) + ')' : ''}.
            Inside that total the conference moves budget between departments and lines.
          </Finding>
          <Finding head="Where the chambers disagreed, the Senate’s amount was kept more often.">
            Of the {n(differ)} activities (a program or project’s lines across its regions and offices) where the House bill and the Senate’s version differ, the report has the Senate’s amount in {n(L.senate.n)} ({pct(L.senate.n, differ)}), the
            House’s in {n(L.house.n)} ({pct(L.house.n, differ)}), an amount in between in {n(L.between.n)}, and neither in {n(L.neither.n)}. Department by department, the report
            has the Senate’s total in {n(deptF.filter((f) => f === 'senate').length)} of {n(deptF.length)} and the House’s in {n(deptF.filter((f) => f === 'house').length)}.
            {' '}<Link to={reportPath('whose')}>House or Senate?</Link>
          </Finding>
          <Finding head="Gains and cuts, against the House bill.">
            Most gained: {up.map((d, i) => <span key={d.id}>{i ? '; ' : ''}{nameCase(d.name)} {signed(d.bicam - d.house)}</span>)}. Most cut: {down.map((d, i) => <span key={d.id}>{i ? '; ' : ''}{nameCase(d.name)} {signed(d.bicam - d.house)}</span>)}.
          </Finding>
          <Finding head="DPWH lands between the chambers.">
            The department ends at {php(dpwhDept.bicam)}: {signed(dpwhDept.bicam - dpwhDept.house)} from the House bill and {signed(dpwhDept.bicam - dpwhDept.senate)} from the Senate.
            Its projects come to {php(dp.bicam)} ({n(dp.kept.n)} at the House amount, {n(dp.raised.n)} raised, {n(dp.cut.n)} cut, {n(dp.removed.n)} House projects removed); the report
            keeps {n(dp.senate_added_kept.n)} of the Senate’s own projects and lists {n(dp.new.n)} that neither chamber had ({php(dp.new.bicam)}).
          </Finding>
          {r.insertions && (
            <Finding head="Most projects the Senate removed are back.">
              The report restores {n(r.insertions.put_back.by_kind.all.n)} projects the Senate removed ({php(r.insertions.put_back.by_kind.all.bicam)}; {n(r.insertions.put_back.by_kind.dpwh.n)} of them DPWH’s),
              {' '}{n(r.insertions.put_back.house_inserted.all.n)} of them House insertions; {n(r.insertions.put_back.stays_removed.all.n)} stay removed.
              {' '}<Link to={reportPath('insertions')}>Insertions and restored projects</Link>
            </Finding>
          )}
          <Finding head="Less programmed budget for foreign-assisted projects, more on standby.">
            Programmed budget for foreign-assisted projects goes from {php(r.foreign_assisted.house)} in the House bill to {php(r.foreign_assisted.bicam)} in the report
            ({r.foreign_assisted.by_department.filter((d) => d.bicam !== d.house).slice(0, 4).map((d) => `${nameCase(d.department).replace(/^Department of /, '')} ${signed(d.bicam - d.house)}`).join(', ')}),
            while Unprogrammed Appropriations’ support to foreign-assisted projects, a standby authority released only under the act’s conditions, goes from {php(r.foreign_assisted.unprogrammed.house)} to{' '}
            {php(r.foreign_assisted.unprogrammed.bicam)} (the Senate had {php(r.foreign_assisted.unprogrammed.senate)}). <Link to={reportPath('foreign-assisted')}>Foreign-assisted projects</Link>
          </Finding>
          <Finding head="The biggest single moves.">
            {big.map((x, i) => (
              <span key={x.id}>{i ? ' ' : ''}{nameCase(x.label)} ({nameCase(x.department)}): {php(x.house)} in the House bill, {php(x.bicam)} in the report{x.senate !== x.house ? ` (Senate ${php(x.senate)})` : ''}.</span>
            ))}
            {' '}<Link to={reportPath('largest')}>Largest changes</Link>
          </Finding>
          <Finding head="Some of the report is new.">
            {n(r.new_items.n)} lines and projects ({php(r.new_items.amount)}) are in the report but in neither chamber’s version as we read them; {n(r.dropped.n)} House items
            ({php(r.dropped.house)} in the House bill) get nothing. <Link to={reportPath('new-and-dropped')}>New and dropped</Link>
          </Finding>
        </ul>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">In this report</h3>
        <ul className="rr-pagelist">
          {PAGES.filter((pg) => pg.slug).map((pg) => <li key={pg.slug}><Link to={reportPath(pg.slug)}>{pg.label}</Link><span>{pg.note}</span></li>)}
        </ul>
      </section>
    </>
  );
}

// --- The whole bill ---------------------------------------------------------------------------------------------------

function BillPage({ r }: { r: Report }) {
  const t = r.totals;
  const [sort, setSort] = useState<'house' | 'senate' | 'bicam' | 'order'>('house');
  const rows = [...r.departments].sort((a, b) =>
    sort === 'order' ? 0 : sort === 'bicam' ? b.bicam - a.bicam : Math.abs(b.bicam - b[sort]) - Math.abs(a.bicam - a[sort]));
  const row = (label: string, a: Amounts, strong = false) => (
    <tr>
      <th scope="row">{strong ? <b>{label}</b> : label}</th>
      <Amt v={a.nep} /><Amt v={a.house} /><Amt v={a.senate} />
      <td className="num"><b>{php(a.bicam)}</b></td>
      <td className="num"><Chg v={a.bicam - a.house} /></td>
      <td className="num"><Chg v={a.bicam - a.senate} /></td>
    </tr>
  );
  return (
    <>
      <PageHead title="The whole bill">
        <p>The report’s totals, and every department and special purpose fund in the NEP, the House bill, the Senate’s version and the report (its General Summary).</p>
      </PageHead>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Totals</h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col" /><th scope="col" className="num">NEP</th><th scope="col" className="num">House bill</th><th scope="col" className="num">Senate</th><th scope="col" className="num">Report</th><th scope="col" className="num">vs House</th><th scope="col" className="num">vs Senate</th></tr></thead>
            <tbody>
              {row('Programmed appropriations', t.programmed)}
              {row('Unprogrammed appropriations', t.unprogrammed)}
              {row('Total new appropriations', t.total, true)}
            </tbody>
          </table>
        </div>
        <p className="rr-note">
          Congress can’t appropriate more than the NEP’s programmed total ({php(r.ceiling)}); the report’s is {t.programmed.bicam === r.ceiling ? 'exactly that' : signed(t.programmed.bicam - r.ceiling) + ' from it'}.
        </p>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Departments and funds</h3>
        <div className="rr-filters" role="group" aria-label="Sort">
          <span className="rr-filters-l">Sort by</span>
          {([['house', 'Change vs House'], ['senate', 'Change vs Senate'], ['bicam', 'Report amount'], ['order', 'Bill order']] as const).map(([k, l]) => (
            <button key={k} type="button" className={`rr-chip${sort === k ? ' is-on' : ''}`} aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>
          ))}
        </div>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead>
              <tr>
                <th scope="col">Department or fund</th><th scope="col" className="num">NEP</th><th scope="col" className="num">House bill</th><th scope="col" className="num">Senate</th>
                <th scope="col" className="num">Report</th><th scope="col" className="num">vs House</th><th scope="col" className="num">vs Senate</th><th scope="col">Closer to</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td><Link to={`${BICAM_ROOT}/d/${d.id}`}>{nameCase(d.name)}</Link></td>
                  <Amt v={d.nep} /><Amt v={d.house} /><Amt v={d.senate} />
                  <td className="num"><b>{php(d.bicam)}</b></td>
                  <td className="num"><Chg v={d.bicam - d.house} base={d.house} /></td>
                  <td className="num"><Chg v={d.bicam - d.senate} base={d.senate} /></td>
                  <td><Whose f={r.dept_followed[d.id]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="rr-note">“Closer to”: the report’s department total is the House bill’s, the Senate’s, between them, or neither (more or less than both).</p>
      </section>
    </>
  );
}

// --- House or Senate? -------------------------------------------------------------------------------------------------

function WhosePage({ r }: { r: Report }) {
  const KINDS = [['activities', 'Activities (lines summed across places)'], ['lines', 'Lines, one by one'], ['dpwh', PROGRAM_NAME.dpwh], ['fmr', PROGRAM_NAME.fmr], ['hfep', PROGRAM_NAME.hfep], ['nia', PROGRAM_NAME.nia]] as const;
  const deptF = Object.entries(r.dept_followed);
  return (
    <>
      <PageHead title="House or Senate?">
        <p>
          Where the House bill and the Senate’s version give a line or project different amounts, which one the report keeps. “Budget at stake” is the gap between the
          two chambers on those items.
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead>
              <tr>
                <th scope="col">Items</th>
                <th scope="col" className="num">Chambers differ</th>
                <th scope="col" className="num">Senate’s kept</th>
                <th scope="col" className="num">House’s kept</th>
                <th scope="col" className="num">In between</th>
                <th scope="col" className="num">Neither</th>
                <th scope="col" className="num" title="Items both chambers gave the same amount, which the report changes">Both agreed, report changed</th>
              </tr>
            </thead>
            <tbody>
              {KINDS.map(([k, label]) => {
                const f = r.followed[k];
                const differ = f.house.n + f.senate.n + f.between.n + f.neither.n;
                const cell = (x: { n: number; amount: number }) => <td className="num">{n(x.n)} <span className="rr-sub">{pct(x.n, differ)} · {php(x.amount)}</span></td>;
                return (
                  <tr key={k}>
                    <th scope="row">{label}</th>
                    <td className="num">{n(differ)}</td>
                    {cell(f.senate)}{cell(f.house)}{cell(f.between)}{cell(f.neither)}
                    <td className="num">{n(f.both_changed.n)} <span className="rr-sub">{php(f.both_changed.amount)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="rr-note">
          An activity is a program, activity or project with its expense class and fund source, its lines summed across regions and offices: the Senate
          moved DepEd’s ₱31.2B for new school positions from the Central Office line to the regions’ lines, one change, not eighteen. The Senate’s
          lettered foreign-assisted purposes in Unprogrammed Appropriations count as the one purpose the House bill and the report have. Read with
          care: where budget moves to another activity (DA’s Animal Industry Development and Competitiveness Program went to the Bureau of Animal
          Industry’s activities and the rice program), the old one reads as dropped. The amounts under each count are the House–Senate gap on those items.
        </p>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Department by department</h3>
        <ul className="bcr-tally">
          {(['senate', 'house', 'between', 'neither', 'same'] as const).map((f) => {
            const ds = deptF.filter(([, x]) => x === f).map(([id]) => r.departments.find((d) => d.id === id)!);
            return ds.length ? (
              <li key={f}>
                <Whose f={f} /> <b>{n(ds.length)}</b>
                <span className="rr-sub">{ds.map((d) => nameCase(d.name)).join(' · ')}</span>
              </li>
            ) : null;
          })}
        </ul>
      </section>
    </>
  );
}

// --- Largest changes --------------------------------------------------------------------------------------------------

function LargestPage({ r }: { r: Report }) {
  return (
    <>
      <PageHead title="Largest changes">
        <p>
          The activities the report moves most, outside the DPWH, farm-to-market road, health facility and irrigation project lists: a program, activity or
          project with its expense class and fund source, its lines summed across regions and offices (a line made of projects counts once, as its total).
        </p>
        <p>
          A 0 can mean moved, not gone: the Senate’s version and the report drop DA’s Animal Industry Development and Competitiveness Program
          ({php(r.big_vs_house.filter((x) => /^Animal Industry Development/.test(x.label)).reduce((a, x) => a + x.house, 0))} in the House bill), and DA ends
          only {php(Math.abs(deptChange(r, 'department-of-agriculture')))} below the House bill: the budget went to other DA lines. The department totals on{' '}
          <Link to={reportPath('bill')}>The whole bill</Link> are the firm figures.
        </p>
      </PageHead>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Against the House bill</h3>
        <ItemTable rows={r.big_vs_house} />
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Against the Senate’s version</h3>
        <p className="rr-note">Where the chambers differed and the report has neither the Senate’s amount nor, in most of these, the House’s.</p>
        <ItemTable rows={r.big_vs_senate} show="senate" />
      </section>
    </>
  );
}

// --- Infrastructure programs ------------------------------------------------------------------------------------------

function ProgramsPage({ r }: { r: Report }) {
  const KEYS = ['dpwh', 'fmr', 'hfep', 'nia'] as const;
  const rowsOf = (label: string, get: (p: Program) => Cell, which: 'house' | 'bicam' | 'senate' = 'bicam') => (
    <tr key={label}>
      <th scope="row">{label}</th>
      {KEYS.map((k) => { const c = get(r.programs[k]); return <td key={k} className="num">{n(c.n)} <span className="rr-sub">{php(c[which])}</span></td>; })}
    </tr>
  );
  return (
    <>
      <PageHead title="Infrastructure programs">
        <p>The four project lists, project by project: DPWH (Volume I-C), farm-to-market roads, health facilities (HFEP) and irrigation (NIA), in the House bill, the Senate’s version and the report.</p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col" />{KEYS.map((k) => <th key={k} scope="col" className="num">{PROGRAM_NAME[k]}</th>)}</tr></thead>
            <tbody>
              <tr><th scope="row">NEP</th>{KEYS.map((k) => <Amt key={k} v={r.programs[k].nep} />)}</tr>
              <tr><th scope="row">House bill</th>{KEYS.map((k) => <Amt key={k} v={r.programs[k].house} />)}</tr>
              <tr><th scope="row">Senate</th>{KEYS.map((k) => <Amt key={k} v={r.programs[k].senate} />)}</tr>
              <tr><th scope="row"><b>Report</b></th>{KEYS.map((k) => <td key={k} className="num"><b>{php(r.programs[k].bicam)}</b></td>)}</tr>
              <tr><th scope="row">vs House</th>{KEYS.map((k) => <td key={k} className="num"><Chg v={r.programs[k].bicam - r.programs[k].house} base={r.programs[k].house} /></td>)}</tr>
              <tr><th scope="row">vs Senate</th>{KEYS.map((k) => <td key={k} className="num"><Chg v={r.programs[k].bicam - r.programs[k].senate} base={r.programs[k].senate} /></td>)}</tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">What happened to each project</h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Projects</th>{KEYS.map((k) => <th key={k} scope="col" className="num">{PROGRAM_NAME[k]}</th>)}</tr></thead>
            <tbody>
              {rowsOf('At the House bill’s amount', (p) => p.kept)}
              {rowsOf('Raised', (p) => p.raised)}
              {rowsOf('Cut, still funded', (p) => p.cut)}
              {rowsOf('House projects removed (House amount)', (p) => p.removed, 'house')}
              {rowsOf('Senate’s own projects kept', (p) => p.senate_added_kept)}
              {rowsOf('Senate’s own projects dropped (Senate amount)', (p) => p.senate_added_dropped, 'senate')}
              {rowsOf('In neither chamber’s list', (p) => p.new)}
            </tbody>
          </table>
        </div>
        <p className="rr-note">
          Counts, with the report’s budget for them (the House bill’s or the Senate’s where they get nothing). Of the projects the House inserted (no NEP amount), the report removes
          {' '}{(['dpwh', 'fmr', 'hfep', 'nia'] as const).map((k, i) => <span key={k}>{i ? '; ' : ' '}{PROGRAM_NAME[k]}: {n(r.programs[k].house_inserted_removed.n)} of {n(r.programs[k].house_inserted.n)}</span>)}.
        </p>
      </section>
    </>
  );
}

// --- DPWH -------------------------------------------------------------------------------------------------------------

function GroupTable({ rows, what }: { rows: Group[]; what: string }) {
  return (
    <div className="rr-table-wrap">
      <table className="rr-table">
        <thead><tr><th scope="col">{what}</th><th scope="col" className="num">Projects</th><th scope="col" className="num">House bill</th><th scope="col" className="num">Senate</th><th scope="col" className="num">Report</th><th scope="col" className="num">vs House</th><th scope="col" className="num">House projects removed</th><th scope="col" className="num">New</th></tr></thead>
        <tbody>
          {rows.map((g) => (
            <tr key={g.name}>
              <td>{g.name}</td><td className="num">{n(g.n)}</td><Amt v={g.house} /><Amt v={g.senate} />
              <td className="num"><b>{php(g.bicam)}</b></td><td className="num"><Chg v={g.bicam - g.house} base={g.house} /></td>
              <td className="num">{g.removed_n ? n(g.removed_n) : <span className="rr-muted">0</span>}</td>
              <td className="num">{g.new_n ? n(g.new_n) : <span className="rr-muted">0</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DpwhPage({ r }: { r: Report }) {
  const dp = r.programs.dpwh;
  const dept = r.departments.find((d) => d.id === 'department-of-public-works-and-highways')!;
  return (
    <>
      <PageHead title="DPWH">
        <p>
          DPWH ends at {php(dept.bicam)} ({signed(dept.bicam - dept.house)} from the House bill, {signed(dept.bicam - dept.senate)} from the Senate). Its project list, Volume I-C of the
          report, has {n(r.source.dpwh_projects)} projects worth {php(r.source.dpwh_total)}.
        </p>
        <p>
          Each House bill DPWH project’s documents, red flags and members’ reviews, in the bicam version or the whole House bill, are in{' '}
          <Link to={REVIEW_REPORT_ROOT}>the project red-flag report</Link>.
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Projects, report" value={php(dp.bicam)} note={`House bill ${php(dp.house)}; Senate ${php(dp.senate)}`} />
          <Card label="Raised" value={n(dp.raised.n)} tone="up" note={`${signed(dp.raised.bicam - dp.raised.house)} over the House bill`} />
          <Card label="House projects removed" value={n(dp.removed.n)} tone="down" note={`${php(dp.removed.house)} in the House bill`} />
          <Card label="In neither chamber’s list" value={n(dp.new.n)} note={php(dp.new.bicam)} />
        </div>
        <h3 className="rr-h3">By program</h3>
        <GroupTable rows={r.dpwh.programs} what="Program" />
        <h3 className="rr-h3">By region</h3>
        <GroupTable rows={r.dpwh.regions} what="Region" />
        <p className="rr-note">
          NCR includes the Central Office’s projects. Most of its fall is foreign-assisted projects
          ({signed((r.foreign_assisted.by_department.find((d) => /public works/i.test(d.department))?.bicam ?? 0) - (r.foreign_assisted.by_department.find((d) => /public works/i.test(d.department))?.house ?? 0))} for DPWH’s); see{' '}
          <Link to={reportPath('foreign-assisted')}>Foreign-assisted projects</Link>.
        </p>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Raised most</h3>
        <ItemTable rows={r.dpwh.raised} />
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">House projects removed, largest first</h3>
        <p className="rr-note">Projects with a House amount and no matching project in the report. A match is by office, region and title; where our match was in doubt, we left the House project at 0 and added the report’s as new.</p>
        <ItemTable rows={r.dpwh.removed} />
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">In the report, in neither chamber’s list</h3>
        <ItemTable rows={r.dpwh.new} />
      </section>
    </>
  );
}

// --- Foreign-assisted projects ---------------------------------------------------------------------------------------

function ForeignAssistedPage({ r }: { r: Report }) {
  const f = r.foreign_assisted, u = f.unprogrammed;
  return (
    <>
      <PageHead title="Foreign-assisted projects">
        <p>
          Projects funded by foreign loans and grants, with the government’s counterpart: the lines under “Foreign-Assisted Project(s)” and DPWH’s
          foreign-assisted projects. The report gives them less programmed budget than either chamber, and more in Unprogrammed Appropriations’
          support to foreign-assisted projects: a standby authority, released only under the conditions the act sets (such as revenue above the target).
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Programmed, report" value={php(f.bicam)} tone="down" note={`House bill ${php(f.house)}; Senate ${php(f.senate)}`} />
          <Card label="Programmed, vs the House bill" value={signed(f.bicam - f.house)} tone="down" note={`${n(f.n)} lines and projects`} />
          <Card label="Unprogrammed support, report" value={php(u.bicam)} tone="up" note={`House bill ${php(u.house)}; Senate ${php(u.senate)}`} />
          <Card label="Unprogrammed, vs the House bill" value={signed(u.bicam - u.house)} tone="up" note="standby: released only under the act’s conditions" />
        </div>
        <h3 className="rr-h3">By department</h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Department</th><th scope="col" className="num">Items</th><th scope="col" className="num">NEP</th><th scope="col" className="num">House bill</th><th scope="col" className="num">Senate</th><th scope="col" className="num">Report</th><th scope="col" className="num">vs House</th><th scope="col" className="num">vs Senate</th></tr></thead>
            <tbody>
              {f.by_department.map((d) => (
                <tr key={d.department}>
                  <td>{nameCase(d.department)}</td><td className="num">{n(d.n)}</td><Amt v={d.nep} /><Amt v={d.house} /><Amt v={d.senate} />
                  <td className="num"><b>{php(d.bicam)}</b></td><td className="num"><Chg v={d.bicam - d.house} base={d.house} /></td><td className="num"><Chg v={d.bicam - d.senate} base={d.senate} /></td>
                </tr>
              ))}
              <tr>
                <td><b>Programmed, all</b></td><td className="num">{n(f.n)}</td><Amt v={f.nep} /><Amt v={f.house} /><Amt v={f.senate} />
                <td className="num"><b>{php(f.bicam)}</b></td><td className="num"><Chg v={f.bicam - f.house} base={f.house} /></td><td className="num"><Chg v={f.bicam - f.senate} base={f.senate} /></td>
              </tr>
              <tr>
                <td>Unprogrammed Appropriations: support to foreign-assisted projects</td><td className="num" /><Amt v={u.nep} /><Amt v={u.house} /><Amt v={u.senate} />
                <td className="num"><b>{php(u.bicam)}</b></td><td className="num"><Chg v={u.bicam - u.house} base={u.house} /></td><td className="num"><Chg v={u.bicam - u.senate} base={u.senate} /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="rr-note">
          The Senate’s version lists its unprogrammed support project by project (54 purposes, “A. DAR — …” to “AU. DOTR — …”); the House bill and the
          report have one purpose. Which projects the unprogrammed amount is for, the report doesn’t itemize.
        </p>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Cut most</h3>
        <ItemTable rows={f.largest} />
      </section>
    </>
  );
}

// --- Insertions and restored projects--------------------------------------------------------------------------------------

const KINDS = ['dpwh', 'fmr', 'hfep', 'nia'] as const;
/** The Bicam page's annex, filtered by the labels. */
const annexLink = (k: (typeof KINDS)[number], q: string) => `${BICAM_ROOT}/annex/${k}?${q}`;

/**
 * Every project of the page's groups, filtered (Jason, 2026-12-23: "I think this needs the filters now as well instead of
 * largest"): report-insertions.json, loaded with this page only. The reviewer's dropdowns (FilterDropdown.tsx), like the
 * Bicam page's annexes: group, bicam label, project list, region, and a search; any checked value within a dropdown, every
 * dropdown at once; each count is what that value would keep under the other dropdowns. URL `g`, `mv`, `k`, `r`, `q`,
 * `sort`; what matches is added up above the table.
 */
type ListRow = [string, string, string, number, string, number, number, number, number, string, string, number];
interface ListFile { built_at: string; dept_of: Record<string, string>; regions: string[]; rows: ListRow[] }
interface LItem {
  id: string; type: (typeof KINDS)[number]; label: string; region: string; office: string;
  nep: number; house: number; senate: number; bicam: number; st: string; move: BicamMove | 'same'; g: number; dept: string; text: string;
}
const loadList = () => cached('bicam:2027:report-insertions', () => getJson<ListFile>(dataUrl('bicam/2027/report-insertions.json'), 'Could not load the project list'));
const LIST_GROUPS = [
  { bit: 1, key: 'senate_removed', label: 'Removed by the Senate', note: 'The House bill funds it; the Senate’s version doesn’t.' },
  { bit: 2, key: 'house', label: 'House insertions', note: 'In the House bill, with no NEP amount.' },
  { bit: 4, key: 'senate', label: 'Senate insertions', note: 'In the Senate’s version, not the House bill (inserted, or restored from the NEP, by the Senate).' },
  { bit: 8, key: 'report_only', label: 'In the report only', note: 'In neither the House bill nor the Senate’s version as we read them (some were in the NEP).' },
] as const;
/** The Bicam page's label groups, and one for a project all three versions agree on (a House insertion both kept). */
const LIST_MOVE_GROUPS: ReadonlyArray<{ title: string; keys: Array<BicamMove | 'same'> }> = [...MOVE_GROUPS, { title: 'All three agree', keys: ['same'] }];
const SAME_LABEL = 'Same in all three';
const SAME_TITLE = 'The House bill, the Senate’s version and the bicam report have the same amount.';
const moveLabel = (m: BicamMove | 'same') => (m === 'same' ? SAME_LABEL : MOVE_LABEL[m]);
const moveTitle = (m: BicamMove | 'same') => (m === 'same' ? SAME_TITLE : MOVE_TITLE[m]);
/** North to south, as the reports list them. */
const REGION_ORDER = ['NCR', 'CAR', 'Region I', 'Region II', 'Region III', 'Region IV-A', 'MIMAROPA', 'Region V', 'Region VI', 'NIR', 'Region VII',
  'Region VIII', 'Region IX', 'Region X', 'Region XI', 'Region XII', 'Region XIII', 'BARMM', 'Nationwide'];
const regionRank = (r: string) => { const i = REGION_ORDER.indexOf(r); return i < 0 ? REGION_ORDER.length : i; };
type SortKey = 'size' | 'nep' | 'house' | 'senate' | 'bicam' | 'change';
const SORT_VALUE: Record<SortKey, (x: LItem) => number> = {
  size: (x) => Math.max(x.nep, x.house, x.senate, x.bicam), nep: (x) => x.nep, house: (x) => x.house, senate: (x) => x.senate,
  bicam: (x) => x.bicam, change: (x) => x.bicam - x.house,
};
const PAGE_SIZE = 100;
type Dim = 'g' | 'mv' | 'k' | 'r';
const csvCell = (v: string | number) => (typeof v === 'number' ? String(v) : /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

function InsertionsList() {
  const [file, setFile] = useState<ListFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  useEffect(() => { loadList().then(setFile, (e) => setErr(String(e?.message ?? e))); }, []);
  const items = useMemo<LItem[]>(() => (file ? file.rows.map(([id, type, label, ri, office, nep, house, senate, bicam, st, move, g]) => {
    const region = file.regions[ri] ?? 'Not given';
    return {
      id, type: type as LItem['type'], label, region, office, nep, house, senate, bicam, st, move: (move || 'same') as LItem['move'], g,
      dept: file.dept_of[type], text: `${label} ${region} ${office} ${id}`.toLowerCase(),
    };
  }) : []), [file]);
  const list = (k: string) => (params.get(k) ?? '').split(',').filter(Boolean);
  const on: Record<Dim, Set<string>> = { g: new Set(list('g')), mv: new Set(list('mv')), k: new Set(list('k')), r: new Set(list('r')) };
  const sortParam = params.get('sort') ?? '';
  const sortKey = (sortParam.replace(/\.asc$/, '') || 'size') as SortKey;
  const asc = sortParam.endsWith('.asc');
  const page = Math.max(1, Number(params.get('page')) || 1);
  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    if (!('page' in patch)) p.delete('page');
    setParams(p, { replace: true, preventScrollReset: true });
  };
  const toggle = (d: Dim, v: string) => { const c = new Set(on[d]); if (c.has(v)) c.delete(v); else c.add(v); set({ [d]: [...c].join(',') || null }); };
  // The search goes to the URL a moment after typing stops.
  useEffect(() => {
    if ((params.get('q') ?? '') === q) return;
    const t = window.setTimeout(() => set({ q: q || null }), 250);
    return () => window.clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const needle = (params.get('q') ?? '').trim().toLowerCase();
  const gMask = LIST_GROUPS.filter((x) => on.g.has(x.key)).reduce((m, x) => m | x.bit, 0);
  const pass = (x: LItem, skip?: Dim) =>
    (skip === 'g' || !gMask || (x.g & gMask) !== 0) && (skip === 'mv' || !on.mv.size || on.mv.has(x.move))
    && (skip === 'k' || !on.k.size || on.k.has(x.type)) && (skip === 'r' || !on.r.size || on.r.has(x.region)) && (!needle || x.text.includes(needle));
  const facet = (d: Dim, key: (x: LItem) => string[]) => {
    const c = new Map<string, number>();
    let base = 0;
    for (const x of items) if (pass(x, d)) { base++; for (const v of key(x)) c.set(v, (c.get(v) ?? 0) + 1); }
    return { c, max: Math.max(1, base) };
  };
  const fg = facet('g', (x) => LIST_GROUPS.filter((g) => x.g & g.bit).map((g) => g.key));
  const fmv = facet('mv', (x) => [x.move]);
  const fk = facet('k', (x) => [x.type]);
  const fr = facet('r', (x) => [x.region]);
  const rows = items.filter((x) => pass(x));
  const val = SORT_VALUE[sortKey];
  rows.sort((a, b) => (asc ? val(a) - val(b) : val(b) - val(a)) || a.label.localeCompare(b.label));
  const t = rows.reduce((a, x) => ({ nep: a.nep + x.nep, house: a.house + x.house, senate: a.senate + x.senate, bicam: a.bicam + x.bicam }), { nep: 0, house: 0, senate: 0, bicam: 0 });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const cur = Math.min(page, pages);
  const shown = rows.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);
  const regions = [...fr.c.keys(), ...on.r].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => regionRank(a) - regionRank(b) || a.localeCompare(b));
  const anyOn = on.g.size + on.mv.size + on.k.size + on.r.size > 0 || !!needle;
  const moveGroups = LIST_MOVE_GROUPS.map((g) => ({ ...g, keys: g.keys.filter((m) => fmv.c.get(m) || on.mv.has(m)) })).filter((g) => g.keys.length);

  const sortTh = (k: SortKey, label: string) => {
    const isOn = sortKey === k;
    return (
      <th scope="col" className="num" aria-sort={isOn ? (asc ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className="bcr-sort" onClick={() => set({ sort: isOn && !asc ? `${k}.asc` : k === 'size' ? null : k })}>
          {label}<span aria-hidden="true">{isOn ? (asc ? ' ▲' : ' ▼') : ''}</span>
        </button>
      </th>
    );
  };
  const csv = () => {
    const head = ['item_id', 'project_list', 'title', 'region', 'office', 'nep', 'house', 'senate', 'bicam', 'bicam_vs_house', 'senate_label', 'bicam_label', 'groups', 'bicam_page'];
    const body = rows.map((x) => [x.id, PROGRAM_NAME[x.type], x.label, x.region, x.office, x.nep, x.house, x.senate, x.bicam, x.bicam - x.house,
      x.st ? STATUS_LABEL[x.st] ?? x.st : '', moveLabel(x.move), LIST_GROUPS.filter((g) => x.g & g.bit).map((g) => g.label).join('; '),
      `https://budget.bettergov.ph${itemPath(x)}`].map(csvCell).join(','));
    downloadCsv('bettergov-bicam-2027-insertions-and-put-backs.csv', [head.join(','), ...body].join('\n'));
  };

  if (err) return <p className="rr-note">{err}</p>;
  if (!file) return <p className="rr-note">Loading the projects…</p>;
  return (
    <>
      <p className="rr-note">
        All {n(items.length)} projects of the four lists that the Senate removed, a chamber inserted or only the report has, with the Bicam page’s labels. Filter them
        by group, label, list and region, or find one; a project links to it on the Bicam page. Largest first (in whichever version is largest) until you sort by a column.
      </p>
      <div className="bcr-filters rv-filters" role="toolbar" aria-label="Filters">
        <Dropdown label="Group" count={on.g.size} active={on.g.size > 0}>
          {LIST_GROUPS.map((g) => (
            <Check key={g.key} checked={on.g.has(g.key)} onChange={() => toggle('g', g.key)} label={g.label} note={g.note} k={fg.c.get(g.key) ?? 0} max={fg.max} />
          ))}
          <PanelFoot><span>Projects in any checked group (a House insertion the Senate removed is in both).</span>{on.g.size > 0 && <button type="button" onClick={() => set({ g: null })}>Clear</button>}</PanelFoot>
        </Dropdown>
        <Dropdown label="Bicam label" count={on.mv.size} active={on.mv.size > 0} wide={moveGroups.length > 1}>
          <p className="rv-dd-note">What the bicam report did with each project, against the House bill and the Senate’s version.</p>
          <div className="rv-dd-cols">
            {moveGroups.map((g) => (
              <div key={g.title} className="rv-dd-group">
                <h3>{g.title}</h3>
                {g.keys.map((m) => (
                  <Check key={m} checked={on.mv.has(m)} onChange={() => toggle('mv', m)} label={moveLabel(m)} note={moveTitle(m)} k={fmv.c.get(m) ?? 0} max={fmv.max} />
                ))}
              </div>
            ))}
          </div>
          <PanelFoot><span>Projects with any checked label.</span>{on.mv.size > 0 && <button type="button" onClick={() => set({ mv: null })}>Clear</button>}</PanelFoot>
        </Dropdown>
        <Dropdown label="Project list" count={on.k.size} active={on.k.size > 0}>
          {KINDS.map((k) => (
            <Check key={k} checked={on.k.has(k)} onChange={() => toggle('k', k)} label={PROGRAM_NAME[k]} k={fk.c.get(k) ?? 0} max={fk.max} />
          ))}
          {on.k.size > 0 && <PanelFoot><span>Projects in any checked list.</span><button type="button" onClick={() => set({ k: null })}>Clear</button></PanelFoot>}
        </Dropdown>
        <Dropdown label="Region" count={on.r.size} active={on.r.size > 0}>
          {regions.map((r) => (
            <Check key={r} checked={on.r.has(r)} onChange={() => toggle('r', r)} label={r} k={fr.c.get(r) ?? 0} max={fr.max} />
          ))}
          {on.r.size > 0 && <PanelFoot><span>Projects in any checked region.</span><button type="button" onClick={() => set({ r: null })}>Clear</button></PanelFoot>}
        </Dropdown>
        <label className="rv-filter-search">
          <input className="rv-input" type="search" placeholder="Find a project, a place, an office" aria-label="Find a project" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {anyOn && <button type="button" className="rv-clear" onClick={() => { setQ(''); set({ g: null, mv: null, k: null, r: null, q: null }); }}>Clear all</button>}
        <button type="button" className="rr-btn" onClick={csv} disabled={!rows.length}>CSV</button>
      </div>
      <div className="bcr-match" role="status">
        <span className="bcr-match-n">{n(rows.length)} {rows.length === 1 ? 'project' : 'projects'}{anyOn ? ` of ${n(items.length)}` : ''}</span>
        {rows.length > 0 && (<>
          <span><b>NEP</b> {php(t.nep)}</span><span><b>House bill</b> {php(t.house)}</span><span><b>Senate</b> {php(t.senate)}</span>
          <span className="bcr-match-b"><b>Report</b> {php(t.bicam)}</span>
          <span><b>vs House</b> {signed(t.bicam - t.house)}</span><span><b>vs Senate</b> {signed(t.bicam - t.senate)}</span>
        </>)}
      </div>
      {rows.length === 0 ? <p className="rr-note">Nothing matches.</p> : (<>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead>
              <tr>
                <th scope="col">Project</th>
                {sortTh('nep', 'NEP')}{sortTh('house', 'House bill')}{sortTh('senate', 'Senate')}{sortTh('bicam', 'Report')}{sortTh('change', 'vs House')}
                <th scope="col">Labels</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id}>
                  <td>
                    <Link to={itemPath(x)}>{x.label}</Link>
                    <span className="rr-sub">{[TYPE_NAME[x.type], x.office ? `${x.region}, ${x.office}` : x.region, ...LIST_GROUPS.filter((g) => x.g & g.bit).map((g) => g.label)].join(' · ')}</span>
                  </td>
                  <Amt v={x.nep} /><Amt v={x.house} /><Amt v={x.senate} />
                  <td className="num"><b>{x.bicam ? php(x.bicam) : '0'}</b></td>
                  <td className="num">{x.bicam !== x.house ? signed(x.bicam - x.house) : <span className="rr-muted">—</span>}</td>
                  <td className="bcr-labs">
                    {x.st && x.st !== 'unchanged' && x.st !== 'renamed' && <span className="bcr-lab is-senate">{STATUS_LABEL[x.st] ?? x.st}</span>}
                    <span className={`bcr-lab is-${x.move}`} title={moveTitle(x.move)}>{moveLabel(x.move)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <nav className="rr-pager" aria-label="Pages">
            <button type="button" disabled={cur === 1} onClick={() => set({ page: String(cur - 1) })}>‹</button>
            {[...new Set([1, cur - 2, cur - 1, cur, cur + 1, cur + 2, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b).map((p, i, a) => (
              <span key={p} style={{ display: 'contents' }}>
                {i > 0 && p - a[i - 1] > 1 && <span>…</span>}
                <button type="button" className={p === cur ? 'is-on' : ''} onClick={() => set({ page: p === 1 ? null : String(p) })}>{p}</button>
              </span>
            ))}
            <button type="button" disabled={cur === pages} onClick={() => set({ page: String(cur + 1) })}>›</button>
            <span>{n((cur - 1) * PAGE_SIZE + 1)}–{n(Math.min(cur * PAGE_SIZE, rows.length))} of {n(rows.length)}</span>
          </nav>
        )}
      </>)}
    </>
  );
}

/** Counts by project list: "3,325 · ₱93.5B" per cell, the budget in the version that matters for the row. */
function KindRow({ label, c, which = 'bicam', links }: { label: ReactNode; c: ByKind; which?: 'house' | 'senate' | 'bicam'; links?: string }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      {KINDS.map((k) => (
        <td key={k} className="num">
          {c[k].n ? (links ? <Link to={annexLink(k, links)}>{n(c[k].n)}</Link> : n(c[k].n)) : <span className="rr-muted">0</span>}
          {c[k].n > 0 && <span className="rr-sub">{php(c[k][which])}</span>}
        </td>
      ))}
      <td className="num"><b>{n(c.all.n)}</b><span className="rr-sub">{php(c.all[which])}</span></td>
    </tr>
  );
}

function InsertionsPage({ r }: { r: Report }) {
  const i = r.insertions;
  if (!i) return <PageHead title="Insertions and restored projects"><p>This page needs the report’s newer data; reload in a few minutes.</p></PageHead>;
  const pb = i.put_back;
  const removedBySenate = pb.by_kind.all.n + pb.stays_removed.all.n;
  const sKept = i.senate.kept.all.n + i.senate.new_amount.all.n;
  const h = i.house;
  const head = (
    <thead><tr><th scope="col">Projects</th>{KINDS.map((k) => <th key={k} scope="col" className="num">{PROGRAM_NAME[k]}</th>)}<th scope="col" className="num">All four</th></tr></thead>
  );
  return (
    <>
      <PageHead title="Insertions and restored projects">
        <p>
          The four project lists (DPWH, farm-to-market roads, health facilities and irrigation), project by project: what each chamber inserted, what the Senate removed that the
          report restores, and what only the report has. The labels are the <Link to={`${BICAM_ROOT}/annex/dpwh`}>Bicam page’s</Link>; every count links to those projects there.
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Removed by the Senate, restored from House in the bicam" value={n(pb.by_kind.all.n)} note={`${php(pb.by_kind.all.bicam)} in the report; ${n(pb.stays_removed.all.n)} stay removed`} tone="up" to={annexLink('dpwh', 'mv=put_back')} />
          <Card label="House insertions in the report" value={n(h.kept.all.n + h.changed.all.n)} note={`of ${n(h.all.all.n)} (no NEP amount); ${n(h.removed.all.n)} removed`} />
          <Card label="Senate insertions kept" value={n(sKept)} note={`of ${n(i.senate.all.all.n)}; ${n(i.senate.removed.all.n)} removed (${php(i.senate.removed.all.senate)})`} />
          <Card label="In the report only" value={n(i.bicam_only.by_kind.all.n)} note={`${php(i.bicam_only.by_kind.all.bicam)}; in no version as we read them`} />
        </div>
        <h3 className="rr-h3">Key findings</h3>
        <ul className="sr-findings">
          <Finding head="Most of what the Senate removed is back.">
            The Senate removed {n(removedBySenate)} projects the House bill funds. The report restores {n(pb.by_kind.all.n)} of them ({pct(pb.by_kind.all.n, removedBySenate)}), {php(pb.by_kind.all.bicam)},
            {' '}{n(pb.at_house.all.n)} at the House bill’s exact amount; {n(pb.stays_removed.all.n)} stay removed ({php(pb.stays_removed.all.house)} in the House bill).
            {' '}{n(pb.house_inserted.all.n)} of those restored are House insertions, projects with no NEP amount ({php(pb.house_inserted.all.bicam)}). DPWH has {n(pb.by_kind.dpwh.n)} of them.
          </Finding>
          <Finding head="House insertions survive.">
            Of the {n(h.all.all.n)} projects the House inserted ({php(h.all.all.house)}, no NEP amount), the Senate removed {n(h.senate_removed.all.n)}; the report keeps {n(h.kept.all.n)} at the House
            bill’s amount, changes {n(h.changed.all.n)} and removes {n(h.removed.all.n)} ({php(h.removed.all.house)}).
          </Finding>
          <Finding head="Senate insertions are mostly kept.">
            Of the {n(i.senate.all.all.n)} projects in the Senate’s version but not the House bill ({php(i.senate.all.all.senate)}), the report keeps {n(i.senate.kept.all.n)} at the Senate’s amount and
            {' '}{n(i.senate.new_amount.all.n)} at another, and drops {n(i.senate.removed.all.n)} ({php(i.senate.removed.all.senate)}; {n(i.senate.removed.nia.n)} of them irrigation projects).
          </Finding>
          <Finding head="The conference’s own.">
            {n(i.bicam_only.by_kind.all.n)} projects ({php(i.bicam_only.by_kind.all.bicam)}) are in the report but not in the House bill or the Senate’s version; {n(i.bicam_only.nep_put_back.all.n)} of them were in the NEP.
            Some may be a chamber’s project renamed or moved that we couldn’t match with confidence (<Link to={reportPath('new-and-dropped')}>New and dropped</Link>).
          </Finding>
        </ul>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">By project list</h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            {head}
            <tbody>
              <tr className="rr-row-group"><th scope="rowgroup" colSpan={6}>Removed by the Senate</th></tr>
              <KindRow label="Restored from House in the bicam (report)" c={pb.by_kind} links="mv=put_back" />
              <KindRow label="Stays removed in the bicam (House bill)" c={pb.stays_removed} which="house" links="mv=stays_removed" />
              <tr className="rr-row-group"><th scope="rowgroup" colSpan={6}>House insertions (no NEP amount)</th></tr>
              <KindRow label="All (House bill)" c={h.all} which="house" />
              <KindRow label="At the House bill’s amount" c={h.kept} />
              <KindRow label="Another amount (report)" c={h.changed} />
              <KindRow label="Removed (House bill)" c={h.removed} which="house" />
              <tr className="rr-row-group"><th scope="rowgroup" colSpan={6}>Senate insertions (not in the House bill)</th></tr>
              <KindRow label="All (Senate)" c={i.senate.all} which="senate" />
              <KindRow label="Kept in the bicam" c={i.senate.kept} links="mv=kept_insertion" />
              <KindRow label="Kept in the bicam, new amount (report)" c={i.senate.new_amount} links="mv=insertion_new_amount" />
              <KindRow label="Removed in the bicam (Senate)" c={i.senate.removed} which="senate" />
              <tr className="rr-row-group"><th scope="rowgroup" colSpan={6}>In the report only</th></tr>
              <KindRow label="Bicam report only or restored from the NEP" c={i.bicam_only.by_kind} />
            </tbody>
          </table>
        </div>
        <p className="rr-note">The budget under each count is the report’s unless the row says otherwise. A count links to those projects on the Bicam page, filtered by its labels.</p>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Restored from House in the bicam, by region</h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Region</th><th scope="col" className="num">Projects</th><th scope="col" className="num">House bill</th><th scope="col" className="num">Report</th></tr></thead>
            <tbody>
              {pb.regions.map((g) => (
                <tr key={g.name}><td>{g.name}</td><td className="num">{n(g.n)}</td><Amt v={g.house} /><td className="num"><b>{php(g.bicam)}</b></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Every project</h3>
        <InsertionsList />
      </section>
    </>
  );
}

// --- New and dropped --------------------------------------------------------------------------------------------------

function GroupList({ rows, value }: { rows: Array<{ department: string; type: string; n: number; amount: number }>; value: string }) {
  return (
    <div className="rr-table-wrap">
      <table className="rr-table">
        <thead><tr><th scope="col">Department</th><th scope="col">Kind</th><th scope="col" className="num">Items</th><th scope="col" className="num">{value}</th></tr></thead>
        <tbody>
          {rows.slice(0, 25).map((g) => (
            <tr key={`${g.department}:${g.type}`}><td>{nameCase(g.department)}</td><td>{TYPE_NAME[g.type]}</td><td className="num">{n(g.n)}</td><td className="num">{php(g.amount)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NewDroppedPage({ r }: { r: Report }) {
  return (
    <>
      <PageHead title="New and dropped">
        <p>
          Lines and projects the report itemizes that neither chamber’s version has (on the Bicam page, marked “Bicam report only”), and the House bill’s items the
          report gives nothing.
        </p>
      </PageHead>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">In the report only: {n(r.new_items.n)} items, {php(r.new_items.amount)}</h3>
        <p className="rr-note">
          Some are a chamber’s item under a new name or in another place that we couldn’t match with confidence. Two agencies are new as agencies: {r.source.agencies.map((a) => `${nameCase(a.name)} (${a.no})`).join(' and ')}.
        </p>
        <GroupList rows={r.new_items.groups} value="Report" />
        <h3 className="rr-h3">Largest</h3>
        <ItemTable rows={r.new_items.largest} />
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">House items the report doesn’t fund: {n(r.dropped.n)} items, {php(r.dropped.house)} in the House bill</h3>
        <GroupList rows={r.dropped.groups} value="House bill" />
        <h3 className="rr-h3">Largest</h3>
        <ItemTable rows={r.dropped.largest} />
      </section>
    </>
  );
}

// --- Our update -------------------------------------------------------------------------------------------------------

function UpdatePage({ r }: { r: Report }) {
  const u = r.update;
  const t = r.totals;
  // Now = what the report changed from the House bill (Jason, 2026-12-23: "replace the "decided" with what actually
  // changed in the bicam report"); the encoders' "decided at the House amount" items are unchanged.
  const changedNow = u.status_after.decided - u.status_after.decided_at_house;
  const unchangedNow = u.status_after['carried over'] + u.status_after.decided_at_house;
  return (
    <>
      <PageHead title="Our update">
        <p>
          On 23 December we set every amount on the <Link to={BICAM_ROOT}>Bicam page</Link> to the report’s, after a backup of the edit log. What the page showed before was
          the encoders’ approved decisions and, for everything not decided yet, the House bill’s amount.
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Whole budget, before" value={trillion(t.total.before)} note={`programmed ${signed(t.programmed.before - r.ceiling)} vs the NEP ceiling`} tone="down" />
          <Card label="Whole budget, now" value={trillion(t.total.bicam)} note={t.programmed.bicam === r.ceiling ? 'programmed exactly at the ceiling' : ''} tone="up" />
          <Card label="Amounts that changed on the page" value={n(u.changed_on_page)} note={`of ${n(u.items)} lines and projects`} />
          <Card label="Log entries" value={n(u.entries.first + u.entries.corrections)} note={`${n(u.entries.first)} first, ${n(u.entries.corrections)} corrections`} to={`${BICAM_ROOT}/changes`} />
        </div>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Lines and projects</th><th scope="col" className="num">Before (encoded)</th><th scope="col" className="num">Now (the report)</th></tr></thead>
            <tbody>
              <tr><th scope="row">Decided by the encoders; now, changed in the report (it differs from the House bill’s amount)</th><td className="num">{n(u.status_before.decided)}</td><td className="num">{n(changedNow)}</td></tr>
              <tr><th scope="row">Carried over by the encoders; now, unchanged (the House bill’s amount)</th><td className="num">{n(u.status_before['carried over'])}</td><td className="num">{n(unchangedNow)}</td></tr>
              <tr><th scope="row">Not decided yet (the House bill’s amount shown)</th><td className="num">{n(u.status_before.pending)}</td><td className="num">0</td></tr>
              <tr><th scope="row">Not on the page (in the report only)</th><td className="num">{n(u.status_before.new)}</td><td className="num">0</td></tr>
            </tbody>
          </table>
        </div>
        <p className="rr-note">
          “Now” counts what the report changed: an item is changed where the report’s amount differs from the House bill’s, unchanged where it’s the same, as on
          the Bicam page. The {n(u.status_after.decided_at_house)} items an encoder had decided at the House bill’s amount, which the report keeps, count as unchanged. Every amount is a new entry in the log, so any can be undone; nothing was deleted. The {n(u.delayed_flags_off)} “decided, posting delayed” notices are off. {n(u.entries.already)} items
          already had the report’s amount, approved.
        </p>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Department totals, before and now</h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Department or fund</th><th scope="col" className="num">House bill</th><th scope="col" className="num">Before</th><th scope="col" className="num">Now (report)</th><th scope="col" className="num">Change</th></tr></thead>
            <tbody>
              {[...r.departments].filter((d) => d.bicam !== d.before).sort((a, b) => Math.abs(b.bicam - b.before) - Math.abs(a.bicam - a.before)).map((d) => (
                <tr key={d.id}><td>{nameCase(d.name)}</td><Amt v={d.house} /><td className="num">{php(d.before)}</td><td className="num"><b>{php(d.bicam)}</b></td><td className="num"><Chg v={d.bicam - d.before} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="rr-note">{n(r.departments.filter((d) => d.bicam === d.before).length)} other departments and funds didn’t move: the encoders had them at the report’s total already.</p>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Decisions the report overrode: {n(u.overridden.n)}</h3>
        <p className="rr-note">
          Lines and projects an encoder had approved as decided at an amount the report doesn’t have (besides {n(u.overridden.placeholders)} placeholder lines, “not yet itemized” and
          “rest of the Senate’s change”, that held a department’s net change until the report itemized it). Many are pairs: the amount in another expense class or office, the
          agency’s total the same.
        </p>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Department</th><th scope="col" className="num">Decisions</th><th scope="col" className="num">Net change</th></tr></thead>
            <tbody>{u.overridden.by_department.map((d) => <tr key={d.department}><td>{nameCase(d.department)}</td><td className="num">{n(d.n)}</td><td className="num"><Chg v={d.change} /></td></tr>)}</tbody>
          </table>
        </div>
        <h3 className="rr-h3">Largest</h3>
        <ItemTable rows={u.overridden.largest} was />
        <p className="rr-note">Also {n(u.carried_changed)} items an encoder had carried over at the House amount have another amount in the report.</p>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Corrections</h3>
        <p className="rr-note">
          A check after the first pass found lines we had matched wrongly; {n(u.entries.corrections)} more entries fixed them and no department total changed. House lines the report
          renames (NIA’s eight new national irrigation projects, DA’s Agri-Transport lines, DOTr’s Active Transport lines) had been set to 0 and added again; they now carry the
          report’s amounts. Senate lines the Senate’s print labels “Borongan Airport” are New Siargao, Camiguin, Mati and Daet airports in the report, now lines of their own.
          Sorsogon State University’s ₱60M is for the dormitories, the Senate’s line.
        </p>
      </section>
    </>
  );
}

// --- About ------------------------------------------------------------------------------------------------------------

function AboutPage({ r }: { r: Report }) {
  return (
    <>
      <PageHead title="About this report" />
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Sources</h3>
        <ul className="rr-list">
          <li>The bicameral conference committee report, “BICAM Report (H.B. No. 10858)”: the General Appropriations Act as enrolled, Volumes I-A, I-B (with the farm-to-market road, HFEP and NIA lists) and I-C (DPWH’s {n(r.source.dpwh_projects)} projects), Volume II, the General Summary and the joint explanation.</li>
          <li>The House bill (third reading) and the Senate’s version ({r.senate_version?.label.toLowerCase() ?? 'third reading'}{r.senate_version?.date ? `, ${new Date(r.senate_version.date).toLocaleDateString('en-PH', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}), as on the Bicam page.</li>
          <li>The NEP, as the President submitted it.</li>
        </ul>
        <h3 className="rr-h3">How we read it</h3>
        <ul className="rr-list">
          <li>Every department and fund adds up to the report’s General Summary: {n(r.checks.departments_match)} of {n(r.checks.departments)}{r.checks.grand_total_match ? ', and the grand total to the peso' : ''}.</li>
          <li>Lines are matched to the House bill’s by agency and full path, then by title where the report renames a line, then to the Senate’s lines by title and amount. A project is matched by region, office and title; a close match is kept only if its places and numbers agree, else the chamber’s project is 0 and the report’s is new.</li>
          <li>A line made of projects (the farm-to-market roads’ regional lines, the HFEP line, NIA’s) is the sum of its projects, which is the report’s line.</li>
        </ul>
        <h3 className="rr-h3">What it does not say</h3>
        <ul className="rr-list">
          <li>Why the conference changed anything: the report gives amounts, not reasons.</li>
          <li>What becomes law: both chambers ratified the report on 23 December 2026; the President may veto items when he signs it.</li>
          <li>DepEd’s School Building Program masterlist in Volume I-B is not itemized here; its lines carry its amount.</li>
          <li>Unprogrammed appropriations are a standby authority, released only under the conditions the act sets (such as revenue above the target).</li>
        </ul>
        <p className="rr-note">Built {new Date(r.built_at).toLocaleString('en-PH', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Manila' })} (Philippine time).</p>
      </section>
    </>
  );
}
