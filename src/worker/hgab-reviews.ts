/**
 * Reviews from the project reviewer (`/hgab/2027/review`), sent by members who signed in with Clerk (email code, no
 * password). Internal to the site, like /api/hearings: not part of the read-only, CORS-open /api/v1.
 *
 *   GET    /api/hgab/2027/reviews/status     every project with a review: its final status, the furthest stage, how many, last save;
 *                                            and the automatic review (review_auto) where there is one
 *   GET    /api/hgab/2027/reviews/mine       the signed-in member's reviews
 *   POST   /api/hgab/2027/reviews            send a review (a CaseReview); one per member per project, kept editable
 *   DELETE /api/hgab/2027/reviews/:case_id   withdraw one of your reviews (it is kept, and comes back if you send it again)
 *   GET    /api/hgab/2027/reviews/report     every member's live reviews in full, for the public report's CSVs (/hgab/2027/review/report);
 *                                            open to anyone; members numbered ("member-N"), no names, ids or emails
 *   GET    /api/hgab/2027/reviews/report/summary            the same reviews, light (statuses and answers, not what members
 *                                                           wrote), for the report's pages; cached a minute
 *   GET    /api/hgab/2027/reviews/report/project/:hgab_id   one project's reviews in full, for its page in the report
 *
 * The status list is public so anyone can see which projects are taken; it names no one. Sign-in: the page sends the
 * Clerk session token as `Authorization: Bearer …`, checked with CLERK_SECRET_KEY (a Worker secret; `.dev.vars`
 * locally) and, by default, issued to this site's own origin (CLERK_AUTHORIZED_PARTIES, comma-separated, overrides).
 * Without the secret every route answers 503 and the page has no reviewing.
 *
 * Ids are preserved (tables and triggers: scripts/hgab-review/reviews-schema.sql). A member is ours (`member_id`),
 * linked to each sign-in account they use; a new account with the same verified email joins the same member. A case
 * keeps its id for life, every save and withdrawal is a numbered revision, and nothing is deleted.
 *
 * A review is checked twice: `readCaseReview` (types, vocabularies, ids, lengths: refused if anything is off) and the
 * workbook's rules, `validateCaseReview`, which a draft may break but a case sent for independent review may not.
 * Docs: docs/hgab-review-form.md.
 */
import { createClerkClient, verifyToken } from "@clerk/backend";
import {
  RATINGS, READY_STAGE, newId, readCaseReview, readVerdict, upgradeCaseReview, validateCaseReview, type CaseReview, type Rating,
} from "../lib/hgab-redflags-team";
import { buildStatusIndex, reviewStatusFromStage, withAutoReviews, type ReviewStatus } from "../lib/hgab-review";
import type { LiteAnswer, LiteCheck, ReportAuto, ReportCase, ReportCaseLite, ReportSummary } from "../lib/hgab-review-report";

export type ReviewEnv = Env & { CLERK_SECRET_KEY?: string; CLERK_AUTHORIZED_PARTIES?: string };
interface Login { issuer: string; subject: string }

export const REVIEWS_API = "/api/hgab/2027/reviews";
const MAX_BODY = 512 * 1024;
/** Stages only the team sets: the machine's, and after the independent verifier. */
const TEAM_STAGES = new Set(["ai_candidate", "completed"]);

export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const fail = (status: number, error: string, message: string, extra: Record<string, unknown> = {}) =>
  reply({ error, message, ...extra }, status);
export const closed = () => fail(503, "reviews_closed", "Reviewing is not open yet.");
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const missingTable = (e: unknown) => /no such table/i.test(message(e));
const conflict = (e: unknown) => /UNIQUE constraint|PRIMARY KEY/i.test(message(e));

