/**
 * The team's report (`/hgab/2027/review/report`, hidden), the hand-over site: every live review from D1 (the Worker's
 * GET /api/hgab/2027/reviews/report, src/worker/hgab-reviews.ts) joined to the project list (documents/review.json),
 * with the automatic review and the red flags applied to every project, and the documents found for each. Tallied by
 * final status, region, DPWH office, House insertion, question, red flag and document, and downloadable as CSV. Pure:
 * the Worker and tests use it as is.
 *
 * Public since 2026-12-29 (Jason: "We're making this page public now"), with no sign-in: members numbered, never named.
 * The pages read a light summary of the reviews (REPORT_SUMMARY_API: statuses and answers, not what members wrote);
 * each project's page loads its reviews in full (reportProjectApi), and the CSVs every review in full (REPORT_API).
 */
import {
  QUESTIONS, RATINGS, TEAM_FLAGS, VERDICT_LABEL, answerText, flagCheckTouched, questionTouched, vocabLabel, worseRating,
  type CaseReview, type Rating, type Verdict,
} from './hgab-redflags-team';
import { COMPLETE_AT, NAMED_TYPES, type ReviewIndexFlag } from './hgab-documents';
import { OUT_OF_BICAM } from './hgab-house-portal';
import type { PageChange } from './page-changes';
import {
  LIST_STATUS_LABEL, REVIEW_ROOT, REVIEW_STATUS_LABEL, SOURCE_GROUPS, docCount, hasDoc,
  type ReviewProject, type ReviewStatus, type SourceGroup,
} from './hgab-review';

export const REPORT_ROOT = `${REVIEW_ROOT}/report`;
export const REPORT_TITLE = 'Project red-flag report';
/** Every live review in full (what members wrote too): about 60 MB, for the CSV downloads only. */
export const REPORT_API = '/api/hgab/2027/reviews/report';
/** Every live review, light (ReportCaseLite): what the pages count and list, a few MB. */
export const REPORT_SUMMARY_API = `${REPORT_API}/summary`;
/** One project's live reviews in full, for its page. */
export const reportProjectApi = (hgabId: string) => `${REPORT_API}/project/${encodeURIComponent(hgabId)}`;
/** The report's own change log entries (besides the late update's, the bicam update's, SCICOM's and the project list's). */
export const REPORT_OWN_CHANGES: readonly PageChange[] = [
  {
    // Jason, 2026-12-29: "Make the review report lighter."
    date: '2026-12-29',
    text: 'Faster: the pages now load a light summary of members’ reviews (their final statuses and answers, about 190 KB instead of 5 MB), and each project’s ' +
      'page loads what its members wrote. The two downloads read every review in full when you click them, which takes about half a minute. The project list’s ' +
      'search no longer looks in members’ final remarks; the Answers download has them. No figure changed.',
  },
  {
    // Jason, 2026-12-29: "We're making this page public now"; members: "Hide names".
    date: '2026-12-29',
    text: 'Made public: this report is now open to everyone, linked from the project reviewer, and it links to our Bicam report. Members show as Member 1, Member 2 ' +
      'and so on, by when they signed up, never by name, and the review downloads carry no names. The overview and By region count the House bill’s DPWH projects ' +
      'the bicam report kept, at its amounts, as the Documents page does; pick “Whole House bill” for every project. Members’ reviews are unchanged.',
  },
];

