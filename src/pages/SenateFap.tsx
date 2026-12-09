/**
 * `/senate/2027/foreign-assisted` — Foreign-assisted projects in the Senate's versions: the House bill page's 65
 * loan- and grant-financed projects (`/hgab/2027/foreign-assisted`) with every Senate version as a column, and the
 * unprogrammed "Support to Foreign-Assisted Projects" each version lists project by project (Jason, 2026-12-09:
 * "Let's add the foreign assisted page on the senate as well").
 *
 * The data is `senate/2027/compare/fap.json` (scripts/senate-cr/build_fap.py, contract in src/lib/senate-fap.ts).
 * Every figure in the copy is computed from it, and the copy names versions from the registry, so the third reading
 * shows up as one more column. Versions are compared, never added; neither is a standby added to a programmed amount.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { Caveats, HgabDetails, WhatThisMeans } from '../components/HgabBits';
import { SenateError, SenateHeader, SenateHero, SenateLoading, SenateNotice, SenateReviewBanner } from '../components/SenateBits';
import { dataUrl } from '../lib/data-url';
import { billions, bn, fullPeso } from '../lib/hgab-history-view';
import { titleCase } from '../lib/hgab-explorer';
import { FAP_ROOT, FAP_VOL_IB_PATH, UNPROGRAMMED } from '../lib/hgab-fap';
import { senateExplorerPath, senatePdfUrl, senateRecordPath } from '../lib/senate';
import {
  SENATE_FAP_CSV_NAME, SENATE_FAP_CSV_PATH, SENATE_FAP_TITLE, loadSenateFap,
  type SenateFapData, type SenateFapProject, type SenateFapStandbyItem,
} from '../lib/senate-fap';
import { SENATE_VERSIONS, versionDate, type SenateVersion, type SenateVersionKey } from '../lib/senate-versions';
import '../nep2027.css';
import '../hgab-fap.css';
import '../senate-fap.css';

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');
const signed = (v: number) => (v === 0 ? '0' : `${v > 0 ? '+' : '−'}${bn(Math.abs(v))}`);
const short = (t: string) => t.replace(/\s*\(.*$/, '').replace(/,.*$/, '');
/** A purpose's name as the Senate prints it (capitals) in title case, keeping its acronyms: "(AWSPSA)". */
const nameCase = (t: string) => titleCase(t).replace(/\(([^)]*)\)/g, (m: string, _inner: string, at: number) => {
  const orig = t.slice(at, at + m.length);
  return /^\([A-Z0-9 &-]+\)$/.test(orig) && !orig.includes(' ') ? orig : m;
});

function asOf(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `As of ${d.toLocaleDateString('en-US', { timeZone: 'Asia/Manila', month: 'long', day: 'numeric', year: 'numeric' })}`;
}

/** The project's name as a link: DPWH projects to their Senate record, the rest to their department's lines. */
function ProjectLink({ p }: { p: SenateFapProject }) {
  if (p.dpwh_id) return <Link to={senateRecordPath('dpwh', p.dpwh_id)}>{p.title}</Link>;
  return p.dept_slug ? <Link to={senateExplorerPath(p.dept_slug)}>{p.title}</Link> : <>{p.title}</>;
}

function Change({ v }: { v: number }) {
  if (v === 0) return <span className="hgab-fa-status is-same">same</span>;
  return <span className={v < 0 ? 'hgab-fa-down' : 'hgab-fa-up'}>{signed(v)}</span>;
}

