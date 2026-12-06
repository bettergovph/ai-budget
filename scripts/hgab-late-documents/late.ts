/**
 * The late documents (src/lib/hgab-late-documents.ts) for build-hgab-documents.ts: reads the pinned upstream snapshot
 * (sources/late/) and the upload manifest (sources/late/uploads.json, from upload-files.ts), ties every row of the four
 * lists to our House bill rows, and gives each project its published (redacted) files.
 *
 * Fails unless: every list has the rows its source has (OO1 12, OO2 70, OO2A 96, lump sum 11 requests); every row
 * upstream ties to a House line ties to one of ours, and the title and amount bear the tie out (exact ones exactly;
 * variants by hand, LATE_VARIANTS_READ); every OO2A repeat names a row that exists; every lump-sum request's lines add
 * up to its House amount; and every file in a folder is either published, redacted, at the key the manifest gives, or
 * listed as not published with a reason.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NAMED_TYPES, senateFileType, type NamedType } from "../../src/lib/hgab-documents";
import {
  LATE_SOURCE, lateFileUrl, type LateFile, type LateListKey, type LateMatch, type LateRow,
} from "../../src/lib/hgab-late-documents";

const readJson = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const sha256 = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
function ensure(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`late documents: ${msg}`);
}
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "");
const clean = (s: string | null | undefined) => (s == null ? null : s.replace(/\s+/g, " ").trim() || null);

/** Rows per list in the upstream snapshot, as its workbooks and the request have them. A change fails the build. */
export const LATE_ROW_COUNTS: Record<LateListKey, number> = { oo1: 12, oo2: 70, oo2a: 96, lump_sum: 11 };

/**
 * Title variants we read ourselves (2026-12-06), beside upstream's: the workbook's title and the House line's differ in
 * wording only (a programme heading added, "Brgy." for "Barangay", the bill's "Gabadlon" for Gabaldon, the station
 * range left out), the place, stations and amount are the same, except where noted. Keyed list:sheet:row → House line.
 */
