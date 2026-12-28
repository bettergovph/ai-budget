/**
 * npm run test:hgab-review — the House transparency portal and the bicam stage (src/lib/hgab-house-portal.ts,
 * scripts/hgab-house-portal/portal.ts): what changed for a project, the "bicam" column's words, the folder tie, and
 * review.json's bicam block as the pages read it.
 */
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { BICAM_CHANGES, bicamChange, bicamColumn, isPortalUrl, keyDelta } from "../src/lib/hgab-house-portal";
import { decodeIndex } from "../src/lib/hgab-review";
import type { ReviewIndex, ReviewIndexRow } from "../src/lib/hgab-documents";
import { readPortal, tiePortal } from "./hgab-house-portal/portal";

const s = (docs: number, files: number, auto = docs === 0 && files === 0) => ({ docs, files, auto });

test("what changed at the bicam stage", () => {
  assert.equal(bicamChange(s(0, 0), s(0b11111, 5)), "cleared");
  assert.equal(bicamChange(s(0b00001, 1), s(0, 0)), "flagged");
  assert.equal(bicamChange(s(0, 0), s(0, 0)), "still_flagged");
  assert.equal(bicamChange(s(0b00011, 3), s(0b00111, 4)), "key_added");
  assert.equal(bicamChange(s(0b00011, 3), s(0b00101, 4)), "key_lost", "losing a kind outweighs gaining one");
  assert.equal(bicamChange(s(0b00011, 3), s(0b00011, 6)), "more_files");
  assert.equal(bicamChange(s(0b00011, 6), s(0b00011, 3)), "fewer_files");
  assert.equal(bicamChange(s(0b00011, 3), s(0b00011, 3)), "unchanged");
  assert.deepEqual(keyDelta(s(0b00011, 3), s(0b11101, 6)), { gained: 3, lost: 1 });
});

test("the bicam column's words", () => {
  assert.equal(bicamColumn("cleared", "put_back"), "Red flag cleared");
  assert.equal(bicamColumn("unchanged", "stays_removed"), "No change · removed in the bicam");
  assert.equal(bicamColumn("key_added", null), "Key documents added");
  assert.ok(isPortalUrl("https://hgab-transparency-portal.congress.gov.ph/Redacted/NCR/x.pdf"));
  assert.ok(!isPortalUrl("https://budget-assets.bettergov.ph/hgab/2027/x.pdf"));
});

test("a portal folder goes to the House bill line with its title and amount, else its title, else our Senate tie", () => {
  const dir = mkdtempSync(join(tmpdir(), "portal-"));
  const doc = (code: string, name: string) => ({
    file_name: name, label: "POW", status: "downloaded", path: `/2027DPWH-HGAB-${code}/${name}`, portal_folder: "NCR/OO2",
    document_url: `https://hgab-transparency-portal.congress.gov.ph/Redacted/NCR/OO2/2027DPWH-HGAB-${code}/${name}`, size_bytes: 10, sha256: "x",
  });
  writeFileSync(join(dir, "i.json"), JSON.stringify([
    { code: "2027DPWH-HGAB-00001", title: "Road A, Barangay 1", amount_php: "5000000.00", region: "NCR", listing_page: 1, documents: [doc("00001", "a_POW.pdf")] },
    { code: "2027DPWH-HGAB-00002", title: "Road A, Barangay 1", amount_php: "9000000.00", region: "NCR", listing_page: 1, documents: [] },
    { code: "2027DPWH-HGAB-00003", title: "Bridge B", amount_php: "1.00", region: "NCR", listing_page: 1, documents: [] },
    { code: "2027DPWH-HGAB-00004", title: "Nothing like it", amount_php: "1.00", region: "NCR", listing_page: 1, documents: [{ ...doc("00004", "b.pdf"), status: "failed", path: null }] },
    { code: null, title: "No folder", amount_php: "1.00", region: null, listing_page: 2, documents: [] },
  ]));
  const read = readPortal(join(dir, "i.json"));
  assert.equal(read.folders.length, 4);
  assert.equal(read.without_code, 1);
  assert.equal(read.folders[3].docs.length, 0, "failed downloads aren't files");
  assert.equal(read.folders[3].failed, 1);
  const ours = [{ id: "h:1", title: "Road A,  Barangay 1", amount: 5_000_000 }, { id: "h:2", title: "Road A, Barangay 1", amount: 7_000_000 }, { id: "h:3", title: "Bridge B", amount: 2 }];
  const { ties, untied } = tiePortal(read.folders, ours, new Map([["00004", "h:9"]]));
  assert.deepEqual(ties.get("00001"), { code: "00001", projectId: "h:1", how: "title_amount" });
  assert.equal(ties.get("00002"), undefined, "two lines share the title: no title-only tie");
  assert.deepEqual(ties.get("00003"), { code: "00003", projectId: "h:3", how: "title" });
  assert.deepEqual(ties.get("00004"), { code: "00004", projectId: "h:9", how: "senate_tie" });
  assert.deepEqual(untied.map((f) => f.code), ["00002"]);
});

test("review.json's portal files and bicam block, as the pages read them", () => {
  const row = (extra: number[]): ReviewIndexRow => ["HB10858-3-0298-003490", "house-reading:1", "x", 0, 0, 0, 1, [], 0b11111, 9, 1 | 8, 0b00011, 0, 4, 0, 0, 0, ...extra] as ReviewIndexRow;
  const ix = {
    flags: [], offices: [{ name: "Central Office", districts: [], tier: null }], regions: ["NCR"], programs: ["Flood"], rows: [row([0b11100, 5])],
    bicam: { as_of: "2026-12-28", note: "", house_stage: { built_at: "", md5: "" }, bicam_source: { file: "", md5: "" }, changes: BICAM_CHANGES, moves: ["put_back"],
      rows: { "HB10858-3-0298-003490": [BICAM_CHANGES.indexOf("key_added"), 0b00011, 4, 0, 0, 1_000_000] } },
  } as unknown as ReviewIndex;
  const [p] = decodeIndex(ix);
  assert.deepEqual(p.bySource?.portal, { docs: 0b11100, files: 5 });
  assert.deepEqual(p.bySource?.senate, { docs: 0b11111, files: 9 }, "the House bill's documents include the portal's");
  assert.equal(p.source, "senate", "the portal's files are the House bill's");
  assert.deepEqual(p.bicam, { change: "key_added", before: { docs: 0b00011, files: 4, auto: false }, move: "put_back", bicamPhp: 1_000_000 });
});
