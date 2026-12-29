/**
 * npm run test:hgab-review — the team's review report (src/lib/hgab-review-report.ts): how reviews become projects,
 * tallies and CSV rows.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyFlagCheck, emptyQuestionAnswer, newCaseReview, type CaseReview, type Verdict } from "../src/lib/hgab-redflags-team";
import { decodeIndex, stepTest, type ReviewProject } from "../src/lib/hgab-review";
import { uncoveredId, type ReviewIndex } from "../src/lib/hgab-documents";
import type { ReviewIndexFlag } from "../src/lib/hgab-documents";
import {
  REPORT_ANSWER_COLUMNS, REPORT_PAGES, REPORT_REVIEW_COLUMNS, answerLines, answerRows, checkTallies, docLevel, docTallies, docTally, docsFrom,
  flagPath, flagTallies, fullLookup, groupCounts, groupIndex, liteCase, memberNames, projectPath, questionTallies, reportPath, reportProjects,
  reviewRows, stamp, statusTallies, type ReportCase,
} from "../src/lib/hgab-review-report";

const project = (hgabId: string, amount: number) => ({
  hgab_id: hgabId, project_id: "house-reading:1", budget_source_version: "v", title: `Project ${hgabId}`, office: "Cavite 1st District Engineering Office",
  region: "Region IV-A", amount_php: amount, categories: [], detector_rule_ids: [],
});
function review(hgabId: string, member: string, verdict: Verdict | null, at: string, extra: (r: CaseReview) => void = () => {}): ReportCase {
  const r = newCaseReview({ caseId: `${hgabId}-${member}`, reviewer: { reviewer_id: member, display_name: "", task_id: "" }, project: project(hgabId, 1_000_000), dataBuiltAt: "d", now: at });
  r.verdict = verdict;
  extra(r);
  return { hgab_id: hgabId, member_id: member, member_no: 0, status: "in_progress", revisions: 2, created_at: at, updated_at: at, review: r };
}
const listed = (hgabId: string, insertion: boolean, region = "Region IV-A"): ReviewProject => ({
  hgabId, seq: 1, page: 1, projectId: "house-reading:1", title: `Listed ${hgabId}`, region, program: "BIP", amount: 5_000_000, flags: [0, 1], docs: 0b111, files: 3,
  source: "senate", insertion, auto: null, office: { name: "Cavite 1st District Engineering Office", districts: ["Cavite, 1st District"], tier: "A" } as ReviewProject["office"],
});

const A = "HB10858-3-0001-000001", B = "HB10858-3-0002-000002", C = "HB10858-3-0003-000003";
const cases: ReportCase[] = [
  review(A, "m1", "satisfactory", "2026-11-15T00:00:00Z"),
  review(A, "m2", "needs_immediate_attention", "2026-11-16T00:00:00Z", (r) => {
    r.notes = "No POW for this line.";
    r.questions.push({ ...emptyQuestionAnswer("BW-16", [], "t"), rating: "needs_immediate_attention", remark: "Nothing on file" });
    r.questions.push({ ...emptyQuestionAnswer("BW-01", [], "t"), rating: "satisfactory" });
  }),
  review(B, "m1", null, "2026-11-14T00:00:00Z", (r) => {
    r.flags.push({ ...emptyFlagCheck("RF-024", [], "t"), human_outcome: "verified_concern", observed_discrepancy: "Not in the NEP." });
  }),
  review(C, "m3", "needs_attention", "2026-11-17T00:00:00Z", (r) => { r.reviewer.display_name = "Ana"; }),
];
/** The same reviews as the report's pages get them (the summary): statuses and answers, not what members wrote. */
const lite = cases.map(liteCase);
const full = fullLookup(cases);

test("members are numbered, never named: the Worker's number, else by their first review", () => {
  const names = memberNames(cases);
  assert.equal(names.get("m1"), "Member 1");
  assert.equal(names.get("m2"), "Member 2");
  assert.equal(names.get("m3"), "Member 3", "a name left in a review isn't shown");
  const numbered = memberNames([{ ...cases[0], member_id: "member-7", member_no: 7 }, { ...cases[1], member_id: "member-2", member_no: 2 }, { ...cases[2], member_id: "x", member_no: 0 }]);
  assert.deepEqual([...numbered.values()].sort(), ["Member 2", "Member 7", "Member 8"]);
});

