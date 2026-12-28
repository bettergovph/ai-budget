/**
 * The House transparency portal's DPWH documents, and the bicam stage they bring the documents and red flags to
 * (Jason, 2026-12-28: "update our red flags and their available documents so we can have a fresh list for the bicam
 * version … add a new column 'bicam' so we know what was changed for this stage").
 *
 * The portal (transparency.congress.gov.ph, files at hgab-transparency-portal.congress.gov.ph/Redacted/…) lists the
 * House bill's DPWH projects by DPWH folder code (2027DPWH-HGAB-NNNNN), each with its title, amount and documents,
 * redacted by Congress. The team's index of it (download_index.json, received 2026-12-28) is a snapshot in
 * data/hgab/2027/documents/sources/house-portal/. We don't download the files: we tie each folder to its House bill
 * row by title and amount, count the files, and link each to Congress's copy.
 *
 *  - A file with the same name as one of our Senate copies in the same folder is the same document: the Senate copy
 *    stays (it opens in the reviewer); only the others are new, source `portal`.
 *  - The portal's listing also ties Senate folders the research site left untied, and moves the few it tied to
 *    another row (link method `portal_listing`).
 *  - The portal's pages sit behind a Cloudflare check, so the reviewer can't show Congress's copies inside the page:
 *    they open on the portal, in a new tab.
 *
 * Pure: the builder, the verifier, the pages and the tests use it.
 */

export const PORTAL_SOURCE = {
  name: 'House transparency portal',
  site: 'https://transparency.congress.gov.ph/',
  files_host: 'hgab-transparency-portal.congress.gov.ph',
  /** When the team's index of the portal reached us (Asia/Manila). */
  received: '2026-12-28',
  /** The index's snapshot, under documents/sources/. */
  dir: 'house-portal',
  index: 'download_index.json',
  /** review.json as published before this update (the House stage), for the bicam column's before. */
  before: 'review-house-stage.json',
  /** The bicam report's DPWH lines (bicam/2027/programs/dpwh/projects.parquet), as published. */
  bicam: 'bicam-dpwh-projects.parquet',
} as const;

/** documents/bicam.parquet: one row per bicam DPWH line, its documents and red flag at the bicam stage. */
export const BICAM_DOCUMENTS_PATH = 'documents/bicam.parquet';
/** documents/bicam-update.json: what the House portal changed and fixed (BicamUpdate), for the report's Bicam update page. */
export const BICAM_UPDATE_PATH = 'documents/bicam-update.json';
/**
 * The House stage, kept as it was published on 2026-12-06 (Jason, 2026-12-28: "we also need to have a snapshot so we can
 * see what was changed and fixed"): review.json, the detail shards, the Parquet files, late.json and the dataset.
 */
export const HOUSE_SNAPSHOT_DIR = 'documents/snapshots/house-2026-12-06';
export const HOUSE_SNAPSHOT_DATE = '2026-12-06';

/**
 * The team report's own change note for the bicam update (the report only: its pages aren't linked from the site). The
 * verifier checks its figures against bicam-update.json and review.json.
 */
export const BICAM_REPORT_CHANGES = [
  {
    date: '2026-12-28',
    text:
      'Added: the Bicam update page. It compares the project list with a snapshot of the House bill stage (December 6, 2026) and lists what ' +
      'the House transparency portal’s listing fixed: 70 Senate folders moved to the right project, 2,261 tied, 5 kept by our reading of ' +
      'the POW, and 22 portal folders it doesn’t tie. The Documents page now counts the bicam version (15,864 projects, at the bicam’s ' +
      'amounts) unless you pick the whole House bill or the House bill stage, and the Automatic red flags page gives both stages: 2,091 ' +
      'projects marked then, 349 now (2,028 and 331 in the bicam version). Each project’s page can list its files at the House bill stage.',
  },
];

/** documents/bicam-update.json. */
export interface BicamUpdate {
  schema: 1;
  built_at: string;
  as_of: string;
  snapshot: { dir: string; review_md5: string; built_at: string };
  portal: { folders: number; listing_without_code: number; files_listed: number; files_failed: number; same_as_senate_copy: number; files_added: number; rows_with_files: number };
  ties: { title_amount: number; title: number; senate_tie: number; untied: number };
  /** Senate folders the research site had on another project, moved to the one the portal names (fixed). */
  moved: { code: string; portal_title: string; files: number; from: string; to: string }[];
  /** Senate folders nobody had tied, now on the project the portal names. */
  tied: { code: string; hgab_id: string; files: number }[];
  /** Folders we settled by reading the POW, where the portal's label names another project: our reading stands. */
  kept_by_pow: { code: string; portal: string; pow: string }[];
  /** Portal folders no House bill line matches. */
  untied: { code: string; title: string; amount: number; region: string | null; files: number }[];
  /**
   * The bicam's DPWH lines (with an amount) that aren't House bill rows, so the document check never covered them: NEP
   * projects the House left out and the bicam put back, Senate and bicam additions. by_move: the bicam report's move.
   */
  extra_lines: { lines: number; amount_php: number; by_move: Record<string, { lines: number; amount_php: number }> };
}

