/**
 * `/senate/2027/report/<version>/*`: an executive report on one Senate version of the House bill (Jason, 2026-11-21:
 * "an executive report of what was changed and our analysis based on that data ... don't link it for now"), in the
 * shape of the House bill review report (HgabReviewReport.tsx: a bar, pages on the left, cards and tables; its styles,
 * hgab-review-report.css; Jason: "make it look like our hgab's review report"). Not in any menu or the sitemap, and
 * noindex. Every figure comes from the version's senate/2027/<key>/report.json (scripts/senate-cr/build_report.py),
 * which reads its published dataset (senate/2027/<key>/downloads/) and, for DPWH red flags and documents, the House
 * bill reviewer's index; its annexes' document keys from the version's overview.json.
 *
 * Pages are one version's (useSenateVersion): `/senate/2027/report` opens the newest; an address from before versions
 * (`/senate/2027/report/documents`) opens the committee report's page. Links to the Senate list pages and the explorer
 * stay unversioned: they show every version.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { SenateVersionSwitch } from '../components/SenateBits';
import * as fmt from '../lib/format';
import { cached, getJson, type DatasetKey } from '../lib/hgab';
import { dataUrl } from '../lib/data-url';
import { NAMED_TYPES } from '../lib/hgab-documents';
import { NAMED_MEANING, REVIEW_ROOT } from '../lib/hgab-review';
import { DOC_FROM, DOC_LEVEL_LABEL, SENATE_REPORT_DOC_FROM_LABEL as DOC_FROM_LABEL, SENATE_REPORT_DOC_FROM_NOTE as DOC_FROM_NOTE, type DocFrom } from '../lib/hgab-review-report';
import {
  SENATE_BASE, SENATE_EXPLORER_ROOT, SENATE_ROOT, loadSenateOverview, nameCase, senateListPath,
  senatePdfUrl, senateProgramPath, senateRecordPath, type SenateOverview,
} from '../lib/senate';
import { SENATE_VERSIONS, senateVersionPath, versionDate, type SenateVersion, type SenateVersionKey } from '../lib/senate-versions';
import { useSenateVersion } from '../lib/use-senate-version';
import '../hgab-review-report.css';
import '../senate.css';

// `prev` fields (build_report.py): the same figure in the version before this one, when there is one (second reading
// on: the committee report's). Absent on the committee report's own report.
interface Amt { house: number; increase: number; decrease: number; net: number; senate: number; prev?: number | null }
interface Dept extends Amt { no: string; name: string; nep: number | null; prev?: number | null }
/** `prev`: the line's amount in the earlier version: the House bill's when it didn't amend the line, null when the line didn't exist then. */
interface Line { department: string; agency: string | null; item: string | null; label: string; house: number | null; net: number; senate: number | null; status: string; page: number; prev?: number | null }
interface StatusSum { n: number; house: number | null; senate: number | null; change: number | null }
type StatusSums = Partial<Record<'cut' | 'reduced' | 'raised' | 'added' | 'restored' | 'renamed' | 'unchanged', StatusSum>>;
interface Program {
  house: number; senate: number; nep: number;
  status: StatusSums;
  replaces: number;
  house_inserted: { n: number; house: number; removed_n: number; removed: number };
  nep_proposed: { n: number; house: number; removed_n: number; removed: number };
  regions: Array<{ region: string; n: number; house: number; senate: number; removed_n: number; prev?: number | null }>;
  prev?: { house: number; senate: number; nep: number; status: StatusSums };
}
interface Mpb { n: number; house: number; senate: number; removed_n: number; removed: number; inserted_n: number; inserted: number; inserted_removed_n: number; inserted_removed: number }
interface CentralOffice { house: number; senate: number; removed_n: number; removed: number }
interface Profile { n: number; insertion_flag: number; five_plus_flags: number; avg_flags: number; no_key_document: number; all_five_documents: number }
/** Projects, their House bill and Senate budget, and those the Senate removes (cut to zero) with their House bill budget. */
interface DocCell { n: number; house: number; senate: number; removed_n: number; removed: number }
type DocLvl = 'complete' | 'partial' | 'none' | 'unchecked';
/** report.json `dpwh_documents` (build_report.py `documents`): the House bill review report's document counts, with the Senate's. */
interface Documents {
  projects: DocCell; checked: number; complete_at: number; reviewer_built_at: string | null;
  /** By the source counted: 5 of 5 down to 0 of 5 (checked projects), the levels, each key document with and without. */
  by: Record<DocFrom, { count: DocCell[]; levels: Record<DocLvl, DocCell>; types: Array<{ with: DocCell; without: DocCell }>; with_file: DocCell }>;
  sources: Record<'senate' | 'nep' | 'both' | 'none', DocCell>;
  insertion: Record<'insertion' | 'nep', Record<DocLvl, DocCell>>;
  regions: Array<{ region: string; all: DocCell; complete: DocCell; partial: DocCell; none: DocCell }>;
}
interface Report {
  built_at: string; dataset_built_at: string; source_commit: string | null;
  totals: Record<'total' | 'programmed' | 'unprogrammed' | 'departments' | 'spf', Amt>;
  departments: { changed: number; count: number; gains: Dept[]; cuts: Dept[] };
  big_lines: Line[]; unprogrammed_lines: Line[];
  programs: Record<DatasetKey, Program>;
  /** `pap` ("Foreign-assisted projects", ...) is absent in a report.json built before second reading. */
  dpwh_raised: Array<{ title: string; nep: number | null; house: number; senate: number; change: number; page: number; id: string; pap?: string | null; prev?: number | null }>;
  dpwh_program_lines: Array<{ line: string; n: number; house: number; senate: number; removed_n: number; prev?: number; prev_removed_n?: number }>;
  dpwh_mpb: Mpb & { prev?: Mpb };
  dpwh_flags: { removed: Profile; kept: Profile; in_reviewer: number; projects: number; prev?: { removed: Profile; kept: Profile; in_reviewer: number; projects: number } };
  /** Absent in a report.json built before 2026-11-27. */
  dpwh_documents?: Documents;
  /** The earlier version's `dpwh_documents`, row for row. */
  dpwh_documents_prev?: Documents;
  /** DPWH projects the Senate inserts (none in the committee report): absent in a report.json built before second reading. */
  dpwh_senate_inserted?: {
    restored_house_n?: number; adds_to_house_n?: number; undocumented_n?: number; undocumented?: number;
    n: number; senate: number; restored_n: number;
    largest: Array<{ title: string; office: string | null; region: string | null; senate: number; status: string; page: number | null; id: string; prev?: number | null }>;
    prev?: { n: number; senate: number; restored_n: number };
  };
  dpwh_offices: Array<{ office: string; districts: string[]; tier: string | null; removed_n: number; removed: number; house: number; prev_removed_n?: number; prev_removed?: number }>;
  dpwh_central_office: CentralOffice & { prev?: CentralOffice };
  hfep_kinds: Array<{ kind: string; n: number; change: number }>;
  provisions: { n: number; general: number; by_department: Array<{ department: string; n: number }>; prev_n?: number };
  checks: { run: number; passed: number; totals_run?: number; totals_passed?: number; page_links?: number; page_links_ok?: number };
  /** The version before this one (second reading on), whose figures the `prev` fields hold. */
  previous?: { key: SenateVersionKey; slug: string; label: string; short: string; name: string };
}

const loadReport = (v: SenateVersionKey) =>
  cached(`senate:${v}:report`, () => getJson<Report>(dataUrl(`${SENATE_BASE}/${v}/report.json`), 'Could not load the Senate report'));

/** One of the version's PDFs, by its role in versions.py (annex_a, dpwh, fmr, ...): its key and "Annex A-5". */
interface ReportDoc { key: string; label: string }
type VersionDocs = Partial<Record<string, ReportDoc>>;

/** The version's documents by role, from its overview.json (`version.documents`, versions.py). */
function versionDocs(o: SenateOverview): VersionDocs {
  const docs = (o as SenateOverview & { version?: { documents?: Array<{ key: string; role: string; title: string }> } }).version?.documents ?? [];
  return Object.fromEntries(docs.map((d) => [d.role, { key: d.key, label: d.title.split(':')[0] }]));
}

/** The version the report shows, for every page: its report addresses and its PDFs. */
interface ReportVersion {
  version: SenateVersion;
  /**
   * The version before it, when the report has its figures (`previous`): every Senate figure then reads stage by
   * stage, NEP → House bill → that version → this one (Jason, 2026-12-09: "add the CR column as well so we can see
   * the per stage").
   */
  prev: SenateVersion | null;
  /** A page of the report in this version; '' is the overview. */
  path: (slug: string) => string;
  /** A PDF of the version by role; the role's usual key when the overview doesn't list it. */
  doc: (role: string) => ReportDoc;
}
const ReportVersionContext = createContext<ReportVersion | null>(null);
const useReportVersion = () => useContext(ReportVersionContext)!;