test("a project counts under its most serious final status, joined to the project list", () => {
  const rows = reportProjects(lite, [listed(A, true), listed(B, false, "NCR")]);
  assert.deepEqual(rows.map((p) => [p.hgabId, p.group]), [[A, "needs_immediate_attention"], [C, "needs_attention"], [B, "none"]]);
  const a = rows[0];
  assert.equal(a.reviews[0].member_id, "m2", "most serious review first");
  assert.equal(a.title, `Listed ${A}`);
  assert.equal(a.amount, 5_000_000);
  assert.deepEqual(a.districts, ["Cavite, 1st District"]);
  assert.equal(a.docs, 3);
  assert.equal(rows[1].insertion, null, "not in the project list: only its row id");
  assert.equal(rows[1].title, C);
  assert.equal(rows[1].amount, 0);
});

test("question tallies, answer lines and CSV rows", () => {
  const qs = questionTallies(lite);
  const bw16 = qs.find((q) => q.id === "BW-16")!;
  assert.equal(bw16.answered, 1);
  assert.equal(bw16.ratings.needs_immediate_attention, 1);
  assert.deepEqual(bw16.urgentProjects, [A]);
  assert.equal(qs.length, 16);

  assert.equal(qs.find((q) => q.id === "BW-16")!.remarks, 1);
  assert.deepEqual(checkTallies(lite), [{ id: "RF-024", title: checkTallies(lite)[0].title, answered: 1, outcomes: [{ label: "Verified concern", count: 1 }], projects: [B] }]);

  const lines = answerLines(cases[1].review);
  assert.deepEqual(lines.map((l) => l.id), ["BW-16", "BW-01"], "most serious first");
  assert.equal(answerLines(cases[2].review)[0].older, true);

  const rows = reportProjects(lite, [listed(A, true)]);
  const names = memberNames(cases);
  const csv = reviewRows(rows, names, "https://budget.bettergov.ph", full);
  assert.equal(csv.length, 4);
  assert.ok(csv.every((r) => r.length === REPORT_REVIEW_COLUMNS.length));
  assert.equal(csv[0][REPORT_REVIEW_COLUMNS.indexOf("Final remarks")], "No POW for this line.");
  assert.equal(csv[0][REPORT_REVIEW_COLUMNS.indexOf("House insertion")], "Yes");
  assert.match(csv[0].at(-1)!, /\/hgab\/2027\/review\?p=HB10858-3-0001-000001$/);
  const answers = answerRows(rows, names, full);
  assert.ok(answers.every((r) => r.length === REPORT_ANSWER_COLUMNS.length));
  assert.deepEqual(answers.map((r) => r[5]), ["BW-16", "BW-01", "RF-024"]);
});

// --- The hand-over pages (2026-11-18): the automatic review counted, red flags and documents on every project ---------

const D = "HB10858-3-0004-000004", E = "HB10858-3-0005-000005";
const auto = (p: ReviewProject): ReviewProject => ({ ...p, docs: 0, files: 0, source: "none", auto: { rules: ["no-key-documents"], score: 100 } });

