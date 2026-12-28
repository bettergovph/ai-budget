/**
 * `/bicam/2027/insertions` — Insertions: every project and line the NEP had no amount for that a later version funds, by
 * where it first appeared (the House bill, the Senate's version, the bicam report) and what became of it in the bicam
 * report. Jason, 2026-12-27: "Add an overview summary of all insertions. Create a dedicated bicam insertions page not just
 * for DPWH but all the other annexes as well (just add tabs to separate them). Put the link after foreign-assisted
 * projects", then "Can we also include insertions not just in the bicam but also was made in the house and senate? We need
 * to know where it originated. So basically a filter for house, senate, bicam against the NEP".
 *
 * An overview (where they came from, by list, by region, the largest, and what isn't counted), then a tab per project list
 * (DPWH, farm-to-market roads, NIA, HFEP) and one for every other budget line, each with its groups and its list. The tab
 * is `?view=`, the origin filter `?from=` (house, senate, bicam); a tab's "in the report / not / every" choice is its own.
 *
 * Data: `bicam/2027/insertions.json` (scripts/bicam/build_insertions.py, contract in src/lib/bicam-insertions.ts).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { HgabDetails } from '../components/HgabBits';
import { PageChanges } from '../components/PageChanges';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice } from '../components/BicamBits';
import { SignedChange } from '../components/SenateBits';
import { dataUrl } from '../lib/data-url';
import { pageMeta } from '../lib/seo';
import { pdfHref } from '../lib/bicam';
import type { PageChange } from '../lib/page-changes';
import { BICAM_PROGRAM_NAME } from '../lib/bicam-section';
import { bicamItemPath, bicamProgramList } from '../lib/bicam-programs';
import {
  BICAM_INSERTIONS_CSV_NAME, BICAM_INSERTIONS_CSV_PATH, BICAM_INSERTIONS_ROOT, BICAM_INSERTIONS_TITLE, INSERTION_GROUP_LABEL,
  INSERTION_ORIGINS, INSERTION_TABS, INSERTION_TAB_LABEL, ORIGIN_LABEL, loadBicamInsertions,
  type BicamInsertions as Data, type InsertionOrigin, type InsertionTab, type InsertionTabSummary, type OriginTallies, type OriginTally,
  type Tally, type Whole,
} from '../lib/bicam-insertions';
import '../nep2027.css';
import '../hgab-fap.css';
import '../bicam-section.css';
import '../bicam-insertions.css';

/** Corrections to figures this page has shown, newest first. */
const PAGE_CHANGES: readonly PageChange[] = [
  {
    date: '2026-12-28',
    text: 'Health facilities now follow the report per facility and per component (infrastructure or medical equipment), after a colleague’s cross-check. Two counted as first in the bicam report are Senate insertions: Northwestern Cagayan District Hospital (₱30M) and Eversley Childs Sanitarium’s halfway house (₱10M); our reading of the Senate’s version had added them to Northwestern Cagayan General Hospital and to Eversley Childs Sanitarium and General Hospital. Two are first in the report: Davao de Oro Provincial Hospital - Montevista’s ₱25M of infrastructure (the Senate’s version funds only its ₱75M of equipment, which the report keeps) and Ospital ng Maynila’s ₱30M of equipment (the Senate’s ₱30M of infrastructure is left out). Four Senate lines counted as insertions left out are raises to House bill facilities the report prints as one line (Teresita L. Jalandoni, Lanao del Norte - Baroy, Sta. Rosa City and Dauis), and Tagbuelan Cebu Polyclinic (₱2.5M) is the NEP’s Tabuelan line put back. First in the bicam report: 584 (₱19.48B), was ₱19.46B; its health facilities 4 (₱325M), was ₱310M. First in the Senate’s version and in the report: 2,059 (₱102.30B), was 2,058 (₱102.31B); Senate insertions left out: 157 (₱19.79B), was 161 (₱19.89B); Senate insertions: 2,216, was 2,219. In the report: 9,522, was 9,521, as Montevista’s two components are two lines; ₱331.94B doesn’t change.',
  },
  {
    date: '2026-12-28',
    text: 'An expense class a version adds to a line the NEP already funds is no longer counted as an insertion: the line is the NEP’s. The last other line first in the bicam report, Davao Regional Medical Center’s ₱50M of capital outlays, is one: the NEP, the House bill and the Senate’s version fund the hospital’s Personnel Services and MOOE. The same holds for 28 House bill lines and 112 of the Senate’s, now under “Not counted here” with their rows. In the report: 9,521 (₱331.94B), was 9,654 (₱343.98B). First in the House bill and in the report: 6,879 (₱210.17B), was 6,907; first in the Senate’s version: 2,058 (₱102.31B), was 2,162, and 161 left out (₱19.89B), was 169; first in the bicam report: 584 (₱19.46B), was 585.',
  },
  {
    date: '2026-12-28',
    text: '10 DepEd high schools counted as first in the bicam report are in the Senate’s version: non-implementing-unit schools its third reading adds (Annex A-2.a), ₱4.59M of MOOE in all: Don Victorville National High School in Lucena City (₱849,000); Magarang High School, Hinango, Dapdap Cultural and Poblacion Integrated Schools, Barahan National High School - Sinagtala Annex and Victoria National High School in Occidental Mindoro; Biñan City Science and Technology High School (₱651,000); and San Andres Cultural and Tranquilino Cawaling, Sr. National High Schools in Romblon. Annex A prints them inside each division office’s MOOE increase, and our House data has a division office as its schools, so the increase had no line to land on. First in the bicam report: 585 (₱19.51B), was 595 (₱19.52B). First in the Senate’s version and in the report: 2,162 (₱109.13B), was 2,152. Senate insertions: 2,331, was 2,321. The total, 9,654 (₱343.98B), doesn’t change.',
  },
  {
    date: '2026-12-28',
    text: '18 other budget lines counted as first in the bicam report are in the Senate’s version (its third reading’s Annex A): four Department of Transportation airports (Mati ₱300M; Camiguin, Daet and New Siargao ₱100M each), the LTFRB Region II building (₱40M) and Libreng Sakay in Iloilo (₱25M); CHED’s support for allied health students’ related learning experience (₱235.04M) and for student athletes (₱20M); NICA’s National Capital Region office building (₱225M); DOLE’s Labor Attorney’s Office (₱75M); a multi-purpose building and auditorium in San Pedro, Laguna (Department of Tourism, ₱60M); the Cayetano Bangoy Sr. fire station (₱25M); MSU-Marawi’s student center and Smart Campus 2.0 (₱32.5M); the Lupon district jail (₱7M); and the National Privacy Commission’s ₱4M. Annex A prints a project the Senate inserts with its amount on the project, its region and its office; our reading of it had filed most of these under the project printed before them, and a few under the wrong department or agency or with no name. First in the bicam report: 595 (₱19.52B), was 613 (₱20.87B). First in the Senate’s version and in the report: 2,152 (₱109.13B), was 2,134 (₱107.78B). Senate insertions left out: 169 (₱20.17B), was 202 (₱22.61B); 15 of those were the same lines counted twice. Senate insertions: 2,321, was 2,336. The total, 9,654 (₱343.98B), doesn’t change.',
  },
  {
    date: '2026-12-27',
    text: '16 DPWH lines counted as first in the bicam report are House bill or Senate projects the report prints in other words, found by a second, fuzzy check (typos, abbreviations, every office) and checked against the pages. First in the bicam report: 613 (₱20.87B), was 629 (₱21.34B). First in the House bill and in the report: 6,907, was 6,897; House insertions left out: 361, was 371. First in the Senate’s version and in the report: 2,134, was 2,129 (five bridges in Tarlac, ₱108M); Senate insertions left out: 202, was 207. In the report: 9,654 (₱343.98B), was 9,655 (₱344.00B): one of the 16 (Batasan Bata, San Miguel, Bulacan, ₱20M in the bicam) is an NEP project.',
  },
  {
    date: '2026-12-27',
    text: 'Four lines in budgetary support to government corporations that the Senate’s version has were counted as first in the bicam report: the Sugar Regulatory Administration’s pest control (red-striped soft scale insect) and El Niño response for sugarcane, ₱350M in the Senate’s version and ₱50M in the bicam; the National Tobacco Administration’s ₱300M; TIEZA’s ₱5M for the Pink Mosque; and the Tourism Promotions Board’s ₱15M. Our reading of the Senate’s version had filed the first under another agency and had skipped the annex the other three are in. First in the Senate’s version: 2,129 (₱107.67B in the bicam), was 2,125 (₱107.30B). First in the bicam report: 629 (₱21.34B), was 633 (₱21.71B). Senate insertions left out of the bicam: 207 (₱22.72B), was 208 (₱23.07B). The total, 9,655 (₱344.00B), doesn’t change.',
  },
];
const B = (n: number, d = 2) => `₱${(n / 1e9).toLocaleString('en-PH', { minimumFractionDigits: d, maximumFractionDigits: d })}B`;
const M = (n: number) => `₱${(n / 1e6).toLocaleString('en-PH', { maximumFractionDigits: n < 1e7 ? 3 : 1 })}M`;
const amt = (n: number) => (n >= 1e9 ? B(n) : M(n));
const full = (n: number) => `₱${n.toLocaleString('en-PH')}`;
const count = (n: number) => n.toLocaleString('en-PH');
const pct = (part: number, whole: number) => `${((part / whole) * 100).toLocaleString('en-PH', { maximumFractionDigits: part / whole < 0.01 ? 2 : 1 })}%`;
const thing = (k: InsertionTab, n: number) => (k === 'other' ? (n === 1 ? 'line' : 'lines') : k === 'hfep' ? (n === 1 ? 'facility' : 'facilities') : n === 1 ? 'project' : 'projects');
const things = (k: InsertionTab, n: number) => `${count(n)} ${thing(k, n)}`;
/** What a row's list is called in a sentence. */
const LIST_NAME: Record<InsertionTab, string> = { ...BICAM_PROGRAM_NAME, other: 'Other budget lines' };
/** "First in …" as a sentence says it. */
const FIRST_IN: Record<InsertionOrigin, string> = { house: 'the House bill', senate: 'the Senate’s version', bicam: 'the bicam report' };
type View = 'overview' | InsertionTab;
type Show = 'in' | 'out' | 'all';

