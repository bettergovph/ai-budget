/**
 * Chrome and small pieces for the Senate section (`/senate/2027`): the masthead with the section's sub-nav, the hero,
 * the review banner, the status chip, the version switch and the notice every page ends with.
 *
 * The section mirrors the House bill section's shape and styles (`src/hgab.css`), so a reader moving between
 * the two finds the same layout; only the documents compared differ (the Senate's versions vs the House bill,
 * with the NEP shown for reference).
 */
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SiteHeader from './SiteHeader';
import * as fmt from '../lib/format';
import { SectionMenu } from './HgabBits';
import { pdfUrl, type DatasetKey } from '../lib/hgab';
import { PROGRAM_NAV } from '../lib/hgab-ui';
import { INDICATORS_ROOT } from '../lib/indicators';
import { SENATE_FAP_ROOT } from '../lib/senate-fap';
import { SENATE_RED_FLAGS_ROOT } from '../lib/senate-redflags';
import { SENATE_DOUBLE_ROOT } from '../lib/senate-double';
import { SENATE_DISTRICTS_ROOT, SENATE_DISTRICT_VIEWS, senateDistrictsHref } from '../lib/senate-districts';
import {
  SENATE_DOC, SENATE_EXPLORER_ROOT, SENATE_PROGRAM_VIEWS, SENATE_PROVISIONS_ROOT, SENATE_ROOT, SENATE_STATUS,
  SENATE_UNDER_REVIEW, senatePdfUrl, senateProgramPath, senateReportUrl, type SenateStatus, type VersionPage,
} from '../lib/senate';
import {
  SENATE_CHANGE, SENATE_CURRENT, SENATE_PREVIOUS, SENATE_VERSIONS, senateVersionPath, versionDate,
  type SenateChange, type SenateVersion, type SenateVersionKey, type SenateVersionedSection,
} from '../lib/senate-versions';
import '../hgab.css';
import '../senate.css';

/** About, as the House bill section's: Sources, Methodology, Indicators; and the dataset to download. */
const ABOUT = [
  { key: 'sources', label: 'Sources', to: `${SENATE_ROOT}/sources` },
  { key: 'methodology', label: 'Methodology', to: `${SENATE_ROOT}/methodology` },
  { key: 'data', label: 'Download data', to: `${SENATE_ROOT}/data` },
  { key: 'indicators', label: 'Indicators', to: INDICATORS_ROOT },
];

/**
 * Masthead + the section's sub-nav, in the House bill section's shape (HgabHeader): Overview and Line by line; the
 * four programs' menus, named as there (PROGRAM_NAV); Provisions, before About (Jason, 2026-11-21); About.
 */