/** The sign-in account behind the request, or the response to send instead. */
export async function login(request: Request, env: ReviewEnv, url: URL): Promise<Login | Response> {
  if (!env.CLERK_SECRET_KEY) return closed();
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!token) return fail(401, "sign_in", "Sign in first.");
  const parties = env.CLERK_AUTHORIZED_PARTIES?.split(",").map((s) => s.trim()).filter(Boolean);
  try {
    const claims = await verifyToken(token, { secretKey: env.CLERK_SECRET_KEY, authorizedParties: parties?.length ? parties : [url.origin] });
    if (!claims.sub || !claims.iss) throw new Error("no subject");
    return { issuer: claims.iss, subject: claims.sub };
  } catch {
    return fail(401, "sign_in", "Your sign-in has expired. Sign in again.");
  }
}

/**
 * The member behind a sign-in account. A new account is linked by its verified email: to the member who already has
 * that email (they keep their member id and their reviews), else to a new member.
 */
export async function memberFor(env: ReviewEnv, who: Login, now: string): Promise<string | Response> {
  const known = await env.DB.prepare("SELECT member_id FROM review_member_logins WHERE issuer = ?1 AND subject = ?2")
    .bind(who.issuer, who.subject).first<{ member_id: string }>();
  if (known) {
    await env.DB.batch([
      env.DB.prepare("UPDATE review_member_logins SET last_seen_at = ?3 WHERE issuer = ?1 AND subject = ?2").bind(who.issuer, who.subject, now),
      env.DB.prepare("UPDATE review_members SET last_seen_at = ?2 WHERE member_id = ?1").bind(known.member_id, now),
    ]);
    return known.member_id;
  }
  let email: string | null = null;
  try {
    const primary = (await createClerkClient({ secretKey: env.CLERK_SECRET_KEY }).users.getUser(who.subject)).primaryEmailAddress;
    if (primary?.verification?.status === "verified") email = primary.emailAddress.trim().toLowerCase();
  } catch {
    return fail(503, "account_lookup", "We couldn’t look up your account just now. Try again in a moment.");
  }
  if (!email) return fail(403, "no_email", "Your account needs a verified email address.");
  // One transaction, safe if two first requests race: whoever writes first makes the member and the link.
  const [, , linked] = await env.DB.batch([
    env.DB.prepare("INSERT INTO review_members (member_id, email, created_at, last_seen_at) VALUES (?1, ?2, ?3, ?3) ON CONFLICT DO NOTHING")
      .bind(newId(), email, now),
    env.DB.prepare(
      `INSERT INTO review_member_logins (issuer, subject, member_id, created_at, last_seen_at)
       SELECT ?1, ?2, member_id, ?3, ?3 FROM review_members WHERE email = ?4 ON CONFLICT DO NOTHING`,
    ).bind(who.issuer, who.subject, now, email),
    env.DB.prepare("SELECT member_id FROM review_member_logins WHERE issuer = ?1 AND subject = ?2").bind(who.issuer, who.subject),
  ]);
  const id = (linked.results?.[0] as { member_id?: string } | undefined)?.member_id;
  if (!id) throw new Error("member link failed");
  return id;
}

// Each live review's case status and final status (the payload's `verdict`, the one the team reports).
const LIVE_REVIEWS = "SELECT hgab_id, status, updated_at, json_extract(payload, '$.verdict') AS verdict FROM review_cases WHERE kind = 'review' AND withdrawn_at IS NULL";
type StatusRow = { hgab_id: string; status: ReviewStatus; updated_at: string; verdict: string | null };

/** One project's entry in the status list, after a change. */
const LIVE_AUTO = "SELECT hgab_id, score, method, updated_at FROM review_auto WHERE withdrawn_at IS NULL";
type AutoRow = { hgab_id: string; score: number; method: string; updated_at: string };
/**
 * The automatic reviews (review_auto, from sync:hgab-auto-reviews). None when the table isn't there yet (the schema
 * not applied to this D1), so the status list keeps working without them.
 */
async function autoReviews(env: ReviewEnv, hgabId?: string): Promise<AutoRow[]> {
  try {
    const q = hgabId ? env.DB.prepare(`${LIVE_AUTO} AND hgab_id = ?1`).bind(hgabId) : env.DB.prepare(LIVE_AUTO);
    return (await q.all<AutoRow>()).results ?? [];
  } catch {
    return [];
  }
}