/** The report's pages, in the menu's order (2026-11-18: one page each, instead of one long page). */
export const REPORT_PAGES = [
  { slug: '', label: 'Overview', note: 'Every project’s final status, from members and the automatic review.' },
  { slug: 'automatic', label: 'Automatic red flags', note: 'The rule applied to every project before anyone read it, and the projects it marked.' },
  { slug: 'flags', label: 'Red flags', note: 'Each red flag on the projects, with its projects.' },
  // SCICOM's flags (Jason, 2026-12-28: "have a separate label 'Flagged by SCICOM'").
  { slug: 'scicom', label: 'Flagged by SCICOM', note: 'SCICOM’s flagged DPWH projects, the House bill lines we tie them to, and the entries the House bill doesn’t have.' },
  { slug: 'documents', label: 'Documents', note: 'The documents found for each project in the bicam version, the whole House bill, or the House bill stage: the House bill’s (Senate copies, House portal, amendments) and the NEP’s (DPWH Transparency).' },
  // The late documents (Jason, 2026-12-06: below Documents, named "Addtl Documents").
  { slug: 'late', label: 'Addtl Documents', note: 'DPWH’s amendment workbooks and lump-sum request, which came after the review began, and what they changed.' },
  // The House portal's files at the bicam stage (Jason, 2026-12-28: "a snapshot so we can see what was changed and fixed").
  { slug: 'bicam', label: 'Bicam update', note: 'What the House transparency portal’s files changed and fixed, against a snapshot of the House bill stage (6 December 2026).' },
  { slug: 'regions', label: 'By region', note: 'Final status by House insertion, region and DPWH office.' },
  { slug: 'questions', label: 'Questions', note: 'How members answered the team’s 16 questions.' },
  { slug: 'projects', label: 'Projects', note: 'Every project, with filters: final status, region, documents, search.' },
] as const;
export type ReportSlug = (typeof REPORT_PAGES)[number]['slug'];
export const reportPath = (slug: ReportSlug = '') => (slug ? `${REPORT_ROOT}/${slug}` : REPORT_ROOT);
export const projectPath = (hgabId: string) => `${REPORT_ROOT}/project/${hgabId}`;
export const flagPath = (code: string) => `${REPORT_ROOT}/flags/${code}`;
export const rulePath = (code: string) => `${REPORT_ROOT}/automatic/${code}`;

/**
 * One member's live review, as the Worker sends it. The report is public (Jason, 2026-12-29), so members are numbered,
 * never named: `member_id` is "member-N" and the review's reviewer carries no name (the Worker drops it), N their place
 * among the members with a live review, by when they signed up.
 */
export interface ReportCase {
  hgab_id: string;
  /** "member-N", not the member's own id. */
  member_id: string;
  /** N: Member 1 signed up first. */
  member_no: number;
  status: ReviewStatus;
  /** Saves so far (the case's revision number). */
  revisions: number;
  created_at: string;
  updated_at: string;
  review: CaseReview;
}
/** An automatic review (review_auto): no key documents and no files. */
export interface ReportAuto { hgab_id: string; score: number; method: string }
export interface ReportMeta { generated_at: string; reviews: number; members: number; auto: number }
export interface ReportResponse {
  meta: ReportMeta;
  data: ReportCase[];
  auto: ReportAuto[];
}

/** A question a member answered or remarked on: its id, the rating (if any), and whether they wrote a remark. */
export type LiteAnswer = [questionId: string, rating: Rating | null, remark: boolean];
/** A check answered before the 16 questions (kept on older reviews): the red flag and the member's outcome. */
export type LiteCheck = [flagId: string, outcome: string];
/**
 * One member's live review, light (2026-12-29, when the report went public and the full reviews, about 60 MB, took
 * half a minute to load): what the report's counts and lists need, without what the member wrote. Each project's page
 * loads its reviews in full; the CSVs load them all.
 */
export interface ReportCaseLite {
  hgab_id: string;
  member_id: string;
  member_no: number;
  status: ReviewStatus;
  revisions: number;
  created_at: string;
  updated_at: string;
  verdict: Verdict | null;
  /** The member wrote final remarks. */
  notes: boolean;
  /** The questions they answered or remarked on, in the review's order. */
  answers: LiteAnswer[];
  checks: LiteCheck[];
}
export interface ReportSummary { meta: ReportMeta; data: ReportCaseLite[]; auto: ReportAuto[] }
export interface ReportProjectResponse { meta: { generated_at: string }; data: ReportCase[] }

/** A review, light: what the Worker's summary sends (built there in SQL; this is the reference it is tested against). */
export function liteCase(c: ReportCase): ReportCaseLite {
  const r = c.review;
  return {
    hgab_id: c.hgab_id, member_id: c.member_id, member_no: c.member_no, status: c.status, revisions: c.revisions, created_at: c.created_at,
    updated_at: c.updated_at, verdict: r.verdict, notes: !!r.notes.trim(),
    answers: r.questions.filter(questionTouched).map((q): LiteAnswer => [q.question_id, q.rating, !!q.remark.trim()]),
    checks: r.flags.filter(flagCheckTouched).map((f): LiteCheck => [f.flag_id, f.human_outcome]),
  };
}
/** A project's reviews, most serious first, then newest. */
export const caseOrder = (a: ReportCase, b: ReportCase) => severity(b.review.verdict) - severity(a.review.verdict) || b.updated_at.localeCompare(a.updated_at);
/** Each review in full by its project and member, to go with the light ones (one review per member per project). */
export function fullLookup(cases: readonly ReportCase[]): (c: Pick<ReportCaseLite, 'hgab_id' | 'member_id'>) => ReportCase | undefined {
  const m = new Map(cases.map((c) => [`${c.hgab_id}|${c.member_id}`, c]));
  return (c) => m.get(`${c.hgab_id}|${c.member_id}`);
}