export function SenateHeader({ crumb, compiledMeta, heroBlend = false }: { crumb?: ReactNode; compiledMeta?: ReactNode; heroBlend?: boolean }) {
  const { pathname, search } = useLocation();
  const path = pathname.replace(/\/+$/, '') || SENATE_ROOT;
  const view = new URLSearchParams(search).get('view') ?? 'overview';
  const lead = [
    { to: `${SENATE_ROOT}/overview`, label: 'Overview', on: path === SENATE_ROOT || path === `${SENATE_ROOT}/overview` },
    { to: SENATE_EXPLORER_ROOT, label: 'Line by line', on: path === SENATE_EXPLORER_ROOT || path.startsWith(`${SENATE_EXPLORER_ROOT}/`) },
    // As the House bill section's: Red Flags after Line by line (2026-12-09), PBC's basket through the Senate's versions.
    { to: SENATE_RED_FLAGS_ROOT, label: 'Red Flags', on: path === SENATE_RED_FLAGS_ROOT },
    // After Red Flags (2026-12-14): the CNB list's DPWH pairs funded twice, NEP → House → Senate.
    { to: SENATE_DOUBLE_ROOT, label: 'Double Entries', on: path === SENATE_DOUBLE_ROOT },
    // As the House bill section's sub-nav: Leaderboards after Line by line.
    { to: `${SENATE_ROOT}/leaderboard`, label: 'Leaderboards', on: path === `${SENATE_ROOT}/leaderboard` || path.startsWith(`${SENATE_ROOT}/leaderboard/`) },
  ];
  // As the House bill section's: a Districts menu after Leaderboards, with the index's three views (2026-11-23).
  const districtsOn = path === SENATE_DISTRICTS_ROOT || path.startsWith(`${SENATE_DISTRICTS_ROOT}/`);
  // The index, with or without a version (/districts/<slug>): its view; a district page has none.
  const districtsIndex = path === SENATE_DISTRICTS_ROOT || SENATE_VERSIONS.some((v) => path === `${SENATE_DISTRICTS_ROOT}/${v.slug}`);
  const districtsKey = districtsIndex ? (SENATE_DISTRICT_VIEWS.find((v) => v.key === view)?.key ?? 'overview') : null;
  const districtItems = SENATE_DISTRICT_VIEWS.map((v) => ({ key: v.key, label: v.label, to: senateDistrictsHref(v.key) }));
  // As the House bill section's: Foreign-assisted after the programs' menus (2026-12-09), then Provisions.
  const tail = [
    { to: SENATE_FAP_ROOT, label: 'Foreign-assisted', on: path === SENATE_FAP_ROOT },
    { to: SENATE_PROVISIONS_ROOT, label: 'Provisions', on: path === SENATE_PROVISIONS_ROOT || path.startsWith(`${SENATE_PROVISIONS_ROOT}/`) },
  ];
  const programOn = (k: DatasetKey) => path === `${SENATE_ROOT}/${k}` || path.startsWith(`${SENATE_ROOT}/${k}/`);
  // The dataset has a page per version (/data/<slug>).
  const aboutKey = ABOUT.find((a) => path === a.to || (a.key === 'data' && path.startsWith(`${a.to}/`)))?.key ?? null;
  const link = (n: { to: string; label: string; on: boolean }) => (
    <Link key={n.to} to={n.to} className={n.on ? 'active' : ''} aria-current={n.on ? 'page' : undefined}>{n.label}</Link>
  );
  return (
    <SiteHeader
      headerClassName={heroBlend ? 'masthead-hero-blend' : undefined}
      crumb={crumb}
      compiledMeta={compiledMeta ?? `The Senate's HB 10858: ${SENATE_VERSIONS.map((v) => v.short.toLowerCase()).join(', ')}`}
      subNav={
        <nav className="view-tabs section-tabs hgab-subnav" aria-label="FY2027 Senate budget sections">
          {lead.map(link)}
          <SectionMenu label="Districts" items={districtItems} active={districtsOn} currentKey={districtsKey} />
          {PROGRAM_NAV.map((p) => (
            <SectionMenu
              key={p.key}
              label={p.label}
              items={SENATE_PROGRAM_VIEWS.map((v) => ({ key: v.key, label: v.label, to: senateProgramPath(p.key, v.key) }))}
              active={programOn(p.key)}
              currentKey={programOn(p.key) && path === `${SENATE_ROOT}/${p.key}` ? view : null}
            />
          ))}
          {tail.map(link)}
          <SectionMenu label="About" items={ABOUT} active={aboutKey != null} currentKey={aboutKey} />
        </nav>
      }
      drawerExtras={
        <nav className="nep-drawer-nav hgab-drawer-nav" aria-label="FY2027 Senate budget sections">
          <p className="hgab-drawer-eyebrow">The Senate's 2027 budget bill</p>
          {lead.map(link)}
          <div className="hgab-drawer-group">
            <Link to={SENATE_DISTRICTS_ROOT} className={districtsOn ? 'active' : ''} aria-current={districtsKey === 'overview' ? 'page' : undefined}>Districts</Link>
            <div className="hgab-drawer-sub">
              {districtItems.filter((v) => v.key !== 'overview').map((v) => (
                <Link key={v.key} to={v.to} className={districtsKey === v.key ? 'active' : ''} aria-current={districtsKey === v.key ? 'page' : undefined}>{v.label}</Link>
              ))}
            </div>
          </div>
          {PROGRAM_NAV.map((p) => (
            <div className="hgab-drawer-group" key={p.key}>
              <Link to={senateProgramPath(p.key)} className={programOn(p.key) ? 'active' : ''}
                aria-current={programOn(p.key) && view === 'overview' ? 'page' : undefined}>{p.label}</Link>
              <div className="hgab-drawer-sub">
                {SENATE_PROGRAM_VIEWS.filter((v) => v.key !== 'overview').map((v) => (
                  <Link key={v.key} to={senateProgramPath(p.key, v.key)} className={programOn(p.key) && view === v.key ? 'active' : ''}
                    aria-current={programOn(p.key) && view === v.key ? 'page' : undefined}>{v.label}</Link>
                ))}
              </div>
            </div>
          ))}
          {tail.map(link)}
          {ABOUT.map((a) => <Link key={a.key} to={a.to} className={aboutKey === a.key ? 'active' : ''}>{a.label}</Link>)}
        </nav>
      }
    />
  );
}