async function projectStatus(env: ReviewEnv, hgabId: string) {
  const [{ results }, auto] = await Promise.all([env.DB.prepare(`${LIVE_REVIEWS} AND hgab_id = ?1`).bind(hgabId).all<StatusRow>(), autoReviews(env, hgabId)]);
  return withAutoReviews(buildStatusIndex(results ?? []), auto)[hgabId] ?? null;
}

async function statusList(env: ReviewEnv) {
  const [{ results }, auto] = await Promise.all([env.DB.prepare(LIVE_REVIEWS).all<StatusRow>(), autoReviews(env)]);
  const data = withAutoReviews(buildStatusIndex(results ?? []), auto);
  return reply({ meta: { generated_at: new Date().toISOString(), reviews: results?.length ?? 0, auto: auto.length, projects: Object.keys(data).length }, data });
}

/** The member (their id and the name they last gave) and their reviews, newest first. */
async function mine(env: ReviewEnv, memberId: string) {
  const [member, cases] = await env.DB.batch([
    env.DB.prepare("SELECT member_id, display_name FROM review_members WHERE member_id = ?1").bind(memberId),
    env.DB.prepare("SELECT payload FROM review_cases WHERE member_id = ?1 AND withdrawn_at IS NULL ORDER BY updated_at DESC").bind(memberId),
  ]);
  const rows = (cases.results ?? []) as { payload: string }[];
  // As today's form reads them (no questions before they existed; the earlier final status on today's scale).
  return reply({ meta: { reviews: rows.length }, member: member.results?.[0], data: rows.map((r) => upgradeCaseReview(JSON.parse(r.payload) as CaseReview)) });
}

/** One row of the report's query: a live review (no member names: the report is public). */
export interface ReportRow { case_id: string; hgab_id: string; member_id: string; status: ReviewStatus; rev: number; created_at: string; updated_at: string; payload: string }
/**
 * Rows per D1 read for the report. D1 refuses a result over 50 MB, and on 2026-12-06 the live reviews were 7,459 rows
 * and 59 MB of payload in one query, so the report stopped loading. Payloads run about 8 KB (the largest 21 KB): 500
 * rows is about 4 MB, well under the limit.
 */
export const REPORT_PAGE_ROWS = 500;
const REPORT_SELECT = `SELECT c.case_id, c.hgab_id, c.member_id, c.status, c.rev, c.created_at, c.updated_at, c.payload
       FROM review_cases c
       WHERE c.kind = 'review' AND c.withdrawn_at IS NULL`;
/** The members with a live review, by when they signed up: Member 1 first. Numbers stay as members join. */
const REPORT_MEMBERS = `SELECT m.member_id FROM review_members m
       WHERE EXISTS (SELECT 1 FROM review_cases c WHERE c.member_id = m.member_id AND c.kind = 'review' AND c.withdrawn_at IS NULL)
       ORDER BY m.created_at, m.member_id`;
/** Where the next page starts: after the last row read, newest first (updated_at, then case_id to break ties). */
export type ReportCursor = { updated_at: string; case_id: string } | null;

/**
 * Every live review, a page at a time (keyset paging on updated_at, case_id; never OFFSET, which rescans). A review
 * saved while the pages are read can move to the front and be missed, or show twice; the twice is dropped here, and
 * Refresh picks up the missed one.
 */
