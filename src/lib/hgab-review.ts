/**
 * The project reviewer (`/hgab/2027/review`): every DPWH project in the FY2027 House bill, narrowed by a red-flag
 * funnel, with each project's documents and flags. Pure: no fetches, no `import.meta`, so tests and scripts can use
 * it. Data: documents/review.json and documents/detail/<NN>.json (src/lib/hgab-documents.ts, build:hgab-documents).
 *
 * The funnel is an ordered list of steps; each keeps the projects of the step before that pass it, so every step
 * shows how many projects remain and how much budget they carry. Steps live in the URL (`s=` repeated) so a funnel
 * can be shared.
 */
import {
  FLAG_FAMILIES, NAMED_TYPES, parseHgabId, type DetailFile, type FlagFamily, type LinkMethod, type ReviewDetail, type ReviewIndex,
  type ReviewIndexFlag, type ReviewIndexOffice, type ReviewSenateIndex, type ReviewSenateVersions,
} from './hgab-documents';
import { QUESTION_OF_FLAG, RATINGS, VERDICT_LABEL, readVerdict, worseRating, type Verdict } from './hgab-redflags-team';
import type { PageChange } from './page-changes';
import { SCICOM_LABEL } from './hgab-scicom';
import type { BicamChange, StageDocs } from './hgab-house-portal';

export const REVIEW_ROOT = '/hgab/2027/review';

/**
 * Changes to the project list's figures that readers had seen, newest first: shown in the reviewer's "How it works"
 * and at the foot of every page of the report (AGENTS.md: "Never change a published figure silently").
 */
export const REVIEW_DATA_CHANGES: readonly PageChange[] = [
  {
    date: '2026-12-28',
    text:
      'Added: a red flag filter, “Flagged by SCICOM”, for the DPWH projects in SCICOM’s workbook of flagged projects (received ' +
      '2026-12-28): under Red flags, and as a list under Start from. We tied 243 of its 267 entries to 233 House bill lines ' +
      '(₱14.6B), by DPWH’s proposal code, the title and the amount, or by hand; the other 24 aren’t in the House bill as SCICOM ' +
      'describes them. A project’s red flags give SCICOM’s entry and how we tied it. Each of its reasons is a red flag of its own: no spatial ' +
      'data provided (78 projects), calculated to have zero population served (96), duplicate (18), not related to flood mitigation ' +
      '(1) and problematic reference documents (43). Construction (Completion) of Flood Control and Drainage Structure (FCDS) along ' +
      'Sta. Cruz River, Barat Section (Sta. 0+000 - Sta. 0+700), Bambang, Nueva Vizcaya (₱233.0M) is one, under zero population ' +
      'served. A red flag is a reason to look, not a finding. The automatic review and members’ reviews are unchanged.',
  },
  {
    date: '2026-12-28',
    text:
      'Updated for the bicam stage: the House transparency portal’s documents are counted. Its index lists 44,630 files in 7,302 ' +
      'DPWH folders, redacted by Congress. 10,406 of them aren’t among the Senate copies and are now listed, linked to Congress’s copy; ' +
      'its listing also tied 2,261 Senate folders we couldn’t place, and moved 70 the research site had put on the wrong project. ' +
      'The automatic red flag (no key document, no file) went from 2,091 projects to 349, and projects missing a program of work ' +
      'from 2,280 to 409. General Santos City–T’Boli–Surallah Road, Surallah Section (₱125.5M) had no document; it now has all five ' +
      'key documents. A new Bicam column says what changed for each project; the red flags give each count at the House stage and ' +
      'in the bicam version. Members’ reviews are unchanged.',
  },
  {
    date: '2026-11-26',
    text:
      'Corrected: each project’s region now comes from our own reading of the House bill, by its office. research.bettergov.ph’s ' +
      'reading gave the region heading printed just above an NCR office in the bill to that office’s projects: 612 projects of NCR’s ' +
      'district engineering offices read Region XIII (561), Region XII (46), Region X (4) or Region XI (1), and 17 Central Office ' +
      '“Nationwide” lines read a region. Parañaque–Sucat Rd (Metro Manila 2nd District Engineering Office, ₱1.4M) read Region X; ' +
      'it now reads National Capital Region. The National Capital Region now has 970 projects (₱93.0B) instead of 358 (₱80.8B), ' +
      'and Region XIII 456 (₱19.6B) instead of 1,030 (₱33.8B). Totals did not change.',
  },
  {
    date: '2026-11-24',
    text:
      'Added: the 296 DPWH lines of the House bill outside research.bettergov.ph’s document check, 29 foreign-assisted projects and ' +
      '267 small facility lines (₱46.3B), among them the Metro Manila Priority Bridges Seismic Improvement Project, JICA Loan No. ' +
      'PH-P272 (₱793.0M). Their documents read “not checked yet”, and the automatic review leaves them out. The list went from ' +
      '15,979 projects (₱540.8B) to 16,275 (₱587.1B).',
  },
];
export const REVIEW_TITLE = 'Project reviewer';

