/**
 * The Infrastructure section: a hub at /infrastructure and the topics it groups.
 * Jason (2026-12-01): "Let's have another link called "Infrastructure" and let's put the DPWH projects, Roads and
 * Bridges, Multi-Purpose Buildings, Flood control, Schools from the GAA 2000-2026 in it. For DPWH projects we need to
 * have links for Senate, House, and Nep. With highlighting Senate as the main one to browse."
 *
 * The topic pages keep their addresses (/gaa/roads, /gaa/multi-purpose/*, /gaa/flood-control/*, /schools/*); only
 * their menu, breadcrumb and primary tab moved. The DPWH project lists live in each stage's section and keep that
 * section's chrome; the links to them are DPWH_PROJECT_LINKS (components/InfraBits.tsx). No imports here: the masthead
 * reads this on every page.
 */
export const INFRA_ROOT = '/infrastructure';
export const INFRA_TITLE = 'Infrastructure';

/** Paths whose pages belong to the section (for the primary tab): the hub and the four topics. */
const INFRA_PREFIXES = [INFRA_ROOT, '/gaa/roads', '/gaa/multi-purpose', '/gaa/flood-control', '/schools'];

export function isInfraPath(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, '');
  return INFRA_PREFIXES.some((h) => p === h || p.startsWith(`${h}/`));
}
