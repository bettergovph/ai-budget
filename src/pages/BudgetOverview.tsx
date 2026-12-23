/**
 * `/` (and `/overview`): the site's landing page, "The People's Budget Portal".
 *
 * First a storytelling page in six numbered chapters, NEP to bicam (Jason, 2026-12-10: "Make it a storytelling page to go
 * through the highlights and progress of the budget"). Since 2026-12-23 it is built on the version Congress ratified
 * (Jason: "having old sections and their numbers may find it confusing for 1st time visitors ... We want them to focus on
 * the bicam version. Perhaps just write the story and just have the old versions expand. So we can compress it and just
 * make it graphical"; and "the description is too long and no one reads those anymore"):
 *
 *   1. Where the 2027 budget goes: the whole budget, ₱7.20 trillion (the bicam report's new appropriations plus the NEP's
 *      automatic appropriations, NEP_AUTOMATIC), and the new appropriations' ten largest departments and funds.
 *   2. What the conference decided: whose amount it took where the chambers differed, DPWH and foreign-assisted projects
 *      in the four versions, two figures.
 *   3. How it got here: the stages as one timeline; each earlier stage opens to what the old chapter showed (the NEP's
 *      rankings, the hearings, the House bill's and the Senate's changes), and the bicam's to the four-version table.
 *   4. Go deeper, and the sources.
 *
 * Every figure is computed from files the stage sections already publish (no data of its own): the bicam report's figures
 * (report.json), the NEP index and the hearings index (Worker API), the House bill's line-by-line summary, PBC's red-flag
 * basket (hgab-redflags.ts), and the Senate's versions, overview and red-flag files. No finding cards (Jason, 2026-12-11:
 * "we can't do that otherwise we will be selective and biased, let's remove all cards for now"): figures, charts and
 * tables only. A part whose data doesn't load says so and the rest still read. Versions are compared, never added.
 *
 * Chart colours: the bicam is amber (the bicam pages' --bco-bicam), earlier versions grey context; where the House and the
 * Senate are told apart, the Senate is purple (--bco-senate) and the House a light step of its blue (the site blue and
 * the purple are too close to tell apart; checked with the dataviz palette validator, 2026-12-23).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { BUDGET_2027_STAGES } from '../lib/budget-stage';
import { BICAM_ROOT } from '../lib/bicam';
import {
  BICAM_DISTRICTS_ROOT, BICAM_FAP_ROOT, BICAM_OVERVIEW, NEP_AUTOMATIC, NEP_AUTOMATIC_INTEREST, NEP_AUTOMATIC_NTA, UNPROGRAMMED_ID,
  bicamDeptPath, deptNep, loadBicamFigures, nepTotals, wholeBudget, type BicamFigures,
} from '../lib/bicam-section';
import { bicamProgramPath } from '../lib/bicam-programs';
import { CITIZEN_REPORTS_ROOT } from '../lib/citizen-reports';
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

/** Each source loads on its own; a part renders when its sources are in. */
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

function Section({ id, title, lede, children }: { id: string; title: ReactNode; lede?: ReactNode; children: ReactNode }) {
  return (
    <section className="bo-sec" id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="bo-sec-title">{title}</h2>
      {lede && <p className="bo-sec-lede">{lede}</p>}
      {children}
    </section>
  );
}

function More({ links }: { links: { to: string; label: string }[] }) {
  return <p className="bo-more">{links.map((m) => <Link key={m.to + m.label} to={m.to}>{m.label} →</Link>)}</p>;
}

