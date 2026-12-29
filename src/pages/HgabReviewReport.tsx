/**
 * `/hgab/2027/review/report/*` — the project red-flag report (the hand-over site, public since 2026-12-29): one page each (2026-11-18, until then one
 * long page) for the overview, the automatic red flags, the red flags and each one's projects, the documents, the late
 * documents, the bicam update (2026-12-28: the House portal's files against the House stage's snapshot), SCICOM's flags (2026-12-28; a filter in the reviewer too), final status by region, the questions, every project, and each project with its red flags, documents and reviews
 * (src/components/HgabReportPages.tsx). Downloads as CSV (one row per review, or per answer).
 *
 * Public since 2026-12-29 (Jason: "We're making this page public now"): linked from the project reviewer, in the
 * sitemap, and it links to the Bicam report. Open to anyone, with no sign-in (Jason, 2026-11-17); the reviews come from
 * the Worker (src/worker/hgab-reviews.ts), members numbered ("Member 3"), never named (Jason: "Hide names"): a light
 * summary for the pages (2026-12-29: the full reviews were about 60 MB and half a minute), each project's reviews in full
 * on its page, and every review in full only for the CSVs. Everything else is the public project list
 * (documents/review.json). Logic: src/lib/hgab-review-report.ts.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { cached, getJson } from '../lib/hgab';
import { dataUrl } from '../lib/data-url';
import { REVIEW_INDEX_PATH, type ReviewIndex } from '../lib/hgab-documents';
import { REVIEW_DATA_CHANGES, REVIEW_ROOT, decodeIndex } from '../lib/hgab-review';
import { longDate } from '../lib/page-changes';
import { PageChanges } from '../components/PageChanges';
import { toCsv } from '../lib/hgab-redflags-team';
import {
  REPORT_ANSWER_COLUMNS, REPORT_API, REPORT_OWN_CHANGES, REPORT_PAGES, REPORT_REVIEW_COLUMNS, REPORT_ROOT, REPORT_SUMMARY_API, REPORT_TITLE, answerRows,
  fullLookup, groupIndex, liteCase, memberNames, reportPath, reportProjects, reviewRows, stamp, type ReportResponse,
} from '../lib/hgab-review-report';
import { ReportDataContext, type ReportData, type ReviewsLoad, type ScicomLoad } from '../lib/hgab-report-data';
import { ReviewsApiError } from '../lib/hgab-review-api';
import { download } from '../lib/hgab-review-export';
import {
  AutomaticPage, ConditionPage, DocumentsPage, FlagsPage, NotFound, Overview, ProjectPage, ProjectsPage, QuestionsPage, RegionsPage,
} from '../components/HgabReportPages';
import { LatePage } from '../components/HgabReportLate';
import { BicamUpdatePage } from '../components/HgabReportBicam';
import { ScicomPage } from '../components/HgabReportScicom';
import { BICAM_REPORT_CHANGES } from '../lib/hgab-house-portal';
import { LATE_REPORT_CHANGES } from '../lib/hgab-late-documents';
import { SCICOM_REPORT_CHANGES, withScicom } from '../lib/hgab-scicom';
import { loadScicom } from '../lib/hgab-scicom-load';
import { BICAM_REPORT_ROOT } from '../lib/bicam';
import '../hgab-review-report.css';

/** The report's change log: its own (going public, the late update, the bicam update and SCICOM's page) and the project list's, newest first. */
const REPORT_CHANGES = [...REPORT_OWN_CHANGES, ...SCICOM_REPORT_CHANGES, ...BICAM_REPORT_CHANGES, ...LATE_REPORT_CHANGES, ...REVIEW_DATA_CHANGES]
  .sort((a, b) => b.date.localeCompare(a.date));

const loadIndex = () => cached('review-index', () => getJson<ReviewIndex>(dataUrl(`hgab/2027/${REVIEW_INDEX_PATH}`), 'Failed to load the project list'));