export async function* reportRows<R extends { case_id: string; updated_at: string }>(
  page: (after: ReportCursor, limit: number) => Promise<R[]>, limit = REPORT_PAGE_ROWS,
): AsyncGenerator<R> {
  const seen = new Set<string>();
  let after: ReportCursor = null;
  for (;;) {
    const rows = await page(after, limit);
    for (const r of rows) {
      if (seen.has(r.case_id)) continue;
      seen.add(r.case_id);
      yield r;
    }
    if (rows.length < limit) return;
    const last = rows[rows.length - 1];
    after = { updated_at: last.updated_at, case_id: last.case_id };
  }
}
const reportPage = <R,>(env: ReviewEnv, select: string) => async (after: ReportCursor, limit: number) => {
  const q = after
    ? env.DB.prepare(`${select} AND (c.updated_at < ?1 OR (c.updated_at = ?1 AND c.case_id < ?2)) ORDER BY c.updated_at DESC, c.case_id DESC LIMIT ?3`)
      .bind(after.updated_at, after.case_id, limit)
    : env.DB.prepare(`${select} ORDER BY c.updated_at DESC, c.case_id DESC LIMIT ?1`).bind(limit);
  return (await q.all<R>()).results ?? [];
};
/** The members' numbers: Member 1 signed up first (REPORT_MEMBERS). */
async function memberNumbers(env: ReviewEnv): Promise<Map<string, number>> {
  const { results } = await env.DB.prepare(REPORT_MEMBERS).all<{ member_id: string }>();
  return new Map((results ?? []).map((m, i) => [m.member_id, i + 1]));
}
/** A member's number; one who first saves while the pages are read gets the next. */
function memberNumber(memberNo: Map<string, number>, memberId: string): number {
  let no = memberNo.get(memberId);
  if (no == null) { no = memberNo.size + 1; memberNo.set(memberId, no); }
  return no;
}
/**
 * A review as the public report gets it: the member as "member-N" (N from `memberNo`), and the review's reviewer
 * without the name the member gave or their id.
 */
export function reportCase(r: ReportRow, memberNo: Map<string, number>): ReportCase {
  const no = memberNumber(memberNo, r.member_id);
  const review = upgradeCaseReview(JSON.parse(r.payload) as CaseReview);
  const member = `member-${no}`;
  return {
    hgab_id: r.hgab_id, member_id: member, member_no: no, status: r.status, revisions: r.rev, created_at: r.created_at, updated_at: r.updated_at,
    review: { ...review, reviewer: { reviewer_id: member, display_name: "", task_id: review.reviewer?.task_id ?? "" } },
  };
}

/**
 * Every member's live reviews, for the report. Open to anyone, with no sign-in (Jason, 2026-11-17), and public since
 * 2026-12-29 (Jason: "We're making this page public now"; members hidden: "Hide names"): members are numbered, never
 * named, and no member id, name or email leaves here.
 *
 * Read in pages (REPORT_PAGE_ROWS) and streamed out as they come, so neither D1's 50 MB result limit nor the Worker's
 * memory holds them all at once. The body is the same JSON as before ({ data, auto, meta }), with meta last, since it
 * counts what was sent. The first page and the automatic reviews are read before the response starts, so a missing
 * table or a failed read still answers with its status; a failure later cuts the body short, and the page says it
 * couldn't read the reviews.
 */