/** The largest changes against the House bill in the newest version: NEP, House bill and every version on one scale. */
function Movers({ projects, versions, cur }: { projects: SenateFapProject[]; versions: readonly SenateVersion[]; cur: SenateVersionKey }) {
  const max = Math.max(...projects.flatMap((p) => [p.nep_php, p.house_php, ...versions.map((v) => p.by[v.key])]));
  const w = (v: number) => `${(v / max) * 72}%`;
  const track = (cls: string, v: number) => (
    <div className="hgab-fa-track"><span className={`hgab-fa-seg ${cls}`} style={{ width: w(v) }} /><span className="hgab-fa-seg-val" style={{ left: w(v) }}>{bn(v)}</span></div>
  );
  return (
    <ol className="hgab-fa-pairs" aria-label="The largest changes against the House bill">
      {projects.map((p) => {
        const d = p.by[cur] - p.house_php;
        return (
          <li key={p.key} className="hgab-fa-pair">
            <div className="hgab-fa-pair-name">
              <ProjectLink p={p} />
              <small>{p.dept_short} · {p.lenders.join(', ')} · <span className="hgab-fa-pair-change">{signed(d)} against the House bill</span></small>
            </div>
            <div className="hgab-fa-tracks" role="img"
              aria-label={`${p.title}: NEP ${bn(p.nep_php)}, House bill ${bn(p.house_php)}, ${versions.map((v) => `${v.short} ${bn(p.by[v.key])}`).join(', ')}`}>
              {track('is-nep', p.nep_php)}
              {track('is-house', p.house_php)}
              {versions.map((v) => <Fragment key={v.key}>{track(`is-${v.key}`, p.by[v.key])}</Fragment>)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** A standby purpose across versions: the same project's purpose in each (by its programmed project, else its name). */
interface StandbyRow {
  key: string;
  dept_short: string;
  title: string;
  project: SenateFapProject | null;
  by: Partial<Record<SenateVersionKey, SenateFapStandbyItem>>;
}

function standbyRows(data: SenateFapData, versions: readonly SenateVersion[]): StandbyRow[] {
  const byTitle = new Map(data.projects.map((p) => [p.title, p]));
  const rows = new Map<string, StandbyRow>();
  for (const v of versions) {
    for (const it of data.unprogrammed.by[v.key].items) {
      const key = it.project ?? `${it.dept}:${it.title}`;
      const row = rows.get(key) ?? {
        key, dept_short: it.dept_short, project: it.project ? byTitle.get(it.project) ?? null : null,
        title: it.project ?? nameCase(it.title), by: {},
      };
      row.by[v.key] = it;
      rows.set(key, row);
    }
  }
  return [...rows.values()];
}

export default function SenateFap() {
  const [data, setData] = useState<SenateFapData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadSenateFap().then((d) => { if (live) setData(d); }).catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);
  const versions = useMemo(() => SENATE_VERSIONS.filter((v) => data?.versions.includes(v.key)), [data]);
  const cur = versions[versions.length - 1];
  const prev = versions.length > 1 ? versions[versions.length - 2] : null;
  const sorted = useMemo(
    () => (data && cur ? [...data.projects].sort((a, b) => (b.by[cur.key] - b.house_php) - (a.by[cur.key] - a.house_php) || b.nep_php - a.nep_php) : []),
    [data, cur],
  );
  const standby = useMemo(() => (data ? standbyRows(data, versions) : []), [data, versions]);

  if (error) return <SenateError message={error} />;
  if (!data || !cur) return <SenateLoading what={SENATE_FAP_TITLE} />;

  const T = data.totals;
  const U = data.unprogrammed;
  const houseCut = T.nep_php - T.house_php;
  const back = (k: SenateVersionKey) => T.by[k] - T.house_php;
  const loanBack = T.loan.by[cur.key] - T.loan.house_php;
  const gopBack = T.gop.by[cur.key] - T.gop.house_php;
  const raised = data.projects.filter((p) => p.by[cur.key] > p.house_php);
  const lowered = data.projects.filter((p) => p.by[cur.key] < p.house_php);
  const aboveNep = data.projects.filter((p) => p.by[cur.key] > p.nep_php);
  const houseCutProjects = data.projects.filter((p) => p.house_php < p.nep_php);
  const movers = [...data.projects]
    .filter((p) => p.by[cur.key] !== p.house_php || (prev && p.by[prev.key] !== p.house_php))
    .sort((a, b) => Math.abs(b.by[cur.key] - b.house_php) - Math.abs(a.by[cur.key] - a.house_php))
    .slice(0, 12);
  const sincePrev = prev
    ? [...data.projects].filter((p) => p.by[cur.key] !== p.by[prev.key]).sort((a, b) => (a.by[cur.key] - a.by[prev.key]) - (b.by[cur.key] - b.by[prev.key]))
    : [];
  const sincePrevNet = prev ? T.by[cur.key] - T.by[prev.key] : 0;
  const listed = U.by[cur.key];
  const noProgram = listed.items.filter((it) => !it.project);
  const standbyDepts = [...data.departments].filter((d) => d.standby[cur.key] > 0).sort((a, b) => b.standby[cur.key] - a.standby[cur.key]);
  const top = (xs: SenateFapProject[], n: number) => xs.slice(0, n).map((p) => short(p.title)).join(', ');
  const versionNames = versions.map((v) => v.name).join(' and ');

  return (
    <>
      <SenateHeader crumb={SENATE_FAP_TITLE} />
      <SenateHero
        compact
        crumb={SENATE_FAP_TITLE}
        title={<>Foreign-assisted projects: {billions(T.by[cur.key])} in the Senate’s {cur.short.toLowerCase()}, {billions(back(cur.key))} more than the House bill</>}
        dek={
          <>
            The House bill cut these {T.projects} loan- and grant-financed projects from {billions(T.nep_php)} in the NEP to {billions(T.house_php)}.{' '}
            {versions.map((v, i) => (
              <span key={v.key}>
                {i === 0 ? `${v.name[0].toUpperCase()}${v.name.slice(1)} put ${billions(back(v.key))} back` : `; ${v.name} keeps ${billions(back(v.key))}`}
              </span>
            ))}
            , {pct(back(cur.key), houseCut)} of what the House cut.
          </>
        }
        note={
          <>
            The Senate also takes out the House bill’s {billions(U.house_lump_php)} standby for these projects in the unprogrammed appropriations, one
            amount with no list, and puts in {billions(listed.listed_php)} listed project by project.
          </>
        }
      />
      <main className="nep-main hgab-fa-main">
        <SenateReviewBanner compact />
        <p className="hgab-fa-asof">
          {asOf(data.built_at)} · {versions.map((v) => `${v.label} (${versionDate(v)})`).join(', ')} against House Bill 10858 and the FY2027 NEP.{' '}
          <Link to={FAP_ROOT}>The House bill against the NEP, and every budget since FY2021 →</Link>
        </p>

        <ul className="hgab-fa-tiles senate-fa-tiles" aria-label="Key figures">
          <li className="hgab-fa-tile"><b>{bn(T.nep_php)}</b><span>NEP, {T.projects} projects</span><small>what DBM proposed</small></li>
          <li className="hgab-fa-tile"><b>{bn(T.house_php)}</b><span>House bill</span><small>{signed(-houseCut)} against the NEP</small></li>
          {versions.map((v) => (
            <li key={v.key} className="hgab-fa-tile"><b>{bn(T.by[v.key])}</b><span>Senate {v.short.toLowerCase()}</span><small>{signed(back(v.key))} against the House bill · {T.changed[v.key]} projects changed</small></li>
          ))}
          <li className="hgab-fa-tile"><b>{bn(listed.listed_php)}</b><span>Unprogrammed standby, {cur.short.toLowerCase()}</span><small>{listed.items.length} projects listed · House bill {bn(U.house_lump_php)}, no list</small></li>
        </ul>

        <section className="nep-section hgab-fa-section" aria-labelledby="senate-fa-top">
          <SectionHead
            headline={<span id="senate-fa-top">The largest changes: {top(movers, 4)}</span>}
            dek={
              `The ${movers.length} projects the Senate changed the most against the House bill, on one scale. The ${cur.short.toLowerCase()} raises ${raised.length} ` +
              `projects and lowers ${lowered.length}; ${aboveNep.length} end above what the NEP proposed.`
            }
          />
          <ul className="hgab-fa-key" aria-hidden="true">
            <li><i className="is-nep" />NEP</li>
            <li><i className="is-house" />House bill</li>
            {versions.map((v) => <li key={v.key}><i className={`is-${v.key}`} />{v.label}</li>)}
          </ul>
          <Movers projects={movers} versions={versions} cur={cur.key} />
          <WhatThisMeans>
            These are signed loans. More programmed budget lets a project draw more of its loan this year; it does not change the loan. The House
            cut {houseCutProjects.length} of the {T.projects} projects; whether a version’s amount is enough for the year’s drawdown is DBM’s and the
            implementing agency’s figure, not in the bill.
          </WhatThisMeans>
        </section>

        {prev && sincePrev.length > 0 && (
          <section className="nep-section hgab-fa-section" aria-labelledby="senate-fa-since">
            <SectionHead
              headline={<span id="senate-fa-since">From {prev.name} to {cur.name}: {sincePrev.length} projects changed, {signed(sincePrevNet)} in all</span>}
              dek={`Every project whose amount differs between the two versions, the largest cut first. ${top(sincePrev.filter((p) => p.by[cur.key] < p.by[prev.key]), 3)} lost the most; ${top([...sincePrev].reverse().filter((p) => p.by[cur.key] > p.by[prev.key]), 2)} gained the most.`}
            />
            <div className="nep-table-wrap">
              <table className="nep-table hgab-fa-table">
                <thead>
                  <tr>
                    <th scope="col">Dept.</th>
                    <th scope="col">Project</th>
                    <th scope="col" className="num">House bill</th>
                    <th scope="col" className="num">{prev.short}</th>
                    <th scope="col" className="num">{cur.short}</th>
                    <th scope="col" className="num">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {sincePrev.map((p) => (
                    <tr key={p.key}>
                      <td><abbr title={p.department}>{p.dept_short}</abbr></td>
                      <td className="name"><ProjectLink p={p} /></td>
                      <td className="num">{bn(p.house_php)}</td>
                      <td className="num">{bn(p.by[prev.key])}</td>
                      <td className="num">{bn(p.by[cur.key])}</td>
                      <td className="num"><Change v={p.by[cur.key] - p.by[prev.key]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="nep-section hgab-fa-section" aria-labelledby="senate-fa-dept">
          <SectionHead
            headline={<span id="senate-fa-dept">By department: {data.departments.filter((d) => d.by[cur.key] !== d.house_php).length} of {data.departments.filter((d) => d.projects).length} changed in the {cur.short.toLowerCase()}</span>}
            dek="The departments and funds that carry a foreign-assisted line, by NEP amount. The standby is the version’s unprogrammed purpose for the department’s projects; it is not added to the programmed amount."
          />
          <div className="nep-table-wrap">
            <table className="nep-table hgab-fa-table">
              <thead>
                <tr>
                  <th scope="col">Department</th>
                  <th scope="col" className="num">Projects</th>
                  <th scope="col" className="num">NEP</th>
                  <th scope="col" className="num">House bill</th>
                  {versions.map((v) => <th key={v.key} scope="col" className="num">{v.short}</th>)}
                  <th scope="col" className="num">{cur.short} vs House</th>
                  <th scope="col" className="num">Standby, {cur.short}</th>
                </tr>
              </thead>
              <tbody>
                {data.departments.map((d) => (
                  <tr key={d.department}>
                    <td className="name">
                      {d.dept_slug ? <Link to={senateExplorerPath(d.dept_slug)}>{d.department}</Link> : d.department}
                      {d.projects === 0 && <small>No programmed foreign-assisted line; a standby only</small>}
                    </td>
                    <td className="num">{d.projects || '—'}</td>
                    <td className="num">{d.projects ? bn(d.nep_php) : '—'}</td>
                    <td className="num">{d.projects ? bn(d.house_php) : '—'}</td>
                    {versions.map((v) => <td key={v.key} className="num">{d.projects ? bn(d.by[v.key]) : '—'}</td>)}
                    <td className="num">{d.projects ? <Change v={d.by[cur.key] - d.house_php} /> : '—'}</td>
                    <td className="num">{d.standby[cur.key] ? bn(d.standby[cur.key]) : '—'}</td>
                  </tr>
                ))}
                <tr className="is-total">
                  <td>All</td>
                  <td className="num">{T.projects}</td>
                  <td className="num">{bn(T.nep_php)}</td>
                  <td className="num">{bn(T.house_php)}</td>
                  {versions.map((v) => <td key={v.key} className="num">{bn(T.by[v.key])}</td>)}
                  <td className="num"><Change v={back(cur.key)} /></td>
                  <td className="num">{bn(listed.listed_php)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="nep-section hgab-fa-section" aria-labelledby="senate-fa-loan">
          <SectionHead
            headline={<span id="senate-fa-loan">{pct(loanBack, back(cur.key))} of what the {cur.short.toLowerCase()} puts back is loan proceeds</span>}
            dek="Each foreign-assisted line has two parts: what the lender pays, and the government’s counterpart share. The bill sets both."
          />
          <div className="nep-table-wrap">
            <table className="nep-table hgab-fa-table">
              <thead>
                <tr>
                  <th scope="col">Part</th>
                  <th scope="col" className="num">NEP</th>
                  <th scope="col" className="num">House bill</th>
                  {versions.map((v) => <th key={v.key} scope="col" className="num">{v.short}</th>)}
                  <th scope="col" className="num">{cur.short} vs House</th>
                </tr>
              </thead>
              <tbody>
                {([['Loan and grant proceeds', T.loan], ['Government counterpart', T.gop]] as const).map(([label, part]) => (
                  <tr key={label}>
                    <td className="name">{label}</td>
                    <td className="num">{bn(part.nep_php)}</td>
                    <td className="num">{bn(part.house_php)}</td>
                    {versions.map((v) => <td key={v.key} className="num">{bn(part.by[v.key])}</td>)}
                    <td className="num"><Change v={part.by[cur.key] - part.house_php} /></td>
                  </tr>
                ))}
                <tr className="is-total">
                  <td>All</td>
                  <td className="num">{bn(T.nep_php)}</td>
                  <td className="num">{bn(T.house_php)}</td>
                  {versions.map((v) => <td key={v.key} className="num">{bn(T.by[v.key])}</td>)}
                  <td className="num"><Change v={back(cur.key)} /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <WhatThisMeans>
            Loan proceeds can only pay for the project they finance, so raising them takes no budget from other lines; it lets the project borrow more
            this year. The counterpart is the Treasury’s own share, {signed(gopBack)} in the {cur.short.toLowerCase()} against the House bill: the part
            that competes with everything else in the budget.
          </WhatThisMeans>
        </section>

        <section className="nep-section hgab-fa-section" aria-labelledby="senate-fa-ua">
          <SectionHead
            headline={
              <span id="senate-fa-ua">
                Standby: the House bill’s {billions(U.house_lump_php)} lump becomes {billions(listed.listed_php)}, listed for {listed.items.length} projects
              </span>
            }
            dek="“Support to Foreign-Assisted Projects” is a purpose of the unprogrammed appropriations, released only against approved loans. It is standby cover, not programmed budget: compare it with a project’s amount, never add the two."
          />
          <div className="hgab-fa-cols">
            <div className="hgab-fa-card">
              <h3>House bill: {bn(U.house_lump_php)}, one amount</h3>
              <p>
                The House kept the NEP’s purpose “3. Support to Foreign-Assisted Projects” at {fullPeso(U.house_lump_php)}, with no list of projects
                (Volume I-B, <a href={`${dataUrl(FAP_VOL_IB_PATH)}#page=${UNPROGRAMMED.vol_ib_page}`} target="_blank" rel="noopener noreferrer">page {UNPROGRAMMED.vol_ib_page}</a>).
              </p>
            </div>
            <div className="hgab-fa-card">
              <h3>Senate: {versions.map((v) => `${bn(U.by[v.key].listed_php)} in the ${v.short.toLowerCase()}`).join(', ')}</h3>
              <p>
                {versionNames[0].toUpperCase()}{versionNames.slice(1)} take out the House bill’s purpose and put in “1. Support to Foreign-Assisted
                Projects”, one lettered line per project:{' '}
                {versions.map((v, i) => {
                  const u = U.by[v.key];
                  const first = u.items[0];
                  return (
                    <span key={v.key}>
                      {i > 0 ? '; ' : ''}{u.items.length} in the {v.short.toLowerCase()} (Annex A,{' '}
                      <a href={senatePdfUrl(`senate-${v.key}-annex-a`, first?.page)} target="_blank" rel="noopener noreferrer">from page {first?.page}</a>
                      {u.printed_total_php == null ? ', with no total printed for the purpose' : `, total ${fullPeso(u.printed_total_php)}`})
                    </span>
                  );
                })}.
              </p>
              <p>
                By department in the {cur.short.toLowerCase()}: {standbyDepts.slice(0, 5).map((d, i) => <span key={d.department}>{i > 0 ? '; ' : ''}{d.dept_short} <b>{bn(d.standby[cur.key])}</b></span>)}
                {noProgram.length > 0 && <>. {noProgram.length} purposes have no programmed line in the bill: {noProgram.map((it) => `${it.dept}’s ${nameCase(it.title).replace(/,.*$/, '')}`).join(' and ')}</>}.
              </p>
            </div>
          </div>
          <div className="nep-table-wrap">
            <table className="nep-table hgab-fa-table">
              <thead>
                <tr>
                  <th scope="col">Dept.</th>
                  <th scope="col">Project</th>
                  {versions.map((v) => <th key={v.key} scope="col" className="num">Standby, {v.short}</th>)}
                  <th scope="col" className="num">Programmed, {cur.short}</th>
                </tr>
              </thead>
              <tbody>
                {standby.map((r) => (
                  <tr key={r.key}>
                    <td>{r.dept_short}</td>
                    <td className="name">
                      {r.project ? <ProjectLink p={r.project} /> : r.title}
                      {!r.project && <small>No programmed line in the bill</small>}
                    </td>
                    {versions.map((v) => {
                      const it = r.by[v.key];
                      return (
                        <td key={v.key} className="num">
                          {it ? (
                            <a href={senatePdfUrl(`senate-${v.key}-annex-a`, it.page)} target="_blank" rel="noopener noreferrer"
                              title={`${v.label}, Annex A page ${it.page}, line ${it.letter}`}>{bn(it.php)}</a>
                          ) : '—'}
                        </td>
                      );
                    })}
                    <td className="num">{r.project ? bn(r.project.by[cur.key]) : '—'}</td>
                  </tr>
                ))}
                <tr className="is-total">
                  <td />
                  <td>All</td>
                  {versions.map((v) => <td key={v.key} className="num">{bn(U.by[v.key].listed_php)}</td>)}
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="nep-section hgab-fa-section" aria-labelledby="senate-fa-all">
          <SectionHead
            headline={<span id="senate-fa-all">Every project: {T.projects} lines, {T.changed[cur.key]} changed in the {cur.short.toLowerCase()}</span>}
            dek="Most put back first. A project is one activity line of the bill, with every loan it names; DPWH projects open their Senate record, the rest their department’s lines."
            right={<a className="hgab-cta" href={dataUrl(SENATE_FAP_CSV_PATH)} download={SENATE_FAP_CSV_NAME}>Download CSV</a>}
          />
          <div className="nep-table-wrap">
            <table className="nep-table hgab-fa-table">
              <thead>
                <tr>
                  <th scope="col">Dept.</th>
                  <th scope="col">Project</th>
                  <th scope="col">Lender</th>
                  <th scope="col" className="num">NEP</th>
                  <th scope="col" className="num">House bill</th>
                  {versions.map((v) => <th key={v.key} scope="col" className="num">{v.short}</th>)}
                  <th scope="col" className="num">{cur.short} vs House</th>
                  <th scope="col" className="num">Standby, {cur.short}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((p) => (
                  <tr key={p.key}>
                    <td><abbr title={p.department}>{p.dept_short}</abbr></td>
                    <td className="name"><ProjectLink p={p} /><small>{p.agency !== p.department ? p.agency : ''}</small></td>
                    <td>{p.lenders.join(', ')}</td>
                    <td className="num">{p.nep_php ? bn(p.nep_php) : '—'}</td>
                    <td className="num">{p.house_php ? bn(p.house_php) : '—'}</td>
                    {versions.map((v) => <td key={v.key} className="num">{p.by[v.key] ? bn(p.by[v.key]) : '—'}</td>)}
                    <td className="num"><Change v={p.by[cur.key] - p.house_php} /></td>
                    <td className="num">{p.standby[cur.key] ? bn(p.standby[cur.key]) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Caveats
            items={[
              'Amounts are new appropriations for the year, not spending. The NEP, the House bill and each Senate version are versions of the same budget: compared, never added.',
              'A standby (unprogrammed) amount is released only against approved loans; it is shown beside the programmed amount, never added to it.',
              'A project’s Senate amount is the sum of its lines as each version amends them; a line a version does not amend keeps the House bill’s amount.',
              'The bicameral conference settles the final text after the Senate’s third reading.',
            ]}
          />
          <HgabDetails>
            <p>
              The projects are the House bill page’s: every activity House Bill 10858 lists under “Foreign-Assisted Project(s)”, with its loan-proceeds and
              GOP-counterpart rows (the line-by-line dataset). For each Senate version, a row’s amount is the version’s amendment to it in Annex A, or the
              House bill’s when the version does not amend it. DPWH’s rows add up, in every version, to its foreign-assisted projects on the Senate DPWH pages.
            </p>
            <p>
              The unprogrammed purposes are the version’s Annex A pages on Unprogrammed Appropriations. Each lettered line is matched to its programmed project
              in the same department (BFAR is the Department of Agriculture’s; TESDA the Department of Labor and Employment’s) by its loan number, and by its
              “Output” where two projects share one loan; else by a near-identical name.
            </p>
            <p>Checks run when the file was built (the build stops if one fails):</p>
            <ul className="hgab-fa-codes">
              {data.checks.map((c) => <li key={c}>{c}</li>)}
            </ul>
            <p>Sources:</p>
            <ul className="hgab-fa-codes">
              {versions.map((v) => (
                <li key={v.key}>
                  {data.sources[v.key]}: <a href={senatePdfUrl(`senate-${v.key}-annex-a`)} target="_blank" rel="noopener noreferrer">Annex A</a>
                </li>
              ))}
              <li>House Bill 10858 and the FY2027 NEP, as on <Link to={FAP_ROOT}>the House bill page</Link></li>
            </ul>
          </HgabDetails>
        </section>

        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}