export default function HgabReviewReport() {
  const [reviews, setReviews] = useState<ReviewsLoad>({ state: 'loading' });
  // When the figures were read: the server's time for the members' reviews, else (if they failed) when we tried.
  const [readAt, setReadAt] = useState<string | null>(null);
  const [rawIndex, setIndex] = useState<ReviewIndex | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);
  // Bumped to load the reviews again (Refresh, Try again).
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fetch(REPORT_SUMMARY_API, { cache: 'no-store' })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new ReviewsApiError(res.status, body as ConstructorParameters<typeof ReviewsApiError>[1]);
        if (!live) return;
        const r = body as Extract<ReviewsLoad, { state: 'ready' }>['res'];
        setReviews({ state: 'ready', res: r });
        setReadAt(r.meta.generated_at);
      })
      .catch((e: unknown) => {
        if (!live) return;
        setReviews({ state: 'error', message: e instanceof Error ? e.message : String(e) });
        setReadAt(new Date().toISOString());
      });
    return () => { live = false; };
  }, [tick]);
  // The project list (public data): every project's office, districts, red flags, documents and automatic review.
  const [indexTick, setIndexTick] = useState(0);
  useEffect(() => {
    loadIndex().then(setIndex).catch((e: unknown) => setIndexError(e instanceof Error ? e.message : String(e)));
  }, [indexTick]);
  const reload = useCallback(() => { setReviews({ state: 'loading' }); setTick((t) => t + 1); }, []);
  // SCICOM's flags: added to the report's own copy of the project list (review.json stays as it is), as the reviewer does.
  const [scicom, setScicom] = useState<ScicomLoad>({ s: null, error: null });
  useEffect(() => {
    loadScicom().then((s) => setScicom({ s, error: null })).catch((e: unknown) => setScicom({ s: null, error: e instanceof Error ? e.message : String(e) }));
  }, []);
  const index = useMemo(() => (rawIndex && scicom.s ? withScicom(rawIndex, scicom.s) : rawIndex), [rawIndex, scicom.s]);

  const all = useMemo(() => (index ? decodeIndex(index) : null), [index]);
  const res = reviews.state === 'ready' ? reviews.res : null;
  const rows = useMemo(() => reportProjects(res?.data ?? [], all, true), [res, all]);
  const groups = useMemo(() => groupIndex(all ?? [], rows), [all, rows]);
  const data = useMemo((): ReportData | null => (index && all ? {
    index, scicom, all, byId: new Map(all.map((p) => [p.hgabId, p])), reviews, reload, rows, rowById: new Map(rows.map((r) => [r.hgabId, r])),
    names: memberNames(res?.data ?? []), groupOf: (h) => groups.get(h) ?? 'not_reviewed',
  } : null), [index, scicom, all, reviews, reload, rows, res, groups]);

  // A new page starts at the top, and the tab says which page it is.
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    const page = REPORT_PAGES.find((pg) => pg.slug && pathname.startsWith(reportPath(pg.slug)));
    document.title = `${page ? `${page.label} · ` : ''}${REPORT_TITLE} · BetterGov.ph`;
  }, [pathname]);

  return (
    <div className="rr-app">
      <header className="rr-bar">
        <Link to="/" className="rr-brand"><img src="https://assets.bettergov.ph/logos/png/horizontal-primary.png" alt="BetterGov.ph" /></Link>
        <div className="rr-bar-title">
          <h1><Link to={REPORT_ROOT}>{REPORT_TITLE}</Link></h1>
          <span>DPWH projects in the FY2027 House bill · HB 10858</span>
        </div>
        <nav className="rr-bar-links" aria-label="Report">
          <Link to={REVIEW_ROOT} className="rr-btn">Project reviewer</Link>
          <Link to={BICAM_REPORT_ROOT} className="rr-btn">Bicam report</Link>
        </nav>
      </header>
      <div className="rr-layout">
        <ReportNav data={data} reviews={reviews} />
        <main className="rr-main">
          <div className="rr-notice">
            {/* The stamp locks in what a printed or shared page shows (the maintainer, 2026-11-18). */}
            <p className="rr-stamp" role="status">
              <b>Partial and unofficial</b> as of {readAt ? <time dateTime={readAt}>{stamp(readAt)}</time> : '…'} (Philippine time)
              {REPORT_CHANGES[0] && <> · <a href="#changes">Updated {longDate(REPORT_CHANGES[0].date)}</a></>}
              {reviews.state !== 'loading' && <span className="rr-noprint"> · <button type="button" className="rr-link" onClick={reload}>Refresh</button></span>}
            </p>
            <p>
              This report keeps growing: members are still reviewing projects, so its counts, final statuses and lists change as reviews come in.
              Figures read at different times won’t match. Give the date and time above with any figure you use.
              {index && <span className="rr-muted"> Projects, red flags and documents: data built {stamp(index.built_at)}.</span>}
            </p>
            <p>
              A red flag, automatic or from a member’s review, is a candidate for follow-up, not a finding, and not evidence that anyone did anything wrong.
              Members are volunteers; they show by number, not by name.
            </p>
            {reviews.state === 'error' && (
              <span className="rr-warn"> Members’ reviews didn’t load ({reviews.message}): final statuses show the automatic review only. <button type="button" className="rr-link" onClick={reload}>Try again</button></span>
            )}
          </div>
          {!data ? (
            indexError ? (
              <Gate>
                <h2>We couldn’t load the project list</h2>
                <p>{indexError}</p>
                <button type="button" className="rr-btn" onClick={() => { setIndexError(null); setIndexTick((t) => t + 1); }}>Try again</button>
              </Gate>
            ) : <Gate><span role="status">Loading the projects…</span></Gate>
          ) : (
            <ReportDataContext.Provider value={data}>
              <Routes>
                <Route index element={<Overview />} />
                <Route path="automatic" element={<AutomaticPage />} />
                <Route path="automatic/:code" element={<ConditionPage kind="rule" />} />
                <Route path="flags" element={<FlagsPage />} />
                <Route path="flags/:code" element={<ConditionPage kind="flag" />} />
                <Route path="documents" element={<DocumentsPage />} />
                <Route path="regions" element={<RegionsPage />} />
                <Route path="questions" element={<QuestionsPage />} />
                <Route path="projects" element={<ProjectsPage />} />
                <Route path="project/:hgabId" element={<ProjectPage />} />
                <Route path="late" element={<LatePage />} />
                <Route path="bicam" element={<BicamUpdatePage />} />
                <Route path="scicom" element={<ScicomPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              <PageChanges changes={REPORT_CHANGES} className="rr-changes" title="Changes to this report" />
            </ReportDataContext.Provider>
          )}
        </main>
      </div>
    </div>
  );
}

