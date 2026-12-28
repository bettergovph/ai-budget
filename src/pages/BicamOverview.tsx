/**
 * `/bicam/2027/overview`: the 2027 budget as the bicameral conference committee report has it, the version Congress
 * ratified, with the NEP, the House bill and the Senate's version beside each figure (Jason, 2026-12-23: "it keeps
 * referring to the house bill project when it's now the full flow from nep to bicam ... just have a bicam summary overall
 * with references/comparison across other versions that way we're fixed with the latest version"). In the Senate
 * overview's shape (SenateOverview.tsx): the summary, the whole flow, what the report settled, the four programs project
 * by project, the departments (set against the NEP, the House bill or the Senate: "Compare with", `vs=`), the documents.
 *
 * Reads bicam/2027/report.json (scripts/bicam/report-2027/build_report.py), the file the hidden executive report reads
 * too; this page shows only figures, never the report's address. report.json's NEP side has no unprogrammed
 * appropriations (our NEP data leaves them out); the NEP prints the same ₱111,984,494,000 as the House bill and the
 * report (NEP_UNPROGRAMMED), so that is the NEP's here, never a House addition.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { KpiStrip } from '../components/Nep2027Bits';
import { HgabStageStrip } from '../components/HgabBits';
import { SignedChange } from '../components/SenateBits';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice, ProgramBars } from '../components/BicamBits';
import * as fmt from '../lib/format';
import { pageMeta } from '../lib/seo';
import { titleCase } from '../lib/hgab-explorer';
import { BICAM_ROOT } from '../lib/bicam';
import {
  BICAM_DOCS, BICAM_FAP_ROOT, BICAM_OVERVIEW, BICAM_PROGRAM_NAME, BICAM_PROGRAMS, BICAM_VS, BICAM_VS_LABEL, NEP_UNPROGRAMMED,
  bicamDeptPath, bicamDocUrl, deptIn, deptNep, loadBicamFigures, nepTotals,
  type BicamFigures, type BicamProgramKey, type BicamVs, type Followed, type Versions,
} from '../lib/bicam-section';
import { bicamProgramList, bicamProgramPath } from '../lib/bicam-programs';
import '../nep2027.css';
import '../hgab-explorer.css';
import '../hgab-overview.css';
import '../bicam-section.css';

type Dept = BicamFigures['departments'][number];
const B = (v: number | null | undefined) => `₱${fmt.shortPhp(Math.abs(v ?? 0), 'B')}`;
const T_ = (v: number) => `₱${fmt.shortPhp(v, 'T')}`;
const sgn = (v: number) => `${v < 0 ? '−' : '+'}${B(v)}`;
const n = (v: number) => v.toLocaleString();
const plural = (k: number, one: string, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;
const deptName = (s: string) => titleCase(s).replace(/^Department of (the )?/i, '').replace(/^Budgetary Support to Government Corporations$/i, 'Government corporations');
/** "the NEP", "the House bill", "the Senate". */
const the = (vs: BicamVs) => `the ${BICAM_VS_LABEL[vs]}`;
/** "the NEP’s", "the House bill’s", "the Senate’s". */
const theirs = (vs: BicamVs) => `the ${BICAM_VS_LABEL[vs]}’s`;

const FOLLOWED_LABEL: Record<Followed, string> = {
  house: 'House bill', senate: 'Senate', between: 'Between', neither: 'Neither', same: 'Unchanged', both_changed: 'Both agreed; changed',
};

