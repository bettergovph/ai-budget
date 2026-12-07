/**
 * Late documents: DPWH's amendment workbooks (OO1, OO2 and its supplement "OO2A, deleted in the Senate version"),
 * their justifications and supporting files, and its priority lump-sum request, all of which reached the team after
 * members had started reviewing the House bill's projects. Contract shared by scripts/build-hgab-documents.ts (which
 * adds the files to the projects they belong to, so the key documents and the automatic review are counted again), its
 * verifier, the upload script (scripts/hgab-late-documents/upload-files.ts) and the team's report.
 *
 * The maintainer (2026-12-06): count the late files as documents (the automatic red flag is recomputed with them),
 * keep members' reviews as they gave them, and say that the update came late **only in the report**. The reviewer and
 * the DPWH project pages list the files (as "DPWH amendment documents") with no word about when they came.
 *
 * Source: the BetterGov provenance explorer (github.com/csiiiv/budget_provenance_explorer_2027, `update_oo2_dpwh/`),
 * pinned to LATE_SOURCE.commit, which also ties each workbook row to its House bill line. The files themselves come
 * from the shared Drive archives (downloads_oo1.7z, downloads_oo2.7z), have their signatures redacted with the Senate
 * copies' pipeline (branch senate-redact) and are published on R2 under LATE_FILES_PREFIX. Docs: docs/hgab-documents.md,
 * "Late documents".
 */
import { DOCUMENTS_DIR, type NamedType } from './hgab-documents';

export const LATE_SCHEMA = 1;
/** The report's data: every workbook row, the projects they reach and what the late files changed. */
export const LATE_INDEX_PATH = `${DOCUMENTS_DIR}/late.json`;
/** Where the redacted files are on R2 (bucket `budget`), below the hgab/2027 tree's own folders. */
export const LATE_FILES_PREFIX = 'hgab/2027/dpwh/late-documents/';
export const LATE_FILES_HOST = 'https://budget-assets.bettergov.ph';

/** The upstream snapshot: repository, commit, and the files read from it (sources/late/ in the documents tree). */
export const LATE_SOURCE = {
  repo: 'https://github.com/csiiiv/budget_provenance_explorer_2027',
  commit: '7dd802bb8868bd8bb543dc0142e86238a0106809',
  dir: 'update_oo2_dpwh',
  files: [
    'oo1/drive_reference_inventory.json',
    'oo1/document_type_evidence.json',
    'oo2/drive_reference_inventory.json',
    'oo2/document_type_evidence.json',
    'lump_sum/lump_sum_crosscheck.json',
  ],
} as const;
export const lateSourceUrl = (file: string) =>
  `https://raw.githubusercontent.com/csiiiv/budget_provenance_explorer_2027/${LATE_SOURCE.commit}/${LATE_SOURCE.dir}/${file}`;

/**
 * When the late update reached the team: the day the workbooks, the lump-sum request and the file archives were first
 * published in the provenance explorer (its first commit to update_oo2_dpwh/, 2026-12-04). Members had been reviewing
 * since 2026-11-13, so reviews saved before this day were given without these files.
 */
export const LATE_RECEIVED = '2026-12-04';

/** The four lists, in the order DPWH's documents present them. */
export const LATE_LISTS = [
  {
    key: 'oo1',
    label: 'OO1: road and bridge amendments',
    source: 'OO1 with supporting docs.xlsx',
    note: 'Changes in project titles for the Daang Maharlika packages and their bridges, the Ortigas Avenue sidewalk and Agana Bridge, each with a justification and a folder of supporting files.',
  },
  {
    key: 'oo2',
    label: 'OO2: amendments',
    source: 'OO2 amendments.xlsx',
    note: 'Changes in project titles and amounts, mostly flood control, each with a justification and a folder of supporting files.',
  },
  {
    key: 'oo2a',
    label: 'OO2A: deleted in the Senate version',
    source: 'AMENDMENT OO2A - deleted in SV.xlsx',
    note: 'A supplement to OO2: copies of OO2 rows, further projects, and requests listed “for assessment”. Most rows repeat an OO2 row; those are counted once, under OO2.',
  },
  {
    key: 'lump_sum',
    label: 'Lump-sum requests',
    source: 'Priority 2027 DPWH Lump Sum Items_with Annexes.pdf',
    note: 'DPWH’s priority requests itemizing lump-sum lines already in the bill, each with a justification. No supporting files came with them.',
  },
] as const;
export type LateListKey = (typeof LATE_LISTS)[number]['key'];