function Gate({ children }: { children: ReactNode }) {
  return <div className="rr-gate">{children}</div>;
}

/**
 * The report's pages, then the reviews downloads. The downloads read every review in full (REPORT_API, about 60 MB and
 * half a minute), only when asked; their rows, statuses and member numbers come from that one read.
 */
function ReportNav({ data, reviews }: { data: ReportData | null; reviews: ReviewsLoad }) {
  const res = reviews.state === 'ready' ? reviews.res : null;
  const [csv, setCsv] = useState<{ busy: 'reviews' | 'answers' | null; error: string | null }>({ busy: null, error: null });
  const make = async (kind: 'reviews' | 'answers') => {
    if (!data || csv.busy) return;
    setCsv({ busy: kind, error: null });
    try {
      const r = await fetch(REPORT_API, { cache: 'no-store' });
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new ReviewsApiError(r.status, body as ConstructorParameters<typeof ReviewsApiError>[1]);
      const full = (body as ReportResponse).data;
      const rows = reportProjects(full.map(liteCase), data.all);
      const names = memberNames(full);
      const stem = `bettergov-house-bill-2027-review-report-${(body as ReportResponse).meta.generated_at.slice(0, 10)}`;
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://budget.bettergov.ph';
      if (kind === 'reviews') download(`${stem}-reviews.csv`, toCsv(REPORT_REVIEW_COLUMNS, reviewRows(rows, names, origin, fullLookup(full))), 'text/csv;charset=utf-8');
      else download(`${stem}-answers.csv`, toCsv(REPORT_ANSWER_COLUMNS, answerRows(rows, names, fullLookup(full))), 'text/csv;charset=utf-8');
      setCsv({ busy: null, error: null });
    } catch (e) {
      setCsv({ busy: null, error: e instanceof Error ? e.message : String(e) });
    }
  };
  return (
    <nav className="rr-toc" aria-label="Report pages">
      <p className="rr-toc-h">Pages</p>
      <ol>
        {REPORT_PAGES.map((pg) => (
          <li key={pg.slug}>
            <NavLink to={reportPath(pg.slug)} end={!pg.slug} className={({ isActive }) => (isActive ? 'is-on' : undefined)}>{pg.label}</NavLink>
          </li>
        ))}
      </ol>
      <div className="rr-toc-dl">
        <p className="rr-toc-h">Members’ reviews</p>
        <button type="button" className="rr-btn" onClick={() => void make('reviews')} disabled={!data || !!csv.busy}>{csv.busy === 'reviews' ? 'Preparing…' : 'Reviews (CSV)'}</button>
        <button type="button" className="rr-btn" onClick={() => void make('answers')} disabled={!data || !!csv.busy}>{csv.busy === 'answers' ? 'Preparing…' : 'Answers (CSV)'}</button>
        <p className="rr-asof" role="status">
          {csv.busy ? 'Reading every review in full: about half a minute.'
            : csv.error ? <span className="rr-warn">The download failed ({csv.error}). Try again.</span>
              : res ? 'Every review in full, as of when you download.' : reviews.state === 'loading' ? 'Loading…' : 'Not loaded.'}
        </p>
      </div>
    </nav>
  );
}