// --- Grouping ------------------------------------------------------------------------------------------------------

/**
 * A project's place in the report: the most serious final status of its members' reviews; else reviewed without one;
 * else, when the automatic review marked it (review.json `auto`), `auto`. A member's review takes over from the
 * automatic one, as in the reviewer (listStatus).
 */
export type ReportGroup = Verdict | 'auto' | 'none';
export const REPORT_GROUPS: readonly ReportGroup[] = ['needs_immediate_attention', 'needs_attention', 'auto', 'satisfactory', 'none'];
export const REPORT_GROUP_LABEL: Record<ReportGroup, string> = { ...VERDICT_LABEL, auto: LIST_STATUS_LABEL.auto_red_flag, none: 'No final status yet' };
export const REPORT_GROUP_NOTE: Record<ReportGroup, string> = {
  needs_immediate_attention: 'At least one member found a serious problem: the team looks at these first.',
  needs_attention: 'Something is missing, unclear or doesn’t add up, and needs a follow-up.',
  auto: 'Marked by the automatic rule (no key document and no file found). No member has reviewed them yet.',
  satisfactory: 'Every member who gave a final status found the documents support the project.',
  none: 'Members have started these but not given a final status.',
};
/** The groups that need attention, from members or the automatic review. */
export const ATTENTION_GROUPS: readonly ReportGroup[] = ['needs_immediate_attention', 'needs_attention', 'auto'];
/** Every project in the House bill: a report group, or not reviewed at all. */
export type ProjectGroup = ReportGroup | 'not_reviewed';
export const PROJECT_GROUPS: readonly ProjectGroup[] = [...REPORT_GROUPS, 'not_reviewed'];
export const PROJECT_GROUP_LABEL: Record<ProjectGroup, string> = { ...REPORT_GROUP_LABEL, not_reviewed: 'Not reviewed' };
/** Column headers where every group is a column (the full label is the header's tooltip). */
export const PROJECT_GROUP_SHORT: Record<ProjectGroup, string> = {
  needs_immediate_attention: 'Immediate attention', needs_attention: 'Attention', auto: 'Auto-reviewed', satisfactory: 'Satisfactory',
  none: 'No final status', not_reviewed: 'Not reviewed',
};
const severity = (v: Verdict | null) => (v ? RATINGS.indexOf(v) : -1);

/** A reviewed project: the bill's line (from the project list when we have it, else the review's own copy) and its reviews. */
export interface ReportProject {
  hgabId: string;
  title: string;
  office: string;
  /** Legislative districts the DPWH office serves (empty for the Central Office, or when the project list isn't loaded). */
  districts: string[];
  region: string;
  program: string;
  amount: number;
  /** In the House bill only, by our comparison; null when the project list isn't loaded. */
  insertion: boolean | null;
  /** Detector flags on the line; key documents on file (of 5). Null without the project list. */
  flags: number | null;
  docs: number | null;
  verdict: Verdict | null;
  group: ReportGroup;
  /** Most serious first, then newest; empty for a project only the automatic review marked. Light: no remarks. */
  reviews: ReportCaseLite[];
  /** The automatic review, when it marked the project (whether or not a member has reviewed it since). */
  auto: { rules: string[]; score: number } | null;
  lastSaved: string;
}

/** "Member 3": the Worker's number for each member (by when they signed up), so the same member reads the same throughout. */
export function memberNames(cases: readonly Pick<ReportCaseLite, 'member_id' | 'member_no' | 'created_at'>[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const c of cases) if (!first.has(c.member_id) || c.created_at < first.get(c.member_id)!) first.set(c.member_id, c.created_at);
  // The Worker's number; else (a response without one) by first review. Never a name, even one left in a review.
  const order = [...first.entries()].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
  const no = new Map(cases.filter((c) => c.member_no > 0).map((c) => [c.member_id, c.member_no]));
  let next = Math.max(0, ...no.values());
  return new Map(order.map(([id]) => [id, `Member ${no.get(id) ?? ++next}`]));
}