test("the automatic review counts in the report until a member reviews the project", () => {
  // A: members (immediate attention); B: auto-marked but reviewed by a member; D: auto only; E: neither.
  const all = [listed(A, true), auto(listed(B, false, "NCR")), auto(listed(D, true, "NCR")), listed(E, false)];
  assert.deepEqual(reportProjects(lite, all).map((p) => p.hgabId), [A, C, B], "without withAuto, members' reviews only");
  const rows = reportProjects(lite, all, true);
  assert.deepEqual(rows.map((p) => [p.hgabId, p.group]), [[A, "needs_immediate_attention"], [C, "needs_attention"], [D, "auto"], [B, "none"]]);
  assert.equal(rows.find((p) => p.hgabId === B)!.auto?.score, 100, "a member's review takes over, the automatic one is kept");
  assert.deepEqual(rows.find((p) => p.hgabId === D)!.reviews, []);

  const groups = groupIndex(all, rows);
  assert.deepEqual([A, B, D, E].map((h) => groups.get(h)), ["needs_immediate_attention", "none", "auto", "not_reviewed"]);
  const counts = groupCounts(all, (h) => groups.get(h)!);
  assert.equal(counts.auto.projects, 1);
  assert.equal(counts.not_reviewed.amount, 5_000_000);
  // Review-only CSVs leave the automatic ones out (no review to list).
  assert.equal(reviewRows(rows, memberNames(cases), "https://x", full).length, 4);
  // Tallies count every project, reviewed or not, and put attention (the automatic review's included) first.
  const byRegion = statusTallies(all, (h) => groups.get(h)!, (p) => [p.region, p.region]);
  assert.deepEqual(byRegion.map((t) => [t.key, t.projects, t.groups.needs_immediate_attention.projects, t.groups.auto.projects, t.groups.not_reviewed.projects]),
    [["Region IV-A", 2, 1, 0, 1], ["NCR", 2, 0, 1, 0]]);
  assert.equal(byRegion[0].amount, 10_000_000);
  // A region nobody has reviewed is still listed.
  const quiet = statusTallies([...all, listed("HB10858-3-0009-000009", false, "CAR")], (h) => groups.get(h) ?? "not_reviewed", (p) => [p.region, p.region]);
  assert.deepEqual(quiet.at(-1), { key: "CAR", label: "CAR", projects: 1, amount: 5_000_000, groups: { ...quiet.at(-1)!.groups } });
  assert.equal(quiet.at(-1)!.groups.not_reviewed.projects, 1);
});

test("red flags and documents on every project", () => {
  const flags = [
    { code: "missing-pow", label: "Missing POW", family: "documents", n: 2, computed: true, source: "bettergov" },
    { code: "potential-nep-insertion", label: "Potential NEP insertion", family: "nep", n: 1 },
  ] as ReviewIndexFlag[];
  const all = [{ ...listed(A, true), flags: [0, 1] }, { ...auto(listed(D, true)), flags: [0] }, { ...listed(E, false), flags: [], docs: 0b11111, files: 9 }];
  const groupOf = (h: string) => (h === D ? "auto" as const : "not_reviewed" as const);
  const t = flagTallies(flags, all, groupOf);
  assert.deepEqual(t.map((x) => [x.flag.code, x.projects, x.amount, x.groups.auto.projects]), [["missing-pow", 2, 10_000_000, 1], ["potential-nep-insertion", 1, 5_000_000, 0]]);

  assert.deepEqual(all.map(docLevel), ["partial", "none", "complete"]);
  const d = docTally(all);
  assert.deepEqual(d.levels, { complete: 1, partial: 1, none: 1, unchecked: 0 });
  assert.deepEqual(d.byType, [2, 2, 2, 1, 1]);
  assert.deepEqual(d.byCount, [1, 0, 0, 1, 0, 1]);
  assert.equal(d.files, 12);
  assert.equal(d.sources.none, 1);
  const byIns = docTallies(all, (p) => (p.insertion ? ["insertion", "House insertions"] : ["nep", "NEP only"]));
  assert.deepEqual(byIns.map((x) => [x.key, x.projects, x.levels.complete]), [["insertion", 2, 0], ["nep", 1, 1]], "fewest complete first");
});

test("the report's pages have their own addresses", () => {
  assert.equal(reportPath(), "/hgab/2027/review/report");
  assert.equal(reportPath("flags"), "/hgab/2027/review/report/flags");
  assert.equal(flagPath("missing-pow"), "/hgab/2027/review/report/flags/missing-pow");
  assert.equal(projectPath(A), `/hgab/2027/review/report/project/${A}`);
  assert.equal(new Set(REPORT_PAGES.map((p) => p.slug)).size, REPORT_PAGES.length);
});

