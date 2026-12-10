/**
 * The Senate's versions of the FY2027 budget bill (HB 10858), oldest first. Mirrors `scripts/senate-cr/versions.py`
 * (the pipeline's registry): add the third reading there and here.
 *
 * Each version states the whole Senate version against the House bill, so each is built on its own into
 * R2 `senate/2027/<key>/` (the files the committee report's pages read before, one folder per version), and
 * `senate/2027/compare/<program>/projects.parquet` puts them side by side (`<key>_php`, `<key>_status`, ...).
 *
 * Pages that are one version's (leaderboards, districts, the executive report, provisions, the dataset) take the
 * version's slug in their address (`/senate/2027/leaderboard/second-reading`); their old addresses without one
 * meant the committee report and still open it. Tables (the line-by-line explorer, the project lists, project
 * pages) show every version as a column.
 */

export type SenateVersionKey = 'cr' | 'r2' | 'r3';

export interface SenateVersion {
  key: SenateVersionKey;
  /** The address segment: /senate/2027/leaderboard/<slug>. */
  slug: string;
  /** "Committee report", "Second reading". */
  label: string;
  /** Table headings: "Committee report", "2nd reading". */
  short: string;
  /** In a sentence: "the Senate committee report". */
  name: string;
  /** When the Senate's PDFs were prepared. */
  date: string;
  /** What the version is, for readers. */
  about: string;
}

export const SENATE_VERSIONS: readonly SenateVersion[] = [
  {
    key: 'cr', slug: 'committee-report', label: 'Committee report', short: 'Committee report',
    name: 'the Senate committee report', date: '2026-11-19',
    about: "The Senate Committee on Finance's report on the House bill: its amendments, before the Senate debated them.",
  },
  {
    key: 'r2', slug: 'second-reading', label: 'Second reading', short: '2nd reading',
    name: 'the Senate version on second reading', date: '2026-12-08',
    about:
      'The committee report with the amendments the Senate adopted on second reading: the text printed "For Third Reading", which the Senate votes on next.',
  },
  {
    // Received 2026-12-10: ten of its twelve PDFs are the second reading's, byte for byte; the General Summary and
    // Annex A are reissued as "Approved on Third Reading" with every name and amount unchanged.
    key: 'r3', slug: 'third-reading', label: 'Third reading', short: '3rd reading',
    name: 'the Senate version approved on third reading', date: '2026-12-10',
    about:
      'The bill as the Senate passed it on third reading, the Senate’s side in the bicameral conference. Its amounts and amendments are the second reading’s, unchanged: only the documents’ headers now say "Approved on Third Reading".',
  },
];

/** The newest version: what the Senate pages show by default and what the House bill pages' Senate column reads. */
export const SENATE_CURRENT: SenateVersion = SENATE_VERSIONS[SENATE_VERSIONS.length - 1];
/** The version before the newest, which the "changes" compare against (null with one version). */
export const SENATE_PREVIOUS: SenateVersion | null = SENATE_VERSIONS.length > 1 ? SENATE_VERSIONS[SENATE_VERSIONS.length - 2] : null;
/** The version old addresses without a version meant. */
export const SENATE_LEGACY: SenateVersion = SENATE_VERSIONS[0];

export function senateVersion(key: SenateVersionKey): SenateVersion {
  return SENATE_VERSIONS.find((v) => v.key === key)!;
}

export function versionBySlug(slug: string | undefined | null): SenateVersion | null {
  return SENATE_VERSIONS.find((v) => v.slug === slug) ?? null;
}

/** "Dec 8, 2026", the date in Manila wherever the reader is. */
export function versionDate(v: SenateVersion): string {
  return new Date(`${v.date}T00:00:00+08:00`).toLocaleDateString('en-PH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' });
}

/**
 * What a newer version did to a row against the one before it (build_compare.py `change`): reader labels, most
 * newsworthy first.
 */