/**
 * How a workbook row was tied to a House bill line.
 *   exact_title_and_amount   the House line has the row's exact title and amount (upstream), or, in OO1, the House
 *                            title the workbook gives in its own column (A) and the amount
 *   exact_title_only         the exact title, another amount: the row asks to change the amount (upstream)
 *   title_variant            the same project with its title worded a little differently, the amount the same but in one
 *                            case; upstream's crosswalk or its reviewed variants, each read again by us
 *   our_title_and_amount     upstream found none; ours: the same letters and digits in the title, and the same amount
 *   same_as_row              a supplement row that repeats a row of another list (upstream's `primary_match`): counted there
 *   lump_sum_line            a House line the lump-sum request itemizes (upstream's lump-sum cross-check)
 *   none                     no House bill line: a new project the bill doesn't have, or a request "for assessment"
 */
export const LATE_MATCHES = [
  'exact_title_and_amount', 'exact_title_only', 'title_variant', 'our_title_and_amount', 'same_as_row', 'lump_sum_line', 'none',
] as const;
export type LateMatch = (typeof LATE_MATCHES)[number];
export const LATE_MATCH_LABEL: Record<LateMatch, string> = {
  exact_title_and_amount: 'Same title and amount',
  exact_title_only: 'Same title, another amount',
  title_variant: 'Same project, title worded differently',
  our_title_and_amount: 'Same title and amount (our match)',
  same_as_row: 'Repeats another list’s row',
  lump_sum_line: 'Line the request itemizes',
  none: 'No House bill line',
};

/** One file of a row's folder: published (redacted) or not, with the key document it is, if any. */
export interface LateFile {
  name: string;
  /** Its path in the Drive archive (downloads/folder-<Drive id>/…), as the upstream inventory gives it. */
  path: string;
  /** Its address on budget-assets, redacted; null when it isn't published. */
  url: string | null;
  /**
   * published; awaiting_redaction (a PDF of more than 19 pages: on 2026-12-06 the redaction model's credits ran out
   * before the long files, so they wait, and don't count as documents yet); not_pdf (images, Word files, maps: nothing
   * redacts them, so they stay unpublished).
   */
  status: 'published' | 'awaiting_redaction' | 'not_pdf';
  bytes: number;
  pages: number | null;
  /** Named type, or "Other": upstream's reading of the file where it has one, else the Senate copies' name rule. */
  doc_type: NamedType | 'Other';
}

/** A row of a list: a workbook row, or a lump-sum request. */
export interface LateRow {
  list: LateListKey;
  /** Workbook sheet and row; for a lump-sum request, null and `item` (A.1 … F.1). */
  sheet: string | null;
  row: number | null;
  item: string | null;
  section: string | null;
  title: string;
  /** The project it replaces ("FROM"), as the workbook writes it, when it gives one. */
  from: string | null;
  amount_php: number | null;
  justification: string | null;
  /** The workbook's own notes: supporting documents (e.g. "incomplete"), remarks. */
  docs_note: string | null;
  remarks: string | null;
  match: LateMatch;
  /** The House bill lines it reaches (one for a workbook row, one or more for a lump-sum request). */
  hgab_ids: string[];
  /** For `same_as_row`: the row it repeats, as "oo2:002-A:23". */
  same_as: string | null;
  /** The Drive folder's download outcome upstream: downloaded, failed, no_reference, … */
  folder_status: string | null;
  files: LateFile[];
}

