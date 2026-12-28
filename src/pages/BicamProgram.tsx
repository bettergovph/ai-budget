/**
 * `/bicam/2027/:program` (dpwh, fmr, hfep, nia): one project list in the bicameral conference committee report, as the
 * Senate's program pages (SenateProgram.tsx; Jason, 2026-12-23: "Those are table view, reports, charts, summaries per
 * particular annex. See our senate version's pages for references"). Views (`?view=`):
 *   overview   totals, the House bill → bicam bars, what the report did to each project (by label), by region, by
 *              program line (HFEP: kind of budget), by office
 *   projects   every project, queried in the browser with DuckDB-Wasm over bicam/2027/programs/<program>/projects.parquet;
 *              filters and paging in the URL so a view can be shared; CSV of what is filtered
 * Data: scripts/bicam/build_programs.py. "vs House bill" is the report minus the House bill.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { PageChanges } from '../components/PageChanges';
import type { PageChange } from '../lib/page-changes';
import { SectionHead } from '../components/shared';
import { KpiStrip, SkeletonRows } from '../components/Nep2027Bits';
import { SignedChange } from '../components/SenateBits';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice, ProgramBars } from '../components/BicamBits';
import { Check, Dropdown, PanelFoot } from '../components/FilterDropdown';
import { runQuery } from '../lib/duckdb';
import { downloadCsv } from '../lib/csv';
import * as fmt from '../lib/format';
import { pageMeta } from '../lib/seo';
import { datasetPath } from '../lib/hgab';
import { sqlStr } from '../lib/hgab-query';
import { pdfHref } from '../lib/bicam';
import { getJson } from '../lib/hgab';
import { dataUrl } from '../lib/data-url';
import { REVIEW_ROOT } from '../lib/hgab-review';
import { BICAM_CHANGES, BICAM_CHANGE_LABEL, BICAM_CHANGE_NOTE, BICAM_DOCUMENTS_PATH, PORTAL_SOURCE, type BicamChange } from '../lib/hgab-house-portal';
import { senateProgramPath, type SenateStatus } from '../lib/senate';
import { BICAM_PROGRAM_NAME, bicamDocUrl, type BicamProgramKey } from '../lib/bicam-section';
import {
  BICAM_PROGRAM_TITLE, BICAM_PROGRAM_VIEWS, PROGRAM_DEPT, PROGRAM_MOVE_GROUPS, NOT_IN_BICAM, PROGRAM_MOVE_LABEL, PROGRAM_MOVE_SHORT, PROGRAM_MOVE_TITLE,
  bicamItemPath, bicamProgramList, bicamProgramPath, bicamProgramParquet, loadBicamProgram,
  type BicamProgramSummary, type BicamProgramView, type ProgramDim, type ProgramMove,
} from '../lib/bicam-programs';
import '../nep2027.css';
import '../hgab-explorer.css';
import '../hgab-dataset.css';
import '../bicam.css';
import '../bicam-section.css';

const VIEWS: readonly BicamProgramView[] = BICAM_PROGRAM_VIEWS.map((v) => v.key);
/** The report's volume for each list: DPWH's projects are Volume I-C, the other three Volume I-B's lists. */
const REPORT_DOC: Record<BicamProgramKey, string> = { dpwh: 'gaa2027-vol-ic', fmr: 'gaa2027-vol-ib', hfep: 'gaa2027-vol-ib', nia: 'gaa2027-vol-ib' };
const REPORT_DOC_NAME: Record<BicamProgramKey, string> = { dpwh: 'Volume I-C', fmr: 'Volume I-B', hfep: 'Volume I-B', nia: 'Volume I-B' };
const n = (v: number) => v.toLocaleString();
const signed = (v: number | null) => (v == null ? '—' : v === 0 ? '0' : `${v > 0 ? '+' : '−'}${fmt.shortPhp(Math.abs(v))}`);
function changeKpi(label: string, v: number, base: number, what: string) {
  const pct = base ? ` · ${v > 0 ? '+' : v < 0 ? '−' : ''}${(Math.abs(v / base) * 100).toFixed(1)}%` : '';
  return { label, value: signed(v), tone: v ? (v > 0 ? ('up' as const) : ('down' as const)) : undefined, sub: `the report minus ${what}${pct}` };
}