type Row = {
  id: string; tab: InsertionTab; from: InsertionOrigin; status: 'kept' | 'restored' | 'dropped'; title: string; region: string;
  office: string | null; line: string | null; dept: string; agency: string | null; house: number; senate: number; bicam: number;
  doc: string; page: number; exp: string | null;
};
function decode(d: Data, raw: Data['rows'] = d.rows): Row[] {
  const s = (i: number | null) => (i == null ? null : d.strs[i]);
  return raw.map((r) => ({
    id: r[0], tab: r[1], from: r[2], status: r[3], title: r[4], region: d.strs[r[5]], office: s(r[6]), line: s(r[7]), dept: d.strs[r[8]],
    agency: s(r[9]), house: r[10], senate: r[11], bicam: r[12], doc: d.strs[r[13]], page: r[14], exp: r[15],
  }));
}
const inReport = (r: Row) => r.bicam > 0;
/** A row's amount in a tab's groups: the report's, or for those it leaves out, the version's that inserted them. */
const valueOf = (show: Show) => (r: Row) => (show === 'out' ? r[r.from] : r.bicam);
/** An origin's projects the bicam report funds. */
const funded = (t: OriginTally): Tally => ({ n: t.kept.n + t.restored.n, bicam: t.kept.bicam + t.restored.bicam });
const fundedAll = (o: OriginTallies, only: InsertionOrigin | null): Tally => (only ? [only] : INSERTION_ORIGINS)
  .map((k) => funded(o[k])).reduce((a, b) => ({ n: a.n + b.n, bicam: a.bicam + b.bicam }), { n: 0, bicam: 0 });