/**
 * The reviewed projects: members' reviews by project, and, with `withAuto`, the projects only the automatic review
 * marked (from the project list), so the report counts them too.
 */
export function reportProjects(cases: readonly ReportCaseLite[], projects: readonly ReviewProject[] | null, withAuto = false): ReportProject[] {
  const byId = new Map((projects ?? []).map((p) => [p.hgabId, p]));
  const groups = new Map<string, ReportCaseLite[]>();
  for (const c of cases) groups.set(c.hgab_id, [...(groups.get(c.hgab_id) ?? []), c]);
  return [...groups.entries()].map(([hgabId, rs]): ReportProject => {
    const reviews = [...rs].sort((a, b) => severity(b.verdict) - severity(a.verdict) || b.updated_at.localeCompare(a.updated_at));
    const verdict = reviews.reduce<Verdict | null>((v, r) => worseRating(v, r.verdict), null);
    // Every reviewed project is in the project list (2026-12-29: all 7,635); without it, only its row id.
    const p = byId.get(hgabId);
    return {
      hgabId,
      title: p?.title ?? hgabId,
      office: p?.office.name ?? '',
      districts: p?.office.districts ?? [],
      region: p?.region ?? '',
      program: p?.program ?? '',
      amount: p?.amount ?? 0,
      insertion: p ? p.insertion : null,
      flags: p ? p.flags.length : null,
      docs: p ? docCount(p.docs) : null,
      verdict,
      group: verdict ?? 'none',
      reviews,
      auto: p?.auto ?? null,
      lastSaved: reviews.reduce((t, r) => (r.updated_at > t ? r.updated_at : t), ''),
    };
  }).concat(withAuto ? (projects ?? []).filter((p) => p.auto && !groups.has(p.hgabId)).map((p): ReportProject => ({
    hgabId: p.hgabId, title: p.title, office: p.office.name, districts: p.office.districts, region: p.region, program: p.program,
    amount: p.amount, insertion: p.insertion, flags: p.flags.length, docs: docCount(p.docs), verdict: null, group: 'auto', reviews: [],
    auto: p.auto, lastSaved: '',
  })) : []).sort((a, b) => REPORT_GROUPS.indexOf(a.group) - REPORT_GROUPS.indexOf(b.group) || b.amount - a.amount || a.hgabId.localeCompare(b.hgabId));
}

// --- Tallies -------------------------------------------------------------------------------------------------------

/**
 * Every project's final status by a key (House insertion, region, DPWH office): all the projects in each group,
 * reviewed or not, so a region or office nobody has reviewed yet is listed too (the maintainer, 2026-11-24: "display
 * the projects as is"). Until then the tallies counted only the reviewed projects.
 */
export interface StatusTally { key: string; label: string; projects: number; amount: number; groups: GroupCounts }
const attention = (t: StatusTally) => ATTENTION_GROUPS.reduce((n, g) => n + t.groups[g].projects, 0);
/** Most needing immediate attention first, then any attention (the automatic review's included), then the largest. */
export function statusTallies(
  all: readonly ReviewProject[], groupOf: (hgabId: string) => ProjectGroup, key: (p: ReviewProject) => [string, string],
): StatusTally[] {
  const by = new Map<string, { label: string; ps: ReviewProject[] }>();
  for (const p of all) {
    const [k, label] = key(p);
    if (!by.has(k)) by.set(k, { label, ps: [] });
    by.get(k)!.ps.push(p);
  }
  return [...by.entries()].map(([k, g]): StatusTally => ({ key: k, label: g.label, projects: g.ps.length, amount: sumAmount(g.ps), groups: groupCounts(g.ps, groupOf) }))
    .sort((a, b) => b.groups.needs_immediate_attention.projects - a.groups.needs_immediate_attention.projects
      || attention(b) - attention(a) || b.projects - a.projects || a.label.localeCompare(b.label));
}

/** How members answered one of the 16 questions, over all reviews. */
export interface QuestionTally {
  id: string;
  title: string;
  family: string;
  answered: number;
  ratings: Record<Rating, number>;
  remarks: number;
  /** Projects where some member answered "needs immediate attention". */
  urgentProjects: string[];
}
export function questionTallies(cases: readonly ReportCaseLite[]): QuestionTally[] {
  const by = new Map(QUESTIONS.map((q) => [q.id, {
    id: q.id, title: q.title, family: q.family, answered: 0, remarks: 0, urgentProjects: [] as string[],
    ratings: Object.fromEntries(RATINGS.map((r) => [r, 0])) as Record<Rating, number>,
  }]));
  for (const c of cases) {
    for (const [id, rating, remark] of c.answers) {
      const t = by.get(id);
      if (!t) continue;
      if (rating) { t.answered++; t.ratings[rating]++; }
      if (remark) t.remarks++;
      if (rating === 'needs_immediate_attention' && !t.urgentProjects.includes(c.hgab_id)) t.urgentProjects.push(c.hgab_id);
    }
  }
  return [...by.values()];
}

