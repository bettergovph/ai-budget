/**
 * `/senate/2027/explorer`: "Line by line" for the Senate — every department and fund, its House bill total and each
 * Senate version's (their General Summaries; Jason, 2026-12-09: "we will add a 2nd reading column in the table
 * views"), and how many of its lines the newest version changes (its Annex A). Each row opens the department's page.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { KpiStrip } from '../components/Nep2027Bits';
import {
  SenateError, SenateHeader, SenateHero, SenateLoading, SenateNotice, SenateReviewBanner, SignedChange,
} from '../components/SenateBits';
import * as fmt from '../lib/format';
import { pageMeta } from '../lib/seo';
import { titleCase } from '../lib/hgab-explorer';
import { SENATE_EXPLORER_ROOT, loadSenateDepartments, senateExplorerPath, senatePdfUrl, type SenateDepartments, type SenateDept } from '../lib/senate';
import { SENATE_CURRENT, SENATE_PREVIOUS } from '../lib/senate-versions';
import '../nep2027.css';
import '../hgab-explorer.css';

type Sort = 'order' | 'nep' | 'house' | 'prev' | 'senate' | 'net' | 'vsnep' | 'rows';

export default function SenateExplorer() {
  const [d, setD] = useState<SenateDepartments | null>(null);
  const [prev, setPrev] = useState<SenateDepartments | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('net');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  useEffect(() => {
    document.title = pageMeta(SENATE_EXPLORER_ROOT).title;
    loadSenateDepartments().then(setD).catch((e) => setErr(String(e?.message || e)));
    if (SENATE_PREVIOUS) loadSenateDepartments(SENATE_PREVIOUS.key).then(setPrev).catch(() => { /* the column is optional */ });
  }, []);
  // The previous Senate version's department, by name (its General Summary prints the same names).
  const prevOf = useMemo(() => new Map((prev?.departments ?? []).map((x) => [x.name, x])), [prev]);

  const rows = useMemo(() => {
    if (!d) return [];
    const needle = q.trim().toLowerCase();
    let r = d.departments.filter((x) => x.roman);
    if (needle) r = r.filter((x) => x.name.toLowerCase().includes(needle));
    // A department changes when any Senate version changes it.
    if (changedOnly) r = r.filter((x) => x.increase || x.decrease || prevOf.get(x.name)?.increase || prevOf.get(x.name)?.decrease);
    if (sort === 'order') return r;
    const val = (x: SenateDept) => (sort === 'nep' ? x.nep : sort === 'house' ? x.house : sort === 'prev' ? prevOf.get(x.name)?.senate : sort === 'senate' ? x.senate : sort === 'rows' ? x.changed_rows : sort === 'vsnep' ? (x.nep != null && x.senate != null ? x.senate - x.nep : 0) : x.net) ?? 0;
    const m = dir === 'asc' ? 1 : -1;
    return [...r].sort((a, b) => (val(a) - val(b)) * m);
  }, [d, q, changedOnly, sort, dir, prevOf]);

  if (err) return <SenateError message={err} />;
  if (!d) return <SenateLoading what="the Senate by department" />;
  const t = d.totals['DEPARTMENTS'];
  // Departments only (I to XXXV), like the House bill and Senate figures beside it; the special purpose funds start at XXXVI.
  const SPF = new Set(['XXXVI', 'XXXVII', 'XXXVIII', 'XXXIX', 'XL', 'XLI', 'XLII', 'XLIII']);
  const nepDepts = d.departments.filter((x) => x.roman && !SPF.has(x.roman)).reduce((a, x) => a + (x.nep ?? 0), 0);
  const all = d.departments.filter((x) => x.roman);
  const changed = all.filter((x) => x.increase || x.decrease).length;

  function head(key: Sort, text: string, cls = '') {
    const active = sort === key;
    return (
      <th className={`${cls} ${active ? 'nep-th-active' : ''}`.trim()}>
        <button type="button" onClick={() => {
          if (active && key !== 'order') setDir(dir === 'asc' ? 'desc' : 'asc');
          else { setSort(key); setDir(key === 'net' || key === 'vsnep' ? 'asc' : 'desc'); }
        }}>
          {text}<span className="nep-sort-caret">{active && key !== 'order' ? (dir === 'asc' ? '▲' : '▼') : ''}</span>
        </button>
      </th>
    );
  }

  return (
    <>
      <SenateHeader crumb="Line by line" />
      <SenateHero
        compact
        crumb="Line by line"
        title={`${changed} of ${all.length} departments and funds change in the Senate's ${SENATE_CURRENT.short.toLowerCase()}`}
        dek={`Each department's House bill total beside each Senate version's${SENATE_PREVIOUS ? ` (the ${SENATE_PREVIOUS.short.toLowerCase()}, then the ${SENATE_CURRENT.short.toLowerCase()})` : ''}. Open one to see the lines the Senate changes, and every line of the House bill with its Senate amounts.`}
      />
      <main className="nep-main hgab-ex-main">
        <SenateReviewBanner />
        <KpiStrip
          items={[
            { label: 'Departments, NEP', value: fmt.shortPhp(nepDepts, 'T') },
            { label: 'Departments, House bill', value: fmt.shortPhp(t.house ?? 0, 'T') },
            { label: `Departments, ${SENATE_CURRENT.short}`, value: fmt.shortPhp(t.senate ?? 0, 'T'), sub: `${fmt.shortPhp(t.net ?? 0, 'B')} vs the House bill` },
            { label: 'Senate raised · cut', value: `+${fmt.shortPhp(t.increase ?? 0, 'B')} · −${fmt.shortPhp(Math.abs(t.decrease ?? 0), 'B')}`, sub: 'in departments, by the Senate' },
          ]}
        />
        <section className="nep-section">
          <SectionHead
            eyebrow="By department"
            headline="NEP, House bill and the Senate's versions"
            right={
              <label className="nep-toggle">
                <input type="checkbox" checked={changedOnly} onChange={(e) => setChangedOnly(e.target.checked)} /> Only those that change
              </label>
            }
          />
          <div className="nep-table-toolbar">
            <input className="text-input nep-filter" type="search" placeholder="Filter departments…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter departments" />
            <span className="nep-table-count">{rows.length} of {all.length}</span>
          </div>
          <div className="nep-table-wrap">
            <table className="nep-table">
              <thead>
                <tr>
                  {head('order', 'Department or fund', 'nep-th-name')}
                  {head('nep', 'NEP', 'num')}
                  {head('house', 'House bill', 'num')}
                  {SENATE_PREVIOUS && head('prev', SENATE_PREVIOUS.short, 'num')}
                  {head('senate', SENATE_CURRENT.short, 'num')}
                  {head('net', 'vs House bill', 'num')}
                  {head('vsnep', 'vs NEP', 'num')}
                  {head('rows', 'Lines changed', 'num')}
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.name}>
                    <td className="nep-td-name">
                      {x.id ? <Link to={senateExplorerPath(x.id)}>{titleCase(x.name)}</Link> : titleCase(x.name)}
                      {x.agencies.length > 1 && <span className="hgab-ex-sub">{x.agencies.length} agencies</span>}
                    </td>
                    <td className="num nep-td-base">{x.nep != null ? fmt.shortPhp(x.nep) : '—'}</td>
                    <td className="num nep-td-base">{fmt.shortPhp(x.house ?? 0)}</td>
                    {SENATE_PREVIOUS && <td className="num nep-td-base">{prevOf.get(x.name)?.senate != null ? fmt.shortPhp(prevOf.get(x.name)!.senate!) : '—'}</td>}
                    <td className="num nep-td-amt">{fmt.shortPhp(x.senate ?? 0)}</td>
                    <td className="num"><SignedChange v={x.net} base={x.house} /></td>
                    <td className="num"><SignedChange v={x.nep != null && x.senate != null ? x.senate - x.nep : null} base={x.nep} /></td>
                    <td className="num">{x.changed_rows ? x.changed_rows.toLocaleString() : <span className="hgab-ex-none">none</span>}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={SENATE_PREVIOUS ? 8 : 7} className="nep-empty">No department matches that filter.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="nep-provenance">
            From each version's <a href={senatePdfUrl(`senate-${SENATE_CURRENT.key}-general-summary`)} target="_blank" rel="noreferrer">General Summary</a> (in
            thousand pesos, shown here in pesos) and <a href={senatePdfUrl(`senate-${SENATE_CURRENT.key}-annex-a`)} target="_blank" rel="noreferrer">Annex A</a>,
            the line-by-line amendments; NEP from the House bill line-by-line pages. "vs House bill" and "vs NEP" are the Senate's{' '}
            {SENATE_CURRENT.short.toLowerCase()} minus each, with the percent. "Lines changed" counts its Annex A's rows for the department.
          </p>
        </section>
        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}