/** Where a row is, in a line: its office (a DEO, a school division, a campus) or agency, and its region. */
function where(r: Row, names: Data['dept_names']): string {
  if (r.tab === 'other') {
    const dept = names[r.dept] ?? '';
    const agency = r.agency && r.agency !== 'Office of the Secretary' && r.agency.toLowerCase() !== dept.toLowerCase() ? r.agency : null;
    // A regional office names its region already.
    const region = r.region !== 'Central Office' && r.region !== 'No region given' && !r.office?.startsWith('Regional ') ? r.region : null;
    return [dept.replace(/^Department of (the )?/, ''), agency, r.office, region].filter(Boolean).join(' · ');
  }
  return [r.office, r.region].filter(Boolean).join(' · ');
}

const DOC_NAME = (doc: string) => (doc.startsWith('gaa2027-') ? ['Report', 'The bicam report'] : doc.startsWith('hb10858-') ? ['House', 'The House bill'] : ['Senate', 'The Senate’s version']);
function PageLink({ r }: { r: Row }) {
  const [short, long] = DOC_NAME(r.doc);
  return (
    <a className="bci-page" href={pdfHref(r.doc, r.page)} target="_blank" rel="noopener noreferrer" title={`${long}, PDF page ${r.page}`}>
      {short} p.{r.page}
    </a>
  );
}

/** A bar in a table cell: this row's share of the largest. */
function Bar({ v, max, tone }: { v: number; max: number; tone?: InsertionOrigin | null }) {
  return <span className={`bci-bar${tone ? ` is-${tone}` : ''}`} aria-hidden="true"><i style={{ width: `${Math.max(1.5, (v / max) * 100)}%` }} /></span>;
}
/** A bar split by origin: each origin's share of the largest total. */
function StackBar({ parts, max }: { parts: Partial<Record<InsertionOrigin, number>>; max: number }) {
  return (
    <span className="bci-bar bci-stack" aria-hidden="true">
      {INSERTION_ORIGINS.map((o) => (parts[o] ? <i key={o} className={`is-${o}`} style={{ width: `${(parts[o]! / max) * 100}%` }} /> : null))}
    </span>
  );
}
function OriginChip({ o }: { o: InsertionOrigin }) {
  return <span className={`bci-from is-${o}`}>{ORIGIN_LABEL[o]}</span>;
}
function Num({ n, v, label }: { n: number; v: number; label: string }) {
  return n
    ? <td className="num" data-label={label} title={full(v)}>{count(n)}<small className="bci-cell-amt">{amt(v)}</small></td>
    : <td className="num" data-label={label}><span className="bci-none">—</span></td>;
}

/** The origin filter: every insertion, or those first in one version. */
function OriginFilter({ from, set, counts }: { from: InsertionOrigin | null; set: (o: InsertionOrigin | null) => void; counts: Record<InsertionOrigin | 'all', number> }) {
  return (
    <div className="bci-filter" role="group" aria-label="First in">
      <span className="bci-filter-label">First in</span>
      <button type="button" aria-pressed={from === null} className={from === null ? 'is-on' : ''} onClick={() => set(null)}>
        Any version <span className="bci-tab-n">{count(counts.all)}</span>
      </button>
      {INSERTION_ORIGINS.map((o) => (
        <button key={o} type="button" aria-pressed={from === o} className={`is-${o}${from === o ? ' is-on' : ''}`} onClick={() => set(from === o ? null : o)}>
          <i aria-hidden="true" />{ORIGIN_LABEL[o]} <span className="bci-tab-n">{count(counts[o])}</span>
        </button>
      ))}
    </div>
  );
}

/** A row of the overview's "By list" table: the whole list in the NEP, the baseline, and in the report; then the insertions
 *  the report funds in it, by the version they were first in, and their share of the list in the report. */
function ListRow({ name, whole, o, origins, max, unit, total }: {
  name: ReactNode; whole: Whole; o: OriginTallies; origins: readonly InsertionOrigin[]; max?: number; unit: (n: number) => string; total?: boolean;
}) {
  const all = fundedAll(o, origins.length === 1 ? origins[0] : null);
  const c = whole.count;
  // The amount, then the count under it, as in the whole list's columns.
  const cell = (f: Tally, label: string, key?: string) => (f.n
    ? <td key={key} className="num" data-label={label} title={full(f.bicam)}>{amt(f.bicam)}<small className="bci-cell-amt">{unit(f.n)}</small></td>
    : <td key={key} className="num" data-label={label}><span className="bci-none">—</span></td>);
  return (
    <tr className={total ? 'is-total' : undefined}>
      <td className="name">{name}</td>
      <td className="num bci-whole" data-label="NEP" title={full(whole.nep)}>{amt(whole.nep)}<small className="bci-cell-amt">{unit(c.nep)}</small></td>
      <td className="num bci-whole" data-label="Bicam report" title={full(whole.bicam)}>{amt(whole.bicam)}<small className="bci-cell-amt">{unit(c.bicam)}</small></td>
      <td className="num bci-whole-end" data-label="Change from the NEP">
        <SignedChange v={whole.bicam - whole.nep} base={whole.nep} />
        <small className="bci-cell-amt">{unit(whole.changed)} changed</small>
      </td>
      {origins.map((k) => cell(funded(o[k]), ORIGIN_LABEL[k], k))}
      {origins.length > 1 && cell(all, 'All insertions')}
      <td className="bci-bar-td">{max != null && <StackBar parts={Object.fromEntries(origins.map((k) => [k, funded(o[k]).bicam]))} max={max} />}</td>
      <td className="num" data-label="Share of the list in the report">{all.bicam ? pct(all.bicam, whole.bicam) : '—'}</td>
    </tr>
  );
}