async function report(env: ReviewEnv) {
  const generatedAt = new Date().toISOString();
  const rows = reportRows(reportPage<ReportRow>(env, REPORT_SELECT));
  const [first, auto, memberNo] = await Promise.all([rows.next(), autoReviews(env), memberNumbers(env)]);
  const autoRows: ReportAuto[] = auto.map((a) => ({ hgab_id: a.hgab_id, score: a.score, method: a.method }));
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const out = writable.getWriter();
  const enc = new TextEncoder();
  void (async () => {
    try {
      const seen = new Set<string>();
      let n = 0;
      await out.write(enc.encode('{"data":['));
      for (let r = first; !r.done; r = await rows.next()) {
        seen.add(r.value.member_id);
        await out.write(enc.encode(`${n++ ? "," : ""}${JSON.stringify(reportCase(r.value, memberNo))}`));
      }
      const meta = { generated_at: generatedAt, reviews: n, members: seen.size, auto: autoRows.length };
      await out.write(enc.encode(`],"auto":${JSON.stringify(autoRows)},"meta":${JSON.stringify(meta)}}`));
      await out.close();
    } catch (e) {
      await out.abort(e);
    }
  })();
  return new Response(readable, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}

/**
 * The summary's query (2026-12-29): each live review's statuses and answers, read out of the payload by D1 itself, so
 * the members' writing (about 60 MB) never leaves the database. Touched as the form counts it (questionTouched,
 * flagCheckTouched; whitespace here is spaces, tabs and line breaks). Checked against liteCase on every live review
 * (7,815 on 2026-12-29, no difference); it takes D1 under a second, where the full reviews take about 25.
 */
const WS = "char(32, 9, 10, 13)";
const said = (path: string, v = "q") => `length(trim(coalesce(json_extract(${v}.value, '${path}'), ''), ${WS})) > 0`;
export const REPORT_SUMMARY_SELECT = `SELECT c.case_id, c.hgab_id, c.member_id, c.status, c.rev, c.created_at, c.updated_at,
         json_extract(c.payload, '$.verdict') AS verdict,
         length(trim(coalesce(json_extract(c.payload, '$.notes'), ''), ${WS})) > 0 AS notes,
         (SELECT json_group_array(json_array(json_extract(q.value, '$.question_id'), json_extract(q.value, '$.rating'), ${said("$.remark")}))
            FROM json_each(c.payload, '$.questions') q
            WHERE json_extract(q.value, '$.rating') IS NOT NULL OR ${said("$.remark")}) AS answers,
         (SELECT json_group_array(json_array(json_extract(f.value, '$.flag_id'), json_extract(f.value, '$.human_outcome')))
            FROM json_each(c.payload, '$.flags') f
            WHERE json_extract(f.value, '$.applicability') <> 'not_assessed' OR json_extract(f.value, '$.human_outcome') <> 'not_reviewed'
              OR ${said("$.observed_discrepancy", "f")} OR json_array_length(f.value, '$.evidence') > 0) AS checks
       FROM review_cases c
       WHERE c.kind = 'review' AND c.withdrawn_at IS NULL`;
export interface SummaryRow {
  case_id: string; hgab_id: string; member_id: string; status: ReviewStatus; rev: number; created_at: string; updated_at: string;
  verdict: unknown; notes: number; answers: string | null; checks: string | null;
}
/** Light rows are about 700 bytes: 2,000 a page. */
const SUMMARY_PAGE_ROWS = 2000;
const rating = (v: unknown): Rating | null => ((RATINGS as readonly unknown[]).includes(v) ? (v as Rating) : null);
/** A summary row as the report gets it: numbered like reportCase, the final status on today's scale (upgradeCaseReview). */
export function summaryCase(r: SummaryRow, memberNo: Map<string, number>): ReportCaseLite {
  const no = memberNumber(memberNo, r.member_id);
  const answers = (JSON.parse(r.answers || "[]") as [unknown, unknown, unknown][]).map(([id, v, remark]): LiteAnswer => [String(id), rating(v), !!remark]);
  const checks = (JSON.parse(r.checks || "[]") as [unknown, unknown][]).map(([id, outcome]): LiteCheck => [String(id), String(outcome)]);
  return {
    hgab_id: r.hgab_id, member_id: `member-${no}`, member_no: no, status: r.status, revisions: r.rev, created_at: r.created_at, updated_at: r.updated_at,
    verdict: readVerdict(r.verdict), notes: !!r.notes, answers, checks,
  };
}
/** How long the edge keeps the summary: a minute, so many readers at once don't queue on D1 ahead of members' saves. */
const SUMMARY_TTL = 60;
async function summary(env: ReviewEnv, url: URL) {
  const key = new Request(`${url.origin}${REVIEWS_API}/report/summary`);
  const cache = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches?.default;
  const hit = await cache?.match(key);
  if (hit) return hit;
  const generatedAt = new Date().toISOString();
  const [memberNo, auto] = await Promise.all([memberNumbers(env), autoReviews(env)]);
  const data: ReportCaseLite[] = [];
  for await (const r of reportRows(reportPage<SummaryRow>(env, REPORT_SUMMARY_SELECT), SUMMARY_PAGE_ROWS)) data.push(summaryCase(r, memberNo));
  const body: ReportSummary = {
    meta: { generated_at: generatedAt, reviews: data.length, members: new Set(data.map((c) => c.member_id)).size, auto: auto.length },
    data, auto: auto.map((a) => ({ hgab_id: a.hgab_id, score: a.score, method: a.method })),
  };
  const res = Response.json(body, { headers: { "Cache-Control": `public, max-age=${SUMMARY_TTL}` } });
  await cache?.put(key, res.clone()).catch(() => undefined);
  return res;
}

/** One project's live reviews in full, for its page in the report: numbered as in the summary, no names. */
async function reportProject(env: ReviewEnv, hgabId: string) {
  const [memberNo, { results }] = await Promise.all([
    memberNumbers(env),
    env.DB.prepare(`${REPORT_SELECT} AND c.hgab_id = ?1 ORDER BY c.updated_at DESC, c.case_id DESC`).bind(hgabId).all<ReportRow>(),
  ]);
  return reply({ meta: { generated_at: new Date().toISOString() }, data: (results ?? []).map((r) => reportCase(r, memberNo)) });
}

interface CaseRow { case_id: string; hgab_id: string; member_id: string; kind: string; rev: number; withdrawn_at: string | null }

async function send(request: Request, env: ReviewEnv, memberId: string, now: string) {
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, "too_large", "This review is too large to send.");
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return fail(400, "invalid_json", "The review is not valid JSON."); }
  const { review, problems } = readCaseReview(raw);
  if (!review) return fail(400, "invalid_review", "The review could not be read.", { problems });
  if (review.kind !== "review") return fail(403, "verification_closed", "Verifying other members’ reviews is not open yet.");
  if (TEAM_STAGES.has(review.case_stage)) return fail(403, "team_stage", "Only the team sets this case stage.");
  const errors = validateCaseReview(review).filter((i) => i.level === "error");
  if (review.case_stage === READY_STAGE && errors.length) {
    return fail(422, "not_ready", "Fix these before sending the case for independent review.", { issues: errors });
  }

  const hgabId = review.project.hgab_id;
  const byId = await env.DB.prepare("SELECT case_id, hgab_id, member_id, kind, rev, withdrawn_at FROM review_cases WHERE case_id = ?1")
    .bind(review.case_id).first<CaseRow>();
  if (byId && byId.member_id !== memberId) return fail(403, "not_yours", "This review belongs to another member.");
  if (byId && (byId.hgab_id !== hgabId || byId.kind !== review.kind)) return fail(409, "other_project", "This review is for another project.");
  // The member's case for this project, from whichever window or device started it: it keeps its first case id.
  const current = byId ?? await env.DB.prepare(
    "SELECT case_id, hgab_id, member_id, kind, rev, withdrawn_at FROM review_cases WHERE hgab_id = ?1 AND member_id = ?2 AND kind = ?3",
  ).bind(hgabId, memberId, review.kind).first<CaseRow>();

  const caseId = current?.case_id ?? review.case_id;
  const rev = (current?.rev ?? 0) + 1;
  const action = !current ? "create" : current.withdrawn_at ? "restore" : "update";
  const stored: CaseReview = {
    ...review, case_id: caseId, revision: rev, reviewer: { ...review.reviewer, reviewer_id: memberId }, submitted_at: now,
  };
  const status = reviewStatusFromStage(review.case_stage);
  // Answered questions, and checks answered before the questions.
  const outcomes = review.questions.filter((q) => q.rating != null).length + review.flags.filter((f) => f.human_outcome !== "not_reviewed").length;
  const payload = JSON.stringify(stored);
  const write = current
    // Only from the revision we read: if another window saved in between, the revision insert below collides and
    // the whole batch rolls back.
    ? env.DB.prepare(
      `UPDATE review_cases SET status = ?3, case_stage = ?4, risk_priority = ?5, outcomes = ?6, registry_sha256 = ?7,
         rev = ?8, payload = ?9, updated_at = ?10, withdrawn_at = NULL
       WHERE case_id = ?1 AND rev = ?2`,
    ).bind(caseId, current.rev, status, review.case_stage, review.risk_priority, outcomes, review.registry.sha256, rev, payload, now)
    : env.DB.prepare(
      `INSERT INTO review_cases (case_id, hgab_id, member_id, kind, verifies_case_id, status, case_stage, risk_priority, outcomes,
         registry_sha256, rev, payload, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 1, ?11, ?12, ?12)`,
    ).bind(caseId, hgabId, memberId, review.kind, review.verifies_case_id, status, review.case_stage, review.risk_priority, outcomes,
      review.registry.sha256, payload, now);
  try {
    await env.DB.batch([
      env.DB.prepare("UPDATE review_members SET display_name = ?2 WHERE member_id = ?1").bind(memberId, review.reviewer.display_name),
      write,
      env.DB.prepare(
        `INSERT INTO review_case_revisions (case_id, rev, member_id, action, status, case_stage, payload, saved_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
      ).bind(caseId, rev, memberId, action, status, review.case_stage, payload, now),
    ]);
  } catch (e) {
    if (conflict(e)) return fail(409, "changed", "Your review was saved from another window at the same moment. Reload it and try again.");
    throw e;
  }
  return reply({ data: stored, project: await projectStatus(env, hgabId), warnings: errors.length });
}

async function withdraw(env: ReviewEnv, memberId: string, caseId: string, now: string) {
  const row = await env.DB.prepare(
    "SELECT hgab_id, rev, status, case_stage, payload FROM review_cases WHERE case_id = ?1 AND member_id = ?2 AND withdrawn_at IS NULL",
  ).bind(caseId, memberId).first<{ hgab_id: string; rev: number; status: string; case_stage: string; payload: string }>();
  if (!row) return fail(404, "not_found", "You have no review with this id.");
  try {
    await env.DB.batch([
      env.DB.prepare("UPDATE review_cases SET withdrawn_at = ?3, updated_at = ?3, rev = ?2 + 1 WHERE case_id = ?1 AND rev = ?2")
        .bind(caseId, row.rev, now),
      env.DB.prepare(
        `INSERT INTO review_case_revisions (case_id, rev, member_id, action, status, case_stage, payload, saved_at)
         VALUES (?1, ?2, ?3, 'withdraw', ?4, ?5, ?6, ?7)`,
      ).bind(caseId, row.rev + 1, memberId, row.status, row.case_stage, row.payload, now),
    ]);
  } catch (e) {
    if (conflict(e)) return fail(409, "changed", "Your review changed in another window. Reload it and try again.");
    throw e;
  }
  return reply({ data: { case_id: caseId, hgab_id: row.hgab_id }, project: await projectStatus(env, row.hgab_id) });
}

export async function handleReviews(request: Request, env: ReviewEnv, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;
  try {
    if (path === `${REVIEWS_API}/status` && method === "GET") return env.CLERK_SECRET_KEY ? await statusList(env) : closed();
    if (path === `${REVIEWS_API}/report` && method === "GET") return env.CLERK_SECRET_KEY ? await report(env) : closed();
    if (path === `${REVIEWS_API}/report/summary` && method === "GET") return env.CLERK_SECRET_KEY ? await summary(env, url) : closed();
    const projectMatch = new RegExp(`^${REVIEWS_API}/report/project/(HB[0-9A-Za-z-]{4,60})$`).exec(path);
    if (projectMatch && method === "GET") return env.CLERK_SECRET_KEY ? await reportProject(env, projectMatch[1]) : closed();
    const caseMatch = new RegExp(`^${REVIEWS_API}/([A-Za-z0-9_-]{8,64})$`).exec(path);
    const route = path === `${REVIEWS_API}/mine` && method === "GET" ? "mine"
      : path === REVIEWS_API && method === "POST" ? "send"
        : caseMatch && method === "DELETE" ? "withdraw" : null;
    if (!route) return fail(404, "not_found", "No such reviews route.");
    const who = await login(request, env, url);
    if (who instanceof Response) return who;
    const now = new Date().toISOString();
    const memberId = await memberFor(env, who, now);
    if (memberId instanceof Response) return memberId;
    if (route === "mine") return await mine(env, memberId);
    if (route === "send") return await send(request, env, memberId, now);
    return await withdraw(env, memberId, caseMatch![1], now);
  } catch (e) {
    if (missingTable(e)) return closed();
    return fail(500, "failed", message(e));
  }
}
