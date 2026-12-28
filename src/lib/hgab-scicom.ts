/**
 * SCICOM's flagged DPWH projects (Jason, 2026-12-28: "These are some feedback/flags by the scientific community, can we
 * factor these in if you can find them? Then have a separate label 'Flagged by SCICOM'").
 *
 * SCICOM's workbook (received 2026-12-28, kept in data/hgab/2027/documents/sources/scicom/) lists DPWH projects it
 * eliminated, each with its reason, DPWH Transparency's proposal code (or its own number), title and amount. It names
 * a House bill row for each ("from code" or "from exact title"), which is wrong for some (a retarding basin given a
 * multi-purpose building's row). So we tie each entry to a House bill DPWH row on our own evidence (tieScicom): the
 * proposal code our DPWH Transparency pairing gives the row, the title without its program heading, the amount and the
 * stations; the rest are settled by hand (SCICOM_REVIEWS), each with its reason, or left untied when the House bill
 * has no such project. A tied row carries the reason's flag (SCICOM_FLAGS, family "Flagged by SCICOM").
 *
 * Shown in the team's report only (the maintainer, 2026-12-28: "Only display it in the review report"): the builder
 * writes documents/scicom.json and nothing else, and the report adds the flags to its own copy of the project list
 * (withScicom). The public reviewer, review.json, the detail shards and the dataset have none of it.
 *
 * Pure: the builder, the verifier, the report and the tests use it (the workbook is read by scripts/hgab-scicom/).
 */
import type { ReviewIndex, ReviewIndexFlag } from './hgab-documents';
import type { PageChange } from './page-changes';

export const SCICOM_SOURCE = {
  name: 'SCICOM',
  /** When the workbook reached us (Asia/Manila). */
  received: '2026-12-28',
  /** Under documents/sources/. */
  dir: 'scicom',
  file: 'Flagged_DPWH_BetterGov_v2.xlsx',
  sha256: '93cb42b9f1d33d2b29ca5c02b1704f319eab43834c6d9ad945e848272070b293',
  /** The sheet with the final list (all batches; the workbook's other sheets are its earlier cuts). */
  sheet: 'DPWH_final_filled',
} as const;

/** documents/scicom.json (ScicomIndex): every entry, the row it ties to (or why none), and the counts by reason. */
export const SCICOM_INDEX_PATH = 'documents/scicom.json';
/** The label, on the report's pages (FLAG_FAMILIES has the same for the family). */
export const SCICOM_LABEL = 'Flagged by SCICOM';
export const SCICOM_SCHEMA = 1;

/** One flag per SCICOM reason, in the workbook's words; the family's label is "Flagged by SCICOM". */
export const SCICOM_FLAGS = [
  { reason: 'with No Spatial Data Provided', code: 'scicom-no-spatial-data', label: 'No spatial data provided' },
  { reason: 'Calculated to Have Zero Population Served', code: 'scicom-zero-population', label: 'Calculated to have zero population served' },
  { reason: 'Duplicates', code: 'scicom-duplicate', label: 'Duplicate' },
  { reason: 'not related to Flood Mitigation', code: 'scicom-not-flood-mitigation', label: 'Not related to flood mitigation' },
  { reason: 'with Problematic Reference Documents', code: 'scicom-problematic-documents', label: 'Problematic reference documents' },
] as const;
export type ScicomFlagCode = (typeof SCICOM_FLAGS)[number]['code'];
export const scicomFlag = (reason: string) => SCICOM_FLAGS.find((f) => f.reason.toLowerCase() === reason.trim().toLowerCase()) ?? null;
/** The note on each SCICOM flag in review.json. */
export const scicomFlagNote = (reason: string) =>
  `SCICOM’s workbook (received ${SCICOM_SOURCE.received}) lists this project under “${reason}”. We tied its entry to this House bill line; the project’s page gives SCICOM’s title and amount, and how we tied it.`;

export interface ScicomEntry {
  /** Workbook row (2 = the first entry), for the record. */
  sheet_row: number;
  batch: number;
  reason: string;
  /** DPWH Transparency's proposal code (2027DPWH-Proposal-NNNNN), or batch 2's own number. */
  code: string;
  title: string;
  amount: number;
  /** The House bill row the workbook names, and how it found it. */
  their_hgab_id: string | null;
  their_method: string | null;
}