/** The section's hero: the House section's band, with "FY2027 · Senate 2nd reading" in the trail. */
export function SenateHero({ crumb, title, dek, note, children, compact = false }: {
  crumb: ReactNode;
  title: ReactNode;
  dek?: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
  compact?: boolean;
}) {
  const trail = (
    <span className="hgab-crumb" aria-label="Breadcrumb">
      <span>FY2027</span>
      <span className="hgab-crumb-sep" aria-hidden="true">·</span>
      <Link to={SENATE_ROOT}>Senate</Link>
      <span className="hgab-crumb-sep" aria-hidden="true">·</span>
      {typeof crumb === 'string' ? <span className="hgab-crumb-here">{crumb}</span> : crumb}
    </span>
  );
  if (compact) {
    return (
      <header className="hgab-pagehead">
        <div className="hgab-pagehead-inner">
          <p className="page-eyebrow">{trail}</p>
          <h1 className="page-title">{title}</h1>
          {dek && <p className="page-dek">{dek}</p>}
          {note && <p className="hgab-pagehead-note">{note}</p>}
          {children}
        </div>
      </header>
    );
  }
  return (
    <section className="nep-dept-hero hgab-hero senate-hero">
      <div className="nep-dept-hero-inner">
        <p className="nep-dept-hero-eyebrow">{trail}</p>
        <h1 className="nep-dept-hero-title">{title}</h1>
        {dek && <p className="nep-dept-hero-dek">{dek}</p>}
        {note && <p className="nep-dept-hero-note">{note}</p>}
        {children}
      </div>
    </section>
  );
}

/** "Under citizen review": nothing in the section has been checked by a person yet. */
export function SenateReviewBanner({ compact = false }: { compact?: boolean }) {
  const { pathname, search } = useLocation();
  if (!SENATE_UNDER_REVIEW) return null;
  const report = (
    <a className="hgab-review-report" href={senateReportUrl(`${window.location.origin}${pathname}${search}`)} target="_blank" rel="noopener noreferrer">
      Report a wrong figure ↗
    </a>
  );
  if (compact) {
    return (
      <aside className="hgab-review is-compact" aria-label="Under citizen review">
        <p>
          <strong className="hgab-review-tag">Under citizen review</strong> We have not finished checking the Senate
          figures. Confirm one on its page of the Senate's document before you cite it. {report}
        </p>
      </aside>
    );
  }
  return (
    <aside className="hgab-review" aria-label="Under citizen review">
      <p className="hgab-review-tag">Under citizen review</p>
      <p className="hgab-review-head">We have not finished checking the Senate figures.</p>
      <p>
        Every figure was read from the Senate's documents (the committee report, the version amended on second reading
        and the version approved on third reading) by computer and matched to the House bill by the page, line, name and amount they cite. Every total adds
        up to the document's own, but a single line may still be paired wrongly. Before you cite a figure, open its page
        of the Senate's document and confirm it.
      </p>
      <p className="hgab-review-actions">
        {report}
        <span>Tell us the page and the line. Fixes go into the next build.</span>
      </p>
    </aside>
  );
}

