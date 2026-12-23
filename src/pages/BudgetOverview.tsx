/**
 * `/` (and `/overview`): the 2027 budget's story so far, the site's landing page as the bicameral conference
 * approaches (Jason, 2026-12-10: "Let's create a new landing page "Overview" as we prepare for the Bicam. Make it a
 * storytelling page to go through the highlights and progress of the budget ... Make it very thorough").
 *
 * Six chapters, in the order the budget went: the President's proposal (NEP), the House hearings, the House bill, the
 * Senate's versions, what the bicameral conference settled (since its committee report, 2026-12-23: the report's
 * totals against the NEP, the House bill and the Senate; Jason: "The overview needs updating as well to include the
 * bicam"), and how to follow it. Every figure is computed from files the stage sections already publish (no data of its
 * own): the NEP index and the hearings index (Worker API), the House bill's line-by-line summary, PBC's red-flag basket
 * (hgab-redflags.ts), the Senate's versions, overview and red-flag files, and the bicam report's figures (report.json). No finding cards (Jason, 2026-12-11: "we can't do that otherwise we will be selective and
 * biased, let's remove all cards for now"): the chapters show figures, rankings and tables only. A chapter whose data doesn't
 * load says so and the rest still read. Versions are compared, never added.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { HgabStageStrip } from '../components/HgabBits';
import { BUDGET_2027_STAGES } from '../lib/budget-stage';
import { BICAM_ROOT } from '../lib/bicam';
import { BICAM_OVERVIEW, bicamDeptPath, deptNep, loadBicamFigures, nepTotals, type BicamFigures } from '../lib/bicam-section';
import { fetchHearings, type Hearing } from '../lib/hearings';
import { loadNepIndex, type NepNationalIndex } from '../lib/nep2027';
import { loadExplorerSummary, titleCase, type ExSummary } from '../lib/hgab-explorer';
import { RED_FLAGS_ROOT, RED_FLAG_TOTALS } from '../lib/hgab-redflags';
import {
  SENATE_EXPLORER_ROOT, loadSenateOverview, loadSenateVersions, senateProgramPath, type SenateOverview, type SenateVersionsFile,
} from '../lib/senate';
import { SENATE_CURRENT, SENATE_VERSIONS, senateVersionPath, versionDate } from '../lib/senate-versions';
import { loadSenateRedFlags, type SenateRedFlagsData } from '../lib/senate-redflags';
import { pageMeta } from '../lib/seo';
import '../nep2027.css';
import '../hgab.css';
import '../budget-overview.css';

export const BUDGET_OVERVIEW_ROOT = '/';

/** "₱4.49 trillion", "₱219.8 billion", "₱740 million": amounts in sentences. */
function words(v: number | null | undefined): string {
  if (v == null) return '—';
  const a = Math.abs(v);
  if (a >= 1e12) return `₱${(a / 1e12).toFixed(2)} trillion`;
  if (a >= 1e9) return `₱${(a / 1e9).toFixed(1)} billion`;
  return `₱${Math.round(a / 1e6).toLocaleString('en-US')} million`;
}
/** "₱4.49T", "₱219.8B", "₱740M": amounts in tables and figures. */
function short(v: number | null | undefined): string {
  if (v == null) return '—';
  const a = Math.abs(v);
  if (a >= 1e12) return `₱${(a / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `₱${(a / 1e9).toFixed(1)}B`;
  return `₱${Math.round(a / 1e6).toLocaleString('en-US')}M`;
}
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${short(v)}`;
const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');
const n = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-US'));
/** "Department of Public Works and Highways" → "Public Works and Highways"; "(DPWH)" endings off. */
const deptName = (s: string) => titleCase(s).replace(/\s*\([^)]*\)\s*$/, '').replace(/^Department of (the )?/i, '');
/** A department row's name: its department, or, for a fund the summary files under a generic heading, its own line. */
const rowName = (d: { label: string; sub: string | null }) => (d.sub && !/special purpose fund|^lgu allocations/i.test(d.sub) ? deptName(d.sub) : d.label);
const STAGE = (name: string) => BUDGET_2027_STAGES.find((s) => s.name === name);

