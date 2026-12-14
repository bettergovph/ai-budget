/**
 * A PDF report of /senate/2027/double-appropriations: the Center for National Budget's 50 DPWH pairs in the list's own
 * order, every line on its own row with its NEP, House bill and Senate amounts and pages, where each pair became double
 * and a short note on what happened (Jason, 2026-12-14: "Make me a PDF report, ideally in the same order, make the 2
 * lines visible immediately therefore make the 'what happened' shorter and more compact").
 *
 * Reads data/senate/2027/compare/double-appropriations.json (scripts/senate-cr/build_double_appropriations.py). Page
 * numbers are printed pages, as the CNB list cites them, and link to the PDFs on budget-assets.bettergov.ph at the right
 * PDF page. A4 landscape, headless Chromium.
 *
 *   npx tsx scripts/build-senate-double-report.ts [--out=<file.pdf>] [--html]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import type { DoubleData, DoubleLine, DoublePair, DoubleStage } from "../src/lib/senate-double";

const ASSETS = "https://budget-assets.bettergov.ph";
const SITE = "https://budget.bettergov.ph";
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const out = resolve(arg("out") ?? "/data/senate-3r-2027/checks/double-appropriations-senate-3r.pdf");
const data: DoubleData = JSON.parse(readFileSync(resolve("data/senate/2027/compare/double-appropriations.json"), "utf8"));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const peso = (n: number) => n.toLocaleString("en-PH");
const m = (n: number) => `₱${(n / 1e6).toLocaleString("en-PH", { maximumFractionDigits: 2 })}M`;
const STAGES: DoubleStage[] = ["nep", "house", "senate"];

/** Short notes, by pair: what tells the two lines apart, or doesn't. */
const NOTE: Record<number, string> = {
  1: "NEP lines: ₱100M Central Office, ₱50M Cebu 6th DEO.",
  6: "The House also added a separate ₱5M Managpi road, which the Senate cut (A-5 p.142).",
  13: "A separate ₱20M Hermelinda Homes line (House p.566) is still funded.",
  17: "Same name. Only one line has a chainage.",
  22: "Same road. Only the ₱20M line has a chainage.",
  25: "Senate coordinates ~190 m apart.",
  26: "Senate coordinates ~175 m apart.",
  27: "One Central Office line, one Laguna 2nd DEO line.",
  28: "One Central Office line, one Laguna 2nd DEO line.",
  29: "One Central Office line, one Laguna 2nd DEO line.",
  34: "Same name.",
  40: "Same covered court.",
  43: "Same name, consecutive pages.",
  44: "Same name.",
  45: "Same coordinates. One adds 6 comfort rooms.",
  46: "Construction vs rehabilitation, ~10 m apart.",
  47: "Covered court vs MPB, ~60 m apart.",
  48: "Senate coordinates ~20 m apart.",
  49: "Same chainage and coordinates.",
  50: "The ₱7M line also covers Tubli, at the same coordinate.",
};

/** What happened, in a few words. */
function happened(p: DoublePair): string {
  const funded = (st: DoubleStage) => p.lines.filter((l) => (l[`${st}_php`] ?? 0) > 0);
  const house = funded("house");
  const left = funded("senate");
  switch (p.status) {
    case "still": return `Both still funded (${m(p.stages.senate.php)}).`;
    case "named_apart": return `Both still funded, but the Senate names two different sites.`;
    case "senate_cut_one": {
      const cut = house.filter((l) => l.senate_php === 0);
      return `Senate cut the ${cut.map((l) => m(l.house_php!)).join(" and ")} line${cut.length > 1 ? "s" : ""}.`;
    }
    case "senate_merged":
      return left[0].senate_status === "added"
        ? `Senate cut both and inserted one ${m(left[0].senate_php!)} line.`
        : `Senate merged them into one ${m(left[0].senate_php!)} line.`;
    case "senate_cut_all": return house.length > 2 ? `Senate cut all ${house.length}.` : "Senate cut both.";
    case "house_merged":
    case "house_dropped": {
      const kept = p.status === "house_merged" ? `House merged them into one ${m(house[0].house_php!)} line.` : `House kept one (${m(house[0].house_php!)}).`;
      return kept + (left.length ? "" : " Senate later cut it.");
    }
  }
}

