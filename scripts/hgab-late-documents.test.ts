/**
 * The late documents (src/lib/hgab-late-documents.ts): how review.json carries them, where the reviewer files them, and
 * the report's helpers. The build's own reconciliation (rows per list, projects, files) is in verify:hgab.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { FROM_LATE, FROM_PROPOSAL, FROM_SENATE, LINK_METHODS, type ReviewIndex, type ReviewIndexRow } from "../src/lib/hgab-documents";
import {
  LATE_FILES_PREFIX, LATE_IN_REVIEWER_AT, LATE_LISTS, LATE_MATCHES, LATE_MATCH_LABEL, LATE_REPORT_CHANGES, lateFileKey, lateFileUrl, latePlace, reviewedWithoutLate,
} from "../src/lib/hgab-late-documents";
import { LINK_LABEL, REVIEW_DATA_CHANGES, SOURCE_LABEL, decodeIndex, sourceGroup } from "../src/lib/hgab-review";
import { DOC_FROM_NOTE } from "../src/lib/hgab-review-report";
import { LATE_ROW_COUNTS, LATE_VARIANTS_READ } from "./hgab-late-documents/late";

test("amendment documents count with the House bill's Senate copies in the source groups", () => {
  assert.equal(sourceGroup(FROM_LATE), "senate");
  assert.equal(sourceGroup(FROM_LATE | FROM_SENATE), "senate");
  assert.equal(sourceGroup(FROM_LATE | FROM_PROPOSAL), "both");
  assert.equal(sourceGroup(FROM_PROPOSAL), "nep");
  assert.equal(sourceGroup(0), "none");
});

test("review.json rows: the late documents' mask and files add to the House bill's, and stand apart", () => {
  const row = (extra: number[]): ReviewIndexRow => ["HB10858-3-0298-003490", "house-reading:1", "x", 0, 0, 0, 1, [], 0b11111, 9, FROM_SENATE | FROM_LATE, 0b00011, 0, 4, 0, ...extra] as ReviewIndexRow;
  const ix = { flags: [], offices: [{ name: "Central Office", districts: [], tier: null }], regions: ["NCR"], programs: ["Flood"], rows: [row([0b11100, 5]), row([])] } as unknown as ReviewIndex;
  const [withLate, older] = decodeIndex(ix);
  assert.deepEqual(withLate.bySource, { senate: { docs: 0b11111, files: 9 }, nep: { docs: 0, files: 0 }, copies: { docs: 0b00011, files: 4 }, late: { docs: 0b11100, files: 5 }, portal: { docs: 0, files: 0 } });
  assert.deepEqual(older.bySource?.late, { docs: 0, files: 0 }, "a review.json built before the late documents reads none");
  assert.equal(withLate.source, "senate");
});

test("the reviewer names the files without saying they came late; only the report does", () => {
  assert.ok((LINK_METHODS as readonly string[]).includes("late"));
  for (const words of [SOURCE_LABEL.late, LINK_LABEL.late, ...REVIEW_DATA_CHANGES.map((c) => c.text)]) assert.doesNotMatch(words, /\blate\b/i, words);
  assert.match(DOC_FROM_NOTE.senate, /came late/);
  assert.match(LATE_REPORT_CHANGES[0].text, /reached the team on December 4, 2026/);
});

test("keys and addresses of the published files", () => {
  const key = lateFileKey("oo2", "downloads/folder-1GbG/2027DPWH-Proposal-New 2026-0609_POW.pdf");
  assert.equal(key, `${LATE_FILES_PREFIX}oo2/folder-1GbG/2027DPWH-Proposal-New 2026-0609_POW.pdf`);
  assert.equal(lateFileUrl(key), "https://budget-assets.bettergov.ph/hgab/2027/dpwh/late-documents/oo2/folder-1GbG/2027DPWH-Proposal-New%202026-0609_POW.pdf");
  assert.equal(lateFileUrl(`${LATE_FILES_PREFIX}oo2/f/Mayor's # 1.pdf`).endsWith("/Mayor's%20%23%201.pdf"), true);
});

test("lists, matches and the rows we read", () => {
  assert.deepEqual(LATE_LISTS.map((l) => l.key), Object.keys(LATE_ROW_COUNTS));
  for (const m of LATE_MATCHES) assert.ok(LATE_MATCH_LABEL[m]);
  for (const [k, v] of Object.entries(LATE_VARIANTS_READ)) {
    assert.match(k, /^(oo1|oo2|oo2a):[^:]+:\d+$/);
    assert.match(v.hgab_id, /^HB10858-3-\d{4}-\d{6}$/);
  }
  assert.equal(latePlace({ list: "oo2", sheet: "002-A", row: 4, item: null }), "OO2 · 002-A row 4");
  assert.equal(latePlace({ list: "lump_sum", sheet: null, row: null, item: "A.1" }), "Lump sum · item A.1");
});

test("a review saved before the files were in the reviewer was given without them", () => {
  assert.equal(reviewedWithoutLate("2026-11-22T10:21:41.622Z"), true);
  assert.equal(reviewedWithoutLate(new Date(Date.parse(LATE_IN_REVIEWER_AT) + 1000).toISOString()), false);
});

test("the Addtl Documents CSV: a line per row and project, every project with its links", { skip: !process.env.LATE_JSON && "set LATE_JSON to a built late.json" }, async () => {
  const { readFileSync } = await import("node:fs");
  const { LATE_CSV_COLUMNS, lateCsvRows } = await import("../src/lib/hgab-late-documents");
  const late = JSON.parse(readFileSync(process.env.LATE_JSON!, "utf8"));
  const rows = lateCsvRows(late, (id) => ({ title: `t ${id}`, region: "r", office: "o", amount: 1, projectId: `house-reading:${id}`, status: "s", reviews: [] }),
    { report: (id) => `R/${id}`, reviewer: (id) => `V/${id}`, page: (pid) => `P/${pid}` });
  const col = (name: string) => LATE_CSV_COLUMNS.indexOf(name as never);
  assert.ok(rows.every((r) => r.length === LATE_CSV_COLUMNS.length));
  const ids = new Set(rows.map((r) => r[col("House bill row")]).filter(Boolean));
  assert.equal(ids.size, late.totals.projects, "every project the update reaches is in the CSV");
  assert.ok(rows.filter((r) => r[col("House bill row")]).every((r) => r[col("Report page")] === `R/${r[col("House bill row")]}` && r[col("Project page (NEP and House bill)")].startsWith("P/")));
  // Every row of every list is there at least once.
  assert.equal(new Set(rows.map((r) => `${r[0]}|${r[1]}|${r[2]}|${r[3]}`)).size, late.totals.rows);
});

test("the Senate executive report keeps its own document labels: no amendments, no late", async () => {
  const { SENATE_REPORT_DOC_FROM_LABEL, SENATE_REPORT_DOC_FROM_NOTE } = await import("../src/lib/hgab-review-report");
  for (const t of [...Object.values(SENATE_REPORT_DOC_FROM_LABEL), ...Object.values(SENATE_REPORT_DOC_FROM_NOTE)]) assert.doesNotMatch(t, /amendment|\blate\b/i, t);
  assert.equal(SENATE_REPORT_DOC_FROM_LABEL.senate, "House bill (Senate copies)");
});
