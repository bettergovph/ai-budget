import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CHANGES_LIST_ROOT } from '../lib/hgab-changes-list';
import { CITIZEN_REPORTS_ROOT } from '../lib/citizen-reports';
import { INFRA_ROOT, INFRA_TITLE, isInfraPath } from '../lib/infrastructure';
import { INDICATORS_ROOT } from '../lib/indicators';


const LOGO_URL = 'https://assets.bettergov.ph/logos/png/horizontal-primary.png';

interface SiteHeaderProps {
  /** Extra class on the <header> for page-scoped variants (e.g. hero blend). */
  headerClassName?: string;
  /** Page-specific sub-nav rendered as a strip below the primary nav. */
  subNav?: ReactNode;
  /** Extra content placed inside the mobile drawer (e.g., per-page section nav, download links). */
  drawerExtras?: ReactNode;
  /** Right-side breadcrumb / meta string in the masthead-top utility row (e.g., "DEPARTMENT 07 · DEPED"). */
  crumb?: ReactNode;
  /** Compiled-meta string for the right side of the masthead-top row (e.g., "PHP 6.79T compiled"). */
  compiledMeta?: ReactNode;
}

const UTILITY_LINKS = [
  { href: 'https://bettergov.ph', label: 'BetterGov.ph' },
  { href: 'https://data.bettergov.ph', label: 'Open Data' },
  { href: 'https://about.bettergov.ph', label: 'About' },
];

// Worker-served (non-SPA) pages: the public API reference and the MCP
// section of the same document. Plain anchors, not <Link>s.
const DEV_LINKS = [
  { href: '/docs', label: 'API' },
  { href: '/docs#mcp', label: 'MCP' },
];

function isActivePath(pathname: string, href: string): boolean {
  const p = pathname.replace(/\/$/, '');
  const h = href.replace(/\/$/, '');
  if (h === '') return p === '';
  return p === h || p.startsWith(h + '/');
}