/** A project, decoded from a review.json row. */
export interface ReviewProject {
  hgabId: string;
  seq: number;
  page: number;
  projectId: string;
  title: string;
  office: ReviewIndexOffice;
  region: string;
  program: string;
  amount: number;
  flags: number[];
  /** Bit i = NAMED_TYPES[i] present (Senate or Proposal files, or the research site's types). */
  docs: number;
  files: number;
  /** Where its documents come from (SOURCE_GROUPS). */
  source: SourceGroup;
  /** In the House bill only, by our comparison (INSERTION_FLAG). */
  insertion: boolean;
  /** Automatic review (review.json `auto`): the rules it met and its provisional score; null when not auto-reviewed. */
  auto: { rules: string[]; score: number } | null;
  /**
   * The key documents (bitmask, as `docs`) and files in each source: the House bill's (Senate copies, and since
   * 2026-12-06 DPWH's amendment documents) and the NEP's (DPWH Transparency). The House bill's, apart: `copies` the
   * Senate copies, `late` the amendment documents (the late documents, src/lib/hgab-late-documents.ts, which only the
   * team's report names; zero before 2026-12-06). Null in a review.json built before 2026-11-18.
   */
  bySource?: {
    senate: { docs: number; files: number }; nep: { docs: number; files: number };
    copies: { docs: number; files: number }; late: { docs: number; files: number };
    /** The House transparency portal's files beyond our Senate copies (since 2026-12-28; zero before). */
    portal: { docs: number; files: number };
  } | null;
  /**
   * The bicam stage (review.json `bicam`, since 2026-12-28): what the House portal changed for it since the House
   * stage (src/lib/hgab-house-portal.ts), its documents then, and the bicam report's move and amount; null before.
   */
  bicam?: { change: BicamChange; before: StageDocs; move: string | null; bicamPhp: number | null } | null;
  /**
   * Its documents haven't been checked: a House bill line outside research.bettergov.ph's document check (review.json
   * `unchecked`; foreign-assisted projects and small facility lines, since 2026-11-24). Its `docs` and `files` read 0
   * because nobody looked, not because nothing was found.
   */
  unchecked?: boolean;
  /**
   * What the Senate committee report did to it (documents/senate.json): removed (cut to zero, labelled SENATE:REMOVED)
   * or kept; null without the Senate file.
   */
  senate?: ReviewSenateStatus | null;
  /** For a removed project, the page of the report's annex that lists it. */
  senatePage?: number | null;
  /**
   * Its labels in the Senate's newest version and against the one before (documents/senate-versions.json): its status
   * there, `kept` unless removed, the change (`newly-removed`, `put-back`, `raised-since`, `reduced-since`) and
   * `reinserted`; null without that file.
   */
  senateTags?: ReviewSenateStatus[] | null;
  /** Where the newest Senate version removes it: "the Senate version on second reading (Annex A-5, page 40)". */
  senateWhere?: string | null;
  /** SCICOM flags it (a flag of the family "Flagged by SCICOM", added from documents/scicom.json by withScicom; since 2026-12-28). */
  scicom?: boolean;
}

/**
 * The Senate's verdict on a House project: cut to zero, or still funded; and from documents/senate-versions.json the
 * newest version's own labels (Jason, 2026-12-09: "under the "Senate" filter dropdown we need to add the latest labels").
 */
export const SENATE_STATUSES = ['removed', 'kept', 'reduced', 'raised', 'renamed', 'unchanged', 'untouched',
  'newly-removed', 'put-back', 'raised-since', 'reduced-since', 'reinserted'] as const;
export type ReviewSenateStatus = (typeof SENATE_STATUSES)[number];
/** The newest version's own status, in the Senate dropdown's first group. */
export const SENATE_NOW_STATUSES: readonly ReviewSenateStatus[] = ['removed', 'reduced', 'raised', 'renamed', 'unchanged', 'untouched'];
/** What the newest version did against the one before, in its second group. */
export const SENATE_SINCE_STATUSES: readonly ReviewSenateStatus[] = ['newly-removed', 'put-back', 'raised-since', 'reduced-since', 'reinserted'];
const SINCE: Record<string, ReviewSenateStatus | undefined> = { removed: 'newly-removed', restored: 'put-back', raised: 'raised-since', reduced: 'reduced-since' };
/** The label on a project the Senate committee report cuts to zero (Jason, 2026-11-21: "Add 'SENATE:REMOVED'"). */
export const SENATE_REMOVED_LABEL = 'SENATE:REMOVED';
export const SENATE_STATUS_LABEL: Record<ReviewSenateStatus, string> = {
  removed: 'Removed by the Senate', kept: 'Kept by the Senate', reduced: 'Reduced', raised: 'Raised', renamed: 'Wording edited (same amount)',
  unchanged: 'Listed, unchanged', untouched: 'Untouched', 'newly-removed': 'Newly removed', 'put-back': 'Put back',
  'raised-since': 'Raised since', 'reduced-since': 'Reduced since', reinserted: 'Removed, then inserted again',
};
export const SENATE_STATUS_NOTE: Record<ReviewSenateStatus, string> = {
  removed: 'Cut to zero by the Senate',
  kept: 'Still funded by the Senate: unchanged, renamed or with a new amount',
  reduced: 'Still funded, with less', raised: 'Still funded, with more',
  renamed: 'The same amount under the name the Senate gives it (stations, coordinates, corrected places)',
  unchanged: 'Printed in the Senate’s DPWH annex with the House bill’s name and amount',
  untouched: 'In none of the Senate’s files: at its House bill name and amount',
  'newly-removed': 'Funded in the earlier Senate version, removed in the newest',
  'put-back': 'Removed in the earlier Senate version, funded again in the newest',
  'raised-since': 'More in the newest Senate version than in the earlier one',
  'reduced-since': 'Less in the newest Senate version than in the earlier one',
  reinserted: 'The Senate removes the House line and inserts the same project as its own line, at its own amount',
};

