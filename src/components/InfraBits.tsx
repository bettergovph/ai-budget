/**
 * The Infrastructure section's chrome (Jason, 2026-12-01; src/lib/infrastructure.ts): the masthead with its tabs,
 * "Overview" (the hub, /infrastructure) then a dropdown per topic: DPWH projects (Senate, House bill, NEP; the Senate
 * list is the main one), roads and bridges, multi-purpose buildings, flood control, schools. And a compact page heading
 * whose breadcrumb leads back to the hub.
 * The topics came from the GAA tabs (2026-11-23: "These are no longer hgab but rather should be in the GAA", "Make the
 * roads and bridges a dropdown with an overview + leaderboard links"). The dropdown is the House bill nav's (HgabBits
 * SectionMenu); the heading reuses hgab.css's compact page head.
 */
import { Fragment, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SiteHeader from './SiteHeader';
import { SectionMenu } from './HgabBits';
import { INFRA_ROOT, INFRA_TITLE } from '../lib/infrastructure';
import { INFRA_TOPICS } from '../lib/infrastructure-topics';
import '../hgab.css';

/** The topic dropdowns, for the Infrastructure tabs. */
function InfraTopicMenus() {
  const here = useLocation().pathname.replace(/\/+$/, '');
  return (
    <>
      {INFRA_TOPICS.map((t) => {
        // The DPWH links carry a query (?view=projects): match on the path, as the address bar shows it.
        const current = t.items.find((x) => x.to.split('?')[0] === here)?.key ?? null;
        const inside = current != null || (t.prefix != null && (here === t.prefix || here.startsWith(`${t.prefix}/`)));
        if (t.items.length === 1) {
          return (
            <Link key={t.key} to={t.items[0].to} className={current ? 'active' : ''} aria-current={current ? 'page' : undefined}>
              {t.label}
            </Link>
          );
        }
        return <SectionMenu key={t.key} label={t.label} items={t.items} active={inside} currentKey={current} />;
      })}
    </>
  );
}

export function InfraHeader({ crumb }: { crumb?: ReactNode }) {
  return (
    <SiteHeader
      crumb={crumb}
      subNav={
        <nav className="view-tabs section-tabs gaa-subnav" aria-label="Infrastructure sections">
          <InfraOverviewTab />
          <InfraTopicMenus />
        </nav>
      }
      drawerExtras={
        <>
          <Link className="drawer-link" to={INFRA_ROOT}>{INFRA_TITLE}: Overview →</Link>
          {INFRA_TOPICS.flatMap((t) => t.items.map((x) => (
            <Link key={x.to} className="drawer-link" to={x.to}>{t.items.length > 1 ? `${t.label}: ${x.label}` : t.label} →</Link>
          )))}
        </>
      }
    />
  );
}

function InfraOverviewTab() {
  const on = useLocation().pathname.replace(/\/+$/, '') === INFRA_ROOT;
  return <Link to={INFRA_ROOT} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>Overview</Link>;
}

/** `trail`: the crumbs after "Infrastructure"; the last is the page itself. */
export function InfraPageHead({ trail, title, dek, note }: {
  trail: Array<{ label: string; to?: string }>;
  title: ReactNode;
  dek?: ReactNode;
  note?: ReactNode;
}) {
  return (
    <header className="hgab-pagehead">
      <div className="hgab-pagehead-inner">
        <p className="page-eyebrow">
          <span className="hgab-crumb" aria-label="Breadcrumb">
            <Link to={INFRA_ROOT}>{INFRA_TITLE}</Link>
            {trail.map((c) => (
              <Fragment key={c.label}>
                <span className="hgab-crumb-sep" aria-hidden="true">·</span>
                {c.to ? <Link to={c.to}>{c.label}</Link> : <span className="hgab-crumb-here">{c.label}</span>}
              </Fragment>
            ))}
          </span>
        </p>
        <h1 className="page-title">{title}</h1>
        {dek && <p className="page-dek">{dek}</p>}
        {note && <p className="hgab-pagehead-note">{note}</p>}
      </div>
    </header>
  );
}