/** Titles compared: accents and mojibake folded, Brgy. → barangay, coordinates dropped, punctuation to spaces. */
export function normTitle(t: string): string {
  let s = t.replace(/Ã±/g, "n").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  s = s.replace(/\(?\s*-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\s*\)?/g, " ");
  s = s.replace(/\b(brgys?|bgy)\b\.?/g, "barangay").replace(/\bsto\b\.?/g, "santo").replace(/\bconstuction\b/g, "construction").replace(/\bstrcutures?\b/g, "structures");
  return s.replace(/[^a-z0-9]+/g, " ").trim();
}
/** Dice coefficient on character bigrams (0–1). */
export function similarity(a: string, b: string): number {
  const A = normTitle(a).replace(/ /g, ""), B = normTitle(b).replace(/ /g, "");
  if (A === B) return 1;
  if (A.length < 2 || B.length < 2) return 0;
  const grams = new Map<string, number>();
  for (let i = 0; i < A.length - 1; i++) { const g = A.slice(i, i + 2); grams.set(g, (grams.get(g) ?? 0) + 1); }
  let both = 0;
  for (let i = 0; i < B.length - 1; i++) { const g = B.slice(i, i + 2); const k = grams.get(g) ?? 0; if (k > 0) { both++; grams.set(g, k - 1); } }
  return (2 * both) / (A.length + B.length - 2);
}
/** Station and chainage marks ("Sta. 0+025", "K0002 + (-597)", "C0+350"), in order; empty when the title has none. */
export function stations(t: string): string[] {
  return [...t.matchAll(/\b(?:station|sta\.?|ch\.?|k|c)\s*0*(\d+)\s*\+\s*\(?\s*(-?\d+(?:\.\d+)?)\s*\)?/gi)].map((m) => `${Number(m[1])}+${Number(m[2])}`);
}
/**
 * Two titles name different stretches: both give stations, and neither the first nor the last is the same. A stretch
 * the House bill lengthened or shortened keeps one end ("Sta. 37+738 – 39+938" and "Sta. 37+738 – 38+838"); the next
 * stretch along a river shares at most a boundary ("19+856 – 20+006" and "20+006 – 20+156").
 */
export const otherStretch = (a: string, b: string) => {
  const x = stations(a), y = stations(b);
  return x.length > 0 && y.length > 0 && x[0] !== y[0] && x[x.length - 1] !== y[y.length - 1];
};
/**
 * Program headings some workbook titles start with ("Sustainable Infrastructure Projects Alleviating Gaps (SIPAG) -
 * Flood Mitigation Structures Protecting Public Infrastructures/Facilities - Construction of Sea Wall, …"): the House
 * bill prints them as headings, not in the project's title, so they are dropped before titles are compared.
 */
const PROGRAM_HEADINGS: RegExp[] = [
  /^fy \d{4} dpwh infrastructure program/i,
  /^organizational outcome \d+\s*:/i,
  /^protect lives and properties against major floods/i,
  /^sustainable infrastructure projects alleviating gaps\s*\(sipag\)/i,
  /^convergence and special support program/i,
  /^basic infrastruc?ture program(?:\s*\(bip\))?/i,
  /^bip\b/i,
  /^construction\s*\/\s*(?:rehabilitation|maintenance) of flood mitigation (?:facilities|structures) (?:within major river basins and principal rivers|and drainage systems)/i,
  /^flood mitigation structures protecting (?:major\s*\/\s*strategic )?public (?:infrastructures?|buildings)\s*\/\s*facilities/i,
  /^multi-purpose buildings\s*\/\s*facilities to support social services/i,
  /^access roads and\/or bridges from the national road\/s leading to major\s*\/\s*strategic public buildings\s*\/\s*facilities/i,
];
export function programless(t: string): string {
  let s = t.trim();
  for (let again = true; again;) {
    again = false;
    for (const h of PROGRAM_HEADINGS) {
      const m = s.match(h);
      if (!m) continue;
      const rest = s.slice(m[0].length).replace(/^\s*[-–:,]?\s*/, "");
      if (rest) { s = rest; again = true; }
    }
  }
  return s;
}

export interface ScicomRow { hgab_id: string; title: string; amount: number; proposal_code: string | null }
export type ScicomHow = "proposal_code" | "title" | "title_amount" | "reviewed";
export interface ScicomTie { entry: ScicomEntry; hgab_id: string; how: ScicomHow; similarity: number; note?: string }
export interface ScicomUntied { entry: ScicomEntry; best: string | null; similarity: number; note: string }

