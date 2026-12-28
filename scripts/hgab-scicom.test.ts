/**
 * npm run test:hgab-review — how SCICOM's flagged projects are tied to House bill lines (src/lib/hgab-scicom.ts).
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  SCICOM_FLAGS, SCICOM_LABEL, SCICOM_REVIEWS, SCICOM_SOURCE, normTitle, otherStretch, programless, scicomFlag, scicomKey, similarity, stations, tieScicom, withScicom,
  type ScicomEntry, type ScicomIndexEntry, type ScicomRow,
} from "../src/lib/hgab-scicom";
import { readScicom } from "./hgab-scicom/read-workbook";
import { FLAG_FAMILIES, type ReviewIndex, type ReviewIndexRow } from "../src/lib/hgab-documents";
import { PRESETS, stepFromParam, stepLabel, stepToParam } from "../src/lib/hgab-review";

const entry = (over: Partial<ScicomEntry>): ScicomEntry => ({
  sheet_row: 2, batch: 1, reason: "Duplicates", code: "2027DPWH-Proposal-99999", title: "", amount: 0, their_hgab_id: null, their_method: null, ...over,
});
const row = (hgab_id: string, title: string, amount: number, proposal_code: string | null = null): ScicomRow => ({ hgab_id, title, amount, proposal_code });

test("each reason has its own flag, and reasons match whatever their case", () => {
  assert.equal(new Set(SCICOM_FLAGS.map((f) => f.code)).size, SCICOM_FLAGS.length);
  for (const f of SCICOM_FLAGS) assert.match(f.code, /^scicom-/, "the scicom family is every code starting scicom-");
  assert.equal(scicomFlag("duplicates ")?.code, "scicom-duplicate");
  assert.equal(scicomFlag("Something new"), null, "a new reason stops the build instead of passing unflagged");
});

test("titles: accents, Brgy., coordinates and punctuation don't count", () => {
  assert.equal(normTitle("Brgy. Sto. Niño (14.5995, 120.9842), Parañaque"), "barangay santo nino paranaque");
  assert.equal(similarity("Drainage, Brgy. Looc", "drainage barangay looc"), 1);
  assert.ok(similarity("Flood control along Bato River", "Road widening in Davao") < 0.5);
});

test("stations: Sta., K, C and chainage marks, in order", () => {
  assert.deepEqual(stations("Sta. 0+025 – Sta. 0+350"), ["0+25", "0+350"]);
  assert.deepEqual(stations("K0002 + (-597) - K0003+875"), ["2+-597", "3+875"]);
  assert.deepEqual(stations("Flood wall (C0+350 to C0+700)"), ["0+350", "0+700"]);
  assert.deepEqual(stations("Drainage, Barangay Looc"), []);
});

test("another stretch: both ends differ; a stretch the House lengthened keeps one end", () => {
  assert.equal(otherStretch("Dike, Sta. 19+856 – 20+006", "Dike, Sta. 20+006 – 20+156"), true, "the next stretch along the river");
  assert.equal(otherStretch("Dike, Sta. 37+738 – 39+938", "Dike, Sta. 37+738 – 38+838"), false, "same start");
  assert.equal(otherStretch("Dike, Sta. 37+738 – 39+938", "Dike along the river"), false, "no stations on one side");
});

test("program headings the bill prints as headings are dropped", () => {
  assert.equal(
    programless("Sustainable Infrastructure Projects Alleviating Gaps (SIPAG) - Flood Mitigation Structures Protecting Public Infrastructures/Facilities - Construction of Sea Wall, Barangay Looc"),
    "Construction of Sea Wall, Barangay Looc",
  );
  assert.equal(programless("BIP - Construction of Drainage"), "Construction of Drainage");
  assert.equal(programless("Construction of Drainage"), "Construction of Drainage");
});

test("ties: by proposal code, by title and amount, by title; ambiguous and far titles stay untied", () => {
  const rows = [
    row("HB-1", "Construction of Flood Control Structure along Bato River, Barangay Bato", 50_000_000, "2027DPWH-Proposal-00001"),
    row("HB-2", "Construction of Drainage System, Barangay Looc, Mandaue City", 60_000_000),
    row("HB-3", "Construction of Revetment along Pasig River, Barangay Ugong", 70_000_000),
    row("HB-4", "Construction of Seawall, Barangay Taytay, Sta. 0+000 – 0+500", 30_000_000),
    row("HB-5", "Construction of Seawall, Barangay Taytay, Sta. 0+500 – 1+000", 30_000_000),
    row("HB-6", "Construction of Multi-Purpose Building, Barangay Kauswagan", 5_000_000),
  ];
  const { ties, untied } = tieScicom([
    entry({ code: "2027DPWH-Proposal-00001", title: "Construction of Flood Control along Bato River, Brgy. Bato", amount: 50_000_000 }),
    entry({ title: "Construction of Drainage System, Brgy. Looc, Mandaue City", amount: 60_000_000 }),
    entry({ title: "Construction of Revetment along Pasig River, Barangay Ugong", amount: 1 }),
    entry({ title: "Construction of Seawall, Barangay Taytay, Sta. 1+000 – 1+500", amount: 30_000_000 }),
    entry({ title: "Construction of Seawall, Barangay Taytay", amount: 30_000_000 }),
    entry({ title: "Rehabilitation of Pathways, Barangay Kauswagan", amount: 5_000_000 }),
  ], rows);
  assert.deepEqual(ties.map((t) => [t.hgab_id, t.how]), [["HB-1", "proposal_code"], ["HB-2", "title_amount"], ["HB-3", "title"]]);
  assert.deepEqual(untied.map((u) => u.note), [
    "no House bill title close to it",   // HB-4 and HB-5 are other stretches
    "two House bill lines as close",     // no stations: HB-4 or HB-5
    "no House bill title close enough",  // pathways is not a multi-purpose building
  ]);
});

test("a hand review wins over the scores, and a missing row stops the build", () => {
  const key = Object.keys(SCICOM_REVIEWS).find((k) => SCICOM_REVIEWS[k].hgab_id)!;
  const [code, reason] = key.split("|");
  const id = SCICOM_REVIEWS[key].hgab_id!;
  const { ties } = tieScicom([entry({ code, reason, title: "Anything", amount: 1 })], [row(id, "Something else", 2)]);
  assert.deepEqual(ties.map((t) => [t.hgab_id, t.how, t.note]), [[id, "reviewed", SCICOM_REVIEWS[key].note]]);
  assert.throws(() => tieScicom([entry({ code, reason })], []), /no row/);
});

test("hand reviews: real reasons, House bill row ids, and a reason written for each", () => {
  for (const [k, v] of Object.entries(SCICOM_REVIEWS)) {
    const [code, reason] = k.split("|");
    assert.ok(code && scicomFlag(reason), `${k}: a code and one of the workbook's reasons`);
    assert.equal(scicomKey({ code, reason }), k);
    if (v.hgab_id) assert.match(v.hgab_id, /^HB10858-3-\d{4}-\d{6}$/, k);
    assert.ok(v.note.length > 20, `${k}: says why`);
  }
});

const workbook = resolve("data/hgab/2027/documents/sources", SCICOM_SOURCE.dir, SCICOM_SOURCE.file);
test("the pinned workbook: every hand review is one of its entries", { skip: !existsSync(workbook) && "workbook not on disk" }, async () => {
  const entries = await readScicom(workbook);
  assert.ok(entries.length > 0);
  const keys = new Set(entries.map(scicomKey));
  for (const k of Object.keys(SCICOM_REVIEWS)) assert.ok(keys.has(k), `${k} is in the workbook`);
  for (const e of entries) assert.ok(scicomFlag(e.reason), `row ${e.sheet_row}: reason ${e.reason} has a flag`);
});

test("the report's project list: SCICOM's flags added to a copy, the public one untouched", () => {
  assert.equal(FLAG_FAMILIES.find((f) => f.re.test("scicom-duplicate"))?.label, SCICOM_LABEL);
  const r = (id: string, flags: number[]): ReviewIndexRow => [id, id, `title ${id}`, 0, 0, 0, 1, flags, 0, 0];
  const ix = { flags: [{ code: "missing-pow", label: "Missing POW", family: "documents", n: 1 }], rows: [r("A", [0]), r("B", []), r("C", [])] } as unknown as ReviewIndex;
  const before = JSON.stringify(ix);
  const at = (x: Partial<ScicomIndexEntry>) => ({ ...entry({}), flag: "scicom-duplicate", hgab_id: null, how: null, similarity: 1, note: null, ...x }) as ScicomIndexEntry;
  const R = withScicom(ix, { entries: [at({ hgab_id: "A" }), at({ hgab_id: "A", flag: "scicom-zero-population" }), at({ hgab_id: "A" }), at({ hgab_id: "C" }), at({})] });
  assert.equal(JSON.stringify(ix), before, "the given index is left as it is");
  assert.deepEqual(R.flags.slice(1).map((f) => [f.code, f.n, f.family, f.source]), SCICOM_FLAGS.map((f) => [f.code, { "scicom-duplicate": 2, "scicom-zero-population": 1 }[f.code as string] ?? 0, "scicom", "scicom"]));
  const idx = (code: string) => R.flags.findIndex((f) => f.code === code);
  assert.deepEqual(R.rows.map((x) => x[7]), [[0, idx("scicom-duplicate"), idx("scicom-zero-population")], [], [idx("scicom-duplicate")]]);
  assert.equal(R.rows[1], ix.rows[1], "rows without SCICOM entries are the same objects");
  assert.equal(withScicom(R, { entries: [at({ hgab_id: "B" })] }), R, "never added twice");
});

test("the reviewer: a link step and a preset for any of SCICOM's flags", () => {
  assert.equal(stepToParam({ kind: "scicom" }), "scicom:yes");
  assert.deepEqual(stepFromParam("scicom:yes"), { kind: "scicom" });
  assert.equal(stepFromParam("scicom:no"), null);
  assert.equal(stepLabel({ kind: "scicom" }, []), SCICOM_LABEL);
  assert.deepEqual(PRESETS.find((p) => p.key === "scicom")?.steps, [{ kind: "scicom" }]);
});