/** Corrections to figures this page has shown, per program, newest first. */
const PAGE_CHANGES: Partial<Record<BicamProgramKey, readonly PageChange[]>> = {
  dpwh: [
    {
      date: '2026-12-27',
      text: '16 bicam report lines (₱477M) we had counted as projects only the report has are House bill or Senate projects the report prints in other words. A second check found them (fuzzy: typos, abbreviations, every office), and each was checked against the report’s, the House bill’s and the Senate’s pages. They now count as that project, which shows the report’s wording. Five are Senate insertions in Tarlac (the Basil, Balaoang 2, Barang, Cadaoang and Camiling bridges, ₱108M), which the Senate’s list prints in capitals and the report by bridge code: now Senate insertions kept. Four sit under another office in the report and keep the House bill’s: Guimbal’s ₱30M multi-purpose building (the report’s Iloilo 1st DEO, the House bill’s Capiz 2nd), the Colambutan–Mitugas–Gala Road in Tudela (₱150M; the report’s Central Office, the House bill’s Misamis Occidental 2nd DEO), the East Bank Road box culvert in Pasig (₱5M; the report’s Metro Manila 1st DEO) and Batasan Bata, San Miguel (₱20M; the report’s Bulacan 3rd DEO), both the Central Office’s in the House bill. Only in the report: 459 projects (₱15.42B), was 475 (₱15.90B). Projects: 19,138, was 19,154. Restored from House: 3,335, was 3,333. Senate insertions kept: 1,067, was 1,062. The DPWH total doesn’t change.',
    },
    {
      date: '2026-12-24',
      text: 'By program line now follows the report: each project sits under the heading the report prints it under, and every program equals the report’s printed total. It followed the House bill’s and the Senate’s headings, which put foreign-assisted projects under their program: Network Development read ₱113.75B, now ₱100.98B as printed. Foreign-assisted projects are their own line (29 projects, ₱15.65B), as are locally funded projects (₱8.09B). The NEP, House bill and Senate columns move with their projects. The DPWH total doesn’t change.',
    },
    {
      date: '2026-12-24',
      text: 'A project in Bacolod City (₱302.1M, drainage along Luzuriaga, Palanca and Burgos Streets) was named “Oriental”: the Senate’s 2nd and 3rd reading lists carried that word over from the next line. It now has the report’s name, as printed. No amount changes.',
    },
    {
      date: '2026-12-24',
      text: 'Two House bill projects that our House data shows as one row are two lines in the report as well, and now keep their House amounts. Banga Pantar, Marantao (₱150M, printed as two ₱75M lines on one page) was shown cut to ₱75M, with its second line among the projects only the report has. Poblacion West, Taysan (₱25M, printed as ₱15M and ₱10M) was shown cut to ₱15M, with the ₱10M as the NEP’s line put back. Only in the report: 475 projects (₱15.90B), was 476 (₱15.97B); NEP lines put back: 38, was 39. The report page on the 475 projects only the report has, and on 49 projects that take the page of a report line printed in other words, opened the page after the one that prints them; they now open the right page. The DPWH total doesn’t change.',
    },
    {
      date: '2026-12-23',
      text: '51 bicam report lines (₱2.86B) we had counted as projects only the report has are House bill, Senate or NEP projects the report prints in other words or as several lines (checked against its pages). They now count as that project, which shows the report’s wording, instead of a removed project plus a new one. Only in the report: 476 projects (₱15.97B), was 527 (₱18.83B); for example, Candoni–Sipalay Road K0161 (₱40.6M) reads the same as the House bill, no longer removed. The DPWH total doesn’t change.',
    },
  ],
  fmr: [{ date: '2026-12-24', text: 'The report page on the 50 farm-to-market roads only the report has opened the page after the one that prints them; they now open the right page. No amount changes.' }],
  hfep: [
    {
      date: '2026-12-28',
      text: 'Each facility now follows the report per component (infrastructure or medical equipment), after a colleague’s cross-check. Only in the report: 4 (₱325M), was 4 (₱310M), now under their program, not “Not recorded”: Lucena City Hospital (₱250M, equipment), Miagao Iloilo Dialysis Center (₱20M), Davao de Oro Provincial Hospital - Montevista’s ₱25M of infrastructure (the Senate’s version funds only its ₱75M of equipment, which the report keeps; we had ₱100M on the equipment) and Ospital ng Maynila’s ₱30M of equipment (the Senate’s ₱30M of infrastructure is now removed). Northwestern Cagayan District Hospital (₱30M) and Eversley Childs Sanitarium’s halfway house (₱10M), counted as only in the report, are Senate insertions kept: our reading of the Senate’s version had added them to Northwestern Cagayan General Hospital (Senate ₱80M, now ₱50M) and Eversley Childs Sanitarium and General Hospital (₱35M, now ₱25M). Four Senate lines shown as removed are raises to House bill facilities: Teresita L. Jalandoni Provincial Hospital (Senate ₱100M, was ₱50M; bicam ₱75M), Lanao del Norte Provincial Hospital - Baroy (₱51.75M, was ₱1.75M), Sta. Rosa City Community Hospital (₱50M, was ₱30M) and Dauis Super Health Center (₱6.75M, was ₱1.75M). Tagbuelan Cebu Polyclinic (₱2.5M) is the NEP’s Tabuelan line, now restored. Quezon Provincial Hospital Network’s ₱80M is its infrastructure and ₱100M its equipment, the other way around before. Projects: 960, was 963. The HFEP total doesn’t change.',
    },
    { date: '2026-12-24', text: 'The report page on the 4 projects only the report has opened the page after the one that prints them; they now open the right page. No amount changes.' },
  ],
  nia: [{ date: '2026-12-24', text: 'The report page on the 71 projects only the report has opened the page after the one that prints them; they now open the right page. No amount changes.' }],
};