export function decodeIndex(ix: ReviewIndex, senate?: ReviewSenateIndex | null, versions?: ReviewSenateVersions | null): ReviewProject[] {
  // The newest Senate version's labels when its file is there; else the committee report's removals.
  const removed = versions
    ? new Map(Object.entries(versions.rows).filter(([, r]) => r[0] === 'removed').map(([id, r]) => [id, r[2]]))
    : senate ? new Map(senate.removed) : null;
  const where = (page: number | null | undefined) => (versions
    ? `${versions.current.name} (${versions.current.annex}${page ? `, page ${page}` : ''})` : null);
  const tagsOf = (id: string): ReviewSenateStatus[] | null => {
    const r = versions?.rows[id];
    if (!r) return null;
    const t: ReviewSenateStatus[] = [r[0]];
    if (r[0] !== 'removed') t.push('kept');
    const since = SINCE[r[1]];
    if (since) t.push(since);
    if (r[3]) t.push('reinserted');
    return t;
  };
  const ins = ix.flags.findIndex((f) => f.code === INSERTION_FLAG);
  const scicomFlags = new Set(ix.flags.flatMap((f, i) => (f.family === 'scicom' ? [i] : [])));
  const unchecked = new Set(ix.unchecked?.rows ?? []);
  const B = ix.bicam;
  return ix.rows.map(([hgabId, projectId, title, oi, ri, pi, amount, flags, docs, files, from, sDocs, pDocs, sFiles, pFiles, lDocs, lFiles, oDocs, oFiles]) => {
    const { seq, page } = parseHgabId(hgabId) ?? { seq: 0, page: 0 };
    const a = ix.auto?.rows[hgabId];
    const auto = a ? { rules: a.r.map((i) => ix.auto!.rules[i]?.code).filter(Boolean), score: a.s } : null;
    const late = { docs: lDocs ?? 0, files: lFiles ?? 0 };
    const portal = { docs: oDocs ?? 0, files: oFiles ?? 0 };
    const bySource = sDocs == null || pDocs == null ? null
      : {
        senate: { docs: sDocs | late.docs | portal.docs, files: (sFiles ?? 0) + late.files + portal.files }, nep: { docs: pDocs, files: pFiles ?? 0 },
        copies: { docs: sDocs, files: sFiles ?? 0 }, late, portal,
      };
    const bv = B?.rows[hgabId];
    const bicam = bv ? {
      change: (B!.changes[bv[0]] ?? 'unchanged') as BicamChange, before: { docs: bv[1], files: bv[2], auto: bv[3] === 1 },
      move: bv[4] >= 0 ? B!.moves[bv[4]] ?? null : null, bicamPhp: bv[5],
    } : null;
    const senateStatus: ReviewSenateStatus | null = removed ? (removed.has(hgabId) ? 'removed' : 'kept') : null;
    return {
      hgabId, seq, page, projectId, title, office: ix.offices[oi], region: ix.regions[ri], program: ix.programs[pi], amount, flags, docs, files,
      source: sourceGroup(from ?? 0), insertion: ins >= 0 && flags.includes(ins), auto, bySource, senate: senateStatus, senatePage: removed?.get(hgabId) ?? null,
      senateTags: tagsOf(hgabId), senateWhere: senateStatus === 'removed' ? where(removed?.get(hgabId)) : null,
      unchecked: unchecked.has(hgabId), bicam, scicom: flags.some((i) => scicomFlags.has(i)),
    };
  });
}

export const docCount = (mask: number) => NAMED_TYPES.reduce((n, _, i) => n + ((mask >> i) & 1), 0);
export const hasDoc = (mask: number, i: number) => ((mask >> i) & 1) === 1;

// --- Steps --------------------------------------------------------------------------------------------------------

export type DocsFilter = 'none' | 'incomplete' | 'complete' | 'unchecked';
/** Filters where checking several values keeps projects matching any of them (one funnel step each). */
export type MultiKind = 'region' | 'office' | 'program' | 'docs' | 'team' | 'status' | 'source' | 'senate';

export type Step =
  | { kind: 'flag'; code: string; not?: boolean }
  | { kind: 'region'; values: string[] }
  | { kind: 'office'; values: string[] }
  | { kind: 'program'; values: string[] }
  | { kind: 'docs'; values: DocsFilter[] }
  /** The team's questions (BW-01…): projects whose detector flags suggest any of them (src/lib/hgab-redflags-team.ts). */
  | { kind: 'team'; values: string[] }
  | { kind: 'min'; value: number }
  | { kind: 'q'; value: string }
  /** Review status (LIST_STATUSES): from every member's reviews, and the automatic review. */
  | { kind: 'status'; values: ListStatus[] }
  /** Where the documents come from (SOURCE_GROUPS). */
  | { kind: 'source'; values: SourceGroup[] }
  /** What the Senate committee report did to it (SENATE_STATUSES). */
  | { kind: 'senate'; values: ReviewSenateStatus[] }
  /** The signed-in member's own reviews ("Show my reviews"). */
  | { kind: 'mine' }
  /** Any of SCICOM's flags ("Flagged by SCICOM"; since 2026-12-28). */
  | { kind: 'scicom' };

export const DOCS_FILTERS: readonly DocsFilter[] = ['none', 'incomplete', 'complete', 'unchecked'];

/**
 * Where a project's documents come from: Senate copies (DPWH's documents for the House bill's additions; 98% of the
 * lines with only Senate copies are House-only in our comparison), DPWH Transparency (the NEP proposal's), both, or
 * no file. A filter under Documents; review progress is counted by PROGRESS_GROUPS instead.
 */
export const SOURCE_GROUPS = ['senate', 'nep', 'both', 'none'] as const;
export type SourceGroup = (typeof SOURCE_GROUPS)[number];
export const SOURCE_GROUP_LABEL: Record<SourceGroup, string> = {
  senate: 'Senate copies',
  nep: 'DPWH Transparency',
  both: 'Both',
  none: 'No file found',
};
export const SOURCE_GROUP_NOTE: Record<SourceGroup, string> = {
  senate: 'Documents for the House bill only (Senate copies, House portal, amendment documents); nearly all are House insertions',
  nep: 'DPWH Transparency documents only (the NEP proposal’s)',
  both: 'House bill documents and DPWH Transparency documents',
  none: 'No file found; most are auto-reviewed',
};
/**
 * Review progress is counted by what a project is: a House insertion (in the House bill only, by our comparison, as
 * our House bill pages count them) or a project matched to an NEP line ("NEP only"). Every project is one or the
 * other, auto-reviewed ones included.
 */
export const PROGRESS_GROUPS = ['insertion', 'nep'] as const;
export type ProgressGroup = (typeof PROGRESS_GROUPS)[number];
export const PROGRESS_GROUP_LABEL: Record<ProgressGroup, string> = { insertion: 'House insertions', nep: 'NEP only' };
export const PROGRESS_GROUP_NOTE: Record<ProgressGroup, string> = {
  insertion: 'Insertion candidates: in the House bill only, by our comparison (as our House bill pages count them)',
  nep: 'Matched to an NEP line by our comparison',
};
/** The flag that marks a House insertion (our comparison), for the progress groups and their filter steps. */
export const INSERTION_FLAG = 'house-bill-only-our-comparison';

/**
 * The group from a review.json row's sources bitmask (1 Senate copies, 2 DPWH Transparency, 4 DPWH's amendment
 * documents). The amendment documents are the House bill's, so they count with the Senate copies.
 */