/** A portal file's link: Congress's redacted copy, as the index gives it. */
export const isPortalUrl = (url: string) => {
  try { return new URL(url).host === PORTAL_SOURCE.files_host; } catch { return false; }
};

/**
 * What changed for a project at the bicam stage, from the House stage (review.json as published on 2026-12-06) to now
 * (the portal's files counted, folders retied by its listing). The documents only ever change through those two.
 */
export const BICAM_CHANGES = [
  'cleared', 'flagged', 'key_added', 'key_lost', 'more_files', 'fewer_files', 'still_flagged', 'unchanged', 'unchecked', 'new_in_bicam',
] as const;
export type BicamChange = (typeof BICAM_CHANGES)[number];
export const BICAM_CHANGE_LABEL: Record<BicamChange, string> = {
  cleared: 'Red flag cleared',
  flagged: 'Newly flagged',
  key_added: 'Key documents added',
  key_lost: 'Fewer key documents',
  more_files: 'More files',
  fewer_files: 'Fewer files',
  still_flagged: 'Still flagged',
  unchanged: 'No change',
  unchecked: 'Documents not checked',
  new_in_bicam: 'New in the bicam, no documents',
};
export const BICAM_CHANGE_NOTE: Record<BicamChange, string> = {
  cleared: 'No key document and no file at the House stage; the House portal lists documents for it now, so the automatic red flag is lifted.',
  flagged: 'A folder tied to it at the House stage belongs to another project, by the House portal’s listing; nothing is left, so the automatic red flag applies.',
  key_added: 'The House portal lists key documents it didn’t have at the House stage.',
  key_lost: 'A folder tied to it at the House stage belongs to another project, by the House portal’s listing, and took key documents with it.',
  more_files: 'The House portal lists more files for it, but no new kind of key document.',
  fewer_files: 'A folder tied to it at the House stage belongs to another project, by the House portal’s listing.',
  still_flagged: 'No key document and no file, at the House stage and now: the House portal lists nothing for it either.',
  unchanged: 'The House portal adds nothing to what it had at the House stage.',
  unchecked: 'Outside the document check (foreign-assisted projects and small facility lines): nobody has looked for its documents.',
  new_in_bicam: 'Not in the House bill: the Senate’s or the bicam report’s own line, outside the document check.',
};
/** The changes the list leads with, most serious first (the order of BICAM_CHANGES). */
export const bicamChangeRank = (c: BicamChange) => BICAM_CHANGES.indexOf(c);

/** A project's documents at one stage: key documents (bitmask over NAMED_TYPES), files, and the automatic red flag. */
export interface StageDocs { docs: number; files: number; auto: boolean }

const keyCount = (mask: number) => { let n = 0; for (let m = mask; m; m &= m - 1) n++; return n; };

/** What changed between the House stage and the bicam stage, for a House bill row whose documents were checked. */
export function bicamChange(before: StageDocs, after: StageDocs): BicamChange {
  if (before.auto && !after.auto) return 'cleared';
  if (!before.auto && after.auto) return 'flagged';
  if (before.auto && after.auto) return 'still_flagged';
  const gained = after.docs & ~before.docs, lost = before.docs & ~after.docs;
  if (lost) return 'key_lost';
  if (gained) return 'key_added';
  if (after.files > before.files) return 'more_files';
  if (after.files < before.files) return 'fewer_files';
  return 'unchanged';
}

/** Key documents gained and lost between the stages (counts, for "+3 key documents"). */
export function keyDelta(before: StageDocs, after: StageDocs): { gained: number; lost: number } {
  return { gained: keyCount(after.docs & ~before.docs), lost: keyCount(before.docs & ~after.docs) };
}

/** The bicam report's moves that leave a project out of the bicam version (it gets ₱0). */
export const OUT_OF_BICAM: ReadonlySet<string> = new Set(['removed', 'stays_removed']);

/** The "bicam" column's words: the change, and "removed in the bicam" when the bicam report leaves it out. */
export function bicamColumn(change: BicamChange, move: string | null): string {
  const label = BICAM_CHANGE_LABEL[change];
  return move && OUT_OF_BICAM.has(move) ? `${label} · removed in the bicam` : label;
}