export function SenateStatusChip({ status }: { status: SenateStatus }) {
  const s = SENATE_STATUS[status];
  return (
    <span className="hgab-chip senate-chip" style={{ ['--hgab-group' as string]: s.tone }} title={s.help}>{s.label}</span>
  );
}

/** What the reader should know before using any Senate figure. */
export function SenateNotice() {
  return (
    <aside className="hgab-disclaimer senate-notice" aria-label="Disclaimer">
      <p className="hgab-disclaimer-eyebrow">Disclaimer</p>
      <p className="hgab-disclaimer-item">
        <strong>The Senate's version, not the final budget.</strong> {SENATE_DOC.plain} The House bill and each Senate
        version are versions of the same budget: compare them, never add them.
      </p>
      <p className="hgab-disclaimer-item">
        <strong>No allegations.</strong> A cut, a raise or a new line is a change between two documents, nothing more.
        The Senate's documents do not say who asked for a change or why.
      </p>
    </aside>
  );
}

export function SenateLoading({ what }: { what: string }) {
  return (
    <>
      <SenateHeader />
      <main className="nep-main" aria-busy="true">
        <span className="visually-hidden" role="status">Loading {what}…</span>
      </main>
    </>
  );
}

export function SenateError({ message }: { message: string }) {
  return (
    <>
      <SenateHeader />
      <main className="nep-status nep-status-error">
        <p>{message}</p>
        <p><Link to={`${SENATE_ROOT}/overview`}>Back to the Senate overview</Link></p>
      </main>
    </>
  );
}

/** A signed peso change, coloured: "+1.2B", "−340.5M", "0". */
export function SignedChange({ v, base }: { v: number | null | undefined; base?: number | null }) {
  if (v == null) return <span className="hgab-ds-null">—</span>;
  if (v === 0) return <span className="hgab-ex-zero">0</span>;
  const color = v > 0 ? 'var(--positive)' : 'var(--negative)';
  const pct = base ? v / base : null;
  return (
    <span className="nep-delta" style={{ color }} title={`${v > 0 ? '+' : '−'}₱${Math.abs(v).toLocaleString()}`}>
      <span className="nep-delta-abs">{v > 0 ? '+' : '−'}{fmt.shortPhp(Math.abs(v))}</span>
      {pct != null && <span className="nep-delta-pct">{v > 0 ? '+' : '−'}{(Math.abs(pct) * 100).toFixed(1)}%</span>}
    </span>
  );
}

/** A project's pages, one link each, opening the PDF at that page: "NEP p.12 · HB p.669 · Senate p.4". Every amount in
 * a Senate list can be checked against the page that prints it (Jason, 2026-11-21: "make it trustworthy"). */
