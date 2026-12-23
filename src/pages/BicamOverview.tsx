/**
 * `/bicam/2027/overview`: the bicameral conference committee report against the House bill and the Senate's version,
 * in the Senate overview's shape (SenateOverview.tsx; Jason, 2026-12-23: "Under bicam we now need a subnav to have our
 * pages similar to the Senate"): what the report settled, the four programs project by project, the departments, the
 * report's documents.
 *
 * Reads bicam/2027/report.json (scripts/bicam/report-2027/build_report.py), the file the hidden executive report reads
 * too; this page shows only figures, never the report's address. The NEP's figures leave out unprogrammed
 * appropriations (its data has none), so the NEP is "—" there, never a House addition.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { KpiStrip } from '../components/Nep2027Bits';
import { HgabStageStrip } from '../components/HgabBits';
import { SignedChange } from '../components/SenateBits';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice } from '../components/BicamBits';
import * as fmt from '../lib/format';
import { pageMeta } from '../lib/seo';
import { titleCase } from '../lib/hgab-explorer';
import { BICAM_ROOT } from '../lib/bicam';
import {
  BICAM_DOCS, BICAM_FAP_ROOT, BICAM_OVERVIEW, BICAM_PROGRAM_NAME, BICAM_PROGRAMS, bicamAnnexLabels, bicamAnnexPath,
  bicamDeptPath, bicamDocUrl, loadBicamFigures, type BicamFigures, type BicamProgramKey, type Followed,
} from '../lib/bicam-section';
import '../nep2027.css';
import '../hgab-explorer.css';
import '../hgab-overview.css';
import '../bicam-section.css';

const UNPROG = 'unprogrammed-appropriations';
type Dept = BicamFigures['departments'][number];
const B = (v: number | null | undefined) => `₱${fmt.shortPhp(Math.abs(v ?? 0), 'B')}`;
const T_ = (v: number) => `₱${fmt.shortPhp(v, 'T')}`;
const sgn = (v: number) => `${v < 0 ? '−' : '+'}${B(v)}`;
const n = (v: number) => v.toLocaleString();
const plural = (k: number, one: string, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;
const deptName = (s: string) => titleCase(s).replace(/^Department of (the )?/i, '').replace(/^Budgetary Support to Government Corporations$/i, 'Government corporations');
/** The NEP has no unprogrammed appropriations in our data: "—", not zero. */
const nepOf = (d: Dept) => (d.id === UNPROG ? null : d.nep);

const FOLLOWED_LABEL: Record<Followed, string> = {
  house: 'House bill', senate: 'Senate', between: 'Between', neither: 'Neither', same: 'Unchanged', both_changed: 'Both agreed; changed',
};

