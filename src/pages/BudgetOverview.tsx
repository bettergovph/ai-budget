/**
 * `/` (and `/overview`): the 2027 budget's story so far, the site's landing page as the bicameral conference
 * approaches (Jason, 2026-12-10: "Let's create a new landing page "Overview" as we prepare for the Bicam. Make it a
 * storytelling page to go through the highlights and progress of the budget ... Make it very thorough").
 *
 * Six chapters, in the order the budget went: the President's proposal (NEP), the House hearings, the House bill, the
 * Senate's versions, what the bicameral conference has to settle, and how to follow it. Every figure is computed from
 * files the stage sections already publish (no data of its own): the NEP index and the hearings index (Worker API),
 * the House bill's line-by-line summary, overview and foreign-assisted file, PBC's red-flag basket (hgab-redflags.ts),
 * and the Senate's versions, overview, departments, foreign-assisted and red-flag files. A chapter whose data doesn't
 * load says so and the rest still read. Versions are compared, never added.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { HgabStageStrip } from '../components/HgabBits';
import { BUDGET_2027_STAGES } from '../lib/budget-stage';
import { fetchHearings, type Hearing } from '../lib/hearings';
import { loadNepIndex, type NepNationalIndex } from '../lib/nep2027';
import { loadExplorerSummary, titleCase, type ExSummary } from '../lib/hgab-explorer';
import { loadHgabFap, loadHgabOverview, type HgabCandidateProgram, type HgabOverview } from '../lib/hgab';
import { FAP_ROOT, type FapData } from '../lib/hgab-fap';
import { RED_FLAGS_ROOT, RED_FLAG_GROUPS, RED_FLAG_TOTALS, RED_FLAG_UNPROGRAMMED } from '../lib/hgab-redflags';
import {
  SENATE_EXPLORER_ROOT, loadSenateDepartments, loadSenateOverview, loadSenateVersions, senateProgramPath,
  type SenateDepartments, type SenateOverview, type SenateVersionsFile,
} from '../lib/senate';
import { SENATE_CURRENT, SENATE_VERSIONS, senateVersionPath, versionDate } from '../lib/senate-versions';
import { SENATE_FAP_ROOT, loadSenateFap, type SenateFapData } from '../lib/senate-fap';
import { SENATE_RED_FLAGS_ROOT, loadSenateRedFlags, type SenateRedFlagsData } from '../lib/senate-redflags';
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

/** A finding: a short bold claim, a sentence or two, and optionally a link. */
function Point({ head, children, to, link }: { head: ReactNode; children?: ReactNode; to?: string; link?: string }) {
  return (
    <li className="bo-point">
      <h3>{head}</h3>
      {children && <p>{children}</p>}
      {to && link && <Link to={to}>{link} →</Link>}
    </li>
  );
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

export default function BudgetOverview() {
  useEffect(() => { document.title = pageMeta('/').title; }, []);
  const nep = useLoad<NepNationalIndex>(loadNepIndex);
  const hear = useLoad<Hearing[]>(fetchHearings);
  const hs = useLoad<ExSummary>(loadExplorerSummary);
  const ho = useLoad<HgabOverview>(loadHgabOverview);
  const hfap = useLoad<FapData>(loadHgabFap);
  const sv = useLoad<SenateVersionsFile>(loadSenateVersions);
  const so = useLoad<SenateOverview>(() => loadSenateOverview());
  const sd = useLoad<SenateDepartments>(() => loadSenateDepartments());
  const sfap = useLoad<SenateFapData>(loadSenateFap);
  const srf = useLoad<SenateRedFlagsData>(loadSenateRedFlags);

  const cur = SENATE_CURRENT;
  const first = SENATE_VERSIONS[0];
  const prog = so.data?.totals['PROGRAMMED APPROPRIATIONS'];
  const dpwhS = so.data?.programs.find((p) => p.key === 'dpwh');
  const dpwhH = ho.data?.candidate_changes?.programs.find((p) => p.key === 'dpwh');
  const bicam = STAGE('Bicameral');

  return (
    <>
      <SiteHeader crumb="Overview" compiledMeta="The 2027 budget so far: NEP, House bill, Senate" headerClassName="masthead-hero-blend" />
      {/* The site's blue hero band, full width under the masthead, for the story's opening (Jason, 2026-12-10:
          "Use our blue hero background on the hero section for dramatic effect"). */}
      <header className="nep-dept-hero bo-hero">
        <div className="nep-dept-hero-inner">
          <p className="nep-dept-hero-eyebrow">The story so far · as of {new Date().toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })}</p>
          <h1 className="nep-dept-hero-title bo-title">National Budget 2027</h1>
          <p className="bo-subtitle">From the President’s proposal to the bicameral conference</p>
          <p className="bo-dek">
            The 2027 budget has passed both chambers of Congress. The House approved its bill on third reading; the Senate
            amended it and approved its own version on third reading. The two versions now go to a bicameral conference,
            which settles one text for the President to sign. This page walks through what each stage did, and what the
            conference has to decide.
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

        {/* -------------------------------------------------- the three documents */}
        <section className="bo-stages" aria-label="The budget at each stage">
          <div className="bo-stage">
            <p className="bo-stage-when">{STAGE('NEP')?.when ?? 'Aug 2026'} · the President</p>
            <h3>National Expenditure Program</h3>
            <b>{nep.data ? short(nep.data.national.amount) : '…'}</b>
            <p>in all, {nep.data ? `${pct(nep.data.national.amount - nep.data.national.base_amount, nep.data.national.base_amount)} more than 2026` : ''}.
              {hs.data ? <> The part Congress votes on line by line: <b>{short(hs.data.totals.nep_php)}</b>.</> : null}</p>
            <Link to="/2027/overview">The NEP →</Link>
          </div>
          <div className="bo-stage">
            <p className="bo-stage-when">{STAGE('House bill')?.when ?? 'Approved'} · the House</p>
            <h3>House Bill 10858</h3>
            <b>{hs.data ? short(hs.data.totals.house_bill_programmed_php) : '…'}</b>
            <p>{hs.data ? <>the same total as the NEP, to the peso, with <b>{short(hs.data.moved.raised_php)}</b> moved between lines.</> : null}</p>
            <Link to="/hgab/2027/overview">The House bill →</Link>
          </div>
          <div className="bo-stage">
            <p className="bo-stage-when">{versionDate(cur)} · the Senate</p>
            <h3>Senate version, {cur.short}</h3>
            <b>{prog?.senate != null ? short(prog.senate) : '…'}</b>
            <p>{prog ? <>the same total again, with <b>{short(prog.increase)}</b> moved between lines.</> : null}</p>
            <Link to="/senate/2027/overview">The Senate’s version →</Link>
          </div>
          <div className="bo-stage is-next">
            <p className="bo-stage-when">{bicam?.when ?? 'Next'} · both chambers</p>
            <h3>Bicameral conference</h3>
            <b>One text</b>
            <p>Both chambers’ versions, reconciled, ratified, then signed by the President into the 2027 General Appropriations Act.</p>
            <a href="#bo-bicam">What it has to settle ↓</a>
          </div>
        </section>
        <p className="bo-note">
          Amounts are what each document appropriates for 2027: budget, not spending. Each stage is a version of the same budget.
          Compare them, never add them.
        </p>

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
          {nep.data ? <NepChapter nep={nep.data} hs={hs.data} /> : <Waiting failed={nep.failed} what="the NEP" />}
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
          title={hs.data ? <>The House keeps the total and moves {words(hs.data.moved.raised_php)}</> : 'The House writes its bill'}
          lede={hs.data ? <>
            The House bill appropriates {words(hs.data.totals.house_bill_programmed_php)}, the NEP’s total to the peso. What changes is where
            it goes: the House cuts {words(hs.data.moved.cut_php)} from some lines and adds the same to others.
          </> : undefined}
          more={[
            { to: '/hgab/2027/overview', label: 'The House bill' }, { to: '/hgab/2027/explorer', label: 'Every line against the NEP' },
            { to: '/hgab/2027/dpwh?view=projects', label: 'Every DPWH project' },
          ]}
        >
          {hs.data ? <HouseChapter hs={hs.data} dpwh={dpwhH} fap={hfap.data} /> : <Waiting failed={hs.failed} what="the House bill" />}
        </Chapter>

        {/* --------------------------------------------------- chapter 4: Senate */}
        <Chapter
          id="bo-senate" no={4} when={SENATE_VERSIONS.map((v) => `${v.label.toLowerCase()} ${versionDate(v)}`).join(' · ')}
          title={prog ? <>The Senate keeps the total and moves {words(prog.increase)}</> : 'The Senate amends the House bill'}
          lede={prog ? <>
            The Senate amends the House bill in stages: first its Committee on Finance’s report ({versionDate(first)}), then the amendments
            adopted on second reading, then the bill it approved on third reading. Its version appropriates the same{' '}
            {words(prog.senate)} and moves {words(prog.increase)} between lines, more than the House did.
          </> : undefined}
          more={[
            { to: '/senate/2027/overview', label: 'The Senate’s version' }, { to: SENATE_EXPLORER_ROOT, label: 'Every Senate amendment, line by line' },
            { to: senateProgramPath('dpwh', 'projects'), label: 'DPWH projects in the Senate' },
          ]}
        >
          {so.data ? <SenateChapter o={so.data} vs={sv.data} fap={sfap.data} rf={srf.data} /> : <Waiting failed={so.failed} what="the Senate’s version" />}
        </Chapter>

        {/* ---------------------------------------------- chapter 5: bicameral */}
        <Chapter
          id="bo-bicam" no={5} when={`${bicam?.when ?? 'Next'}: the bicameral conference`}
          title="What the bicameral conference has to settle"
          lede={<>
            The conference committee, members of both chambers, reconciles the House bill and the Senate’s version into one text. Both chambers
            then ratify it, and the President signs it into law and may veto items. Because the two versions agree on the total, the conference
            is about where the budget goes, line by line and project by project.
          </>}
          more={[{ to: '/senate/2027/explorer', label: 'Every department, House bill against Senate' }, { to: SENATE_RED_FLAGS_ROOT, label: 'Red flags in both versions' }]}
        >
          {sd.data && so.data ? (
            <BicamChapter deps={sd.data} o={so.data} dpwh={dpwhS} fap={sfap.data} rf={srf.data} />
          ) : <Waiting failed={sd.failed || so.failed} what="the two versions" />}
        </Chapter>

        {/* -------------------------------------------------- chapter 6: follow */}
        <Chapter
          id="bo-follow" no={6} when="Now"
          title="Follow the budget, and help check it"
          lede="Every figure on this site is read from the published documents and can be traced to its page. Here is where to look next."
        >
          <ul className="bo-follow">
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
            <li>Red flags: the People’s Budget Coalition’s red-flag basket, followed through each stage in our data. <Link to={RED_FLAGS_ROOT}>The basket</Link></li>
          </ul>
          <p>
            The House and Senate figures were read by computer and checked against each document’s printed totals; a single line may
            still be paired wrongly, so confirm a figure on its page of the document before you cite it. A cut, a raise or a new line is a
            change between two documents, nothing more: the documents don’t say who asked for it or why.
          </p>
        </section>
      </main>
      <SiteFooter source="SOURCES: NEP 2027 (DBM) · HOUSE BILL 10858 · THE SENATE'S VERSIONS OF HB 10858" />
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter 1: the NEP
// ---------------------------------------------------------------------------

function NepChapter({ nep, hs }: { nep: NepNationalIndex; hs: ExSummary | null }) {
  const depts = nep.departments.filter((d) => d.section === '1');
  const auto = nep.departments.find((d) => d.id === 'AUTO');
  const biggest = [...depts].sort((a, b) => b.amount - a.amount).slice(0, 6);
  const up = [...depts].sort((a, b) => (b.amount - b.base_amount) - (a.amount - a.base_amount)).slice(0, 5);
  const down = [...depts].sort((a, b) => (a.amount - a.base_amount) - (b.amount - b.base_amount)).slice(0, 5);
  const ps = nep.expense_classes.find((e) => e.code === '1');
  const co = nep.expense_classes.find((e) => e.code === '6');
  return (
    <>
      <ul className="bo-points">
        <Point head={<>The largest agency budget: {deptName(biggest[0].description)}, {short(biggest[0].amount)}</>}>
          Then {biggest.slice(1, 5).map((d, i) => <span key={d.id}>{i ? ', ' : ''}{deptName(d.description)} ({short(d.amount)})</span>)}.
        </Point>
        {auto && (
          <Point head={<>{words(auto.amount)} is automatic</>}>
            Automatic appropriations (the local governments’ share of national taxes, interest on the debt and others) are set by existing
            laws, so Congress doesn’t vote on them line by line.{hs ? <> What it does vote on, the new programmed appropriations, comes to {words(hs.totals.nep_php)},
            plus {words(hs.totals.unprogrammed_php)} in unprogrammed appropriations, standby budget released only if extra revenue or new loans come in.</> : null}
          </Point>
        )}
        {ps && co && (
          <Point head={<>Salaries {short(ps.amount)}; capital outlays {short(co.amount)}</>}>
            Personnel services rise {pct(ps.amount - ps.base_amount, ps.base_amount)} from {nep.baseline_year}; capital outlays, the budget for
            buildings, roads and equipment, {co.amount >= co.base_amount ? 'rise' : 'fall'} {pct(Math.abs(co.amount - co.base_amount), co.base_amount)}.
          </Point>
        )}
      </ul>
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

function HouseChapter({ hs, dpwh, fap }: { hs: ExSummary; dpwh: HgabCandidateProgram | undefined; fap: FapData | null }) {
  const st = hs.lines.status;
  const rf = RED_FLAG_TOTALS;
  const pat = RED_FLAG_GROUPS.find((g) => g.key === 'patronage');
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
      <ul className="bo-points">
        {dpwh && (
          <Point head={<>DPWH projects: {n(dpwh.insertions.comparison_rows)} the NEP didn’t have, worth {short(dpwh.insertions.amount_php)}</>}
            to="/hgab/2027/dpwh?view=projects" link="Every DPWH project in the House bill">
            The NEP listed {n(dpwh.sources.nep.count)} DPWH projects ({short(dpwh.sources.nep.amount_php)}); the House bill lists {n(dpwh.sources.house.count)} ({short(dpwh.sources.house.amount_php)}).
            The House drops {n(dpwh.deletions.comparison_rows)} NEP projects ({short(dpwh.deletions.amount_php)}) and inserts {n(dpwh.insertions.comparison_rows)} of its own.
          </Point>
        )}
        {hs.new_lines.count > 0 && (
          <Point head={<>{n(hs.new_lines.count)} new budget lines, {short(hs.new_lines.php)}</>} to="/hgab/2027/explorer" link="Every line against the NEP">
            The largest: {hs.new_lines.top.slice(0, 3).map((d, i) => <span key={d.label}>{i ? '; ' : ''}{d.label} ({short(d.delta_php)})</span>)}.
          </Point>
        )}
        {fap && (
          <Point head={<>Foreign-assisted projects cut from {short(fap.totals.all.nep_php)} to {short(fap.totals.all.house_php)}</>} to={FAP_ROOT} link="Foreign-assisted projects">
            Loan- and grant-financed projects lose {words(fap.totals.all.nep_php - fap.totals.all.house_php)}, the largest single cut in the bill. The House keeps
            the NEP’s {words(RED_FLAG_UNPROGRAMMED.house)} in unprogrammed appropriations, which hold a standby for these projects.
          </Point>
        )}
        <Point head={<>Red flags: PBC’s red-flag lines rise {words(rf.all.change)}</>} to={RED_FLAGS_ROOT} link="₱1 trillion in red flags">
          The People’s Budget Coalition flags a fixed set of lines by default, because budgets like them have faced risks before. In the House
          bill they come to {words(rf.all.house)}, against {words(rf.all.nep)} in the NEP{pat ? <>; the aid programs among them rise from {words(pat.nep)} to {words(pat.house)}</> : null}.
        </Point>
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter 4: the Senate
// ---------------------------------------------------------------------------

function SenateChapter({ o, vs, fap, rf }: { o: SenateOverview; vs: SenateVersionsFile | null; fap: SenateFapData | null; rf: SenateRedFlagsData | null }) {
  const cur = SENATE_CURRENT;
  const cuts = o.biggest.filter((d) => d.net < 0).slice(0, 5);
  const raises = [...o.biggest].filter((d) => d.net > 0).reverse().slice(0, 5);
  const dpwh = o.programs.find((p) => p.key === 'dpwh');
  const st = dpwh?.status;
  const others = (['fmr', 'hfep', 'nia'] as const).map((k) => o.programs.find((p) => p.key === k)).filter((p): p is NonNullable<typeof p> => !!p);
  const progName: Record<string, string> = { fmr: 'Farm-to-market roads', hfep: 'Health facilities', nia: 'Irrigation' };
  const tb = rf?.taken_back.by[cur.key];
  const ins = rf?.projects.inserted[cur.key];
  const unprog = o.totals['UNPROGRAMMED APPROPRIATIONS'];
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
          The third reading changed nothing: its amounts and amendments are the second reading’s. It is the version the Senate takes to the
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
      <ul className="bo-points">
        {dpwh && st && (
          <Point head={<>DPWH projects: {short(dpwh.house_php)} in the House bill, {short(dpwh.senate_php)} in the Senate</>}
            to={senateProgramPath('dpwh', 'projects')} link="Every DPWH project in the Senate">
            The Senate removes {n(st.cut?.count)} House projects ({short(st.cut?.house_php)}) and inserts {n(st.added?.count)} projects of its own
            ({short(st.added?.senate_php)}){st.restored?.count ? <>, plus {n(st.restored.count)} NEP projects the House had dropped ({short(st.restored.senate_php)})</> : null}.
            {ins?.undocumented_n ? <> {n(ins.undocumented_n)} of the Senate’s projects have documents pending: the Senate has yet to submit them to its official portals.</> : null}
          </Point>
        )}
        {others.length > 0 && (
          <Point head={<>{others.map((p, i) => <span key={p.key}>{i ? '; ' : ''}{progName[p.key]} {short(p.house_php)} → {short(p.senate_php)}</span>)}</>}
            to={senateProgramPath('hfep', 'projects')} link="The four infrastructure programs">
            The other programs the Senate lists project by project.{' '}
            {others.filter((p) => p.change_php > 0).map((p) => `${progName[p.key]} ${signed(p.change_php)}`).join(', ')}
            {others.some((p) => p.change_php > 0) && others.some((p) => p.change_php < 0) ? '; ' : ''}
            {others.filter((p) => p.change_php < 0).map((p) => `${progName[p.key]} ${signed(p.change_php)}`).join(', ')}.
          </Point>
        )}
        {fap && (
          <Point head={<>Foreign-assisted projects: {short(fap.totals.house_php)} → {short(fap.totals.by[cur.key])}</>} to={SENATE_FAP_ROOT} link="Foreign-assisted projects in the Senate">
            The Senate puts back {words(fap.totals.by[cur.key] - fap.totals.house_php)} of the House’s cut, and replaces the House’s{' '}
            {words(fap.unprogrammed.house_lump_php)} unprogrammed standby, one amount with no list, with {words(fap.unprogrammed.by[cur.key].listed_php)} listed
            project by project.
          </Point>
        )}
        {tb?.share != null && rf && (
          <Point head={<>Red flags: the Senate takes back {Math.round(tb.share * 100)}% of what the House added</>} to={SENATE_RED_FLAGS_ROOT} link="Red flags in the Senate">
            Of the {words(rf.taken_back.added)} the House added to {rf.taken_back.lines} of PBC’s red-flag lines, line by line. The aid programs go back to the NEP
            or below; much of the infrastructure stays, because the second reading inserts new projects where the committee report had cut.
          </Point>
        )}
        <Point head={<>Unprogrammed appropriations: {short(unprog.house)} → {short(unprog.senate)}</>} to="/senate/2027/explorer/unprogrammed-appropriations" link="Unprogrammed appropriations in the Senate">
          Almost the same total, put to different uses. And beyond the amounts, the Senate makes {n(o.provisions)} amendments to the bill’s special and general provisions.
        </Point>
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter 5: the bicameral conference
// ---------------------------------------------------------------------------

function BicamChapter({ deps, o, dpwh, fap, rf }: {
  deps: SenateDepartments; o: SenateOverview; dpwh: SenateOverview['programs'][number] | undefined; fap: SenateFapData | null; rf: SenateRedFlagsData | null;
}) {
  const cur = SENATE_CURRENT;
  const rows = deps.departments.filter((d) => d.roman && d.house != null && d.senate != null);
  const differ = rows.filter((d) => (d.senate ?? 0) !== (d.house ?? 0));
  const gap = differ.reduce((a, d) => a + Math.abs((d.senate ?? 0) - (d.house ?? 0)), 0);
  const top = [...differ].sort((a, b) => Math.abs((b.senate ?? 0) - (b.house ?? 0)) - Math.abs((a.senate ?? 0) - (a.house ?? 0))).slice(0, 12);
  const st = dpwh?.status;
  const prog = o.totals['PROGRAMMED APPROPRIATIONS'];
  const pat = rf?.groups.find((g) => g.key === 'patronage');
  const conv = rf?.lines.find((l) => l.key === 'dpwh-convergence');
  return (
    <>
      <ul className="bo-figures">
        <li><b>{prog.net === 0 ? 'Same' : signed(prog.net ?? 0)}</b><span>programmed total in both: {short(prog.senate)}</span></li>
        <li><b>{n(differ.length)}</b><span>of {n(rows.length)} departments and funds differ</span></li>
        <li><b>{short(gap / 2)}</b><span>moved between departments and funds, House bill to Senate</span></li>
        <li><b>{n(o.provisions)}</b><span>Senate amendments to the provisions</span></li>
      </ul>
      <h3 className="bo-h3">The largest differences, department by department</h3>
      <div className="nep-table-wrap">
        <table className="nep-table bo-table">
          <thead>
            <tr><th>Department or fund</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate, {cur.short}</th><th className="num">Senate vs House</th></tr>
          </thead>
          <tbody>
            {top.map((d) => {
              const g = (d.senate ?? 0) - (d.house ?? 0);
              return (
                <tr key={d.name}>
                  <td className="nep-td-name">{d.id ? <Link to={`/senate/2027/explorer/${d.id}`}>{deptName(d.name)}</Link> : deptName(d.name)}</td>
                  <td className="num nep-td-base">{d.nep != null ? short(d.nep) : '—'}</td>
                  <td className="num">{short(d.house)}</td>
                  <td className="num">{short(d.senate)}</td>
                  <td className={`num ${g < 0 ? 'bo-down' : 'bo-up'}`}>{signed(g)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="bo-points">
        {dpwh && st && (
          <Point head={<>DPWH: {n((st.cut?.count ?? 0) + (st.added?.count ?? 0) + (st.restored?.count ?? 0))} projects are in one version only</>}
            to={senateProgramPath('dpwh', 'projects')} link="Every DPWH project, both versions">
            {n(st.cut?.count)} House projects ({short(st.cut?.house_php)}) that the Senate removes, and {n((st.added?.count ?? 0) + (st.restored?.count ?? 0))} Senate projects
            ({short((st.added?.senate_php ?? 0) + (st.restored?.senate_php ?? 0))}) that the House bill doesn’t have. Another {n(st.raised?.count)} are raised and {n(st.reduced?.count)} reduced.
            DPWH’s projects come to {short(dpwh.house_php)} in the House bill and {short(dpwh.senate_php)} in the Senate.
          </Point>
        )}
        {fap && (
          <Point head={<>Foreign-assisted projects: {short(fap.totals.house_php)} or {short(fap.totals.by[cur.key])}</>} to={SENATE_FAP_ROOT} link="Foreign-assisted projects">
            And how their standby is written: one {words(fap.unprogrammed.house_lump_php)} amount in the House bill, or {fap.unprogrammed.by[cur.key].items.length} projects listed in the Senate’s.
          </Point>
        )}
        {pat && (
          <Point head={<>Aid programs: {short(pat.house)} in the House bill, {short(pat.by[cur.key])} in the Senate</>} to={SENATE_RED_FLAGS_ROOT} link="Red flags in both versions">
            The patronage-risk programs in PBC’s red-flag basket (aid to individuals, medical assistance, assistance to farmers, financial assistance
            to local governments){conv ? <>; and DPWH’s convergence program (BIP, SIPAG): {short(conv.house)} in the House bill, {short(conv.by?.[cur.key])} in the Senate</> : null}.
          </Point>
        )}
        <Point head="Provisions: the rules attached to the budget" to={senateVersionPath('provisions', cur)} link="The Senate’s amendments to the provisions">
          The {n(o.provisions)} Senate amendments to the special and general provisions (amounts set aside within lines, conditions on releases,
          reports agencies must file) are also for the conference to keep or drop.
        </Point>
      </ul>
    </>
  );
}