export const sourceGroup = (mask: number): SourceGroup => {
  // The late documents (4) and the House portal's files (8) are the House bill's, like the Senate copies.
  const m = (mask & 3) | (mask & 12 ? 1 : 0);
  return m === 3 ? 'both' : m === 1 ? 'senate' : m === 2 ? 'nep' : 'none';
};

/**
 * Where a project's review stands, from every member's reviews (`ReviewStatusIndex`). Ordered as work goes: what still
 * needs a reviewer first.
 */
export const REVIEW_STATUSES = ['not_started', 'in_progress', 'on_hold', 'in_independent_review', 'completed'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  on_hold: 'On hold',
  in_independent_review: 'In independent review',
  completed: 'Completed',
};
/**
 * What the list shows and filters on: a project's final status, the one the team reports (src/lib/hgab-redflags-team.ts
 * RATINGS: satisfactory, needs attention, needs immediate attention). Without one: "Reviewed" when a member has saved a
 * review (a saved review is a review, 2026-11-17; until then "In progress"), "Needs attention · auto-reviewed" when the
 * automatic review marked the project (review.json `auto`), else "Not started". The case stage members' reviews also
 * store (ReviewStatus, D1 `status`) no longer shows here. Ordered for the review-status sort: work still to do first,
 * then the most serious, then reviewed without a final status, then satisfactory.
 */
export const LIST_STATUSES = ['not_started', 'needs_immediate_attention', 'needs_attention', 'auto_red_flag', 'reviewed', 'satisfactory'] as const;
export type ListStatus = (typeof LIST_STATUSES)[number];
export const LIST_STATUS_LABEL: Record<ListStatus, string> = {
  not_started: 'Not started',
  reviewed: 'Reviewed',
  needs_immediate_attention: VERDICT_LABEL.needs_immediate_attention,
  needs_attention: VERDICT_LABEL.needs_attention,
  auto_red_flag: `${VERDICT_LABEL.needs_attention} · auto-reviewed`,
  satisfactory: VERDICT_LABEL.satisfactory,
};
/** Statuses that count as reviewed (a member's review, or the automatic one), for "Hide reviewed" and the faded rows. */
export const REVIEWED_STATUSES: readonly ListStatus[] = ['needs_immediate_attention', 'needs_attention', 'auto_red_flag', 'reviewed', 'satisfactory'];
export const NOT_REVIEWED_STATUSES: readonly ListStatus[] = LIST_STATUSES.filter((v) => !REVIEWED_STATUSES.includes(v));
export const isReviewed = (s: ListStatus) => REVIEWED_STATUSES.includes(s);
/** Needing attention, given by a member or automatic: what the team's report lists. */
export const ATTENTION_STATUSES: readonly ListStatus[] = ['needs_immediate_attention', 'needs_attention', 'auto_red_flag'];
/** A project's list status from its final status, whether a member has a review, and the automatic review. */
export function listStatus(verdict: Verdict | null, started: boolean, auto: boolean): ListStatus {
  if (verdict) return verdict;
  if (started) return 'reviewed';
  return auto ? 'auto_red_flag' : 'not_started';
}

/** How many of a project's reviews gave each final status. */
export type VerdictCounts = Record<Verdict, number>;
export const noVerdicts = (): VerdictCounts => ({ satisfactory: 0, needs_attention: 0, needs_immediate_attention: 0 });
/**
 * A project's final status from its reviews': the most serious any member gave (it stands until it is resolved), so
 * satisfactory only if every final status given is; none before any is given.
 */
export function projectVerdict(c: Partial<VerdictCounts> | undefined): Verdict | null {
  if (!c) return null;
  return RATINGS.reduce<Verdict | null>((worst, v) => ((c[v] ?? 0) > 0 ? worseRating(worst, v) : worst), null);
}

/**
 * Every project's review status across members, from `GET /api/hgab/2027/reviews/status` (src/worker/hgab-reviews.ts):
 * the final status (`verdict`, with how many reviews gave each), the furthest case stage, how many members have a
 * review, and the last save. Projects nobody has reviewed are left out. The page's `statusOf` reads it.
 */
export type ReviewStatusIndex = Record<string, {
  status: ReviewStatus; reviews: number; updated_at: string; verdict?: Verdict | null; verdicts?: VerdictCounts; auto?: { score: number; method: string };
}>;

/**
 * Adds D1's automatic reviews (review_auto, kept in step with review.json `auto` by sync:hgab-auto-reviews) to a
 * status index: each project's entry carries `auto`, and a project with only an automatic review gets an entry with
 * no member reviews ("not_started", 0). Members' statuses are untouched; the page's list status lets them take over.
 */
export function withAutoReviews(index: ReviewStatusIndex, auto: Iterable<{ hgab_id: string; score: number; method: string; updated_at: string }>): ReviewStatusIndex {
  const out: ReviewStatusIndex = { ...index };
  for (const a of auto) {
    const cur = out[a.hgab_id] ?? { status: 'not_started' as const, reviews: 0, updated_at: a.updated_at, verdict: null, verdicts: noVerdicts() };
    out[a.hgab_id] = { ...cur, auto: { score: a.score, method: a.method } };
  }
  return out;
}

/**
 * How far a review has gone, so a project shows the furthest of its reviews: on hold counts below in progress, as
 * another member may still be working on it.
 */
const STATUS_RANK: Record<ReviewStatus, number> = { not_started: 0, on_hold: 1, in_progress: 2, in_independent_review: 3, completed: 4 };
export function furthestStatus(statuses: Iterable<ReviewStatus>): ReviewStatus {
  let out: ReviewStatus = 'not_started';
  for (const s of statuses) if (STATUS_RANK[s] > STATUS_RANK[out]) out = s;
  return out;
}

/**
 * The status index from each review's project, case status, final status and last save (the API's query, and the
 * tests'). Final statuses saved on the earlier scale are read on today's (`readVerdict`).
 */
