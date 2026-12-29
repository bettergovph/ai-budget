/**
 * verify:hgab — supporting documents and review flags per House bill row (documents/, `npm run build:hgab-documents`),
 * re-read on the verifier's own path: every row once and on the right one of our rows; every file from its source
 * as published (Senate files by URL and SHA-256, Proposal files by record); no file or folder on two rows; reviewed
 * folders where FOLDER_REVIEWS puts them; the research site's missing-document flags and flag counts reproduced; and
 * each row's counts, types and missing flags following from its files; and the late documents (late.json): every row of
 * the four lists, the projects they reach, their files as uploaded, and the before and after the report shows; and the
 * House transparency portal (2026-12-28): its folders on the rows their title and amount name, its files beyond our
 * Senate copies, and the bicam stage (review.json `bicam`, bicam.parquet) recomputed from the House-stage snapshot.
 */
import type { DuckDBConnection } from "@duckdb/node-api";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  COMPLETE_AT, DOCUMENTS_DIR, DOCUMENTS_SCHEMA, FOLDER_CODE_RE, FOLDER_REVIEWS, LINK_METHODS, NAMED_TYPES, PROPOSAL_TYPE_MAP,
  AUTO_REVIEW, HOUSE_ONLY_TRACES, OUR_NEP_FLAGS, autoScore, ourRegionName, uncoveredId, REVIEW_INDEX_PATH, detailShardPath, flagCode, flagFamily, parseHgabId, senateFileType, type ReviewDetailShard, type ReviewIndex,
} from "../src/lib/hgab-documents";
import { LATE_INDEX_PATH, LATE_LISTS, LATE_REPORT_CHANGES, lateFileUrl, type LateIndex } from "../src/lib/hgab-late-documents";
import { LATE_ROW_COUNTS, LATE_UPLOADS_FILE, type LateUploads } from "./hgab-late-documents/late";
import { readPortal, tiePortal } from "./hgab-house-portal/portal";
import {
  BICAM_CHANGES, BICAM_DOCUMENTS_PATH, BICAM_REPORT_CHANGES, BICAM_UPDATE_PATH, HOUSE_SNAPSHOT_DIR, OUT_OF_BICAM, PORTAL_SOURCE, bicamChange, type BicamChange, type BicamUpdate,
} from "../src/lib/hgab-house-portal";
import { REVIEW_DATA_CHANGES } from "../src/lib/hgab-review";
import { SCICOM_FLAGS, SCICOM_INDEX_PATH, SCICOM_REPORT_CHANGES, SCICOM_SOURCE, scicomFlag, tieScicom, withScicom, type ScicomIndex, type ScicomRow } from "../src/lib/hgab-scicom";
import { readScicom } from "./hgab-scicom/read-workbook";

type Check = (name: string, ok: boolean, detail?: string) => void;
interface Opts { out: string }