test("documents are counted from the House bill (Senate copies), the NEP (DPWH Transparency), or either", () => {
  const bySource = (s: number, sf: number, p: number, pf: number) => ({ senate: { docs: s, files: sf }, nep: { docs: p, files: pf } });
  const all = [
    { ...listed(A, true), docs: 0b11111, files: 6, source: "senate" as const, bySource: bySource(0b11111, 6, 0, 0) },
    { ...listed(B, false), docs: 0b11011, files: 9, source: "both" as const, bySource: bySource(0b00001, 1, 0b11011, 8) },
    { ...listed(E, false), docs: 0b00011, files: 0, source: "none" as const, bySource: bySource(0, 0, 0b00011, 0) },
  ];
  assert.deepEqual(docsFrom(all[1], "senate"), { docs: 1, files: 1 });
  assert.deepEqual(docsFrom(all[1], "either"), { docs: 0b11011, files: 9 });
  assert.deepEqual(docsFrom({ docs: 3, files: 2 }, "nep"), { docs: 0, files: 0 }, "a review.json from before the split counts nothing by source");
  const senate = docTally(all, "all", "All", "senate"), nep = docTally(all, "all", "All", "nep"), either = docTally(all);
  assert.deepEqual([senate.files, nep.files, either.files], [7, 8, 15]);
  assert.deepEqual([senate.withFile, nep.withFile, either.withFile], [2, 1, 2]);
  assert.deepEqual(senate.levels, { complete: 1, partial: 1, none: 1, unchecked: 0 });
  assert.deepEqual(nep.levels, { complete: 1, partial: 1, none: 1, unchecked: 0 }, "listed key documents count without a file");
  assert.deepEqual(either.levels, { complete: 2, partial: 1, none: 0, unchecked: 0 });
  assert.deepEqual(senate.byType, [2, 1, 1, 1, 1]);
  assert.deepEqual(nep.byType, [2, 2, 0, 1, 1]);
  // The same counts as budget: every project here is ₱5M.
  assert.equal(either.amount, 15_000_000);
  assert.deepEqual([senate.amounts.withFile, nep.amounts.withFile, either.amounts.withFile], [10_000_000, 5_000_000, 10_000_000]);
  assert.deepEqual(senate.amounts.levels, { complete: 5_000_000, partial: 5_000_000, none: 5_000_000, unchecked: 0 });
  assert.deepEqual(nep.amounts.byType, [10_000_000, 10_000_000, 0, 5_000_000, 5_000_000]);
  assert.deepEqual(either.amounts.byCount, [0, 0, 5_000_000, 0, 5_000_000, 5_000_000]);
  assert.deepEqual(either.amounts.sources, { senate: 5_000_000, nep: 0, both: 5_000_000, none: 5_000_000 });
  assert.equal(docTallies(all, (p) => [p.region, p.region], "nep")[0].from, "nep");
});

test("each page's stamp: the date and time in Manila", () => {
  assert.equal(stamp("2026-11-18T14:54:00Z"), "November 18, 2026, 10:54 PM");
  assert.equal(stamp("2026-11-18T16:05:00Z"), "November 19, 2026, 12:05 AM", "Manila's date, not UTC's");
  assert.equal(stamp("not a date"), "");
});

