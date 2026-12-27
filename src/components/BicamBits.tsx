/**
 * Chrome for the Bicam section (`/bicam/2027`), in the Senate section's shape (SenateBits.tsx; Jason, 2026-12-23:
 * "Under bicam we now need a subnav to have our pages similar to the Senate"): the masthead with the section's sub-nav,
 * the hero, the notice the pages end with, and the House bill → bicam bars of a project list. The sub-nav: Overview,
 * Browser (the line-by-line browser, BicamApp: in the Senate's "Line by line" place), the four project lists' menus
 * (Overview, Projects: their own pages, BicamProgram.tsx, as the Senate's), Foreign-assisted, About, Leaderboards after
 * the Browser (BicamLeaderboard.tsx), and Districts after it (BicamDistricts.tsx, BicamDistrict.tsx); Insertions after
 * Foreign-assisted (BicamInsertions.tsx; Jason, 2026-12-27), then Double Entries (BicamDouble.tsx; Jason, 2026-12-24).
 * Red Flags and Provisions join it as their bicam pages are built.
 */
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SiteHeader from './SiteHeader';
import { SectionMenu } from './HgabBits';
import { PROGRAM_NAV } from '../lib/hgab-ui';
import * as fmt from '../lib/format';
import { BICAM_ROOT } from '../lib/bicam';
import {
  BICAM_ABOUT, BICAM_BROWSER, BICAM_DISTRICTS_ROOT, BICAM_DISTRICT_VIEWS, BICAM_FAP_ROOT, BICAM_LEADERBOARD_ROOT, BICAM_OVERVIEW, bicamDistrictsHref,
  type Count,
} from '../lib/bicam-section';
import { BICAM_PROGRAM_VIEWS, bicamProgramPath } from '../lib/bicam-programs';
import { BICAM_DOUBLE_ROOT } from '../lib/bicam-double';
import { BICAM_INSERTIONS_ROOT } from '../lib/bicam-insertions';
import '../hgab.css';
import '../senate.css';
import '../bicam-section.css';

/** Where the browser lives: its General Summary, departments, annexes, the "Changed" page and the history. */
const isBrowser = (path: string) => path === BICAM_ROOT || ['/d/', '/annex/', '/approved', '/changes'].some((p) => path.startsWith(`${BICAM_ROOT}${p}`));
/** The Browser menu's item being shown: the summary or one of its volume sections, an annex, "Changed"; a department, none. */
function browserKey(path: string, hash: string): string | null {
  if (path === BICAM_ROOT) return hash === '#vol-ia' || hash === '#vol-ib' ? hash.slice(1) : 'summary';
  const annex = path.match(/\/annex\/([^/]+)$/)?.[1];
  if (annex) return `annex-${annex}`;
  return path === `${BICAM_ROOT}/approved` ? 'changed' : null;
}

