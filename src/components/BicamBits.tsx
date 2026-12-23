/**
 * Chrome for the Bicam section (`/bicam/2027`), in the Senate section's shape (SenateBits.tsx; Jason, 2026-12-23:
 * "Under bicam we now need a subnav to have our pages similar to the Senate"): the masthead with the section's sub-nav,
 * the hero, and the notice the pages end with. The sub-nav: Overview, Browser (the line-by-line browser, BicamApp: in
 * the Senate's "Line by line" place), the four project lists (the browser's annexes), Foreign-assisted, About. Red Flags,
 * Double Entries, Leaderboards, Districts and Provisions join it as their bicam pages are built.
 */
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SiteHeader from './SiteHeader';
import { SectionMenu } from './HgabBits';
import { PROGRAM_NAV } from '../lib/hgab-ui';
import { BICAM_ROOT } from '../lib/bicam';
import { BICAM_ABOUT, BICAM_FAP_ROOT, BICAM_OVERVIEW, bicamAnnexPath } from '../lib/bicam-section';
import '../hgab.css';
import '../senate.css';

/** Where the browser lives: its General Summary, departments, the "Changed" page and the history (not the annexes). */
const isBrowser = (path: string) => path === BICAM_ROOT || ['/d/', '/approved', '/changes'].some((p) => path.startsWith(`${BICAM_ROOT}${p}`));

export function BicamHeader({ crumb, heroBlend = false }: { crumb?: ReactNode; heroBlend?: boolean }) {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, '') || BICAM_ROOT;
  const lead = [
    { to: BICAM_OVERVIEW, label: 'Overview', on: path === BICAM_OVERVIEW },
    { to: BICAM_ROOT, label: 'Browser', on: isBrowser(path) },
  ];
  const programs = PROGRAM_NAV.map((p) => ({ to: bicamAnnexPath(p.key), label: p.label, on: path === bicamAnnexPath(p.key) }));
  const tail = [{ to: BICAM_FAP_ROOT, label: 'Foreign-assisted', on: path === BICAM_FAP_ROOT }];
  const aboutKey = BICAM_ABOUT.find((a) => path === a.to)?.key ?? null;
  const link = (n: { to: string; label: string; on: boolean }) => (
    <Link key={n.to} to={n.to} className={n.on ? 'active' : ''} aria-current={n.on ? 'page' : undefined}>{n.label}</Link>
  );
  return (
    <SiteHeader
      headerClassName={heroBlend ? 'masthead-hero-blend' : undefined}
      crumb={crumb}
      compiledMeta="The bicameral conference committee report on HB 10858"
      subNav={
        <nav className="view-tabs section-tabs hgab-subnav" aria-label="FY2027 bicameral conference sections">
          {lead.map(link)}
          {programs.map(link)}
          {tail.map(link)}
          <SectionMenu label="About" items={[...BICAM_ABOUT]} active={aboutKey != null} currentKey={aboutKey} />
        </nav>
      }
      drawerExtras={
        <nav className="nep-drawer-nav hgab-drawer-nav" aria-label="FY2027 bicameral conference sections">
          <p className="hgab-drawer-eyebrow">The 2027 budget in the bicameral conference</p>
          {lead.map(link)}
          {programs.map(link)}
          {tail.map(link)}
          {BICAM_ABOUT.map((a) => <Link key={a.key} to={a.to} className={aboutKey === a.key ? 'active' : ''}>{a.label}</Link>)}
        </nav>
      }
    />
  );
}

/** The section's hero: the Senate's band, with "FY2027 · Bicam" in the trail. */
export function BicamHero({ crumb, title, dek, children, compact = false }: {
  crumb: ReactNode; title: ReactNode; dek?: ReactNode; children?: ReactNode; compact?: boolean;
}) {
  const trail = (
    <span className="hgab-crumb" aria-label="Breadcrumb">
      <span>FY2027</span>
      <span className="hgab-crumb-sep" aria-hidden="true">·</span>
      <Link to={BICAM_OVERVIEW}>Bicam</Link>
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
        {children}
      </div>
    </section>
  );
}

/** What every page ends with: what the bicam report is, and what a change between two documents does and doesn't say. */
export function BicamNotice() {
  return (
    <aside className="hgab-disclaimer senate-notice" aria-label="Disclaimer">
      <p className="hgab-disclaimer-eyebrow">Disclaimer</p>
      <p className="hgab-disclaimer-item">
        <strong>The bicameral conference committee report, not yet law.</strong> The report settles one text from the House
        bill and the Senate’s version; both chambers ratify it, and the President signs the budget into law and may veto
        items. The NEP, the House bill, the Senate’s version and the report are versions of the same budget: compare them,
        never add them.
      </p>
      <p className="hgab-disclaimer-item">
        <strong>No allegations.</strong> A change, an insertion or a project put back is a difference between two documents,
        nothing more. The report does not say who asked for a change or why.
      </p>
    </aside>
  );
}

export function BicamLoading({ what }: { what: string }) {
  return (
    <>
      <BicamHeader />
      <main className="nep-main" aria-busy="true"><span className="visually-hidden" role="status">Loading {what}…</span></main>
    </>
  );
}

export function BicamError({ message }: { message: string }) {
  return (
    <>
      <BicamHeader />
      <main className="nep-status nep-status-error">
        <p>{message}</p>
        <p><Link to={BICAM_OVERVIEW}>Back to the Bicam overview</Link></p>
      </main>
    </>
  );
}
