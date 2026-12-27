/**
 * "Insertions" carousel: the FY2027 budget's insertions (projects and lines the NEP had no amount for) by the version
 * they first appeared in, the House bill, the Senate's version or the bicam report, as on /bicam/2027/insertions.
 * Jason (2026-12-27): "I want to create a series of carousal images about these insertions per house, senate, bicam.
 * Their count and their amount, then a total summary. DPWH, FTM, Irrigation, Health Facilities, Others. Then per
 * region", then "let's make one for design review first. I want to use the bettergov blue this time as the background".
 *
 * The plan (nine slides): 1 cover, 2 House, 3 Senate, 4 bicam (each: count and amount in the bicam report, by list),
 * 5 total summary (lists × versions), 6 by region, 7 restored by the bicam, 8 left out, 9 how to read it. Drawn so far:
 * the per-version slides (2–4) and the summary (5), all four by default.
 *
 * Figures come from bicam/2027/insertions.json (scripts/bicam/build_insertions.py), the page's own data: amounts are the
 * bicam report's, so the versions add up to the page's total. The build stops if the rows disagree with the file's
 * tallies.
 *
 *   npx tsx scripts/build-bicam-poster-insertions.ts [--slides=house,senate,bicam,summary] [--bicam=dir] [--out=dir] [--as-of=YYYY-MM-DD]
 *
 * Writes <out>/bicam-insertions-<i>of9-<slide>-1080x1350.png (rendered at 2×: 2160 px wide). The default <out>,
 * data/bicam/campaign, is outside data/bicam/2027, so `npm run upload:bicam` never takes it. CHROME=<path> picks the
 * browser binary.
 */
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { BicamInsertions, InsertionOrigin, InsertionTab } from "../src/lib/bicam-insertions.ts";

function ensure(cond: unknown, msg: string): asserts cond {
  if (!cond) { console.error(`build-bicam-poster-insertions: ${msg}`); process.exit(1); }
}

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
  return m ? [m[1], m[2] ?? "true"] : [a, "true"];
}));
const ROOT = resolve(import.meta.dirname, "..");
const BICAM = resolve(args.bicam ?? join(ROOT, "data/bicam/2027"));
const OUT = resolve(args.out ?? join(ROOT, "data/bicam/campaign"));
const W = 1080;
const H = 1350;
const SCALE = 2;
const SLIDE_COUNT = 9;
const SITE = "budget.bettergov.ph";
const URL_PATH = "/bicam/2027/insertions";
const LOGO = `data:image/png;base64,${readFileSync(join(ROOT, "public/brand/bettergov-horizontal-white.png")).toString("base64")}`;
const ORIGINS: InsertionOrigin[] = ["house", "senate", "bicam"];
type SlideKey = InsertionOrigin | "summary";
const SLIDE_NO: Record<SlideKey, number> = { house: 2, senate: 3, bicam: 4, summary: 5 };
const SLIDES = ((args.slides as string | undefined) ?? "house,senate,bicam,summary").split(",") as SlideKey[];
ensure(SLIDES.length > 0 && SLIDES.every((s) => s in SLIDE_NO), `--slides=${args.slides}: house, senate, bicam and/or summary`);
/** The space kept clear at the bottom: the disclaimer's last line ends at least this far from the edge. */
const PAD_BOTTOM = 60;

/** BetterGov blue (--accent in src/styles.css) behind everything; each version's colour, lightened to read on it. */
const BLUE = "#0b4fd9";
const TONE: Record<InsertionOrigin, string> = { house: "#8ccfff", senate: "#c8b8ff", bicam: "#ffc94a" };
const LISTS: Array<{ key: InsertionTab; label: string; noun: string }> = [
  { key: "dpwh", label: "DPWH projects", noun: "DPWH projects" },
  { key: "fmr", label: "Farm-to-market roads", noun: "farm-to-market roads" },
  { key: "nia", label: "Irrigation (NIA)", noun: "irrigation projects" },
  { key: "hfep", label: "Health facilities", noun: "health facilities" },
  { key: "other", label: "Others", noun: "other lines" },
];
const COPY: Record<InsertionOrigin, { pill: string; title: string; sub: string }> = {
  house: { pill: "First in the House bill", title: "House insertions", sub: "No NEP amount. First in the House bill, and in the bicam report." },
  senate: { pill: "First in the Senate’s version", title: "Senate insertions", sub: "No NEP or House amount. First in the Senate, and in the bicam report." },
  bicam: { pill: "Only in the bicam report", title: "Bicam insertions", sub: "No NEP, House or Senate amount. First in the bicam report." },
};
const ORIGIN_NAME: Record<InsertionOrigin, string> = { house: "House", senate: "Senate", bicam: "Bicam" };

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const data = readJson<BicamInsertions>(join(BICAM, "insertions.json"));
const col = Object.fromEntries(data.cols.map((c, i) => [c, i])) as Record<string, number>;
ensure(["tab", "from", "status", "house", "senate", "bicam"].every((c) => c in col), "insertions.json: missing columns");