/** A project the late update reaches: its rows, and its documents and automatic review before and after. */
export interface LateProject {
  hgab_id: string;
  /** Indexes into `rows`. */
  rows: number[];
  /** Named-type bitmask (as review.json) and files, without and with the late files. */
  before: { docs: number; files: number; auto: boolean };
  after: { docs: number; files: number; auto: boolean };
  /** Late files tied to it (published or not), and the named-type bitmask they add on their own. */
  late_files: number;
  late_docs: number;
}

export interface LateIndex {
  schema: typeof LATE_SCHEMA;
  built_at: string;
  received: string;
  source: { repo: string; commit: string; files: { file: string; sha256: string }[] };
  /** Per list: rows, rows tied to a House line, repeats, rows without one, and the projects reached. */
  lists: { key: LateListKey; rows: number; matched: number; same_as_row: number; unmatched: number; projects: number; files: number; published: number }[];
  rows: LateRow[];
  projects: LateProject[];
  /** Totals across the lists: distinct projects, and how many lost the automatic red flag. */
  totals: { rows: number; projects: number; files: number; published: number; auto_before: number; auto_after: number; budget_php: number };
}

/** The key under LATE_FILES_PREFIX for a file of a row's folder: list, then the path the archive gives it. */
export const lateFileKey = (list: 'oo1' | 'oo2', path: string) => `${LATE_FILES_PREFIX}${list}/${path.replace(/^downloads\//, '')}`;
export const lateFileUrl = (key: string) => `${LATE_FILES_HOST}/${key.split('/').map(encodeURIComponent).join('/')}`;

/**
 * When the late files went into the project reviewer (documents/review.json and detail/ re-published with them): a
 * member's review last saved before this moment was given without them. The upload (upload:hgab --only=documents/…)
 * finished 2026-12-06 18:16:46Z; D1's review_auto was synced at 18:17Z (28 withdrawn).
 */
export const LATE_IN_REVIEWER_AT = '2026-12-06T18:16:46Z';
export const reviewedWithoutLate = (updatedAt: string) => updatedAt < LATE_IN_REVIEWER_AT;

export const LATE_LIST_LABEL = Object.fromEntries(LATE_LISTS.map((l) => [l.key, l.label])) as Record<LateListKey, string>;
/** A list as a sentence names it: "DPWH’s OO2 amendment workbook reached the team …". */
export const LATE_LIST_NOUN: Record<LateListKey, string> = {
  oo1: 'OO1 amendment workbook', oo2: 'OO2 amendment workbook', oo2a: 'OO2A amendment workbook', lump_sum: 'priority lump-sum request',
};
export const LATE_LIST_SHORT: Record<LateListKey, string> = { oo1: 'OO1', oo2: 'OO2', oo2a: 'OO2A', lump_sum: 'Lump sum' };
/** Where a row is in its source: "OO2 · 002-A row 4", "Lump sum · item A.1". */
export const latePlace = (r: Pick<LateRow, 'list' | 'sheet' | 'row' | 'item'>) =>
  `${LATE_LIST_SHORT[r.list]} · ${r.item ? `item ${r.item}` : `${r.sheet} row ${r.row}`}`;

/**
 * The report's own change log (the reviewer's "How it works" doesn't show it): the late update is named only in the
 * team's report (the maintainer, 2026-12-06). Shown above REVIEW_DATA_CHANGES at the foot of every report page.
 */
export const LATE_REPORT_CHANGES = [
  {
    date: '2026-12-06',
    text:
      'Added: the late documents. DPWH’s amendment workbooks OO1 and OO2 (with its supplement OO2A, “deleted in the Senate version”), ' +
      'their justifications and supporting files, and its priority lump-sum request reached the team on December 4, 2026, after members ' +
      'had started reviewing. Their 189 rows reach 117 House bill projects (₱20.4B). The files published so far, 530 PDFs with signatures ' +
      'redacted, are counted as documents of the 85 projects whose folders came with files: 28 of them no longer meet the automatic rule ' +
      '(none of the five key documents and no file), so the automatic red flags went from 2,119 projects to 2,091. 124 longer PDFs (more ' +
      'than 19 pages) are waiting for their redaction and aren’t published or counted yet. Members’ reviews stand as they were given; the ' +
      'Addtl Documents page and each project’s page say which were saved before the files were in the reviewer.',
  },
] as const;