function Waiting({ failed, what }: { failed: boolean; what: string }) {
  return <p className="bo-waiting" role="status">{failed ? `Couldn't load ${what} just now. The rest of the page still reads; try again later.` : `Loading ${what}…`}</p>;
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
 * done ... say something about that we are waiting for the committee report on the landing"). Since 2026-12-23 the
 * committee report is out and both chambers have ratified it (Jason: "it has been ratified just today"); when the
 * President signs it, move `current` in budget-stage.ts and rewrite this. A wide one-row strip since 2026-12-23 (Jason:
 * "Make the notice wide so it only occupies a shorter height. Or make it a strip"); its button moved under the hero's
 * title (HeroCta).
 */
function StageNotice() {
  return (
    <aside className="bo-notice" aria-labelledby="bo-notice-title">
      <p className="bo-notice-tag"><span className="bo-notice-icon" aria-hidden="true">i</span>Notice</p>
      <p className="bo-notice-text">
        <strong id="bo-notice-title">Congress has ratified the 2027 budget. It goes to the President to sign.</strong>{' '}
        On 23 December the House and the Senate ratified the bicameral conference committee report, which settles their two
        versions into one budget. The President signs it into law and may veto items.
      </p>
    </aside>
  );
}

/** The hero's call to action (Jason, 2026-12-23: "Add a button "See the Bicam version" below the hero as our call to action
 *  which opens the Browser"): the bicam report, line by line. */
function HeroCta() {
  return (
    <p className="bo-cta">
      <Link className="bo-cta-btn" to={BICAM_ROOT}>See the Bicam version <span aria-hidden="true">→</span></Link>
    </p>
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

  return (
    <>
      <SiteHeader crumb="Overview" compiledMeta="The 2027 budget so far: NEP, House bill, Senate, bicam" headerClassName="masthead-hero-blend" />
      {/* The site's blue hero band, full width under the masthead (Jason, 2026-12-10: "Use our blue hero background on the
          hero section for dramatic effect"). The title since 2026-12-23 (Jason: "rename the hero title to "The People's
          Budget Portal""; was "National Budget 2027"), no paragraph under it ("no one reads those anymore"). */}
      <header className="nep-dept-hero bo-hero">
        <div className="nep-dept-hero-inner">
          <StageNotice />
          <p className="nep-dept-hero-eyebrow">FY 2027 national budget · ratified by Congress</p>
          <h1 className="nep-dept-hero-title bo-title">The People’s Budget Portal</h1>
          <p className="bo-subtitle">The 2027 budget, from the President’s proposal to the bill Congress ratified</p>
          <HeroCta />
        </div>
      </header>
      <main className="nep-main bo-main">
        <Section id="bo-goes" title="Where the 2027 budget goes">
          {bf.data ? <WhereItGoes r={bf.data} /> : <Waiting failed={bf.failed} what="the bicam report" />}
        </Section>

        <Section
          id="bo-decided" title="What the conference decided"
          lede={bf.data ? <>
            The House bill and the Senate’s version differed on {n(differCount(bf.data))} lines. The conference settled each one, and
            both chambers ratified its report on 23 December.
          </> : undefined}
        >
          {bf.data ? <Decided r={bf.data} /> : <Waiting failed={bf.failed} what="the bicam report" />}
        </Section>

        <Section id="bo-path" title="How it got here" lede="Four versions, one budget. Open a stage to see what it changed.">
          <Path nep={nep} hear={hear} hs={hs} so={so} sv={sv.data} srf={srf.data} bf={bf} />
        </Section>

        <Section id="bo-follow" title="Go deeper">
          {/* The earlier versions have their links in "How it got here" and the top tabs. */}
          <ul className="bo-follow">
            <li><Link to={BICAM_ROOT}><b>Bicam 2027</b><span>The version Congress ratified, line by line and project by project.</span></Link></li>
            <li><Link to={BICAM_DISTRICTS_ROOT}><b>Your district</b><span>The DPWH projects the bicam report places in each legislative district.</span></Link></li>
            <li><Link to="/infrastructure"><b>Infrastructure</b><span>DPWH projects, roads and bridges, multi-purpose buildings, flood control and schools.</span></Link></li>
            <li><Link to="/review"><b>Review DPWH projects</b><span>Help check the documents behind each DPWH project.</span></Link></li>
            <li><Link to="/hgab/2027/letter"><b>Write to your representative</b><span>A letter for your district, with the projects placed in it.</span></Link></li>
            <li><Link to={CITIZEN_REPORTS_ROOT}><b>Citizen reports</b><span>Analyses of the budget by citizens, journalists and civic groups, each with its own methods.</span></Link></li>
            <li><Link to="/gaa"><b>Past budgets</b><span>Every enacted budget since 2000, to compare 2027 with.</span></Link></li>
            <li><a href="/docs"><b>Data and API</b><span>Every dataset behind these pages, to download or query.</span></a></li>
          </ul>
        </Section>

        <section className="bo-sources" aria-labelledby="bo-sources-h">
          <h2 id="bo-sources-h">Where these figures come from</h2>
          <ul>
            <li>The bicam report: the bicameral conference committee report on House Bill 10858, read line by line and project by project and matched to the House bill and the Senate’s version. <Link to="/bicam/2027/methodology">How we read it</Link></li>
            <li>The NEP: the FY2027 National Expenditure Program (DBM){nep.data ? `, ${n(nep.data.national.line_items)} lines` : ''}. <Link to="/2027/methodology">How we read it</Link></li>
            <li>The hearings: the House Committee on Appropriations’ published recordings, transcribed. <Link to="/hearings">The hearings</Link></li>
            <li>The House bill: House Bill 10858 as approved on third reading, read line by line and matched to the NEP. <Link to="/hgab/2027/sources">Sources</Link></li>
            <li>The Senate: the Senate Committee on Finance’s documents for each version, read and matched to the House bill. <Link to="/senate/2027/sources">Sources</Link></li>
            <li>Red flags: the People’s Budget Coalition’s red-flag basket, followed through each stage in our data. <Link to={RED_FLAGS_ROOT}>The basket</Link></li>
          </ul>
          <p>
            Every version was read by computer and checked against each document’s printed totals; a single line may still be paired
            wrongly, so confirm a figure on its page of the document before you cite it. A cut, a raise or a new line is a change
            between two documents, nothing more: the documents don’t say who asked for it or why.
          </p>
        </section>
      </main>
      <SiteFooter source="SOURCES: THE BICAMERAL CONFERENCE COMMITTEE REPORT · NEP 2027 (DBM) · HOUSE BILL 10858 · THE SENATE'S VERSIONS OF HB 10858" />
    </>
  );
}

// ---------------------------------------------------------------------------
// 1. Where the 2027 budget goes
// ---------------------------------------------------------------------------

/**
 * The whole budget (Jason, 2026-12-23: "put in the 7.2 Trillion budget to include everything and not just the new
 * appropriation"): the bicam report's new appropriations plus the NEP's automatic appropriations, as one bar in two parts;
 * then the ten largest departments and funds of the new appropriations as amber bars on one scale. Unprogrammed
 * appropriations are outside the total, as in the NEP's ₱7.20 trillion, and outside the bars.
 */
function WhereItGoes({ r }: { r: BicamFigures }) {
  const T = r.totals;
  const whole = wholeBudget(T.programmed.bicam);
  const parts = [
    { key: 'bicam', label: 'New appropriations', v: T.programmed.bicam },
    { key: 'auto', label: 'Automatic appropriations', v: NEP_AUTOMATIC },
  ];
  const ranked = r.departments.filter((d) => d.id !== UNPROGRAMMED_ID).sort((a, b) => b.bicam - a.bicam);
  const top = ranked.slice(0, 10);
  const rest = ranked.slice(10);
  const max = top[0]?.bicam || 1;
  return (
    <div className="bo-goes">
      <div className="bo-goes-total">
        <p className="bo-big">₱{(whole / 1e12).toFixed(2)}<small> trillion</small></p>
        <p className="bo-goes-cap">the whole 2027 budget, with the new appropriations Congress ratified</p>
        <div className="bo-seg bo-seg-whole" role="img" aria-label={parts.map((p) => `${p.label}: ${words(p.v)}, ${pct(p.v, whole)}`).join('; ')}>
          {parts.map((p) => (
            <span key={p.key} className={`bo-seg-part is-${p.key}`} style={{ flexGrow: p.v }} title={`${p.label}: ${words(p.v)} (${pct(p.v, whole)})`}>
              {pct(p.v, whole)}
            </span>
          ))}
        </div>
        <dl className="bo-whole">
          <div>
            <dt><i className="is-bicam" aria-hidden="true" />New appropriations <b>{short(T.programmed.bicam)}</b></dt>
            <dd>What Congress decides each year, line by line in the bicam report.</dd>
          </div>
          <div>
            <dt><i className="is-auto" aria-hidden="true" />Automatic appropriations <b>{short(NEP_AUTOMATIC)}</b></dt>
            <dd>
              Set by standing laws, outside the bill: {short(NEP_AUTOMATIC_NTA)} National Tax Allotment for LGUs,{' '}
              {short(NEP_AUTOMATIC_INTEREST)} interest on the debt, {short(NEP_AUTOMATIC - NEP_AUTOMATIC_NTA - NEP_AUTOMATIC_INTEREST)} more. The NEP’s amounts.
            </dd>
          </div>
        </dl>
        <p className="bo-note">
          {T.programmed.bicam === T.programmed.nep ? 'The same total as the President’s proposal, to the peso. ' : `The President proposed ${words(wholeBudget(T.programmed.nep))}. `}
          Not in it: {words(T.unprogrammed.bicam)} of unprogrammed appropriations, on standby, used only if revenue beats its target or
          new loans come in.
        </p>
      </div>
      <figure className="bo-goes-chart">
        <figcaption>The new appropriations’ ten largest departments and funds</figcaption>
        <ol className="bo-bars">
          {top.map((d) => (
            <li key={d.id} title={`${deptName(d.name)}: ${words(d.bicam)}, ${pct(d.bicam, T.programmed.bicam)} of the new appropriations. NEP ${short(deptNep(d))}, House bill ${short(d.house)}, Senate ${short(d.senate)}.`}>
              <Link className="bo-bars-name" to={bicamDeptPath(d.id)}>{deptName(d.name)}</Link>
              <span className="bo-bars-track" aria-hidden="true"><i style={{ width: `${(d.bicam / max) * 100}%` }} /></span>
              <b className="bo-bars-val">{short(d.bicam)}</b>
            </li>
          ))}
        </ol>
        <p className="bo-bars-rest">
          The other {rest.length}: {short(rest.reduce((a, d) => a + d.bicam, 0))} in all.{' '}
          <Link to={BICAM_OVERVIEW}>Every department and fund, beside the NEP, the House bill and the Senate →</Link>
        </p>
      </figure>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. What the conference decided
// ---------------------------------------------------------------------------

const differCount = (r: BicamFigures) => {
  const L = r.followed.lines;
  return L.house.n + L.senate.n + L.between.n + L.neither.n;
};

function Decided({ r }: { r: BicamFigures }) {
  const L = r.followed.lines;
  const total = differCount(r);
  const parts = [
    { key: 'senate', label: 'The Senate’s amount', v: L.senate.n },
    { key: 'house', label: 'The House bill’s amount', v: L.house.n },
    { key: 'other', label: 'Another amount', v: L.between.n + L.neither.n },
  ].filter((p) => p.v > 0);
  const P = r.programs.dpwh;
  const fa = r.foreign_assisted;
  const changed = r.departments.filter((d) => d.bicam !== deptNep(d)).length;
  return (
    <>
      <figure className="bo-seg-fig">
        <figcaption>Where they differed, the bicam report took…</figcaption>
        <div className="bo-seg" role="img" aria-label={parts.map((p) => `${p.label}: ${n(p.v)} lines, ${pct(p.v, total)}`).join('; ')}>
          {parts.map((p) => (
            <span key={p.key} className={`bo-seg-part is-${p.key}`} style={{ flexGrow: p.v }} title={`${p.label}: ${n(p.v)} lines (${pct(p.v, total)})`}>
              {p.v / total >= 0.08 ? pct(p.v, total) : ''}
            </span>
          ))}
        </div>
        <ul className="bo-legend">
          {parts.map((p) => <li key={p.key}><i className={`is-${p.key}`} aria-hidden="true" />{p.label} <b>{n(p.v)} lines</b></li>)}
        </ul>
      </figure>
      <div className="bo-tiles">
        <FourVersions
          title="DPWH projects" to={bicamProgramPath('dpwh')}
          v={[['NEP', P.nep], ['House bill', P.house], ['Senate', P.senate], ['Bicam', P.bicam]]}
        />
        <FourVersions
          title="Foreign-assisted projects" to={BICAM_FAP_ROOT}
          v={[['NEP', fa.nep], ['House bill', fa.house], ['Senate', fa.senate], ['Bicam', fa.bicam]]}
        />
        <div className="bo-tile">
          <p className="bo-tile-big">{n(changed)} <small>of {n(r.departments.length)}</small></p>
          <p className="bo-tile-text">departments and funds end with another total than the NEP’s</p>
          <Link to={BICAM_OVERVIEW}>Department by department →</Link>
        </div>
        <div className="bo-tile">
          <p className="bo-tile-big">{n(P.new.n)}</p>
          <p className="bo-tile-text">DPWH projects neither chamber had, {words(P.new.bicam)} in all</p>
          <Link to={`${bicamProgramPath('dpwh', 'projects')}&mv=added`}>See them →</Link>
        </div>
      </div>
    </>
  );
}

/** One amount in the four versions as columns from a zero baseline: the earlier versions grey, the bicam amber, every
 *  value on its cap. */
function FourVersions({ title, to, v }: { title: string; to: string; v: [string, number][] }) {
  const max = Math.max(1, ...v.map(([, x]) => x));
  return (
    <figure className="bo-tile bo-cols">
      <figcaption><Link to={to}>{title}</Link></figcaption>
      <ol>
        {v.map(([label, x], i) => (
          <li key={label} className={i === v.length - 1 ? 'is-bicam' : ''} title={`${title}, ${label}: ${words(x)}`}>
            <b>{short(x)}</b>
            <span className="bo-cols-bar" style={{ height: `${Math.max(2, (x / max) * 96)}px` }} aria-hidden="true" />
            <small>{label}</small>
          </li>
        ))}
      </ol>
    </figure>
  );
}

// ---------------------------------------------------------------------------
// 3. How it got here: the stages, each opening to what it changed
// ---------------------------------------------------------------------------

type Load<T> = { data: T | null; failed: boolean };

function Step({ when, name, fig, state = 'done', children }: {
  when: string; name: string; fig?: ReactNode; state?: 'done' | 'bicam' | 'now'; children?: ReactNode;
}) {
  const head = (
    <>
      <span className="bo-step-dot" aria-hidden="true" />
      <span className="bo-step-when">{when}</span>
      <span className="bo-step-name">{name}</span>
      {fig && <span className="bo-step-fig">{fig}</span>}
    </>
  );
  if (!children) return <li className={`bo-step is-${state}`}><div className="bo-step-head">{head}</div></li>;
  return (
    <li className={`bo-step is-${state}`}>
      <details>
        <summary className="bo-step-head">{head}<span className="bo-step-open" aria-hidden="true" /></summary>
        <div className="bo-step-body">{children}</div>
      </details>
    </li>
  );
}

function Path({ nep, hear, hs, so, sv, srf, bf }: {
  nep: Load<NepNationalIndex>; hear: Load<Hearing[]>; hs: Load<ExSummary>; so: Load<SenateOverview>;
  sv: SenateVersionsFile | null; srf: SenateRedFlagsData | null; bf: Load<BicamFigures>;
}) {
  const prog = so.data?.totals['PROGRAMMED APPROPRIATIONS'];
  const tbS = srf?.taken_back.by[SENATE_CURRENT.key];
  const hearN = hear.data?.filter((h) => !h.fiscal_year || h.fiscal_year === '2027');
  return (
    <ol className="bo-path">
      <Step
        when={STAGE('NEP')?.when ?? 'Aug 2026'} name="The President’s proposal (NEP)"
        fig={nep.data ? <>Asks for {words(nep.data.national.amount)}</>
          : bf.data ? <>Asks for {words(wholeBudget(bf.data.totals.programmed.nep))}</> : undefined}
      >
        {nep.data ? <>
          <p className="bo-text">
            The National Expenditure Program is the budget the President submits to Congress. For 2027 it asks for{' '}
            {words(nep.data.national.amount)}, {words(nep.data.national.amount - nep.data.national.base_amount)} ({pct(nep.data.national.amount - nep.data.national.base_amount, nep.data.national.base_amount)}) more
            than the {nep.data.baseline_year} budget, across {n(nep.data.national.line_items)} lines
            {bf.data ? <>: {words(bf.data.totals.programmed.nep)} of new appropriations, the part Congress decides, and{' '}
              {words(nep.data.national.amount - bf.data.totals.programmed.nep)} of automatic appropriations, which standing laws set.
              Another {words(nepTotals(bf.data.totals).unprogrammed)} of unprogrammed appropriations is on standby, outside the total</> : null}.
          </p>
          <NepChanges nep={nep.data} />
        </> : <Waiting failed={nep.failed} what="the NEP" />}
        <More links={[{ to: '/2027/overview', label: 'The NEP, department by department' }, { to: '/2027/search', label: 'Search every NEP line' }]} />
      </Step>

      <Step
        when={STAGE('House hearings')?.when ?? 'Aug–Sep 2026'} name="House hearings"
        fig={hearN ? <>{n(hearN.length)} hearings, {n(Math.round(hearN.reduce((a, h) => a + (h.duration_seconds ?? 0), 0) / 3600))} hours</> : undefined}
      >
        <p className="bo-text">Before writing its bill, the House Committee on Appropriations holds briefings and hearings where each agency explains its budget and answers questions.</p>
        {hearN ? <Hearings hearings={hearN} /> : <Waiting failed={hear.failed} what="the hearings" />}
        <More links={[{ to: '/hearings', label: 'Watch and read the hearings' }]} />
      </Step>

      <Step
        when="3rd reading" name="The House bill (HB 10858)"
        fig={hs.data ? <>Moves {words(hs.data.moved.raised_php)} between lines</> : undefined}
      >
        {hs.data ? <>
          <p className="bo-text">
            The Constitution doesn’t let Congress raise the budget the President recommends, so what the House decides is where it goes.
            It cuts {words(hs.data.moved.cut_php)} from some lines and puts the same into others, and the lines the People’s Budget
            Coalition flags as red flags come out {words(RED_FLAG_TOTALS.all.change)} higher in all than in the NEP: some raised, a few cut.
          </p>
          <HouseChanges hs={hs.data} />
        </> : <Waiting failed={hs.failed} what="the House bill" />}
        <More links={[
          { to: '/hgab/2027/overview', label: 'The House bill' }, { to: '/hgab/2027/explorer', label: 'Every line against the NEP' },
          { to: '/hgab/2027/dpwh?view=projects', label: 'Every DPWH project' },
        ]} />
      </Step>

      <Step
        when="Nov–Dec 2026" name="The Senate’s version"
        fig={prog ? <>Moves {words(prog.increase)} between lines</> : undefined}
      >
        {prog ? <>
          <p className="bo-text">
            The Senate amends the House bill in stages: its Committee on Finance’s report ({versionDate(SENATE_VERSIONS[0])}), the
            amendments adopted on second reading, then the bill it approved on third reading. Under the same constitutional limit, it
            moves {words(prog.increase)} between lines{tbS?.share != null && srf ? <>, and of the {words(srf.taken_back.added)} the House
            added to the red-flag lines it raised, it takes back {words(tbS.back)} ({Math.round(tbS.share * 100)}%)</> : null}.
          </p>
          {so.data && <SenateChanges o={so.data} vs={sv} />}
        </> : <Waiting failed={so.failed} what="the Senate’s version" />}
        <More links={[
          { to: '/senate/2027/overview', label: 'The Senate’s version' }, { to: SENATE_EXPLORER_ROOT, label: 'Every Senate amendment, line by line' },
          { to: senateProgramPath('dpwh', 'projects'), label: 'DPWH projects in the Senate' },
        ]} />
      </Step>

      <Step when="Dec 23, 2026" name="The bicameral conference" state="bicam" fig="Ratified by both chambers">
        <p className="bo-text">
          The conference committee, members of both chambers, settled the House bill and the Senate’s version into one text; both
          chambers ratified its report on 23 December. The departments and funds whose new appropriations end furthest from the
          NEP’s, in all four versions:
        </p>
        {bf.data ? <AllVersions r={bf.data} /> : <Waiting failed={bf.failed} what="the bicam report" />}
        <More links={[
          { to: BICAM_OVERVIEW, label: 'The bicam overview' }, { to: BICAM_ROOT, label: 'Every line in the Browser' },
          { to: '/bicam/2027/leaderboard', label: 'The bicam leaderboards' },
        ]} />
      </Step>

      <Step when={STAGE('Signing')?.when ?? 'Now'} name="The President signs" state="now" fig="May veto items before it becomes law" />
    </ol>
  );
}

/** The NEP's largest changes from the year before. */
function NepChanges({ nep }: { nep: NepNationalIndex }) {
  const depts = nep.departments.filter((d) => d.section === '1');
  const up = [...depts].sort((a, b) => (b.amount - b.base_amount) - (a.amount - a.base_amount)).slice(0, 5);
  const down = [...depts].sort((a, b) => (a.amount - a.base_amount) - (b.amount - b.base_amount)).slice(0, 5);
  return (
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
  );
}

function Hearings({ hearings }: { hearings: Hearing[] }) {
  const views = hearings.reduce((a, h) => a + (h.view_count ?? 0), 0);
  const dates = hearings.map((h) => h.published_at).filter((d): d is string => !!d).sort();
  const agencies = new Set(hearings.map((h) => h.agency).filter(Boolean));
  const longest = [...hearings].sort((a, b) => (b.duration_seconds ?? 0) - (a.duration_seconds ?? 0)).slice(0, 5);
  const fmtDate = (d: string) => new Date(`${d}T00:00:00+08:00`).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', timeZone: 'Asia/Manila' });
  return (
    <>
      <ul className="bo-figures">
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

function HouseChanges({ hs }: { hs: ExSummary }) {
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

function SenateChanges({ o, vs }: { o: SenateOverview; vs: SenateVersionsFile | null }) {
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

/** The whole budget and the twelve departments and funds whose bicam total ends furthest from the NEP's, in all four
 *  versions: the table view behind the charts above. */
function AllVersions({ r }: { r: BicamFigures }) {
  const N = nepTotals(r.totals);
  const top = [...r.departments].filter((d) => d.bicam !== deptNep(d))
    .sort((a, b) => Math.abs(b.bicam - deptNep(b)) - Math.abs(a.bicam - deptNep(a))).slice(0, 12);
  return (
    <>
      <div className="nep-table-wrap">
        <table className="nep-table bo-table">
          <thead>
            <tr><th>Department or fund</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th><th className="num">Bicam report</th><th className="num">Bicam vs NEP</th></tr>
          </thead>
          <tbody>
            <tr className="bo-table-total">
              <td className="nep-td-name">All new appropriations</td>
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
        New appropriations, unprogrammed included ({short(N.unprogrammed)}, the same in the House bill and the report). The
        whole budget adds the NEP’s {short(NEP_AUTOMATIC)} of automatic appropriations, which no version of the bill carries.
      </p>
    </>
  );
}