export default function BicamProgram({ k }: { k: BicamProgramKey }) {
  const [params] = useSearchParams();
  const view = (VIEWS as readonly string[]).includes(params.get('view') ?? '') ? (params.get('view') as BicamProgramView) : 'overview';
  const [s, setS] = useState<{ k: BicamProgramKey; sum: BicamProgramSummary | null; err: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    loadBicamProgram(k)
      .then((sum) => { if (live) setS({ k, sum, err: null }); })
      .catch((e) => { if (live) setS({ k, sum: null, err: String(e?.message || e) }); });
    return () => { live = false; };
  }, [k]);
  useEffect(() => { document.title = pageMeta(bicamProgramPath(k, view)).title; }, [k, view]);
  const cur = s?.k === k ? s : null;
  if (cur?.err) return <BicamError message={cur.err} />;
  if (!cur?.sum) return <BicamLoading what={`${BICAM_PROGRAM_NAME[k]} in the bicam report`} />;
  const sum = cur.sum;
  const viewLabel = BICAM_PROGRAM_VIEWS.find((v) => v.key === view)?.label ?? 'Overview';
  const crumb = view === 'overview' ? sum.agency : (
    <>
      <Link to={bicamProgramPath(k)}>{sum.agency}</Link>
      <span className="hgab-crumb-sep" aria-hidden="true">·</span>
      <span className="hgab-crumb-here">{viewLabel}</span>
    </>
  );
  const m = sum.moves;
  const c = (x: ProgramMove) => m[x]?.count ?? 0;
  // [label, one, many]: "1 stays removed", "204 stay removed".
  const facts = ([
    ['put_back', 'restored from House after the Senate removed it', 'restored from House after the Senate removed them'],
    ['kept_insertion', 'Senate insertion kept', 'Senate insertions kept'],
    ['added', 'only in the report', 'only in the report'],
    ['stays_removed', 'stays removed', 'stay removed'],
    ['removed', 'Senate project removed in the bicam', 'Senate projects removed in the bicam'],
  ] as Array<[ProgramMove, string, string]>).filter(([x]) => c(x)).map(([x, one, many]) => `${n(c(x))} ${c(x) === 1 ? one : many}`);
  return (
    <>
      <BicamHeader
        crumb={BICAM_PROGRAM_NAME[k]}
        compiledMeta={`${fmt.shortPhp(sum.bicam_php)} · bicam report · ${fmt.shortPhp(sum.house_php)} House bill`}
        heroBlend={view === 'overview'}
      />
      <BicamHero
        compact={view !== 'overview'}
        crumb={crumb}
        title={`${BICAM_PROGRAM_TITLE[k]} in the bicam report`}
        dek={
          <>
            ₱{fmt.shortPhp(sum.house_php)} in the House bill, ₱{fmt.shortPhp(sum.senate_php)} in the Senate, ₱{fmt.shortPhp(sum.bicam_php)} in
            the bicam report. {n(sum.changed)} of {n(sum.count)} projects end with another amount than the House bill’s{facts.length ? ` (${facts.join(', ')})` : ''}.
          </>
        }
      />
      <main className="nep-main hgab-ex-main">
        {view === 'overview' ? <OverviewView k={k} sum={sum} /> : <ProjectsView k={k} v={sum.built_at} />}
        <PageChanges changes={PAGE_CHANGES[k] ?? []} className="bco-changes" />
        <p className="nep-provenance">
          From the bicam report’s <a href={bicamDocUrl(REPORT_DOC[k])} target="_blank" rel="noreferrer">{REPORT_DOC_NAME[k]}</a>, matched to the
          House bill’s and the Senate’s projects: <Link to={datasetPath(k)}>{BICAM_PROGRAM_NAME[k]} in the House bill</Link>,{' '}
          <Link to={senateProgramPath(k)}>in the Senate</Link>, and line by line in the <Link to={`/bicam/2027/annex/${k}`}>Browser</Link>. Built {sum.built_at.slice(0, 10)}.
        </p>
        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}

function OverviewView({ k, sum }: { k: BicamProgramKey; sum: BicamProgramSummary }) {
  const bars = { house: sum.house_php, bicam: sum.bicam_php, ...sum.parts };
  return (
    <>
      <div className="senate-kpi6"><KpiStrip
        items={[
          { label: 'NEP', value: fmt.shortPhp(sum.nep_php), sub: 'every NEP project, with those the House bill doesn’t have' },
          { label: 'House bill', value: fmt.shortPhp(sum.house_php) },
          { label: 'Senate', value: fmt.shortPhp(sum.senate_php), sub: 'third reading' },
          { label: 'Bicam report', value: fmt.shortPhp(sum.bicam_php), sub: `${n(sum.count)} projects` },
          changeKpi('vs House bill', sum.bicam_php - sum.house_php, sum.house_php, 'the House bill'),
          changeKpi('vs Senate', sum.bicam_php - sum.senate_php, sum.senate_php, 'the Senate'),
        ]}
      /></div>
      <section className="nep-section">
        <SectionHead
          eyebrow="The House bill → the bicam report"
          headline="What the report keeps, removes and adds"
          dek="Both versions on one scale: grey is what the report keeps of the House bill’s projects; red, what it removes or reduces; the colours on the report’s bar, what it adds."
        />
        <div className="bco-bars-card">
          <p className="senate-pc-total">
            <span>House bill <b>{fmt.shortPhp(sum.house_php)}</b></span>
            <span aria-hidden="true">→</span>
            <span>Bicam <b>{fmt.shortPhp(sum.bicam_php)}</b></span>
            <SignedChange v={sum.bicam_php - sum.house_php} base={sum.house_php} />
          </p>
          <ProgramBars p={bars} nepN={sum.parts.nep_put_back.n} />
          {sum.parts.senate_added_dropped.n > 0 && (
            <p className="senate-pc-nep">
              <Link to={bicamProgramList(k, 'mv', 'removed')}>{n(sum.parts.senate_added_dropped.n)} Senate {sum.parts.senate_added_dropped.n === 1 ? 'insertion' : 'insertions'}</Link>{' '}
              ({fmt.shortPhp(sum.parts.senate_added_dropped.senate)} in the Senate) are not in the report.
            </p>
          )}
        </div>
      </section>
      <section className="nep-section">
        <SectionHead
          eyebrow="What the bicam did to each project"
          headline="Every project, by its bicam label"
          dek="The labels the Browser and the project list filter by: what the report did with the House bill’s and the Senate’s versions of each project."
        />
        <div className="nep-table-wrap">
          <table className="nep-table bco-moves">
            <thead><tr><th>Label</th><th className="num">Projects</th><th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th><th className="num">Bicam report</th><th className="num">vs House bill</th><th>What it means</th></tr></thead>
            <tbody>
              {PROGRAM_MOVE_GROUPS.map((g) => {
                const keys = g.keys.filter((x) => sum.moves[x]);
                if (!keys.length) return null;
                return [
                  <tr key={g.title} className="bco-group"><th colSpan={8} scope="rowgroup">{g.title}</th></tr>,
                  ...keys.map((x) => {
                    const t = sum.moves[x]!;
                    return (
                      <tr key={x}>
                        <td><Link to={bicamProgramList(k, 'mv', x)}><MoveChip move={x} /></Link></td>
                        <td className="num">{n(t.count)}</td>
                        <td className="num nep-td-base">{fmt.shortPhp(t.nep_php)}</td>
                        <td className="num nep-td-base">{fmt.shortPhp(t.house_php)}</td>
                        <td className="num nep-td-base">{fmt.shortPhp(t.senate_php)}</td>
                        <td className="num nep-td-amt">{fmt.shortPhp(t.bicam_php)}</td>
                        <td className="num"><SignedChange v={t.bicam_php - t.house_php} base={t.house_php} /></td>
                        <td className="hgab-ex-sub">{PROGRAM_MOVE_TITLE[x]}</td>
                      </tr>
                    );
                  }),
                ];
              })}
            </tbody>
          </table>
        </div>
      </section>
      <DimTable title="By region" rows={sum.regions} k={k} param="region" />
      <DimTable title={k === 'hfep' ? 'By kind of budget' : 'By program line'} rows={sum.programs} k={k} param={k === 'hfep' ? 'pap' : 'program'} />
      {sum.offices && <DimTable title="By office" rows={sum.offices.slice(0, 40)} k={k} param="office" note="The 40 offices with the biggest budgets; filter Projects for the rest." />}
    </>
  );
}