export function buildStatusIndex(rows: Iterable<{ hgab_id: string; status: ReviewStatus; updated_at: string; verdict?: string | null }>): ReviewStatusIndex {
  const out: ReviewStatusIndex = {};
  for (const r of rows) {
    const cur = out[r.hgab_id];
    const verdicts = { ...(cur?.verdicts ?? noVerdicts()) };
    const v = readVerdict(r.verdict);
    if (v) verdicts[v]++;
    out[r.hgab_id] = cur
      ? { status: furthestStatus([cur.status, r.status]), reviews: cur.reviews + 1, updated_at: r.updated_at > cur.updated_at ? r.updated_at : cur.updated_at, verdict: projectVerdict(verdicts), verdicts }
      : { status: r.status, reviews: 1, updated_at: r.updated_at, verdict: projectVerdict(verdicts), verdicts };
  }
  return out;
}

/**
 * A review's case stage (the team workbook's vocabulary) as a status. No review is "not started"; a saved draft is
 * "in progress" even while its case stage still reads "Not started".
 */
export function reviewStatusFromStage(stage: string | null | undefined): ReviewStatus {
  if (!stage) return 'not_started';
  if (stage === 'on_hold' || stage === 'in_independent_review' || stage === 'completed') return stage;
  return 'in_progress';
}
export const DOCS_FILTER_LABEL: Record<DocsFilter, string> = {
  none: 'No documents found',
  incomplete: 'Fewer than 4 of the 5 key documents',
  complete: 'At least 4 of the 5 key documents',
  unchecked: 'Documents not checked yet',
};

/** Several values of one filter in the URL: `region:Region V|Region IV-A`. Names never contain "|". */
const SEP = '|';
/** `flag:potential-nep-insertion`, `-flag:repeated-allocation-amount`, `region:Region V|NCR`, `min:100000000`, … */
export function stepToParam(s: Step): string {
  switch (s.kind) {
    case 'flag': return `${s.not ? '-' : ''}flag:${s.code}`;
    case 'region': case 'office': case 'program': case 'docs': case 'team': case 'status': case 'source': case 'senate': return `${s.kind}:${s.values.join(SEP)}`;
    case 'mine': return 'mine:yes';
    case 'scicom': return 'scicom:yes';
    default: return `${s.kind}:${s.value}`;
  }
}
export function stepFromParam(p: string): Step | null {
  const m = /^(-?)([a-z]+):(.+)$/s.exec(p);
  if (!m) return null;
  const [, neg, kind, value] = m;
  const values = [...new Set(value.split(SEP).map((v) => v.trim()).filter(Boolean))];
  switch (kind) {
    case 'flag': return /^[a-z0-9-]+$/.test(value) ? { kind: 'flag', code: value, not: neg === '-' } : null;
    case 'region': case 'office': case 'program': return values.length ? { kind, values } : null;
    case 'docs': {
      const ok = values.filter((v): v is DocsFilter => (DOCS_FILTERS as readonly string[]).includes(v));
      return ok.length ? { kind, values: ok } : null;
    }
    // The team's questions; links from before them name checks (RF-…), read as the question that groups each.
    case 'team': {
      const ok = [...new Set(values.map((v) => (/^RF-\d{3}$/.test(v) ? QUESTION_OF_FLAG.get(v)?.id : v)).filter((v): v is string => !!v && /^BW-\d{2}$/.test(v)))];
      return ok.length ? { kind, values: ok } : null;
    }
    case 'source': { const ok = values.filter((v): v is SourceGroup => (SOURCE_GROUPS as readonly string[]).includes(v)); return ok.length ? { kind, values: ok } : null; }
    case 'senate': { const ok = values.filter((v): v is ReviewSenateStatus => (SENATE_STATUSES as readonly string[]).includes(v)); return ok.length ? { kind, values: ok } : null; }
    case 'q': return value.trim() ? { kind, value } : null;
    case 'mine': return value === 'yes' ? { kind } : null;
    case 'scicom': return value === 'yes' ? { kind } : null;
    case 'min': { const n = Number(value); return Number.isFinite(n) && n > 0 ? { kind, value: n } : null; }
    case 'status': {
      // Links from the two-way scale: "unsatisfactory" is now either attention status; "in progress" is now "reviewed".
      const read = values.flatMap((v) => (v === 'unsatisfactory' ? ['needs_immediate_attention', 'needs_attention'] : v === 'in_progress' ? ['reviewed'] : [v]));
      const ok = [...new Set(read)].filter((v): v is ListStatus => (LIST_STATUSES as readonly string[]).includes(v));
      return ok.length ? { kind, values: ok } : null;
    }
    // Links from before review statuses: "reviewed by me" or not.
    case 'reviewed':
      return value === 'no' ? { kind: 'status', values: ['not_started'] }
        : value === 'yes' ? { kind: 'status', values: LIST_STATUSES.filter((v) => v !== 'not_started') } : null;
    default: return null;
  }
}
export function stepsFromSearch(search: URLSearchParams, flagCodes: ReadonlySet<string>): Step[] {
  return search.getAll('s').map(stepFromParam).filter((s): s is Step => !!s && (s.kind !== 'flag' || flagCodes.has(s.code)));
}
export const sameStep = (a: Step, b: Step) => stepToParam(a) === stepToParam(b);

/** The values checked for a multi-value filter (empty when it has no step). */
export function checkedValues(steps: readonly Step[], kind: MultiKind): string[] {
  const s = steps.find((x) => x.kind === kind);
  return s && 'values' in s ? s.values : [];
}
/** Sets a multi-value filter: its step keeps its place in the funnel, is added at the end, or goes when empty. */
export function setValues(steps: readonly Step[], kind: MultiKind, values: string[]): Step[] {
  const i = steps.findIndex((x) => x.kind === kind);
  const step = values.length ? ({ kind, values } as Step) : null;
  if (i < 0) return step ? [...steps, step] : [...steps];
  return step ? steps.map((x, j) => (j === i ? step : x)) : steps.filter((_, j) => j !== i);
}
/** Sets a single-value filter (min, q) the same way; null removes it. */
export function setSingle(steps: readonly Step[], kind: 'min' | 'q', step: Step | null): Step[] {
  const i = steps.findIndex((x) => x.kind === kind);
  if (i < 0) return step ? [...steps, step] : [...steps];
  return step ? steps.map((x, j) => (j === i ? step : x)) : steps.filter((_, j) => j !== i);
}
/** Checks or unchecks a flag: checking adds a step at the end, unchecking removes it wherever it is. */
export function toggleFlag(steps: readonly Step[], code: string, not = false): Step[] {
  const i = steps.findIndex((x) => x.kind === 'flag' && x.code === code);
  return i >= 0 ? steps.filter((_, j) => j !== i) : [...steps, { kind: 'flag', code, not }];
}