/** The checks members answered before the 16 questions (kept on older reviews), by outcome. */
export interface CheckTally { id: string; title: string; answered: number; outcomes: { label: string; count: number }[]; projects: string[] }
export function checkTallies(cases: readonly ReportCaseLite[]): CheckTally[] {
  const by = new Map<string, { answered: number; outcomes: Map<string, number>; projects: Set<string> }>();
  for (const c of cases) {
    for (const [flagId, outcome] of c.checks) {
      const t = by.get(flagId) ?? { answered: 0, outcomes: new Map(), projects: new Set() };
      t.answered++;
      const label = vocabLabel('human_outcome', outcome);
      t.outcomes.set(label, (t.outcomes.get(label) ?? 0) + 1);
      t.projects.add(c.hgab_id);
      by.set(flagId, t);
    }
  }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([id, t]) => ({
    id, title: TEAM_FLAGS.get(id)?.title ?? '', answered: t.answered, projects: [...t.projects],
    outcomes: [...t.outcomes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([label, count]) => ({ label, count })),
  }));
}

/** The answers a review gives, most serious first; then the checks it answered before the 16 questions existed. */
export interface AnswerLine { id: string; title: string; rating: Rating | null; label: string; remark: string; older: boolean }
export function answerLines(r: CaseReview): AnswerLine[] {
  const qs = r.questions.filter(questionTouched).map((a): AnswerLine => ({
    id: a.question_id, title: QUESTIONS.find((q) => q.id === a.question_id)?.title ?? '', rating: a.rating,
    label: a.rating ? VERDICT_LABEL[a.rating] : 'No answer', remark: a.remark.trim(), older: false,
  })).sort((a, b) => severity(b.rating) - severity(a.rating) || a.id.localeCompare(b.id));
  const older = r.flags.filter(flagCheckTouched).map((f): AnswerLine => ({
    id: f.flag_id, title: TEAM_FLAGS.get(f.flag_id)?.title ?? '', rating: null,
    label: vocabLabel('human_outcome', f.human_outcome), remark: f.observed_discrepancy.trim(), older: true,
  }));
  return [...qs, ...older];
}

// --- Downloads -----------------------------------------------------------------------------------------------------

const day = (iso: string) => iso.slice(0, 10);
const reviewerLink = (origin: string, hgabId: string) => `${origin}${REVIEW_ROOT}?p=${hgabId}`;

/** Each light review's full one, for the CSVs (fullLookup over the full reviews). */
type FullOf = (c: ReportCaseLite) => ReportCase | undefined;

/** One row per review. */
export const REPORT_REVIEW_COLUMNS = [
  'House bill row', 'Project', 'DPWH office', 'Legislative districts', 'Region', 'Program', 'House bill amount (PHP)', 'House insertion',
  'Project final status', 'Reviewer', 'Final status', 'Final remarks', 'Answers', 'Review status', 'Saves', 'First saved', 'Last saved', 'Open in the reviewer',
] as const;
export function reviewRows(rows: readonly ReportProject[], names: ReadonlyMap<string, string>, origin: string, full: FullOf): string[][] {
  return rows.flatMap((p) => p.reviews.flatMap((lite) => {
    const c = full(lite);
    return c ? [[
      p.hgabId, p.title, p.office, p.districts.join('; '), p.region, p.program, String(p.amount),
      p.insertion == null ? '' : p.insertion ? 'Yes' : 'No', REPORT_GROUP_LABEL[p.group],
      names.get(c.member_id) ?? '', c.review.verdict ? VERDICT_LABEL[c.review.verdict] : 'Not given', c.review.notes.trim(), answerText(c.review),
      REVIEW_STATUS_LABEL[c.status] ?? c.status, String(c.revisions), day(c.created_at), day(c.updated_at), reviewerLink(origin, p.hgabId),
    ]] : [];
  }));
}