type Tally = { n: number; php: number };
const add = (a: Tally, b: Tally): Tally => ({ n: a.n + b.n, php: a.php + b.php });
/** Every version's insertions in the bicam report, by list, from the rows; checked against the file's own tallies. */
function tallies() {
  const by: Record<InsertionOrigin, Record<InsertionTab, Tally>> = { house: {}, senate: {}, bicam: {} } as never;
  for (const o of ORIGINS) for (const l of LISTS) by[o][l.key] = { n: 0, php: 0 };
  const out: Record<InsertionOrigin, Tally> = { house: { n: 0, php: 0 }, senate: { n: 0, php: 0 }, bicam: { n: 0, php: 0 } };
  const outBy: Record<InsertionOrigin, Partial<Record<InsertionTab, number>>> = { house: {}, senate: {}, bicam: {} };
  const atOut: Record<InsertionOrigin, number> = { house: 0, senate: 0, bicam: 0 };
  for (const r of data.rows) {
    const o = r[col.from] as InsertionOrigin;
    const b = r[col.bicam] as number;
    if (b > 0) {
      const t = by[o][r[col.tab] as InsertionTab];
      t.n += 1; t.php += b;
    } else {
      out[o].n += 1;
      atOut[o] += r[col[o]] as number;
      const k = r[col.tab] as InsertionTab;
      outBy[o][k] = (outBy[o][k] ?? 0) + 1;
    }
  }
  for (const o of ORIGINS) {
    const t = data.all[o];
    const total = LISTS.reduce((s, l) => add(s, by[o][l.key]), { n: 0, php: 0 });
    ensure(total.n === t.kept.n + t.restored.n && total.php === t.kept.bicam + t.restored.bicam, `${o}: the rows (${total.n}, ${total.php}) against insertions.json`);
    ensure(out[o].n === t.dropped.n && atOut[o] === t.dropped.at, `${o}: left out against insertions.json`);
    for (const l of LISTS) {
      const tab = data.tabs.find((x) => x.key === l.key)!.origins[o];
      ensure(by[o][l.key].n === tab.kept.n + tab.restored.n && by[o][l.key].php === tab.kept.bicam + tab.restored.bicam, `${o}/${l.key}: against the tab's tallies`);
    }
  }
  const grand = ORIGINS.reduce((s, o) => add(s, LISTS.reduce((x, l) => add(x, by[o][l.key]), { n: 0, php: 0 })), { n: 0, php: 0 });
  return { by, out, outBy, atOut, grand };
}

const count = (n: number) => n.toLocaleString("en-US");
/** ₱167.27B from ₱1B up, ₱370M below. */
const peso = (n: number) => (n >= 1e9 ? `₱${(n / 1e9).toFixed(2)}B` : `₱${Math.round(n / 1e6).toLocaleString("en-US")}M`);
const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const manilaDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
const AS_OF_DAY = (args["as-of"] as string | undefined) ?? manilaDay(new Date());
ensure(/^\d{4}-\d{2}-\d{2}$/.test(AS_OF_DAY) && AS_OF_DAY >= manilaDay(new Date(data.built_at)), `--as-of=${AS_OF_DAY}: on or after the data's build`);
const AS_OF = new Date(`${AS_OF_DAY}T12:00:00+08:00`).toLocaleDateString("en-US", { timeZone: "Asia/Manila", month: "long", day: "numeric", year: "numeric" });