/**
 * Entries settled by hand (key `${code}|${reason}`), each read against DPWH Transparency's proposal list and the House
 * bill: the row, or null when the House bill has no such project (2026-12-28).
 */
export const SCICOM_REVIEWS: Record<string, { hgab_id: string | null; note: string }> = {
  "2027DPWH-Proposal-00391|with No Spatial Data Provided": { hgab_id: "HB10858-3-0297-003467", note: "Its stretch (K0003+875 – K0002+532) lies inside this line's (K0004+(-330) – K0002+532). The line's ₱575M is proposal 00393's amount; DPWH's proposal 00391 is ₱125M." },
  "2027DPWH-Proposal-08066|with No Spatial Data Provided": { hgab_id: "HB10858-3-0357-004613", note: "The House bill's only drainage line in Sawang Calero, and DPWH has no other Sawang Calero proposal. The House bill gives ₱15M and no stations, against the proposal's ₱30M for Sta. 0+000 – 0+500." },
  "266|with Problematic Reference Documents": { hgab_id: "HB10858-3-0310-003714", note: "The House bill's only flood control line on Inguan Creek (Barangay Buga, Leon, Iloilo). It is ₱105M against SCICOM's ₱75M." },
  "2027DPWH-Proposal-31165|with No Spatial Data Provided": { hgab_id: "HB10858-3-0368-004822", note: "Same river and amount (₱300M). The House bill names it a water impounding structure along the Mananga River, and DPWH has no other ₱300M Mananga proposal." },
  "2027DPWH-Proposal-08195|with No Spatial Data Provided": { hgab_id: "HB10858-3-0312-003757", note: "Same barangay and amount (₱60M). The House bill's line is a pumping station with detention pond and flood gate in Looc, Mandaue City." },
  "2027DPWH-Proposal-33734|Calculated to Have Zero Population Served": { hgab_id: "HB10858-3-0366-004783", note: "This line's ₱352M is DPWH's proposal 00586 (₱200M, flood mitigation along the Cagayan River, Casibarag Norte) plus this ₱152M riverbank protection at the same place." },
  "2027DPWH-Proposal-33909|with No Spatial Data Provided": { hgab_id: "HB10858-3-0328-004044", note: "Same road section and stations (Taft Ave S02948LZ, K0006+188 – K0006+319) and amount (₱40M). Our DPWH Transparency pairing gives this line the same proposal code." },
  "445|with Problematic Reference Documents": { hgab_id: "HB10858-3-0331-004103", note: "The House bill's major drainage line along the Laoag–Vintar Road (₱50M). The other ₱50M major drainage line is along the Laoag–Sarrat–Piddig–Solsona Road." },
  "481|with Problematic Reference Documents": { hgab_id: "HB10858-3-0331-004109", note: "The Poblacion 1 river wall in Pasuquin (₱50M). The House bill also has river walls for Poblacion 2 and 4." },
  "2027DPWH-Proposal-28870|with No Spatial Data Provided": { hgab_id: null, note: "The House bill's Upper Marikina line is the next stretch, Sta. 20+006 – 20+156 (DPWH's proposal 28858). This stretch, Sta. 19+856 – 20+006, isn't in it. SCICOM's amount (₱150,000) is DPWH's ₱150M." },
  "2027DPWH-Proposal-10747|with No Spatial Data Provided": { hgab_id: null, note: "No House bill line for drainage in Barangay Sto. Rosario, Angeles City, at these stations. The ₱25M Sto. Entierro St. line is another project, and so are the Cluster I–IV drainage lines (other DPWH proposals)." },
  "2027DPWH-Proposal-10772|with No Spatial Data Provided": { hgab_id: null, note: "No House bill line for these Salapungan stretches. The ₱11.8M drainage line along Magalang Avenue in Salapungan is DPWH's proposal 10739; DPWH's 10772 is ₱7.11M." },
  "2027DPWH-Proposal-10752|with No Spatial Data Provided": { hgab_id: null, note: "No House bill line for drainage in Barangay Pampang, Angeles City. The workbook's row is a ₱28.2M road on Aniceto Gueco St." },
  "2027DPWH-Proposal-10771|with No Spatial Data Provided": { hgab_id: null, note: "No House bill line for drainage in Barangay Anunas at these stations. The workbook's row is the ₱90M Don Juico Avenue drainage (DPWH's proposal 10743)." },
  "2027DPWH-Proposal-21103|Calculated to Have Zero Population Served": { hgab_id: null, note: "No flood control line in Bacradal, Echague, in the House bill. The workbook's row is a ₱5M road." },
  "2027DPWH-Proposal-10135|Calculated to Have Zero Population Served": { hgab_id: null, note: "No flood control line in Zarah, San Luis, Aurora, in the House bill. The workbook's row is a ₱5M barangay hall." },
  "2027DPWH-Proposal-21109|Calculated to Have Zero Population Served": { hgab_id: null, note: "No flood control line in Dammang East, Echague, in the House bill. The workbook's row is a ₱5M multi-purpose building." },
  "2027DPWH-Proposal-21104|Calculated to Have Zero Population Served": { hgab_id: null, note: "No flood control line in Carabatan Chica or Carabatan Grande, Cauayan City, in the House bill. The workbook's row is a ₱5M multi-purpose building." },
  "2027DPWH-Proposal-29039|with No Spatial Data Provided": { hgab_id: null, note: "No La Salle Avenue drainage line in the House bill. Its ₱302.1M Bacolod drainage line names other streets (Luzuriaga, Palanca and Burgos), and the workbook's row (Araneta Avenue) is DPWH's proposal 29040." },
  "2027DPWH-Proposal-38921|Calculated to Have Zero Population Served": { hgab_id: null, note: "No breakwater at the proposed Butuan Logistical Seaport in the House bill. Its ₱350M line is the road leading to the seaport." },
  "2027DPWH-Proposal-38922|with No Spatial Data Provided": { hgab_id: null, note: "No dredging at the proposed Butuan Logistical Seaport in the House bill. Its ₱350M line is the road leading to the seaport." },
  "2027DPWH-Proposal-00342|with No Spatial Data Provided": { hgab_id: null, note: "No retarding basin in Balatas, Naga City, in the House bill. The workbook's row is a ₱60M multi-purpose building." },
  "2027DPWH-Proposal-06749|with No Spatial Data Provided": { hgab_id: null, note: "No drainage line in Tayud, Liloan, in the House bill. The workbook's row is a section of the Consolacion–Tayud–Liloan Road." },
  "2027DPWH-Proposal-06752|with No Spatial Data Provided": { hgab_id: null, note: "No drainage line in Fatima, Jubay, Liloan, in the House bill. The workbook's row is a ₱150M multi-purpose building." },
  "2027DPWH-Proposal-25321|with No Spatial Data Provided": { hgab_id: null, note: "No Bagamanoc flood mitigation line in the House bill. Its ₱150M Catanduanes line of this kind is for Baras (DPWH's proposal 25322)." },
  "2027DPWH-Proposal-36471|with No Spatial Data Provided": { hgab_id: null, note: "No spillway in Magsaysay, San Antonio, Quezon, in the House bill. The workbook's row is a ₱20M bridge." },
  "2027DPWH-Proposal-33499|with No Spatial Data Provided": { hgab_id: null, note: "No line canal in San Antonio, San Pascual, Batangas, in the House bill. The workbook's row is a ₱10M road." },
  "2027DPWH-Proposal-07926|with No Spatial Data Provided": { hgab_id: null, note: "No Leon Kilat St. – Escaño St. drainage line in the House bill. SCICOM's amount (₱150,000) is DPWH's ₱150M." },
  "2027DPWH-Proposal-08021|with No Spatial Data Provided": { hgab_id: null, note: "No A. Gabuya St. drainage line in the House bill. Its ₱150M Cogon Pardo line is flood mitigation along Tagunol Creek, another project." },
  "2027DPWH-Proposal-11842|not related to Flood Mitigation": { hgab_id: null, note: "No slope protection at Larena Wharf in the House bill. The workbook's row is a ₱5M multi-purpose building." },
  "2027DPWH-Proposal-03219|with No Spatial Data Provided": { hgab_id: null, note: "No drainage canal in Barangay Pingit, Baler (Sta. 0+000 – 0+426), in the House bill. Its Pingit lines are the Suklayin–Pingit drainage system (proposal 03218, flagged too) and the Kinalapan flood control." },
  "2027DPWH-Proposal-08192|with No Spatial Data Provided": { hgab_id: null, note: "SCICOM's title repeats proposal 08195's (detention pond, Looc). DPWH's proposal 08192 is ₱6M of drainage at the BJMP compound, Barangay Basak, Mandaue City, and the House bill has neither as a second line." },
  "676|with Problematic Reference Documents": { hgab_id: null, note: "Three House bill lines could be it, and none says pathways: roads in Barangay Kauswagan, Cagayan de Oro City, at ₱5M, ₱5M (rehabilitation) and ₱40M." },
};
export const scicomKey = (e: Pick<ScicomEntry, "code" | "reason">) => `${e.code}|${e.reason}`;