const ORIGIN: Record<DoubleStage, string> = { nep: "NEP", house: "House", senate: "Senate" };
function originSub(p: DoublePair): string {
  if (p.origin === "house") return p.stages.nep.n === 1 ? "added the 2nd" : "added both";
  if (p.origin === "senate") return p.stages.house.n === 1 ? "added the 2nd" : "inserted both";
  return "";
}
const RESULT: Record<DoublePair["status"], [string, string]> = {
  still: ["Still double", "still"],
  named_apart: ["Two sites", "apart"],
  senate_cut_one: ["Fixed by Senate", "fixed"],
  senate_merged: ["Fixed by Senate", "fixed"],
  senate_cut_all: ["Removed by Senate", "fixed"],
  house_merged: ["Fixed by House", "fixed"],
  house_dropped: ["Fixed by House", "fixed"],
};

function pageLink(st: DoubleStage, pdfPage: number): string {
  const d = data.docs[st];
  const base = st === "senate" ? `${ASSETS}/senate/2027/pdf/${d.key}.pdf` : `${ASSETS}/hgab/2027/pdf/${d.key}.pdf`;
  return `<a href="${base}#page=${pdfPage}">p.${pdfPage - d.offset}</a>`;
}

function amountCell(l: DoubleLine, st: DoubleStage, dbl: boolean): string {
  const v = l[`${st}_php`];
  const pg = l[`${st}_page`];
  let body: string;
  if (st === "senate") {
    if (v == null) body = `<span class="mute">—</span>`;
    else if (v === 0) body = `<span class="cut">cut</span>${pg ? ` ${pageLink(st, pg)}` : ""}`;
    else body = `${peso(v)} ${l.listed && pg ? pageLink(st, pg) : `<div class="mute">kept, not in annex</div>`}`;
  } else body = v ? `${peso(v)} ${pg ? pageLink(st, pg) : ""}` : `<span class="mute">—</span>`;
  return `<td class="amt${dbl ? " dbl" : ""}">${body}</td>`;
}

function pairRows(p: DoublePair): string {
  const [label, tone] = RESULT[p.status];
  const n = p.lines.length;
  const base = p.source === "cnb" ? NOTE[p.n] : p.note;
  const gap = p.coords_m != null && !/coordinate|m apart/.test(base ?? "")
    ? `${p.coords_from_senate ? "Senate’s coordinates" : "Coordinates"}: ${p.coords_m <= 1 ? "same spot" : `${p.coords_m} m apart`}.`
    : null;
  const note = [base, gap].filter(Boolean).join(" ") || undefined;
  return `<tbody class="pair ${tone}">` + p.lines.map((l, i) => {
    const tag = l.senate_status === "added" ? " · Senate insertion" : l.senate_status === "nep_only" ? " · dropped by the House" : "";
    const line = `<td class="line"><div class="t">${esc(l.title)}</div>${l.senate_title ? `<div class="sw">Senate: ${esc(l.senate_title)}</div>` : ""}<div class="of">${esc(l.office)}${tag}</div></td>`;
    const amts = STAGES.map((st) => amountCell(l, st, p.stages[st].n >= 2)).join("");
    if (i > 0) return `<tr>${line}${amts}</tr>`;
    return `<tr><td class="n" rowspan="${n}">${p.n}</td>`
      + `<td class="name" rowspan="${n}">${esc(p.name)}<div class="pp">${p.source === "cnb" ? `CNB list p.${p.poster_page}` : "Found by BetterGov"}</div></td>${line}${amts}`
      + `<td class="org" rowspan="${n}"><b>${ORIGIN[p.origin]}</b>${originSub(p) ? `<div>${originSub(p)}</div>` : ""}</td>`
      + `<td class="res" rowspan="${n}"><span class="badge ${tone}">${label}</span></td>`
      + `<td class="what" rowspan="${n}">${esc(happened(p))}${note ? ` <span class="note">${esc(note)}</span>` : ""}</td></tr>`;
  }).join("") + `</tbody>`;
}