export function SenatePages({ r, program, versions }: {
  r: { status: string; nep_doc: string | null; nep_page: number | null; house_doc: string | null; house_page: number | null; senate_doc: string; senate_page: number | null };
  program: DatasetKey;
  /** Every Senate version's page (the side-by-side lists): a link each, "CR p.4 · 2R p.12", in place of one Senate page. */
  versions?: VersionPage[];
}) {
  const annex = program === 'dpwh' ? 'Annex A-4' : program === 'fmr' ? 'Annex A-1' : program === 'nia' ? 'Annex A-3' : 'Annex A-2';
  if (versions) {
    return (
      <span className="hgab-ds-pages senate-pages">
        {r.nep_doc && r.nep_page
          ? <a href={pdfUrl(r.nep_doc, r.nep_page)} target="_blank" rel="noopener" title={`The NEP, PDF page ${r.nep_page}`}>NEP p.{r.nep_page}</a>
          : <span title="Not in the NEP, or no NEP page found">NEP —</span>}
        {r.house_doc && r.house_page
          ? <a href={pdfUrl(r.house_doc, r.house_page)} target="_blank" rel="noopener" title={`House Bill 10858, third reading, PDF page ${r.house_page}`}>HB p.{r.house_page}</a>
          : <span title="Not in the House bill">HB —</span>}
        {versions.map(({ version: v, doc, page, status }) => (
          doc && page
            ? <a key={v.key} href={senatePdfUrl(doc, page)} target="_blank" rel="noopener" title={`The Senate's ${v.short.toLowerCase()}, PDF page ${page}`}>{VERSION_TAG[v.key]} p.{page}</a>
            : <span key={v.key} title={status == null ? `Not in the Senate's ${v.short.toLowerCase()}` : status === 'nep_only' ? `Not in the Senate's ${v.short.toLowerCase()}` : `Not printed in the Senate's ${v.short.toLowerCase()}: at its House bill amount (untouched)`}>{VERSION_TAG[v.key]} —</span>
        ))}
      </span>
    );
  }
  return (
    <span className="hgab-ds-pages senate-pages">
      {r.nep_doc && r.nep_page
        ? <a href={pdfUrl(r.nep_doc, r.nep_page)} target="_blank" rel="noopener" title={`The NEP, PDF page ${r.nep_page}`}>NEP p.{r.nep_page}</a>
        : <span title="Not in the NEP, or no NEP page found">NEP —</span>}
      {r.house_doc && r.house_page
        ? <a href={pdfUrl(r.house_doc, r.house_page)} target="_blank" rel="noopener" title={`House Bill 10858, third reading, PDF page ${r.house_page}`}>HB p.{r.house_page}</a>
        : <span title="Not in the House bill">HB —</span>}
      {r.senate_page
        ? <a href={senatePdfUrl(r.senate_doc, r.senate_page)} target="_blank" rel="noopener" title={`Senate committee report, ${annex}, PDF page ${r.senate_page}`}>Senate p.{r.senate_page}</a>
        : <span title={r.status === 'nep_only' ? 'Not in the Senate committee report' : `Not listed in ${annex}: the same as in the House bill`}>Senate —</span>}
    </span>
  );
}

/**
 * The version switch on the pages that are one Senate version's (leaderboards, districts, the executive report,
 * provisions, the dataset): a tab per version, each opening the same page in that version (Jason, 2026-12-09: "For
 * leaderboard pages and other areas that are CR specific, we will now require subpages to distinguish the versions").
 */
export function SenateVersionSwitch({ section, version, rest, search = '' }: {
  section: SenateVersionedSection;
  version: SenateVersion;
  /** The page within the section (a board id, a district id, a report page), kept when switching. */
  rest?: string;
  search?: string;
}) {
  return (
    <nav className="senate-version-switch" aria-label="Senate version">
      <span className="senate-version-switch-label">Senate version</span>
      {SENATE_VERSIONS.map((v) => {
        const on = v.key === version.key;
        return (
          <Link key={v.key} to={`${senateVersionPath(section, v, rest)}${search}`} className={on ? 'is-on' : ''}
            aria-current={on ? 'page' : undefined} title={v.about}>
            <b>{v.label}</b>
            <span>{versionDate(v)}{v.key === SENATE_CURRENT.key ? ' · newest' : ''}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** A version's short tag in page lists: "CR p.4", "2R p.12". */
const VERSION_TAG: Record<SenateVersionKey, string> = { cr: 'CR', r2: '2R', r3: '3R' };

/** What the newest Senate version did to a row against the one before it (build_compare.py `change`). */
export function SenateChangeChip({ change }: { change: SenateChange }) {
  const c = SENATE_CHANGE[change];
  if (!SENATE_PREVIOUS) return null;
  return (
    <span className="hgab-chip senate-chip senate-change-chip" style={{ ['--hgab-group' as string]: c.tone }}
      title={c.help(SENATE_PREVIOUS, SENATE_CURRENT)}>
      {c.label}
    </span>
  );
}