export function BicamHeader({ crumb, compiledMeta, heroBlend = false }: { crumb?: ReactNode; compiledMeta?: ReactNode; heroBlend?: boolean }) {
  const { pathname, search, hash } = useLocation();
  const path = pathname.replace(/\/+$/, '') || BICAM_ROOT;
  const view = new URLSearchParams(search).get('view') ?? 'overview';
  const lead = [{ to: BICAM_OVERVIEW, label: 'Overview', on: path === BICAM_OVERVIEW }];
  const browserOn = isBrowser(path);
  const programOn = (k: string) => path === `${BICAM_ROOT}/${k}`;
  // After the Browser: Leaderboards (Red Flags joins before it when it is built).
  const mid = [
    { to: BICAM_LEADERBOARD_ROOT, label: 'Leaderboards', on: path === BICAM_LEADERBOARD_ROOT || path.startsWith(`${BICAM_LEADERBOARD_ROOT}/`) },
  ];
  // Districts after Leaderboards, a menu of the index's three views, as the Senate's; a district page has no view.
  const districtsOn = path === BICAM_DISTRICTS_ROOT || path.startsWith(`${BICAM_DISTRICTS_ROOT}/`);
  const districtsKey = path === BICAM_DISTRICTS_ROOT ? (BICAM_DISTRICT_VIEWS.find((v) => v.key === view)?.key ?? 'overview') : null;
  const districtItems = BICAM_DISTRICT_VIEWS.map((v) => ({ key: v.key, label: v.label, to: bicamDistrictsHref(v.key) }));
  // After the programs' menus: Foreign-assisted, Insertions (Jason, 2026-12-27: "Put the link after foreign-assisted
  // projects"), then Double Entries (Jason, 2026-12-24: "Move the double entries after foreign assisted"; it was after the
  // Browser).
  const tail = [
    { to: BICAM_FAP_ROOT, label: 'Foreign-assisted', on: path === BICAM_FAP_ROOT },
    { to: BICAM_INSERTIONS_ROOT, label: 'Insertions', on: path === BICAM_INSERTIONS_ROOT },
    { to: BICAM_DOUBLE_ROOT, label: 'Double Entries', on: path === BICAM_DOUBLE_ROOT },
  ];
  const aboutKey = BICAM_ABOUT.find((a) => path === a.to)?.key ?? null;
  const link = (n: { to: string; label: string; on: boolean }) => (
    <Link key={n.to} to={n.to} className={n.on ? 'active' : ''} aria-current={n.on ? 'page' : undefined}>{n.label}</Link>
  );
  return (
    <SiteHeader
      headerClassName={heroBlend ? 'masthead-hero-blend' : undefined}
      crumb={crumb}
      compiledMeta={compiledMeta ?? 'The bicameral conference committee report on HB 10858'}
      subNav={
        <nav className="view-tabs section-tabs hgab-subnav" aria-label="FY2027 bicameral conference sections">
          {lead.map(link)}
          <SectionMenu label="Browser" items={[...BICAM_BROWSER]} active={browserOn} currentKey={browserOn ? browserKey(path, hash) : null} />
          {mid.map(link)}
          <SectionMenu label="Districts" items={districtItems} active={districtsOn} currentKey={districtsKey} />
          {PROGRAM_NAV.map((p) => (
            <SectionMenu
              key={p.key}
              label={p.label}
              items={BICAM_PROGRAM_VIEWS.map((v) => ({ key: v.key, label: v.label, to: bicamProgramPath(p.key, v.key) }))}
              active={programOn(p.key)}
              currentKey={programOn(p.key) ? view : null}
            />
          ))}
          {tail.map(link)}
          <SectionMenu label="About" items={[...BICAM_ABOUT]} active={aboutKey != null} currentKey={aboutKey} />
        </nav>
      }
      drawerExtras={
        <nav className="nep-drawer-nav hgab-drawer-nav" aria-label="FY2027 bicameral conference sections">
          <p className="hgab-drawer-eyebrow">The 2027 budget in the bicameral conference</p>
          {lead.map(link)}
          <div className="hgab-drawer-group">
            <Link to={BICAM_ROOT} className={browserOn ? 'active' : ''} aria-current={path === BICAM_ROOT && !hash ? 'page' : undefined}>Browser</Link>
            <div className="hgab-drawer-sub">
              {BICAM_BROWSER.filter((b) => b.key !== 'summary').map((b) => (
                <Link key={b.key} to={b.to} className={browserOn && browserKey(path, hash) === b.key ? 'active' : ''}>{b.label}</Link>
              ))}
            </div>
          </div>
          {mid.map(link)}
          <div className="hgab-drawer-group">
            <Link to={BICAM_DISTRICTS_ROOT} className={districtsOn ? 'active' : ''} aria-current={districtsKey === 'overview' ? 'page' : undefined}>Districts</Link>
            <div className="hgab-drawer-sub">
              {districtItems.filter((v) => v.key !== 'overview').map((v) => (
                <Link key={v.key} to={v.to} className={districtsKey === v.key ? 'active' : ''} aria-current={districtsKey === v.key ? 'page' : undefined}>{v.label}</Link>
              ))}
            </div>
          </div>
          {PROGRAM_NAV.map((p) => (
            <div className="hgab-drawer-group" key={p.key}>
              <Link to={bicamProgramPath(p.key)} className={programOn(p.key) ? 'active' : ''}
                aria-current={programOn(p.key) && view === 'overview' ? 'page' : undefined}>{p.label}</Link>
              <div className="hgab-drawer-sub">
                {BICAM_PROGRAM_VIEWS.filter((v) => v.key !== 'overview').map((v) => (
                  <Link key={v.key} to={bicamProgramPath(p.key, v.key)} className={programOn(p.key) && view === v.key ? 'active' : ''}
                    aria-current={programOn(p.key) && view === v.key ? 'page' : undefined}>{v.label}</Link>
                ))}
              </div>
            </div>
          ))}
          {tail.map(link)}
          {BICAM_ABOUT.map((a) => <Link key={a.key} to={a.to} className={aboutKey === a.key ? 'active' : ''}>{a.label}</Link>)}
        </nav>
      }
    />
  );
}

