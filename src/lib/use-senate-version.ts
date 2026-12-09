/**
 * The Senate version a page's address names (`senateVersionFromPath`), for the pages that are one version's:
 * leaderboards, districts, the executive report, provisions and the dataset. `redirect` is set when the address has
 * no version (send it to the newest) or is one from before versions (send it to the committee report).
 *
 *   const { version, rest, redirect } = useSenateVersion('leaderboard');
 *   if (redirect) return <Navigate to={redirect} replace />;
 */
import { useLocation } from 'react-router-dom';
import { SENATE_CURRENT, senateVersionFromPath, type SenateVersion, type SenateVersionedSection } from './senate-versions';

export function useSenateVersion(section: SenateVersionedSection): { version: SenateVersion; rest: string; redirect: string | null } {
  const { pathname, search } = useLocation();
  const r = senateVersionFromPath(pathname, search, section);
  return { version: r.version ?? SENATE_CURRENT, rest: r.rest, redirect: r.redirect };
}