type Tallies = ReturnType<typeof tallies>;
const listTotal = (t: Tallies, o: InsertionOrigin): Tally => LISTS.reduce((s, l) => add(s, t.by[o][l.key]), { n: 0, php: 0 });
const FINE = `<strong>Independent and unofficial: our reading of the published budget documents. An insertion here is a project or line the NEP had no amount for: a difference between documents, not an accusation and not proof of wrongdoing.</strong> Amounts are the bicam report’s allocations, not spending; the documents don’t say who asked for any of them. Others are lines in the department budgets outside the four project lists, and a line can be budget moved from another heading. Figures may not add up due to rounding. Sources: FY2027 NEP; House Bill 10858 and the Senate’s version (third readings); the bicameral conference committee report (ratified December 23, 2026). As of ${AS_OF}.`;

/** The frame every slide shares: the blue, the kicker, the logo and slide number, the address and the disclaimer. */
function frame(key: SlideKey, tone: string, css: string, body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@500;600;700;800&family=JetBrains+Mono:wght@500;700&display=block" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${W}px; height: ${H}px; background: ${BLUE}; }
  .s { width: ${W}px; height: ${H}px; padding: 56px 64px ${PAD_BOTTOM}px; color: #fff; font-family: Inter, sans-serif; display: flex; flex-direction: column; overflow: hidden;
       background: radial-gradient(1200px 700px at 85% -10%, rgba(255,255,255,0.10), transparent 60%), ${BLUE}; --tone: ${tone}; }
  .top { display: flex; justify-content: space-between; align-items: center; }
  .kick { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 17px; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(255,255,255,0.82); }
  .side { display: flex; align-items: center; gap: 18px; }
  .logo { width: 176px; display: block; }
  .pg { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 17px; letter-spacing: 0.08em; border: 2px solid rgba(255,255,255,0.55); padding: 4px 10px; white-space: nowrap; }
  .pill { display: inline-block; margin-top: 30px; background: var(--tone); color: #062a75; font-weight: 800; font-size: 19px; letter-spacing: 0.06em; text-transform: uppercase; padding: 7px 14px; border-radius: 4px; align-self: flex-start; }
  h1 { font-family: Anton, Impact, sans-serif; font-weight: 400; font-size: 104px; line-height: 0.95; text-transform: uppercase; margin-top: 16px; letter-spacing: 0.005em; white-space: nowrap; }
  .sub { font-size: 24px; font-weight: 600; line-height: 1.3; margin-top: 12px; color: rgba(255,255,255,0.9); max-width: 920px; text-wrap: balance; }
  .hero { display: flex; margin-top: 24px; align-items: stretch; }
  .hero > div { flex: 1; }
  .hero > div + div { border-left: 2px solid rgba(255,255,255,0.3); padding-left: 36px; }
  .big { font-family: Anton, Impact, sans-serif; font-size: 104px; line-height: 1; color: #fff; white-space: nowrap; }
  .lab { font-size: 22px; font-weight: 700; margin-top: 6px; color: rgba(255,255,255,0.88); }
  .note { margin-top: auto; background: rgba(4, 26, 92, 0.38); border-left: 5px solid var(--tone); padding: 14px 20px; font-size: 19px; font-weight: 500; line-height: 1.4; }
  .note p + p { margin-top: 5px; }
  .note b { font-weight: 800; }
  .foot { margin-top: 20px; }
  .url { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 24px; }
  .fine { font-size: 13.5px; line-height: 1.42; color: rgba(255,255,255,0.8); margin-top: 8px; }
  .fine strong { color: #fff; font-weight: 700; }
${css}
</style></head><body><div class="s" id="s">
  <div class="top">
    <div class="kick">2027 budget · Insertions</div>
    <div class="side"><img class="logo" src="${LOGO}" alt="BetterGov.PH"><div class="pg">${SLIDE_NO[key]} / ${SLIDE_COUNT} →</div></div>
  </div>
${body}
  <div class="foot" id="foot">
    <div class="url" id="url">${esc(SITE + URL_PATH)}</div>
    <p class="fine">${FINE}</p>
  </div>
</div></body></html>`;
}

/** Slides 2–4: one version's insertions in the bicam report, by list. */
function originSlide(o: InsertionOrigin, t: Tallies): string {
  const c = COPY[o];
  const rows = LISTS.map((l) => ({ ...l, ...t.by[o][l.key] }));
  const total = listTotal(t, o);
  const max = Math.max(...rows.map((r) => r.php));
  const a = data.all[o];
  const notes: string[] = [];
  if (o === "house" && a.restored.n) notes.push(`<b>${count(a.restored.n)}</b> of them (${peso(a.restored.bicam)}) were removed by the Senate and restored by the bicam.`);
  // The list most of the left-out ones are in, when it is nearly half of them or more.
  const top = LISTS.map((l) => ({ ...l, n: t.outBy[o][l.key] ?? 0 })).sort((x, y) => y.n - x.n)[0];
  const most = t.out[o].n && top.n / t.out[o].n >= 0.45 ? `, ${count(top.n)} of them ${top.noun}` : "";
  if (t.out[o].n) notes.push(`Another <b>${count(t.out[o].n)}</b> ${ORIGIN_NAME[o]} insertions (${peso(t.atOut[o])} in ${o === "house" ? "the House bill" : "the Senate’s version"}) aren’t in the bicam report${most}.`);
  if (o === "bicam") notes.push("The program pages label these “Bicam report only”. Some may be a chamber’s project the report renamed or moved that our matching didn’t find; each one links its printed page on the website.");
  const css = `
  .ctx { margin-top: 22px; }
  .ctx-bar { display: flex; gap: 3px; height: 16px; }
  .ctx-bar i { display: block; height: 100%; border-radius: 2px; }
  .ctx-bar i.dim { opacity: 0.35; }
  .ctx-t { font-size: 19px; font-weight: 600; margin-top: 10px; color: rgba(255,255,255,0.85); }
  .ctx-t b { color: #fff; }
  .list { margin-top: 28px; margin-bottom: 24px; display: flex; flex-direction: column; gap: 19px; }
  .head { display: grid; grid-template-columns: 1fr 150px 190px; column-gap: 16px; font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 14px;
          letter-spacing: 0.12em; text-transform: uppercase; color: rgba(255,255,255,0.62); padding-bottom: 9px; border-bottom: 1px solid rgba(255,255,255,0.28); }
  .head span + span { text-align: right; }
  .row { display: grid; grid-template-columns: 1fr 150px 190px; align-items: baseline; column-gap: 16px; row-gap: 8px; }
  .row .nm { font-size: 28px; font-weight: 700; }
  .row .ct { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 24px; text-align: right; color: rgba(255,255,255,0.9); }
  .row .am { font-family: Anton, Impact, sans-serif; font-size: 40px; line-height: 1; text-align: right; }
  .row .bar { grid-column: 1 / -1; height: 11px; border-radius: 2px; background: rgba(255,255,255,0.14); }
  .row .bar i { display: block; height: 100%; border-radius: 2px; background: var(--tone); min-width: 4px; }`;
  const body = `
  <div class="pill">${esc(c.pill)}</div>
  <h1 id="h1">${esc(c.title)}</h1>
  <p class="sub">${esc(c.sub)}</p>
  <div class="hero">
    <div><div class="big">${count(total.n)}</div><div class="lab">projects and lines</div></div>
    <div><div class="big">${peso(total.php)}</div><div class="lab">in the bicam report</div></div>
  </div>
  <div class="ctx">
    <div class="ctx-bar">${ORIGINS.map((x) => `<i class="${x === o ? "" : "dim"}" style="width:${(listTotal(t, x).php / t.grand.php) * 100}%;background:${TONE[x]}"></i>`).join("")}</div>
    <div class="ctx-t"><b>${pct(total.php, t.grand.php)}</b> of all insertions in the bicam report (${count(t.grand.n)}, ${peso(t.grand.php)})</div>
  </div>
  <div class="list">
    <div class="head"><span>List</span><span>Count</span><span>Amount</span></div>
    ${rows.map((r) => `<div class="row"><div class="nm">${esc(r.label)}</div><div class="ct">${count(r.n)}</div><div class="am">${peso(r.php)}</div><div class="bar"><i style="width:${(r.php / max) * 100}%"></i></div></div>`).join("\n    ")}
  </div>
  ${notes.length ? `<div class="note">${notes.map((n) => `<p>${n}</p>`).join("")}</div>` : `<div style="margin-top:auto"></div>`}`;
  return frame(o, TONE[o], css, body);
}

/** Slide 5: everything together: every list by every version, the totals, and what isn't in the report or counted. */
function summarySlide(t: Tallies): string {
  const lists = LISTS.map((l) => ({ ...l, cells: ORIGINS.map((o) => t.by[o][l.key]), total: ORIGINS.reduce((s, o) => add(s, t.by[o][l.key]), { n: 0, php: 0 }) }));
  const totals = ORIGINS.map((o) => listTotal(t, o));
  const max = Math.max(...lists.map((l) => l.total.php));
  const a = data.all;
  const nc = data.not_counted;
  const restoredNep = nc.put_back_nep.n + nc.senate_nep.n;
  const cell = (x: Tally) => `<div class="c"><span class="am">${peso(x.php)}</span><span class="ct">${count(x.n)}</span></div>`;
  const css = `
  .pill { background: #fff; margin-top: 20px; }
  h1 { font-size: 96px; }
  .hero { margin-top: 18px; }
  .big { font-size: 84px; }
  .lab { font-size: 20px; margin-top: 2px; }
  .split { margin-top: 12px; }
  .split-bar { display: flex; gap: 3px; height: 22px; }
  .split-bar i { display: block; height: 100%; border-radius: 2px; }
  .key { display: flex; gap: 26px; margin-top: 12px; font-size: 19px; font-weight: 600; color: rgba(255,255,255,0.9); }
  .key span { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
  .key i { width: 14px; height: 14px; border-radius: 3px; display: inline-block; }
  .key b { color: #fff; }
  .grid { margin-top: 18px; margin-bottom: 18px; }
  .gr { display: grid; grid-template-columns: 1fr repeat(3, 150px) 168px; column-gap: 12px; align-items: end; padding: 7px 0; border-bottom: 1px solid rgba(255,255,255,0.16); }
  .gh { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 14px; letter-spacing: 0.1em; text-transform: uppercase; color: rgba(255,255,255,0.7);
        padding: 0 0 9px; border-bottom: 1px solid rgba(255,255,255,0.32); }
  .gh span { display: inline-flex; align-items: center; justify-content: flex-end; gap: 7px; }
  .gh span i { width: 11px; height: 11px; border-radius: 2px; display: inline-block; }
  .gh > span:not(:first-child), .c { text-align: right; justify-content: flex-end; }
  .gh > span:first-child { justify-content: flex-start; }
  .nm { font-size: 24px; font-weight: 700; line-height: 1.15; }
  .nm .bar { display: flex; gap: 2px; height: 6px; margin-top: 6px; }
  .nm .bar i { display: block; height: 100%; border-radius: 1px; }
  .c { display: flex; flex-direction: column; align-items: flex-end; }
  .c .am { font-family: Anton, Impact, sans-serif; font-size: 30px; line-height: 1; white-space: nowrap; }
  .c .ct { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 15px; color: rgba(255,255,255,0.75); margin-top: 4px; }
  .tot .c .am { font-size: 34px; }
  .gr.all { border-bottom: 0; border-top: 2px solid rgba(255,255,255,0.6); margin-top: -1px; }
  .gr.all .nm { font-size: 26px; }
  .gr.all .c .am { font-size: 34px; }
  .tot { background: rgba(255,255,255,0.08); margin: -7px 0; padding: 7px 10px; border-radius: 3px; }
  .note { font-size: 17.5px; padding: 12px 18px; }`;
  const row = (name: string, cells: Tally[], total: Tally, cls = "", bar = "") =>
    `<div class="gr ${cls}"><div class="nm">${esc(name)}${bar}</div>${cells.map(cell).join("")}<div class="tot">${cell(total)}</div></div>`;
  const bar = (cells: Tally[]) => `<div class="bar">${cells.map((x, k) => (x.php ? `<i style="width:${(x.php / max) * 100}%;background:${TONE[ORIGINS[k]]}"></i>` : "")).join("")}</div>`;
  const body = `
  <div class="pill">House + Senate + Bicam</div>
  <h1 id="h1">All insertions</h1>
  <p class="sub">No amount in the NEP, in the bicam report: every list, by where it first appeared.</p>
  <div class="hero">
    <div><div class="big">${count(t.grand.n)}</div><div class="lab">projects and lines</div></div>
    <div><div class="big">${peso(t.grand.php)}</div><div class="lab">in the bicam report</div></div>
  </div>
  <div class="split">
    <div class="split-bar">${totals.map((x, k) => `<i style="width:${(x.php / t.grand.php) * 100}%;background:${TONE[ORIGINS[k]]}"></i>`).join("")}</div>
    <div class="key">${totals.map((x, k) => `<span><i style="background:${TONE[ORIGINS[k]]}"></i>${ORIGIN_NAME[ORIGINS[k]]} <b>${pct(x.php, t.grand.php)}</b></span>`).join("")}</div>
  </div>
  <div class="grid">
    <div class="gr gh"><span>List</span>${ORIGINS.map((o) => `<span><i style="background:${TONE[o]}"></i>${ORIGIN_NAME[o]}</span>`).join("")}<span>Total</span></div>
    ${lists.map((l) => row(l.label, l.cells, l.total, "", bar(l.cells))).join("\n    ")}
    ${row("All", totals, t.grand, "all")}
  </div>
  <div class="note">
    <p>Not in the bicam report: <b>${count(t.out.house.n)}</b> House insertions (${peso(t.atOut.house)}) and <b>${count(t.out.senate.n)}</b> Senate insertions (${peso(t.atOut.senate)}). <b>${count(a.house.restored.n)}</b> House insertions (${peso(a.house.restored.bicam)}) were removed by the Senate and restored by the bicam.</p>
    <p>Not counted: ${count(restoredNep)} projects the NEP had that a later version restored, the DPWH page’s ${count(nc.new_amount.tabs.dpwh.n)} “New” amounts, and unprogrammed appropriations.</p>
  </div>`;
  return frame("summary", "#ffffff", css, body);
}

async function main(): Promise<void> {
  const t = tallies();
  console.log(`insertions in the bicam report: ${count(t.grand.n)}, ${peso(t.grand.php)}`);
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
    for (const key of SLIDES) {
      await page.setContent(key === "summary" ? summarySlide(t) : originSlide(key, t), { waitUntil: "networkidle", timeout: 120000 });
      await page.evaluate(() => document.fonts.ready);
      // Everything inside 1080 × 1350 with PAD_BOTTOM clear under the disclaimer; the title, the line under it and the address on one line;
      // no amount wider than its cell.
      const fit = await page.evaluate(() => {
        const foot = document.getElementById("foot") as HTMLElement;
        const h1 = document.getElementById("h1") as HTMLElement;
        const url = document.getElementById("url") as HTMLElement;
        const sub = document.querySelector(".sub") as HTMLElement;
        const subLines = Math.round(sub.getBoundingClientRect().height / parseFloat(getComputedStyle(sub).lineHeight));
        const wide = [...document.querySelectorAll(".am, .nm, .ct")].filter((e) => e.scrollWidth > (e as HTMLElement).clientWidth + 1).map((e) => e.textContent);
        // Heights of the parts that grow with the words, for the message when it doesn't fit.
        const parts = [".sub", ".hero", ".list", ".grid", ".note", ".foot"].flatMap((q) => {
          const e = document.querySelector(q);
          return e ? [`${q} ${Math.round(e.getBoundingClientRect().height)}`] : [];
        });
        return { bottom: foot.getBoundingClientRect().bottom, title: h1.scrollWidth <= h1.clientWidth, url: url.scrollWidth <= url.clientWidth, subLines, wide, parts };
      });
      const room = H - PAD_BOTTOM - fit.bottom;
      ensure(room >= 0, `${key}: the disclaimer ends ${-room}px into the bottom margin (${fit.parts.join(", ")})`);
      ensure(fit.title && fit.url, `${key}: the title or the address doesn't fit on one line`);
      ensure(fit.subLines === 1, `${key}: the line under the title takes ${fit.subLines} lines`);
      ensure(fit.wide.length === 0, `${key}: too wide: ${fit.wide.join(", ")}`);
      const file = join(OUT, `bicam-insertions-${SLIDE_NO[key]}of${SLIDE_COUNT}-${key}-${W}x${H}.png`);
      await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
      console.log(`${key}: ${Math.round(room)}px to spare above the bottom margin → ${file}`);
    }
  } finally {
    await browser.close();
  }
}
void main();
