/**
 * `/bicam/2027/foreign-assisted`: the loan- and grant-financed lines in the bicameral conference committee report,
 * against the NEP, the House bill and the Senate's version (the Senate section's Foreign-assisted page, for the bicam;
 * Jason, 2026-12-23: "Under bicam we now need a subnav to have our pages similar to the Senate").
 *
 * Reads report.json's `foreign_assisted` (scripts/bicam/report-2027/build_report.py): every line under an agency's
 * "Foreign-Assisted Project(s)" and DPWH's foreign-assisted projects, 109 in all, by the report's own headings, so not
 * the House bill page's 65 projects from DBM's list. The unprogrammed "Support to Foreign-Assisted Projects" is one
 * standby amount beside them, compared, never added.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { WhatThisMeans } from '../components/HgabBits';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice } from '../components/BicamBits';
import { billions, bn } from '../lib/hgab-history-view';
import { titleCase } from '../lib/hgab-explorer';
import { pageMeta } from '../lib/seo';
import { BICAM_ROOT } from '../lib/bicam';
import { FAP_ROOT } from '../lib/hgab-fap';
import { SENATE_FAP_ROOT } from '../lib/senate-fap';
import { BICAM_FAP_ROOT, loadBicamFigures, type BicamFigures, type FapProject, type Versions } from '../lib/bicam-section';
import '../nep2027.css';
import '../hgab-fap.css';
import '../bicam-section.css';

const TITLE = 'Foreign-assisted projects';
const V = ['nep', 'house', 'senate', 'bicam'] as const;
const V_LABEL: Record<(typeof V)[number], string> = { nep: 'NEP', house: 'House bill', senate: 'Senate', bicam: 'Bicam report' };
const signed = (v: number) => (v === 0 ? '0' : `${v > 0 ? '+' : '−'}${bn(Math.abs(v))}`);
const itemPath = (p: FapProject) => `${BICAM_ROOT}/d/${p.dept}?item=${encodeURIComponent(p.id)}`;
const deptShort = (s: string) => s.replace(/^Department of (the )?/, '');

function Change({ v }: { v: number }) {
  if (v === 0) return <span className="hgab-fa-status is-same">same</span>;
  return <span className={v < 0 ? 'hgab-fa-down' : 'hgab-fa-up'}>{signed(v)}</span>;
}

/** The largest changes against the House bill: NEP, House bill, Senate and the report on one scale. */
function Movers({ projects }: { projects: FapProject[] }) {
  const max = Math.max(...projects.flatMap((p) => V.map((k) => p[k])));
  const w = (v: number) => `${(v / max) * 72}%`;
  return (
    <ol className="hgab-fa-pairs" aria-label="The largest changes against the House bill">
      {projects.map((p) => (
        <li key={p.id} className="hgab-fa-pair">
          <div className="hgab-fa-pair-name">
            <Link to={itemPath(p)}>{p.label}</Link>
            <small>{deptShort(p.department)} · <span className="hgab-fa-pair-change">{signed(p.bicam - p.house)} against the House bill</span></small>
          </div>
          <div className="hgab-fa-tracks" role="img" aria-label={`${p.label}: ${V.map((k) => `${V_LABEL[k]} ${bn(p[k])}`).join(', ')}`}>
            {V.map((k) => (
              <Fragment key={k}>
                <div className="hgab-fa-track"><span className={`hgab-fa-seg is-${k}`} style={{ width: w(p[k]) }} /><span className="hgab-fa-seg-val" style={{ left: w(p[k]) }}>{bn(p[k])}</span></div>
              </Fragment>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

function downloadCsv(rows: FapProject[]) {
  const cell = (v: string | number) => (typeof v === 'number' ? String(v) : `"${v.replace(/"/g, '""')}"`);
  const head = ['department', 'agency', 'line', 'where', 'nep', 'house_bill', 'senate', 'bicam_report', 'bicam_vs_house', 'link'];
  const body = rows.map((p) => [p.department, p.agency, p.label, p.where ?? '', p.nep, p.house, p.senate, p.bicam, p.bicam - p.house,
    `https://budget.bettergov.ph${itemPath(p)}`].map(cell).join(','));
  const blob = new Blob([[head.join(','), ...body].join('\n') + '\n'], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'bicam-2027-foreign-assisted.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function BicamFap() {
  const [r, setR] = useState<BicamFigures | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    document.title = pageMeta(BICAM_FAP_ROOT).title;
    loadBicamFigures().then(setR).catch((e) => setErr(String(e?.message || e)));
  }, []);
  const fa = r?.foreign_assisted;
  const all = useMemo(() => fa?.projects ?? fa?.largest ?? [], [fa]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? all.filter((p) => `${p.label} ${p.department} ${p.agency} ${p.where ?? ''}`.toLowerCase().includes(t)) : all;
  }, [all, q]);
  if (err) return <BicamError message={err} />;
  if (!r || !fa) return <BicamLoading what="the foreign-assisted projects" />;

  const U = fa.unprogrammed;
  const movers = [...all].filter((p) => p.bicam !== p.house).sort((a, b) => Math.abs(b.bicam - b.house) - Math.abs(a.bicam - a.house)).slice(0, 12);
  const lowered = all.filter((p) => p.bicam < p.house).length;
  const raised = all.filter((p) => p.bicam > p.house).length;
  const zero = all.filter((p) => p.house > 0 && p.bicam === 0).length;
  const depts = [...fa.by_department].sort((a, b) => b.house - a.house);
  const add = (k: keyof Versions) => shown.reduce((s, p) => s + p[k], 0);
  const shownT: Versions = { nep: add('nep'), house: add('house'), senate: add('senate'), bicam: add('bicam') };

  return (
    <>
      <BicamHeader crumb={TITLE} />
      <BicamHero
        compact
        crumb={TITLE}
        title={<>Foreign-assisted projects: {billions(fa.bicam)} in the bicam report, {billions(Math.abs(fa.bicam - fa.house))} {fa.bicam < fa.house ? 'less' : 'more'} than the House bill</>}
        dek={
          <>
            The NEP proposed {billions(fa.nep)} for these {fa.n} loan- and grant-financed lines. The House bill cut it to {billions(fa.house)}
            {' '}and the Senate put it at {billions(fa.senate)}; the report programs {billions(fa.bicam)}
            {fa.bicam < Math.min(fa.house, fa.senate) ? ', less than either chamber' : ''}. Its unprogrammed support for foreign-assisted
            projects goes from {billions(U.house)} in the House bill to {billions(U.bicam)} (Senate {billions(U.senate)}).
          </>
        }
      />
      <main className="nep-main hgab-fa-main">
        <p className="hgab-fa-asof">
          The bicameral conference committee report against House Bill 10858, the Senate’s version and the FY2027 NEP.{' '}
          <Link to={SENATE_FAP_ROOT}>The Senate’s versions →</Link>{' '}
          <Link to={FAP_ROOT}>The House bill against the NEP, and every budget since FY2021 →</Link>
        </p>

        <ul className="hgab-fa-tiles bco-fa-tiles" aria-label="Key figures">
          <li className="hgab-fa-tile"><b>{bn(fa.nep)}</b><span>NEP, {fa.n} lines</span><small>what DBM proposed</small></li>
          <li className="hgab-fa-tile"><b>{bn(fa.house)}</b><span>House bill</span><small>{signed(fa.house - fa.nep)} against the NEP</small></li>
          <li className="hgab-fa-tile"><b>{bn(fa.senate)}</b><span>Senate</span><small>{signed(fa.senate - fa.house)} against the House bill</small></li>
          <li className="hgab-fa-tile"><b>{bn(fa.bicam)}</b><span>Bicam report</span><small>{signed(fa.bicam - fa.house)} against the House bill · {lowered + raised} lines changed</small></li>
          <li className="hgab-fa-tile"><b>{bn(U.bicam)}</b><span>Unprogrammed support</span><small>House bill {bn(U.house)} · Senate {bn(U.senate)}</small></li>
        </ul>

        <section className="nep-section hgab-fa-section" aria-labelledby="bicam-fa-top">
          <SectionHead
            headline={<span id="bicam-fa-top">The largest changes against the House bill</span>}
            dek={`The ${movers.length} lines the report changed the most from the House bill, on one scale. It lowers ${lowered} lines and raises ${raised}${zero ? `; ${zero} House bill ${zero === 1 ? 'line gets' : 'lines get'} nothing` : ''}.`}
          />
          <ul className="hgab-fa-key" aria-hidden="true">
            {V.map((k) => <li key={k}><i className={`is-${k}`} />{V_LABEL[k]}</li>)}
          </ul>
          <Movers projects={movers} />
          <WhatThisMeans>
            These are signed loans and grants. Less programmed budget means a project can draw less of its loan this year; it does
            not change the loan. The unprogrammed support is a standby amount with no list in the report: it is released only with
            revenue beyond the program or new financing, so it is compared with the programmed lines, never added to them.
          </WhatThisMeans>
        </section>

        <section className="nep-section hgab-fa-section" aria-labelledby="bicam-fa-dept">
          <SectionHead headline={<span id="bicam-fa-dept">By department</span>} dek="Sorted by the House bill’s amount." />
          <div className="nep-table-wrap">
            <table className="nep-table hgab-fa-table">
              <thead>
                <tr>
                  <th scope="col">Department</th><th scope="col" className="num">Lines</th>
                  {V.map((k) => <th key={k} scope="col" className="num">{V_LABEL[k]}</th>)}
                  <th scope="col" className="num">Bicam vs House</th>
                </tr>
              </thead>
              <tbody>
                {depts.map((d) => (
                  <tr key={d.department}>
                    <td className="name">{d.department}</td>
                    <td className="num">{d.n}</td>
                    {V.map((k) => <td key={k} className="num">{bn(d[k])}</td>)}
                    <td className="num"><Change v={d.bicam - d.house} /></td>
                  </tr>
                ))}
                <tr className="is-total">
                  <td className="name">All</td>
                  <td className="num">{fa.n}</td>
                  {V.map((k) => <td key={k} className="num">{bn(fa[k])}</td>)}
                  <td className="num"><Change v={fa.bicam - fa.house} /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="nep-section hgab-fa-section" aria-labelledby="bicam-fa-all">
          <SectionHead
            headline={<span id="bicam-fa-all">{fa.projects ? `Every line, ${fa.n}` : `The ${all.length} largest changes`}</span>}
            dek="Largest first. Each opens in the Browser with its page in the bicam report."
          />
          <div className="bco-fa-tools">
            <input type="search" className="bco-search" placeholder="Search projects, departments, places" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the foreign-assisted lines" />
            <button type="button" className="bco-btn" onClick={() => downloadCsv(shown)}>Download CSV</button>
          </div>
          {q && (
            <p className="bco-match">
              <b>{shown.length}</b> of {all.length} lines · House bill {bn(shownT.house)} · Senate {bn(shownT.senate)} · Bicam report {bn(shownT.bicam)}
            </p>
          )}
          <div className="nep-table-wrap">
            <table className="nep-table hgab-fa-table">
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  {V.map((k) => <th key={k} scope="col" className="num">{V_LABEL[k]}</th>)}
                  <th scope="col" className="num">Bicam vs House</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td className="name">
                      <Link to={itemPath(p)}>{p.label}</Link>
                      <small className="bco-sub">{deptShort(p.department)}{p.agency && p.agency !== 'Office of the Secretary' ? ` · ${titleCase(p.agency)}` : ''}{p.where ? ` · ${p.where}` : ''}</small>
                    </td>
                    {V.map((k) => <td key={k} className="num">{bn(p[k])}</td>)}
                    <td className="num"><Change v={p.bicam - p.house} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="nep-provenance">
            The lines under each agency’s “Foreign-Assisted Project(s)” heading and DPWH’s foreign-assisted projects, by the report’s
            own headings; the House bill page counts 65 projects from DBM’s list, so its totals differ. Built {r.built_at.slice(0, 10)}.
          </p>
        </section>
        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}