export default function BicamOverview() {
  const [r, setR] = useState<BicamFigures | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    document.title = pageMeta(BICAM_OVERVIEW).title;
    loadBicamFigures().then(setR).catch((e) => setErr(String(e?.message || e)));
  }, []);
  if (err) return <BicamError message={err} />;
  if (!r) return <BicamLoading what="the bicam report's figures" />;

  const T = r.totals;
  const L = r.followed.lines;
  const differ = L.house.n + L.senate.n + L.between.n + L.neither.n;
  const dpwh = r.programs.dpwh;
  const byChange = [...r.departments].sort((a, b) => (a.bicam - a.house) - (b.bicam - b.house));
  const cuts = byChange.filter((d) => d.bicam < d.house).slice(0, 8);
  const raises = byChange.filter((d) => d.bicam > d.house).reverse().slice(0, 8);
  const changed = r.departments.filter((d) => d.bicam !== d.house).length;

  return (
    <>
      <BicamHeader crumb="Overview" heroBlend />
      <BicamHero crumb="Overview" title="Bicam Budget Analysis" />
      <main className="nep-main">
        <div className="hgab-ov-intro">
          <p className="hgab-ov-lede">
            The bicameral conference committee report sets the 2027 budget at {T_(T.total.bicam)}:{' '}
            {T_(T.programmed.bicam)} programmed, the NEP’s ceiling to the peso, and {B(T.unprogrammed.bicam)} unprogrammed.
            {' '}Where the House bill and the Senate differ on a line, the report takes the Senate’s amount{' '}
            {L.senate.n > L.house.n ? 'more often' : 'less often'}: on {n(L.senate.n)} lines, against {n(L.house.n)} for the House bill’s.
            {' '}DPWH projects come to {B(dpwh.bicam)}, more than in either chamber’s version.
          </p>
          <p className="hgab-ov-scope">
            The report settles one text from House Bill 10858 and the Senate’s version; both chambers ratify it before the
            President signs the budget. Every line is in the <Link to={BICAM_ROOT}>Browser</Link>, with the NEP, the House
            bill and the Senate beside it, and the four project lists further down.
          </p>
        </div>
        <WhatHappened r={r} />
        <KpiStrip
          items={[
            { label: 'Total, bicam report', value: T_(T.total.bicam), sub: T.total.bicam === T.total.house ? 'the same as the House bill, to the peso' : `${sgn(T.total.bicam - T.total.house)} vs the House bill` },
            { label: 'Programmed', value: T_(T.programmed.bicam), sub: T.programmed.bicam === T.programmed.nep ? 'the NEP’s ceiling, to the peso' : `${sgn(T.programmed.bicam - T.programmed.nep)} vs the NEP` },
            { label: 'Unprogrammed', value: B(T.unprogrammed.bicam), sub: `House bill ${B(T.unprogrammed.house)}, Senate ${B(T.unprogrammed.senate)}` },
            { label: 'Lines the chambers differ on', value: n(differ), sub: `the Senate’s amount on ${n(L.senate.n)}, the House bill’s on ${n(L.house.n)}` },
          ]}
        />
        <HgabStageStrip here="Bicameral" />

        <section className="nep-section">
          <SectionHead
            eyebrow="Project by project"
            headline="The four project lists in the bicam report"
            dek="Every House bill project, with what the report does to it: kept, raised, reduced or removed, and the projects it takes from the Senate’s version or adds on its own. Each list opens in the Browser with the NEP, House bill and Senate beside it."
          />
          <div className="senate-programs">
            {BICAM_PROGRAMS.map((k) => <ProgramCard key={k} k={k} r={r} />)}
          </div>
        </section>

        <section className="nep-section">
          <SectionHead
            eyebrow="By department"
            headline={`${changed} of ${r.departments.length} departments and funds change from the House bill`}
            dek={<>Each department’s NEP, House bill, Senate and bicam report totals; “vs House bill” is the report minus the House bill. <Link to={BICAM_ROOT}>See every line →</Link></>}
          />
          <div className="senate-split">
            <DeptList title="Largest cuts from the House bill" rows={cuts} />
            <DeptList title="Largest increases over the House bill" rows={raises} />
          </div>
          <details className="hgab-details">
            <summary>All departments and funds</summary>
            <div className="nep-table-wrap">
              <table className="nep-table">
                <thead>
                  <tr>
                    <th>Department or fund</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th>
                    <th className="num">Bicam report</th><th className="num">vs House bill</th><th className="num">vs Senate</th>
                    <th title="Whose total the report's matches: the House bill's, the Senate's, one between them, or neither">Follows</th>
                  </tr>
                </thead>
                <tbody>
                  {r.departments.map((d) => (
                    <tr key={d.id}>
                      <td className="nep-td-name"><Link to={bicamDeptPath(d.id)}>{titleCase(d.name)}</Link></td>
                      <td className="num nep-td-base">{nepOf(d) != null ? fmt.shortPhp(d.nep) : '—'}</td>
                      <td className="num nep-td-base">{fmt.shortPhp(d.house)}</td>
                      <td className="num nep-td-base">{fmt.shortPhp(d.senate)}</td>
                      <td className="num nep-td-amt">{fmt.shortPhp(d.bicam)}</td>
                      <td className="num"><SignedChange v={d.bicam - d.house} base={d.house} /></td>
                      <td className="num"><SignedChange v={d.bicam - d.senate} base={d.senate} /></td>
                      <td className="bco-follows">{FOLLOWED_LABEL[r.dept_followed[d.id] ?? 'same']}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <section className="nep-section">
          <SectionHead eyebrow="The documents" headline="The bicam report, as published" />
          <ul className="senate-refs bco-docs">
            {BICAM_DOCS.map((d) => (
              <li key={d.key}><a href={bicamDocUrl(d.key)} target="_blank" rel="noreferrer">{d.title}</a> <span>{d.about}</span></li>
            ))}
          </ul>
          <p className="nep-provenance">
            The bicameral conference committee report on House Bill 10858. All amounts in pesos. Built {r.built_at.slice(0, 10)}.
            {' '}Totals: House bill {fmt.php(T.total.house, { unit: 'full' })}, Senate {fmt.php(T.total.senate, { unit: 'full' })},
            bicam report {fmt.php(T.total.bicam, { unit: 'full' })}. The NEP’s {fmt.php(T.programmed.nep, { unit: 'full' })} is
            programmed only: our NEP data has no unprogrammed appropriations.
          </p>
        </section>
        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}

/** What the report did with the two chambers' versions: six findings, each computed from report.json and linked. */
function WhatHappened({ r }: { r: BicamFigures }) {
  const L = r.followed.lines;
  const differ = L.house.n + L.senate.n + L.between.n + L.neither.n;
  const byChange = [...r.departments].sort((a, b) => (a.bicam - a.house) - (b.bicam - b.house));
  const cuts = byChange.filter((d) => d.bicam < d.house).slice(0, 3);
  const raises = byChange.filter((d) => d.bicam > d.house).reverse().slice(0, 3);
  const P = r.programs;
  const d = P.dpwh;
  const ins = r.insertions;
  const putBack = ins?.put_back.by_kind.all;
  const stays = ins?.put_back.stays_removed.all;
  const fa = r.foreign_assisted;
  const others = (['fmr', 'hfep', 'nia'] as const);
  const items: { head: ReactNode; body: ReactNode; to: string; link: string }[] = [
    {
      head: <>Where the chambers differ: the Senate’s amount on <b>{n(L.senate.n)}</b> lines, the House bill’s on <b>{n(L.house.n)}</b></>,
      body: <>
        Of {n(differ)} lines where the House bill and the Senate’s version have different amounts, the report lands between
        them on {n(L.between.n)} and on neither on {n(L.neither.n)}. On {n(L.both_changed.n)} lines where both chambers agreed,
        it still sets another amount.
      </>,
      to: `${BICAM_ROOT}/approved`, link: 'What the report changed from the House bill',
    },
    {
      head: <>Largest cuts from the House bill: {cuts.map((x, i) => <span key={x.id}>{i ? ', ' : ''}{deptName(x.name)} <b className="is-down">{sgn(x.bicam - x.house)}</b></span>)}</>,
      body: <>Largest increases: {raises.map((x, i) => <span key={x.id}>{i ? ', ' : ''}{deptName(x.name)} <b className="is-up">{sgn(x.bicam - x.house)}</b></span>)}. The programmed total stays at the NEP’s ceiling, so every increase is a cut somewhere else.</>,
      to: BICAM_ROOT, link: 'Every department, line by line',
    },
    {
      head: <>DPWH projects: {B(d.house)} in the House bill, {B(d.senate)} in the Senate, <b>{B(d.bicam)}</b> in the report</>,
      body: <>
        The report removes {plural(d.removed.n, 'House project')} ({B(d.removed.house)}) and reduces {n(d.cut.n)}; it keeps{' '}
        {plural(d.senate_added_kept.n, 'Senate insertion')} ({B(d.senate_added_kept.bicam)}) and adds {plural(d.new.n, 'project')} neither
        chamber had ({B(d.new.bicam)}).
        {ins ? <> Of the House projects the Senate removed, it puts back {n(ins.put_back.by_kind.dpwh.n)} ({B(ins.put_back.by_kind.dpwh.bicam)}).</> : null}
      </>,
      to: bicamAnnexPath('dpwh'), link: 'Every DPWH project',
    },
    {
      head: <>{others.map((k, i) => <span key={k}>{i ? '; ' : ''}{SHORT[k]} {B(P[k].house)} → <b>{B(P[k].bicam)}</b></span>)}</>,
      body: <>The other three programs listed project by project, the House bill against the report. {others.filter((k) => P[k].bicam > P[k].house).map((k) => SHORT[k]).join(' and ') || 'None'} rise; {others.filter((k) => P[k].bicam < P[k].house).map((k) => SHORT[k]).join(' and ') || 'none'} fall.</>,
      to: bicamAnnexPath('hfep'), link: 'Health facilities, project by project',
    },
    {
      head: <>Foreign-assisted projects: {B(fa.house)} in the House bill, <b>{B(fa.bicam)}</b> in the report</>,
      body: <>
        The report programs {plural(fa.n, 'loan- and grant-financed line')} at {B(fa.bicam)}
        {fa.bicam < Math.min(fa.house, fa.senate) ? <>, below both chambers (Senate {B(fa.senate)})</> : <> (Senate {B(fa.senate)})</>}, and
        {fa.unprogrammed.bicam > fa.unprogrammed.house ? ' raises' : ' sets'} the unprogrammed support for them from {B(fa.unprogrammed.house)} to{' '}
        {B(fa.unprogrammed.bicam)}: budget released only with revenue beyond the program or new financing.
      </>,
      to: BICAM_FAP_ROOT, link: 'Foreign-assisted projects',
    },
    ...(putBack && stays ? [{
      head: <>Put back: <b>{n(putBack.n)}</b> House projects the Senate removed</>,
      body: <>
        Across the four project lists, the report funds {n(putBack.n)} of the {n(putBack.n + stays.n)} House projects the Senate
        took out ({B(putBack.bicam)}); {n(stays.n)} stay removed.
      </>,
      to: bicamAnnexLabels('dpwh', ['put_back']), link: 'DPWH projects put back',
    }] : []),
  ];
  return (
    <section className="nep-section senate-what" aria-labelledby="bicam-what">
      <SectionHead
        eyebrow="The House bill and the Senate → the bicam report"
        headline={<span id="bicam-what">What the bicam report settled</span>}
        dek="The report against House Bill 10858 as the House approved it and the Senate’s version as the Senate approved it on third reading."
      />
      <ol className="senate-what-list">
        {items.map((it, i) => (
          <li key={i}>
            <h3>{it.head}</h3>
            <p>{it.body}</p>
            <Link to={it.to}>{it.link} →</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

const SHORT: Record<BicamProgramKey, string> = { dpwh: 'DPWH projects', fmr: 'Farm-to-market roads', hfep: 'Health facilities', nia: 'Irrigation' };

/**
 * One program: the House bill and the report as two bars on one scale, as the Senate overview's cards. What the report
 * keeps is grey on both; what it removes or reduces is red on the House bar; what it adds (raises, the Senate's
 * insertions it keeps, its own new projects, NEP projects it puts back) is coloured on the report's bar.
 */
function ProgramCard({ k, r }: { k: BicamProgramKey; r: BicamFigures }) {
  const p = r.programs[k];
  const kept = p.kept.house + p.raised.house + p.cut.bicam;
  const removed = p.removed.house + (p.cut.house - p.cut.bicam);
  const raised = p.raised.bicam - p.raised.house;
  const senate = p.senate_added_kept.bicam;
  const own = p.new.bicam;
  // What's left of the report's total: NEP projects neither chamber funded, put back.
  const nep = p.bicam - (kept + raised + senate + own);
  const nepN = r.insertions?.bicam_only.nep_put_back[k]?.n ?? 0;
  const scale = Math.max(p.house, p.bicam) || 1;
  const w = (v: number) => `${(Math.max(0, v) / scale) * 100}%`;
  const parts: Array<{ key: string; tone: string; text: string; amount: string; show: boolean }> = [
    { key: 'removed', tone: 'is-removed', show: removed > 0,
      text: `${plural(p.removed.n + p.cut.n, 'House project')} removed${p.cut.n ? ` or reduced (${n(p.cut.n)} reduced)` : ''}`, amount: `−${fmt.shortPhp(removed)}` },
    { key: 'raised', tone: 'is-raised', show: raised > 0, text: `${plural(p.raised.n, 'project')} raised`, amount: `+${fmt.shortPhp(raised)}` },
    { key: 'senate', tone: 'is-inserted', show: senate > 0, text: `${plural(p.senate_added_kept.n, 'Senate insertion')} kept`, amount: `+${fmt.shortPhp(senate)}` },
    { key: 'own', tone: 'bco-is-own', show: own > 0, text: `${plural(p.new.n, 'project')} only in the report`, amount: `+${fmt.shortPhp(own)}` },
    { key: 'nep', tone: 'is-restored', show: nep > 0, text: `${plural(nepN, 'NEP project')} neither chamber funded, put back`, amount: `+${fmt.shortPhp(nep)}` },
    { key: 'kept', tone: 'is-kept', show: true, text: `${plural(p.kept.n, 'project')} keep the House bill’s amount`, amount: fmt.shortPhp(p.kept.bicam) },
  ];
  return (
    <Link to={bicamAnnexPath(k)} className="senate-program-card">
      <h3>{BICAM_PROGRAM_NAME[k]}</h3>
      <p className="senate-pc-total">
        <span>House bill <b>{fmt.shortPhp(p.house)}</b></span>
        <span aria-hidden="true">→</span>
        <span>Bicam <b>{fmt.shortPhp(p.bicam)}</b></span>
        <SignedChange v={p.bicam - p.house} base={p.house} />
      </p>
      <div className="senate-pc-bars" role="img"
        aria-label={`House bill ${fmt.shortPhp(p.house)}: ${fmt.shortPhp(kept)} kept, ${fmt.shortPhp(removed)} removed. Bicam report ${fmt.shortPhp(p.bicam)}: ${fmt.shortPhp(kept)} kept, ${fmt.shortPhp(raised + senate + own + nep)} added.`}>
        <span className="senate-pc-label">House bill</span>
        <span className="senate-pc-bar">
          <i className="is-kept" style={{ width: w(kept) }} />
          <i className="is-removed" style={{ width: w(removed) }} />
        </span>
        <span className="senate-pc-label">Bicam</span>
        <span className="senate-pc-bar">
          <i className="is-kept" style={{ width: w(kept) }} />
          <i className="is-raised" style={{ width: w(raised) }} />
          <i className="is-inserted" style={{ width: w(senate) }} />
          <i className="bco-is-own" style={{ width: w(own) }} />
          <i className="is-restored" style={{ width: w(nep) }} />
        </span>
      </div>
      <ul className="senate-pc-parts">
        {parts.filter((x) => x.show).map((x) => (
          <li key={x.key}><i className={x.tone} aria-hidden="true" /><span>{x.text}</span><b>{x.amount}</b></li>
        ))}
      </ul>
      <p className="senate-pc-nep">
        Senate {fmt.shortPhp(p.senate)} · NEP {fmt.shortPhp(p.nep)}
        {p.senate_added_dropped.n ? <> · {plural(p.senate_added_dropped.n, 'Senate insertion')} left out</> : null}
      </p>
      <span className="senate-pc-open">See every project →</span>
    </Link>
  );
}

function DeptList({ title, rows }: { title: string; rows: Dept[] }) {
  return (
    <div>
      <h3 className="senate-split-title">{title}</h3>
      <table className="nep-table">
        <thead><tr><th>Department or fund</th><th className="num">House bill</th><th className="num">Senate</th><th className="num">Bicam report</th><th className="num">vs House bill</th></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td className="nep-td-name"><Link to={bicamDeptPath(d.id)}>{titleCase(d.name)}</Link></td>
              <td className="num nep-td-base">{fmt.shortPhp(d.house)}</td>
              <td className="num nep-td-base">{fmt.shortPhp(d.senate)}</td>
              <td className="num nep-td-amt">{fmt.shortPhp(d.bicam)}</td>
              <td className="num"><SignedChange v={d.bicam - d.house} base={d.house} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