/** A bicam label as the Browser shows it; "same" and "NEP only" muted. */
function MoveChip({ move }: { move: ProgramMove }) {
  const cls = move === 'same' ? 'bc-chip' : move === 'nep_only' ? 'bc-chip bc-st-nep_only' : `bc-chip bc-mv bc-mv-${move}`;
  return <span className={cls} title={PROGRAM_MOVE_TITLE[move]}>{PROGRAM_MOVE_LABEL[move]}</span>;
}

/** The change against the House bill as a bar either side of a centre line, on the table's scale. */
function DivergingBar({ v, max }: { v: number; max: number }) {
  const w = max ? `${(Math.abs(v) / max) * 50}%` : '0';
  return (
    <span className="bco-dbar" aria-hidden="true">
      {v !== 0 && <i className={v < 0 ? 'is-neg' : 'is-pos'} style={{ width: w }} />}
    </span>
  );
}

function DimTable({ title, rows, k, param, note }: { title: string; rows: ProgramDim[]; k: BicamProgramKey; param: string; note?: string }) {
  const max = Math.max(0, ...rows.map((r) => Math.abs(r.bicam_php - r.house_php)));
  return (
    <section className="nep-section">
      <SectionHead eyebrow="Breakdown" headline={title} dek={note} />
      <div className="nep-table-wrap">
        <table className="nep-table">
          <thead>
            <tr>
              <th className="nep-th-name">{title.replace(/^By /, '').replace(/^./, (x) => x.toUpperCase())}</th>
              <th className="num">NEP</th><th className="num">House bill</th><th className="num">Senate</th><th className="num">Bicam report</th>
              <th className="num">vs House bill</th><th className="bco-dbar-th" aria-label="Change against the House bill, as a bar" />
              <th className="num">vs Senate</th><th className="num">Projects changed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="nep-td-name"><Link to={bicamProgramList(k, param, r.label)}>{r.label}</Link></td>
                <td className="num nep-td-base">{fmt.shortPhp(r.nep_php)}</td>
                <td className="num nep-td-base">{fmt.shortPhp(r.house_php)}</td>
                <td className="num nep-td-base">{fmt.shortPhp(r.senate_php)}</td>
                <td className="num nep-td-amt">{fmt.shortPhp(r.bicam_php)}</td>
                <td className="num"><SignedChange v={r.bicam_php - r.house_php} base={r.house_php} /></td>
                <td><DivergingBar v={r.bicam_php - r.house_php} max={max} /></td>
                <td className="num"><SignedChange v={r.bicam_php - r.senate_php} base={r.senate_php} /></td>
                <td className="num">{n(r.changed)} of {n(r.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---- Projects -------------------------------------------------------------------------------------------------------

const PAGE = 50;
type SortKey = 'house' | 'senate' | 'bicam' | 'change' | 'vssenate' | 'title';
const SORT_SQL: Record<SortKey, string> = {
  house: 'house_php', senate: 'senate_php', bicam: 'bicam_php', change: 'change_php', vssenate: 'vs_senate_php', title: 'title',
};
interface Row {
  id: string; title: string; hb_title: string | null; region: string | null; office: string | null; program: string | null; pap: string | null;
  nep_php: number | null; house_php: number | null; senate_php: number | null; bicam_php: number | null; change_php: number; vs_senate_php: number;
  move: ProgramMove | null; senate_status: SenateStatus | null; only_report: boolean;
  nep_doc: string | null; nep_page: number | null; house_doc: string | null; house_page: number | null;
  senate_doc: string | null; senate_page: number | null; bicam_doc: string | null; bicam_page: number | null;
  /** How the bicam report prints it, when it reworded it; or the number of lines, when it split it (none in older data). */
  report_title?: string | null; report_lines?: number | null;
  /** DPWH only: its documents and red flag at the bicam stage (hgab/2027/documents/bicam.parquet, since 2026-12-28). */
  key_docs?: number | null; red_flag?: boolean | null; doc_change?: BicamChange | null; hgab_ids?: string[] | null;
}
const num = (v: unknown) => (v == null ? null : Number(v));
const row = (r: Record<string, unknown>): Row => ({
  ...(r as unknown as Row),
  nep_php: num(r.nep_php), house_php: num(r.house_php), senate_php: num(r.senate_php), bicam_php: num(r.bicam_php),
  change_php: Number(r.change_php ?? 0), vs_senate_php: Number(r.vs_senate_php ?? 0),
  nep_page: num(r.nep_page), house_page: num(r.house_page), senate_page: num(r.senate_page), bicam_page: num(r.bicam_page),
  report_lines: num(r.report_lines), key_docs: num(r.key_docs),
  hgab_ids: Array.isArray(r.hgab_ids) ? (r.hgab_ids as unknown[]).map(String) : r.hgab_ids && typeof (r.hgab_ids as { toArray?: () => unknown[] }).toArray === 'function' ? (r.hgab_ids as { toArray: () => unknown[] }).toArray().map(String) : null,
});

/**
 * DPWH's documents at the bicam stage (src/lib/hgab-house-portal.ts): the documents builder's bicam.parquet, versioned by
 * the documents manifest's MD5 (R2 caches parquet a day). `undefined` while it loads, null when there is none (other
 * programs, or the manifest didn't load: the list works without it).
 */
function useBicamDocs(k: BicamProgramKey): string | null | undefined {
  const [got, setGot] = useState<{ k: BicamProgramKey; url: string | null } | null>(null);
  useEffect(() => {
    if (k !== 'dpwh') return;
    let live = true;
    getJson<{ outputs?: Record<string, { md5: string }> }>(dataUrl('hgab/2027/documents/manifest.json'), 'Failed to load the documents manifest')
      .then((m) => {
        const md5 = m.outputs?.['bicam.parquet']?.md5;
        const u = md5 ? `${dataUrl(BICAM_DOCUMENTS_PATH_FULL)}?v=${md5}` : null;
        if (live) setGot({ k, url: u && !u.startsWith('http') ? `${window.location.origin}${u}` : u });
      })
      .catch(() => { if (live) setGot({ k, url: null }); });
    return () => { live = false; };
  }, [k]);
  if (k !== 'dpwh') return null;
  return got?.k === k ? got.url : undefined;
}
const BICAM_DOCUMENTS_PATH_FULL = `hgab/2027/${BICAM_DOCUMENTS_PATH}`;

function ProjectsView({ k, v }: { k: BicamProgramKey; v: string }) {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  // Several values each, as the reviewer's filters: `region=Region I|Region II`, `mv=put_back,stays_removed` (the Browser's).
  const regionsOn = useMemo(() => (params.get('region') ?? '').split('|').filter(Boolean), [params]);
  const moves = useMemo(() => (params.get('mv') ?? '').split(',').filter(Boolean), [params]);
  const program = params.get('program') ?? '';
  const pap = params.get('pap') ?? '';
  const office = params.get('office') ?? '';
  // "Bicam only", on by default (Jason, 2026-12-23: "a "Bicam only" filter for the projects that were in the budget to
  // prevent confusion and it should be toggled by default"): projects with a budget in the report; `all=1` adds the rest.
  const bicamOnly = params.get('all') !== '1';
  const sort = ((params.get('sort') ?? 'change') in SORT_SQL ? params.get('sort') ?? 'change' : 'change') as SortKey;
  const dir = params.get('dir') === 'desc' ? 'desc' : params.get('dir') === 'asc' ? 'asc' : (sort === 'change' || sort === 'vssenate' || sort === 'title' ? 'asc' : 'desc');
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const set = (kv: Record<string, string | null>) => {
    const nx = new URLSearchParams(params);
    for (const [a, b] of Object.entries(kv)) { if (b == null || b === '') nx.delete(a); else nx.set(a, b); }
    if (!('page' in kv)) nx.delete('page');
    setParams(nx, { replace: true });
  };
  const url = bicamProgramParquet(k, v);
  const docsUrl = useBicamDocs(k);
  // DPWH: each line beside its documents at the bicam stage (a left join: lines outside the House bill have none).
  const source = docsUrl
    ? `(SELECT p.*, d.key_docs, d.red_flag, d.change AS doc_change, d.hgab_ids FROM read_parquet(${sqlStr(url)}) p LEFT JOIN read_parquet(${sqlStr(docsUrl)}) d USING (id))`
    : `read_parquet(${sqlStr(url)})`;
  const docChanges = useMemo(() => (params.get('dc') ?? '').split(',').filter((x): x is BicamChange => (BICAM_CHANGES as readonly string[]).includes(x)), [params]);
  const redOnly = params.get('rf') === '1';
  // Every filter but `skip`: a filter's options are counted against the others, as in the reviewer.
  const whereOf = useCallback((skip?: 'region' | 'mv' | 'bicam' | 'dc') => {
    const w: string[] = [];
    if (docsUrl && docChanges.length && skip !== 'dc') w.push(`doc_change IN (${docChanges.map(sqlStr).join(', ')})`);
    if (docsUrl && redOnly && skip !== 'dc') w.push('red_flag');
    if (bicamOnly && skip !== 'bicam') w.push('bicam_php IS NOT NULL');
    for (const word of q.toLowerCase().split(/\s+/).filter(Boolean)) w.push(`search_text LIKE ${sqlStr(`%${word.replace(/[%_]/g, '')}%`)}`);
    if (moves.length && skip !== 'mv') w.push(`move IN (${moves.map(sqlStr).join(', ')})`);
    if (regionsOn.length && skip !== 'region') w.push(`coalesce(region, 'Not recorded') IN (${regionsOn.map(sqlStr).join(', ')})`);
    if (program) w.push(`coalesce(program, 'Not recorded') = ${sqlStr(program)}`);
    if (pap) w.push(`coalesce(pap, 'Not recorded') = ${sqlStr(pap)}`);
    // Several offices joined with '|' (the leaderboards link an office group serving shared districts).
    if (office) w.push(`coalesce(office, 'Not recorded') IN (${office.split('|').map(sqlStr).join(', ')})`);
    return w.length ? `WHERE ${w.join(' AND ')}` : '';
  }, [bicamOnly, q, moves, regionsOn, program, pap, office, docsUrl, docChanges, redOnly]);
  const where = useMemo(() => whereOf(), [whereOf]);
  type Total = { n: number; nep: number; house: number; senate: number; bicam: number; hidden: number };
  const [res, setRes] = useState<{ sig: string; rows: Row[]; total: Total } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [facets, setFacets] = useState<{ region: Map<string, number>; regionBase: number; mv: Map<string, number>; mvBase: number; dc: Map<string, number>; dcBase: number; red: number } | null>(null);
  const sig = `${source}|${where}|${sort}|${dir}|${page}`;
  useEffect(() => {
    if (docsUrl === undefined) return;
    let live = true;
    const src = source;
    const order = `${SORT_SQL[sort]} ${dir.toUpperCase()} NULLS LAST, id`;
    const inB = bicamOnly ? 'bicam_php IS NOT NULL' : 'true';
    Promise.all([
      runQuery<Record<string, unknown>>(`SELECT * EXCLUDE (search_text) FROM ${src} ${where} ORDER BY ${order} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`),
      // Over the other filters: the totals of what's shown, and how many "Bicam only" leaves out.
      runQuery<Record<string, unknown>>(`SELECT count(*) FILTER (WHERE ${inB}) n, sum(nep_php) FILTER (WHERE ${inB}) nep, sum(house_php) FILTER (WHERE ${inB}) house,
        sum(senate_php) FILTER (WHERE ${inB}) senate, sum(bicam_php) bicam, count(*) FILTER (WHERE NOT (${inB})) hidden FROM ${src} ${whereOf('bicam')}`),
    ])
      .then(([r, t]) => {
        if (!live) return;
        const tt = t.rows[0] ?? {};
        setRes({ sig, rows: r.rows.map(row), total: { n: Number(tt.n ?? 0), nep: Number(tt.nep ?? 0), house: Number(tt.house ?? 0), senate: Number(tt.senate ?? 0), bicam: Number(tt.bicam ?? 0), hidden: Number(tt.hidden ?? 0) } });
      })
      .catch((e) => { if (live) setErr(String(e?.message || e)); });
    return () => { live = false; };
  }, [source, docsUrl, where, whereOf, bicamOnly, sort, dir, page, sig]);
  useEffect(() => {
    if (docsUrl === undefined) return;
    let live = true;
    const src = source;
    Promise.all([
      runQuery<{ k: string; n: unknown }>(`SELECT coalesce(region, 'Not recorded') k, count(*) n FROM ${src} ${whereOf('region')} GROUP BY 1 ORDER BY 1`),
      runQuery<{ k: string; n: unknown }>(`SELECT move k, count(*) n FROM ${src} ${whereOf('mv')} GROUP BY 1`),
      docsUrl ? runQuery<{ k: string; n: unknown; red: unknown }>(`SELECT doc_change k, count(*) n, count(*) FILTER (WHERE red_flag) red FROM ${src} ${whereOf('dc')} GROUP BY 1`) : Promise.resolve({ rows: [] as Array<{ k: string; n: unknown; red: unknown }> }),
    ]).then(([a, b, c]) => {
      if (!live) return;
      const mp = (rows: Array<{ k: string; n: unknown }>) => new Map(rows.map((x) => [x.k, Number(x.n)]));
      const tot = (rows: Array<{ n: unknown }>) => rows.reduce((t, x) => t + Number(x.n), 0);
      setFacets({ region: mp(a.rows), regionBase: tot(a.rows), mv: mp(b.rows), mvBase: tot(b.rows), dc: mp(c.rows), dcBase: tot(c.rows), red: c.rows.reduce((t, x) => t + Number(x.red), 0) });
    }).catch(() => {});
    return () => { live = false; };
  }, [source, docsUrl, whereOf]);
  const toggle = (key: 'region' | 'mv', curr: string[], v: string) => {
    const next = curr.includes(v) ? curr.filter((x) => x !== v) : [...curr, v];
    set({ [key]: next.join(key === 'mv' ? ',' : '|') || null });
  };
  const exportCsv = async () => {
    const r = await runQuery<Record<string, unknown>>(`SELECT * EXCLUDE (search_text${docsUrl ? ', hgab_ids' : ''}) FROM ${source} ${where} ORDER BY ${SORT_SQL[sort]} ${dir.toUpperCase()} NULLS LAST, id`);
    const cols = ['id', 'title', 'hb_title', 'region', 'office', 'program', 'pap', 'nep_php', 'house_php', 'senate_php', 'bicam_php', 'change_php', 'vs_senate_php',
      'move', 'senate_status', 'only_report', 'nep_doc', 'nep_page', 'house_doc', 'house_page', 'senate_doc', 'senate_page', 'bicam_doc', 'bicam_page']
      .concat(r.rows[0] && 'report_title' in r.rows[0] ? ['report_title', 'report_lines'] : [])
      .concat(docsUrl ? ['key_docs', 'red_flag'] : []);
    const esc = (v: unknown) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const text = [[...cols, 'bicam_label', ...(docsUrl ? ['bicam_documents'] : [])].join(','), ...r.rows.map((x) => [...cols.map((c) => esc(typeof x[c] === 'bigint' ? Number(x[c]) : x[c])),
      esc(x.move ? PROGRAM_MOVE_LABEL[x.move as ProgramMove] : ''), ...(docsUrl ? [esc(x.doc_change ? BICAM_CHANGE_LABEL[x.doc_change as BicamChange] : '')] : [])].join(','))].join('\n');
    downloadCsv(`bicam-2027-${k}.csv`, text, { excelBom: true });
  };
  const head = (key: SortKey, text: string, cls = '') => {
    const on = sort === key;
    return (
      <th className={`${cls} ${on ? 'nep-th-active' : ''}`.trim()}>
        <button type="button" onClick={() => set({ sort: key, dir: on ? (dir === 'asc' ? 'desc' : 'asc') : null })}>
          {text}<span className="nep-sort-caret">{on ? (dir === 'asc' ? '▲' : '▼') : ''}</span>
        </button>
      </th>
    );
  };
  const cur = res?.sig === sig ? res : null;
  const pages = cur ? Math.max(1, Math.ceil(cur.total.n / PAGE)) : 1;
  const dash = <span className="hgab-ds-null">—</span>;
  const amt = (v: number | null) => (v != null ? fmt.shortPhp(v) : dash);
  const anyFilter = !bicamOnly || moves.length || regionsOn.length || q || program || pap || office || docChanges.length || redOnly;
  return (
    <section className="nep-section">
      <div className="senate-rv-bar">
        <div className="rv-filters" role="toolbar" aria-label="Filters">
          <span className="rv-filters-label" aria-hidden="true">Filter</span>
          <button type="button" className={`rv-hide ${bicamOnly ? 'is-on' : ''}`} aria-pressed={bicamOnly}
            title={bicamOnly ? 'Only projects with a budget in the bicam report. Turn off to also see the projects the House bill or the Senate had that the report leaves out.' : 'Show only the projects with a budget in the bicam report.'}
            onClick={() => set({ all: bicamOnly ? '1' : null, mv: bicamOnly ? params.get('mv') : moves.filter((x) => !NOT_IN_BICAM.has(x)).join(',') || null })}>
            <span aria-hidden="true">{bicamOnly ? '✓' : ''}</span> Bicam only{bicamOnly && cur && cur.total.hidden > 0 && <small title="projects left out">{n(cur.total.hidden)} hidden</small>}
          </button>
          <Dropdown label="Region" count={regionsOn.length} active={regionsOn.length > 0}>
            {[...(facets?.region.keys() ?? [])].map((x) => (
              <Check key={x} checked={regionsOn.includes(x)} onChange={() => toggle('region', regionsOn, x)} label={x}
                k={facets?.region.get(x) ?? 0} max={Math.max(1, facets?.regionBase ?? 1)} />
            ))}
            {regionsOn.length > 0 && <PanelFoot><span>Projects in any checked region.</span><button type="button" onClick={() => set({ region: null })}>Clear</button></PanelFoot>}
          </Dropdown>
          <Dropdown label="Bicam label" count={moves.length} active={moves.length > 0} wide>
            <div className="rv-dd-cols">
              {PROGRAM_MOVE_GROUPS.map((g) => (
                <div className="rv-dd-group" key={g.title}>
                  <h3>{g.title}</h3>
                  {g.keys.filter((x) => !bicamOnly || !NOT_IN_BICAM.has(x)).map((x) => (
                    <Check key={x} checked={moves.includes(x)} onChange={() => toggle('mv', moves, x)} label={PROGRAM_MOVE_LABEL[x]}
                      note={PROGRAM_MOVE_TITLE[x]} k={facets?.mv.get(x) ?? 0} max={Math.max(1, facets?.mvBase ?? 1)} />
                  ))}
                </div>
              ))}
            </div>
            <PanelFoot>
              <span>Projects with any checked label.{bicamOnly && ' Turn off “Bicam only” for the projects the report leaves out.'}</span>
              {moves.length > 0 && <button type="button" onClick={() => set({ mv: null })}>Clear</button>}
            </PanelFoot>
          </Dropdown>
          {docsUrl && (
            <Dropdown label="Documents" count={docChanges.length + (redOnly ? 1 : 0)} active={docChanges.length > 0 || redOnly} wide>
              <Check checked={redOnly} onChange={() => set({ rf: redOnly ? null : '1' })} label="Red flag: no key document, no file"
                note="The automatic red flag at the bicam stage." k={facets?.red ?? 0} max={Math.max(1, facets?.dcBase ?? 1)} />
              <h3 className="rv-dd-h">What changed at the bicam stage</h3>
              {BICAM_CHANGES.filter((c) => facets?.dc.get(c)).map((c) => (
                <Check key={c} checked={docChanges.includes(c)} onChange={() => set({ dc: (docChanges.includes(c) ? docChanges.filter((x) => x !== c) : [...docChanges, c]).join(',') || null })}
                  label={BICAM_CHANGE_LABEL[c]} note={BICAM_CHANGE_NOTE[c]} k={facets?.dc.get(c) ?? 0} max={Math.max(1, facets?.dcBase ?? 1)} />
              ))}
              <PanelFoot>
                <span>Documents as the House transparency portal lists them ({PORTAL_SOURCE.received}), against the House stage.</span>
                {(docChanges.length > 0 || redOnly) && <button type="button" onClick={() => set({ dc: null, rf: null })}>Clear</button>}
              </PanelFoot>
            </Dropdown>
          )}
          {(program || pap || office) && (
            <button type="button" className="rv-clear" onClick={() => set({ program: null, pap: null, office: null })}>
              {program || pap || office.split('|').join(' + ')} ✕
            </button>
          )}
          <form className="rv-filter-search" onSubmit={(e) => { e.preventDefault(); set({ q: (new FormData(e.currentTarget).get('q') as string) ?? '' }); }}>
            <input className="rv-input" type="search" name="q" placeholder="Search title, place, office" defaultValue={q} aria-label="Search projects (press Enter)" />
          </form>
          {anyFilter ? (
            <button type="button" className="rv-clear" onClick={() => set({ all: null, mv: null, region: null, q: null, program: null, pap: null, office: null, dc: null, rf: null })}>Clear all</button>
          ) : null}
        </div>
      </div>
      {err && <p className="nep-status-error">{err}</p>}
      <div className="senate-list-head">
        {cur ? (
          bicamOnly ? (
            <p className="nep-table-count">
              <b>{n(cur.total.n)}</b> projects in the bicam report · Bicam {fmt.shortPhp(cur.total.bicam)} · the same projects: NEP {fmt.shortPhp(cur.total.nep)}
              {' '}· House bill {fmt.shortPhp(cur.total.house)} · Senate {fmt.shortPhp(cur.total.senate)}
            </p>
          ) : (
          <p className="nep-table-count">
            <b>{n(cur.total.n)}</b> projects · NEP {fmt.shortPhp(cur.total.nep)} · House bill {fmt.shortPhp(cur.total.house)} · Senate {fmt.shortPhp(cur.total.senate)}
            {' '}· Bicam {fmt.shortPhp(cur.total.bicam)} (<SignedChange v={cur.total.bicam - cur.total.house} base={cur.total.house} /> vs the House bill,{' '}
            <SignedChange v={cur.total.bicam - cur.total.senate} base={cur.total.senate} /> vs the Senate)
          </p>
          )
        ) : <p className="nep-table-count">Counting…</p>}
        <button type="button" className="hgab-ex-csv" onClick={exportCsv}>CSV of these projects</button>
      </div>
      <div className="nep-table-wrap">
        <table className="nep-table hgab-ex-tree senate-proj-table">
          <thead>
            <tr>
              {head('title', 'Project', 'nep-th-name')}
              <th className="num">NEP</th>
              {head('house', 'House bill', 'num')}
              {head('senate', 'Senate', 'num')}
              {head('bicam', 'Bicam', 'num bco-col-bicam')}
              {head('change', 'vs House bill', 'num')}
              {head('vssenate', 'vs Senate', 'num')}
              {docsUrl && <th title="Key documents (of 5) at the bicam stage, and what changed since the House stage">Documents</th>}
              <th>Pages</th>
            </tr>
          </thead>
          <tbody>
            {!cur ? <SkeletonRows cols={docsUrl ? 9 : 8} rows={8} /> : cur.rows.map((r) => (
              <tr key={r.id}>
                <td className="hgab-ex-name">
                  <Link to={bicamItemPath(PROGRAM_DEPT[k], r.id)}>{r.title}</Link>
                  {r.move && PROGRAM_MOVE_SHORT[r.move] && (
                    <span className={`bc-chip bc-mv bc-mv-${r.move} bco-tag`} title={`${PROGRAM_MOVE_LABEL[r.move]}: ${PROGRAM_MOVE_TITLE[r.move]}`}>{PROGRAM_MOVE_SHORT[r.move]}</span>
                  )}
                  {r.hb_title && <span className="senate-rename">{r.hb_title}</span>}
                  {r.report_lines ? <span className="senate-rename bco-report-t">printed as {r.report_lines} lines</span>
                    : r.report_title && <span className="senate-rename bco-report-t">{r.report_title}</span>}
                  <span className="hgab-ex-sub">{[k === 'hfep' ? r.pap : k === 'dpwh' ? r.pap : null, r.office, r.region].filter(Boolean).join(' · ')}</span>
                </td>
                <td className="num nep-td-base">{amt(r.nep_php)}</td>
                <td className="num">{amt(r.house_php)}</td>
                <td className="num">{amt(r.senate_php)}</td>
                <td className="num bco-col-bicam"><strong>{amt(r.bicam_php)}</strong></td>
                <td className="num"><SignedChange v={r.change_php} base={r.house_php} /></td>
                <td className="num"><SignedChange v={r.vs_senate_php} base={r.senate_php} /></td>
                {docsUrl && <td><BicamDocs r={r} /></td>}
                <td><Pages r={r} /></td>
              </tr>
            ))}
            {cur && !cur.rows.length && <tr><td colSpan={docsUrl ? 9 : 8} className="nep-empty">No project matches.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="senate-pager">
        <button type="button" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>← Previous</button>
        <span>Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => set({ page: String(page + 1) })}>Next →</button>
      </div>
    </section>
  );
}

/** A DPWH line's documents at the bicam stage: key documents, the red flag, what changed; the reviewer for the files. */
function BicamDocs({ r }: { r: Row }) {
  const c = r.doc_change;
  if (!c) return <span className="hgab-ds-null">—</span>;
  if (c === 'new_in_bicam' || c === 'unchecked') return <span className="bco-docs is-quiet" title={BICAM_CHANGE_NOTE[c]}>{c === 'unchecked' ? 'Not checked' : 'Outside the check'}</span>;
  const h = r.hgab_ids?.[0];
  return (
    <span className="bco-docs" title={BICAM_CHANGE_NOTE[c]}>
      {h ? <a href={`${REVIEW_ROOT}?p=${encodeURIComponent(h)}`}>{r.key_docs ?? 0}/5</a> : <>{r.key_docs ?? 0}/5</>}
      {r.red_flag && <span className="bco-doc-flag">red flag</span>}
      <span className={`bco-doc-change is-${c}`}>{BICAM_CHANGE_LABEL[c]}</span>
    </span>
  );
}

function Pages({ r }: { r: Row }) {
  const links: ReactNode[] = [];
  const a = (key: string, doc: string | null, page: number | null, text: string, title: string) => {
    if (doc && page) links.push(<a key={key} href={pdfHref(doc, page)} target="_blank" rel="noopener noreferrer" title={title}>{text} p.{page}</a>);
  };
  a('n', r.nep_doc, r.nep_page, 'NEP', 'The NEP');
  a('h', r.house_doc, r.house_page, 'House', 'House Bill 10858, third reading');
  a('s', r.senate_doc, r.senate_page, 'Senate', 'The Senate’s version, third reading');
  a('b', r.bicam_doc, r.bicam_page, 'Bicam report', 'The bicameral conference committee report');
  if (!links.length) return <span className="hgab-ds-null">—</span>;
  return <span className="hgab-ds-pages senate-pages">{links}</span>;
}
