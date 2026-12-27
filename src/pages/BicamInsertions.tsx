/**
 * `/bicam/2027/insertions` — Insertions in the bicam: every project and item the bicameral conference committee report
 * funds that neither the NEP, the House bill nor the Senate's version has. Jason, 2026-12-27: "Add an overview summary of
 * all insertions. Create a dedicated bicam insertions page not just for DPWH but all the other annexes as well (just add
 * tabs to separate them). Put the link after foreign-assisted projects".
 *
 * An overview of all of them (by list, by region, the largest, and the two labels counted apart: projects restored from
 * the NEP, and the program pages' "New" amounts), then a tab per project list (DPWH, farm-to-market roads, NIA, HFEP) and
 * one for every other budget item, each with its groups and its project list. The tab is `?view=`.
 *
 * Data: `bicam/2027/insertions.json` (scripts/bicam/build_insertions.py, contract in src/lib/bicam-insertions.ts).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { HgabDetails } from '../components/HgabBits';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice } from '../components/BicamBits';
import { dataUrl } from '../lib/data-url';
import { pageMeta } from '../lib/seo';
import { pdfHref } from '../lib/bicam';
import { BICAM_PROGRAM_NAME } from '../lib/bicam-section';
import { bicamItemPath, bicamProgramList } from '../lib/bicam-programs';
import {
  BICAM_INSERTIONS_CSV_NAME, BICAM_INSERTIONS_CSV_PATH, BICAM_INSERTIONS_ROOT, BICAM_INSERTIONS_TITLE, INSERTION_GROUP_LABEL, INSERTION_TABS,
  INSERTION_TAB_LABEL, loadBicamInsertions,
  type BicamInsertions as Data, type InsertionRow, type InsertionTab, type InsertionTabSummary, type NamedTally,
} from '../lib/bicam-insertions';
import '../nep2027.css';
import '../hgab-fap.css';
import '../bicam-section.css';
import '../bicam-insertions.css';

const B = (n: number, d = 2) => `₱${(n / 1e9).toLocaleString('en-PH', { minimumFractionDigits: d, maximumFractionDigits: d })}B`;
const M = (n: number) => `₱${(n / 1e6).toLocaleString('en-PH', { maximumFractionDigits: n < 1e7 ? 3 : 1 })}M`;
const amt = (n: number) => (n >= 1e9 ? B(n) : M(n));
const full = (n: number) => `₱${n.toLocaleString('en-PH')}`;
const count = (n: number) => n.toLocaleString('en-PH');
const pct = (part: number, whole: number) => `${((part / whole) * 100).toLocaleString('en-PH', { maximumFractionDigits: part / whole < 0.01 ? 2 : 1 })}%`;
const things = (k: InsertionTab, n: number) => `${count(n)} ${k === 'other' ? 'item' : k === 'hfep' ? 'facilit' : 'project'}${k === 'hfep' ? (n === 1 ? 'y' : 'ies') : n === 1 ? '' : 's'}`;
/** What a row's list is called in a sentence. */
const LIST_NAME: Record<InsertionTab, string> = { ...BICAM_PROGRAM_NAME, other: 'Other budget items' };
type View = 'overview' | InsertionTab;

const field = (r: InsertionRow) => ({
  id: r[0], tab: r[1], title: r[2], region: r[3], office: r[4], line: r[5], dept: r[6], agency: r[7], bicam: r[8], doc: r[9], page: r[10], exp: r[11],
});
type Row = ReturnType<typeof field>;

/** Where a row is, in a line: its office (a DEO, a school division, a campus) or agency, and its region. */
function where(r: Row, names: Data['dept_names']): string {
  if (r.tab === 'other') {
    const agency = r.agency && r.agency !== 'Office of the Secretary' ? r.agency : null;
    return [names[r.dept]?.replace(/^Department of (the )?/, ''), agency, r.office, r.region !== 'Central Office' ? r.region : null].filter(Boolean).join(' · ');
  }
  return [r.office, r.region].filter(Boolean).join(' · ');
}