const readJson = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const sha256 = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
const q = (s: string) => s.replace(/'/g, "''");
async function rows<T>(c: DuckDBConnection, sql: string): Promise<T[]> {
  return (await c.runAndReadAll(sql)).getRowObjectsJson() as unknown as T[];
}
const first = async (c: DuckDBConnection, sql: string) => Number(Object.values((await rows<Record<string, unknown>>(c, sql))[0])[0]);

interface Manifest {
  schema: number; rows: number;
  sources: Record<string, { file: string; sha256: string }> & { shards: { file: string; sha256: string }[]; late?: { repo: string; commit: string; files: { file: string; sha256: string }[] } };
  files: { total: number };
  outputs: Record<string, { md5: string; bytes: number }>;
  review_flags: { occurrences: number };
  house_portal?: { index: { file: string; sha256: string }; before: { file: string; md5: string }; bicam: { file: string; md5: string } };
}

export async function verifyDocuments(c: DuckDBConnection, check: Check, o: Opts): Promise<void> {
  process.stdout.write("\ndocuments/ (supporting documents and review flags per House bill row)\n");
  const dir = resolve(o.out, DOCUMENTS_DIR);
  const P = resolve(dir, "projects.parquet"), F = resolve(dir, "files.parquet"), M = resolve(dir, "manifest.json");
  check("documents/projects.parquet, files.parquet and manifest.json present (npm run build:hgab-documents)", [P, F, M].every(existsSync), dir);
  if (![P, F, M].every(existsSync)) return;
  const man = readJson<Manifest>(M);
  check("manifest schema", man.schema === DOCUMENTS_SCHEMA, String(man.schema));
  const md5 = (p: string) => createHash("md5").update(readFileSync(p)).digest("hex");
  check("the manifest's output MD5s (for ?v= links) are the files'", ["projects.parquet", "files.parquet"].every((f) => man.outputs?.[f]?.md5 === md5(resolve(dir, f))));
  const { shards, late: lateSrc, ...main } = man.sources;
  const srcFiles = [...Object.values(main), ...shards, ...(lateSrc?.files ?? [])];
  const badSrc = srcFiles.filter((s) => !existsSync(resolve(dir, s.file)) || sha256(resolve(dir, s.file)) !== s.sha256);
  check(`the ${srcFiles.length} source snapshots are on disk with the SHA-256 the manifest lists`, badSrc.length === 0, badSrc.map((s) => s.file).join(", "));
  if (badSrc.length) return;
  const src = (k: string) => resolve(dir, main[k].file);
  const hp = man.house_portal;
  const hpOk = !!hp && existsSync(resolve(dir, hp.index.file)) && sha256(resolve(dir, hp.index.file)) === hp.index.sha256
    && existsSync(resolve(dir, hp.before.file)) && md5(resolve(dir, hp.before.file)) === hp.before.md5
    && existsSync(resolve(dir, hp.bicam.file)) && md5(resolve(dir, hp.bicam.file)) === hp.bicam.md5;
  check("the House portal's index, the House-stage review.json and the bicam lines are on disk as the manifest lists them", hpOk);
  if (!hpOk) return;

  await c.run(`CREATE OR REPLACE TEMP TABLE doc_p AS SELECT * FROM read_parquet('${q(P)}')`);
  await c.run(`CREATE OR REPLACE TEMP TABLE doc_f AS SELECT * FROM read_parquet('${q(F)}')`);
  await c.run(`CREATE OR REPLACE TEMP TABLE doc_ours AS SELECT id, hgab3_php, hgab3_page, trace, title, office, pap, coalesce(region, '') region FROM read_parquet('${q(resolve(o.out, "dpwh/projects.parquet"))}') WHERE hgab3_php IS NOT NULL`);

  // Rows: the research site's rows, once each, on one of our House bill rows.
  const cov = readJson<{ projects: { hgabId: string; amountPesos: number; senateDocuments: { fileLinkId: number; path: string; documentType: string }[]; senateDocumentTypes: string[]; proposalDocumentTypes: string[]; proposalDocumentsMatched: boolean }[] }>(src("coverage"));
  const flags = readJson<{ summary: { existingReviewFlagOccurrences: number; combinedFlagCounts: Record<string, number> }; projects: { hgabId: string; existingReviewFlags: string[]; missingDocumentFlags: string[] }[] }>(src("flags"));
  const pRows = await rows<{ hgab_id: string; project_id: string; join_method: string; page: number; seq: number; amount_php: string; project_amount_php: string }>(c,
    "SELECT hgab_id, project_id, join_method, page, seq, amount_php, project_amount_php FROM doc_p");
  const ids = new Set(pRows.map((r) => r.hgab_id));
  check("one row per research row: 15,979, the same hgabIds as the coverage file and flags.json",
    pRows.length === 15_979 && ids.size === pRows.length && cov.projects.every((r) => ids.has(r.hgabId)) && flags.projects.every((r) => ids.has(r.hgabId)) && man.rows === pRows.length,
    `${pRows.length} rows, ${ids.size} ids`);
  check("every hgabId reads HB10858-3-<page>-<row>, and page and seq are its parts",
    pRows.every((r) => { const x = parseHgabId(r.hgab_id); return x && x.page === r.page && x.seq === r.seq; }));
  const covAmt = new Map(cov.projects.map((r) => [r.hgabId, r.amountPesos]));
  check("every row's amount is the coverage file's", pRows.every((r) => Number(r.amount_php) === covAmt.get(r.hgab_id)));
  const orphan = await first(c, "SELECT count(*) FROM doc_p p LEFT JOIN doc_ours o ON o.id = p.project_id WHERE o.id IS NULL");
  check("every row is on one of our House bill DPWH rows (dpwh/projects.parquet, third reading)", orphan === 0, `${orphan} rows`);
  const offPage = await first(c, `SELECT count(*) FROM doc_p p JOIN doc_ours o ON o.id = p.project_id
    WHERE (p.join_method <> 'merged_duplicate' AND (o.hgab3_page <> p.page OR o.hgab3_php <> p.amount_php OR p.project_amount_php <> p.amount_php))
       OR (p.join_method = 'merged_duplicate' AND (abs(o.hgab3_page - p.page) > 2 OR o.hgab3_php <> p.project_amount_php))`);
  check("exact and title-cleanup rows have our row's page and amount; merged duplicates are within two pages", offPage === 0, `${offPage} rows`);
  const merged = await rows<{ project_id: string; n: number; s: string; ours: string }>(c, `SELECT project_id, count(*)::INT n, sum(amount_php)::VARCHAR s, any_value(o.hgab3_php)::VARCHAR ours
    FROM doc_p p JOIN doc_ours o ON o.id = p.project_id GROUP BY 1 HAVING count(*) > 1`);
  check("only merged duplicates share one of our rows, at least two lines each, adding up to it to the peso",
    merged.every((m) => m.n >= 2 && m.s === m.ours) && pRows.filter((r) => r.join_method === "merged_duplicate").length === merged.reduce((s, m) => s + m.n, 0),
    merged.map((m) => `${m.project_id}: ${m.n} lines ₱${m.s} vs ₱${m.ours}`).join("; "));
  const exact = pRows.filter((r) => r.join_method === "exact").length;
  check("at least 15,960 rows tie on exact page, amount and title", exact >= 15_960, String(exact));
  // Regions from our reading of the bill, by office (2026-11-26): the research site's reading carries the heading printed
  // above an NCR office onto its projects, and onto Central Office "Nationwide" lines. Kept as region_upstream.
  const regions = await rows<{ hgab_id: string; region: string; region_upstream: string; ours: string }>(c,
    "SELECT p.hgab_id, p.region, p.region_upstream, o.region ours FROM doc_p p JOIN doc_ours o ON o.id = p.project_id");
  const regionOff = regions.filter((r) => r.region !== ourRegionName(r.ours));
  const regionDiffer = regions.filter((r) => r.region !== r.region_upstream);
  check(`regions are our reading's, by office; ${regionDiffer.length.toLocaleString("en-US")} differ from the research site's, all NCR offices' projects or Nationwide lines`,
    regions.length === pRows.length && regionOff.length === 0 && regionDiffer.length < 1_000
      && regionDiffer.every((r) => r.region === "National Capital Region" || r.region === "Nationwide"),
    `${regionOff.slice(0, 3).map((r) => r.hgab_id).join(", ")}; ${regionDiffer.length} differ`);

  // Files: from their sources as published, on one row each.
  const index = new Map(readFileSync(src("links"), "utf8").split("\n").filter(Boolean).map((l) => { const x = JSON.parse(l) as { id: number; url: string; sha256: string; path: string; bytes: number }; return [x.id, x]; }));
  const fRows = await rows<{ hgab_id: string; project_id: string; source: string; folder_code: string; file_link_id: number | null; doc_type: string; source_type: string; name: string; url: string; path: string | null; sha256: string | null; bytes: string | null; link_method: string }>(c,
    "SELECT hgab_id, project_id, source, folder_code, file_link_id, doc_type, source_type, name, url, path, sha256, bytes::VARCHAR bytes, link_method FROM doc_f");
  check("files.parquet holds the manifest's file count", fRows.length === man.files.total, `${fRows.length} vs ${man.files.total}`);
  const pById = new Map(pRows.map((r) => [r.hgab_id, r]));
  check("every file is on a row, with that row's project_id, and a known link method",
    fRows.every((f) => pById.get(f.hgab_id)?.project_id === f.project_id && (LINK_METHODS as readonly string[]).includes(f.link_method)));
  const senate = fRows.filter((f) => f.source === "senate"), proposal = fRows.filter((f) => f.source === "proposal");
  const lateF = fRows.filter((f) => f.source === "late"), portalF = fRows.filter((f) => f.source === "portal");
  check("every file is a Senate copy, a DPWH Transparency file, a late document or a House portal file", senate.length + proposal.length + lateF.length + portalF.length === fRows.length);
  // Late documents: each as upload-files.ts put it on R2 (redacted), at its key, with the redacted copy's size and SHA-256.
  const upPath = resolve(dir, "sources/late", LATE_UPLOADS_FILE);
  const uploads = existsSync(upPath) ? readJson<LateUploads>(upPath) : null;
  const upByKey = new Map((uploads?.files ?? []).filter((u) => u.key).map((u) => [u.key!, u]));
  const badLate = lateF.filter((f) => {
    const u = f.path ? upByKey.get(f.path) : undefined;
    return !u || f.link_method !== "late" || f.url !== lateFileUrl(u.key!) || f.sha256 !== u.redacted_sha256 || f.bytes !== String(u.redacted_bytes ?? u.bytes)
      || f.folder_code !== `${u.list}/${u.path.split("/")[1]}`;
  });
  check(`late documents: the ${lateF.length.toLocaleString("en-US")} files are the uploads' (${upByKey.size.toLocaleString("en-US")} published), at their keys, redacted${uploads?.plan ? " (a PLAN: not uploaded yet)" : ""}`,
    badLate.length === 0 && (lateF.length === 0 || (!!uploads && (!uploads.plan || process.env.LATE_PLAN === "1"))), badLate.slice(0, 3).map((f) => f.name).join(", "));
  const badSenate = senate.filter((f) => { const x = index.get(f.file_link_id ?? -1); return !x || x.url !== f.url || x.sha256 !== f.sha256 || x.path !== f.path || String(x.bytes) !== f.bytes || FOLDER_CODE_RE.exec(x.path)?.[1] !== f.folder_code; });
  check("every Senate file is in the file index with its URL, path, size, SHA-256 and folder code", badSenate.length === 0, badSenate.slice(0, 3).map((f) => f.file_link_id).join(", "));
  const fileIds = senate.map((f) => f.file_link_id);
  check("no Senate file is on two rows", new Set(fileIds).size === fileIds.length);
  const folderRows = new Map<string, Set<string>>();
  for (const f of senate) folderRows.set(f.folder_code, (folderRows.get(f.folder_code) ?? new Set()).add(f.hgab_id));
  const split = [...folderRows].filter(([, s]) => s.size > 1);
  check("no Senate folder is on two rows", split.length === 0, split.slice(0, 3).map(([k]) => k).join(", "));
  const researchFileIds = new Set(cov.projects.flatMap((r) => r.senateDocuments.map((d) => d.fileLinkId)));
  const typeOff = senate.filter((f) => f.link_method !== "research" && f.link_method !== "reviewed" && !researchFileIds.has(f.file_link_id ?? -1) && f.source_type !== senateFileType(f.name));
  check("files on folders we tied carry the file-type rule's type", typeOff.length === 0, typeOff.slice(0, 3).map((f) => f.name).join(", "));
  check("doc_type is a named type or Other; Proposal doc_type follows the portal type",
    fRows.every((f) => f.doc_type === "Other" || (NAMED_TYPES as readonly string[]).includes(f.doc_type))
      && proposal.every((f) => f.doc_type === (PROPOSAL_TYPE_MAP[f.source_type] ?? "Other")));

  // The research site's folder links stand except where FOLDER_REVIEWS moved them.
  const researchFolder = new Map<string, string>();
  for (const r of cov.projects) for (const d of r.senateDocuments) researchFolder.set(FOLDER_CODE_RE.exec(d.path)![1], r.hgabId);
  const fileRow = new Map(senate.map((f) => [f.file_link_id, f]));
  // The House portal (2026-12-28): its folders tied again here, on the verifier's own path, to the row whose title and
  // amount it gives. A folder it names is on that project (a FOLDER_REVIEWS folder stays where its POW put it).
  const portal = readPortal(resolve(dir, hp.index.file));
  const oursAll = await rows<{ id: string; title: string; amount: string }>(c, "SELECT id, title, hgab3_php::VARCHAR amount FROM doc_ours WHERE hgab3_php > 0");
  const priorTie = new Map(senate.filter((f) => f.link_method !== "portal_listing").map((f) => [f.folder_code, f.project_id]));
  const PT = tiePortal(portal.folders, oursAll.map((o) => ({ id: o.id, title: o.title, amount: Number(o.amount) })), priorTie);
  const portalProject = new Map([...PT.ties.values()].filter((t) => t.how !== "senate_tie").map((t) => [t.code, t.projectId]));
  const lost = cov.projects.flatMap((r) => r.senateDocuments.filter((d) => {
    const f = fileRow.get(d.fileLinkId);
    const code = FOLDER_CODE_RE.exec(d.path)![1];
    if (!f || f.source_type !== d.documentType) return true;
    if (FOLDER_REVIEWS[code]) return f.hgab_id !== FOLDER_REVIEWS[code].hgabId;
    const pp = portalProject.get(code);
    return pp ? f.project_id !== pp : f.hgab_id !== r.hgabId;
  }));
  check(`all ${researchFolder.size.toLocaleString("en-US")} research folders' files are on their row (or the reviewed one, or the House portal's), with the research type`, lost.length === 0, `${lost.length} files`);
  const reviewed = Object.entries(FOLDER_REVIEWS).filter(([code, r]) => !senate.some((f) => f.folder_code === code && f.hgab_id === r.hgabId && f.link_method === "reviewed"));
  check(`the ${Object.keys(FOLDER_REVIEWS).length} reviewed folders are on the row their POW names`, reviewed.length === 0, reviewed.map(([k]) => k).join(", "));
  const nonResearchOnResearchRow = senate.filter((f) => (f.link_method === "pow_title" || f.link_method === "tracker") && cov.projects.find((r) => r.hgabId === f.hgab_id)!.senateDocuments.length > 0);
  check("POW-title and tracker folders only go to rows the research site gave no Senate files", nonResearchOnResearchRow.length === 0, nonResearchOnResearchRow.slice(0, 3).map((f) => f.folder_code).join(", "));
  const senateOff = senate.filter((f) => !FOLDER_REVIEWS[f.folder_code] && portalProject.has(f.folder_code) && f.project_id !== portalProject.get(f.folder_code));
  check(`every Senate folder the House portal lists is on the project it names (${portalProject.size.toLocaleString("en-US")} folders tied by title)`, senateOff.length === 0, senateOff.slice(0, 3).map((f) => f.folder_code).join(", "));
  // House portal files: every file of a tied folder is our Senate copy (same name) or a portal file on that folder's
  // row, linked to Congress's copy with the index's size and SHA-256; nothing else.
  const copyNames = new Map<string, Set<string>>();
  for (const x of index.values()) { const code = FOLDER_CODE_RE.exec(x.path)?.[1]; if (code) copyNames.set(code, (copyNames.get(code) ?? new Set()).add(x.path.split("/").pop()!.toLowerCase())); }
  const portalByUrl = new Map(portalF.map((f) => [f.url, f]));
  const senateRowOf = new Map(senate.map((f) => [f.folder_code, f.hgab_id]));
  let portalExpected = 0;
  const portalOff: string[] = [];
  for (const fo of portal.folders) {
    const t = PT.ties.get(fo.code);
    if (!t) continue;
    for (const d of fo.docs) {
      if (copyNames.get(fo.code)?.has(d.file_name.toLowerCase())) continue;
      portalExpected++;
      const f = portalByUrl.get(d.document_url);
      const wantRow = FOLDER_REVIEWS[fo.code]?.hgabId ?? senateRowOf.get(fo.code);
      if (!f || f.folder_code !== fo.code || f.name !== d.file_name || f.path !== d.path || f.sha256 !== d.sha256 || f.bytes !== (d.size_bytes == null ? null : String(d.size_bytes))
        || f.link_method !== "portal" || f.doc_type !== senateFileType(d.file_name) || (wantRow ? f.hgab_id !== wantRow : FOLDER_REVIEWS[fo.code] ? true : f.project_id !== t.projectId)) portalOff.push(`${fo.code}/${d.file_name}`);
    }
  }
  check(`House portal: the ${portalF.length.toLocaleString("en-US")} files beyond our Senate copies are exactly the tied folders' others, on their rows, linked to Congress's copies`,
    portalOff.length === 0 && portalExpected === portalF.length && portalF.every((f) => f.url.startsWith(`https://${PORTAL_SOURCE.files_host}/`)), `${portalOff.slice(0, 3).join(", ")}; ${portalExpected} vs ${portalF.length}`);

  // Proposal files: one record per row, from the shards, with the research site's types.
  const inDepth = readJson<{ arrayShards: Record<string, { path: string }[]> }>(src("inDepth"));
  const recs = new Map(inDepth.arrayShards.projects.flatMap((s) => readJson<{ code: string; documentLinks: { type: string; url: string }[] }[]>(resolve(dir, "sources/shards", s.path.split("/").pop()!))).map((r) => [r.code, r]));
  const propByRow = new Map<string, typeof proposal>();
  for (const f of proposal) propByRow.set(f.hgab_id, [...(propByRow.get(f.hgab_id) ?? []), f]);
  const covById = new Map(cov.projects.map((r) => [r.hgabId, r]));
  const sameSet = (a: string[], b: string[]) => [...new Set(a)].sort().join("|") === [...new Set(b)].sort().join("|");
  const badProp = [...propByRow].filter(([h, fs]) => {
    const codes = new Set(fs.map((f) => f.folder_code));
    const rec = recs.get(fs[0].folder_code);
    const r = covById.get(h)!;
    return codes.size !== 1 || !rec || rec.documentLinks.length !== fs.length || !rec.documentLinks.every((d) => fs.some((f) => f.url === d.url && f.source_type === d.type))
      || !r.proposalDocumentsMatched || !sameSet(rec.documentLinks.map((d) => d.type), r.proposalDocumentTypes);
  });
  check(`Proposal files: one record per row (${propByRow.size.toLocaleString("en-US")} rows), all its links, and exactly the types the research site lists`, badProp.length === 0, badProp.slice(0, 3).map(([h]) => h).join(", "));
  check("at least 9,380 of the 9,577 rows with Proposal documents have their files", propByRow.size >= 9_380, String(propByRow.size));

  // Per-row fields follow from the files; the research site's own flags are reproduced.
  const pFull = await rows<{ hgab_id: string; senate_files: number; proposal_files: number; late_files: number; late_types: string[]; portal_files: number; portal_types: string[]; proposal_code: string | null; senate_folders: string[]; senate_types: string[]; proposal_types: string[]; named_present: string[]; named_present_upstream: string[]; complete: boolean; complete_upstream: boolean; missing_flags: string[]; missing_flags_upstream: string[]; review_flags: { code: string; label: string; value: number | null; evidence: string[] }[] }>(c,
    "SELECT hgab_id, senate_files, proposal_files, late_files, late_types, portal_files, portal_types, proposal_code, senate_folders, senate_types, proposal_types, named_present, named_present_upstream, complete, complete_upstream, missing_flags, missing_flags_upstream, review_flags FROM doc_p");
  const sByRow = new Map<string, typeof senate>();
  for (const f of senate) sByRow.set(f.hgab_id, [...(sByRow.get(f.hgab_id) ?? []), f]);
  const lByRow = new Map<string, typeof lateF>();
  for (const f of lateF) lByRow.set(f.hgab_id, [...(lByRow.get(f.hgab_id) ?? []), f]);
  const lateTypesOff = pFull.filter((p) => NAMED_TYPES.filter((t) => (lByRow.get(p.hgab_id) ?? []).some((f) => f.doc_type === t)).join() !== p.late_types.join()
    || p.late_files !== (lByRow.get(p.hgab_id)?.length ?? 0) || !p.late_types.every((t) => p.named_present.includes(t)));
  check("each row's late files and their key documents are its files', and counted among its named types", lateTypesOff.length === 0, lateTypesOff.slice(0, 3).map((p) => p.hgab_id).join(", "));
  const poByRow = new Map<string, typeof portalF>();
  for (const f of portalF) poByRow.set(f.hgab_id, [...(poByRow.get(f.hgab_id) ?? []), f]);
  const portalTypesOff = pFull.filter((p) => NAMED_TYPES.filter((t) => (poByRow.get(p.hgab_id) ?? []).some((f) => f.doc_type === t)).join() !== p.portal_types.join()
    || p.portal_files !== (poByRow.get(p.hgab_id)?.length ?? 0) || !p.portal_types.every((t) => p.named_present.includes(t)));
  check("each row's House portal files and their key documents are its files', and counted among its named types", portalTypesOff.length === 0, portalTypesOff.slice(0, 3).map((p) => p.hgab_id).join(", "));
  const countsOff = pFull.filter((p) => p.senate_files !== (sByRow.get(p.hgab_id)?.length ?? 0) || p.proposal_files !== (propByRow.get(p.hgab_id)?.length ?? 0)
    || (p.proposal_code ?? null) !== (propByRow.get(p.hgab_id)?.[0].folder_code ?? null)
    || [...p.senate_folders].sort().join() !== [...new Set((sByRow.get(p.hgab_id) ?? []).map((f) => f.folder_code))].sort().join());
  check("each row's file counts, Proposal code and Senate folders are its files'", countsOff.length === 0, countsOff.slice(0, 3).map((p) => p.hgab_id).join(", "));
  const missingOf = (present: string[]) => NAMED_TYPES.filter((t) => !present.includes(t)).map((t) => `Missing ${t}`);
  const shapeOff = pFull.filter((p) => p.complete !== p.named_present.length >= COMPLETE_AT || p.complete_upstream !== p.named_present_upstream.length >= COMPLETE_AT
    || missingOf(p.named_present).join() !== p.missing_flags.join() || missingOf(p.named_present_upstream).join() !== p.missing_flags_upstream.join()
    || !(sByRow.get(p.hgab_id) ?? []).every((f) => f.doc_type === "Other" || p.named_present.includes(f.doc_type)));
  check("complete means at least 4 of 5 named types; missing flags are the named types absent; every Senate file's type is counted", shapeOff.length === 0, shapeOff.slice(0, 3).map((p) => p.hgab_id).join(", "));
  const flagById = new Map(flags.projects.map((f) => [f.hgabId, f]));
  const upOff = pFull.filter((p) => {
    const r = covById.get(p.hgab_id)!;
    const up = NAMED_TYPES.filter((t) => r.proposalDocumentTypes.some((x) => PROPOSAL_TYPE_MAP[x] === t) || r.senateDocumentTypes.includes(t));
    return up.join() !== p.named_present_upstream.join() || p.missing_flags_upstream.join() !== flagById.get(p.hgab_id)!.missingDocumentFlags.join();
  });
  check("upstream named types recomputed from the coverage file, and their missing flags equal flags.json, on every row", upOff.length === 0, upOff.slice(0, 3).map((p) => p.hgab_id).join(", "));
  const occ = pFull.reduce((s, p) => s + p.review_flags.length, 0);
  check("review flags: the occurrences flags.json reports, in its order per row", occ === flags.summary.existingReviewFlagOccurrences && occ === man.review_flags.occurrences
    && pFull.every((p) => p.review_flags.map((f) => f.label).join("|") === flagById.get(p.hgab_id)!.existingReviewFlags.join("|")), `${occ}`);
  const combined = new Map<string, number>();
  for (const p of pFull) for (const l of [...p.review_flags.map((f) => f.label), ...p.missing_flags_upstream]) combined.set(l, (combined.get(l) ?? 0) + 1);
  const combOff = Object.entries(flags.summary.combinedFlagCounts).filter(([k, v]) => combined.get(k) !== v);
  check(`all ${Object.keys(flags.summary.combinedFlagCounts).length} flag counts in flags.json's summary reproduced`, combOff.length === 0 && combined.size === Object.keys(flags.summary.combinedFlagCounts).length,
    combOff.slice(0, 3).map(([k]) => k).join("; "));
  const amountFlags = pFull.flatMap((p) => p.review_flags).filter((f) => /^allocation-(increase|decrease)$/.test(f.code));
  check("allocation increase/decrease flags carry their amount as value, matching the label",
    amountFlags.length > 0 && amountFlags.every((f) => f.value != null && f.label.includes(Number(f.value).toLocaleString("en-US"))), String(amountFlags.length));
  check("evidence is deduplicated per flag", pFull.every((p) => p.review_flags.every((f) => new Set(f.evidence).size === f.evidence.length)));
  const movedFrom = new Set(Object.entries(FOLDER_REVIEWS).map(([code]) => researchFolder.get(code)!).filter((h, i, a) => h && a.indexOf(h) === i));
  // Rows a research folder left for the House portal's row.
  for (const [code, h] of researchFolder) if (!FOLDER_REVIEWS[code] && portalProject.has(code) && senateRowOf.get(code) !== h) movedFrom.add(h);
  const dropped = pFull.filter((p) => p.complete_upstream && !p.complete && !movedFrom.has(p.hgab_id));
  // The reviewer's files say the same as the Parquet.
  const ixPath = resolve(o.out, REVIEW_INDEX_PATH);
  check("documents/review.json present", existsSync(ixPath));
  if (existsSync(ixPath)) {
    const ix = readJson<ReviewIndex>(ixPath);
    const pBy = new Map(pFull.map((p) => [p.hgab_id, p]));
    const meta = new Map((await rows<{ hgab_id: string; title: string; office: string; region: string; amount_php: string; project_id: string; trace: string }>(c,
      "SELECT p.hgab_id, p.title, p.office, p.region, p.amount_php::VARCHAR amount_php, p.project_id, o.trace FROM doc_p p JOIN doc_ours o ON o.id = p.project_id")).map((r) => [r.hgab_id, r]));
    // Our NEP comparison, on this path: House-only by our row's trace; disagreeing with the research site's insertion flag.
    const ourNep = (h: string, codes: string[]) => {
      const ours = HOUSE_ONLY_TRACES.includes(meta.get(h)?.trace ?? ''), theirs = codes.includes('potential-nep-insertion');
      return [...(ours ? [OUR_NEP_FLAGS.houseOnly.code] : []), ...(ours !== theirs ? [OUR_NEP_FLAGS.disagree.code] : [])];
    };
    // The House bill's lines outside the research site's coverage (uncoveredId): documents not checked yet.
    const unchecked = new Set(ix.unchecked?.rows ?? []);
    check("review.json: every row once, in bill order", ix.rows.length === pFull.length + unchecked.size && new Set(ix.rows.map((r) => r[0])).size === ix.rows.length
      && ix.rows.every((r, i) => i === 0 || parseHgabId(r[0])!.seq > parseHgabId(ix.rows[i - 1][0])!.seq));
    const rowOff = ix.rows.filter(([h, pid, title, oi, ri, , amt, fi, mask, nf, from]) => {
      if (unchecked.has(h)) return false;
      const m = meta.get(h), p = pBy.get(h);
      if (!m || !p) return true;
      const research = p.review_flags.map((f) => f.code);
      const codes = [...research, ...ourNep(h, research), ...p.missing_flags.map((l) => flagCode(l).code)];
      return m.project_id !== pid || m.title !== title || ix.offices[oi]?.name !== m.office || ix.regions[ri] !== m.region || String(amt) !== m.amount_php
        || [...new Set(codes)].sort().join() !== fi.map((i) => ix.flags[i].code).sort().join()
        || NAMED_TYPES.filter((_, i) => mask & (1 << i)).join() !== p.named_present.join() || nf !== p.senate_files + p.proposal_files + p.late_files + p.portal_files
        || from !== ((p.senate_files > 0 ? 1 : 0) | (p.proposal_files > 0 ? 2 : 0) | (p.late_files > 0 ? 4 : 0) | (p.portal_files > 0 ? 8 : 0));
    });
    check("review.json: each row's ids, title, office, region, amount, flags, documents, file count and sources are the Parquet's", rowOff.length === 0, rowOff.slice(0, 3).map((r) => r[0]).join(", "));
    // By source (2026-11-18): the House bill's documents (Senate copies) and the NEP's (DPWH Transparency).
    const maskOf = (types: readonly string[]) => NAMED_TYPES.reduce((m, t, i) => (types.includes(t) ? m | (1 << i) : m), 0);
    const srcOff = ix.rows.filter(([h, , , , , , , , mask, nf, , sMask, pMask, sFiles, pFiles, lMask, lFiles, oMask, oFiles]) => {
      if (unchecked.has(h)) return false;
      const p = pBy.get(h);
      if (!p || sMask == null || pMask == null || lMask == null || oMask == null) return true;
      const pTypes = p.proposal_types.map((t) => PROPOSAL_TYPE_MAP[t]).filter(Boolean);
      return (sMask | pMask | lMask | oMask) !== mask || pMask !== maskOf(pTypes) || (sMask & maskOf(p.senate_types)) !== maskOf(p.senate_types) || lMask !== maskOf(p.late_types)
        || oMask !== maskOf(p.portal_types) || sFiles !== p.senate_files || pFiles !== p.proposal_files || lFiles !== p.late_files || oFiles !== p.portal_files
        || (sFiles ?? 0) + (pFiles ?? 0) + (lFiles ?? 0) + (oFiles ?? 0) !== nf;
    });
    check("review.json: each row's key documents and files by source (Senate copies, DPWH Transparency, late documents, House portal) add up to its own", srcOff.length === 0, srcOff.slice(0, 3).map((r) => r[0]).join(", "));
    const nOff = ix.flags.filter((f, i) => f.n !== ix.rows.filter((r) => r[7].includes(i)).length || flagFamily(f.code) !== f.family);
    check(`review.json: all ${ix.flags.length} flags' counts and families hold`, nOff.length === 0, nOff.map((f) => f.code).join(", "));
    const nOf = (code: string) => ix.flags.find((f) => f.code === code)?.n ?? -1;
    // SCICOM (src/lib/hgab-scicom.ts, 2026-12-28), for the team's report only: the pinned workbook, its entries tied again
    // here from the Parquet's rows (the unchecked lines from review.json, which the unchecked check holds to the bill),
    // against scicom.json; and none of it in the public project list.
    const scEntries = await readScicom(resolve(dir, "sources", SCICOM_SOURCE.dir, SCICOM_SOURCE.file));
    const scRows: ScicomRow[] = [
      ...pFull.map((p) => ({ hgab_id: p.hgab_id, title: meta.get(p.hgab_id)?.title ?? "", amount: Number(meta.get(p.hgab_id)?.amount_php), proposal_code: p.proposal_code })),
      ...ix.rows.filter((r) => unchecked.has(r[0])).map((r) => ({ hgab_id: r[0], title: r[2], amount: r[6], proposal_code: null })),
    ];
    const sc = tieScicom(scEntries, scRows);
    const scTiedRows = new Set(sc.ties.map((t) => t.hgab_id));
    check("SCICOM: not in review.json (the report and the reviewer add them from scicom.json)",
      ix.flags.every((f) => f.family !== "scicom" && f.source !== "scicom" && !f.code.startsWith("scicom-")));
    const scPath = resolve(o.out, SCICOM_INDEX_PATH);
    check("documents/scicom.json present", existsSync(scPath));
    if (existsSync(scPath)) {
      const S = readJson<ScicomIndex>(scPath);
      const tieOf = new Map(sc.ties.map((t) => [t.entry.sheet_row, t])), untiedOf = new Map(sc.untied.map((u) => [u.entry.sheet_row, u]));
      const entOff = S.entries.filter((x) => {
        const t = tieOf.get(x.sheet_row), u = untiedOf.get(x.sheet_row), e = scEntries.find((y) => y.sheet_row === x.sheet_row);
        return !e || !!t === !!u || (t?.hgab_id ?? null) !== x.hgab_id || (t?.how ?? null) !== x.how || x.flag !== scicomFlag(x.reason)?.code
          || e.code !== x.code || e.title !== x.title || e.amount !== x.amount || e.reason !== x.reason || (!x.hgab_id && !x.note);
      });
      check(`SCICOM: the pinned workbook's ${scEntries.length} entries (sheet ${SCICOM_SOURCE.sheet}) are scicom.json's, each tied as recomputed here: ${sc.ties.length} to ${scTiedRows.size} House bill rows, ${sc.untied.length} untied, each with why`,
        S.entries.length === scEntries.length && S.source.sha256 === SCICOM_SOURCE.sha256 && entOff.length === 0
        && S.totals.entries === scEntries.length && S.totals.tied === sc.ties.length && S.totals.untied === sc.untied.length && S.totals.rows === scTiedRows.size,
        entOff.slice(0, 3).map((x) => `row ${x.sheet_row}`).join(", "));
      const amt = new Map(scRows.map((r) => [r.hgab_id, r.amount]));
      const reasonOff = SCICOM_FLAGS.filter((f) => {
        const r = S.reasons.find((x) => x.flag === f.code), xs = S.entries.filter((x) => x.flag === f.code);
        const rows = new Set(xs.flatMap((x) => (x.hgab_id ? [x.hgab_id] : [])));
        return !r || r.entries !== xs.length || r.tied !== xs.filter((x) => x.hgab_id).length || r.rows !== rows.size
          || r.php !== [...rows].reduce((t, h) => t + (amt.get(h) ?? NaN), 0) || r.scicom_php !== xs.reduce((t, x) => t + x.amount, 0);
      });
      check("SCICOM: each reason's entries, ties, rows and budget hold", reasonOff.length === 0, reasonOff.map((f) => f.code).join(", "));
      // The report's copy of the project list (withScicom): the five flags after the others, each on exactly its rows.
      const R = withScicom(ix, S), rf = R.flags.slice(ix.flags.length);
      const mergeOff = SCICOM_FLAGS.filter((f, k) => {
        const i = ix.flags.length + k, want = new Set(S.entries.filter((x) => x.flag === f.code && x.hgab_id).map((x) => x.hgab_id!));
        const got = new Set(R.rows.filter((r) => r[7].includes(i)).map((r) => r[0]));
        return rf[k]?.code !== f.code || rf[k].family !== "scicom" || rf[k].source !== "scicom" || rf[k].n !== want.size || got.size !== want.size || [...want].some((h) => !got.has(h));
      });
      check("SCICOM: the project list with SCICOM added (withScicom, as the report and the reviewer do) has the five flags on exactly the rows tied, and leaves review.json's other rows and flags as they are",
        mergeOff.length === 0 && R.rows.length === ix.rows.length && R.rows.every((r, j) => scTiedRows.has(r[0]) || r === ix.rows[j]) && ix.flags.every((f, j) => R.flags[j] === f),
        mergeOff.map((f) => f.code).join(", "));
      const ms = (man as { scicom?: { sha256: string; entries: number; tied: number; untied: number; rows: number } }).scicom;
      check("SCICOM: the manifest's record is scicom.json's", !!ms && ms.entries === S.totals.entries && ms.tied === S.totals.tied && ms.untied === S.totals.untied && ms.rows === S.totals.rows);
      // The project list's change note (REVIEW_DATA_CHANGES, the reviewer and the report) gives these figures in words, and
      // a tied line by its House bill title and amount; the report's own note (its SCICOM page) the untied and hand ties.
      const n0 = (v: number) => v.toLocaleString("en-US");
      const scNote = REVIEW_DATA_CHANGES.find((c) => c.text.includes("“Flagged by SCICOM”"))?.text ?? "";
      const scWant = [`${n0(S.totals.tied)} of its ${n0(S.totals.entries)} entries`, `${n0(S.totals.rows)} House bill lines (₱${(S.totals.php / 1e9).toFixed(1)}B)`,
        `the other ${n0(S.totals.untied)}`, ...S.reasons.map((r) => `${r.label.toLowerCase()} (${n0(r.rows)}`)];
      const scExample = S.entries.some((x) => {
        const r = x.hgab_id ? scRows.find((y) => y.hgab_id === x.hgab_id) : undefined;
        return !!r && scNote.includes(`${r.title} (₱${(r.amount / 1e6).toFixed(1)}M) is one, under ${SCICOM_FLAGS.find((f) => f.code === x.flag)!.label.toLowerCase().replace(/^calculated to have /, "")}`);
      });
      check("SCICOM: the project list's change note (REVIEW_DATA_CHANGES) gives the build's figures, and a line it flags by its House bill title and amount",
        scWant.every((w) => scNote.includes(w)) && scExample, [...scWant.filter((w) => !scNote.includes(w)), ...(scExample ? [] : ["the example"])].join("; "));
      const rpNote = SCICOM_REPORT_CHANGES.map((c) => c.text).join(" ");
      const rpWant = [`the ${n0(S.totals.untied)} not in the House bill`, `the ${n0(S.entries.filter((x) => x.how === "reviewed").length)} we tied by hand`];
      check("SCICOM: the report's own change note (SCICOM_REPORT_CHANGES) gives the untied and hand-tied counts", rpWant.every((w) => rpNote.includes(w)), rpWant.filter((w) => !rpNote.includes(w)).join("; "));
    }
    // Ours counts the unchecked lines too; the comparison is on the research site's rows.
    const oursUnchecked = ix.rows.filter((r) => unchecked.has(r[0]) && r[7].some((i) => ix.flags[i].code === OUR_NEP_FLAGS.houseOnly.code)).length;
    const theirs = nOf('potential-nep-insertion'), ours = nOf(OUR_NEP_FLAGS.houseOnly.code) - oursUnchecked, dis = nOf(OUR_NEP_FLAGS.disagree.code);
    const both = ix.rows.filter((r) => { const cs = r[7].map((i) => ix.flags[i].code); return cs.includes('potential-nep-insertion') && cs.includes(OUR_NEP_FLAGS.houseOnly.code); }).length;
    check(`our NEP comparison beside the research site's: ${ours.toLocaleString('en-US')} House-only lines, ${theirs.toLocaleString('en-US')} research insertion flags, ${dis.toLocaleString('en-US')} where they disagree (= ours + theirs − 2 × both)`,
      ours > 6_000 && dis === ours + theirs - 2 * both && ix.flags.filter((f) => f.source === 'bettergov').every((f) => f.code.startsWith('missing-') || f.note), `both ${both}`);
    // Automatic review, recomputed here from each row's documents and files.
    const auto = ix.auto;
    const want = ix.rows.filter((r) => r[8] === 0 && r[9] === 0 && !unchecked.has(r[0])).map((r) => r[0]);
    const autoOk = !!auto && auto.method === AUTO_REVIEW.method && Object.keys(auto.rows).length === want.length
      && want.every((h) => auto.rows[h]?.r.length === 1 && auto.rows[h].s === autoScore(['no-key-documents']))
      && auto.rules.length === AUTO_REVIEW.rules.length && auto.rules.every((r) => r.team_flags.every((id) => /^RF-\d{3}$/.test(id)));
    check(`automatic review: the ${want.length.toLocaleString('en-US')} lines with none of the 5 key documents and no file are auto-reviewed, score ${autoScore(['no-key-documents'])}, and no others (none of the unchecked)`, autoOk);
    // The unchecked lines: every House bill DPWH line the research site doesn't cover, each once, under its own id, as the
    // bill has it, with nothing found because nothing was looked for.
    const ourAll = new Map((await rows<{ id: string; title: string; office: string; pap: string | null; hgab3_php: string; hgab3_page: number; trace: string }>(c,
      "SELECT id, title, coalesce(office, '') office, pap, hgab3_php::VARCHAR hgab3_php, hgab3_page, trace FROM doc_ours WHERE hgab3_php > 0")).map((r) => [r.id, r]));
    const covered = new Set(pFull.map((p) => meta.get(p.hgab_id)?.project_id));
    const wantUnchecked = [...ourAll.values()].filter((r) => !covered.has(r.id));
    const uncheckedOff = ix.rows.filter((r) => unchecked.has(r[0])).filter(([h, pid, title, oi, , , amt, fi, mask, nf, from, sm, pm, sf, pf]) => {
      const o = ourAll.get(pid);
      return !o || covered.has(pid) || uncoveredId(pid, o.hgab3_page) !== h || o.title !== title || ix.offices[oi]?.name !== o.office || String(amt) !== o.hgab3_php
        || [mask, nf, from, sm, pm, sf, pf].some((x) => x !== 0) || !!auto?.rows[h]
        || fi.map((i) => ix.flags[i].code).join() !== (HOUSE_ONLY_TRACES.includes(o.trace) ? OUR_NEP_FLAGS.houseOnly.code : '');
    });
    check(`unchecked: the ${wantUnchecked.length.toLocaleString('en-US')} House bill DPWH lines outside the research site's coverage are in, each once under its own id, as the bill has them, with no documents counted and no automatic review`,
      unchecked.size === wantUnchecked.length && uncheckedOff.length === 0 && wantUnchecked.every((r) => unchecked.has(uncoveredId(r.id, r.hgab3_page) ?? '')),
      `${unchecked.size} vs ${wantUnchecked.length}; off: ${uncheckedOff.slice(0, 3).map((r) => r[0]).join(", ")}`);
    // The bicam stage (2026-12-28): each row's change, recomputed from the House-stage snapshot and the rows above; each
    // flag's House-stage and bicam counts; and bicam.parquet, line by line from the bicam report's DPWH lines.
    const before = readJson<ReviewIndex>(resolve(dir, hp.before.file));
    const beforeBy = new Map(before.rows.map((r) => [r[0], r]));
    const lines = await rows<{ id: string; move: string; bicam_php: string | null }>(c, `SELECT id, move, bicam_php::VARCHAR bicam_php FROM read_parquet('${q(resolve(dir, hp.bicam.file))}')`);
    const lineBy = new Map(lines.map((l) => [l.id, l]));
    const B = ix.bicam;
    const inBicam = new Set<string>();
    const stageOff = !B ? ["no bicam block"] : ix.rows.filter((r) => {
      const v = B.rows[r[0]], b = beforeBy.get(r[0]), l = lineBy.get(`dpwh:${r[1]}`);
      if (!v || !b || !l) return true;
      if (!OUT_OF_BICAM.has(l.move)) inBicam.add(r[0]);
      const bAuto = !!before.auto?.rows[r[0]];
      const want: BicamChange = unchecked.has(r[0]) ? "unchecked" : bicamChange({ docs: b[8], files: b[9], auto: bAuto }, { docs: r[8], files: r[9], auto: !!auto?.rows[r[0]] });
      return B.changes[v[0]] !== want || v[1] !== b[8] || v[2] !== b[9] || v[3] !== (bAuto ? 1 : 0)
        || (l.move === "same" ? v[4] !== -1 : B.moves[v[4]] !== l.move) || v[5] !== (l.bicam_php == null ? null : Number(l.bicam_php));
    }).map((r) => r[0]);
    check(`bicam stage: every row's change since the House stage, its documents then, and the bicam report's move (${inBicam.size.toLocaleString("en-US")} rows in the bicam version)`,
      stageOff.length === 0 && !!B && B.changes.join() === BICAM_CHANGES.join() && B.house_stage.md5 === hp.before.md5 && B.bicam_source.md5 === hp.bicam.md5, stageOff.slice(0, 3).join(", "));
    const beforeN = new Map(before.flags.map((f) => [f.code, f.n]));
    const nStageOff = ix.flags.filter((f, i) => f.n_house !== (beforeN.get(f.code) ?? 0) || f.n_bicam !== ix.rows.filter((r) => inBicam.has(r[0]) && r[7].includes(i)).length);
    check("bicam stage: each flag's House-stage count is the snapshot's, and its bicam count the rows in the bicam version that carry it", nStageOff.length === 0, nStageOff.slice(0, 3).map((f) => f.code).join(", "));
    // The project list's change note for the bicam stage gives these figures in words: keep them true.
    const fmt = (v: number) => v.toLocaleString("en-US");
    const hpm = readJson<{ house_portal: { files_listed: number; folders: number; files_added: number; senate_folders_tied: number; senate_folders_moved: unknown[] } }>(M).house_portal;
    const pow = ix.flags.find((f) => f.code === "missing-pow");
    const stageNote = REVIEW_DATA_CHANGES.find((c) => c.date === PORTAL_SOURCE.received && c.text.startsWith("Updated for the bicam stage"))?.text ?? "";
    const stageWant = [`${fmt(hpm.files_listed)} files`, `${fmt(hpm.folders)}`, `${fmt(hpm.files_added)} of them`, `${fmt(hpm.senate_folders_tied)} Senate folders`, `moved ${fmt(hpm.senate_folders_moved.length)}`,
      `from ${fmt(Object.keys(before.auto?.rows ?? {}).length)} projects to ${fmt(Object.keys(auto?.rows ?? {}).length)}`, `from ${fmt(pow?.n_house ?? -1)} to ${fmt(pow?.n ?? -1)}`];
    check("the project list's change note for the bicam stage (REVIEW_DATA_CHANGES) gives the build's figures", stageWant.every((w) => stageNote.includes(w)), stageWant.filter((w) => !stageNote.includes(w)).join("; "));
    const bdPath = resolve(o.out, BICAM_DOCUMENTS_PATH);
    check("documents/bicam.parquet present", existsSync(bdPath));
    if (existsSync(bdPath)) {
      const bd = await rows<{ id: string; hgab_ids: string[]; key_docs: number; docs_mask: number; files: number; red_flag: boolean; change: string }>(c,
        `SELECT id, hgab_ids, key_docs, docs_mask, files, red_flag, change FROM read_parquet('${q(bdPath)}')`);
      const byProject = new Map<string, typeof ix.rows>();
      for (const r of ix.rows) byProject.set(r[1], [...(byProject.get(r[1]) ?? []), r]);
      const keys = (m: number) => NAMED_TYPES.reduce((n, _, i) => n + ((m >> i) & 1), 0);
      const bdOff = bd.filter((d) => {
        const rs = d.id.startsWith("dpwh:") ? byProject.get(d.id.slice(5)) ?? [] : [];
        if (!rs.length) return d.change !== "new_in_bicam" || d.files !== 0 || d.red_flag || d.hgab_ids.length !== 0;
        const mask = rs.reduce((m, r) => m | r[8], 0);
        return d.hgab_ids.join() !== rs.map((r) => r[0]).join() || d.docs_mask !== mask || d.key_docs !== keys(mask) || d.files !== rs.reduce((n, r) => n + r[9], 0)
          || d.red_flag !== rs.every((r) => !!auto?.rows[r[0]]) || !rs.some((r) => B && B.changes[B.rows[r[0]][0]] === d.change);
      });
      check(`bicam.parquet: one row per bicam DPWH line (${lines.length.toLocaleString("en-US")}), a House project's documents and red flag as review.json has them`,
        bd.length === lines.length && new Set(bd.map((d) => d.id)).size === bd.length && bd.every((d) => lineBy.has(d.id)) && bdOff.length === 0, bdOff.slice(0, 3).map((d) => d.id).join(", "));
    }
    // documents/bicam-update.json (the report's Bicam update page): the manifest's House portal record, as lists.
    const buPath = resolve(o.out, BICAM_UPDATE_PATH);
    check("documents/bicam-update.json present", existsSync(buPath));
    if (existsSync(buPath)) {
      const bu = readJson<BicamUpdate>(buPath);
      const hm = readJson<{ house_portal: {
        folders: number; listing_without_code: number; files_listed: number; files_failed: number; same_as_senate_copy: number; files_added: number; rows_with_files: number;
        folders_tied: Record<"title_amount" | "title" | "senate_tie", number>; folders_untied: string[]; senate_folders_tied: number;
        senate_folders_moved: { code: string; from: string; to: string }[]; read_pow_overrides_portal: { code: string; portal: string; pow: string }[];
      } }>(M).house_portal;
      const portalSame = (["folders", "listing_without_code", "files_listed", "files_failed", "same_as_senate_copy", "files_added", "rows_with_files"] as const)
        .every((k) => bu.portal[k] === hm[k]);
      const tiesSame = bu.ties.title_amount === hm.folders_tied.title_amount && bu.ties.title === hm.folders_tied.title && bu.ties.senate_tie === hm.folders_tied.senate_tie
        && bu.ties.untied === hm.folders_untied.length && bu.untied.map((x) => x.code).join() === hm.folders_untied.map((x) => x.slice(0, 5)).join();
      const senateBy = new Map<string, typeof fRows>();
      for (const f of fRows) if (f.source === "senate") senateBy.set(f.folder_code, [...(senateBy.get(f.folder_code) ?? []), f]);
      const movedSame = bu.moved.length === hm.senate_folders_moved.length
        && bu.moved.every((m, i) => m.code === hm.senate_folders_moved[i].code && m.from === hm.senate_folders_moved[i].from && m.to === hm.senate_folders_moved[i].to)
        && bu.moved.every((m) => (senateBy.get(m.code) ?? []).every((f) => f.hgab_id === m.to));
      const tiedSame = bu.tied.length === hm.senate_folders_tied
        && bu.tied.every((t) => { const fs = senateBy.get(t.code) ?? []; return fs.length === t.files && fs.every((f) => f.hgab_id === t.hgab_id); });
      const powSame = JSON.stringify(bu.kept_by_pow) === JSON.stringify(hm.read_pow_overrides_portal);
      const houseIds = new Set(ix.rows.map((r) => r[1]));
      const extra = lines.filter((l) => l.bicam_php != null && !(l.id.startsWith("dpwh:") && houseIds.has(l.id.slice(5))));
      const extraAmt = extra.reduce((s, l) => s + Number(l.bicam_php), 0);
      const byMoveOk = Object.values(bu.extra_lines.by_move).reduce((s, x) => s + x.lines, 0) === bu.extra_lines.lines
        && Object.values(bu.extra_lines.by_move).reduce((s, x) => s + x.amount_php, 0) === bu.extra_lines.amount_php;
      check(`bicam-update.json: the House portal's totals and ties, the ${bu.moved.length} moved and ${bu.tied.length.toLocaleString("en-US")} newly tied Senate folders (on the rows files.parquet has them), the ${bu.kept_by_pow.length} kept by our POW reading, the ${bu.untied.length} untied folders, and the ${extra.length.toLocaleString("en-US")} bicam lines outside the House bill`,
        portalSame && tiesSame && movedSame && tiedSame && powSame && bu.extra_lines.lines === extra.length && bu.extra_lines.amount_php === extraAmt && byMoveOk,
        JSON.stringify({ portalSame, tiesSame, movedSame, tiedSame, powSame, extra: [bu.extra_lines.lines, extra.length], byMoveOk }));
      // The report's change note for the bicam update gives these figures in words: keep them true.
      const kept = [...inBicam];
      const bicamWant = [`${fmt(bu.moved.length)} Senate folders moved`, `${fmt(bu.tied.length)} tied`, `${fmt(bu.kept_by_pow.length)} kept`, `${fmt(bu.untied.length)} portal folders`,
        `bicam version (${fmt(inBicam.size)} projects`, `${fmt(Object.keys(before.auto?.rows ?? {}).length)} projects marked then, ${fmt(Object.keys(auto?.rows ?? {}).length)} now`,
        `(${fmt(kept.filter((h) => before.auto?.rows[h]).length)} and ${fmt(kept.filter((h) => auto?.rows[h]).length)} in the bicam version)`];
      const bicamNote = BICAM_REPORT_CHANGES.map((x) => x.text).join(" ");
      check("the report's change note for the bicam update (BICAM_REPORT_CHANGES) gives the build's figures", bicamWant.every((w) => bicamNote.includes(w)), bicamWant.filter((w) => !bicamNote.includes(w)).join("; "));
      check("bicam-update.json: the snapshot it names is the House stage review.json compares with",
        bu.snapshot.dir === HOUSE_SNAPSHOT_DIR && bu.snapshot.review_md5 === hp.before.md5 && bu.snapshot.built_at === before.built_at);
    }
    // The House stage snapshot, published beside the data so the report can show it: as it was on 2026-12-06.
    const snapDir = resolve(o.out, HOUSE_SNAPSHOT_DIR);
    if (existsSync(snapDir)) {
      const sm = readJson<{ outputs: Record<string, { md5: string }> }>(resolve(snapDir, "manifest.json"));
      const snapOk = md5(resolve(snapDir, "review.json")) === hp.before.md5
        && ["projects.parquet", "files.parquet"].every((f) => md5(resolve(snapDir, f)) === sm.outputs[f]?.md5)
        && existsSync(resolve(snapDir, "detail")) && existsSync(resolve(snapDir, "downloads/house-bill-2027-dpwh-dataset.zip"));
      check(`the House stage snapshot (${HOUSE_SNAPSHOT_DIR}): its review.json is the House stage review.json, its Parquet files its manifest's`, snapOk);
    }
    const deo = ix.offices.filter((x) => /Engineering Office/i.test(x.name) && (!x.districts.length || x.tier !== (x.districts.length === 1 ? "A" : "B")));
    check("review.json: every DPWH engineering office names the legislative districts it serves, lone or shared", deo.length === 0, deo.map((x) => x.name).join(", "));
    // The late documents (late.json), for the team's report.
    const lPath = resolve(o.out, LATE_INDEX_PATH);
    check("documents/late.json present", existsSync(lPath));
    if (existsSync(lPath)) {
      const L = readJson<LateIndex>(lPath);
      const listsOk = LATE_LISTS.every(({ key }) => {
        const l = L.lists.find((x) => x.key === key), rs = L.rows.filter((r) => r.list === key);
        return !!l && l.rows === LATE_ROW_COUNTS[key] && rs.length === l.rows && l.rows === l.matched + l.same_as_row + l.unmatched
          && l.projects === new Set(rs.flatMap((r) => r.hgab_ids)).size;
      });
      const ids = L.rows.flatMap((r) => r.hgab_ids);
      const inTwo = LATE_LISTS.flatMap(({ key }) => [...new Set(L.rows.filter((r) => r.list === key).flatMap((r) => r.hgab_ids))]);
      check(`late.json: every list has the rows its source has (${LATE_LISTS.map(({ key }) => `${key} ${LATE_ROW_COUNTS[key]}`).join(", ")}), each tied, a repeat or unmatched, and its projects counted once`,
        listsOk && L.totals.rows === L.rows.length && L.totals.projects === new Set(ids).size && L.projects.length === L.totals.projects && inTwo.length === new Set(inTwo).size,
        `${L.totals.projects} projects`);
      // At the House stage (review.json as published on 2026-12-06): the late update's own before and after.
      const houseStage = readJson<ReviewIndex>(resolve(dir, hp.before.file));
      const rowBy = new Map(houseStage.rows.map((r) => [r[0], r]));
      const afterOff = L.projects.filter((p) => {
        const r = rowBy.get(p.hgab_id);
        return !r || p.after.docs !== r[8] || p.after.files !== r[9] || p.after.auto !== !!houseStage.auto?.rows[p.hgab_id] || p.late_files !== (r[16] ?? 0) || p.late_docs !== (r[15] ?? 0)
          || p.before.files !== r[9] - (r[16] ?? 0) || p.before.docs !== ((r[11] ?? 0) | (r[12] ?? 0)) || p.before.auto !== (p.before.docs === 0 && p.before.files === 0)
          || p.rows.some((i) => !L.rows[i]?.hgab_ids.includes(p.hgab_id));
      });
      check("late.json: each project's documents and automatic review after are the House stage's, and before are without its late files", afterOff.length === 0, afterOff.slice(0, 3).map((p) => p.hgab_id).join(", "));
      const lateRowFiles = new Map<string, number>();
      for (const f of lateF) lateRowFiles.set(f.hgab_id, (lateRowFiles.get(f.hgab_id) ?? 0) + 1);
      check("late.json: the projects with late files are exactly those files.parquet ties them to",
        [...lateRowFiles].every(([h, k]) => L.projects.find((p) => p.hgab_id === h)?.late_files === k) && L.projects.filter((p) => p.late_files > 0).length === lateRowFiles.size);
      // The report's change note gives these figures in words: keep them true.
      // The note was written at the House stage: its "now" is the House-stage snapshot's automatic review (2,091).
      const t = L.totals, autoNow = Object.keys(houseStage.auto?.rows ?? {}).length, gained = L.projects.filter((p) => p.late_files > 0).length;
      const fmt = (v: number) => v.toLocaleString("en-US");
      const note = LATE_REPORT_CHANGES[0].text;
      const want = [`${fmt(t.rows)} rows`, `${fmt(t.projects)} House bill projects`, `₱${(t.budget_php / 1e9).toFixed(1)}B`, `${fmt(t.published)} PDFs`,
        `the ${fmt(gained)} projects`, `${fmt(t.auto_before - t.auto_after)} of them`, `from ${fmt(autoNow + t.auto_before - t.auto_after)} projects to ${fmt(autoNow)}`];
      check("the report's change note (LATE_REPORT_CHANGES) gives late.json's figures", want.every((w) => note.includes(w)), want.filter((w) => !note.includes(w)).join("; "));
    }
    // Detail shards: every row in its shard, with exactly its files and flags.
    const shardCache = new Map<string, ReviewDetailShard | null>();
    const shard = (p: string) => { if (!shardCache.has(p)) { const f = resolve(o.out, p); shardCache.set(p, existsSync(f) ? readJson<ReviewDetailShard>(f) : null); } return shardCache.get(p); };
    const urlsBy = new Map<string, string[]>();
    for (const f of fRows) urlsBy.set(f.hgab_id, [...(urlsBy.get(f.hgab_id) ?? []), f.url]);
    const norm = (f: { code: string; label: string; value: number | string | null; evidence: string[] }) => [f.code, f.label, f.value == null ? null : Number(f.value), f.evidence];
    const detOff = pFull.filter((p) => {
      const d = shard(detailShardPath(parseHgabId(p.hgab_id)!.seq))?.[p.hgab_id];
      return !d || d.files.map((f) => f[5]).sort().join() !== (urlsBy.get(p.hgab_id) ?? []).sort().join()
        || JSON.stringify(d.flags.map(norm)) !== JSON.stringify(p.review_flags.map(norm)) || d.missing_upstream.join() !== p.missing_flags_upstream.join();
    });
    check(`detail shards (${shardCache.size}): every row in its shard with exactly its files, flags and evidence`, detOff.length === 0, detOff.slice(0, 3).map((p) => p.hgab_id).join(", "));
    check("detail shards: no SCICOM entries (the report and the reviewer read them from scicom.json)", [...shardCache.values()].every((sh) => Object.values(sh ?? {}).every((d) => !("scicom" in d))));
    const uncheckedDetailOff = [...unchecked].filter((h) => {
      const d = shard(detailShardPath(parseHgabId(h)!.seq))?.[h];
      return !d || d.files.length > 0 || d.flags.length > 0 || d.join_method !== "not_covered" || !d.notes.includes("documents_not_checked");
    });
    check(`detail shards: each unchecked line has its own entry, with no files, flags or evidence`, uncheckedDetailOff.length === 0, uncheckedDetailOff.slice(0, 3).join(", "));
    const extra = [...shardCache.values()].reduce((s, x) => s + Object.keys(x ?? {}).length, 0);
    check("detail shards hold no other rows", extra === pFull.length + unchecked.size, String(extra));
  }

  check("more rows are complete with our links than upstream, and none fewer except where a reviewed folder moved away",
    pFull.filter((p) => p.complete).length > pFull.filter((p) => p.complete_upstream).length && dropped.length === 0, dropped.slice(0, 3).map((p) => p.hgab_id).join(", "));
}