/** The section's hero: the Senate's band, with "FY2027 · Bicam" in the trail. */
export function BicamHero({ crumb, title, dek, note, children, compact = false }: {
  crumb: ReactNode; title: ReactNode; dek?: ReactNode; note?: ReactNode; children?: ReactNode; compact?: boolean;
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

/** What every page ends with: what the bicam report is, and what a change between two documents does and doesn't say. */
export function BicamNotice() {
  return (
    <aside className="hgab-disclaimer senate-notice" aria-label="Disclaimer">
      <p className="hgab-disclaimer-eyebrow">Disclaimer</p>
      <p className="hgab-disclaimer-item">
        <strong>The bicameral conference committee report, ratified, not yet law.</strong> The report settles one text from
        the House bill and the Senate’s version; both chambers ratified it on 23 December 2026, and the President signs the
        budget into law and may veto items. The NEP, the House bill, the Senate’s version and the report are versions of the same budget: compare them,
        never add them.
      </p>
      <p className="hgab-disclaimer-item">
        <strong>No allegations.</strong> A change, an insertion or a restored project is a difference between two documents,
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

/** A project list's figures for its bars: report.json's `programs[k]`, or a program page's summary. */
export interface BarsInput {
  house: number; bicam: number; kept: Count; raised: Count; cut: Count; removed: Count; senate_added_kept: Count; new: Count;
}
/**
 * The House bill and the report as two bars on one scale, as the Senate overview's program cards: what the report
 * keeps is grey on both; what it removes or reduces is red on the House bar; what it adds (raises, the Senate's
 * insertions it keeps, its own new projects, NEP projects it puts back) is coloured on the report's bar. Each part has
 * a plain sentence. `nepN`: how many NEP projects it puts back (their amount is what's left of the report's total).
 */
export function ProgramBars({ p, nepN }: { p: BarsInput; nepN: number }) {
  const n = (v: number) => v.toLocaleString();
  const plural = (k: number, one: string) => `${n(k)} ${k === 1 ? one : `${one}s`}`;
  const kept = p.kept.house + p.raised.house + p.cut.bicam;
  const removed = p.removed.house + (p.cut.house - p.cut.bicam);
  const raised = p.raised.bicam - p.raised.house;
  const senate = p.senate_added_kept.bicam;
  const own = p.new.bicam;
  const nep = p.bicam - (kept + raised + senate + own);
  const scale = Math.max(p.house, p.bicam) || 1;
  const w = (v: number) => `${(Math.max(0, v) / scale) * 100}%`;
  const parts: Array<{ key: string; tone: string; text: string; amount: string; show: boolean }> = [
    { key: 'removed', tone: 'is-removed', show: removed > 0,
      text: `${plural(p.removed.n + p.cut.n, 'House project')} removed${p.cut.n ? ` or reduced (${n(p.cut.n)} reduced)` : ''}`, amount: `−${fmt.shortPhp(removed)}` },
    { key: 'raised', tone: 'is-raised', show: raised > 0, text: `${plural(p.raised.n, 'project')} raised`, amount: `+${fmt.shortPhp(raised)}` },
    { key: 'senate', tone: 'is-inserted', show: senate > 0, text: `${plural(p.senate_added_kept.n, 'Senate insertion')} kept`, amount: `+${fmt.shortPhp(senate)}` },
    { key: 'own', tone: 'bco-is-own', show: own > 0, text: `${plural(p.new.n, 'project')} only in the report`, amount: `+${fmt.shortPhp(own)}` },
    { key: 'nep', tone: 'is-restored', show: nep > 0, text: `${plural(nepN, 'NEP project')} neither chamber funded, restored from NEP`, amount: `+${fmt.shortPhp(nep)}` },
    { key: 'kept', tone: 'is-kept', show: true, text: `${plural(p.kept.n, 'project')} keep the House bill’s amount`, amount: fmt.shortPhp(p.kept.bicam) },
  ];
  return (
    <>
      <div className="senate-pc-bars" role="img"
        aria-label={`House bill ${fmt.shortPhp(p.house)}: ${fmt.shortPhp(kept)} kept, ${fmt.shortPhp(removed)} removed. Bicam report ${fmt.shortPhp(p.bicam)}: ${fmt.shortPhp(kept)} kept, ${fmt.shortPhp(raised + senate + own + nep)} added.`}>
        <span className="senate-pc-label">House bill</span>
        <span className="senate-pc-bar">
          <i className="is-kept" style={{ width: w(kept) }} />
          <i className="is-removed" style={{ width: w(removed) }} />
        </span>
        <span className="senate-pc-label">Bicam</span>
        <span className="senate-pc-bar">
          <i className="is-kept" style={{ width: w(kept) }} />
          <i className="is-raised" style={{ width: w(raised) }} />
          <i className="is-inserted" style={{ width: w(senate) }} />
          <i className="bco-is-own" style={{ width: w(own) }} />
          <i className="is-restored" style={{ width: w(nep) }} />
        </span>
      </div>
      <ul className="senate-pc-parts">
        {parts.filter((x) => x.show).map((x) => (
          <li key={x.key}><i className={x.tone} aria-hidden="true" /><span>{x.text}</span><b>{x.amount}</b></li>
        ))}
      </ul>
    </>
  );
}