function PageLink({ r }: { r: Row }) {
  return (
    <a className="bci-page" href={pdfHref(r.doc, r.page)} target="_blank" rel="noopener noreferrer" title={`The bicam report, PDF page ${r.page}`}>
      p.{r.page}
    </a>
  );
}

/** A bar in a table cell: this row's share of the largest. */
function Bar({ v, max }: { v: number; max: number }) {
  return <span className="bci-bar" aria-hidden="true"><i style={{ width: `${Math.max(1.5, (v / max) * 100)}%` }} /></span>;
}

/** A list's row in the overview's "By list" table. */
function ListRow({ t, max, go }: { t: InsertionTabSummary; max: number; go: (v: View) => void }) {
  return (
    <tr>
      <td className="name"><button type="button" className="bci-linkbtn" onClick={() => go(t.key)}>{LIST_NAME[t.key]}</button></td>
      <td className="num" data-label="Projects">{count(t.n)}</td>
      <td className="num" data-label="Amount" title={full(t.bicam)}>{B(t.bicam, 3)}</td>
      <td className="bci-bar-td" data-label=""><Bar v={t.bicam} max={max} /></td>
      <td className="num" data-label="Share of the list">{t.of ? `${pct(t.bicam, t.of.bicam)} of ${B(t.of.bicam)}` : '—'}</td>
    </tr>
  );
}