export default function BicamOverview() {
  const [params, setParams] = useSearchParams();
  const vsParam = params.get('vs');
  const vs: BicamVs = (BICAM_VS as readonly string[]).includes(vsParam ?? '') ? (vsParam as BicamVs) : 'nep';
  const setVs = (next: BicamVs) => {
    const p = new URLSearchParams(window.location.search);
    if (next === 'nep') p.delete('vs');
    else p.set('vs', next);
    setParams(p, { replace: true, preventScrollReset: true });
  };
  const [r, setR] = useState<BicamFigures | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    document.title = pageMeta(BICAM_OVERVIEW).title;
    loadBicamFigures().then(setR).catch((e) => setErr(String(e?.message || e)));
  }, []);
  if (err) return <BicamError message={err} />;
  if (!r) return <BicamLoading what="the bicam report's figures" />;

  const T = r.totals;
  const N = nepTotals(T);
  const L = r.followed.lines;
  const differ = L.house.n + L.senate.n + L.between.n + L.neither.n;
  const dpwh = r.programs.dpwh;
  const nepChanged = r.departments.filter((d) => d.bicam !== deptNep(d)).length;
  const nepMoved = r.departments.reduce((a, d) => a + Math.max(0, d.bicam - deptNep(d)), 0);
  const dpwhTop = dpwh.bicam > Math.max(dpwh.nep, dpwh.house, dpwh.senate);
  // The departments, against the version compared with.
  const base = (d: Dept) => deptIn(d, vs);
  const byChange = [...r.departments].sort((a, b) => (a.bicam - base(a)) - (b.bicam - base(b)));
  const cuts = byChange.filter((d) => d.bicam < base(d)).slice(0, 8);
  const raises = byChange.filter((d) => d.bicam > base(d)).reverse().slice(0, 8);
  const changed = r.departments.filter((d) => d.bicam !== base(d)).length;

  return (
    <>
      <BicamHeader crumb="Overview" heroBlend />
      <BicamHero crumb="Overview" title="Bicam Budget Analysis" />
      <main className="nep-main">
        <div className="hgab-ov-intro">
          <p className="hgab-ov-lede">
            The bicameral conference committee report sets the 2027 budget at {T_(T.total.bicam)}
            {T.total.bicam === N.total ? ', the NEP’s total to the peso' : ''}: {T_(T.programmed.bicam)} programmed
            {T.programmed.bicam === N.programmed ? ', the NEP’s ceiling,' : ''} and {B(T.unprogrammed.bicam)} unprogrammed
            {T.unprogrammed.bicam === N.unprogrammed ? ', the NEP’s amount' : ''}.
            {' '}What changed on the way, from the NEP through the House bill and the Senate’s version, is where the budget goes:{' '}
            {n(nepChanged)} of {n(r.departments.length)} departments and funds end with another total than the NEP’s, {B(nepMoved)} moved
            between them. Where the House bill and the Senate differ on a line, the report takes the Senate’s amount{' '}
            {L.senate.n > L.house.n ? 'more often' : 'less often'}: on {n(L.senate.n)} lines, against {n(L.house.n)} for the House bill’s.
            {' '}DPWH projects come to {B(dpwh.bicam)}{dpwhTop ? ', more than in the NEP or either chamber’s version' : ''}.
          </p>
          <p className="hgab-ov-scope">
            The report settles one text from House Bill 10858 and the Senate’s version; both chambers ratified it on 23
            December, and the President signs the budget into law and may veto items. Every line is in the <Link to={BICAM_ROOT}>Browser</Link>, with the NEP, the House
            bill and the Senate beside it, and the four project lists further down.
          </p>
        </div>
        <KpiStrip
          items={[
            { label: 'Total, bicam report', value: T_(T.total.bicam), sub: T.total.bicam === N.total ? 'the NEP’s total, to the peso' : `${sgn(T.total.bicam - N.total)} vs the NEP` },
            { label: 'Programmed', value: T_(T.programmed.bicam), sub: T.programmed.bicam === N.programmed ? 'the NEP’s ceiling, to the peso' : `${sgn(T.programmed.bicam - N.programmed)} vs the NEP` },
            { label: 'Unprogrammed', value: B(T.unprogrammed.bicam), sub: `NEP ${B(N.unprogrammed)}, House bill ${B(T.unprogrammed.house)}, Senate ${B(T.unprogrammed.senate)}` },
            { label: 'Departments changed from the NEP', value: `${n(nepChanged)} of ${n(r.departments.length)}`, sub: `${B(nepMoved)} moved between them` },
          ]}
        />
        <HgabStageStrip here="Bicameral" />
        <Flow r={r} />
        <WhatHappened r={r} differ={differ} />

        <section className="nep-section">
          <SectionHead
            eyebrow="Project by project"
            headline="The four project lists in the bicam report"
            dek="Each list in the bicam report, with the NEP, the House bill and the Senate beside it, and where its projects come from: kept from the House bill, raised, taken from the Senate’s version, added in the report or restored from the NEP. Each list has its own pages: the breakdowns by region and program, and every project in all four versions."
          />
          <div className="senate-programs">
            {BICAM_PROGRAMS.map((k) => <ProgramCard key={k} k={k} r={r} />)}
          </div>
        </section>

        <section className="nep-section" id="departments">
          <SectionHead
            eyebrow="By department"
            headline={`${changed} of ${r.departments.length} departments and funds end with another total than ${theirs(vs)}`}
            dek={<>Each department’s total in the NEP, the House bill, the Senate and the bicam report; the change is the report minus {the(vs)}. <Link to={BICAM_ROOT}>See every line →</Link></>}
          />
          <div className="bco-vs" role="group" aria-label="Compare the bicam report with">
            <span className="bco-vs-label" aria-hidden="true">Compare with</span>
            <span className="bco-vs-seg">
              {BICAM_VS.map((k) => (
                <button key={k} type="button" aria-pressed={vs === k} onClick={() => setVs(k)}>{BICAM_VS_LABEL[k]}</button>
              ))}
            </span>
          </div>
          <div className="senate-split">
            <DeptList title={`Largest cuts from ${the(vs)}`} rows={cuts} vs={vs} />
            <DeptList title={`Largest increases over ${the(vs)}`} rows={raises} vs={vs} />
          </div>
          <details className="hgab-details">
            <summary>All departments and funds</summary>
            <div className="nep-table-wrap">
              <table className="nep-table">
                <thead>
                  <tr>
                    <th>Department or fund</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th>
                    <th className="num">Bicam report</th><th className="num">vs {BICAM_VS_LABEL[vs]}</th>
                    <th title="Whose total the report's matches: the House bill's, the Senate's, one between them, or neither">Follows</th>
                  </tr>
                </thead>
                <tbody>
                  {r.departments.map((d) => (
                    <tr key={d.id}>
                      <td className="nep-td-name"><Link to={bicamDeptPath(d.id)}>{titleCase(d.name)}</Link></td>
                      <td className="num nep-td-base">{fmt.shortPhp(deptNep(d))}</td>
                      <td className="num nep-td-base">{fmt.shortPhp(d.house)}</td>
                      <td className="num nep-td-base">{fmt.shortPhp(d.senate)}</td>
                      <td className="num nep-td-amt">{fmt.shortPhp(d.bicam)}</td>
                      <td className="num"><SignedChange v={d.bicam - base(d)} base={base(d)} /></td>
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
            {' '}Totals: NEP {fmt.php(N.total, { unit: 'full' })}, House bill {fmt.php(T.total.house, { unit: 'full' })}, Senate{' '}
            {fmt.php(T.total.senate, { unit: 'full' })}, bicam report {fmt.php(T.total.bicam, { unit: 'full' })}. The NEP’s
            {' '}{fmt.php(NEP_UNPROGRAMMED, { unit: 'full' })} unprogrammed is the amount the NEP prints (Volume III); our NEP data,
            line by line, leaves unprogrammed appropriations out. Its five unprogrammed lines are the House bill’s, at the same
            amounts (Volume III, p. 966); the Senate’s version lists its support to foreign-assisted projects one purpose at a
            time, hence its 55. Lines are the budget’s printed lines with an amount; the four project lists count by project.
          </p>
        </section>
        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}

/** The same figures in each version, in the order the budget went: totals, the four project lists, foreign-assisted projects. */
function Flow({ r }: { r: BicamFigures }) {
  const T = r.totals;
  const N = nepTotals(T);
  const P = r.programs;
  const fa = r.foreign_assisted;
  const C = r.counts;
  // `c`: the projects and printed lines with an amount in each version, each with its word (Jason, 2026-12-28: "let's also add
  // the project counts", then "The overview would need to have the total number of lines and projects too").
  type Counted = { n?: Versions; one: string; many: string };
  const projects = (n?: Versions): Counted => ({ n, one: 'project', many: 'projects' });
  const lines = (n?: Versions): Counted => ({ n, one: 'line', many: 'lines' });
  const rows: { label: ReactNode; v: [number, number, number, number]; c: Counted[]; sub?: boolean }[] = [
    { label: 'Total', v: [N.total, T.total.house, T.total.senate, T.total.bicam], c: [projects(C?.total.projects), lines(C?.total.lines)] },
    { label: 'Programmed', v: [N.programmed, T.programmed.house, T.programmed.senate, T.programmed.bicam], c: [projects(C?.programmed.projects), lines(C?.programmed.lines)], sub: true },
    { label: 'Unprogrammed', v: [N.unprogrammed, T.unprogrammed.house, T.unprogrammed.senate, T.unprogrammed.bicam], c: [lines(C?.unprogrammed.lines)], sub: true },
    ...BICAM_PROGRAMS.map((k) => ({
      label: <Link to={bicamProgramPath(k)}>{BICAM_PROGRAM_NAME[k]}</Link>, v: [P[k].nep, P[k].house, P[k].senate, P[k].bicam] as [number, number, number, number],
      c: [projects(P[k].count)],
    })),
    { label: <Link to={BICAM_FAP_ROOT}>Foreign-assisted projects (programmed)</Link>, v: [fa.nep, fa.house, fa.senate, fa.bicam], c: [lines(fa.count)] },
  ];
  const counted = (x: (typeof rows)[number], k: keyof Versions) =>
    x.c.map((c) => (c.n ? <small key={c.many} className="bco-flow-n">{plural(c.n[k], c.one, c.many)}</small> : null));
  return (
    <section className="nep-section" aria-labelledby="bicam-flow">
      <SectionHead
        eyebrow="The whole flow"
        headline={<span id="bicam-flow">From the NEP to the bicam report</span>}
        dek="The same figures in each version, in the order the budget went: the President’s proposal, the House bill, the Senate’s version and the bicam report, the budget Congress ratified. Under each amount, its projects and printed lines with an amount in that version."
      />
      <div className="nep-table-wrap">
        <table className="nep-table bco-flow">
          <thead>
            <tr>
              <th></th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th>
              <th className="num bco-col-bicam">Bicam report</th><th className="num">vs NEP</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x, i) => (
              <tr key={i} className={x.sub ? 'bco-flow-sub' : undefined}>
                <td className="nep-td-name">{x.label}</td>
                <td className="num nep-td-base">{fmt.shortPhp(x.v[0])}{counted(x, 'nep')}</td>
                <td className="num nep-td-base">{fmt.shortPhp(x.v[1])}{counted(x, 'house')}</td>
                <td className="num nep-td-base">{fmt.shortPhp(x.v[2])}{counted(x, 'senate')}</td>
                <td className="num nep-td-amt bco-col-bicam">{fmt.shortPhp(x.v[3])}{counted(x, 'bicam')}</td>
                <td className="num">
                  <SignedChange v={x.v[3] - x.v[0]} base={x.v[0]} />
                  {x.c.map((c) => (c.n && c.n.bicam !== c.n.nep
                    ? <small key={c.many} className="bco-flow-n">{c.n.bicam > c.n.nep ? '+' : '−'}{plural(Math.abs(c.n.bicam - c.n.nep), c.one, c.many)}</small>
                    : null))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** What the report did, from the NEP through both chambers' versions: six findings, each computed from report.json and linked. */
function WhatHappened({ r, differ }: { r: BicamFigures; differ: number }) {
  const L = r.followed.lines;
  const byChange = [...r.departments].sort((a, b) => (a.bicam - deptNep(a)) - (b.bicam - deptNep(b)));
  const cuts = byChange.filter((d) => d.bicam < deptNep(d)).slice(0, 3);
  const raises = byChange.filter((d) => d.bicam > deptNep(d)).reverse().slice(0, 3);
  const P = r.programs;
  const d = P.dpwh;
  const ins = r.insertions;
  const putBack = ins?.put_back.by_kind.all;
  const stays = ins?.put_back.stays_removed.all;
  const fa = r.foreign_assisted;
  const others = (['fmr', 'hfep', 'nia'] as const);
  const items: { head: ReactNode; body: ReactNode; to: string; link: string }[] = [
    {
      head: <>Largest increases over the NEP: {raises.map((x, i) => <span key={x.id}>{i ? ', ' : ''}{deptName(x.name)} <b className="is-up">{sgn(x.bicam - deptNep(x))}</b></span>)}</>,
      body: <>Largest cuts from the NEP: {cuts.map((x, i) => <span key={x.id}>{i ? ', ' : ''}{deptName(x.name)} <b className="is-down">{sgn(x.bicam - deptNep(x))}</b></span>)}. The programmed total stays at the NEP’s ceiling, so every increase is a cut somewhere else.</>,
      to: '#departments', link: 'Every department, in all four versions',
    },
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
      head: <>DPWH projects: {B(d.nep)} in the NEP, {B(d.house)} in the House bill, {B(d.senate)} in the Senate, <b>{B(d.bicam)}</b> in the report</>,
      body: <>
        The report removes {plural(d.removed.n, 'House project')} ({B(d.removed.house)}) and reduces {n(d.cut.n)}; it keeps{' '}
        {plural(d.senate_added_kept.n, 'Senate insertion')} ({B(d.senate_added_kept.bicam)}) and adds {plural(d.new.n, 'project')} neither
        chamber had ({B(d.new.bicam)}).
        {ins ? <> Of the House projects the Senate removed, it restores {n(ins.put_back.by_kind.dpwh.n)} ({B(ins.put_back.by_kind.dpwh.bicam)}).</> : null}
      </>,
      to: bicamProgramPath('dpwh', 'projects'), link: 'Every DPWH project',
    },
    {
      head: <>{others.map((k, i) => <span key={k}>{i ? '; ' : ''}{SHORT[k]} {B(P[k].nep)} → <b>{B(P[k].bicam)}</b></span>)}</>,
      body: <>
        The other three project lists, the NEP’s against the report’s. In the House bill: {others.map((k) => `${SHORT[k].toLowerCase()} ${B(P[k].house)}`).join(', ')};
        in the Senate: {others.map((k) => `${SHORT[k].toLowerCase()} ${B(P[k].senate)}`).join(', ')}.
        {' '}{others.filter((k) => P[k].bicam > P[k].nep).map((k) => SHORT[k]).join(' and ') || 'None'} end above the NEP;{' '}
        {others.filter((k) => P[k].bicam < P[k].nep).map((k) => SHORT[k]).join(' and ') || 'none'} below.
      </>,
      to: bicamProgramPath('hfep'), link: 'Health facilities, project by project',
    },
    {
      head: <>Foreign-assisted projects: {B(fa.nep)} in the NEP, {B(fa.house)} in the House bill, {B(fa.senate)} in the Senate, <b>{B(fa.bicam)}</b> in the report</>,
      body: <>
        The report programs {plural(fa.n, 'loan- and grant-financed line')} at {B(fa.bicam)}
        {fa.bicam < Math.min(fa.nep, fa.house, fa.senate) ? ', below the NEP and both chambers,' : ''} and puts {B(fa.unprogrammed.bicam)} of
        unprogrammed support behind them (House bill {B(fa.unprogrammed.house)}, Senate {B(fa.unprogrammed.senate)}): budget released only
        with revenue beyond the program or new financing.
      </>,
      to: BICAM_FAP_ROOT, link: 'Foreign-assisted projects',
    },
    ...(putBack && stays ? [{
      head: <>Restored from House: <b>{n(putBack.n)}</b> House projects the Senate removed</>,
      body: <>
        Across the four project lists, the report funds {n(putBack.n)} of the {n(putBack.n + stays.n)} House projects the Senate
        took out ({B(putBack.bicam)}); {n(stays.n)} stay removed.
      </>,
      to: bicamProgramList('dpwh', 'mv', 'put_back'), link: 'DPWH projects restored from House',
    }] : []),
  ];
  return (
    <section className="nep-section senate-what" aria-labelledby="bicam-what">
      <SectionHead
        eyebrow="The NEP → the House bill → the Senate → the bicam report"
        headline={<span id="bicam-what">What the bicam report settled</span>}
        dek="The report against the NEP the President proposed, House Bill 10858 as the House approved it, and the Senate’s version as the Senate approved it on third reading."
      />
      <ol className="senate-what-list">
        {items.map((it, i) => (
          <li key={i}>
            <h3>{it.head}</h3>
            <p>{it.body}</p>
            {it.to.startsWith('#') ? <a href={it.to}>{it.link} →</a> : <Link to={it.to}>{it.link} →</Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}

const SHORT: Record<BicamProgramKey, string> = { dpwh: 'DPWH projects', fmr: 'Farm-to-market roads', hfep: 'Health facilities', nia: 'Irrigation' };

/** One program: the bicam report's total against the NEP's, the House bill → bicam bars (ProgramBars), opening the program's page. */
function ProgramCard({ k, r }: { k: BicamProgramKey; r: BicamFigures }) {
  const p = r.programs[k];
  return (
    <Link to={bicamProgramPath(k)} className="senate-program-card">
      <h3>{BICAM_PROGRAM_NAME[k]}</h3>
      <p className="senate-pc-total">
        <span>NEP <b>{fmt.shortPhp(p.nep)}</b></span>
        <span aria-hidden="true">→</span>
        <span>Bicam <b>{fmt.shortPhp(p.bicam)}</b></span>
        <SignedChange v={p.bicam - p.nep} base={p.nep} />
      </p>
      <ProgramBars p={p} nepN={r.insertions?.bicam_only.nep_put_back[k]?.n ?? 0} />
      <p className="senate-pc-nep">
        House bill {fmt.shortPhp(p.house)} · Senate {fmt.shortPhp(p.senate)}
        {p.senate_added_dropped.n ? <> · {plural(p.senate_added_dropped.n, 'Senate insertion')} left out</> : null}
      </p>
      <span className="senate-pc-open">See every project →</span>
    </Link>
  );
}

function DeptList({ title, rows, vs }: { title: string; rows: Dept[]; vs: BicamVs }) {
  return (
    <div>
      <h3 className="senate-split-title">{title}</h3>
      <div className="nep-table-wrap">
      <table className="nep-table">
        <thead><tr><th>Department or fund</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th><th className="num">Bicam report</th><th className="num">vs {BICAM_VS_LABEL[vs]}</th></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td className="nep-td-name"><Link to={bicamDeptPath(d.id)}>{titleCase(d.name)}</Link></td>
              <td className="num nep-td-base">{fmt.shortPhp(deptNep(d))}</td>
              <td className="num nep-td-base">{fmt.shortPhp(d.house)}</td>
              <td className="num nep-td-base">{fmt.shortPhp(d.senate)}</td>
              <td className="num nep-td-amt">{fmt.shortPhp(d.bicam)}</td>
              <td className="num"><SignedChange v={d.bicam - deptIn(d, vs)} base={deptIn(d, vs)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