/** Folds case and accents, for search. */
export const foldText = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export interface StepContext {
  flagIndex: ReadonlyMap<string, number>;
  /** A project's list status (LIST_STATUSES). */
  statusOf: (hgabId: string) => ListStatus;
  /** Team question (BW-…) → the review.json flag indexes of the detector flags that suggest it. */
  teamIndex?: ReadonlyMap<string, readonly number[]>;
  /** Whether the signed-in member has a review of a project (none when signed out). */
  isMine?: (hgabId: string) => boolean;
}
/** A project whose documents weren't checked is only "not checked yet": nothing found means nothing looked for. */
const docsTest = (v: DocsFilter) => (p: ReviewProject) =>
  v === 'unchecked' ? !!p.unchecked : !p.unchecked && (v === 'none' ? p.files === 0 && p.docs === 0 : v === 'complete' ? docCount(p.docs) >= 4 : docCount(p.docs) < 4);
export function stepTest(s: Step, ctx: StepContext): (p: ReviewProject) => boolean {
  switch (s.kind) {
    case 'flag': {
      const i = ctx.flagIndex.get(s.code);
      return i == null ? () => !!s.not : (p) => p.flags.includes(i) !== !!s.not;
    }
    case 'region': { const v = new Set(s.values); return (p) => v.has(p.region); }
    case 'office': { const v = new Set(s.values); return (p) => v.has(p.office.name); }
    case 'program': { const v = new Set(s.values); return (p) => v.has(p.program); }
    case 'docs': { const tests = s.values.map(docsTest); return (p) => tests.some((t) => t(p)); }
    case 'team': {
      const idx = new Set(s.values.flatMap((v) => ctx.teamIndex?.get(v) ?? []));
      return (p) => p.flags.some((i) => idx.has(i));
    }
    case 'min': return (p) => p.amount >= s.value;
    case 'q': {
      const words = foldText(s.value).split(/\s+/).filter(Boolean);
      return (p) => { const t = foldText(`${p.title} ${p.office.name} ${p.office.districts.join(' ')} ${p.hgabId}`); return words.every((w) => t.includes(w)); };
    }
    case 'status': { const v = new Set<string>(s.values); return (p) => v.has(ctx.statusOf(p.hgabId)); }
    case 'source': { const v = new Set<string>(s.values); return (p) => v.has(p.source); }
    // Without the Senate file no project has a Senate status, so the step keeps none.
    case 'senate': { const v = new Set<string>(s.values); return (p) => (p.senateTags ? p.senateTags.some((t) => v.has(t)) : !!p.senate && v.has(p.senate)); }
    case 'mine': return (p) => !!ctx.isMine?.(p.hgabId);
    case 'scicom': return (p) => !!p.scicom;
  }
}

export interface FunnelLevel { step: Step | null; projects: ReviewProject[]; amount: number }
/** Level 0 is every project; level i keeps level i−1's projects that pass step i. */
export function runFunnel(all: ReviewProject[], steps: readonly Step[], ctx: StepContext): FunnelLevel[] {
  const sum = (xs: ReviewProject[]) => xs.reduce((a, p) => a + p.amount, 0);
  const levels: FunnelLevel[] = [{ step: null, projects: all, amount: sum(all) }];
  for (const s of steps) {
    const prev = levels[levels.length - 1].projects;
    const test = stepTest(s, ctx);
    const next = prev.filter(test);
    levels.push({ step: s, projects: next, amount: sum(next) });
  }
  return levels;
}
/** The projects every step but `kind`'s keeps: what a multi-value filter's options are counted against. */
export function projectsWithout(all: ReviewProject[], steps: readonly Step[], kind: Step['kind'], ctx: StepContext): ReviewProject[] {
  const tests = steps.filter((s) => s.kind !== kind).map((s) => stepTest(s, ctx));
  return all.filter((p) => tests.every((t) => t(p)));
}
/** How many of `projects` have each value of a field. */
export function countBy(projects: readonly ReviewProject[], key: (p: ReviewProject) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of projects) { const k = key(p); m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}

/** How many of `projects` carry each flag: what the next step would keep. */
export function flagYields(projects: readonly ReviewProject[], nFlags: number): number[] {
  const n = new Array<number>(nFlags).fill(0);
  for (const p of projects) for (const i of p.flags) n[i]++;
  return n;
}

/**
 * Bill order is the default: most red flags first would put the projects most likely to be ruled out at the top.
 * Review status puts what still needs a reviewer first, then bill order.
 */
export type SortKey = 'bill' | 'status' | 'score' | 'amount' | 'flags';
export const SORT_LABEL: Record<SortKey, string> = { bill: 'Bill order', status: 'Review status', score: 'Red flag score', amount: 'Largest budget', flags: 'Most flags' };
export const DEFAULT_SORT: SortKey = 'bill';
export function sortProjects(xs: readonly ReviewProject[], key: SortKey, statusOf?: (hgabId: string) => ListStatus): ReviewProject[] {
  const out = [...xs];
  if (key === 'status') {
    const rank = (p: ReviewProject) => LIST_STATUSES.indexOf(statusOf ? statusOf(p.hgabId) : 'not_started');
    out.sort((a, b) => rank(a) - rank(b) || a.seq - b.seq);
  } else if (key === 'score') out.sort((a, b) => (b.auto?.score ?? 0) - (a.auto?.score ?? 0) || a.seq - b.seq);
  else if (key === 'flags') out.sort((a, b) => b.flags.length - a.flags.length || b.amount - a.amount || a.seq - b.seq);
  else if (key === 'amount') out.sort((a, b) => b.amount - a.amount || a.seq - b.seq);
  else out.sort((a, b) => a.seq - b.seq);
  return out;
}