function Overview({ d, rows, go }: { d: Data; rows: Row[]; go: (v: View) => void }) {
  const tab = (k: InsertionTab) => d.tabs.find((t) => t.key === k)!;
  const lists = INSERTION_TABS.filter((k) => k !== 'other').map(tab);
  const other = tab('other');
  const max = Math.max(...d.tabs.map((t) => t.bicam));
  const largest = rows.slice().sort((a, b) => b.bicam - a.bicam).slice(0, 15);
  const nb = d.not_counted.put_back_nep;
  const na = d.not_counted.new_amount;
  const dpwh = tab('dpwh');
  const central = dpwh.groups.find((g) => g.name === 'Central Office');
  const regionMax = Math.max(...d.regions.map((r) => r.bicam));
  return (
    <div role="tabpanel" aria-label="Overview">
      <ul className="hgab-fa-tiles bco-fa-tiles" aria-label="Key figures">
        <li className="hgab-fa-tile"><b>{count(d.total.n)}</b><span>Projects and items only in the bicam report</span><small>{B(d.total.bicam)} in all</small></li>
        <li className="hgab-fa-tile"><b>{count(d.lists.n)}</b><span>In the four project lists</span><small>{B(d.lists.bicam)}: DPWH, farm-to-market roads, NIA, HFEP</small></li>
        <li className="hgab-fa-tile"><b>{count(dpwh.n)}</b><span>DPWH projects</span><small>{B(dpwh.bicam)}{dpwh.of ? `, ${pct(dpwh.bicam, dpwh.of.bicam)} of DPWH’s ${B(dpwh.of.bicam)}` : ''}</small></li>
        <li className="hgab-fa-tile"><b>{count(other.n)}</b><span>Other budget items</span><small>{B(other.bicam)} in {other.groups.length} departments</small></li>
      </ul>

      <section className="nep-section bci-section" aria-labelledby="bci-lists">
        <SectionHead
          headline={<span id="bci-lists">By list</span>}
          dek={<>
            Each project list’s insertions and their share of that list’s budget in the report.
            {central && <> {count(central.n)} of the DPWH projects ({B(central.bicam)}, {pct(central.bicam, dpwh.bicam)} of the DPWH amount) are under the Central Office, not a district office.</>}
          </>}
        />
        <div className="nep-table-wrap">
          <table className="nep-table bci-table bci-lists">
            <thead>
              <tr>
                <th scope="col">List</th>
                <th scope="col" className="num">Projects</th>
                <th scope="col" className="num">Amount</th>
                <th scope="col"><span className="visually-hidden">Bar</span></th>
                <th scope="col" className="num">Share of the list in the report</th>
              </tr>
            </thead>
            <tbody>
              {lists.map((t) => <ListRow key={t.key} t={t} max={max} go={go} />)}
              <tr className="is-total">
                <td className="name">The four project lists</td>
                <td className="num" data-label="Projects">{count(d.lists.n)}</td>
                <td className="num" data-label="Amount" title={full(d.lists.bicam)}>{B(d.lists.bicam, 3)}</td>
                <td />
                <td />
              </tr>
              <ListRow t={other} max={max} go={go} />
              <tr className="is-total">
                <td className="name">All</td>
                <td className="num" data-label="Items">{count(d.total.n)}</td>
                <td className="num" data-label="Amount" title={full(d.total.bicam)}>{B(d.total.bicam, 3)}</td>
                <td />
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="nep-section bci-section" aria-labelledby="bci-regions">
        <SectionHead headline={<span id="bci-regions">By region</span>} dek="Where the report places them. “Central Office” is budget the report gives the department’s central office, not a region." />
        <div className="nep-table-wrap">
          <table className="nep-table bci-table bci-regions">
            <thead>
              <tr>
                <th scope="col">Region</th>
                {INSERTION_TABS.map((k) => <th key={k} scope="col" className="num">{INSERTION_TAB_LABEL[k]}</th>)}
                <th scope="col" className="num">All</th>
                <th scope="col"><span className="visually-hidden">Bar</span></th>
              </tr>
            </thead>
            <tbody>
              {d.regions.map((r) => (
                <tr key={r.name}>
                  <td className="name">{r.name}</td>
                  {INSERTION_TABS.map((k) => {
                    const c = r.tabs[k];
                    return <td key={k} className="num" data-label={INSERTION_TAB_LABEL[k]}>{c ? <>{count(c.n)}<small className="bci-cell-amt">{amt(c.bicam)}</small></> : <span className="bci-none">—</span>}</td>;
                  })}
                  <td className="num" data-label="All"><b>{count(r.n)}</b><small className="bci-cell-amt">{amt(r.bicam)}</small></td>
                  <td className="bci-bar-td"><Bar v={r.bicam} max={regionMax} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="nep-section bci-section" aria-labelledby="bci-largest">
        <SectionHead headline={<span id="bci-largest">The {largest.length} largest</span>} dek="From every list. Each opens in the Browser; each page number opens the report at that page." />
        <RowsTable rows={largest} d={d} showList />
      </section>

      <section className="nep-section bci-section" aria-labelledby="bci-apart">
        <SectionHead headline={<span id="bci-apart">Not counted here</span>} dek="Two labels on the program pages that are easy to read as insertions." />
        <div className="bci-apart">
          <div>
            <h3>Restored from the NEP: {count(nb.n)} projects, {B(nb.bicam)}</h3>
            <p>
              The NEP had them, the House bill and the Senate’s version didn’t, and the report funds them again
              ({INSERTION_TABS.filter((k) => k !== 'other' && nb.tabs[k as keyof typeof nb.tabs]?.n).map((k) => `${INSERTION_TAB_LABEL[k]} ${nb.tabs[k as keyof typeof nb.tabs].n}`).join(', ')}).
              Neither chamber’s version had them; the President’s proposal did.{' '}
              <Link to={bicamProgramList('dpwh', 'mv', 'put_back_nep')}>The DPWH ones</Link>
            </p>
          </div>
          <div>
            <h3>New amount: {count(na.tabs.dpwh.n)} DPWH projects</h3>
            <p>
              Both chambers had these projects. The report gives them an amount neither chamber had: {count(na.tabs.dpwh.below)} below both
              chambers’ figures and {count(na.tabs.dpwh.above)} above both, {B(na.tabs.dpwh.bicam)} in the report against {B(na.tabs.dpwh.senate)} in
              the Senate’s version. They are changed amounts, not insertions. The DPWH projects page labels them “New”.
              {na.tabs.hfep.n + na.tabs.fmr.n > 0 && <> Farm-to-market roads have {na.tabs.fmr.n} and HFEP {na.tabs.hfep.n}.</>}{' '}
              <Link to={bicamProgramList('dpwh', 'mv', 'new_amount')}>See them</Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function RowsTable({ rows, d, showList = false, start = 0 }: { rows: Row[]; d: Data; showList?: boolean; start?: number }) {
  const showLine = rows.some((r) => r.line);
  return (
    <div className="nep-table-wrap">
      <table className="nep-table bci-table bci-rows">
        <thead>
          <tr>
            <th scope="col" className="num">#</th>
            <th scope="col">{showList ? 'Project or item' : 'Project'}</th>
            {showList && <th scope="col">List</th>}
            <th scope="col">Where</th>
            {showLine && <th scope="col">Program line</th>}
            <th scope="col" className="num bco-col-bicam">Bicam report</th>
            <th scope="col">Page</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id}>
              <td className="num bci-n">{start + i + 1}</td>
              <td className="name bci-title">
                <Link to={bicamItemPath(r.dept, r.id)} title={r.title}>{r.title}</Link>
                {r.exp && <small className="bco-sub">{r.exp === 'CO' ? 'Capital outlays' : r.exp === 'PS' ? 'Personnel services' : r.exp}</small>}
              </td>
              {showList && <td data-label="List"><span className={`bci-chip is-${r.tab}`}>{INSERTION_TAB_LABEL[r.tab]}</span></td>}
              <td className="bci-where" data-label="Where">{where(r, d.dept_names) || '—'}</td>
              {showLine && <td className="bci-line" data-label="Program line">{r.line ?? '—'}</td>}
              <td className="num bco-col-bicam" data-label="Bicam report" title={full(r.bicam)}>{amt(r.bicam)}</td>
              <td data-label="Page"><PageLink r={r} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GroupTable({ title, unit, rows, total, top = 12 }: { title: string; unit: string; rows: NamedTally[]; total: number; top?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, top);
  const max = Math.max(...rows.map((r) => r.bicam), 1);
  return (
    <div className="bci-group">
      <table className="nep-table bci-table">
        <thead>
          <tr>
            <th scope="col">{title}</th>
            <th scope="col" className="num">{unit}</th>
            <th scope="col" className="num">Amount</th>
            <th scope="col"><span className="visually-hidden">Share</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((g) => (
            <tr key={g.name}>
              <td className="name">{g.name}</td>
              <td className="num">{count(g.n)}</td>
              <td className="num" title={`${full(g.bicam)}, ${pct(g.bicam, total)} of the tab`}>{amt(g.bicam)}</td>
              <td className="bci-bar-td"><Bar v={g.bicam} max={max} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > top && (
        <button type="button" className="bci-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>
      )}
    </div>
  );
}

const PAGE = 100;
function TabView({ t, d, rows }: { t: InsertionTabSummary; d: Data; rows: Row[] }) {
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [n, setN] = useState(PAGE);
  const mine = useMemo(() => rows.filter((r) => r.tab === t.key), [rows, t.key]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return mine.filter((r) => (!region || r.region === region)
      && (!s || `${r.title} ${r.office ?? ''} ${r.region} ${r.line ?? ''} ${r.agency ?? ''} ${d.dept_names[r.dept] ?? ''}`.toLowerCase().includes(s)));
  }, [mine, q, region, d.dept_names]);
  const shownTotal = shown.reduce((s, r) => s + r.bicam, 0);
  // Beside the groups: DPWH's and NIA's program lines; HFEP's regions. Farm-to-market roads are grouped by region already,
  // and only some other items have a heading above them.
  const second: { title: string; rows: NamedTally[] } | null = t.key === 'dpwh' || t.key === 'nia'
    ? { title: 'Program line', rows: t.lines } : t.key === 'hfep' ? { title: 'Region', rows: t.regions } : null;
  const unit = t.key === 'other' ? 'Items' : t.key === 'hfep' ? 'Facilities' : 'Projects';
  const isList = t.key !== 'other';
  return (
    <div role="tabpanel" aria-label={INSERTION_TAB_LABEL[t.key]}>
      <p className="bci-lede">
        <b>{things(t.key, t.n)}, {B(t.bicam)}</b>
        {t.of
          ? <> are only in the bicam report: {pct(t.n, t.of.n)} of the {count(t.of.n)} {t.key === 'hfep' ? 'facilities' : 'projects'} the report funds in this list, and {pct(t.bicam, t.of.bicam)} of its {B(t.of.bicam)}.</>
          : <> in the department budgets outside the four project lists are only in the bicam report: projects, activities and school allocations no version before it had.</>}
        {isList && <> <Link to={bicamProgramList(t.key as Exclude<InsertionTab, 'other'>, 'mv', 'added')}>The same list on the {LIST_NAME[t.key]} page →</Link></>}
      </p>

      <div className="bci-groups">
        <GroupTable title={INSERTION_GROUP_LABEL[t.key]} unit={unit} rows={t.groups} total={t.bicam} />
        {second && second.rows.length > 0 && <GroupTable title={second.title} unit={unit} rows={second.rows} total={t.bicam} />}
      </div>

      <section className="nep-section bci-section" aria-labelledby="bci-list">
        <SectionHead headline={<span id="bci-list">Every {t.key === 'other' ? 'item' : t.key === 'hfep' ? 'facility' : 'project'}, largest first</span>} dek="Each opens in the Browser, with its headings; each page number opens the report at that page." />
        <div className="bco-fa-tools">
          <input type="search" className="bco-search" placeholder="Search names, offices, places" value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE); }}
            aria-label={`Search the ${INSERTION_TAB_LABEL[t.key]} insertions`} />
          {t.regions.length > 1 && (
            <select className="bco-btn" value={region} onChange={(e) => { setRegion(e.target.value); setN(PAGE); }} aria-label="Region">
              <option value="">All regions</option>
              {t.regions.map((r) => <option key={r.name} value={r.name}>{r.name} ({r.n})</option>)}
            </select>
          )}
          <a className="bco-btn" href={dataUrl(BICAM_INSERTIONS_CSV_PATH)} download={BICAM_INSERTIONS_CSV_NAME}>Download CSV (every list)</a>
        </div>
        {(q || region) && (
          <p className="bco-match"><b>{count(shown.length)}</b> of {count(mine.length)} · {amt(shownTotal)}</p>
        )}
        {shown.length ? <RowsTable rows={shown.slice(0, n)} d={d} /> : <p className="bci-empty">Nothing matches.</p>}
        {shown.length > n && (
          <button type="button" className="bci-more" onClick={() => setN(shown.length)}>Show all {count(shown.length)}</button>
        )}
      </section>
    </div>
  );
}

export default function BicamInsertions() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    document.title = pageMeta(BICAM_INSERTIONS_ROOT).title;
    let live = true;
    loadBicamInsertions().then((x) => { if (live) setD(x); }).catch((e: unknown) => { if (live) setErr(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);
  const rows = useMemo(() => (d?.rows ?? []).map(field), [d]);
  const view = (INSERTION_TABS.find((k) => k === params.get('view')) ?? 'overview') as View;
  const go = (v: View) => {
    setParams(v === 'overview' ? {} : { view: v }, { replace: true });
    document.getElementById('bci-tabs')?.scrollIntoView({ block: 'nearest' });
  };

  if (err) return <BicamError message={err} />;
  if (!d) return <BicamLoading what="the insertions" />;
  const crumb = 'Insertions';
  const tab = d.tabs.find((t) => t.key === view);
  return (
    <>
      <BicamHeader crumb={crumb} />
      <BicamHero
        compact
        crumb={crumb}
        title={BICAM_INSERTIONS_TITLE}
        dek={
          <>
            {count(d.total.n)} projects and items, {B(d.total.bicam)}, are in the bicameral conference committee report but in neither the NEP,
            the House bill nor the Senate’s version. {count(d.lists.n)} of them, {B(d.lists.bicam)}, are in the four project lists.
          </>
        }
        note={<>An insertion is a difference between two documents, not an accusation and not proof of wrongdoing. Some may be a chamber’s project the report renamed or moved that our matching didn’t find. The report doesn’t say who asked for any of them.</>}
      />
      <main className="nep-main hgab-fa-main bci-main">
        <p className="hgab-fa-asof">
          The bicameral conference committee report (ratified 23 December 2026) against the Senate’s third reading, House Bill 10858 and the FY2027
          NEP. Built {d.built_at.slice(0, 10)}.
        </p>

        <div className="nep-tabs bci-tabs" role="tablist" aria-label="Insertions by list" id="bci-tabs">
          <button type="button" role="tab" aria-selected={view === 'overview'} className={view === 'overview' ? 'is-active' : ''} onClick={() => go('overview')}>
            Overview
          </button>
          {INSERTION_TABS.map((k) => {
            const t = d.tabs.find((x) => x.key === k)!;
            return (
              <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? 'is-active' : ''} onClick={() => go(k)}>
                {INSERTION_TAB_LABEL[k]} <span className="bci-tab-n">{count(t.n)}</span>
              </button>
            );
          })}
        </div>

        {view === 'overview' || !tab ? <Overview d={d} rows={rows} go={go} /> : <TabView key={tab.key} t={tab} d={d} rows={rows} />}

        <section className="nep-section bci-section" aria-labelledby="bci-how">
          <SectionHead headline={<span id="bci-how">How we read it</span>} />
          <ul className="sda-how bci-how">
            <li>
              <b>Only in the bicam report</b> means the report funds it and we found it in neither the NEP, the House bill (third reading) nor the
              Senate’s version (third reading), by name, office and amount. The program pages label these projects “Bicam report only”.
            </li>
            <li>
              <b>Renamed or moved projects.</b> Where the report prints a chamber’s project in other words, or splits it, we link it to that project,
              checked against the printed page, and it is not counted here. Some insertions may still be a chamber’s project the report renamed or moved
              that our matching didn’t find. Each one links its printed page, so it can be checked.
            </li>
            <li>
              <b>The four project lists</b> are the ones the report prints project by project: DPWH’s programs and projects (Volume I-C), and the
              farm-to-market roads, the Health Facilities Enhancement Program and the National Irrigation Administration’s projects (Volume I-B).
              <b> Other items</b> are the rest of the department budgets: lines, projects and allocations (such as a school’s) with no NEP, House or
              Senate amount.
            </li>
            <li>
              <b>Amounts</b> are the report’s allocations, not spending. Page numbers are the PDF pages of the report’s volumes.
            </li>
          </ul>
          <HgabDetails>
            <p>Checks run when the file was built (the build stops if one fails):</p>
            <ul className="hgab-fa-codes">
              {d.checks.map((c) => <li key={c}>{c}</li>)}
            </ul>
            <p>
              <a href={dataUrl(BICAM_INSERTIONS_CSV_PATH)} download={BICAM_INSERTIONS_CSV_NAME}>Download CSV</a>: every insertion, a row each, with its list,
              place, program line, department and agency, expense class, amount and report page.
            </p>
          </HgabDetails>
        </section>

        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}