// --- The page's CSV ------------------------------------------------------------------------------------------------------

/**
 * The Addtl Documents page as CSV (Jason, 2026-12-06: "download as csv … with a direct project link"): one line per row of
 * a list and House bill project it reaches (a lump-sum request gives one line per line it itemizes; an OO2A repeat, the
 * project of the row it repeats), and one line for a row with no House bill line. The workbooks' own remarks are left
 * out, as on the page.
 */
export const LATE_CSV_COLUMNS = [
  'List', 'Sheet', 'Row', 'Item', 'Section', 'Title as DPWH wrote it', 'Replacing', 'Amount asked (PHP)', 'Justification', 'Tie to the House bill',
  'Repeats', 'House bill row', 'House bill project', 'Region', 'DPWH office', 'House bill amount (PHP)', 'Files in the folder', 'Files published',
  'Late files on the project', 'Key documents before', 'Key documents after', 'Automatic red flag before', 'Automatic red flag after',
  'Final status', 'Members’ reviews', 'Reviews saved before the files', 'Received', 'Report page', 'Project reviewer', 'Project page (NEP and House bill)',
] as const;

/** What the CSV needs of a project and its reviews (from the report's data). */
export interface LateCsvProject { title: string; region: string; office: string; amount: number; projectId: string; status: string; reviews: readonly { updated_at: string }[] }

export function lateCsvRows(late: LateIndex, project: (hgabId: string) => LateCsvProject | null, links: { report: (hgabId: string) => string; reviewer: (hgabId: string) => string; page: (projectId: string) => string }): string[][] {
  const byId = new Map(late.projects.map((p) => [p.hgab_id, p]));
  const rowKey = (r: LateRow) => (r.sheet ? `${r.list}:${r.sheet}:${r.row}` : null);
  const target = new Map(late.rows.filter((r) => r.sheet).map((r) => [rowKey(r)!, r]));
  const yes = (b: boolean) => (b ? 'yes' : 'no');
  const keyDocs = (mask: number) => String(NAMED_TYPES_COUNT(mask));
  const out: string[][] = [];
  for (const r of late.rows) {
    const ids = r.match === 'same_as_row' ? target.get(r.same_as!)?.hgab_ids ?? [] : r.hgab_ids;
    const base = [
      LATE_LIST_SHORT[r.list], r.sheet ?? '', r.row == null ? '' : String(r.row), r.item ?? '', r.section ?? '', r.title, r.from ?? '',
      r.amount_php == null ? '' : String(Math.round(r.amount_php)), r.justification ?? '', LATE_MATCH_LABEL[r.match],
      r.same_as ? r.same_as.replace(/^oo2:(.+):(\d+)$/, 'OO2 · $1 row $2') : '',
    ];
    const files = [String(r.files.length), String(r.files.filter((f) => f.url).length)];
    if (!ids.length) {
      out.push([...base, '', '', '', '', '', ...files, '', '', '', '', '', '', '', '', late.received, '', '', '']);
      continue;
    }
    for (const id of ids) {
      const p = byId.get(id), x = project(id);
      const before = x ? x.reviews.filter((c) => reviewedWithoutLate(c.updated_at)).length : 0;
      out.push([
        ...base, id, x?.title ?? '', x?.region ?? '', x?.office ?? '', x ? String(x.amount) : '', ...files,
        p ? String(p.late_files) : '', p ? keyDocs(p.before.docs) : '', p ? keyDocs(p.after.docs) : '', p ? yes(p.before.auto) : '', p ? yes(p.after.auto) : '',
        x?.status ?? '', x ? String(x.reviews.length) : '', x ? String(before) : '', late.received,
        links.report(id), links.reviewer(id), x ? links.page(x.projectId) : '',
      ]);
    }
  }
  return out;
}
const NAMED_TYPES_COUNT = (mask: number) => [0, 1, 2, 3, 4].reduce((n, i) => n + ((mask >> i) & 1), 0);