// --- Review progress ---------------------------------------------------------------------------------------------

export interface ProgressRow {
  projects: number;
  php: number;
  /** Reviewed (REVIEWED_STATUSES): by members, with or without a final status, or automatically. */
  reviewed: number;
  auto: number;
  /** Members' final statuses. */
  needs_immediate_attention: number;
  needs_attention: number;
  satisfactory: number;
  /** Reviewed by a member, without a final status. */
  no_final_status: number;
  pending: number;
  pending_php: number;
}
/** Review progress for House insertions, NEP only, and in all: final statuses, reviewed without one, and still pending. */
export function reviewProgress(all: readonly ReviewProject[], statusOf: (hgabId: string) => ListStatus): { groups: Record<ProgressGroup, ProgressRow>; total: ProgressRow } {
  const blank = (): ProgressRow => ({ projects: 0, php: 0, reviewed: 0, auto: 0, needs_immediate_attention: 0, needs_attention: 0, satisfactory: 0, no_final_status: 0, pending: 0, pending_php: 0 });
  const groups = Object.fromEntries(PROGRESS_GROUPS.map((g) => [g, blank()])) as Record<ProgressGroup, ProgressRow>;
  const total = blank();
  for (const p of all) {
    const st = statusOf(p.hgabId);
    for (const r of [groups[p.insertion ? 'insertion' : 'nep'], total]) {
      r.projects++; r.php += p.amount;
      if (st === 'auto_red_flag') { r.reviewed++; r.auto++; }
      else if (st === 'needs_immediate_attention' || st === 'needs_attention' || st === 'satisfactory') { r.reviewed++; r[st]++; }
      else if (st === 'reviewed') { r.reviewed++; r.no_final_status++; }
      else { r.pending++; r.pending_php += p.amount; }
    }
  }
  return { groups, total };
}

// --- Pages ------------------------------------------------------------------------------------------------------

export const PAGE_SIZE = 50;
export const pageCount = (n: number) => Math.max(1, Math.ceil(n / PAGE_SIZE));
/** The page (from 1) holding the item at `index` (from 0). */
export const pageOf = (index: number) => Math.floor(Math.max(0, index) / PAGE_SIZE) + 1;
/** Page numbers to show around `page`: the first, the last, and two either side, with null for a gap. */
export function pageWindow(page: number, total: number): (number | null)[] {
  const keep = new Set([1, total, page - 2, page - 1, page, page + 1, page + 2].filter((x) => x >= 1 && x <= total));
  const nums = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  nums.forEach((x, i) => { if (i && x - nums[i - 1] > 1) out.push(null); out.push(x); });
  return out;
}

/** Ready-made funnels for volunteers to start from. Every flag code must exist in review.json (the page drops any that don't). */
export const PRESETS: readonly { key: string; label: string; note: string; steps: Step[] }[] = [
  {
    key: 'not-reviewed',
    label: 'Not yet reviewed',
    note: 'Projects no member has reviewed, so two people don’t review the same one. Leaves out auto-reviewed ones.',
    steps: [{ kind: 'status', values: [...NOT_REVIEWED_STATUSES] }],
  },
  {
    key: 'red-flags',
    label: 'Needs attention: the report',
    note: 'Every project whose final status needs attention or immediate attention, from members or the automatic review.',
    steps: [{ kind: 'status', values: [...ATTENTION_STATUSES] }],
  },
  {
    key: 'auto-red-flags',
    label: 'Auto-reviewed red flags',
    note: 'No key document and no file found: marked red flag without a review.',
    steps: [{ kind: 'status', values: ['auto_red_flag'] }],
  },
  {
    key: 'scicom',
    label: SCICOM_LABEL,
    note: 'Projects SCICOM flags (its workbook, received 2026-12-28): no spatial data, zero population served, duplicates, problematic reference documents, or not flood mitigation.',
    steps: [{ kind: 'scicom' }],
  },
  {
    key: 'inserted-no-docs',
    label: 'House additions without documents',
    note: 'In the House bill, not matched to the NEP, and no documents found.',
    steps: [{ kind: 'flag', code: 'potential-nep-insertion' }, { kind: 'docs', values: ['none'] }],
  },
  {
    key: 'inserted-incomplete',
    label: 'House additions with gaps',
    note: 'House bill only, and fewer than 4 of the 5 key documents.',
    steps: [{ kind: 'flag', code: 'potential-nep-insertion' }, { kind: 'docs', values: ['incomplete'] }],
  },
  {
    key: 'sources-disagree',
    label: 'Sources disagree on the NEP match',
    note: 'Our comparison and research.bettergov.ph disagree on whether the project has an NEP line.',
    steps: [{ kind: 'flag', code: 'nep-match-sources-disagree' }],
  },
  {
    key: 'no-pow',
    label: 'No program of work',
    note: 'No program of work (POW) found, the document that prices the work.',
    steps: [{ kind: 'flag', code: 'missing-pow' }],
  },
  {
    key: 'same-site',
    label: 'Possible same site twice',
    note: 'Projects whose coordinates sit under 50 m from another project.',
    steps: [{ kind: 'flag', code: 'possible-project-doppelganger-coordinates-under-50-m-apart' }],
  },
  {
    key: 'cost-per-meter',
    label: 'High cost per meter',
    note: 'Cost per stated meter far above similar projects.',
    steps: [{ kind: 'flag', code: 'extreme-cost-per-stated-meter-vs-peers' }],
  },
  {
    key: 'repeats',
    label: 'Repeated in past budgets',
    note: 'A project that looks like one funded in an earlier budget.',
    steps: [{ kind: 'flag', code: 'historical-project-repeat-candidate' }],
  },
];

// --- Words ------------------------------------------------------------------------------------------------------

/** The research site's flag labels and evidence, in our words for the bill ("House bill", not "HGAB"). */
export const readerText = (s: string) => s.replace(/\bHGAB\b/g, 'House bill').replace(/\bmoney\b/gi, 'budget');