export type SenateChange = 'removed' | 'reduced' | 'restored' | 'raised' | 'added' | 'restored_house' | 'restored_nep' | 'dropped' | 'same';
export const SENATE_CHANGE_ORDER: readonly SenateChange[] = ['restored', 'removed', 'raised', 'reduced', 'added', 'restored_house', 'restored_nep', 'dropped', 'same'];
export const SENATE_CHANGE: Record<SenateChange, { label: string; help: (from: SenateVersion, to: SenateVersion) => string; tone: string }> = {
  restored: {
    label: 'Put back', tone: 'var(--positive)',
    help: (f, t) => `Removed in ${f.name}, funded again in ${t.name}.`,
  },
  removed: {
    label: 'Newly removed', tone: 'var(--negative)',
    help: (f, t) => `Funded in ${f.name}, removed in ${t.name}.`,
  },
  raised: { label: 'Raised', tone: 'var(--positive)', help: (f, t) => `More in ${t.name} than in ${f.name}.` },
  reduced: { label: 'Reduced', tone: '#b06a12', help: (f, t) => `Less in ${t.name} than in ${f.name}.` },
  added: {
    // "New Senate project" (Jason, 2026-12-09): checked against the NEP, both House readings and the committee report.
    label: 'New Senate project', tone: '#2f6fb3',
    help: (f, t) => `Not in the NEP, the House bill or ${f.name}: ${t.name} inserts it.`,
  },
  restored_house: {
    // The same project as a House bill line the Senate removes, inserted again (build_site.py `dpwh_insertions`).
    label: 'Restored from the House bill', tone: 'var(--positive)',
    help: (f, t) => `A House bill project ${t.name} removes and inserts again at its own amount (not in ${f.name}).`,
  },
  restored_nep: {
    label: 'Restored from the NEP', tone: '#1f7f86',
    help: (f, t) => `An NEP project the House bill dropped: ${t.name} puts it back (not in ${f.name}).`,
  },
  dropped: {
    label: 'Insertion dropped', tone: 'var(--negative)',
    help: (f, t) => `Inserted in ${f.name}, not in ${t.name}.`,
  },
  same: { label: 'Same amount', tone: 'var(--ink-3)', help: (f, t) => `The same amount in ${f.name} and ${t.name}.` },
};

// ---------------------------------------------------------------------------
// Addresses of the pages that are one version's
// ---------------------------------------------------------------------------

/** The sections whose pages are one version's: /senate/2027/<section>/<version slug>[/<rest>]. */
export type SenateVersionedSection = 'leaderboard' | 'districts' | 'report' | 'provisions' | 'data';

const ROOT = '/senate/2027';

/** `/senate/2027/<section>/<slug>[/<rest>]`; `rest` is joined as given (encode ids before). */
export function senateVersionPath(section: SenateVersionedSection, v: SenateVersion, rest?: string | null): string {
  return `${ROOT}/${section}/${v.slug}${rest ? `/${rest.replace(/^\/+/, '')}` : ''}`;
}

/**
 * The version a page address names, or where to send it. `/senate/2027/<section>` alone opens the newest version;
 * `/senate/2027/<section>/<something else>` is an address from before versions (a board, a district, a report page),
 * which meant the committee report: it opens there, the rest of the address and the query kept. Pure.
 */
export function senateVersionFromPath(
  pathname: string, search: string, section: SenateVersionedSection,
): { version: SenateVersion | null; rest: string; redirect: string | null } {
  const base = `${ROOT}/${section}`;
  const tail = pathname.replace(/\/+$/, '').slice(base.length).replace(/^\/+/, '');
  const [first, ...more] = tail ? tail.split('/') : [];
  if (!first) return { version: null, rest: '', redirect: `${senateVersionPath(section, SENATE_CURRENT)}${search}` };
  const v = versionBySlug(first);
  if (v) return { version: v, rest: more.join('/'), redirect: null };
  return { version: null, rest: tail, redirect: `${senateVersionPath(section, SENATE_LEGACY, tail)}${search}` };
}