/** One row per answer (and per older check answer), for counting in a spreadsheet. */
export const REPORT_ANSWER_COLUMNS = [
  'House bill row', 'Project', 'Region', 'House insertion', 'Reviewer', 'Question or check', 'Title', 'Answer', 'Remark', 'Review final status',
] as const;
export function answerRows(rows: readonly ReportProject[], names: ReadonlyMap<string, string>, full: FullOf): string[][] {
  return rows.flatMap((p) => p.reviews.flatMap((lite) => {
    const c = full(lite);
    return c ? answerLines(c.review).map((a) => [
      p.hgabId, p.title, p.region, p.insertion == null ? '' : p.insertion ? 'Yes' : 'No', names.get(c.member_id) ?? '',
      a.id, a.title, a.label, a.remark, c.review.verdict ? VERDICT_LABEL[c.review.verdict] : 'Not given',
    ]) : [];
  }));
}

// --- Every project: final status, red flags, documents ---------------------------------------------------------------

/** Each project's group: its report group (members, then the automatic review), else not reviewed. */
export function groupIndex(all: readonly ReviewProject[], rows: readonly ReportProject[]): Map<string, ProjectGroup> {
  const m = new Map<string, ProjectGroup>(all.map((p) => [p.hgabId, p.auto ? 'auto' : 'not_reviewed']));
  for (const r of rows) m.set(r.hgabId, r.group);
  return m;
}

export type GroupCounts = Record<ProjectGroup, { projects: number; amount: number }>;
export function groupCounts(projects: readonly ReviewProject[], groupOf: (hgabId: string) => ProjectGroup): GroupCounts {
  const out = Object.fromEntries(PROJECT_GROUPS.map((g) => [g, { projects: 0, amount: 0 }])) as GroupCounts;
  for (const p of projects) { const g = out[groupOf(p.hgabId)]; g.projects++; g.amount += p.amount; }
  return out;
}
export const sumAmount = (projects: readonly ReviewProject[]) => projects.reduce((s, p) => s + p.amount, 0);

/** Who computes a red flag: research.bettergov.ph's detectors, or ours (our NEP comparison, our document matching). */
export const flagSource = (f: Pick<ReviewIndexFlag, 'source'>) => (f.source === 'bettergov' ? 'BetterGov' : f.source === 'scicom' ? 'SCICOM' : 'research.bettergov.ph');

export interface FlagTally {
  index: number;
  flag: ReviewIndexFlag;
  projects: number;
  amount: number;
  groups: GroupCounts;
}
/** Every red flag with its projects, budget and their final statuses, most projects first. */
export function flagTallies(flags: readonly ReviewIndexFlag[], all: readonly ReviewProject[], groupOf: (hgabId: string) => ProjectGroup): FlagTally[] {
  const by = flags.map((): ReviewProject[] => []);
  for (const p of all) for (const i of p.flags) by[i]?.push(p);
  return flags.map((flag, index) => ({ index, flag, projects: by[index].length, amount: sumAmount(by[index]), groups: groupCounts(by[index], groupOf) }))
    .sort((a, b) => b.projects - a.projects || a.flag.label.localeCompare(b.flag.label));
}

/**
 * Where documents come from, kept apart in the report (the maintainer, 2026-11-18): the House bill's (the Senate copies
 * DPWH gave the Senate for the House bill's projects) and the NEP's (DPWH Transparency, the NEP proposal's).
 * `either` counts both together, as the reviewer and the automatic rule do.
 */
export const DOC_FROM = ['either', 'senate', 'nep'] as const;
export type DocFrom = (typeof DOC_FROM)[number];
export const DOC_FROM_LABEL: Record<DocFrom, string> = { either: 'Either source', senate: 'House bill (Senate copies, House portal, amendments)', nep: 'NEP (DPWH Transparency)' };
export const DOC_FROM_SHORT: Record<DocFrom, string> = { either: 'Either', senate: 'House bill', nep: 'NEP' };
export const DOC_FROM_NOTE: Record<DocFrom, string> = {
  either: 'Found in any source: the Senate copies, DPWH’s amendment documents, the House transparency portal or DPWH Transparency.',
  senate: 'What DPWH gave the Senate for the House bill’s projects, the files of its amendment workbooks, which came late, and (since 2026-12-28) the House transparency portal’s other files, redacted by Congress; signatures redacted.',
  nep: 'What DPWH published for the NEP proposal on DPWH Transparency, some through the project’s NEP counterpart.',
};
/**
 * The same sources as the Senate executive report labels them (src/pages/SenateReport.tsx). Its figures are frozen in
 * senate/2027/report.json (built 2026-11-27, before DPWH's late amendment documents), so its House bill column is the
 * Senate copies only; and the late update is named only in the House bill review report (the maintainer, 2026-12-06).
 */