function Overview({ d, rows, from, go }: { d: Data; rows: Row[]; from: InsertionOrigin | null; go: (v: View) => void }) {
  const origins = from ? [from] : INSERTION_ORIGINS;
  const tab = (k: InsertionTab) => d.tabs.find((t) => t.key === k)!;
  const lists = INSERTION_TABS.filter((k) => k !== 'other').map(tab);
  const other = tab('other');
  const max = Math.max(...d.tabs.map((t) => fundedAll(t.origins, from).bicam), 1);
  // The four lists against the NEP: the report's insertions and the NEP's own projects make up the list (the build checks it).
  const lw = d.whole.lists;
  const lf = fundedAll(d.lists, null);
  const nepOwn = lw.bicam - lf.bicam - lw.nep;
  const projects = (n: number) => `${count(n)} ${n === 1 ? 'project' : 'projects'}`;
  const items = (n: number) => `${count(n)} ${n === 1 ? 'item' : 'items'}`;
  const shown = useMemo(() => rows.filter((r) => inReport(r) && (!from || r.from === from)), [rows, from]);
  const senateRemoved = useMemo(() => rows.filter((r) => r.from === 'house' && r.senate <= 0).length, [rows]);
  const largest = useMemo(() => shown.slice().sort((a, b) => b.bicam - a.bicam).slice(0, 15), [shown]);
  const regions = useMemo(() => {
    const m = new Map<string, { name: string; n: number; bicam: number; tabs: Partial<Record<InsertionTab, Tally>> }>();
    for (const r of shown) {
      const g = m.get(r.region) ?? { name: r.region, n: 0, bicam: 0, tabs: {} };
      g.n += 1; g.bicam += r.bicam;
      const c = g.tabs[r.tab] ?? { n: 0, bicam: 0 };
      c.n += 1; c.bicam += r.bicam; g.tabs[r.tab] = c;
      m.set(r.region, g);
    }
    return [...m.values()].sort((a, b) => b.bicam - a.bicam);
  }, [shown]);
  const regionMax = Math.max(...regions.map((r) => r.bicam), 1);
  const nb = d.not_counted.put_back_nep;
  const sn = d.not_counted.senate_nep;
  const na = d.not_counted.new_amount;
  const ua = d.not_counted.left_out['ua:house'];
  const nc = d.not_counted.new_class;
  const ncRows = useMemo(() => decode(d, nc.rows), [d, nc.rows]);
  const ncIn = fundedAll(nc.origins, null);
  const [ncOpen, setNcOpen] = useState(false);
  const listNames = (tabs: Partial<Record<InsertionTab, Tally>>) => INSERTION_TABS.filter((k) => tabs[k]?.n).map((k) => `${INSERTION_TAB_LABEL[k]} ${tabs[k]!.n}`).join(', ');
  return (
    <div role="tabpanel" aria-label="Overview">
      <section className="nep-section bci-section" aria-labelledby="bci-origins">
        <SectionHead
          headline={<span id="bci-origins">Where they came from</span>}
          dek={<>
            Each project or line counts once, in the first version that has an amount for it. The Senate’s version removed {count(senateRemoved)} of the
            House bill’s; the bicam report restored {count(d.all.house.restored.n)} of them.
          </>}
        />
        <div className="nep-table-wrap">
          <table className="nep-table bci-table bci-origin-table">
            <thead>
              <tr>
                <th scope="col">First in</th>
                <th scope="col" className="num">Inserted</th>
                <th scope="col" className="num">In the bicam report</th>
                <th scope="col" className="num">Removed by the Senate, restored in the report</th>
                <th scope="col" className="num">Not in the bicam report</th>
              </tr>
            </thead>
            <tbody>
              {INSERTION_ORIGINS.map((o) => {
                const t = d.all[o];
                const f = funded(t);
                return (
                  <tr key={o} className={from && from !== o ? 'is-dim' : ''}>
                    <td className="name"><OriginChip o={o} /></td>
                    <td className="num" data-label="Inserted" title={full(t.at)}>{count(t.n)}<small className="bci-cell-amt">{amt(t.at)} in {o === 'bicam' ? 'the report' : 'its version'}</small></td>
                    <Num n={f.n} v={f.bicam} label="In the bicam report" />
                    {o === 'house' ? <Num n={t.restored.n} v={t.restored.bicam} label="Removed by the Senate, restored" /> : <td className="num" data-label="Removed by the Senate, restored"><span className="bci-none">—</span></td>}
                    <td className="num" data-label="Not in the bicam report" title={full(t.dropped.at)}>
                      {t.dropped.n ? <>{count(t.dropped.n)}<small className="bci-cell-amt">{amt(t.dropped.at)} in its version</small></> : <span className="bci-none">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="nep-section bci-section" aria-labelledby="bci-lists">
        <SectionHead
          headline={<span id="bci-lists">By list</span>}
          dek={<>
            {from
              ? <>First in {FIRST_IN[from]}, in the bicam report: each list’s count and amount, and their share of the list’s budget in the report. </>
              : <>What the bicam report funds that the NEP didn’t, by where it first appeared, and its share of each list’s budget in the report. </>}
            Beside each, the whole list in the NEP, the baseline, and in the report.{!from && <>
              {' '}The four project lists are {lw.bicam >= lw.nep ? `${B(lw.bicam - lw.nep)} above` : `${B(lw.nep - lw.bicam)} below`} the NEP
              in the report, and {B(lf.bicam)} of theirs goes to insertions: the projects the NEP had get {B(Math.abs(nepOwn))}{' '}
              {nepOwn <= 0 ? 'less' : 'more'} than the NEP gave them.</>}
          </>}
        />
        <ul className="hgab-fa-key bci-key" aria-hidden="true">
          {origins.map((o) => <li key={o}><i className={`is-${o}`} />{ORIGIN_LABEL[o]}</li>)}
        </ul>
        <div className="nep-table-wrap">
          <table className="nep-table bci-table bci-lists">
            <thead>
              <tr>
                <th scope="col" rowSpan={2}>List</th>
                <th scope="colgroup" colSpan={3} className="bci-th-group bci-whole-end">The whole list</th>
                <th scope="colgroup" colSpan={origins.length + (origins.length > 1 ? 1 : 0)} className="bci-th-group">
                  {from ? <>Insertions first in {FIRST_IN[from]}, in the report</> : <>Insertions in the report, first in</>}
                </th>
                <th scope="col" rowSpan={2}><span className="visually-hidden">Bar</span></th>
                <th scope="col" rowSpan={2} className="num bci-th-share">Share of the list in the report</th>
              </tr>
              <tr>
                <th scope="col" className="num">NEP</th>
                <th scope="col" className="num">Bicam report</th>
                <th scope="col" className="num bci-whole-end">Change</th>
                {origins.map((o) => <th key={o} scope="col" className="num">{ORIGIN_LABEL[o]}</th>)}
                {origins.length > 1 && <th scope="col" className="num">All</th>}
              </tr>
            </thead>
            <tbody>
              {lists.map((t) => (
                <ListRow key={t.key} name={<button type="button" className="bci-linkbtn" onClick={() => go(t.key)}>{LIST_NAME[t.key]}</button>}
                  whole={t.whole} o={t.origins} origins={origins} max={max} unit={(n) => things(t.key, n)} />
              ))}
              <ListRow total name="The four project lists" whole={d.whole.lists} o={d.lists} origins={origins} unit={projects} />
              <ListRow name={<button type="button" className="bci-linkbtn" onClick={() => go('other')}>{LIST_NAME.other}</button>}
                whole={other.whole} o={other.origins} origins={origins} max={max} unit={(n) => things('other', n)} />
              <ListRow total name="All: the programmed budget" whole={d.whole.all} o={d.all} origins={origins} unit={items} />
            </tbody>
          </table>
        </div>
        <p className="bci-table-note">
          The whole list: its budget, and its projects with an amount, in each version. Changed: projects whose amount in the
          bicam report isn’t the NEP’s (added, removed, raised or cut). Other budget lines are the rest of the programmed
          budget, {B(d.whole.all.nep)} in the NEP and {B(d.whole.all.bicam)} in the bicam report, counted by printed line; the
          last row’s items are projects and lines. Unprogrammed appropriations aren’t in this table.
        </p>
      </section>

      <section className="nep-section bci-section" aria-labelledby="bci-regions">
        <SectionHead
          headline={<span id="bci-regions">By region</span>}
          dek={<>{from ? `First in ${FIRST_IN[from]}, in` : 'In'} the bicam report, where the report places them. “Central Office” is budget the report gives a department’s central office, not a region; “No region given” are lines the budget doesn’t place in one, such as state universities’ projects.</>}
        />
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
              {regions.map((r) => (
                <tr key={r.name}>
                  <td className="name">{r.name}</td>
                  {INSERTION_TABS.map((k) => { const c = r.tabs[k]; return <Num key={k} n={c?.n ?? 0} v={c?.bicam ?? 0} label={INSERTION_TAB_LABEL[k]} />; })}
                  <td className="num" data-label="All"><b>{count(r.n)}</b><small className="bci-cell-amt">{amt(r.bicam)}</small></td>
                  <td className="bci-bar-td"><Bar v={r.bicam} max={regionMax} tone={from} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="nep-section bci-section" aria-labelledby="bci-largest">
        <SectionHead
          headline={<span id="bci-largest">The {largest.length} largest</span>}
          dek={<>{from ? `First in ${FIRST_IN[from]}, in` : 'In'} the bicam report, from every list. Each opens in the Browser; each page number opens the document at that page.</>}
        />
        <RowsTable rows={largest} d={d} showList />
      </section>

      <section className="nep-section bci-section" aria-labelledby="bci-apart">
        <SectionHead headline={<span id="bci-apart">Not counted here</span>} dek="Labels on the program pages that are easy to read as insertions, and what the NEP data can’t be checked against." />
        <div className="bci-apart">
          <div>
            <h3>Restored from the NEP: {count(nb.n + sn.n)} projects</h3>
            <p>
              The NEP had them; the House bill didn’t. The Senate put {count(sn.n)} back ({listNames(sn.tabs)}), and the bicam report funds {count(nb.n)} that
              neither chamber had ({listNames(nb.tabs)}, {B(nb.bicam)}). The President’s proposal had them, so they aren’t insertions.{' '}
              <Link to={bicamProgramList('dpwh', 'mv', 'put_back_nep')}>The DPWH ones the bicam restored</Link>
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
          {ncRows.length > 0 && (
            <div>
              <h3>A new expense class on an NEP line: {count(ncRows.length)} lines</h3>
              <p>
                A version adds an expense class to a line the NEP already funds, such as Capital Outlays beside the NEP’s Personnel Services
                and MOOE. The line is the NEP’s, so it isn’t an insertion: {count(nc.origins.house.n)} from the House bill,{' '}
                {count(nc.origins.senate.n)} from the Senate’s version and {count(nc.origins.bicam.n)} from the bicam report;{' '}
                {count(ncIn.n)} are in the report, {B(ncIn.bicam)}. <a href="#bci-apart-classes" onClick={() => setNcOpen(true)}>See them</a>
              </p>
            </div>
          )}
          {ua?.n > 0 && (
            <div>
              <h3>Unprogrammed appropriations</h3>
              <p>
                Not counted for any version. Our NEP data doesn’t itemize unprogrammed appropriations, so their lines can’t be checked against it.
                The NEP and the House bill have the same unprogrammed total, {B(ua.house)}.
              </p>
            </div>
          )}
        </div>
        {ncRows.length > 0 && (
          <details className="bci-apart-rows" id="bci-apart-classes" open={ncOpen} onToggle={(e) => setNcOpen(e.currentTarget.open)}>
            <summary>The {count(ncRows.length)} new expense classes on NEP lines, largest first</summary>
            <RowsTable rows={ncRows} d={d} />
          </details>
        )}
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
            <th scope="col">{showList ? 'Project or line' : 'Name'}</th>
            {showList && <th scope="col">List</th>}
            <th scope="col">First in</th>
            <th scope="col">Where</th>
            {showLine && <th scope="col">Program line</th>}
            <th scope="col" className="num">House bill</th>
            <th scope="col" className="num">Senate</th>
            <th scope="col" className="num bco-col-bicam">Bicam report</th>
            <th scope="col">Page</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className={r.status === 'dropped' ? 'is-out' : ''}>
              <td className="num bci-n">{start + i + 1}</td>
              <td className="name bci-title">
                <Link to={bicamItemPath(r.dept, r.id)} title={r.title}>{r.title}</Link>
                {r.status === 'restored' && <small className="bco-sub bci-status">Removed by the Senate, restored in the report</small>}
                {r.status === 'dropped' && <small className="bco-sub bci-status">Not in the bicam report</small>}
                {r.exp && <small className="bco-sub">{r.exp === 'CO' ? 'Capital outlays' : r.exp === 'PS' ? 'Personnel services' : r.exp}</small>}
              </td>
              {showList && <td className="bci-list" data-label="List"><span className={`bci-chip is-${r.tab}`}>{INSERTION_TAB_LABEL[r.tab]}</span></td>}
              <td className="bci-origin" data-label="First in"><OriginChip o={r.from} /></td>
              <td className="bci-where" data-label="Where">{where(r, d.dept_names) || '—'}</td>
              {showLine && <td className="bci-line" data-label="Program line">{r.line ?? '—'}</td>}
              {(['house', 'senate', 'bicam'] as const).map((c) => (
                <td key={c} className={`num bci-amt${c === 'bicam' ? ' bco-col-bicam' : ''}`} data-label={ORIGIN_LABEL[c]} title={r[c] ? full(r[c]) : undefined}>
                  {r[c] ? amt(r[c]) : <span className="bci-none">—</span>}
                </td>
              ))}
              <td className="bci-pg" data-label="Page"><PageLink r={r} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Group = { name: string; n: number; v: number };
function groupBy(rows: Row[], key: (r: Row) => string | null, v: (r: Row) => number): Group[] {
  const m = new Map<string, Group>();
  for (const r of rows) {
    const k = key(r);
    if (!k) continue;
    const g = m.get(k) ?? { name: k, n: 0, v: 0 };
    g.n += 1; g.v += v(r);
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.v - a.v || b.n - a.n);
}

function GroupTable({ title, unit, amount, rows, tone, top = 12 }: { title: string; unit: string; amount: string; rows: Group[]; tone: InsertionOrigin | null; top?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, top);
  const max = Math.max(...rows.map((r) => r.v), 1);
  const total = rows.reduce((s, r) => s + r.v, 0);
  return (
    <div className="bci-group">
      <table className="nep-table bci-table">
        <thead>
          <tr>
            <th scope="col">{title}</th>
            <th scope="col" className="num">{unit}</th>
            <th scope="col" className="num">{amount}</th>
            <th scope="col"><span className="visually-hidden">Share</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((g) => (
            <tr key={g.name}>
              <td className="name">{g.name}</td>
              <td className="num">{count(g.n)}</td>
              <td className="num" title={total ? `${full(g.v)}, ${pct(g.v, total)} of the list` : full(g.v)}>{amt(g.v)}</td>
              <td className="bci-bar-td"><Bar v={g.v} max={max} tone={tone} /></td>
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

/** A tab's opening sentence: what the list's insertions are, for the origin filter. */
function Lede({ t, from }: { t: InsertionTabSummary; from: InsertionOrigin | null }) {
  const k = t.key;
  const o = t.origins;
  const all = fundedAll(o, null);
  const dropped = INSERTION_ORIGINS.reduce((s, x) => s + o[x].dropped.n, 0);
  const share = (f: Tally) => (t.of ? <> They are {pct(f.n, t.of.n)} of the {things(k, t.of.n)} the report funds in this list and {pct(f.bicam, t.of.bicam)} of its {B(t.of.bicam)}.</> : null);
  const caveat = k === 'other' ? <> A line the NEP has no amount for can be budget moved from another heading, not new budget.</> : null;
  if (!from) {
    return (
      <p className="bci-lede">
        <b>{things(k, all.n)}, {B(all.bicam)},</b> have an amount in the bicam report and none in the NEP: {count(funded(o.house).n)} first in the
        House bill, {count(funded(o.senate).n)} first in the Senate’s version and {count(o.bicam.n)} first in the bicam report.{share(all)}
        {dropped > 0 && <> Another {count(dropped)} were in a chamber’s version but aren’t in the report.</>}{caveat}
      </p>
    );
  }
  const x = o[from];
  const f = funded(x);
  if (from === 'bicam') {
    return (
      <p className="bci-lede">
        <b>{things(k, x.n)}, {B(x.at)},</b> are only in the bicam report: neither the NEP, the House bill nor the Senate’s version has them.{share(f)}{caveat}
        {k !== 'other' && <> <Link to={bicamProgramList(k, 'mv', 'added')}>The same list on the {LIST_NAME[k]} page →</Link></>}
      </p>
    );
  }
  return (
    <p className="bci-lede">
      <b>{things(k, x.n)}</b> were first in {FIRST_IN[from]}, {B(x.at)} there{from === 'senate' ? ': neither the NEP nor the House bill has them' : ', with no NEP amount'}.
      The bicam report funds {count(f.n)} of them, {B(f.bicam)}{from === 'house' && x.restored.n > 0 && <>, {count(x.restored.n)} of which the Senate had removed</>},
      and leaves out {count(x.dropped.n)}.{caveat}
    </p>
  );
}

const PAGE = 100;
function TabView({ t, d, rows, from }: { t: InsertionTabSummary; d: Data; rows: Row[]; from: InsertionOrigin | null }) {
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [show, setShow] = useState<Show>('in');
  const [n, setN] = useState(PAGE);
  const mine = useMemo(() => rows.filter((r) => r.tab === t.key && (!from || r.from === from)), [rows, t.key, from]);
  const byShow = useMemo(() => mine.filter((r) => (show === 'in' ? inReport(r) : show === 'out' ? !inReport(r) : true)), [mine, show]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return byShow.filter((r) => (!region || r.region === region)
      && (!s || `${r.title} ${r.office ?? ''} ${r.region} ${r.line ?? ''} ${r.agency ?? ''} ${d.dept_names[r.dept] ?? ''}`.toLowerCase().includes(s)));
  }, [byShow, q, region, d.dept_names]);
  const amountTitle = show === 'out' ? 'In its version' : 'In the report';
  const shownTotal = shown.reduce((s, r) => s + valueOf(show)(r), 0);
  const { groups, second } = useMemo(() => {
    const v = valueOf(show);
    // Beside the groups: DPWH's and NIA's program lines; HFEP's regions. Farm-to-market roads are grouped by region
    // already, and only some other lines have a heading above them.
    return {
      groups: groupBy(byShow, (r) => (t.key === 'other' ? d.dept_names[r.dept] ?? r.dept : r.office || r.region), v),
      second: t.key === 'dpwh' || t.key === 'nia'
        ? { title: 'Program line', rows: groupBy(byShow, (r) => r.line, v) }
        : t.key === 'hfep' ? { title: 'Region', rows: groupBy(byShow, (r) => r.region, v) } : null,
    };
  }, [byShow, show, t.key, d.dept_names]);
  const regions = useMemo(() => groupBy(mine, (r) => r.region, () => 0).sort((a, b) => b.n - a.n), [mine]);
  const unit = t.key === 'other' ? 'Lines' : t.key === 'hfep' ? 'Facilities' : 'Projects';
  const outN = mine.length - mine.filter(inReport).length;
  const parts = Object.fromEntries(INSERTION_ORIGINS.map((o) => [o, funded(t.origins[o]).bicam]));
  const partsMax = INSERTION_ORIGINS.reduce((s, o) => s + parts[o], 0) || 1;
  return (
    <div role="tabpanel" aria-label={INSERTION_TAB_LABEL[t.key]}>
      <Lede t={t} from={from} />
      {!from && (
        <div className="bci-split">
          <StackBar parts={parts} max={partsMax} />
          <ul className="hgab-fa-key bci-key">
            {INSERTION_ORIGINS.map((o) => { const f = funded(t.origins[o]); return f.n ? <li key={o}><i className={`is-${o}`} />{ORIGIN_LABEL[o]}: {count(f.n)}, {B(f.bicam)}</li> : null; })}
          </ul>
        </div>
      )}

      {groups.length > 0 && (
        <div className="bci-groups">
          <GroupTable title={INSERTION_GROUP_LABEL[t.key]} unit={unit} amount={amountTitle} rows={groups} tone={from} />
          {second && second.rows.length > 0 && <GroupTable title={second.title} unit={unit} amount={amountTitle} rows={second.rows} tone={from} />}
        </div>
      )}

      <section className="nep-section bci-section" aria-labelledby="bci-list">
        <SectionHead
          headline={<span id="bci-list">Every {thing(t.key, 1)}, largest first</span>}
          dek="Each opens in the Browser, with its headings; each page number opens the document at that page (the bicam report’s where it funds it)."
        />
        <div className="bco-fa-tools">
          <input type="search" className="bco-search" placeholder="Search names, offices, places" value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE); }}
            aria-label={`Search the ${INSERTION_TAB_LABEL[t.key]} insertions`} />
          {outN > 0 && (
            <select className="bco-btn" value={show} onChange={(e) => { setShow(e.target.value as Show); setN(PAGE); }} aria-label="In the bicam report">
              <option value="in">In the bicam report ({count(mine.length - outN)})</option>
              <option value="out">Not in the bicam report ({count(outN)})</option>
              <option value="all">Every insertion ({count(mine.length)})</option>
            </select>
          )}
          {regions.length > 1 && (
            <select className="bco-btn" value={region} onChange={(e) => { setRegion(e.target.value); setN(PAGE); }} aria-label="Region">
              <option value="">All regions</option>
              {regions.map((r) => <option key={r.name} value={r.name}>{r.name} ({r.n})</option>)}
            </select>
          )}
          <a className="bco-btn" href={dataUrl(BICAM_INSERTIONS_CSV_PATH)} download={BICAM_INSERTIONS_CSV_NAME}>Download CSV (every list)</a>
        </div>
        {(q || region) && (
          <p className="bco-match"><b>{count(shown.length)}</b> of {count(byShow.length)} · {amt(shownTotal)}</p>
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
  const rows = useMemo(() => (d ? decode(d) : []), [d]);
  const view = (INSERTION_TABS.find((k) => k === params.get('view')) ?? 'overview') as View;
  const from = INSERTION_ORIGINS.find((o) => o === params.get('from')) ?? null;
  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    setParams(p, { replace: true });
  };
  const go = (v: View) => {
    set({ view: v === 'overview' ? null : v });
    document.getElementById('bci-tabs')?.scrollIntoView({ block: 'nearest' });
  };

  if (err) return <BicamError message={err} />;
  if (!d) return <BicamLoading what="the insertions" />;
  const crumb = 'Insertions';
  const tab = d.tabs.find((t) => t.key === view);
  const scope = tab ? tab.origins : d.all;
  const total = fundedAll(d.all, null);
  const counts = { all: fundedAll(scope, null).n, house: funded(scope.house).n, senate: funded(scope.senate).n, bicam: funded(scope.bicam).n };
  return (
    <>
      <BicamHeader crumb={crumb} />
      <BicamHero
        compact
        crumb={crumb}
        title={BICAM_INSERTIONS_TITLE}
        dek={
          <>
            {count(total.n)} projects and lines in the bicameral conference committee report, {B(total.bicam)}, have no amount in the NEP.{' '}
            {count(funded(d.all.house).n)} were first in the House bill, {count(funded(d.all.senate).n)} first in the Senate’s version and{' '}
            {count(d.all.bicam.n)} first in the bicam report.
          </>
        }
        note={<>An insertion here is a project or line the NEP has no amount for: a difference between documents, not an accusation and not proof of wrongdoing. A new line can be budget moved from another heading, and some may be a project renamed or moved that our matching didn’t find. None of the documents say who asked for any of them.</>}
      />
      <main className="nep-main hgab-fa-main bci-main">
        <p className="hgab-fa-asof">
          The bicameral conference committee report (ratified 23 December 2026) against the Senate’s third reading, House Bill 10858 and the FY2027
          NEP. Built {d.built_at.slice(0, 10)}.
        </p>

        <ul className="hgab-fa-tiles bco-fa-tiles" aria-label="Key figures">
          <li className="hgab-fa-tile"><b>{count(total.n)}</b><span>In the bicam report, no NEP amount</span><small>{B(total.bicam)}; {count(fundedAll(d.lists, null).n)} in the four project lists</small></li>
          {INSERTION_ORIGINS.map((o) => {
            const t = d.all[o];
            const f = funded(t);
            return (
              <li key={o} className={`hgab-fa-tile bci-tile is-${o}`}>
                <b>{count(f.n)}</b>
                <span>First in {FIRST_IN[o]}</span>
                <small>
                  {B(f.bicam)} in the report
                  {o === 'house' && t.restored.n > 0 && <>; {count(t.restored.n)} the Senate had removed</>}
                  {t.dropped.n > 0 && <>; {count(t.dropped.n)} more left out</>}
                </small>
              </li>
            );
          })}
        </ul>

        <div className="nep-tabs bci-tabs" role="tablist" aria-label="Insertions by list" id="bci-tabs">
          <button type="button" role="tab" aria-selected={view === 'overview'} className={view === 'overview' ? 'is-active' : ''} onClick={() => go('overview')}>
            Overview
          </button>
          {INSERTION_TABS.map((k) => {
            const t = d.tabs.find((x) => x.key === k)!;
            return (
              <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? 'is-active' : ''} onClick={() => go(k)}>
                {INSERTION_TAB_LABEL[k]} <span className="bci-tab-n">{count(fundedAll(t.origins, from).n)}</span>
              </button>
            );
          })}
        </div>
        <OriginFilter from={from} set={(o) => set({ from: o })} counts={counts} />

        {view === 'overview' || !tab
          ? <Overview d={d} rows={rows} from={from} go={go} />
          : <TabView key={`${tab.key}:${from ?? ''}`} t={tab} d={d} rows={rows} from={from} />}

        <section className="nep-section bci-section" aria-labelledby="bci-how">
          <SectionHead headline={<span id="bci-how">How we read it</span>} />
          <ul className="sda-how bci-how">
            <li>
              <b>An insertion</b> is a project or line the NEP (the President’s proposal) has no amount for that a later version funds. It counts once,
              under the first version with an amount for it: the House bill (third reading); else the Senate’s version (third reading); else the bicam
              report, where the program pages label it “Bicam report only”.
            </li>
            <li>
              <b>In the bicam report</b> means the report funds it. A House insertion the Senate’s version removed and the report funds again is
              “removed by the Senate, restored in the report”. One the report doesn’t fund is “not in the bicam report”; it shows the amount in its
              version.
            </li>
            <li>
              <b>Renamed or moved projects.</b> Where a version prints another’s project in other words, or splits it, we link it to that project,
              checked against the printed page, and it is not counted as an insertion. Some may still be a project renamed or moved that our matching
              didn’t find. Each one links its printed page, so it can be checked.
            </li>
            <li>
              <b>The four project lists</b> are the ones the report prints project by project: DPWH’s programs and projects (Volume I-C), and the
              farm-to-market roads, the Health Facilities Enhancement Program and the National Irrigation Administration’s projects (Volume I-B).
              <b> Other lines</b> are the rest of the department budgets: an expense class under a heading (a program, a project, a school’s
              allocation) the NEP has no amount for. A new line can be budget moved from another heading, not new budget.
            </li>
            <li>
              <b>Not counted:</b> unprogrammed appropriations (our NEP data doesn’t itemize them), the Senate’s change to an agency’s total that we can’t
              place on a line, projects the NEP had that a later version restored, and an expense class a version adds to a line the NEP already
              funds (the line is the NEP’s).
            </li>
            <li>
              <b>Amounts</b> are allocations, not spending. Page numbers are the PDF pages of each document.
            </li>
          </ul>
          <HgabDetails>
            <p>Checks run when the file was built (the build stops if one fails):</p>
            <ul className="hgab-fa-codes">
              {d.checks.map((c) => <li key={c}>{c}</li>)}
            </ul>
            <p>
              <a href={dataUrl(BICAM_INSERTIONS_CSV_PATH)} download={BICAM_INSERTIONS_CSV_NAME}>Download CSV</a>: every insertion, a row each, with its list,
              the version it was first in, whether the bicam report funds it, place, program line, department and agency, expense class, the
              House, Senate and bicam amounts and a page.
            </p>
          </HgabDetails>
        </section>

        <PageChanges changes={PAGE_CHANGES} className="bco-changes" />
        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}