/**
 * Each entry to one row: a hand review first; else the best-scoring row naming the same stretch, clearly ahead of the
 * next (0.05), with a title close enough: 0.9; or 0.8 with the same amount; or, the row our DPWH Transparency pairing
 * gives the proposal code, 0.75 (0.6 with the same amount). The rest stay untied.
 */
export function tieScicom(entries: readonly ScicomEntry[], rows: readonly ScicomRow[]): { ties: ScicomTie[]; untied: ScicomUntied[] } {
  const byCode = new Map<string, ScicomRow[]>();
  for (const r of rows) if (r.proposal_code) byCode.set(r.proposal_code, [...(byCode.get(r.proposal_code) ?? []), r]);
  const byId = new Map(rows.map((r) => [r.hgab_id, r]));
  const words = (t: string) => new Set(normTitle(t).split(" ").filter((w) => w.length > 3 && !GENERIC.has(w)));
  const index = new Map<string, ScicomRow[]>();
  for (const r of rows) for (const w of words(r.title)) index.set(w, [...(index.get(w) ?? []), r]);
  const ties: ScicomTie[] = [], untied: ScicomUntied[] = [];
  for (const e of entries) {
    const rv = SCICOM_REVIEWS[scicomKey(e)];
    if (rv) {
      if (rv.hgab_id) {
        const r = byId.get(rv.hgab_id);
        if (!r) throw new Error(`SCICOM_REVIEWS ${scicomKey(e)}: no row ${rv.hgab_id}`);
        ties.push({ entry: e, hgab_id: r.hgab_id, how: "reviewed", similarity: similarity(programless(e.title), r.title), note: rv.note });
      } else untied.push({ entry: e, best: null, similarity: 0, note: rv.note });
      continue;
    }
    const coded = new Set((byCode.get(e.code) ?? []).map((r) => r.hgab_id));
    // Candidates: rows sharing a distinctive word, the workbook's row, and the rows our pairing gives the proposal code.
    const cand = new Map<string, ScicomRow>();
    for (const w of words(programless(e.title))) { const rs = index.get(w) ?? []; if (rs.length <= 400) for (const r of rs) cand.set(r.hgab_id, r); }
    for (const id of [e.their_hgab_id, ...coded]) { const r = id ? byId.get(id) : undefined; if (r) cand.set(r.hgab_id, r); }
    // A row's score: its title's similarity, a little more for the same amount (0.03) and for the proposal code (0.05).
    const title = programless(e.title);
    const scored = [...cand.values()].filter((r) => !otherStretch(e.title, r.title)).map((r) => {
      const s = similarity(title, r.title), same = r.amount === e.amount, code = coded.has(r.hgab_id);
      return { r, s, same, code, score: s + (same ? 0.03 : 0) + (code ? 0.05 : 0) };
    }).sort((a, b) => b.score - a.score);
    const [top, next] = scored;
    // Clear: ahead of the next by 0.05, or the only row with the very same title.
    const exact = scored.filter((x) => x.s === 1);
    const clear = !!top && (!next || top.score - next.score >= 0.05 || (exact.length === 1 && exact[0] === top));
    const close = !!top && (top.s >= 0.9 || (top.s >= 0.8 && top.same) || (top.code && (top.s >= 0.75 || (top.s >= 0.6 && top.same))));
    if (top && clear && close) {
      ties.push({ entry: e, hgab_id: top.r.hgab_id, how: top.code ? "proposal_code" : top.same ? "title_amount" : "title", similarity: top.s });
    } else {
      untied.push({ entry: e, best: top?.r.hgab_id ?? null, similarity: top?.s ?? 0,
        note: !top ? "no House bill title close to it" : !clear ? "two House bill lines as close" : "no House bill title close enough" });
    }
  }
  return { ties, untied };
}
const GENERIC = new Set(["construction", "barangay", "along", "structure", "structures", "flood", "control", "drainage", "system", "road", "roads", "rehabilitation",
  "mitigation", "city", "with", "from", "santo", "santa", "protection", "improvement", "repair", "completion", "province", "municipality", "section", "including"]);