test("House bill lines outside the research site's document check: in, with their documents not checked", () => {
  assert.equal(uncoveredId("house-reading:5", 941), "HB10858-3-0941-900005");
  assert.equal(uncoveredId("house-reading:120000", 941), null, "beyond the id range");
  assert.equal(uncoveredId("other:5", 941), null);
  const ix = {
    flags: [], offices: [{ name: "Central Office", districts: [], tier: null }], regions: ["National Capital Region"], programs: ["Bridge Program"],
    rows: [
      ["HB10858-3-0111-000001", "house-reading:9000", "Bridge A", 0, 0, 0, 1_000_000, [], 0, 0, 0, 0, 0, 0, 0],
      ["HB10858-3-0941-900005", "house-reading:5", "MMPBSIP PH-P272", 0, 0, 0, 792_964_000, [], 0, 0, 0, 0, 0, 0, 0],
    ],
    unchecked: { note: "", rows: ["HB10858-3-0941-900005"] },
  } as unknown as ReviewIndex;
  const [a, b] = decodeIndex(ix);
  assert.deepEqual([a.unchecked, b.unchecked], [false, true]);
  assert.deepEqual([docLevel(a), docLevel(b)], ["none", "unchecked"], "nothing found vs nothing looked for");
  const ctx = { flagIndex: new Map<string, number>(), statusOf: () => "not_started" as const };
  const keeps = (v: "none" | "incomplete" | "complete" | "unchecked") => [a, b].filter(stepTest({ kind: "docs", values: [v] }, ctx)).map((p) => p.title);
  assert.deepEqual(keeps("none"), ["Bridge A"]);
  assert.deepEqual(keeps("incomplete"), ["Bridge A"]);
  assert.deepEqual(keeps("unchecked"), ["MMPBSIP PH-P272"]);
  const t = docTally([a, b]);
  assert.deepEqual(t.levels, { complete: 0, partial: 0, none: 1, unchecked: 1 });
  assert.equal(t.amounts.levels.unchecked, 792_964_000);
  assert.deepEqual(t.byCount, [1, 0, 0, 0, 0, 0], "an unchecked project isn't counted as 0 of 5");
  assert.equal(t.sources.none, 1);
});

test("the report reads every live review in pages, newest first, each once", async () => {
  const { reportRows } = await import("../src/worker/hgab-reviews");
  type Row = import("../src/worker/hgab-reviews").ReportRow;
  // 1,203 reviews, many saved in the same millisecond (ties broken by case_id), as D1 would order them.
  const all: Row[] = Array.from({ length: 1203 }, (_, i) => ({
    case_id: `case-${String(i).padStart(5, "0")}`, hgab_id: "HB10858-3-0001-000001", member_id: `m${i % 7}`, status: "in_progress" as never, rev: 1,
    created_at: "2026-11-20T00:00:00.000Z", updated_at: `2026-11-${String(20 + (i % 3)).padStart(2, "0")}T00:00:00.000Z`, payload: "{}",
  })).sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.case_id.localeCompare(a.case_id));
  const calls: number[] = [];
  const page = async (after: { updated_at: string; case_id: string } | null, limit: number) => {
    const rest = after ? all.filter((r) => r.updated_at < after.updated_at || (r.updated_at === after.updated_at && r.case_id < after.case_id)) : all;
    calls.push(Math.min(limit, rest.length));
    return rest.slice(0, limit);
  };
  const got: Row[] = [];
  for await (const r of reportRows(page, 500)) got.push(r);
  assert.deepEqual(got.map((r) => r.case_id), all.map((r) => r.case_id));
  assert.deepEqual(calls, [500, 500, 203]);
  // An exact multiple of the page ends with one empty read; a row seen twice (saved again mid-read) is sent once.
  const twice = async (after: { updated_at: string; case_id: string } | null, limit: number) => (after ? [] : [all[0], all[0], all[1]].slice(0, limit));
  const out: string[] = [];
  for await (const r of reportRows(twice, 3)) out.push(r.case_id);
  assert.deepEqual(out, [all[0].case_id, all[1].case_id]);
});

test("the public report's reviews carry no member name or id", async () => {
  const { reportCase } = await import("../src/worker/hgab-reviews");
  const r = cases[2].review;
  const payload = JSON.stringify({ ...r, reviewer: { reviewer_id: "3f1c-uuid-of-the-member", display_name: "Ana Cruz", task_id: "" } });
  const row = { case_id: "c1", hgab_id: C, member_id: "3f1c-uuid-of-the-member", status: "in_progress" as never, rev: 1, created_at: "t", updated_at: "t", payload };
  const nos = new Map([["someone-else", 1], ["3f1c-uuid-of-the-member", 2]]);
  const c = reportCase(row, nos);
  assert.equal(c.member_id, "member-2");
  assert.equal(c.member_no, 2);
  const out = JSON.stringify(c);
  assert.ok(!out.includes("Ana") && !out.includes("3f1c-uuid"), "no name or member id in what the Worker sends");
  // A member who first saves while the pages are read gets the next number.
  assert.equal(reportCase({ ...row, member_id: "new-member" }, nos).member_no, 3);
});