const S = data.summary;
const bs = (k: keyof typeof S.by_status) => S.by_status[k] ?? 0;
const resolved = (o: DoubleStage) => data.pairs.filter((p) => p.origin === o && p.status !== "still" && p.status !== "named_apart").length;
const built = new Date().toLocaleDateString("en-PH", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Manila" });

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Double appropriations in DPWH, FY2027</title><style>
@page { size: A4 landscape; margin: 11mm 9mm 13mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 8.4pt/1.3 "Noto Sans", sans-serif; color: #14181f; }
a { color: #0a44bd; text-decoration: none; }
h1 { margin: 0 0 3px; font-size: 17pt; line-height: 1.15; }
.dek { margin: 0 0 8px; max-width: 250mm; font-size: 9.5pt; color: #333a46; }
.meta { margin: 0 0 8px; font-size: 7.6pt; color: #6b7280; }
.top { display: flex; gap: 8px; margin-bottom: 8px; }
.tile { flex: 1; padding: 6px 8px; border: 1px solid #d5d9e0; border-radius: 4px; }
.tile b { display: block; font-size: 15pt; line-height: 1.1; }
.tile span { font-size: 8pt; color: #333a46; }
.tile small { display: block; font-size: 7.2pt; color: #6b7280; }
.tile.still b { color: #c8102e; } .tile.fixed b { color: #0a44bd; }
.who { border-collapse: collapse; font-size: 8pt; }
.who th, .who td { padding: 2px 10px 2px 0; text-align: left; border-bottom: 1px solid #e7eaef; }
.who td.num, .who th.num { text-align: right; }
.row2 { display: flex; gap: 18px; align-items: flex-start; margin-bottom: 8px; }
.legend { font-size: 7.6pt; color: #333a46; max-width: 150mm; }
.legend p { margin: 0 0 3px; }
table.main { width: 100%; border-collapse: collapse; table-layout: fixed; }
.main thead th { padding: 4px 4px; font-size: 7pt; text-transform: uppercase; letter-spacing: .04em; color: #6b7280; text-align: left; border-bottom: 1.5px solid #14181f; }
.main thead { display: table-header-group; }
.main td { padding: 3px 4px; vertical-align: top; border-bottom: 1px solid #edf0f3; }
tbody.pair { break-inside: avoid; }
tbody.pair tr:last-child td, tbody.pair td[rowspan] { border-bottom: 1.2px solid #b8bfca; }
tbody.pair td.n { border-left: 3px solid #b8bfca; }
tbody.pair.still td.n { border-left-color: #c8102e; }
tbody.pair.fixed td.n { border-left-color: #0a44bd; }
td.n { font-weight: 700; } .pp { font-weight: 400; font-size: 6.6pt; color: #6b7280; white-space: nowrap; }
td.name { font-weight: 700; }
td.line .t { font-size: 7.9pt; }
td.line .sw { font-size: 6.6pt; color: #4b5563; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
td.line .of { font-size: 6.6pt; color: #8a92a1; }
td.amt { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
td.amt a { font-size: 6.8pt; } td.amt { padding-left: 2px; }
td.amt.dbl { background: #fdecee; }
.mute { color: #8a92a1; font-size: 6.8pt; }
.cut { color: #0a44bd; font-weight: 600; }
td.org b { display: block; } td.org div { font-size: 6.8pt; color: #6b7280; }
.badge { display: inline-block; padding: 1px 4px; border-radius: 3px; font-size: 6.8pt; font-weight: 700; line-height: 1.3; }
.badge.still { color: #fff; background: #c8102e; }
.badge.fixed { color: #0a44bd; background: #e8efff; }
.badge.apart { color: #333a46; background: #eceef2; }
td.what { font-size: 7.6pt; }
td.what .note { color: #4b5563; }
.foot { margin-top: 8px; font-size: 7.2pt; color: #4b5563; }
.foot p { margin: 0 0 3px; }
</style></head><body>
<h1>Double appropriations in DPWH, FY2027: ${S.still.n} of ${S.pairs} pairs are still funded twice in the Senate’s 3rd reading</h1>
<p class="dek">The Center for National Budget listed ${S.by_source.cnb.n} pairs of DPWH lines that give one project budget twice, and we found
${S.by_source.bettergov.n} more by comparing every DPWH line. We followed each pair through
the NEP, the House bill and the Senate version approved on third reading. For each pair, the table shows where it became double and how it ended.
${S.still.n} pairs still have both lines funded: ${m(S.still.php)} in all, or ${m(S.still.smaller_php)} counting only the smaller line of each pair.</p>
<p class="meta">BetterGov Budget, ${built}. Pairs 1–${S.by_source.cnb.n}: “${esc(data.source.title)}”, pp. ${data.source.pages}, ${esc(data.source.by)}, in the list’s order. Pairs ${S.by_source.cnb.n + 1}–${S.pairs}: found by BetterGov, by the stage where they became double. Online: ${SITE}/senate/2027/double-appropriations</p>
<div class="top">
  <div class="tile still"><b>${S.still.n}</b><span>Still double</span><small>${m(S.still.php)} on both lines · ${m(S.still.smaller_php)} on the smaller line</small></div>
  <div class="tile fixed"><b>${bs("senate_cut_one") + bs("senate_merged") + bs("senate_cut_all")}</b><span>Resolved by the Senate</span><small>${bs("senate_cut_one")} one line cut · ${bs("senate_merged")} merged · ${bs("senate_cut_all")} every line cut</small></div>
  <div class="tile fixed"><b>${bs("house_merged") + bs("house_dropped")}</b><span>Resolved by the House</span><small>NEP pairs: ${bs("house_merged")} merged, ${bs("house_dropped")} with one line kept</small></div>
  <div class="tile"><b>${bs("named_apart")}</b><span>Named as two sites</span><small>Both funded; the Senate names a different place for each</small></div>
</div>
<div class="row2">
  <table class="who"><thead><tr><th>Became double in</th><th class="num">Pairs</th><th class="num">Still double</th><th class="num">Resolved</th><th class="num">CNB list</th><th class="num">Found by us</th></tr></thead><tbody>
  ${STAGES.map((o) => `<tr><td>${o === "nep" ? "NEP (the President’s proposal, prepared by DBM)" : o === "house" ? "House bill" : "Senate"}</td><td class="num">${S.by_origin[o].n}</td><td class="num">${S.by_origin[o].still}</td><td class="num">${resolved(o)}</td><td class="num">${S.by_origin[o].cnb}</td><td class="num">${S.by_origin[o].bettergov}</td></tr>`).join("")}
  </tbody></table>
  <div class="legend">
    <p><b>Became double in:</b> the first stage where both lines of a pair have budget. <b>Pink cells:</b> stages where two or more of the pair’s lines have budget.</p>
    <p><b>Pages</b> are as printed, the same ones the CNB list cites, and link to the document at that page. Senate pages are Annex A-5 (DPWH). <b>“Kept, not in annex”:</b> the annex prints only the lines the Senate changed, so a line it doesn’t print keeps its House amount.</p>
    <p><b>Found by BetterGov:</b> strict matches only, where both lines have budget at the same stage: the same name once spelling is evened out, the same road and chainage in the same program, or the same barangay with coordinates within 5 m. Each checked by hand and against its printed page.</p>
    <p>A pair is a reason to ask, not proof of wrongdoing: two lines with one name can be two phases or two structures.</p>
  </div>
</div>
<table class="main">
<colgroup><col style="width:8mm"><col style="width:30mm"><col><col style="width:27mm"><col style="width:27mm"><col style="width:28mm"><col style="width:15mm"><col style="width:23mm"><col style="width:44mm"></colgroup>
<thead><tr><th>#</th><th>Pair</th><th>Line</th><th style="text-align:right">NEP</th><th style="text-align:right">House bill</th><th style="text-align:right">Senate, 3rd reading</th><th>Became double</th><th>Result</th><th>What happened</th></tr></thead>
${data.pairs.map(pairRows).join("\n")}
</table>
<div class="foot">
  <p><b>Sources:</b> FY2027 NEP Volume II-B (DBM); House Bill 10858, third reading, Volume I-C; Senate version approved on third reading, Annex A-5 (DPWH programs and projects). NEP printed page = PDF page − 4; House printed page = PDF page − 8.</p>
  <p><b>Checks:</b> ${data.checks.map(esc).join(" ")}</p>
  <p>Three pairs (Guagua, Banga Pantar, Taysan) are two House lines with the same name. Their amounts here are read from the House and Senate pages.</p>
</div>
</body></html>`;

if (process.argv.includes("--html")) writeFileSync(out.replace(/\.pdf$/, ".html"), html);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: "load" });
await page.pdf({
  path: out, format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true,
  displayHeaderFooter: true, headerTemplate: "<span></span>",
  footerTemplate: `<div style="width:100%;font:7px 'Noto Sans',sans-serif;color:#8a92a1;padding:0 9mm;display:flex;justify-content:space-between"><span>Double appropriations in DPWH, FY2027 · BetterGov Budget · ${SITE}/senate/2027/double-appropriations</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
});
await browser.close();
console.log(`wrote ${out}`);