const TITLE = 'What the Senate changed in the 2027 budget';
/** The report's pages, in the left-hand list; Overview's "In this report" repeats them with their notes. */
const PAGES: ReadonlyArray<{ slug: string; label: string; note: string }> = [
  { slug: '', label: 'Overview', note: '' },
  { slug: 'bill', label: 'The whole bill', note: 'The Senate’s totals and the departments that gain and lose the most.' },
  { slug: 'amendments', label: 'Largest amendments', note: 'The biggest single amounts the Senate changes, outside DPWH.' },
  { slug: 'unprogrammed', label: 'Unprogrammed', note: 'What the Senate takes out of unprogrammed appropriations, and puts in.' },
  { slug: 'programs', label: 'Infrastructure programs', note: 'DPWH, farm-to-market roads, irrigation and health facilities, project by project.' },
  { slug: 'dpwh', label: 'DPWH', note: 'Where the Senate’s DPWH cuts fall, and the projects it raises or inserts.' },
  { slug: 'offices', label: 'District offices', note: 'The district engineering offices that lose the most budget.' },
  { slug: 'red-flags', label: 'Red flags', note: 'Removed and kept DPWH projects, by red flags and documents.' },
  { slug: 'documents', label: 'Documents', note: 'DPWH projects by how many of the five key documents were found (5 of 5 to 0 of 5), and what the Senate did to them.' },
  { slug: 'provisions', label: 'Provisions', note: 'The Senate’s amendments to the bill’s provisions.' },
  { slug: 'about', label: 'About this report', note: 'What it does not say, and where every figure comes from.' },
];
const reportPath = (v: SenateVersion, slug: string) => senateVersionPath('report', v, slug || null);

const php = (v: number | null | undefined) => (v == null ? '—' : fmt.shortPhp(v));
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt.shortPhp(Math.abs(v))}`;
/** Trillions with three decimals: a whole-bill change of under a billion still shows. */
const trillion = (v: number) => `${(v / 1e12).toFixed(3)}T`;
const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '—');
const n = (v: number) => v.toLocaleString('en-US');
const PROGRAM_NAME: Record<DatasetKey, string> = {
  dpwh: 'DPWH projects', fmr: 'Farm-to-market roads (DA)', hfep: 'Health facilities (DOH HFEP)', nia: 'Irrigation (NIA)',
};
/** "the Senate committee report" → "The Senate committee report". */
const cap = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`;
const FAP = 'Foreign-assisted projects';

/** Keeps the page out of search results, beside the Worker's X-Robots-Tag. */
function useNoindex() {
  useEffect(() => {
    const m = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex, nofollow' });
    document.head.appendChild(m);
    return () => { m.remove(); };
  }, []);
}

export default function SenateReport() {
  useNoindex();
  const { version, rest, redirect } = useSenateVersion('report');
  const { search } = useLocation();
  const [s, setS] = useState<{ v: SenateVersionKey; r: Report | null; docs: VersionDocs; err: string | null } | null>(null);
  useEffect(() => {
    if (redirect) return;
    const v = version.key;
    let live = true;
    Promise.all([loadReport(v), loadSenateOverview(v)])
      .then(([r, o]) => { if (live) setS({ v, r, docs: versionDocs(o), err: null }); })
      .catch((e) => { if (live) setS({ v, r: null, docs: {}, err: String(e?.message || e) }); });
    return () => { live = false; };
  }, [version, redirect]);
  const page = rest.split('/')[0];
  useEffect(() => {
    window.scrollTo(0, 0);
    const pg = PAGES.find((x) => x.slug && x.slug === page);
    document.title = `${pg ? `${pg.label} · ` : ''}${TITLE} · ${version.label} · BetterGov.ph`;
  }, [page, version]);
  const cur = s?.v === version.key ? s : null;
  const ctx = useMemo<ReportVersion>(() => ({
    version,
    prev: cur?.r?.previous ? (SENATE_VERSIONS.find((x) => x.key === cur.r!.previous!.key) ?? null) : null,
    path: (slug) => reportPath(version, slug),
    doc: (role) => cur?.docs[role] ?? { key: `senate-${version.key}-${role.replace('_', '-')}`, label: role === 'annex_a' ? 'Annex A' : 'its annex' },
  }), [version, cur]);
  if (redirect) return <Navigate to={redirect} replace />;
  const r = cur?.r ?? null;
  const err = cur?.err ?? null;
  const asOf = r ? new Date(r.dataset_built_at).toLocaleString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }) : null;

  return (
    <ReportVersionContext.Provider value={ctx}>
      <div className="rr-app">
        <header className="rr-bar">
          <Link to="/" className="rr-brand"><img src="https://assets.bettergov.ph/logos/png/horizontal-primary.png" alt="BetterGov.ph" /></Link>
          <div className="rr-bar-title">
            <h1><Link to={reportPath(version, '')}>{TITLE}</Link></h1>
            <span>Executive report · FY2027 {version.name.replace(/^the /, '')} · HB 10858</span>
          </div>
          <nav className="rr-bar-links" aria-label="Report">
            <Link to={senateVersionPath('data', version)} className="rr-btn">Senate dataset</Link>
            <Link to={`${SENATE_ROOT}/overview`} className="rr-btn">Senate pages</Link>
          </nav>
        </header>
        <div className="rr-layout">
          <nav className="rr-toc" aria-label="Report pages">
            <p className="rr-toc-h">Pages</p>
            <ol>
              {PAGES.map((pg) => (
                <li key={pg.slug}>
                  <NavLink to={reportPath(version, pg.slug)} end={!pg.slug} className={({ isActive }) => (isActive ? 'is-on' : undefined)}>{pg.label}</NavLink>
                </li>
              ))}
            </ol>
          </nav>
          <main className="rr-main">
            <SenateVersionSwitch section="report" version={version} rest={rest} search={search} />
            <div className="rr-notice">
              <p className="rr-stamp"><b>Under citizen review</b> · data as of {asOf ?? '…'} (Philippine time)</p>
              <p>
                Our reading of {version.name} (House Bill 10858, the FY 2027 General Appropriations Bill; its PDFs prepared {versionDate(version)}). We have
                not finished checking every figure: before you cite one, open the page of the Senate’s PDF it gives.
              </p>
              <p>
                <b>This report isn’t linked from the site yet; please don’t share it.</b> A red flag is a reason to look, not a finding, and the Senate gives
                no reason for each project it removes.
              </p>
            </div>
            {err ? <div className="rr-gate"><h2>We couldn’t load the report on {version.name}</h2><p>{err}</p></div>
              : !r ? <div className="rr-gate"><span role="status">Loading the report…</span></div> : (
                // Under /senate/2027/report/*: the version's slug, then the page (useSenateVersion sent any other address on).
                <Routes>
                  <Route path=":version">
                    <Route index element={<Overview r={r} />} />
                    <Route path="bill" element={<BillPage r={r} />} />
                    <Route path="amendments" element={<AmendmentsPage r={r} />} />
                    <Route path="unprogrammed" element={<UnprogrammedPage r={r} />} />
                    <Route path="programs" element={<ProgramsPage r={r} />} />
                    <Route path="dpwh" element={<DpwhPage r={r} />} />
                    <Route path="offices" element={<OfficesPage r={r} />} />
                    <Route path="red-flags" element={<FlagsPage r={r} />} />
                    <Route path="documents" element={<DocumentsPage r={r} />} />
                    <Route path="provisions" element={<ProvisionsPage r={r} />} />
                    <Route path="about" element={<AboutPage r={r} />} />
                    <Route path="*" element={<PageHead title="No such page"><p><Link to={reportPath(version, '')}>Back to the overview</Link></p></PageHead>} />
                  </Route>
                </Routes>
              )}
          </main>
        </div>
      </div>
    </ReportVersionContext.Provider>
  );
}

// --- Pieces, as the review report's ---------------------------------------------------------------------------------

function PageHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="rr-head">
      <h2>{title}</h2>
      {children && <div className="rr-lede">{children}</div>}
    </header>
  );
}