// --- The light summary (2026-12-29): the pages' reviews without what members wrote --------------------------------------

test("the summary keeps statuses and answers, and leaves out what members wrote", () => {
  const a2 = liteCase(cases[1]);
  assert.equal(a2.verdict, "needs_immediate_attention");
  assert.equal(a2.notes, true);
  assert.deepEqual(a2.answers, [["BW-16", "needs_immediate_attention", true], ["BW-01", "satisfactory", false]]);
  assert.deepEqual(liteCase(cases[2]).checks, [["RF-024", "verified_concern"]]);
  const text = JSON.stringify(lite);
  for (const said of ["No POW", "Nothing on file", "Not in the NEP", "Ana"]) assert.ok(!text.includes(said), `no "${said}" in the summary`);
  // A review saved after the summary was read has no full one yet: the CSVs leave it out rather than guess.
  const rows = reportProjects([...lite, { ...lite[0], hgab_id: B, member_id: "late" }], [listed(A, true), listed(B, false)]);
  assert.equal(reviewRows(rows, memberNames(cases), "https://x", full).length, 4);
});

test("the Worker's summary query reads the same as liteCase, in SQLite", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { readFileSync } = await import("node:fs");
  const { REPORT_SUMMARY_SELECT, summaryCase } = await import("../src/worker/hgab-reviews");
  type Row = import("../src/worker/hgab-reviews").SummaryRow;
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("scripts/hgab-review/reviews-schema.sql", "utf8"));
  const extra = review(B, "m2", "satisfactory", "2026-11-18T00:00:00Z", (r) => {
    // Whitespace only is no remark; an older final status ("unsatisfactory") reads on today's scale.
    r.questions.push({ ...emptyQuestionAnswer("BW-02", [], "t"), remark: " \n\t " }, { ...emptyQuestionAnswer("BW-03", [], "t"), remark: "  Checked.  " });
    r.notes = "\n";
    (r as { verdict: unknown }).verdict = "unsatisfactory";
  });
  const all = [...cases, extra];
  const members = ["m1", "m2", "m3"];
  for (const [i, m] of members.entries()) {
    db.prepare("INSERT INTO review_members (member_id, email, created_at, last_seen_at) VALUES (?, ?, ?, ?)").run(m, `${m}@example.test`, `2026-11-0${i + 1}`, "x");
  }
  for (const c of all) {
    db.prepare(`INSERT INTO review_cases (case_id, hgab_id, member_id, kind, status, case_stage, risk_priority, outcomes, registry_sha256, rev, payload, created_at, updated_at)
      VALUES (?, ?, ?, 'review', ?, 'in_progress', 'not_prioritized', 0, 's', ?, ?, ?, ?)`).run(c.review.case_id, c.hgab_id, c.member_id, c.status, c.revisions, JSON.stringify(c.review), c.created_at, c.updated_at);
  }
  const rows = db.prepare(`${REPORT_SUMMARY_SELECT} ORDER BY c.updated_at DESC, c.case_id DESC`).all() as unknown as Row[];
  const nos = new Map(members.map((m, i) => [m, i + 1]));
  const got = rows.map((r) => summaryCase(r, new Map(nos)));
  const want = all.map((c) => {
    const l = liteCase({ ...c, review: { ...c.review, verdict: c.review.verdict === ("unsatisfactory" as never) ? "needs_attention" : c.review.verdict } });
    return { ...l, member_id: `member-${nos.get(c.member_id)}`, member_no: nos.get(c.member_id)! };
  }).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  assert.deepEqual(got, want);
  const x = got.find((c) => c.hgab_id === B && c.member_no === 2)!;
  assert.deepEqual(x.answers, [["BW-03", null, true]], "whitespace isn't a remark");
  assert.equal(x.notes, false);
  assert.equal(x.verdict, "needs_attention");
  assert.ok(!JSON.stringify(got).includes("example.test"));
});