export default function SiteHeader({ headerClassName, subNav, drawerExtras, crumb, compiledMeta }: SiteHeaderProps) {
  const location = useLocation();
  // The drawer is "open at a pathname": navigating anywhere closes it without
  // an effect, since a different pathname simply no longer matches.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const menuOpen = openAt === location.pathname;
  const infra = isInfraPath(location.pathname);
  const setMenuOpen = (next: boolean | ((open: boolean) => boolean)) => {
    const value = typeof next === 'function' ? next(menuOpen) : next;
    setOpenAt(value ? location.pathname : null);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  // Auto-close drawer when the user clicks any link or button inside it (e.g.
  // a Portal section tab in drawerExtras). Avoids prop-drilling a callback.
  const handleDrawerClick: React.MouseEventHandler<HTMLElement> = (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('a, button')) setMenuOpen(false);
  };

  // The masthead coverage label follows the section you're in: the GAA portal
  // covers FY2020-2026 (a single year on the /gaa/:year browser), the /2027
  // microsite covers the FY2027 NEP alone, and /hgab the House bill stage.
  const gaaYear = /^\/gaa\/(\d{4})(?:\/|$)/.exec(location.pathname)?.[1];
  const coverage = location.pathname.startsWith('/learn') || location.pathname.startsWith('/glossary')
    || location.pathname.startsWith(CITIZEN_REPORTS_ROOT) || location.pathname.startsWith(INDICATORS_ROOT)
    || location.pathname.startsWith('/schools') || isActivePath(location.pathname, INFRA_ROOT)
    ? null // the guide, the glossary, the citizen reports, the schools and the Infrastructure hub span several documents; a fiscal-year tag would mislead
    : gaaYear
    ? `FY ${gaaYear}`
    : /^\/gaa\/(?:roads|multi-purpose|flood-control)(?:\/|$)/.test(location.pathname)
    ? 'FY 2015–2027'
    : location.pathname.startsWith('/gaa') || location.pathname.startsWith('/methodology')
    ? 'FY 2000–2026'
    : location.pathname.startsWith('/d/')
    || location.pathname.startsWith('/explore')
    ? 'FY 2020 \u2013 2026'
    : location.pathname.startsWith('/hgab')
    ? 'FY 2027 House bill'
    : location.pathname.startsWith('/senate')
    ? 'FY 2027 Senate'
    : location.pathname === '/' || location.pathname === '/overview'
    ? 'FY 2027 budget'
    : location.pathname.startsWith('/bicam')
    ? 'FY 2027 bicameral conference'
    : 'FY 2027 NEP';

  const today = useMemo(
    () =>
      new Date().toLocaleDateString('en-PH', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    [],
  );

  return (
    <>
      {/* Campaign strip: every page, above the (sticky) masthead, so it scrolls away.
          A plain link: the page is a static file the Worker serves. */}
      <a href={CHANGES_LIST_ROOT} className="campaign-strip">
        We are not ignorant <span aria-hidden="true">→</span>
      </a>
      <header className={`masthead ${headerClassName ?? ''}`.trim()}>
        {/* Full-bleed wrapper: carries the masthead's single horizontal rule
            so it runs edge to edge, while the content inside stays within the
            centred container. */}
        <div className="masthead-chrome">
        <div className="masthead-inner">
          <div className="masthead-top">
            <span className="masthead-meta-l">
              <span className="masthead-date">{today}</span>
              <span className="masthead-meta-sep">·</span>
              <span className="masthead-loc">Manila</span>
            </span>
            <span className="masthead-meta-r">
              {compiledMeta && (
                <>
                  <span className="masthead-compiled">{compiledMeta}</span>
                  <span className="masthead-meta-sep masthead-util-sep">·</span>
                </>
              )}
              <span className="masthead-util-item">
                <Link to="/review" className="masthead-util-link" title="Review the DPWH projects in the 2027 House bill, with their documents">
                  Review
                </Link>
                <span className="masthead-meta-sep">·</span>
              </span>
              {DEV_LINKS.map((l) => (
                <span key={l.label} className="masthead-util-item">
                  <a href={l.href} className="masthead-util-link">
                    {l.label}
                  </a>
                  <span className="masthead-meta-sep">·</span>
                </span>
              ))}
              {UTILITY_LINKS.map((l, i) => (
                <span key={l.label} className="masthead-util-item">
                  <a href={l.href} target="_blank" rel="noopener noreferrer" className="masthead-util-link">
                    {l.label} <span className="util-arrow">↗</span>
                  </a>
                  {i < UTILITY_LINKS.length - 1 && <span className="masthead-meta-sep">·</span>}
                </span>
              ))}
            </span>
          </div>

          <div className="logo-row">
            <Link to="/" aria-label="BetterGov · Philippines GAA" className="logo-link">
              <img src={LOGO_URL} alt="BetterGov.ph" className="logo-img" />
            </Link>
            <div className="logo-tag">
              <span className="logo-tag-divider" aria-hidden="true" />
              <span className="logo-tag-text">
                {crumb ? (
                  <>
                    {crumb}
                    {coverage && <span className="logo-tag-em">— {coverage}</span>}
                  </>
                ) : (
                  <>
                    Reports {coverage && <span className="logo-tag-em">— Philippines GAA, {coverage}</span>}
                  </>
                )}
              </span>
            </div>
            <button
              type="button"
              className={`hamburger ${menuOpen ? 'open' : ''}`}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-drawer"
              onClick={() => setMenuOpen((o) => !o)}
            >
              <span />
              <span />
              <span />
            </button>
          </div>

          <nav className="primary-nav" aria-label="Primary">
            {/* The budget's stages, newest first after the Overview (Jason, 2026-12-10: "Overview | Senate 2027 | House 2027 |
                NEP 2027"; before, 2026-11-25: "NEP 2027, House Bill 2027, Senate CR 2027"). The Overview is the landing page,
                the 2027 budget's story so far; the House's budget hearings sit under the House bill. */}
            <Link
              to="/"
              title="The 2027 budget so far: from the NEP to the bicameral conference"
              className={`primary-nav-link ${location.pathname === '/' || location.pathname === '/overview' ? 'active' : ''}`}
            >
              Overview
            </Link>
            {/* Jason, 2026-12-11: "a "Live Bicam" just after Overview", "with a green flashing dot": the bicameral conference,
                line by line, live. 2026-12-15, the conference done: "Bicam", no dot. 2026-12-23, the section has a sub-nav
                like the Senate's: the tab opens its Overview. */}
            <Link
              to="/bicam/2027/overview"
              title="The 2027 budget in the bicameral conference committee report, against the House bill and the Senate's version"
              className={`primary-nav-link ${location.pathname.startsWith('/bicam') ? 'active' : ''}`}
            >
              Bicam
            </Link>
            <Link
              to="/senate/2027/overview"
              title="The Senate's versions of the 2027 budget: committee report, second and third reading"
              className={`primary-nav-link ${location.pathname.startsWith('/senate') ? 'active' : ''}`}
            >
              Senate 2027
            </Link>
            <Link
              to="/hgab"
              title="House Appropriations Bill 2027, and the House's budget hearings"
              className={`primary-nav-link ${location.pathname.startsWith('/hgab') || location.pathname.startsWith('/hearings') ? 'active' : ''}`}
            >
              House Bill 2027
            </Link>
            <Link
              to="/2027"
              title="National Expenditure Program 2027"
              className={`primary-nav-link ${location.pathname.startsWith('/2027') ? 'active' : ''}`}
            >
              NEP 2027
            </Link>
            {/* Jason (2026-12-01): "another link called "Infrastructure"", before the GAA: DPWH projects (Senate first),
                roads and bridges, multi-purpose buildings, flood control and schools (lib/infrastructure.ts). */}
            <Link
              to={INFRA_ROOT}
              title="DPWH projects in the 2027 budget, roads and bridges, multi-purpose buildings, flood control and schools"
              className={`primary-nav-link ${infra ? 'active' : ''}`}
            >
              {INFRA_TITLE}
            </Link>
            <Link
              to="/gaa"
              title="General Appropriations Acts, 2000–2026"
              className={`primary-nav-link ${!infra && (isActivePath(location.pathname, '/gaa') || location.pathname.startsWith('/d/')) ? 'active' : ''}`}
            >
              GAA 2000–2026
            </Link>
            <Link
              to={CITIZEN_REPORTS_ROOT}
              className={`primary-nav-link ${isActivePath(location.pathname, CITIZEN_REPORTS_ROOT) ? 'active' : ''}`}
            >
              Citizen Reports
            </Link>
            <Link
              to="/learn"
              className={`primary-nav-link ${isActivePath(location.pathname, '/learn') || isActivePath(location.pathname, '/glossary') ? 'active' : ''}`}
            >
              Learn
            </Link>
            {/* Jason, 2026-12-11 ("The nav is too packed now"): Review moved to the links at the top right, the 2026 Budget
                Tracker to the footer. */}
          </nav>

        </div>
        </div>
        {subNav && (
          <div className="primary-subnav">
            <div className="primary-subnav-inner">{subNav}</div>
          </div>
        )}
      </header>

      {menuOpen && (
        <div className="drawer-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />
      )}
      <aside
        id="mobile-drawer"
        className={`drawer ${menuOpen ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        onClick={handleDrawerClick}
      >
        <div className="drawer-head">
          <span className="drawer-eyebrow">BetterGov · Reports</span>
          <button
            type="button"
            className="drawer-close"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            ×
          </button>
        </div>
        <nav className="drawer-nav" aria-label="Site sections">
          <Link className="drawer-link" to="/" onClick={() => setMenuOpen(false)}>
            Overview <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to="/bicam/2027/overview" onClick={() => setMenuOpen(false)}>
            Bicam <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to="/senate/2027/overview" onClick={() => setMenuOpen(false)}>
            Senate 2027 <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to="/hgab" onClick={() => setMenuOpen(false)}>
            House Bill 2027 <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to="/2027" onClick={() => setMenuOpen(false)}>
            NEP 2027 <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to={INFRA_ROOT} onClick={() => setMenuOpen(false)}>
            {INFRA_TITLE} <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to="/gaa" onClick={() => setMenuOpen(false)}>
            GAA 2000–2026 <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to={CITIZEN_REPORTS_ROOT} onClick={() => setMenuOpen(false)}>
            Citizen Reports <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to="/learn" onClick={() => setMenuOpen(false)}>
            Learn <span className="drawer-link-arrow">→</span>
          </Link>
          <Link className="drawer-link" to="/review" onClick={() => setMenuOpen(false)}>
            Review <span className="drawer-link-arrow">→</span>
          </Link>
        </nav>

        {drawerExtras && <div className="drawer-extras">{drawerExtras}</div>}

        <div className="drawer-section">
          <span className="drawer-eyebrow">For developers</span>
          <a
            className="drawer-link drawer-link-cross"
            href="/docs"
            onClick={() => setMenuOpen(false)}
          >
            Public API docs <span className="drawer-link-arrow">→</span>
          </a>
          <a
            className="drawer-link drawer-link-cross"
            href="/docs#mcp"
            onClick={() => setMenuOpen(false)}
          >
            MCP server for AI agents <span className="drawer-link-arrow">→</span>
          </a>
        </div>

        <div className="drawer-section">
          <span className="drawer-eyebrow">Elsewhere on BetterGov</span>
          {UTILITY_LINKS.map((l) => (
            <a
              key={l.label}
              className="drawer-link drawer-link-cross"
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
            >
              {l.label} <span className="drawer-link-arrow">↗</span>
            </a>
          ))}
          <a
            className="drawer-link drawer-link-cross"
            href="https://2026-budget.bettergov.ph"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMenuOpen(false)}
          >
            2026 Budget Tracker <span className="drawer-link-arrow">↗</span>
          </a>
        </div>
      </aside>
    </>
  );
}
