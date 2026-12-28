/**
 * The House transparency portal's index (src/lib/hgab-house-portal.ts): its folders, and the House bill row each is
 * for. Used by build-hgab-documents.ts and verify-hgab-documents.ts.
 *
 * A folder is tied to the House bill row with its exact title (letters and digits) and amount, when exactly one row has
 * them; else to the one row with its title; else to the row our Senate copies tied it to; else to nothing (reported).
 */
import { readFileSync } from "node:fs";

export interface PortalDoc { file_name: string; label: string; status: string; path: string; portal_folder: string; document_url: string; size_bytes: number | null; sha256: string | null }
export interface PortalFolder { code: string; title: string; amount: number; region: string | null; listing_page: number; docs: PortalDoc[]; failed: number }
interface RawEntry {
  code: string | null; title: string; amount_php: string; region: string | null; listing_page: number;
  documents?: { file_name: string; label: string; status: string; path: string; portal_folder: string; document_url: string; size_bytes?: number | null; sha256?: string | null }[];
}

/** Letters and digits only, as build-hgab-documents.ts folds titles. */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "");

export interface PortalRead {
  folders: PortalFolder[];
  /** Listing entries without a folder code (no project page, no documents). */
  without_code: number;
}

export function readPortal(path: string): PortalRead {
  const raw = JSON.parse(readFileSync(path, "utf8")) as RawEntry[];
  if (!Array.isArray(raw)) throw new Error(`${path}: not a list`);
  const folders: PortalFolder[] = [];
  let withoutCode = 0;
  const seen = new Set<string>();
  for (const e of raw) {
    if (!e.code) { withoutCode++; continue; }
    const m = /^2027DPWH-HGAB-(\d{5})$/.exec(e.code);
    if (!m) throw new Error(`portal: unexpected folder code ${e.code}`);
    if (seen.has(m[1])) throw new Error(`portal: folder ${e.code} listed twice`);
    seen.add(m[1]);
    const docs = (e.documents ?? []).map((d) => ({
      file_name: d.file_name, label: d.label, status: d.status, path: d.path, portal_folder: d.portal_folder, document_url: d.document_url,
      size_bytes: d.size_bytes ?? null, sha256: d.sha256 ?? null,
    }));
    for (const d of docs) {
      if (d.status !== "downloaded") continue;
      let host = "";
      try { host = new URL(d.document_url).host; } catch { /* checked below */ }
      if (host !== "hgab-transparency-portal.congress.gov.ph") throw new Error(`portal: ${e.code} file ${d.file_name} links outside the portal (${d.document_url})`);
      if (!d.path.includes(`/${e.code}/`)) throw new Error(`portal: ${e.code} file ${d.file_name} sits in another folder (${d.path})`);
    }
    folders.push({
      code: m[1], title: e.title, amount: Math.round(Number(e.amount_php)), region: e.region, listing_page: e.listing_page,
      docs: docs.filter((d) => d.status === "downloaded"), failed: docs.filter((d) => d.status !== "downloaded").length,
    });
  }
  return { folders, without_code: withoutCode };
}

export type PortalTieHow = "title_amount" | "title" | "senate_tie";
export interface PortalTie { code: string; projectId: string; how: PortalTieHow }

/**
 * Each folder's House bill row (our project id), by the rule above. `ours` are our House bill rows (id, title, amount);
 * `senateTie` the project id our Senate copies tied each folder to before.
 */
export function tiePortal(folders: readonly PortalFolder[], ours: readonly { id: string; title: string; amount: number }[], senateTie: ReadonlyMap<string, string>) {
  const byTitleAmount = new Map<string, string[]>(), byTitle = new Map<string, string[]>();
  for (const o of ours) {
    const t = fold(o.title), ta = `${t}|${o.amount}`;
    byTitleAmount.set(ta, [...(byTitleAmount.get(ta) ?? []), o.id]);
    byTitle.set(t, [...(byTitle.get(t) ?? []), o.id]);
  }
  const ties = new Map<string, PortalTie>();
  const untied: PortalFolder[] = [];
  for (const f of folders) {
    const t = fold(f.title);
    const exact = byTitleAmount.get(`${t}|${f.amount}`) ?? [];
    const titled = byTitle.get(t) ?? [];
    const prior = senateTie.get(f.code);
    if (exact.length === 1) ties.set(f.code, { code: f.code, projectId: exact[0], how: "title_amount" });
    else if (exact.length === 0 && titled.length === 1) ties.set(f.code, { code: f.code, projectId: titled[0], how: "title" });
    else if (prior) ties.set(f.code, { code: f.code, projectId: prior, how: "senate_tie" });
    else untied.push(f);
  }
  return { ties, untied };
}