function Card({ label, value, note, tone, to }: { label: string; value: string; note?: ReactNode; tone?: 'up' | 'down'; to?: string }) {
  const body = <><span className="rr-card-l">{label}</span><b className="rr-card-v">{value}</b>{note && <span className="rr-card-n">{note}</span>}</>;
  const cls = `rr-card${tone ? ` sr-${tone}` : ''}`;
  return to ? <Link className={cls} to={to}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** A change, signed and coloured, with its percent of the base. */
function Chg({ v, base }: { v: number | null; base?: number | null }) {
  if (v == null) return <span className="rr-muted">—</span>;
  if (v === 0) return <span className="rr-muted">0</span>;
  return (
    <span className={`sr-chg ${v < 0 ? 'is-down' : 'is-up'}`}>
      {signed(v)}{base ? <small> {v > 0 ? '+' : '−'}{Math.abs((v / base) * 100).toFixed(1)}%</small> : null}
    </span>
  );
}

function Finding({ head, children }: { head: ReactNode; children: ReactNode }) {
  return <li><b>{head}</b> {children}</li>;
}

// --- The earlier version, beside this one ------------------------------------------------------------------------------

/** "committee report 520.9B": the earlier version's figure, for a card's note or a sentence; '' without one. */
function useWas() {
  const { prev } = useReportVersion();
  return (v: string | null | undefined) => (prev && v != null ? `${prev.short.toLowerCase()} ${v}` : '');
}

/** In a sentence, after a Senate figure: " (committee report 520.9B)"; nothing without an earlier version. */
function Was({ v }: { v: string | null | undefined }) {
  const was = useWas()(v);
  return was ? <> ({was})</> : null;
}

/** "; committee report 61.3B" inside a bracket that already holds a figure; '' without an earlier version. */
const semi = (was: string | null | undefined) => (was ? `; ${was}` : '');

/** A card's note with the earlier version's figure after it. */
function wasNote(note: ReactNode, was: string): ReactNode {
  if (!was) return note;
  return note ? <>{note}<br />{was}</> : was;
}

/** A table's Senate amount heading(s): the earlier version's, lighter, then this one's ("Committee report", "2nd reading"); "Senate" alone without one. */
function SenateHeads({ what = '' }: { what?: string }) {
  const { version, prev } = useReportVersion();
  if (!prev) return <th scope="col" className="num">{what ? `${cap(what)}` : 'Senate'}</th>;
  const head = (v: SenateVersion) => (what ? <>{cap(what)}<span className="sr-th-sub">{v.short.toLowerCase()}</span></> : v.short);
  return <><th scope="col" className="num senate-col-before">{head(prev)}</th><th scope="col" className="num">{head(version)}</th></>;
}

/** "Change": this version minus the House bill (beside the stage columns, say so). */
function ChangeHead() {
  const { prev } = useReportVersion();
  return <th scope="col" className="num" title="This version minus the House bill">Change{prev && <span className="sr-th-sub">vs House bill</span>}</th>;
}

/** The earlier version's amount, in its lighter column (nothing without an earlier version); "—" when it didn't have the line. */
function WasCell({ v, children }: { v?: number | null; children?: ReactNode }) {
  const { prev } = useReportVersion();
  if (!prev) return null;
  return (
    <td className="num senate-col-before">
      {children ?? (v == null ? <span title={`Not in ${prev.name}`}>—</span> : php(v))}
    </td>
  );
}

/** A count or share in the earlier version, then in this one: "3,479 → 3,540"; this one alone without an earlier version. */
function Pair({ was, children }: { was: ReactNode; children: ReactNode }) {
  const { prev } = useReportVersion();
  if (!prev || was == null) return <>{children}</>;
  return <><span className="senate-col-before" title={prev.label}>{was}</span> <span className="senate-col-before" aria-hidden="true">→</span> {children}</>;
}

/** A line's change against the House bill in the earlier version, signed; null without it (or when the line came later). */
const prevNet = (x: Line) => (x.prev == null ? null : signed(x.prev - (x.house ?? 0)));

/** The raised DPWH projects that are foreign-assisted; null when the report.json predates `pap` (we can't tell). */
function raisedFap(r: Report) {
  return r.dpwh_raised.some((x) => x.pap !== undefined) ? r.dpwh_raised.filter((x) => x.pap === FAP) : null;
}

/** A page of the version's Annex A. */
function Page({ page }: { page: number }) {
  const { doc } = useReportVersion();
  return <a className="rr-link" href={senatePdfUrl(doc('annex_a').key, page)} target="_blank" rel="noreferrer">p. {page}</a>;
}

// --- Overview ---------------------------------------------------------------------------------------------------------

function Overview({ r }: { r: Report }) {
  const { version, path: pagePath } = useReportVersion();
  const t = r.totals;
  const dp = r.programs.dpwh;
  const fmr = r.programs.fmr;
  const hf = r.programs.hfep;
  const line = (s: string) => r.big_lines.find((x) => (x.item ?? '').toLowerCase().includes(s.toLowerCase()));
  const map = line('Medical Assistance Program');
  const phic = line('National Health Insurance');
  const nscr = line('North-South Commuter');
  const mmsp = r.big_lines.filter((x) => (x.item ?? '').includes('Metro Manila Subway'));
  const feeding = line('School-Based Feeding');
  const aics = line('Protective Services');
  const hosp = line('Regional Hospitals');
  const dpwhDept = [...r.departments.cuts, ...r.departments.gains].find((d) => d.name.includes('PUBLIC WORKS'));
  const raised = r.dpwh_raised.reduce((a, x) => a + x.change, 0);
  const raisedNep = r.dpwh_raised.reduce((a, x) => a + (x.nep ?? 0), 0);
  const raisedHouse = r.dpwh_raised.reduce((a, x) => a + x.house, 0);
  const fap = raisedFap(r);
  const cut = dp.status.cut!;
  const ins = r.dpwh_senate_inserted;
  const fl = r.dpwh_flags;
  const was = useWas();
  /** "−212.8M; committee report 4.605T": a change, then the earlier version's amount. */
  const andWas = (change: string, v: string | null | undefined) => (was(v) ? `${change}; ${was(v)}` : change);
  return (
    <>
      <PageHead title="Overview">
        <p>What {version.name} changes in the House bill (HB 10858), and what the data shows. Every figure is in its <Link to={senateVersionPath('data', version)}>Senate dataset</Link>.</p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Total new appropriations, Senate" value={trillion(t.total.senate)} note={wasNote(`${signed(t.total.net)} vs the House bill`, was(t.total.prev != null ? trillion(t.total.prev) : null))} to={pagePath('bill')} />
          <Card label="Moved between lines" value={php(t.programmed.increase)} note="raised in some lines, cut from others" to={pagePath('amendments')} />
          <Card label="DPWH projects, Senate" value={php(dp.senate)} tone={dp.senate < dp.house ? 'down' : 'up'} note={wasNote(`${signed(dp.senate - dp.house)} vs the House bill`, was(dp.prev && php(dp.prev.senate)))} to={pagePath('dpwh')} />
          <Card label="DPWH projects removed" value={n(cut.n)} tone="down" note={wasNote(`${php(cut.house)} of House bill budget`, was(dp.prev?.status.cut && n(dp.prev.status.cut.n)))} to={pagePath('dpwh')} />
        </div>
        <h3 className="rr-h3">Key findings</h3>
        <ul className="sr-findings">
          {t.programmed.net === 0 ? (
            <Finding head="The same total, different priorities.">
              The Senate keeps programmed appropriations at {php(t.programmed.house)}, the House bill’s to the peso, and moves {php(t.programmed.increase)} between lines.
              Total new appropriations go from {trillion(t.total.house)} to {trillion(t.total.senate)} ({andWas(signed(t.total.net), t.total.prev != null ? trillion(t.total.prev) : null)})
              {t.total.net === t.unprogrammed.net ? ', all of it in unprogrammed appropriations' : ''}.
            </Finding>
          ) : (
            <Finding head="A different total.">
              The Senate takes programmed appropriations from {php(t.programmed.house)} to {php(t.programmed.senate)} ({signed(t.programmed.net)}), and unprogrammed
              appropriations {signed(t.unprogrammed.net)}. Total new appropriations go from {trillion(t.total.house)} to {trillion(t.total.senate)} ({andWas(signed(t.total.net), t.total.prev != null ? trillion(t.total.prev) : null)}).
            </Finding>
          )}
          {dpwhDept && (
            <Finding head={r.departments.cuts[0]?.name === dpwhDept.name ? 'DPWH takes the largest Senate cut.' : 'DPWH is cut.'}>
              The department falls {signed(dpwhDept.net)} ({andWas(pct(dpwhDept.net, dpwhDept.house), dpwhDept.prev != null ? signed(dpwhDept.prev - dpwhDept.house) : null)}).
              Its projects go from {php(dp.house)} to {php(dp.senate)}<Was v={dp.prev && php(dp.prev.senate)} />: the Senate
              removes {n(cut.n)} projects<Was v={dp.prev?.status.cut && n(dp.prev.status.cut.n)} /> worth {php(cut.house)} and raises {n(dp.status.raised?.n ?? 0)} by {php(dp.status.raised?.change ?? 0)}
              {ins?.n ? <>, and inserts {n(ins.n)} of its own worth {php(ins.senate)}</> : null}.
            </Finding>
          )}
          <Finding head="Most of what the Senate removes, the House had inserted.">
            Of the {n(dp.house_inserted.n)} DPWH projects the House inserted (no line in the NEP, {php(dp.house_inserted.house)}), the Senate removes {n(dp.house_inserted.removed_n)},
            {' '}{php(dp.house_inserted.removed)} or {pct(dp.house_inserted.removed, dp.house_inserted.house)} of their budget. It removes {n(dp.nep_proposed.removed_n)} of the{' '}
            {n(dp.nep_proposed.n)} projects the NEP proposed ({php(dp.nep_proposed.removed)}). In farm-to-market roads it removes {n(fmr.house_inserted.removed_n)} of the{' '}
            {n(fmr.house_inserted.n)} House insertions.
          </Finding>
          <Finding head={fap?.length ? 'Foreign-assisted projects come back, in part.' : 'Some DPWH projects are raised.'}>
            {fap?.length === r.dpwh_raised.length
              ? <>All {n(r.dpwh_raised.length)} DPWH projects the Senate raises are foreign-assisted, by {php(raised)}</>
              : <>The Senate raises {n(r.dpwh_raised.length)} DPWH projects{fap?.length ? `, ${n(fap.length)} of them foreign-assisted,` : ''} by {php(raised)}</>}
            : from {php(raisedHouse)} in the House bill to {php(raisedHouse + raised)}, against {php(raisedNep)} in the NEP.
            {nscr && mmsp.length > 0 && <> The Department of Transportation gains {php(nscr.net + mmsp.reduce((a, x) => a + x.net, 0))} on two railways (North-South Commuter Railway, Metro Manila Subway).</>}
          </Finding>
          {(map || phic) && (
            <Finding head="Health and social protection are reshaped.">
              {map && <>The DOH Medical Assistance Program is cut by {php(Math.abs(map.net))} ({andWas(`${php(map.house)} to ${php(map.senate)}`, map.prev != null ? php(map.prev) : null)}). </>}
              {phic && <>PhilHealth’s National Health Insurance Program gains {php(phic.net)}<Was v={prevNet(phic)} />. </>}
              {hosp && <>DOH regional hospital operations gain {php(hosp.net)}<Was v={prevNet(hosp)} />, and health facilities (HFEP) {php(hf.senate - hf.house)}<Was v={hf.prev && signed(hf.prev.senate - hf.prev.house)} />. </>}
              {aics && <>DSWD’s protective services for individuals and families in crisis are cut by {php(Math.abs(aics.net))}<Was v={prevNet(aics)} />. </>}
              {feeding && <>DepEd’s school-based feeding gains {php(feeding.net)}<Was v={prevNet(feeding)} />.</>}
            </Finding>
          )}
          <Finding head="The projects the Senate removes carried more red flags.">
            {fl.removed.insertion_flag}%<Was v={fl.prev && `${fl.prev.removed.insertion_flag}%`} /> of the removed DPWH projects were flagged as potential NEP insertions, against{' '}
            {fl.kept.insertion_flag}% of those kept; {fl.removed.no_key_document}%<Was v={fl.prev && `${fl.prev.removed.no_key_document}%`} /> had none of the five key documents,
            against {fl.kept.no_key_document}%. A pattern in the data, not the Senate’s stated reason.
            {' '}By document count, 5 of 5 to 0 of 5: <Link to={pagePath('documents')}>Documents</Link>.
          </Finding>
          <Finding head="Unprogrammed appropriations are rebuilt.">
            The Senate adds {php(t.unprogrammed.increase)} and takes out {php(Math.abs(t.unprogrammed.decrease))}; they end at {php(t.unprogrammed.senate)}
            {' '}({andWas(signed(t.unprogrammed.net), t.unprogrammed.prev != null ? php(t.unprogrammed.prev) : null)}).
          </Finding>
        </ul>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">In this report</h3>
        <ul className="rr-pagelist">
          {PAGES.filter((pg) => pg.slug).map((pg) => <li key={pg.slug}><Link to={pagePath(pg.slug)}>{pg.label}</Link><span>{pg.note}</span></li>)}
        </ul>
      </section>
    </>
  );
}

// --- The whole bill -----------------------------------------------------------------------------------------------------

function BillPage({ r }: { r: Report }) {
  const { version, prev, path: pagePath } = useReportVersion();
  const was = useWas();
  const t = r.totals;
  return (
    <>
      <PageHead title="The whole bill">
        <p>The General Summary of {version.name} beside the House bill’s. {r.departments.changed} of {r.departments.count} departments and funds change.</p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Total new appropriations, Senate" value={trillion(t.total.senate)}
            note={wasNote(`${signed(t.total.net)} vs the House bill (${trillion(t.total.house)})`, was(t.total.prev != null ? trillion(t.total.prev) : null))} />
          <Card label="Programmed, Senate" value={trillion(t.programmed.senate)}
            note={wasNote(t.programmed.net === 0 ? 'the same as the House bill, to the peso' : `${signed(t.programmed.net)} vs the House bill`, was(t.programmed.prev != null ? trillion(t.programmed.prev) : null))} />
          <Card label="Departments" value={signed(t.departments.net)} tone={t.departments.net < 0 ? 'down' : 'up'}
            note={wasNote(`special purpose funds ${signed(t.spf.net)}`, was(t.departments.prev != null ? signed(t.departments.prev - t.departments.house) : null))} />
          <Card label="Unprogrammed, Senate" value={php(t.unprogrammed.senate)}
            note={wasNote(`${signed(t.unprogrammed.net)} vs the House bill`, was(t.unprogrammed.prev != null ? php(t.unprogrammed.prev) : null))} to={pagePath('unprogrammed')} />
        </div>
        {t.programmed.net === 0 && t.departments.net < 0 && (
          <p className="rr-note">The departments together lose {php(Math.abs(t.departments.net))}; the special purpose funds gain the same, so the programmed total doesn’t move.</p>
        )}
        <div className={`sr-split${prev ? ' is-stages' : ''}`}>
          <DeptTable title="Largest Senate increases, by department" rows={r.departments.gains} />
          <DeptTable title="Largest Senate cuts, by department" rows={r.departments.cuts} />
        </div>
        <p className="rr-note">Every department and fund, line by line: <Link to={SENATE_EXPLORER_ROOT}>Line by line</Link>.</p>
      </section>
    </>
  );
}

function DeptTable({ title, rows }: { title: string; rows: Dept[] }) {
  return (
    <div>
      <h3 className="rr-h3 is-first">{title}</h3>
      <div className="rr-table-wrap">
        <table className="rr-table">
          <thead><tr><th scope="col">Department or fund</th><th scope="col" className="num">House bill</th><SenateHeads /><ChangeHead /></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.name}>
                <th scope="row">{nameCase(d.name)}</th>
                <td className="num">{php(d.house)}</td><WasCell v={d.prev} /><td className="num"><b>{php(d.senate)}</b></td>
                <td className="num"><Chg v={d.net} base={d.house} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --- Amendments, unprogrammed ------------------------------------------------------------------------------------------

function LineTable({ rows, noAgency = false }: { rows: Line[]; noAgency?: boolean }) {
  return (
    <div className="rr-table-wrap">
      <table className="rr-table">
        <thead><tr><th scope="col">Amendment</th><th scope="col" className="num">House bill</th><SenateHeads /><ChangeHead /><th scope="col">Annex A</th></tr></thead>
        <tbody>
          {rows.map((x, k) => (
            <tr key={k}>
              <th scope="row">
                {nameCase(x.item ?? x.label)} <span className="rr-tag">{x.label}</span>
                {!noAgency && <span className="rr-sub">{nameCase(x.department)}{x.agency ? ` · ${x.agency}` : ''}</span>}
              </th>
              <td className="num">{x.house != null ? php(x.house) : <span className="rr-muted" title="Not in the House bill">—</span>}</td>
              <WasCell v={x.prev} />
              <td className="num"><b>{php(x.senate)}</b></td>
              <td className="num"><Chg v={x.net} base={x.house} /></td>
              <td><Page page={x.page} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AmendmentsPage({ r }: { r: Report }) {
  const { doc } = useReportVersion();
  const animal = r.big_lines.filter((x) => (x.item ?? '').includes('Animal Industry'));
  const bef = r.big_lines.find((x) => (x.item ?? '').includes('Basic Education Facilities'));
  return (
    <>
      <PageHead title="Largest amendments">
        <p>The biggest single amounts the Senate changes, outside DPWH (its own page). Each is one amount {doc('annex_a').label} prints; the page link opens it there.</p>
      </PageHead>
      <section className="rr-sec">
        <LineTable rows={r.big_lines} />
        {animal.length > 0 && bef && (
          <p className="rr-note">
            Two programs lose all or most of their House bill budget: DA’s Animal Industry Development and Competitiveness Program ({php(animal.reduce((a, x) => a + (x.house ?? 0), 0))}, removed)
            and DepEd’s Basic Education Facilities capital outlay ({signed(bef.net)}).
          </p>
        )}
        <p className="rr-note">Every amendment, department by department: <Link to={SENATE_EXPLORER_ROOT}>Line by line</Link>.</p>
      </section>
    </>
  );
}

function UnprogrammedPage({ r }: { r: Report }) {
  const { version } = useReportVersion();
  const was = useWas();
  const u = r.totals.unprogrammed;
  return (
    <>
      <PageHead title="Unprogrammed appropriations">
        <p>
          Budget that is released only when there are funds for it (new revenue, loans). The Senate rebuilds the list
          {/* Read from the committee report's Annex A (2026-11-21); later versions' lists are in the table. */}
          {version.key === 'cr' ? ': a lump sum for foreign-assisted projects gives way to named ones.' : '.'}
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Unprogrammed, House bill" value={php(u.house)} />
          <Card label="Put in by the Senate" value={php(u.increase)} tone="up" />
          <Card label="Taken out by the Senate" value={php(Math.abs(u.decrease))} tone="down" />
          <Card label="Unprogrammed, Senate" value={php(u.senate)} note={wasNote(`${signed(u.net)} vs the House bill`, was(u.prev != null ? php(u.prev) : null))} />
        </div>
        <h3 className="rr-h3">The largest changes</h3>
        <LineTable rows={r.unprogrammed_lines} noAgency />
        <p className="rr-note">Annex A prints some of these at more than one level (a purpose and the projects under it), so the rows don’t add up to the totals above; the totals are the General Summary’s.</p>
      </section>
    </>
  );
}

// --- Infrastructure -----------------------------------------------------------------------------------------------------

function ProgramsPage({ r }: { r: Report }) {
  const { version, prev: before, doc } = useReportVersion();
  const { fmr, nia, hfep: hf } = r.programs;
  const annexes = (['fmr', 'hfep', 'nia', 'dpwh'] as const).map((k) => doc(k).label.replace(/^Annex /, '')).sort();
  const was = useWas();
  /** " (committee report 16.0B)" after a program's Senate total. */
  const wasTotal = (p: Program) => (p.prev ? ` (${was(php(p.prev.senate))})` : '');
  /** A status's count in the earlier version (0 when it had none), for the pairs; null without an earlier version. */
  const prevCount = (p: Program, st: keyof StatusSums) => (p.prev ? n(p.prev.status[st]?.n ?? 0) : null);
  /** "; committee report 399" inside a finding's brackets. */
  const andCount = (p: Program, st: keyof StatusSums) => (p.prev ? `; ${was(n(p.prev.status[st]?.n ?? 0))}` : '');
  return (
    <>
      <PageHead title="Infrastructure programs">
        <p>
          The four programs {version.name} lists project by project (Annexes {annexes.slice(0, -1).join(', ')} and {annexes[annexes.length - 1]}). The NEP, the
          House bill and the Senate are versions of one budget: compare them, don’t add them.
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead>
              <tr>
                <th scope="col">Program</th><th scope="col" className="num">NEP</th><th scope="col" className="num">House bill</th><SenateHeads />
                <ChangeHead /><th scope="col" className="num">Removed</th><th scope="col" className="num">New Senate projects</th>
                <th scope="col" className="num">Restored from the NEP</th>
              </tr>
            </thead>
            <tbody>
              {(['dpwh', 'fmr', 'nia', 'hfep'] as DatasetKey[]).map((k) => {
                const p = r.programs[k];
                return (
                  <tr key={k}>
                    <th scope="row"><Link to={senateProgramPath(k)}>{PROGRAM_NAME[k]}</Link></th>
                    <td className="num">{php(p.nep)}</td><td className="num">{php(p.house)}</td><WasCell v={p.prev?.senate} /><td className="num"><b>{php(p.senate)}</b></td>
                    <td className="num"><Chg v={p.senate - p.house} base={p.house} /></td>
                    {(['cut', 'added', 'restored'] as const).map((st) => {
                      const x = p.status[st];
                      return (
                        <td key={st} className="num">
                          <Pair was={prevCount(p, st)}>{x ? <Link to={senateListPath(k, 'status', st)}>{n(x.n)}</Link> : '—'}</Pair>
                          {/* With the earlier version's count in front, the budget goes on its own line. */}
                          {x && (before ? <><br /><small>{php(st === 'cut' ? x.house : x.senate)}</small></> : <small> · {php(st === 'cut' ? x.house : x.senate)}</small>)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="sr-findings">
          <Finding head={`Farm-to-market roads: ${php(fmr.house)} to ${php(fmr.senate)}${wasTotal(fmr)}.`}>
            The Senate removes {n(fmr.status.cut?.n ?? 0)} roads ({php(fmr.status.cut?.house ?? 0)}{andCount(fmr, 'cut')}), {n(fmr.house_inserted.removed_n)} of the {n(fmr.house_inserted.n)} House insertions
            among them; lists {n(fmr.status.added?.n ?? 0)} new Senate projects ({php(fmr.status.added?.senate ?? 0)}{andCount(fmr, 'added')}) and restores {n(fmr.status.restored?.n ?? 0)} NEP roads the House
            dropped ({php(fmr.status.restored?.senate ?? 0)}). {n(fmr.status.renamed?.n ?? 0)} House roads keep their budget under a revised name; many of them the annex prints as
            removed and inserted again, and we read them as one project.
          </Finding>
          <Finding head={`Irrigation (NIA): ${php(nia.house)} to ${php(nia.senate)}${wasTotal(nia)}.`}>
            {n(nia.status.cut?.n ?? 0)} projects removed ({php(nia.status.cut?.house ?? 0)}{andCount(nia, 'cut')}), {n(nia.house_inserted.removed_n)} of the {n(nia.house_inserted.n)} House insertions among them;
            {' '}{n(nia.status.added?.n ?? 0)} new Senate projects ({php(nia.status.added?.senate ?? 0)}{andCount(nia, 'added')}), {n(nia.status.restored?.n ?? 0)} restored from the NEP
            ({php(nia.status.restored?.senate ?? 0)}) and {n(nia.status.raised?.n ?? 0)} raised. {n(nia.status.renamed?.n ?? 0)} keep their amount under a revised name.
          </Finding>
          <Finding head={`Health facilities (HFEP): ${php(hf.house)} to ${php(hf.senate)}${wasTotal(hf)}.`}>
            The Senate adds {r.hfep_kinds.map((k) => `${php(k.change)} for ${k.kind.toLowerCase().replace(/vehicle$/, 'vehicles')}`).join(', ')}: {n(hf.status.added?.n ?? 0)}
            {hf.prev ? ` (${was(n(hf.prev.status.added?.n ?? 0))})` : ''} new Senate facility components (some for a facility whose other component the House bill funds), {n(hf.status.restored?.n ?? 0)} restored from the NEP and {n(hf.status.raised?.n ?? 0)} raised.
            {hf.status.cut && <> It removes {hf.status.cut.n === 1 ? 'one' : n(hf.status.cut.n)}.</>}
          </Finding>
        </ul>
      </section>
    </>
  );
}

function DpwhPage({ r }: { r: Report }) {
  const { version, prev: before, doc } = useReportVersion();
  const annex = doc('dpwh');
  const dp = r.programs.dpwh;
  const cut = dp.status.cut!;
  const raised = r.dpwh_raised.reduce((a, x) => a + x.change, 0);
  const fap = raisedFap(r);
  const allFap = fap != null && fap.length === r.dpwh_raised.length;
  const ins = r.dpwh_senate_inserted;
  const regions = [...dp.regions].filter((x) => x.house > 0).sort((a, b) => (a.senate - a.house) / a.house - (b.senate - b.house) / b.house);
  const was = useWas();
  const co = r.dpwh_central_office;
  const mpb = r.dpwh_mpb;
  const prevRaised = dp.prev?.status.raised;
  return (
    <>
      <PageHead title="DPWH">
        <p>
          The DPWH projects in {version.name} ({annex.label}): {php(dp.house)} in the House bill, {php(dp.senate)} in the Senate’s version
          <Was v={dp.prev && php(dp.prev.senate)} />.
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Projects removed" value={n(cut.n)} tone="down" note={wasNote(`${php(cut.house)} of House bill budget`, was(dp.prev && `${n(dp.prev.status.cut?.n ?? 0)} (${php(dp.prev.status.cut?.house ?? 0)})`))}
            to={senateListPath('dpwh', 'status', 'cut')} />
          <Card label="House insertions removed" value={`${n(dp.house_inserted.removed_n)} of ${n(dp.house_inserted.n)}`} tone="down"
            note={`${php(dp.house_inserted.removed)}, ${pct(dp.house_inserted.removed, dp.house_inserted.house)} of their budget`} />
          <Card label="NEP-proposed projects removed" value={`${n(dp.nep_proposed.removed_n)} of ${n(dp.nep_proposed.n)}`} note={php(dp.nep_proposed.removed)} />
          <Card label={allFap ? 'Foreign-assisted projects raised' : 'Projects raised'} value={n(r.dpwh_raised.length)} tone="up"
            note={wasNote(`+${php(raised)}${fap && !allFap ? `; ${n(fap.length)} foreign-assisted` : ''}`, was(dp.prev && `${n(prevRaised?.n ?? 0)} (+${php(prevRaised?.change ?? 0)})`))}
            to={senateListPath('dpwh', 'status', 'raised')} />
        </div>
        <p className="rr-note">
          The Central Office’s projects carry {php(co.removed)} of the removed budget ({n(co.removed_n)} projects{semi(co.prev && was(`${php(co.prev.removed)}, ${n(co.prev.removed_n)} projects`))}).
          Multi-purpose buildings: the Senate removes {n(mpb.removed_n)} of {n(mpb.n)} ({php(mpb.removed)} of {php(mpb.house)}{semi(mpb.prev && was(`${n(mpb.prev.removed_n)}, ${php(mpb.prev.removed)}`))}),
          {' '}{n(mpb.inserted_removed_n)} of them among the {n(mpb.inserted_n)} the House inserted.
          {ins?.n ? <> The Senate also inserts {n(ins.n)} DPWH projects of its own ({php(ins.senate)}){ins.restored_n ? <>, {n(ins.restored_n)} of them restored from the NEP</> : null}{ins.restored_house_n ? <> and {n(ins.restored_house_n)} House bill projects it removes, inserted again</> : null}: below.{ins.undocumented_n ? <> {n(ins.undocumented_n)} of them ({php(ins.undocumented ?? 0)}) are pending documents: the Senate has yet to submit their documents to its official portals, and we already have the commitment to receive them.</> : null}</> : null}
        </p>
        <div className={`sr-split${before ? ' is-stages' : ''}`}>
          <div>
            <h3 className="rr-h3 is-first">By program line</h3>
            <div className="rr-table-wrap">
              <table className="rr-table">
                <thead><tr><th scope="col">Program line</th><th scope="col" className="num">House bill</th><SenateHeads /><ChangeHead /><th scope="col" className="num">Removed</th></tr></thead>
                <tbody>
                  {r.dpwh_program_lines.filter((x) => x.house !== x.senate || (x.prev != null && x.prev !== x.house)).map((x) => (
                    <tr key={x.line}>
                      <th scope="row">{x.line}</th><td className="num">{php(x.house)}</td><WasCell v={x.prev} /><td className="num"><b>{php(x.senate)}</b></td>
                      <td className="num"><Chg v={x.senate - x.house} base={x.house} /></td>
                      <td className="num"><Pair was={x.prev_removed_n != null ? n(x.prev_removed_n) : null}>{n(x.removed_n)}</Pair></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3 className="rr-h3 is-first">By region, largest share cut first</h3>
            <div className="rr-table-wrap">
              <table className="rr-table">
                <thead><tr><th scope="col">Region</th><th scope="col" className="num">House bill</th><SenateHeads /><ChangeHead /></tr></thead>
                <tbody>
                  {regions.map((x) => (
                    <tr key={x.region}>
                      <th scope="row"><Link to={senateListPath('dpwh', 'region', x.region)}>{x.region}</Link></th>
                      <td className="num">{php(x.house)}</td><WasCell v={x.prev} /><td className="num"><b>{php(x.senate)}</b></td><td className="num"><Chg v={x.senate - x.house} base={x.house} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rr-note">NCR includes the Central Office’s foreign-assisted projects, which the Senate raises.</p>
          </div>
        </div>
      </section>
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">{allFap ? 'The foreign-assisted projects the Senate raises' : 'The projects the Senate raises'}</h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Project</th><th scope="col" className="num">NEP</th><th scope="col" className="num">House bill</th><SenateHeads /><ChangeHead /><th scope="col">{annex.label}</th></tr></thead>
            <tbody>
              {r.dpwh_raised.map((x) => (
                <tr key={x.id}>
                  <th scope="row">
                    <Link to={senateRecordPath('dpwh', x.id)}>{x.title}</Link>
                    {fap && !allFap && x.pap && <span className="rr-sub">{x.pap}</span>}
                  </th>
                  <td className="num">{php(x.nep)}</td><td className="num">{php(x.house)}</td><WasCell v={x.prev} /><td className="num"><b>{php(x.senate)}</b></td>
                  <td className="num"><Chg v={x.change} base={x.house} /></td>
                  <td><a className="rr-link" href={senatePdfUrl(annex.key, x.page)} target="_blank" rel="noreferrer">p. {x.page}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {ins?.n ? (
        <section className="rr-sec">
          <h3 className="rr-h3 is-first">The projects the Senate inserts</h3>
          <p className="rr-note">
            {n(ins.n)} DPWH projects that aren’t in the House bill, {php(ins.senate)} in all{ins.restored_n ? <>; {n(ins.restored_n)} of them are in the NEP and the Senate restores them</> : null}
            {ins.prev && before && <> ({ins.prev.n ? was(`${n(ins.prev.n)}, ${php(ins.prev.senate)}`) : `none in ${before.name}`})</>}.
            {ins.largest.length < ins.n && <> The {n(ins.largest.length)} largest:</>}
          </p>
          <div className="rr-table-wrap">
            <table className="rr-table">
              <thead><tr><th scope="col">Project</th><th scope="col">Office</th><SenateHeads /><th scope="col">{annex.label}</th></tr></thead>
              <tbody>
                {ins.largest.map((x) => (
                  <tr key={x.id}>
                    <th scope="row">
                      <Link to={senateRecordPath('dpwh', x.id)}>{x.title}</Link>
                      {x.status === 'restored' && <span className="rr-tag">Restored from the NEP</span>}
                    </th>
                    <td>{x.office ?? '—'}{x.region && <span className="rr-sub">{x.region}</span>}</td>
                    <WasCell v={x.prev} />
                    <td className="num"><b>{php(x.senate)}</b></td>
                    <td>{x.page ? <a className="rr-link" href={senatePdfUrl(annex.key, x.page)} target="_blank" rel="noreferrer">p. {x.page}</a> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="rr-note">
            Every one, with its page: <Link to={senateListPath('dpwh', 'status', 'added')}>the DPWH projects the Senate adds</Link>
            {ins.restored_n ? <> and <Link to={senateListPath('dpwh', 'status', 'restored')}>those it restores from the NEP</Link></> : null}.
          </p>
        </section>
      ) : null}
    </>
  );
}

function OfficesPage({ r }: { r: Report }) {
  return (
    <>
      <PageHead title="District offices">
        <p>The district engineering offices whose House bill DPWH projects lose the most budget in the Senate (the Central Office apart: see DPWH).</p>
      </PageHead>
      <section className="rr-sec">
        <p className="rr-note">An office’s budget, not a district’s: an office can serve more than one legislative district (Shared). A project’s office is not a statement about any official.</p>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Office</th><th scope="col" className="num">House bill</th><SenateHeads what="removed" /><th scope="col" className="num">Share</th><th scope="col" className="num">Projects removed</th></tr></thead>
            <tbody>
              {r.dpwh_offices.map((o) => (
                <tr key={o.office}>
                  <th scope="row">
                    <Link to={senateListPath('dpwh', 'office', o.office)}>{o.office.replace('District Engineering Office', 'DEO')}</Link>
                    <span className="rr-sub">{o.tier === 'B' ? 'Shared: ' : 'Lone: '}{o.districts.join(' · ') || 'no single district'}</span>
                  </th>
                  <td className="num">{php(o.house)}</td><WasCell v={o.prev_removed} /><td className="num"><b>{php(o.removed)}</b></td>
                  <td className="num">{pct(o.removed, o.house)}</td>
                  <td className="num"><Pair was={o.prev_removed_n != null ? n(o.prev_removed_n) : null}>{n(o.removed_n)}</Pair></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function FlagsPage({ r }: { r: Report }) {
  const { version, prev: before, path: pagePath } = useReportVersion();
  const was = useWas();
  const fl = r.dpwh_flags;
  const pf = before ? fl.prev : undefined;
  const rows: Array<[string, (p: Profile) => string]> = [
    ['Flagged as a potential NEP insertion', (p) => `${p.insertion_flag}%`],
    ['With 5 or more red flags', (p) => `${p.five_plus_flags}%`],
    ['Red flags on average', (p) => String(p.avg_flags)],
    ['With none of the 5 key documents', (p) => `${p.no_key_document}%`],
    ['With all 5 key documents', (p) => `${p.all_five_documents}%`],
  ];
  /** A card's note: the kept share, then the earlier version's removed one. */
  const note = (f: (p: Profile) => string) => wasNote(`kept: ${f(fl.kept)}`, was(pf && `removed ${f(pf.removed)}`));
  return (
    <>
      <PageHead title="Red flags">
        <p>The DPWH projects the Senate removes and those it keeps, by the red flags and documents in the <Link to={REVIEW_ROOT}>project reviewer</Link> ({n(fl.in_reviewer)} of {n(fl.projects)} House bill projects).</p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Removed: potential NEP insertion" value={`${fl.removed.insertion_flag}%`} tone="down" note={note(rows[0][1])} />
          <Card label="Removed: none of the 5 key documents" value={`${fl.removed.no_key_document}%`} tone="down" note={note(rows[3][1])} />
          <Card label="Removed: 5 or more red flags" value={`${fl.removed.five_plus_flags}%`} tone="down" note={note(rows[1][1])} />
          <Card label="Red flags on average" value={`${fl.removed.avg_flags} vs ${fl.kept.avg_flags}`}
            note={wasNote('removed vs kept', was(pf && `${pf.removed.avg_flags} vs ${pf.kept.avg_flags}`))} />
        </div>
        <div className="rr-table-wrap">
          <table className="rr-table rr-narrow">
            {before && pf ? (
              <>
                <thead>
                  <tr>
                    <th scope="col">Of the projects…</th>
                    <th scope="col" className="num senate-col-before">Removed, {before.short.toLowerCase()} ({n(pf.removed.n)})</th>
                    <th scope="col" className="num">Removed, {version.short.toLowerCase()} ({n(fl.removed.n)})</th>
                    <th scope="col" className="num senate-col-before">Kept, {before.short.toLowerCase()} ({n(pf.kept.n)})</th>
                    <th scope="col" className="num">Kept, {version.short.toLowerCase()} ({n(fl.kept.n)})</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([k, f]) => (
                    <tr key={k}>
                      <th scope="row">{k}</th>
                      <td className="num senate-col-before">{f(pf.removed)}</td><td className="num"><b>{f(fl.removed)}</b></td>
                      <td className="num senate-col-before">{f(pf.kept)}</td><td className="num">{f(fl.kept)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : (
              <>
                <thead><tr><th scope="col">Of the projects…</th><th scope="col" className="num">Removed by the Senate ({n(fl.removed.n)})</th><th scope="col" className="num">Kept ({n(fl.kept.n)})</th></tr></thead>
                <tbody>{rows.map(([k, f]) => <tr key={k}><th scope="row">{k}</th><td className="num"><b>{f(fl.removed)}</b></td><td className="num">{f(fl.kept)}</td></tr>)}</tbody>
              </>
            )}
          </table>
        </div>
        <p className="rr-note">
          A red flag is a reason to look, not a finding. {cap(version.name)} gives no reason for each project it removes: this is a pattern in the data, not the
          Senate’s stated reason. The red flags and documents are the House bill’s (research.bettergov.ph and ours), as built for the reviewer.
          Documents project by project, 5 of 5 to 0 of 5: <Link to={pagePath('documents')}>Documents</Link>.
        </p>
      </section>
    </>
  );
}

// --- Documents -------------------------------------------------------------------------------------------------------

/**
 * The House bill review report's document breakdown (HgabReportPages.tsx DocumentsPage: the five key documents, from
 * the Senate copies, DPWH Transparency or either) with the Senate's figures on every row (Jason, 2026-11-27: "the
 * document breakdown again ... similar to the hgab report but include the Senate numbers ... 5 of 5, 4 of 5, 3 of 5,
 * the tally based on the document count"). Project counts and House bill budgets are the House report's own
 * (checked against its docTally when built).
 */
function DocumentsPage({ r }: { r: Report }) {
  const { version } = useReportVersion();
  const [params, setParams] = useSearchParams();
  const raw = params.get('from') ?? '';
  const from: DocFrom = (DOC_FROM as readonly string[]).includes(raw) ? raw as DocFrom : 'either';
  const setFrom = (f: DocFrom) => setParams((prev) => { const next = new URLSearchParams(prev); if (f === 'either') next.delete('from'); else next.set('from', f); return next; }, { replace: true });
  const { prev: before } = useReportVersion();
  const d = r.dpwh_documents;
  if (!d) return <PageHead title="Documents"><p>This build of the report doesn’t have the document breakdown yet.</p></PageHead>;
  // The earlier version's tally, row for row (same rows, same order; regions by name).
  const dp = before ? r.dpwh_documents_prev : undefined;
  const t = d.by[from];
  const pt = dp?.by[from];
  const zero = t.count[5];
  const five = t.count[0];
  const unchecked = d.projects.n - d.checked;
  // With the earlier version beside this one, the tables are tighter (senate.css `.rr-table.is-stages`).
  const tableCls = `rr-table${before && dp ? ' is-stages' : ''}`;
  /** "Removed" over "committee report → 2nd reading": a column whose cells are pairs. */
  const pairHead = (what: string) => (before ? <>{what}<span className="sr-th-sub">{before.short.toLowerCase()} → {version.short.toLowerCase()}</span></> : what);
  return (
    <>
      <PageHead title="Documents">
        <p>
          The DPWH projects in the House bill by how many of the five key documents were found for them, counted as in the House bill{' '}
          <Link to={REVIEW_ROOT}>project reviewer</Link>, and what {version.name} does to each: its budget in the House bill and in the Senate’s
          version, and the projects the Senate removes (cuts to zero).
        </p>
      </PageHead>

      <div className="rr-switch" role="group" aria-label="Count documents from">
        <span className="rr-filters-l">Count documents from</span>
        {DOC_FROM.map((f) => (
          <button key={f} type="button" className={`rr-chip${from === f ? ' is-on' : ''}`} aria-pressed={from === f} onClick={() => setFrom(f)} title={DOC_FROM_NOTE[f]}>{DOC_FROM_LABEL[f]}</button>
        ))}
      </div>

      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="0 of 5 key documents: removed" value={pct(zero.removed_n, zero.n)} tone="down" note={<CardNote c={zero} p={pt?.count[5]} />} />
          <Card label="5 of 5 key documents: removed" value={pct(five.removed_n, five.n)} note={<CardNote c={five} p={pt?.count[0]} />} />
          <Card label={`${DOC_LEVEL_LABEL.complete}: removed`} value={pct(t.levels.complete.removed_n, t.levels.complete.n)} note={<CardNote c={t.levels.complete} p={pt?.levels.complete} />} />
          <Card label="All DPWH projects: removed" value={pct(d.projects.removed_n, d.projects.n)} note={<CardNote c={d.projects} p={dp?.projects} />} />
        </div>

        <h3 className="rr-h3">By how many of the five key documents <span className="rr-muted">· {DOC_FROM_LABEL[from]}</span></h3>
        <div className="rr-table-wrap">
          <table className={tableCls}>
            <DocHead first="Key documents found" />
            <tbody>
              {t.count.map((c, i) => <DocRow key={i} label={`${5 - i} of 5`} c={c} p={pt?.count[i]} all={d.projects} />)}
              {unchecked > 0 && <DocRow label="Not checked yet" c={t.levels.unchecked} p={pt?.levels.unchecked} all={d.projects} muted />}
              <DocRow label="All DPWH projects" c={d.projects} p={dp?.projects} all={d.projects} total />
            </tbody>
          </table>
        </div>
        <p className="rr-note">
          Each row: the projects with that many of the five key documents (program of work, BP 202, development council endorsement, geotagged photos,
          certificate of implementability) in {from === 'either' ? 'either source' : `the ${DOC_FROM_LABEL[from]}`} and their House bill budget; the projects
          the Senate removes (cuts to zero) and their House bill budget; and what remains in {version.name}: the projects it keeps and its budget
          for them, which also counts what it raises or reduces. Small figures: the share of all projects in the House bill, then of all remaining ones.
          Remaining budget in red is lower than the House bill’s.
          {before && dp && <> In lighter type, {before.name}: the projects it removes and its budget for the rest, stage by stage before {version.name}.</>}
          {unchecked > 0 && <> “Not checked yet”: {n(unchecked)} lines outside research.bettergov.ph’s document check (foreign-assisted projects, small facility lines).</>}
          {/* The tally is House bill projects: a version's own insertions have no House line and no documents. */}
          {!!r.dpwh_senate_inserted?.n && <> The {n(r.dpwh_senate_inserted.n)} projects {version.name} inserts ({php(r.dpwh_senate_inserted.senate)}) have no House bill line or documents, so they are not in these counts: its DPWH projects total {php(r.programs.dpwh.senate)} with them.</>}
        </p>
        {from === 'senate' && (
          <p className="rr-note">
            DPWH gave the Senate documents mostly for House insertions, the projects the Senate removes most often: so here, more documents go with more removals.
            Compare House insertions and NEP projects below.
          </p>
        )}

        <h3 className="rr-h3">Complete, partial or none <span className="rr-muted">· {DOC_FROM_LABEL[from]}</span></h3>
        <div className="rr-table-wrap">
          <table className={tableCls}>
            <DocHead first="Documents" />
            <tbody>
              {(['complete', 'partial', 'none'] as const).map((l) => <DocRow key={l} label={DOC_LEVEL_LABEL[l]} c={t.levels[l]} p={pt?.levels[l]} all={d.projects} />)}
              {unchecked > 0 && <DocRow label={DOC_LEVEL_LABEL.unchecked} c={t.levels.unchecked} p={pt?.levels.unchecked} all={d.projects} muted />}
            </tbody>
          </table>
        </div>
        <p className="rr-note">“No document found”: none of the five and no other file in {from === 'either' ? 'either source' : 'this source'}.</p>
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">The five key documents <span className="rr-muted">· {DOC_FROM_LABEL[from]}</span></h3>
        <div className="rr-table-wrap">
          <table className={tableCls}>
            <thead>
              <tr>
                <th scope="col">Document</th><th scope="col">What it is</th>
                <th scope="col" className="num">With it</th><th scope="col" className="num">{pairHead('Removed')}</th>
                <th scope="col" className="num">Without it</th><th scope="col" className="num">{pairHead('Removed')}</th><th scope="col" className="num">{pairHead('Budget removed without it')}</th>
              </tr>
            </thead>
            <tbody>
              {NAMED_TYPES.map((type, i) => {
                const x = t.types[i];
                const px = pt?.types[i];
                if (!x) return null;
                return (
                  <tr key={type}>
                    <th scope="row">{type === 'POW' ? 'Program of work (POW)' : type}</th>
                    <td className="rr-muted">{NAMED_MEANING[type]}</td>
                    <td className="num">{n(x.with.n)}</td><td className="num"><RemovedShare c={x.with} was={px?.with} /></td>
                    <td className="num">{n(x.without.n)}</td><td className="num"><RemovedShare c={x.without} was={px?.without} /></td>
                    <td className="num"><Pair was={px && php(px.without.removed)}>{php(x.without.removed)}</Pair> <small>{pct(x.without.removed, x.without.house)}</small></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="rr-note">Of the {n(d.checked)} projects whose documents were checked. “Removed”: the share of those projects the Senate removes.</p>
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Where each project’s files come from</h3>
        <div className="rr-table-wrap">
          <table className={tableCls}>
            <DocHead first="Files from" />
            <tbody>
              {(['senate', 'nep', 'both', 'none'] as const).map((g) => <DocRow key={g} label={FILES_FROM[g]} c={d.sources[g]} p={dp?.sources[g]} all={d.projects} />)}
            </tbody>
          </table>
        </div>
        <p className="rr-note">Either source, of the {n(d.checked)} projects whose documents were checked. Senate copies: what DPWH gave the Senate for the House bill’s projects, with signatures redacted. DPWH Transparency: what DPWH published for the NEP proposal.</p>
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">House insertions and NEP projects</h3>
        <div className="rr-table-wrap">
          <table className={`${tableCls} rr-narrow`}>
            <thead>
              <tr className="sr-doc-groups">
                <th scope="col" rowSpan={2}>Documents (either source)</th>
                <th scope="colgroup" colSpan={3}>House insertions</th><th scope="colgroup" colSpan={3} className="sr-grp">NEP projects</th>
              </tr>
              <tr>
                <th scope="col" className="num">Projects</th><th scope="col" className="num">{pairHead('Removed')}</th><th scope="col" className="num">{pairHead('Remaining')}</th>
                <th scope="col" className="num sr-grp">Projects</th><th scope="col" className="num">{pairHead('Removed')}</th><th scope="col" className="num">{pairHead('Remaining')}</th>
              </tr>
            </thead>
            <tbody>
              {(['complete', 'partial', 'none', 'unchecked'] as const).filter((l) => d.insertion.insertion[l].n + d.insertion.nep[l].n > 0).map((l) => (
                <tr key={l}>
                  <th scope="row">{DOC_LEVEL_LABEL[l]}</th>
                  {(['insertion', 'nep'] as const).map((g) => {
                    const c = d.insertion[g][l];
                    const pc = dp?.insertion[g][l];
                    return [
                      <td key={`${g}n`} className={`num${g === 'nep' ? ' sr-grp' : ''}`}>{n(c.n)}</td>,
                      <td key={`${g}r`} className="num"><RemovedShare c={c} was={pc} /></td>,
                      <td key={`${g}l`} className="num">
                        <Pair was={pc && <>{n(pc.n - pc.removed_n)} <small>{php(pc.senate)}</small></>}><b>{n(c.n - c.removed_n)}</b> <small><SenateAmt c={c} /></small></Pair>
                      </td>,
                    ];
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="rr-note">House insertions: in the House bill but not in the NEP, by our comparison. NEP projects: the rest. Remaining: the projects the Senate keeps, and its budget for them.</p>
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">By region</h3>
        <div className="rr-table-wrap">
          <table className={tableCls}>
            <thead>
              <tr>
                <th scope="col">Region</th><th scope="col" className="num">Projects</th><th scope="col" className="num">House bill</th>
                <th scope="col" className="num">{pairHead('Removed')}</th><th scope="col" className="num">{pairHead('Remaining')}</th><th scope="col" className="num">{pairHead('Remaining budget')}</th>
                <th scope="col" className="num" title="Of the projects with none of the five and no file">{pairHead('No document: removed')}</th>
                <th scope="col" className="num" title={`Of the projects with ${DOC_LEVEL_LABEL.complete.toLowerCase()}`}>{pairHead(`${DOC_LEVEL_LABEL.complete}: removed`)}</th>
              </tr>
            </thead>
            <tbody>
              {d.regions.map((x) => {
                const px = dp?.regions.find((y) => y.region === x.region);
                return (
                  <tr key={x.region}>
                    <th scope="row">{x.region}</th>
                    <td className="num">{n(x.all.n)}</td><td className="num">{php(x.all.house)}</td>
                    <td className="num"><RemovedShare c={x.all} was={px?.all} /></td>
                    <td className="num"><Pair was={px && n(px.all.n - px.all.removed_n)}><b>{n(x.all.n - x.all.removed_n)}</b></Pair></td>
                    <td className="num"><Pair was={px && php(px.all.senate)}><b><SenateAmt c={x.all} /></b></Pair></td>
                    <td className="num"><RemovedShare c={x.none} was={px?.none} /></td><td className="num"><RemovedShare c={x.complete} was={px?.complete} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="rr-note">Either source; the most budget removed first. A region’s projects are those its DPWH offices list.</p>
      </section>

      <section className="rr-sec">
        <p className="rr-note">
          {cap(version.name)} gives no reason for each project it removes: this is a pattern in the data, not the Senate’s stated reason. Having a document
          doesn’t verify what’s in it. Documents as found for the House bill reviewer{d.reviewer_built_at && <> (as of {d.reviewer_built_at.slice(0, 10)})</>}:
          research.bettergov.ph’s document check and our links to the files.
        </p>
      </section>
    </>
  );
}

/** A card's note: removed of the House bill's, then what remains in the Senate's version; then the earlier version's (`p`). */
function CardNote({ c, p }: { c: DocCell; p?: DocCell }) {
  const { prev } = useReportVersion();
  return (
    <>
      {n(c.removed_n)} of {n(c.n)} projects · {php(c.removed)} of {php(c.house)}
      <br />Remaining: {n(c.n - c.removed_n)} projects · {php(c.senate)}
      {prev && p && <><br />{cap(prev.short.toLowerCase())}: {pct(p.removed_n, p.n)} removed · {php(p.senate)} remaining</>}
    </>
  );
}

const FILES_FROM: Record<'senate' | 'nep' | 'both' | 'none', string> = {
  senate: 'House bill only (Senate copies)', nep: 'NEP only (DPWH Transparency)', both: 'Both', none: 'No file found',
};

/**
 * Each row reads left to right: the projects and budget in the House bill, what the Senate removes, and what remains
 * in the Senate's version (Jason, 2026-11-27: "add the remaining numbers after senate removal"). The remaining budget
 * is the Senate's: removed projects have none, and it includes what the Senate raises or reduces in those it keeps.
 */
function DocHead({ first }: { first: string }) {
  // With an earlier version, its group (removed, remaining budget) comes between the House bill and this version's.
  const { version, prev } = useReportVersion();
  const now = prev ? version.short.toLowerCase() : null;
  return (
    <thead>
      <tr className="sr-doc-groups">
        <th scope="col" rowSpan={2}>{first}</th>
        <th scope="colgroup" colSpan={2}>House bill</th>
        {prev && <th scope="colgroup" colSpan={2} className="sr-grp senate-col-before">{prev.short}</th>}
        <th scope="colgroup" colSpan={2} className="sr-grp">{now ? `Removed, ${now}` : 'Removed by the Senate'}</th>
        <th scope="colgroup" colSpan={3} className="sr-grp">{now ? `Remaining, ${now}` : 'Remaining after the Senate'}</th>
      </tr>
      <tr>
        <th scope="col" className="num">Projects</th><th scope="col" className="num">Budget</th>
        {prev && <><th scope="col" className="num sr-grp senate-col-before">Removed</th><th scope="col" className="num senate-col-before">Remaining budget</th></>}
        <th scope="col" className="num sr-grp">Projects</th><th scope="col" className="num">Budget</th>
        <th scope="col" className="num sr-grp">Projects</th><th scope="col" className="num">Budget</th><th scope="col" className="num">Change</th>
      </tr>
    </thead>
  );
}

/**
 * One row; `all` gives each project count its share of all projects (House bill) or of all remaining ones. `p`: the
 * same row in the earlier version (its projects removed and its budget for the rest), when the report has one.
 */
function DocRow({ label, c, p, all, total, muted }: { label: ReactNode; c: DocCell; p?: DocCell; all: DocCell; total?: boolean; muted?: boolean }) {
  const { prev } = useReportVersion();
  const left = c.n - c.removed_n;
  return (
    <tr className={total ? 'rr-total' : muted ? 'rr-muted' : undefined}>
      <th scope="row">{label}</th>
      <td className="num">{n(c.n)}{!total && <small> {pct(c.n, all.n)}</small>}</td>
      <td className="num">{php(c.house)}</td>
      {prev && (p ? (
        <>
          <td className="num sr-grp senate-col-before" title={`${n(p.removed_n)} of ${n(p.n)} projects removed in ${prev.name}`}>
            {n(p.removed_n)} <small>{pct(p.removed_n, p.n)}</small>
          </td>
          <td className="num senate-col-before">{php(p.senate)}</td>
        </>
      ) : <><td className="num sr-grp senate-col-before">—</td><td className="num senate-col-before">—</td></>)}
      <td className="num sr-grp"><RemovedShare c={c} count compact={prev != null} /></td>
      <td className="num">{php(c.removed)} <small>{pct(c.removed, c.house)}</small></td>
      <td className="num sr-grp"><b>{n(left)}</b>{!total && <small> {pct(left, all.n - all.removed_n)}</small>}</td>
      <td className="num"><b><SenateAmt c={c} /></b></td>
      <td className="num"><Chg v={c.senate - c.house} base={c.house} /></td>
    </tr>
  );
}

/** The Senate's amount: red when lower than the House bill's, green when higher. */
function SenateAmt({ c }: { c: DocCell }) {
  return <span className={c.senate < c.house ? 'sr-chg is-down' : c.senate > c.house ? 'sr-chg is-up' : undefined}>{php(c.senate)}</span>;
}

/** The share of the projects the Senate removes, as a red meter (and the count); after the earlier version's share (`was`), when the report has one. */
function RemovedShare({ c, count, was, compact }: { c: DocCell; count?: boolean; was?: DocCell; compact?: boolean }) {
  const { prev } = useReportVersion();
  if (!c.n) return <span className="rr-muted">—</span>;
  return (
    <span className={`rr-meter sr-meter-down${(prev && was) || compact ? ' is-pair' : ''}`} title={`${n(c.removed_n)} of ${n(c.n)} projects removed`}>
      {prev && was && <small className="senate-col-before" title={`${prev.label}: ${n(was.removed_n)} of ${n(was.n)} removed`}>{pct(was.removed_n, was.n)} →</small>}
      <span className="rr-meter-track" aria-hidden="true"><span style={{ width: `${(100 * c.removed_n) / c.n}%` }} /></span>
      <b>{pct(c.removed_n, c.n)}</b>{count && <small>{n(c.removed_n)}</small>}
    </span>
  );
}

function ProvisionsPage({ r }: { r: Report }) {
  const { version, doc } = useReportVersion();
  const was = useWas();
  const p = r.provisions;
  return (
    <>
      <PageHead title="Provisions">
        <p>The rules attached to the budget: amounts written into special provisions, conditions on releases, reports agencies must file ({doc('annex_b').label} of {version.name}).</p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Senate amendments to provisions" value={n(p.n)} note={was(p.prev_n != null ? n(p.prev_n) : null) || undefined} to={senateVersionPath('provisions', version)} />
          <Card label="Special provisions" value={n(p.n - p.general)} />
          <Card label="General provisions" value={n(p.general)} />
        </div>
        <h3 className="rr-h3">Departments with the most amendments</h3>
        <div className="rr-table-wrap">
          <table className="rr-table rr-narrow">
            <thead><tr><th scope="col">Department</th><th scope="col" className="num">Amendments</th></tr></thead>
            <tbody>{p.by_department.map((x) => <tr key={x.department}><th scope="row">{nameCase(x.department.replace(/^[IVXL]+\.\s*/, ''))}</th><td className="num">{n(x.n)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="rr-note">Read them all, with the House bill page each one changes: <Link to={senateVersionPath('provisions', version)}>Provisions</Link>.</p>
      </section>
    </>
  );
}

function AboutPage({ r }: { r: Report }) {
  const { version } = useReportVersion();
  return (
    <>
      <PageHead title="About this report" />
      <section className="rr-sec">
        <h3 className="rr-h3 is-first">What this report does not say</h3>
        <ul className="sr-list">
          <li>{version.about} It isn’t the final budget: both chambers still settle one text in the bicameral conference.</li>
          <li>{cap(version.name)} changes amounts; it doesn’t give a reason for each project it removes. Patterns here (red flags, House insertions) are what the data shows, not the Senate’s reasons.</li>
          <li>A red flag is a reason to look, not a finding. An office’s budget is not a statement about any official.</li>
          <li>The NEP, the House bill and {version.name} are versions of one budget: compare them, never add them.</li>
          <li>Under citizen review: we have not finished checking every figure. Before you cite one, open the page of the report it gives.</li>
        </ul>
        <h3 className="rr-h3">Where every figure comes from</h3>
        <p className="rr-note">
          The <Link to={senateVersionPath('data', version)}>dataset of {version.name}</Link>: every project, amendment, General Summary line and provision, read from its PDFs,
          with {r.checks.totals_passed ?? r.checks.passed} of {r.checks.totals_run ?? r.checks.run} checks against its printed totals and arithmetic passing
          {r.checks.page_links ? <>, and {r.checks.page_links_ok?.toLocaleString()} of {r.checks.page_links.toLocaleString()} page links opening a page that prints their project</> : null}. Red flags and documents: the House bill <Link to={REVIEW_ROOT}>project reviewer</Link>.
          Report built {r.built_at.slice(0, 10)}{r.source_commit && <> from commit <code>{r.source_commit.slice(0, 10)}</code></>} (<code>scripts/senate-cr/build_report.py</code>).
        </p>
      </section>
    </>
  );
}