/** One entry of documents/scicom.json: SCICOM's, and the House bill row we tie it to (null: none, `note` says why). */
export interface ScicomIndexEntry extends ScicomEntry {
  flag: ScicomFlagCode;
  hgab_id: string | null;
  how: ScicomHow | null;
  /** Title similarity (0–1) to the row tied, or to the best candidate when untied (0 for a hand review). */
  similarity: number;
  note: string | null;
}
export interface ScicomIndex {
  schema: number;
  built_at: string;
  received: string;
  source: { name: string; file: string; sheet: string; sha256: string; entries: number };
  note: string;
  /** By reason: SCICOM's entries and amount, those we tie, the House bill rows they reach and those rows' House bill amount. */
  reasons: { reason: string; flag: ScicomFlagCode; label: string; entries: number; scicom_php: number; tied: number; rows: number; php: number }[];
  totals: { entries: number; tied: number; untied: number; rows: number; php: number; reviewed: number; agree_with_workbook: number };
  entries: ScicomIndexEntry[];
}
/** How we tied it, for the pages. */
export const SCICOM_HOW_LABEL: Record<ScicomHow, string> = {
  proposal_code: 'by DPWH’s proposal code and the title',
  title_amount: 'by the title and the amount',
  title: 'by the title',
  reviewed: 'by hand',
};