/** Each source loads on its own; a chapter renders when its sources are in. */
function useLoad<T>(load: () => Promise<T>): { data: T | null; failed: boolean } {
  const [state, set] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false });
  useEffect(() => {
    let live = true;
    load().then((d) => { if (live) set({ data: d, failed: false }); }).catch(() => { if (live) set({ data: null, failed: true }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}

function Chapter({ id, no, when, title, lede, children, more }: {
  id: string; no: number; when: string; title: ReactNode; lede?: ReactNode; children: ReactNode; more?: { to: string; label: string }[];
}) {
  return (
    <section className="bo-chapter" id={id} aria-labelledby={`${id}-h`}>
      <p className="bo-chapter-kicker"><span className="bo-chapter-no">Chapter {no}</span> · {when}</p>
      <h2 id={`${id}-h`} className="bo-chapter-title">{title}</h2>
      {lede && <p className="bo-chapter-lede">{lede}</p>}
      {children}
      {more && more.length > 0 && (
        <p className="bo-more">{more.map((m) => <Link key={m.to + m.label} to={m.to}>{m.label} →</Link>)}</p>
      )}
    </section>
  );
}

function Waiting({ failed, what }: { failed: boolean; what: string }) {
  return <p className="bo-waiting" role="status">{failed ? `Couldn't load ${what} just now. The rest of the story still reads; try again later.` : `Loading ${what}…`}</p>;
}

/** Ranked rows with a bar on one scale: label, amount, change. */
function Ranked({ rows, tone }: { rows: { label: string; sub?: string; value: number; to?: string; note?: string }[]; tone: 'up' | 'down' | 'neutral' }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <ol className={`bo-ranked is-${tone}`}>
      {rows.map((r, i) => (
        <li key={`${i}:${r.label}`}>
          <span className="bo-ranked-label">
            {r.to ? <Link to={r.to}>{r.label}</Link> : r.label}
            {r.sub && <small>{r.sub}</small>}
          </span>
          <span className="bo-ranked-bar" aria-hidden="true"><i style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} /></span>
          <b className="bo-ranked-val">{tone === 'neutral' ? short(r.value) : signed(r.value)}{r.note && <small>{r.note}</small>}</b>
        </li>
      ))}
    </ol>
  );
}

/**
 * Where the 2027 budget is now, at the top of the hero (Jason, 2026-12-15: "update the state that the bicam has been
 * done ... say something about that we are waiting for the committee report on the landing"). A compact notice, as on the
 * NEP overview (StageNotice in Nep2027Story.tsx); the timeline is the stage strip just under the hero. The Bicam page's
 * notice (BicamApp.tsx, Ongoing) said the same. Since 2026-12-23 the committee report is out, the Bicam page follows it,
 * and both chambers have ratified it (Jason: "it has been ratified just today"); when the President signs it, move
 * `current` in budget-stage.ts and rewrite this.
 */
function StageNotice() {
  return (
    <aside className="bo-notice" aria-labelledby="bo-notice-title">
      <div>
        <p className="bo-notice-tag"><span className="bo-notice-icon" aria-hidden="true">i</span>Notice · Where the 2027 budget is now</p>
        <h2 id="bo-notice-title" className="bo-notice-title">Congress has ratified the 2027 budget. It goes to the President to sign.</h2>
        <p className="bo-notice-body">
          On 23 December the House and the Senate ratified the bicameral conference committee report, which settles the
          House bill and the Senate’s version into one budget. The President signs it into law and may veto items. The
          Bicam page has the report’s amounts, line by line and project by project.
        </p>
      </div>
      <Link className="bo-notice-cta" to={BICAM_ROOT}>See the Bicam <span aria-hidden="true">→</span></Link>
    </aside>
  );
}

export default function BudgetOverview() {
  useEffect(() => { document.title = pageMeta('/').title; }, []);
  const nep = useLoad<NepNationalIndex>(loadNepIndex);
  const hear = useLoad<Hearing[]>(fetchHearings);
  const hs = useLoad<ExSummary>(loadExplorerSummary);
  const sv = useLoad<SenateVersionsFile>(loadSenateVersions);
  const so = useLoad<SenateOverview>(() => loadSenateOverview());
  const bf = useLoad<BicamFigures>(loadBicamFigures);
  const srf = useLoad<SenateRedFlagsData>(loadSenateRedFlags);

  const cur = SENATE_CURRENT;
  const first = SENATE_VERSIONS[0];
  const prog = so.data?.totals['PROGRAMMED APPROPRIATIONS'];
  const bicam = STAGE('Bicameral');
  const tbS = srf.data?.taken_back.by[cur.key];

  return (
    <>
      <SiteHeader crumb="Overview" compiledMeta="The 2027 budget so far: NEP, House bill, Senate, bicam" headerClassName="masthead-hero-blend" />
      {/* The site's blue hero band, full width under the masthead, for the story's opening (Jason, 2026-12-10:
          "Use our blue hero background on the hero section for dramatic effect"). */}
      <header className="nep-dept-hero bo-hero">
        <div className="nep-dept-hero-inner">
          <StageNotice />
          <p className="nep-dept-hero-eyebrow">The story so far · ratified by Congress</p>
          <h1 className="nep-dept-hero-title bo-title">National Budget 2027</h1>
          <p className="bo-subtitle">From the President’s proposal to the bill Congress ratified</p>
          <p className="bo-dek">
            The 2027 budget has passed both chambers of Congress. The House approved its bill on third reading; the Senate
            amended it and approved its own version on third reading. A bicameral conference has since settled the two into
            one text, and both chambers ratified its committee report on 23 December; the President signs the budget into
            law and may veto items. This page walks through what each stage did, and what the conference decided.
          </p>
          <nav className="bo-toc" aria-label="Chapters">
            {[['bo-nep', 'The proposal'], ['bo-hearings', 'The hearings'], ['bo-house', 'The House bill'], ['bo-senate', 'The Senate'],
              ['bo-bicam', 'The bicameral conference'], ['bo-follow', 'Follow it']].map(([id, label], i) => (
              <a key={id} href={`#${id}`}><span>{i + 1}</span>{label}</a>
            ))}
          </nav>
        </div>
      </header>
      <main className="nep-main bo-main">
        <HgabStageStrip here="" />

        {/* ---------------------------------------------------- chapter 1: NEP */}
        <Chapter
          id="bo-nep" no={1} when={STAGE('NEP')?.when ?? 'August 2026'}
          title={nep.data ? <>The President proposes {words(nep.data.national.amount)}</> : 'The President proposes'}
          lede={nep.data ? <>
            The National Expenditure Program is the budget the President submits to Congress. For 2027 it asks for{' '}
            {words(nep.data.national.amount)}, {words(nep.data.national.amount - nep.data.national.base_amount)} ({pct(nep.data.national.amount - nep.data.national.base_amount, nep.data.national.base_amount)}) more
            than the {nep.data.baseline_year} budget, across {n(nep.data.national.line_items)} lines.
          </> : undefined}
          more={[{ to: '/2027/overview', label: 'The NEP, department by department' }, { to: '/2027/search', label: 'Search every NEP line' }]}
        >
          {nep.data ? <NepChapter nep={nep.data} /> : <Waiting failed={nep.failed} what="the NEP" />}
        </Chapter>

        {/* ----------------------------------------------- chapter 2: hearings */}
        <Chapter
          id="bo-hearings" no={2} when={STAGE('House hearings')?.when ?? 'August–September 2026'}
          title="The House asks agencies to defend their budgets"
          lede={<>Before writing its bill, the House Committee on Appropriations holds briefings and hearings where each agency explains its budget and answers questions.</>}
          more={[{ to: '/hearings', label: 'Watch and read the hearings' }]}
        >
          {hear.data ? <HearingsChapter hearings={hear.data} /> : <Waiting failed={hear.failed} what="the hearings" />}
        </Chapter>

        {/* ---------------------------------------------- chapter 3: House bill */}
        <Chapter
          id="bo-house" no={3} when="House Bill 10858, approved on third reading"
          title={hs.data ? <>The House moves {words(hs.data.moved.raised_php)}, and raises the red-flag lines by {words(RED_FLAG_TOTALS.all.change)}</> : 'The House writes its bill'}
          lede={hs.data ? <>
            The Constitution doesn’t let Congress raise the budget the President recommends, so what the House decides is where it goes. It cuts{' '}
            {words(hs.data.moved.cut_php)} from some lines and puts the same into others, and the lines the People’s Budget Coalition flags as
            red flags come out {words(RED_FLAG_TOTALS.all.change)} higher in all than in the NEP: some raised, a few cut.
          </> : undefined}
          more={[
            { to: '/hgab/2027/overview', label: 'The House bill' }, { to: '/hgab/2027/explorer', label: 'Every line against the NEP' },
            { to: '/hgab/2027/dpwh?view=projects', label: 'Every DPWH project' },
          ]}
        >
          {hs.data ? <HouseChapter hs={hs.data} /> : <Waiting failed={hs.failed} what="the House bill" />}
        </Chapter>

        {/* --------------------------------------------------- chapter 4: Senate */}
        <Chapter
          id="bo-senate" no={4} when={SENATE_VERSIONS.map((v) => `${v.label.toLowerCase()} ${versionDate(v)}`).join(' · ')}
          title={prog ? (
            <>The Senate moves {words(prog.increase)}{tbS?.share != null ? <>, and takes back {Math.round(tbS.share * 100)}% of the House’s red-flag additions</> : null}</>
          ) : 'The Senate amends the House bill'}
          lede={prog ? <>
            The Senate amends the House bill in stages: first its Committee on Finance’s report ({versionDate(first)}), then the amendments
            adopted on second reading, then the bill it approved on third reading. Under the same constitutional limit, it moves{' '}
            {words(prog.increase)} between lines, more than the House did{tbS?.share != null && srf.data ? <>, and of the {words(srf.data.taken_back.added)} the House
            added to the red-flag lines it raised, it takes back {words(tbS.back)}</> : null}.
          </> : undefined}
          more={[
            { to: '/senate/2027/overview', label: 'The Senate’s version' }, { to: SENATE_EXPLORER_ROOT, label: 'Every Senate amendment, line by line' },
            { to: senateProgramPath('dpwh', 'projects'), label: 'DPWH projects in the Senate' },
          ]}
        >
          {so.data ? <SenateChapter o={so.data} vs={sv.data} /> : <Waiting failed={so.failed} what="the Senate’s version" />}
        </Chapter>

        {/* ---------------------------------------------- chapter 5: bicameral */}
        <Chapter
          id="bo-bicam" no={5} when={`${bicam?.when ?? 'Done'}: the bicameral conference · its committee report ratified 23 December`}
          title={bf.data && bf.data.totals.programmed.bicam === bf.data.totals.programmed.nep
            ? 'The conference settles one budget, and keeps the President’s total'
            : 'The bicameral conference settles one budget'}
          lede={<>
            The conference committee, members of both chambers, reconciled the House bill and the Senate’s version into one text, and
            both chambers ratified its committee report on 23 December; the President signs it into law and may veto items.
            {bf.data ? <>
              {' '}The report keeps the NEP’s new appropriations{bf.data.totals.programmed.bicam === bf.data.totals.programmed.nep ? ' to the peso' : ''}:{' '}
              {words(bf.data.totals.programmed.bicam)} programmed and {words(bf.data.totals.unprogrammed.bicam)} unprogrammed
              {nep.data ? <> (most of the rest of the {words(nep.data.national.amount)} is automatic appropriations, such as interest on the debt, which the
              law sets and the bill doesn’t carry)</> : null}. What it decides is where the budget goes, line by line and project by project.
            </> : null}
          </>}
          more={[
            { to: BICAM_OVERVIEW, label: 'The bicam report, in all four versions' }, { to: BICAM_ROOT, label: 'Every line in the Browser' },
            { to: '/bicam/2027/leaderboard', label: 'The bicam leaderboards' },
          ]}
        >
          {bf.data ? <BicamChapter r={bf.data} /> : <Waiting failed={bf.failed} what="the bicam report" />}
        </Chapter>

        {/* -------------------------------------------------- chapter 6: follow */}
        <Chapter
          id="bo-follow" no={6} when="Now"
          title="Follow the budget, and help check it"
          lede="Every figure on this site is read from the published documents and can be traced to its page. Here is where to look next."
        >
          <ul className="bo-follow">
            <li><Link to={BICAM_ROOT}><b>Bicam</b><span>The bicameral conference, line by line and project by project, as its committee report has it.</span></Link></li>
            <li><Link to="/senate/2027/overview"><b>Senate 2027</b><span>The Senate’s versions against the House bill: every amendment, project and provision.</span></Link></li>
            <li><Link to="/hgab/2027/overview"><b>House Bill 2027</b><span>The House bill against the NEP, line by line, with the House hearings.</span></Link></li>
            <li><Link to="/2027/overview"><b>NEP 2027</b><span>The President’s proposal, department by department and line by line.</span></Link></li>
            <li><Link to="/infrastructure"><b>Infrastructure</b><span>DPWH projects, roads and bridges, multi-purpose buildings, flood control and schools.</span></Link></li>
            <li><Link to="/review"><b>Review DPWH projects</b><span>Help check the documents behind each DPWH project in the House bill.</span></Link></li>
            <li><Link to="/hgab/2027/letter"><b>Write to your representative</b><span>A letter for your district, with the projects placed in it.</span></Link></li>
            <li><Link to="/gaa"><b>Past budgets</b><span>Every enacted budget since 2000, to compare 2027 with.</span></Link></li>
            <li><a href="/docs"><b>Data and API</b><span>Every dataset behind these pages, to download or query.</span></a></li>
          </ul>
        </Chapter>

        <section className="bo-sources" aria-labelledby="bo-sources-h">
          <h2 id="bo-sources-h">Where these figures come from</h2>
          <ul>
            <li>The NEP: the FY2027 National Expenditure Program (DBM){nep.data ? `, ${n(nep.data.national.line_items)} lines` : ''}. <Link to="/2027/methodology">How we read it</Link></li>
            <li>The hearings: the House Committee on Appropriations’ published recordings, transcribed. <Link to="/hearings">The hearings</Link></li>
            <li>The House bill: House Bill 10858 as approved on third reading, read line by line and matched to the NEP. <Link to="/hgab/2027/sources">Sources</Link></li>
            <li>The Senate: the Senate Committee on Finance’s documents for each version, read and matched to the House bill. <Link to="/senate/2027/sources">Sources</Link></li>
            <li>The bicam report: the bicameral conference committee report on House Bill 10858, read line by line and project by project and matched to the House bill and the Senate’s version. <Link to="/bicam/2027/methodology">How we read it</Link></li>
            <li>Red flags: the People’s Budget Coalition’s red-flag basket, followed through each stage in our data. <Link to={RED_FLAGS_ROOT}>The basket</Link></li>
          </ul>
          <p>
            The House and Senate figures were read by computer and checked against each document’s printed totals; a single line may
            still be paired wrongly, so confirm a figure on its page of the document before you cite it. A cut, a raise or a new line is a
            change between two documents, nothing more: the documents don’t say who asked for it or why.
          </p>
        </section>
      </main>
      <SiteFooter source="SOURCES: NEP 2027 (DBM) · HOUSE BILL 10858 · THE SENATE'S VERSIONS OF HB 10858 · THE BICAMERAL CONFERENCE COMMITTEE REPORT" />
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter 1: the NEP
// ---------------------------------------------------------------------------

function NepChapter({ nep }: { nep: NepNationalIndex }) {
  const depts = nep.departments.filter((d) => d.section === '1');
  const up = [...depts].sort((a, b) => (b.amount - b.base_amount) - (a.amount - a.base_amount)).slice(0, 5);
  const down = [...depts].sort((a, b) => (a.amount - a.base_amount) - (b.amount - b.base_amount)).slice(0, 5);
  return (
    <>
      <div className="bo-split">
        <div>
          <h3 className="bo-h3">The largest increases over {nep.baseline_year}</h3>
          <Ranked tone="up" rows={up.map((d) => ({ label: deptName(d.description), value: d.amount - d.base_amount, to: `/2027/d/${d.id}`, note: d.base_amount ? ` ${pct(d.amount - d.base_amount, d.base_amount)}` : undefined }))} />
        </div>
        <div>
          <h3 className="bo-h3">The largest decreases from {nep.baseline_year}</h3>
          <Ranked tone="down" rows={down.map((d) => ({ label: deptName(d.description), value: d.amount - d.base_amount, to: `/2027/d/${d.id}`, note: d.base_amount ? ` ${pct(d.amount - d.base_amount, d.base_amount)}` : undefined }))} />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter 2: the hearings
// ---------------------------------------------------------------------------

function HearingsChapter({ hearings }: { hearings: Hearing[] }) {
  const fy = hearings.filter((h) => !h.fiscal_year || h.fiscal_year === '2027');
  const secs = fy.reduce((a, h) => a + (h.duration_seconds ?? 0), 0);
  const views = fy.reduce((a, h) => a + (h.view_count ?? 0), 0);
  const dates = fy.map((h) => h.published_at).filter((d): d is string => !!d).sort();
  const agencies = new Set(fy.map((h) => h.agency).filter(Boolean));
  const longest = [...fy].sort((a, b) => (b.duration_seconds ?? 0) - (a.duration_seconds ?? 0)).slice(0, 5);
  const fmtDate = (d: string) => new Date(`${d}T00:00:00+08:00`).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', timeZone: 'Asia/Manila' });
  return (
    <>
      <ul className="bo-figures">
        <li><b>{n(fy.length)}</b><span>hearings and briefings recorded</span></li>
        <li><b>{n(Math.round(secs / 3600))} hours</b><span>of questions and answers, transcribed</span></li>
        <li><b>{n(agencies.size)}</b><span>agencies and groups heard</span></li>
        <li><b>{n(views)}</b><span>views of the recordings</span></li>
      </ul>
      {dates.length > 0 && (
        <p className="bo-text">
          From {fmtDate(dates[0])} to {fmtDate(dates[dates.length - 1])}. The longest sessions:{' '}
          {longest.map((h, i) => <span key={h.video_id}>{i ? ', ' : ''}<Link to={`/hearings/${h.video_id}`}>{h.agency ?? h.title}</Link> ({Math.round((h.duration_seconds ?? 0) / 3600 * 10) / 10} hours)</span>)}.
          Each has its transcript and a summary on the hearings pages.
        </p>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter 3: the House bill
// ---------------------------------------------------------------------------

function HouseChapter({ hs }: { hs: ExSummary }) {
  const st = hs.lines.status;
  return (
    <>
      <ul className="bo-figures">
        <li><b>{n(hs.lines.differ)}</b><span>of {n(hs.lines.total)} lines changed</span></li>
        <li><b>{n(st.higher)}</b><span>lines raised</span></li>
        <li><b>{n(st.lower)}</b><span>lines cut</span></li>
        <li><b>{n(st.house_only)}</b><span>lines the NEP doesn’t have</span></li>
      </ul>
      <div className="bo-split">
        <div>
          <h3 className="bo-h3">Departments the House raised most</h3>
          <Ranked tone="up" rows={hs.departments.top_up.slice(0, 5).map((d) => ({ label: rowName(d), value: d.delta_php, to: d.href ?? undefined }))} />
        </div>
        <div>
          <h3 className="bo-h3">Departments the House cut most</h3>
          <Ranked tone="down" rows={hs.departments.top_down.slice(0, 5).map((d) => ({ label: rowName(d), value: d.delta_php, to: d.href ?? undefined }))} />
        </div>
      </div>
      <div className="bo-split">
        <div>
          <h3 className="bo-h3">The largest line increases</h3>
          <Ranked tone="up" rows={hs.lines_up.slice(0, 5).map((d) => ({ label: d.label, sub: d.sub ?? undefined, value: d.delta_php, to: d.href ?? undefined }))} />
        </div>
        <div>
          <h3 className="bo-h3">The largest line cuts</h3>
          <Ranked tone="down" rows={hs.lines_down.slice(0, 5).map((d) => ({ label: d.label.replace(/\s+(JICA|ADB|IBRD|WB|KEDCF|Korea EDCF)\b.*$/, ''), sub: d.sub ?? undefined, value: d.delta_php, to: d.href ?? undefined }))} />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter 4: the Senate
// ---------------------------------------------------------------------------

function SenateChapter({ o, vs }: { o: SenateOverview; vs: SenateVersionsFile | null }) {
  const cur = SENATE_CURRENT;
  const cuts = o.biggest.filter((d) => d.net < 0).slice(0, 5);
  const raises = [...o.biggest].filter((d) => d.net > 0).reverse().slice(0, 5);
  const lastChange = vs?.changes?.[cur.key];
  const nothingSince = lastChange ? Object.values(lastChange.programs).every((p) => Object.values(p ?? {}).every((x) => !x || !x.count)) : false;
  return (
    <>
      <ol className="bo-versions">
        {SENATE_VERSIONS.map((v) => {
          const t = vs?.versions.find((x) => x.key === v.key);
          return (
            <li key={v.key} className={v.key === cur.key ? 'is-current' : ''}>
              <p>{versionDate(v)}</p>
              <h3>{v.label}</h3>
              <span>{v.about}</span>
              {t && <span className="bo-versions-dpwh">DPWH projects {short(t.programs.find((p) => p.key === 'dpwh')?.senate_php)}</span>}
              <Link to={senateVersionPath('leaderboard', v)}>Its leaderboards →</Link>
            </li>
          );
        })}
      </ol>
      {nothingSince && (
        <p className="bo-text">
          The third reading changed nothing: its amounts and amendments are the second reading’s. It is the version the Senate took to the
          bicameral conference.
        </p>
      )}
      <div className="bo-split">
        <div>
          <h3 className="bo-h3">Departments the Senate cut most, against the House bill</h3>
          <Ranked tone="down" rows={cuts.map((d) => ({ label: deptName(d.name), value: d.net, to: d.id ? `/senate/2027/explorer/${d.id}` : undefined }))} />
        </div>
        <div>
          <h3 className="bo-h3">Departments the Senate raised most</h3>
          <Ranked tone="up" rows={raises.map((d) => ({ label: deptName(d.name), value: d.net, to: d.id ? `/senate/2027/explorer/${d.id}` : undefined }))} />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter 5: the bicameral conference
// ---------------------------------------------------------------------------

/** The bicam report against the NEP, with both chambers' versions beside it: whose amount it took where they differed,
 *  and the departments that end furthest from the NEP, through each version. */
function BicamChapter({ r }: { r: BicamFigures }) {
  const L = r.followed.lines;
  const N = nepTotals(r.totals);
  const P = r.programs.dpwh;
  const nepChanged = r.departments.filter((d) => d.bicam !== deptNep(d)).length;
  const top = [...r.departments].filter((d) => d.bicam !== deptNep(d))
    .sort((a, b) => Math.abs(b.bicam - deptNep(b)) - Math.abs(a.bicam - deptNep(a))).slice(0, 12);
  return (
    <>
      <ul className="bo-figures">
        <li><b>{n(L.senate.n)}</b><span>lines where the chambers differ take the Senate’s amount</span></li>
        <li><b>{n(L.house.n)}</b><span>take the House bill’s; {n(L.between.n + L.neither.n)} another</span></li>
        <li><b>{n(nepChanged)}</b><span>of {n(r.departments.length)} departments and funds end with another total than the NEP’s</span></li>
        <li><b>{short(P.bicam)}</b><span>for DPWH projects: NEP {short(P.nep)}, House bill {short(P.house)}, Senate {short(P.senate)}</span></li>
      </ul>
      <h3 className="bo-h3">From the NEP to the bicam report, department by department</h3>
      <div className="nep-table-wrap">
        <table className="nep-table bo-table">
          <thead>
            <tr><th>Department or fund</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th><th className="num">Bicam report</th><th className="num">Bicam vs NEP</th></tr>
          </thead>
          <tbody>
            <tr className="bo-table-total">
              <td className="nep-td-name">The whole budget</td>
              <td className="num nep-td-base">{short(N.total)}</td>
              <td className="num">{short(r.totals.total.house)}</td>
              <td className="num">{short(r.totals.total.senate)}</td>
              <td className="num"><b>{short(r.totals.total.bicam)}</b></td>
              <td className="num">{r.totals.total.bicam === N.total ? 'the same' : signed(r.totals.total.bicam - N.total)}</td>
            </tr>
            {top.map((d) => {
              const g = d.bicam - deptNep(d);
              return (
                <tr key={d.id}>
                  <td className="nep-td-name"><Link to={bicamDeptPath(d.id)}>{deptName(d.name)}</Link></td>
                  <td className="num nep-td-base">{short(deptNep(d))}</td>
                  <td className="num">{short(d.house)}</td>
                  <td className="num">{short(d.senate)}</td>
                  <td className="num"><b>{short(d.bicam)}</b></td>
                  <td className={`num ${g < 0 ? 'bo-down' : 'bo-up'}`}>{signed(g)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="bo-text">
        The twelve departments and funds whose bicam total ends furthest from the NEP’s. The NEP’s whole budget here is its
        new appropriations, unprogrammed included ({short(N.unprogrammed)}, the same in the House bill and the report).
      </p>
    </>
  );
}