export const FAMILY_LABEL: Record<FlagFamily, string> = Object.fromEntries(FLAG_FAMILIES.map((f) => [f.key, f.label])) as Record<FlagFamily, string>;
export const FAMILY_ORDER: readonly FlagFamily[] = FLAG_FAMILIES.map((f) => f.key);

export function stepLabel(s: Step, flags: readonly ReviewIndexFlag[], offices: readonly ReviewIndexOffice[] = [], teamTitles: ReadonlyMap<string, string> = new Map()): string {
  switch (s.kind) {
    case 'flag': {
      // Our House-only flag reads as the progress groups do.
      if (s.code === INSERTION_FLAG) return s.not ? PROGRESS_GROUP_LABEL.nep : PROGRESS_GROUP_LABEL.insertion;
      const f = flags.find((x) => x.code === s.code);
      const l = f ? readerText(f.label) : s.code;
      return s.not ? `Not: ${l}` : l;
    }
    case 'region': return s.values.length === 1 ? s.values[0] : `${s.values.length} regions: ${s.values.join(', ')}`;
    case 'office': {
      const one = (name: string) => {
        const deo = name.replace(/\bDistrict Engineering Office\b/i, 'DEO');
        const ds = offices.find((o) => o.name === name)?.districts ?? [];
        return ds.length ? `${ds.join(' · ')} [${deo}]` : `DPWH ${deo}`;
      };
      return s.values.length === 1 ? one(s.values[0]) : `${s.values.length} DPWH offices: ${s.values.map((v) => v.replace(/\bDistrict Engineering Office\b/i, 'DEO')).join(', ')}`;
    }
    case 'program': return s.values.length === 1 ? s.values[0] : `${s.values.length} programs`;
    case 'docs': return s.values.map((v) => DOCS_FILTER_LABEL[v]).join(' or ');
    case 'team': return s.values.length === 1 ? `Question ${s.values[0]}: ${teamTitles.get(s.values[0]) ?? ''}`.replace(/: $/, '') : `Questions ${s.values.join(', ')}`;
    case 'min': return `Budget of at least ${pesoShort(s.value)}`;
    case 'q': return `Search: “${s.value}”`;
    case 'mine': return 'My reviews';
    case 'scicom': return SCICOM_LABEL;
    case 'source': return s.values.map((v) => SOURCE_GROUP_LABEL[v]).join(' or ');
    case 'senate': return s.values.length === 1 && s.values[0] === 'removed' ? SENATE_REMOVED_LABEL : `Senate: ${s.values.map((v) => SENATE_STATUS_LABEL[v]).join(' or ')}`;
    case 'status':
      if (s.values.length === NOT_REVIEWED_STATUSES.length && NOT_REVIEWED_STATUSES.every((v) => s.values.includes(v))) return 'Not yet reviewed';
      return `Review: ${s.values.map((v) => LIST_STATUS_LABEL[v]).join(' or ')}`;
  }
}

/** ₱1.2B, ₱340M, ₱25M, ₱900K. */
export function pesoShort(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `₱${(v / 1e9).toFixed(a >= 1e11 ? 0 : 1)}B`;
  if (a >= 1e6) return `₱${(v / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (a >= 1e3) return `₱${Math.round(v / 1e3)}K`;
  return `₱${v}`;
}
export const pesoFull = (v: number) => `₱${v.toLocaleString('en-US')}`;

export const SOURCE_LABEL = { senate: 'Senate copy', proposal: 'DPWH Transparency', late: 'DPWH amendment', portal: 'House portal' } as const;
/** How a file was tied to the project, in plain words, for the file list. */
export const LINK_LABEL: Record<LinkMethod, string> = {
  research: 'Matched by research.bettergov.ph',
  pow_title: 'Its program of work names this project',
  tracker: 'Listed for this project by DPWH Region IV-A',
  reviewed: 'Checked by reading its program of work',
  proposal: 'DPWH Transparency record paired with this project',
  late: 'In the folder DPWH’s amendment workbook gives for this project',
  portal_listing: 'In the folder the House transparency portal lists for this project',
  portal: 'Listed for this project on the House transparency portal (Congress’s copy)',
};
/** A project's detail `notes`, in plain words (the reviewer's overview and the report's project page). */
export const DETAIL_NOTE_TEXT: Record<string, (d: ReviewDetail, files: DetailFile[]) => string | null> = {
  documents_not_checked: () =>
    'This project is outside research.bettergov.ph’s document check (foreign-assisted projects and small facility lines), so nobody has looked for its documents yet. None are listed here, and the automatic review leaves it out.',
  proposal_documents_via_nep_counterpart: () =>
    'DPWH Transparency lists no documents under this project’s own name. The DPWH Transparency files here come from its NEP counterpart.',
  proposal_types_without_files: () =>
    'research.bettergov.ph lists DPWH Transparency documents for this project, but we have not found their files yet.',
  senate_matched_without_files: () => 'research.bettergov.ph counts Senate documents for this project, but lists no files for it.',
  senate_folder_moved_from_another_row: () => 'We moved a Senate folder to this project after reading its program of work.',
  senate_folder_moved_to_another_row: () => 'A Senate folder once matched here belongs to another project, by its program of work.',
  several_senate_folders: (_, files) => `These files come from ${new Set(files.filter((f) => f[0] === 'senate').map((f) => f[8])).size} Senate folders. Check each is for this project.`,
};

/** Tracker links are the weakest; say so. */
export const LINK_WEAK: ReadonlySet<LinkMethod> = new Set(['tracker']);

export const NAMED_SHORT: Record<(typeof NAMED_TYPES)[number], string> = {
  POW: 'POW',
  'BP 202': 'BP 202',
  'Development Council': 'Dev. council',
  'Geotagged photos': 'Photos',
  'Certificate of Implementability': 'Implementability',
};
/** What each named document is, in one plain line. */
export const NAMED_MEANING: Record<(typeof NAMED_TYPES)[number], string> = {
  POW: 'Program of work: the work items, quantities and cost.',
  'BP 202': 'Budget proposal form for a capital project.',
  'Development Council': 'Endorsement by the regional, provincial or local development council.',
  'Geotagged photos': 'Photos of the site with their location.',
  'Certificate of Implementability': 'The office certifies the project can be carried out.',
};