export const SENATE_REPORT_DOC_FROM_LABEL: Record<DocFrom, string> = { ...DOC_FROM_LABEL, senate: 'House bill (Senate copies)' };
export const SENATE_REPORT_DOC_FROM_NOTE: Record<DocFrom, string> = {
  ...DOC_FROM_NOTE, either: 'Found in the Senate copies or on DPWH Transparency.', senate: 'What DPWH gave the Senate for the House bill’s projects, with signatures redacted.',
};
/**
 * Which projects the Documents page counts (Jason, 2026-12-28: "update /review/report/documents with the numbers from
 * the bicam"): the bicam version (the House bill's DPWH projects the bicam kept, at the bicam's amounts, with today's
 * documents), the whole House bill (today's documents), or the House bill stage as published on 2026-12-06 (the
 * snapshot, before the House transparency portal's files).
 */
export const DOC_STAGES = ['bicam', 'house', 'snapshot'] as const;
export type DocStage = (typeof DOC_STAGES)[number];
export const DOC_STAGE_LABEL: Record<DocStage, string> = { bicam: 'Bicam version', house: 'Whole House bill', snapshot: 'House bill stage, 6 Dec' };
export const docStage = (v: string | null, hasBicam = true): DocStage =>
  ((DOC_STAGES as readonly string[]).includes(v ?? '') ? v as DocStage : hasBicam ? 'bicam' : 'house');
/** Still in the bicam version: the bicam report didn't remove it (OUT_OF_BICAM). */
export const inBicam = (p: Pick<ReviewProject, 'bicam'>) => !!p.bicam && !OUT_OF_BICAM.has(p.bicam.move ?? '');
/** The House bill's DPWH projects in the bicam version, each at the bicam's amount. */
export const bicamVersion = (all: readonly ReviewProject[]): ReviewProject[] =>
  all.filter(inBicam).map((p) => ({ ...p, amount: p.bicam!.bicamPhp ?? p.amount }));
/** Files by where they come from, summed over projects: the Senate copies, the amendment documents, the House portal, DPWH Transparency. */
export function filesBySource(ps: readonly ReviewProject[]): { total: number; copies: number; late: number; portal: number; nep: number } {
  const t = { total: 0, copies: 0, late: 0, portal: 0, nep: 0 };
  for (const p of ps) {
    t.total += p.files;
    t.copies += p.bySource?.copies.files ?? 0; t.late += p.bySource?.late.files ?? 0; t.portal += p.bySource?.portal.files ?? 0; t.nep += p.bySource?.nep.files ?? 0;
  }
  return t;
}

/** A project's key documents (bitmask) and files from one source, or both. Zero for a source when review.json predates it. */
export function docsFrom(p: Pick<ReviewProject, 'docs' | 'files' | 'bySource'>, from: DocFrom): { docs: number; files: number } {
  if (from === 'either') return { docs: p.docs, files: p.files };
  return p.bySource?.[from] ?? { docs: 0, files: 0 };
}

/**
 * How complete a project's documents are: at least COMPLETE_AT of the five key documents, fewer, or nothing at all
 * (no key document and no other file: what the automatic rule marks); or not checked yet (ReviewProject.unchecked:
 * outside the research site's document check, so nothing was looked for).
 */
export const DOC_LEVELS = ['complete', 'partial', 'none', 'unchecked'] as const;
export type DocLevel = (typeof DOC_LEVELS)[number];
export const DOC_LEVEL_LABEL: Record<DocLevel, string> = {
  complete: `${COMPLETE_AT} or 5 key documents`,
  partial: `Fewer than ${COMPLETE_AT} key documents`,
  none: 'No document found',
  unchecked: 'Documents not checked yet',
};
export const docLevel = (p: { docs: number; files: number; unchecked?: boolean }): DocLevel =>
  p.unchecked ? 'unchecked' : docCount(p.docs) >= COMPLETE_AT ? 'complete' : p.docs === 0 && p.files === 0 ? 'none' : 'partial';