export const LATE_VARIANTS_READ: Record<string, { hgab_id: string; note: string }> = {
  "oo2:002-A:18": { hgab_id: "HB10858-3-0302-003559", note: "City Camp Lagoon, same coordinates and amount; the workbook adds “and Land Development”." },
  "oo2:002-A:22": { hgab_id: "HB10858-3-0191-001465", note: "Baguio-Bontoc Road, same stations and amount; the workbook adds the programme heading." },
  "oo2:002-A:23": { hgab_id: "HB10858-3-0191-001451", note: "G. Araneta Avenue (S05617LZ), same stations and amount; the workbook adds the programme heading." },
  "oo2:002-A:24": { hgab_id: "HB10858-3-0191-001452", note: "South Ave. (Timog Ave.) (S05269LZ), same stations and amount; the workbook adds the programme heading." },
  "oo2:002-A:25": { hgab_id: "HB10858-3-0195-001531", note: "Mother Ignacia Ave. (S05365LZ) K0010, same stations and amount; the workbook adds the programme heading." },
  "oo2:002-A:26": { hgab_id: "HB10858-3-0195-001532", note: "Sgt. Esguerra Ave. (S05376LZ), same stations and amount; the workbook adds the programme heading." },
  "oo2:002-A:27": { hgab_id: "HB10858-3-0195-001530", note: "Mother Ignacia Ave. (S05365LZ) K0009, same stations and amount; the workbook adds the programme heading." },
  "oo2:002-A:28": { hgab_id: "HB10858-3-0296-003452", note: "Toctocan Road interceptor, same stations; ₱166,328,404.72 in the workbook, ₱166,328,000 in the bill (rounded to the thousand)." },
  "oo2:002-A:40": { hgab_id: "HB10858-3-0328-004039", note: "Rajah Sulayman Plaza catch basin, same coordinates and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:41": { hgab_id: "HB10858-3-0296-003446", note: "Navotas Pumphouse No. 2, same coordinates and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:42": { hgab_id: "HB10858-3-0296-003453", note: "Retarding basin at Pumphouse No. 2, same coordinates and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:43": { hgab_id: "HB10858-3-0296-003448", note: "Navotas Coastal Dike pumping stations, same amount; “(Completion)” placed differently." },
  "oo2:002-A:45": { hgab_id: "HB10858-3-0304-003595", note: "Dupinga Sabo Dam, same amount; the bill misspells Gabaldon “Gabadlon”." },
  "oo2:002-A:46": { hgab_id: "HB10858-3-0304-003596", note: "Inasan Sabo Dam, same amount; the bill misspells Gabaldon “Gabadlon”." },
  "oo2:002-A:48": { hgab_id: "HB10858-3-0304-003597", note: "Bugnan Sabo Dam, same amount; the bill misspells Gabaldon “Gabadlon”." },
  "oo2:002-A:49": { hgab_id: "HB10858-3-0304-003594", note: "Anipa Sabo Dam, same amount; the bill misspells Gabaldon “Gabadlon”." },
  "oo2:002-A:50": { hgab_id: "HB10858-3-0303-003583", note: "Pampanga and Bagbag Rivers, Calumpit, same stations and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:52": { hgab_id: "HB10858-3-0304-003591", note: "South Central School retarding basin, Baliwag, same coordinates and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:53": { hgab_id: "HB10858-3-0303-003588", note: "Bulihan retarding basin, Malolos, same coordinates and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:54": { hgab_id: "HB10858-3-0303-003587", note: "Sampaguita Road retarding basin, Malolos, same coordinates and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:55": { hgab_id: "HB10858-3-0421-005885", note: "Sto. Tomas–Minalin Tail Dike road and slope protection; the workbook asks ₱120M for the Minalin section, the bill has ₱80M." },
  "oo2:002-A:56": { hgab_id: "HB10858-3-0303-003581", note: "Sapa detention basin, Sto. Tomas, same coordinates and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:58": { hgab_id: "HB10858-3-0309-003683", note: "Sagop Creek detention basins, Naga City, same amount; the bill drops “Brgy”." },
  "oo2:002-A:62": { hgab_id: "HB10858-3-0313-003759", note: "Parian Urban Drainage System, Cebu City, same sections and amount; the workbook adds the programme heading." },
  "oo2:002-A:64": { hgab_id: "HB10858-3-0370-004846", note: "Talomo River, same stations and amount; “Construction/Rehabilitation” for “Construction”." },
  "oo2:002-A:65": { hgab_id: "HB10858-3-0370-004847", note: "Talomo River, same stations and amount; “Construction/Rehabilitation” for “Construction”." },
  "oo2:002-A:66": { hgab_id: "HB10858-3-0370-004845", note: "Talomo River, same stations and amount; “Construction/Rehabilitation” for “Construction”." },
  "oo2:002-A:71": { hgab_id: "HB10858-3-0303-003589", note: "Dionisio Memorial High School retarding basin, Pulilan, same coordinates and amount; “Brgy.” for “Barangay”." },
  "oo2:002-A:75": { hgab_id: "HB10858-3-0342-004312", note: "Porac River Revetment 5, same stations and amount; “Repair/Maintenance” for “Rehabilitation”." },
  "oo2a:Copy of 002:13": { hgab_id: "HB10858-3-0148-000742", note: "Manila North Rd, Pampanga, same stations and amount; the workbook adds the programme heading." },
  "oo2a:Copy of 002:16": { hgab_id: "HB10858-3-0220-002021", note: "Calauag–San Felipe Bypass Road, Naga City, same amount; the bill gives the station range." },
  "oo2a:Copy of 002:17": { hgab_id: "HB10858-3-0149-000754", note: "Calamba–Sta. Cruz–Famy Jct Rd, same stations and amount; the workbook adds the programme heading." },
  "oo2a:Copy of 002:18": { hgab_id: "HB10858-3-0438-006223", note: "Calaanan Steel Bridge, Canitoan, same amount; the bill gives the station range." },
  "oo2a:Copy of 002:19": { hgab_id: "HB10858-3-0224-002102", note: "CDO-New Western Diversion Road, same stations and amount; the workbook adds “Completion of”." },
};

// --- Upstream shapes ------------------------------------------------------------------------------------------------

interface InvFile { path: string; bytes: number; document_type_ids?: string[] }
interface Candidate { chain_id: string; house: { title: string; amount_php: number }; hgab: { hgab_id: string } | null }
interface InvRow {
  workbook?: string; sheet: string; row: number; section: string | null; project_title: string; from: string | null; to_amount: number | null;
  justification: string | null; supporting_docs_note: string | null; remarks: string | null; status: string; files?: InvFile[];
  /** OO1 only: the House bill's title of the project, which the workbook gives in its own column (A). */
  workbook_house_title?: string | null;
  primary_match?: { sheet: string; row: number; basis: string };
  dpwh_provenance: { amended_project: { status: string; candidates: Candidate[] } };
}
interface Inventory { workbook: string; references: InvRow[]; supplemental_references?: InvRow[] }
interface LumpChain { hgab_id: string; house_title: string; house_amount_php: number }
interface LumpItem { id: string; section: string; title: string; justification: string; pdf_request_php: number; house_amount_php: number; house_chains: number; chains: LumpChain[] }
interface Evidence { [path: string]: { bytes: number; types: string[]; note?: string } }

/** One upload (upload-files.ts): a file of a folder, published redacted or held back with a reason. */
export interface LateUpload {
  list: "oo1" | "oo2"; path: string; bytes: number; sha256: string; key: string | null;
  /** The redacted copy published at `key`; null in a plan (upload-files.ts --plan) or for a file not published. */
  redacted_sha256: string | null; redacted_bytes: number | null; pages: number | null; reason: string | null;
}
/** `plan`: written before the redaction ended (keys only); the build accepts it only with --late-plan. */
export interface LateUploads { built_at: string; prefix: string; plan?: boolean; files: LateUpload[] }
export const LATE_UPLOADS_FILE = "uploads.json";
/** Why a file isn't published (LateUpload.reason): not a PDF, so nothing redacts it; or a long PDF still waiting for it. */
export const NOT_A_PDF = "Not a PDF: the redaction reads PDFs only, so it isn't published.";
export const AWAITING_REDACTION = "A PDF of more than 19 pages, awaiting its signature redaction.";

/** Upstream's document type ids, as our named types. */
const UPSTREAM_TYPE: Record<string, NamedType> = {
  has_pow: "POW",
  has_bp202: "BP 202",
  has_development_council: "Development Council",
  has_geotagged_photos: "Geotagged photos",
  has_certificate_of_implementability: "Certificate of Implementability",
};

/** What a row of our documents data looks like to this module. */
export interface OurLine { hgab_id: string; title: string; amount: number }

export interface LateRead {
  rows: LateRow[];
  /** Published files per project (hgab_id), deduplicated by key. */
  filesByProject: Map<string, { key: string; url: string; name: string; doc_type: NamedType | "Other"; bytes: number; sha256: string | null; list: "oo1" | "oo2"; folder: string }[]>;
  sources: { file: string; sha256: string }[];
  counts: Record<LateListKey, { rows: number; matched: number; same_as_row: number; unmatched: number }>;
}

export function readLate(dir: string, lines: ReadonlyMap<string, OurLine>, allowPlan = false): LateRead {
  for (const f of [...LATE_SOURCE.files, LATE_UPLOADS_FILE]) ensure(existsSync(resolve(dir, f)), `${f} not in ${dir}; run build:hgab-documents with --fetch, and upload-files.ts`);
  const inv = { oo1: readJson<Inventory>(resolve(dir, "oo1/drive_reference_inventory.json")), oo2: readJson<Inventory>(resolve(dir, "oo2/drive_reference_inventory.json")) };
  const evidence = { oo1: readJson<Evidence>(resolve(dir, "oo1/document_type_evidence.json")), oo2: readJson<Evidence>(resolve(dir, "oo2/document_type_evidence.json")) };
  const lump = readJson<{ items: LumpItem[] }>(resolve(dir, "lump_sum/lump_sum_crosscheck.json"));
  const uploads = readJson<LateUploads>(resolve(dir, LATE_UPLOADS_FILE));
  const upKey = (list: string, path: string) => `${list}|${path}`;
  ensure(!uploads.plan || allowPlan, "uploads.json is a plan (upload-files.ts --plan): upload the redacted files first, or build with --late-plan for a preview");
  const upByPath = new Map(uploads.files.map((u) => [upKey(u.list, u.path), u]));
  ensure(upByPath.size === uploads.files.length, "the upload manifest lists a file twice");

  const typeOf = (list: "oo1" | "oo2", f: InvFile): NamedType | "Other" => {
    const ids = f.document_type_ids ?? evidence[list][f.path]?.types ?? null;
    if (ids) return NAMED_TYPES.find((t) => ids.some((i) => UPSTREAM_TYPE[i] === t)) ?? "Other";
    return senateFileType(f.path.split("/").pop()!);
  };
  const lateFiles = (list: "oo1" | "oo2", r: InvRow): LateFile[] => (r.files ?? []).map((f) => {
    const u = upByPath.get(upKey(list, f.path));
    ensure(u, `${list} ${f.path} is in no upload: run upload-files.ts`);
    ensure(u.bytes === f.bytes, `${list} ${f.path}: ${f.bytes} bytes upstream, ${u.bytes} uploaded from`);
    ensure((u.key == null) !== (u.reason == null), `${list} ${f.path}: an upload has a key or a reason, not both or neither`);
    const status = u.key ? "published" : u.reason === AWAITING_REDACTION ? "awaiting_redaction" : "not_pdf";
    return { name: f.path.split("/").pop()!, path: f.path, url: u.key ? lateFileUrl(u.key) : null, status, bytes: f.bytes, pages: u.pages, doc_type: typeOf(list, f) };
  });

  const rows: LateRow[] = [];
  const keyOf = (list: LateListKey, sheet: string, row: number) => `${list}:${sheet}:${row}`;
  const workbookRow = (list: "oo1" | "oo2" | "oo2a", r: InvRow): LateRow => {
    const key = keyOf(list, r.sheet, r.row);
    const am = r.dpwh_provenance.amended_project;
    ensure(am.candidates.length <= 1, `${key}: ${am.candidates.length} House candidates`);
    const cand = am.candidates[0];
    let match: LateMatch = "none";
    let hgab: string | null = null;
    let sameAs: string | null = null;
    if (list === "oo2a" && r.primary_match) {
      match = "same_as_row";
      sameAs = keyOf("oo2", r.primary_match.sheet, r.primary_match.row);
    } else if (cand) {
      ensure(cand.hgab?.hgab_id, `${key}: its House candidate ${cand.chain_id} has no reviewer row`);
      hgab = cand.hgab.hgab_id;
      const ours = lines.get(hgab);
      ensure(ours, `${key}: ${hgab} is not one of our rows`);
      ensure(fold(ours.title) === fold(cand.house.title) && ours.amount === cand.house.amount_php, `${key}: ${hgab} is “${ours.title}” ₱${ours.amount} here, upstream “${cand.house.title}” ₱${cand.house.amount_php}`);
      // The workbook's title, or (OO1) the House bill title it gives in column A.
      const sameTitle = fold(r.project_title) === fold(ours.title) || (!!r.workbook_house_title && fold(r.workbook_house_title) === fold(ours.title));
      if (sameTitle && r.to_amount === ours.amount) match = "exact_title_and_amount";
      else if (sameTitle) match = "exact_title_only";
      else {
        const read = LATE_VARIANTS_READ[key];
        ensure(read && read.hgab_id === hgab, `${key}: upstream ties it to ${hgab} by a title variant (${am.status}) nobody here has read; add it to LATE_VARIANTS_READ`);
        match = "title_variant";
      }
    } else {
      // Upstream found no House line: ours, the same letters and digits in the title and the same amount, one line only.
      const hits = [...lines.values()].filter((l) => fold(l.title) === fold(r.project_title) && l.amount === r.to_amount);
      if (hits.length === 1) { match = "our_title_and_amount"; hgab = hits[0].hgab_id; }
    }
    return {
      list, sheet: r.sheet, row: r.row, item: null, section: clean(r.section), title: clean(r.project_title)!, from: clean(r.from),
      amount_php: r.to_amount, justification: r.justification?.trim() || null, docs_note: clean(r.supporting_docs_note), remarks: clean(r.remarks),
      match, hgab_ids: hgab ? [hgab] : [], same_as: sameAs, folder_status: r.status ?? null,
      files: lateFiles(list === "oo1" ? "oo1" : "oo2", r),
    };
  };
  for (const r of inv.oo1.references) rows.push(workbookRow("oo1", r));
  for (const r of inv.oo2.references) rows.push(workbookRow("oo2", r));
  for (const r of inv.oo2.supplemental_references ?? []) rows.push(workbookRow("oo2a", r));
  // Every variant we read is still one upstream gives.
  const unusedReads = Object.keys(LATE_VARIANTS_READ).filter((k) => !rows.some((r) => r.sheet && keyOf(r.list, r.sheet, r.row!) === k && r.match === "title_variant"));
  ensure(unusedReads.length === 0, `LATE_VARIANTS_READ lists rows that are no longer variants: ${unusedReads.join(", ")}`);
  // Repeats point at a row that exists.
  const byKey = new Set(rows.filter((r) => r.sheet).map((r) => keyOf(r.list, r.sheet!, r.row!)));
  const badRepeat = rows.filter((r) => r.same_as && !byKey.has(r.same_as));
  ensure(badRepeat.length === 0, `OO2A rows repeat rows that don't exist: ${badRepeat.map((r) => `${r.sheet}:${r.row} → ${r.same_as}`).join(", ")}`);

  for (const it of lump.items) {
    ensure(it.chains.length === it.house_chains && it.chains.reduce((s, c) => s + c.house_amount_php, 0) === it.house_amount_php,
      `lump-sum ${it.id}: its ${it.chains.length} lines don't add up to its House amount`);
    for (const c of it.chains) {
      const ours = lines.get(c.hgab_id);
      ensure(ours && fold(ours.title) === fold(c.house_title) && ours.amount === c.house_amount_php, `lump-sum ${it.id}: ${c.hgab_id} isn't the line upstream names`);
    }
    rows.push({
      list: "lump_sum", sheet: null, row: null, item: it.id, section: clean(it.section), title: clean(it.title)!, from: null, amount_php: it.pdf_request_php,
      justification: it.justification.trim(), docs_note: null, remarks: null, match: "lump_sum_line", hgab_ids: it.chains.map((c) => c.hgab_id),
      same_as: null, folder_status: null, files: [],
    });
  }

  // Counts per list, against the source.
  const counts = {} as LateRead["counts"];
  for (const list of Object.keys(LATE_ROW_COUNTS) as LateListKey[]) {
    const rs = rows.filter((r) => r.list === list);
    ensure(rs.length === LATE_ROW_COUNTS[list], `${list}: ${rs.length} rows, the source has ${LATE_ROW_COUNTS[list]}`);
    counts[list] = {
      rows: rs.length, matched: rs.filter((r) => r.hgab_ids.length).length, same_as_row: rs.filter((r) => r.match === "same_as_row").length,
      unmatched: rs.filter((r) => r.match === "none").length,
    };
  }
  // A House line is reached once per list at most (a second row on the same line would be a duplicate nobody read).
  for (const list of Object.keys(LATE_ROW_COUNTS) as LateListKey[]) {
    const ids = rows.filter((r) => r.list === list).flatMap((r) => r.hgab_ids);
    const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    ensure(dup.length === 0, `${list}: ${dup.join(", ")} reached by two rows`);
  }

  // Published files per project: a row's folder goes to the project it reaches; a repeat's folder to the project of
  // the row it repeats (the same folder in both workbooks, or a further one).
  const target = new Map(rows.filter((r) => r.sheet).map((r) => [keyOf(r.list, r.sheet!, r.row!), r]));
  const filesByProject: LateRead["filesByProject"] = new Map();
  for (const r of rows) {
    const ids = r.match === "same_as_row" ? target.get(r.same_as!)!.hgab_ids : r.hgab_ids;
    for (const id of ids) {
      for (const f of r.files) {
        if (!f.url) continue;
        const u = uploads.files.find((x) => x.key && lateFileUrl(x.key) === f.url)!;
        const list = (r.list === "oo1" ? "oo1" : "oo2") as "oo1" | "oo2";
        const have = filesByProject.get(id) ?? [];
        if (!have.some((x) => x.key === u.key)) {
          have.push({ key: u.key!, url: f.url, name: f.name, doc_type: f.doc_type, bytes: u.redacted_bytes ?? u.bytes, sha256: u.redacted_sha256, list, folder: u.path.split("/")[1] ?? "" });
        }
        filesByProject.set(id, have);
      }
    }
  }
  return { rows, filesByProject, counts, sources: [...LATE_SOURCE.files, LATE_UPLOADS_FILE].map((f) => ({ file: `sources/late/${f}`, sha256: sha256(resolve(dir, f)) })) };
}