/**
 * The project list with SCICOM's flags, for the team's report: the five flags (family "scicom", source "scicom") after
 * the others, each on the rows its entries are tied to. A new index; the one given (shared with the public reviewer
 * through the page cache) is left as it is. `n_house` is absent: SCICOM's list came after the House stage.
 */
export function withScicom(ix: ReviewIndex, s: Pick<ScicomIndex, 'entries'>): ReviewIndex {
  if (ix.flags.some((f) => f.family === 'scicom')) return ix;
  const at = new Map(SCICOM_FLAGS.map((f, i) => [f.code as string, ix.flags.length + i]));
  const add = new Map<string, number[]>();
  for (const x of s.entries) if (x.hgab_id) add.set(x.hgab_id, [...new Set([...(add.get(x.hgab_id) ?? []), at.get(x.flag)!])]);
  const flags: ReviewIndexFlag[] = SCICOM_FLAGS.map((f) => ({
    code: f.code, label: f.label, family: 'scicom', source: 'scicom', note: scicomFlagNote(f.reason),
    n: [...add.values()].filter((xs) => xs.includes(at.get(f.code)!)).length,
  }));
  const rows = ix.rows.map((r) => {
    const xs = add.get(r[0]);
    if (!xs) return r;
    const out = [...r] as typeof r;
    out[7] = [...r[7], ...xs];
    return out;
  });
  return { ...ix, flags: [...ix.flags, ...flags], rows };
}

/** The report's change note for SCICOM's flags (shown in the report only; the verifier checks its figures). */
export const SCICOM_REPORT_CHANGES: readonly PageChange[] = [
  {
    date: '2026-12-28',
    text:
      'Added: SCICOM’s flagged DPWH projects, in this report only, under “Flagged by SCICOM” (its workbook, received 2026-12-28). ' +
      'We tied 243 of its 267 entries to 233 House bill lines (₱14.6B), by DPWH’s proposal code, the title and the amount, or by ' +
      'hand; the other 24 aren’t in the House bill as SCICOM describes them. Each of its reasons is a red flag of its own: no spatial ' +
      'data provided (78 projects), calculated to have zero population served (96), duplicate (18), not related to flood mitigation ' +
      '(1) and problematic reference documents (43). Construction (Completion) of Flood Control and Drainage Structure (FCDS) along ' +
      'Sta. Cruz River, Barat Section (Sta. 0+000 - Sta. 0+700), Bambang, Nueva Vizcaya (₱233.0M) is one, under zero population ' +
      'served. The public reviewer and the dataset don’t show them; the automatic review and members’ reviews are unchanged.',
  },
];