export interface DocTally {
  key: string;
  label: string;
  /** The source counted (DOC_FROM). */
  from: DocFrom;
  projects: number;
  amount: number;
  /** Projects with each of the five key documents (NAMED_TYPES order). */
  byType: number[];
  /** Projects with 0, 1, … 5 of the key documents (of those whose documents were checked). */
  byCount: number[];
  levels: Record<DocLevel, number>;
  /** Projects by where their files come from (of those whose documents were checked). */
  sources: Record<SourceGroup, number>;
  /** Files tied to the projects, from the source counted. */
  files: number;
  /** Projects with at least one file from the source counted. */
  withFile: number;
  /** The same counts as House bill budget (₱): the amounts of the projects counted. */
  amounts: { byType: number[]; byCount: number[]; levels: Record<DocLevel, number>; sources: Record<SourceGroup, number>; withFile: number };
}
/** Documents of some projects, from one source or either (`from`). */
export function docTally(projects: readonly ReviewProject[], key = 'all', label = 'All projects', from: DocFrom = 'either'): DocTally {
  const t: DocTally = {
    key, label, from, withFile: 0, projects: projects.length, amount: sumAmount(projects), byType: NAMED_TYPES.map(() => 0), byCount: [0, 0, 0, 0, 0, 0],
    levels: { complete: 0, partial: 0, none: 0, unchecked: 0 }, sources: Object.fromEntries(SOURCE_GROUPS.map((g) => [g, 0])) as Record<SourceGroup, number>, files: 0,
    amounts: {
      byType: NAMED_TYPES.map(() => 0), byCount: [0, 0, 0, 0, 0, 0], levels: { complete: 0, partial: 0, none: 0, unchecked: 0 },
      sources: Object.fromEntries(SOURCE_GROUPS.map((g) => [g, 0])) as Record<SourceGroup, number>, withFile: 0,
    },
  };
  const a = t.amounts;
  for (const p of projects) {
    // Not checked: counted as such, and nowhere else (its zeros mean nothing was looked for).
    if (p.unchecked) { t.levels.unchecked++; a.levels.unchecked += p.amount; continue; }
    const d = docsFrom(p, from);
    NAMED_TYPES.forEach((_, i) => { if (hasDoc(d.docs, i)) { t.byType[i]++; a.byType[i] += p.amount; } });
    t.byCount[docCount(d.docs)]++; a.byCount[docCount(d.docs)] += p.amount;
    t.levels[docLevel(d)]++; a.levels[docLevel(d)] += p.amount;
    t.sources[p.source]++; a.sources[p.source] += p.amount;
    t.files += d.files;
    if (d.files > 0) { t.withFile++; a.withFile += p.amount; }
  }
  return t;
}
/** Document tallies by a key (region, House insertion), fewest complete first. */
export function docTallies(all: readonly ReviewProject[], key: (p: ReviewProject) => [string, string], from: DocFrom = 'either'): DocTally[] {
  const groups = new Map<string, { label: string; ps: ReviewProject[] }>();
  for (const p of all) {
    const [k, label] = key(p);
    if (!groups.has(k)) groups.set(k, { label, ps: [] });
    groups.get(k)!.ps.push(p);
  }
  return [...groups.entries()].map(([k, g]) => docTally(g.ps, k, g.label, from))
    .sort((a, b) => a.levels.complete / a.projects - b.levels.complete / b.projects || a.label.localeCompare(b.label));
}

// --- Words and numbers -----------------------------------------------------------------------------------------------

export const n = (v: number) => v.toLocaleString('en-US');
export const pct = (part: number, whole: number) => (whole ? `${((100 * part) / whole).toFixed(part && part < whole / 1000 ? 2 : 1)}%` : '—');
/** A date (and time) in Manila. */
export function when(iso: string, time = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) });
}
/**
 * The report's "as of" stamp: a date and time in Manila, in full ("November 18, 2026, 10:54 PM"), so a printed or
 * shared page says when its figures were read.
 */
export function stamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const tz = 'Asia/Manila';
  return `${d.toLocaleDateString('en-US', { timeZone: tz, month: 'long', day: 'numeric', year: 'numeric' })}, ${d.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' })}`;
}
export const shortOffice = (name: string) => name.replace(/\bDistrict Engineering Office\b/i, 'DEO');
/** A DPWH office beside the legislative districts it serves, as the copy rules ask. */
export const officeLine = (office: string, districts: readonly string[]) =>
  districts.length ? `${districts.join(' · ')} [${shortOffice(office)}]` : office === 'Central Office' ? 'DPWH Central Office' : `DPWH ${shortOffice(office)}`;
