/**
 * The side-by-side pages, for verify-hgab.ts. Their figures come from src/lib/mpb-compare.ts over each topic's lines;
 * here they are checked against each build's own totals and recounted by class and colour:
 *   - multi-purpose buildings (/gaa/multi-purpose/nep-vs-house-bill): the map's lines, against mpb-years/summary.json,
 *     and the Senate committee report's amounts on them (mpb-years/senate.json, npm run build:mpb-senate);
 *   - flood control (/gaa/flood-control): flood-compare/, against its summary and the flood control series on the
 *     chart by year (history.json), in all four budgets;
 *   - on both, the bicam report from its sidecar (bicam.json, npm run build:infra-bicam): one row per 2027 line, the
 *     lines only it has, its totals recounted from the rows, the fourth map's colours and bicam.csv.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CONGRESS_SEATS_CSV_FIELDS, CONGRESS_TERMS, PARTY_CODE_ALIASES, termOfYear, type CongressSeatsFile,
} from "../src/lib/hgab-congress-seats";
import {
  COMPARE_CARD_DISCLAIMER, DISCLAIMER_FLOOD, DISCLAIMER_PARTY_DATA, PARTY_CARD_DISCLAIMER, PARTY_DATA_LINK_TEXT,
} from "../src/lib/hgab-disclaimers";
import type { PartiesData } from "../src/lib/hgab-parties";
import type { HistoryData } from "../src/lib/hgab-history";
import {
  MPB_BICAM_ORIGINS, MPB_BICAM_STATUSES, MPB_CSV_FIELDS, MPB_SENATE_STATUSES, applyMpbBicam, applyMpbSenate, bicamBudgetStat, decodeMpbLines,
  lineAmount, senateBudgetStat, type MpbBicamFile, type MpbBudgetStat, type MpbData, type MpbLinesFile, type MpbSenateFile, type MpbSummary,
} from "../src/lib/hgab-mpb-years";
import {
  COMPARE_TOPICS, COMPARE_VIEW, FLOOD_CSV_FIELDS, GAA_PANEL_COLOR, budgetSource, floodDistrictMatrix, linesDistrictMatrix,
  matrixCopy, mpbScope, partyCopy, partyGrid, partyMatrix, type DistrictYearMatrix, compareByRegion, compareCopy, compareFigures, floodMatrix, foreignOnlyBudgets,
  inView, linesMatrix, panelDots, topicFor, floodBicamScope, withLinesColumn, type BudgetKey, type CompareTopic, type FloodCompareSummary,
  type RegionYearMatrix,
} from "../src/lib/mpb-compare";

type Check = (name: string, ok: boolean, detail?: string) => void;
interface Opts { out: string; words: (s: string) => number; readerCopyHits: (s: string) => string[] }

const n = (v: number) => v.toLocaleString("en-US");
const sentences = (s: string) => s.split(/(?<=[.!?])\s+/);

/** RFC 4180 rows (quoted fields may hold commas, quotes and newlines). */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/**
 * The region-by-year matrix (Jason, 2026-11-06: "a matrix of the MPBs per region and per year … the same for flood
 * control"): each budget's column adds up to its total, the totals are the build's (and the chart's), and the columns the
 * page also maps equal the by-region figures from the drawn lines.
 */
function verifyMatrix(
  check: Check, topic: CompareTopic, data: MpbData, m: RegionYearMatrix, total: (key: string) => { lines: number; php: number } | undefined,
  o?: Opts, builtAt = "",
): void {
  // The shareable image's words (Jason, 2026-11-06: "a shareable version of that with our BetterGov logo, our disclaimer").
  if (o) {
    const mc = matrixCopy(topic, m, builtAt);
    const words = [mc.kicker, mc.title, mc.dek, ...mc.notes, mc.disclaimer];
    check(`matrix image: "${mc.title}", the disclaimer, the source and the address; ${mc.notes.length} notes, in plain words`,
      mc.disclaimer === COMPARE_CARD_DISCLAIMER && mc.source[1].startsWith(topic.url) && /As of /.test(mc.source[1])
        && mc.notes.some((x) => /not yet law/.test(x)) && mc.notes.some((x) => /not spending/.test(x))
        && (!m.budgets.some((b) => b.note) || mc.notes.some((x) => x.startsWith("* ")))
        && /\.png$/.test(topic.matrixImageName) && words.flatMap(o.readerCopyHits).length === 0,
      words.flatMap(o.readerCopyHits).join(", "));
  }
  const sums = m.budgets.map((_, i) => m.rows.reduce((a, r) => ({ lines: a.lines + r.cells[i].lines, php: a.php + r.cells[i].php }), { lines: 0, php: 0 }));
  check(`matrix: ${m.rows.length} regions × ${m.budgets.length} budgets (${m.budgets[0].key} to ${m.budgets[m.budgets.length - 1].key}); every column adds up to its total`,
    m.rows.every((r) => r.cells.length === m.budgets.length)
      && sums.every((s, i) => s.lines === m.totals[i].lines && s.php === m.totals[i].php));
  const off = m.budgets.filter((b, i) => { const t = total(b.key); return !t || t.php !== m.totals[i].php || t.lines !== m.totals[i].lines; });
  check(`matrix: every budget's total is the build's${topic.key === "flood" ? " and the flood control chart's" : ""}`, off.length === 0,
    off.map((b) => b.key).join(", "));
  const byRegion = compareByRegion(data, topic.budgets);
  const mapped = topic.budgets.map((k) => m.budgets.findIndex((b) => b.key === k));
  check(`matrix: its ${topic.budgets.join(", ")} columns equal the by-region figures of the mapped lines, region by region`,
    mapped.every((i) => i >= 0) && byRegion.length > 0 && byRegion.every((r) => {
      const row = m.rows.find((x) => x.region === r.region);
      return !!row && topic.budgets.every((k, j) => row.cells[mapped[j]].php === r.by[k].php && row.cells[mapped[j]].lines === r.by[k].lines);
    }));
}

/**
 * Each Congress's seats on today's districts (parties/congress-seats.json, `npm run build:hgab-congress-seats`): the five
 * Congresses, every district counted once per Congress, the 20th's parties the by-party page's, the 18th's and 19th's the
 * by-party page's election seats wherever that page matched a race to one district with the same towns.
 */
function verifyCongressSeats(check: Check, o: Opts): CongressSeatsFile | null {
  process.stdout.write("\nparties/congress-seats.json (each Congress's representative and party, for the party-by-year grids)\n");
  const path = resolve(o.out, "parties/congress-seats.json");
  check("congress-seats.json present (npm run build:hgab-congress-seats)", existsSync(path), path);
  if (!existsSync(path)) return null;
  const C = JSON.parse(readFileSync(path, "utf8")) as CongressSeatsFile;
  const P = JSON.parse(readFileSync(resolve(o.out, "parties/parties.json"), "utf8")) as PartiesData;
  check(`the five Congresses, 16th to 20th, with the budgets each passed (${C.terms.map((t) => `${t.congress}th: ${t.budget_years.join("/")}`).join("; ")})`,
    C.terms.map((t) => `${t.year}:${t.budget_years.join(",")}`).join("|") === CONGRESS_TERMS.map((t) => `${t.year}:${t.budget_years.join(",")}`).join("|")
      && [2015, 2019, 2020, 2023, 2026, 2027].every((fy) => termOfYear(fy)?.budget_years.includes(fy)));
  check(`every one of the 254 districts counted once per Congress (${C.terms.map((t) => `${t.year}: ${t.counts.same} same, ${t.counts.changed} changed, ${t.counts.absent} no race`).join("; ")})`,
    C.terms.every((t) => t.counts.same + t.counts.changed + t.counts.absent === 254 && Object.keys(t.seats).length === t.counts.same + t.counts.changed));
  const t25 = C.terms.find((t) => t.year === 2025)!;
  const off25 = P.seats.filter((s) => t25.seats[s.district_id]?.[0] !== s.party);
  check("20th Congress: each district's party is the by-party page's", off25.length === 0 && P.seats.length === 254, off25.slice(0, 3).map((s) => s.district_id).join(", "));
  const alias = (p: string | null) => (p ? PARTY_CODE_ALIASES[p] ?? p : null);
  const crossed: string[] = [];
  let compared = 0;
  for (const e of P.elections.filter((x) => x.year === 2019 || x.year === 2022)) {
    const t = C.terms.find((x) => x.year === e.year)!;
    for (const s of e.seats) {
      if (s.territory !== "same" || s.district_ids.length !== 1) continue;
      compared++;
      const ours = t.seats[s.district_ids[0]];
      if (!ours || ours[2] !== "same" || ours[0] !== alias(s.party)) crossed.push(`${e.year} ${s.district_ids[0]}: ${ours?.[0]} vs ${s.party}`);
    }
  }
  check(`18th and 19th Congress: ${compared} seats compared with the by-party page's elections, party and towns alike`, compared > 400 && crossed.length === 0, crossed.slice(0, 3).join("; "));
  check("party codes read alike across years (2016's LAKAS-CMD is LAKAS)",
    C.terms.every((t) => Object.values(t.seats).every((x) => !x[0] || !(x[0] in PARTY_CODE_ALIASES))));

  // How we read parties (Jason, 2026-11-06: "We need the data exposed on how we mapped the parties … the data should be
  // cited properly, the data are based on electoral data"): the citation, every seat's race, the CSV.
  check("the file cites the election data: Open Halalan's citation, BetterGov Dynasties, the data's date and license; 254 districts named",
    !!C.source.citation && /Open Halalan/.test(C.source.citation) && /dynasties\.bettergov\.ph/.test(C.source.site ?? "")
      && !!C.source.data_vintage && !!C.source.license && /not recorded/.test(C.source.note) && (C.districts?.length ?? 0) === 254);
  // A seat with no race is one the by-party page reads from outside the results (a special election), with its source.
  const noRace = C.terms.flatMap((t) => Object.values(t.seats).filter((x) => !x[3] && !/special election.*Source: https?:\/\//.test(x[7] ?? "")));
  const multi = C.terms.flatMap((t) => Object.values(t.seats).filter((x) => /an error in the source/.test(x[7] ?? "")));
  check(`every seat names its race (Dynasties id) and, when one person won, the winner; ${multi.length} one-seat races with several winners flagged, none given a party`,
    noRace.length === 0 && multi.every((x) => !x[0])
      && C.terms.every((t) => Object.values(t.seats).every((x) => !x[0] || !!x[4] || /two-seat race|House lists two/i.test(`${x[7] ?? ""} ${x[1] ?? ""}`) || (x[1] ?? "").includes(" / "))));
  const csvPath = resolve(o.out, "parties/congress-seats.csv");
  if (existsSync(csvPath)) {
    const text = readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "");
    const lines = text.trimEnd().split("\n");
    const head = lines[0].split(",");
    check(`congress-seats.csv: its ${head.length} columns are the fields the page describes; ${lines.length - 1} rows, 254 per Congress; checksum the JSON's`,
      head.join() === CONGRESS_SEATS_CSV_FIELDS.map((f) => f.name).join() && lines.length - 1 === 254 * C.terms.length
        && C.terms.every((t) => lines.filter((l) => l.startsWith(`${t.congress},${t.year},`)).length === 254)
        && createHash("sha256").update(readFileSync(csvPath)).digest("hex") === C.outputs?.["congress-seats.csv"].sha256,
      head.join(","));
  } else check("congress-seats.csv present", false, csvPath);

  // The party data disclaimer, on every section that shows a party (Jason: "We need disclaimers on the sections with
  // party data", "full disclaimers that members switch parties").
  const b = DISCLAIMER_PARTY_DATA.body;
  check("the party data disclaimer: election results, Open Halalan and BetterGov Dynasties, members switch parties, not recorded, how seats match, no allegations; links the page; plain, at most 25 words a sentence",
    /election results/.test(b) && /Open Halalan/.test(b) && /BetterGov Dynasties/.test(b) && /switch parties during a term/.test(b)
      && /not recorded/.test(b) && /towns changed carries no party/.test(b) && /irregularity or wrongdoing/.test(b)
      && b.endsWith(`${PARTY_DATA_LINK_TEXT}.`) && sentences(b).every((x) => o.words(x) <= 25) && o.readerCopyHits(b).length === 0,
    sentences(b).map((x) => o.words(x)).join(", "));
  return C;
}

/**
 * The party-by-year grid (Jason, 2026-11-06: "map the charts based on their political party for that year"): every
 * column adds up to the region grid's total; each budget carries the Congress that passed it; a party's budget is only
 * districts it held with the same towns; the drawn rows (folded, plain) add up too; the words are plain.
 */
function verifyPartyMatrix(check: Check, o: Opts, topic: CompareTopic, dm: DistrictYearMatrix, regionTotals: Array<{ lines: number; php: number }>,
  C: CongressSeatsFile, builtAt: string): void {
  const m = partyMatrix(dm, C);
  const sum = (rows: typeof m.rows, i: number) => rows.reduce((a, r) => ({ lines: a.lines + r.cells[i].lines, php: a.php + r.cells[i].php }), { lines: 0, php: 0 });
  check(`party grid: every column's rows (parties and the rows with none) add up to the region grid's total`,
    m.budgets.every((_, i) => { const t = sum(m.rows, i); return t.php === regionTotals[i].php && t.lines === regionTotals[i].lines; })
      && dm.budgets.every((_, i) => dm.rows.reduce((a, r) => a + r.cells[i].php, 0) === regionTotals[i].php));
  check(`party grid: each budget carries the Congress that passed it (${m.terms.map((t, i) => `${m.budgets[i].key} ${t.congress}th`).filter((_, i) => i === 0 || m.terms[i].congress !== m.terms[i - 1].congress).join(", ")})`,
    m.budgets.every((b, i) => termOfYear(b.fy)?.year === m.terms[i].year));
  const wrong: string[] = [];
  m.budgets.forEach((b, i) => {
    const t = C.terms.find((x) => x.year === m.terms[i].year)!;
    let party = 0;
    for (const r of dm.rows) {
      const s = r.district ? t.seats[r.district] : undefined;
      if (s && s[2] === "same" && s[0]) party += r.cells[i].php;
    }
    const got = m.rows.filter((r) => r.kind === "party").reduce((a, r) => a + r.cells[i].php, 0);
    if (got !== party) wrong.push(b.key);
  });
  check("party grid: a party's budget is only the districts it held with the same towns; held counts within the Congress's",
    wrong.length === 0 && m.rows.filter((r) => r.kind === "party").every((r) => r.held.every((h, i) => h <= (C.terms.find((x) => x.year === m.terms[i].year)?.counts.same ?? 0))),
    wrong.join(", "));
  const grid = partyGrid(m);
  check(`party grid as drawn: ${grid.spec.rows.filter((r) => r.heat).length - (grid.folded.length ? 1 : 0)} parties, ${grid.folded.length} folded into Other parties, every column still adding up`,
    m.budgets.every((_, i) => grid.spec.rows.reduce((a, r) => a + r.cells[i].php, 0) === regionTotals[i].php)
      && grid.spec.groups!.reduce((a, g) => a + g.span, 0) === m.budgets.length && grid.spec.rows.every((r) => r.titles.length === m.budgets.length));
  const cp = partyCopy(topic, m, builtAt, grid.folded);
  const words = [cp.kicker, cp.title, cp.dek, ...cp.notes, cp.disclaimer];
  check("party grid's words: the Congress rule, no switches captured, districts held, the disclaimer; plain, sentences of at most 25 words",
    cp.disclaimer === PARTY_CARD_DISCLAIMER && sentences(cp.disclaimer).every((x) => o.words(x) <= 20)
      && cp.notes.some((x) => /Congress that passed it, elected in 2013 \(2015–2016\)/.test(x)) && cp.notes.some((x) => /switches during a term are not captured/.test(x))
      && cp.notes.some((x) => /number of districts it held/.test(x)) && /\.png$/.test(topic.partyImageName)
      && words.flatMap(o.readerCopyHits).length === 0 && cp.notes.flatMap(sentences).every((x) => o.words(x) <= 25),
    [...words.flatMap(o.readerCopyHits), ...cp.notes.flatMap(sentences).filter((x) => o.words(x) > 25)].join(" | "));
}

/** The checks both pages share: totals, kinds, regions, dots and colours, plain words, the title. */
function verifyTopic(
  check: Check, o: Opts, topic: CompareTopic, data: MpbData, builtAt: string,
  budget: (key: BudgetKey) => { lines: number; php: number }, foreignOnly: BudgetKey[],
): void {
  const f = compareFigures(data);
  for (const k of topic.budgets) {
    check(`${k}: ${n(f.budgets[k].lines)} lines and their amount, as the build's summary has them`,
      f.budgets[k].lines === budget(k).lines && f.budgets[k].php === budget(k).php);
  }
  check("the three kinds add up: NEP = in both + not in the House bill, House bill = in both + not in the NEP",
    f.paired.lines + f.nepOnly.lines === f.nep.lines && f.paired.lines + f.houseOnly.lines === f.house.lines
      && f.paired.nep_php + f.nepOnly.php === f.nep.php && f.paired.house_php + f.houseOnly.php === f.house.php
      && f.paired.higher + f.paired.lower + f.paired.same === f.paired.lines
      && f.nep.php === f.budgets["nep-2027"].php && f.house.php === f.budgets["house-2027"].php);
  const regions = compareByRegion(data, topic.budgets);
  check("the regions add up to the totals, in every budget",
    topic.budgets.every((k) => regions.reduce((a, r) => a + r.by[k].php, 0) === f.budgets[k].php
      && regions.reduce((a, r) => a + r.by[k].lines, 0) === f.budgets[k].lines));
  // Every map: one dot per placed line, coloured by match on the House bill / 2027 map, one colour on a budget's own
  // (the NEP blue; 2025 red, 2026 blue).
  const cp = compareCopy(topic, f, builtAt, { foreignOnly });
  const counts = topic.panels.map((p) => {
    const ds = panelDots(data, p);
    const c = { blue: 0, red: 0, yellow: 0, off: ds.filter((d) => !inView(d)).length };
    for (const d of ds) c[d.color]++;
    return { panel: p, ...c };
  });
  const drawn = (k: BudgetKey) => f.budgets[k].lines - f.undrawn[k].lines;
  const drawnCls = (cls: string, amount: "nep" | "house") =>
    data.lines.filter((l) => l.fy === 2027 && l.cls === cls && l.level !== "none" && l[amount] != null).length;
  const ok = counts.every((c) => {
    if (c.panel === "gaa-2025" || c.panel === "gaa-2026") return c[GAA_PANEL_COLOR[c.panel]] === drawn(c.panel) && c.blue + c.red + c.yellow === drawn(c.panel);
    if (c.panel === "nep") return c.blue === drawn("nep-2027") && c.red + c.yellow === 0;
    if (c.panel === "senate") {
      // The Senate map: the lines it keeps, blue and red by their House bill match; the House bill lines it cuts, yellow.
      const placed = (f: (l: MpbData["lines"][number]) => boolean) => data.lines.filter((l) => l.fy === 2027 && l.level !== "none" && f(l)).length;
      return c.blue === placed((l) => l.senate != null && l.cls !== "house_only") && c.red === placed((l) => l.senate != null && l.cls === "house_only")
        && c.yellow === placed((l) => l.house != null && l.senateStatus != null && l.senate == null) && c.blue + c.red === drawn("senate-2027");
    }
    if (c.panel === "bicam") {
      // The bicam map: the lines it funds, red when no NEP line matches (House additions, and lines only the bicam has
      // here), blue otherwise; the House bill lines it doesn't fund, yellow.
      const placed = (f: (l: MpbData["lines"][number]) => boolean) => data.lines.filter((l) => l.fy === 2027 && l.level !== "none" && f(l)).length;
      const red = (l: MpbData["lines"][number]) => l.cls === "house_only" || l.cls === "bicam_only";
      return c.blue === placed((l) => l.bicam != null && !red(l)) && c.red === placed((l) => l.bicam != null && red(l))
        && c.yellow === placed((l) => l.house != null && l.bicamStatus != null && l.bicam == null) && c.blue + c.red === drawn("bicam-2027");
    }
    return c.blue === drawnCls("paired", "house") && c.red === drawnCls("house_only", "house") && c.yellow === drawnCls("nep_only", "nep")
      && c.blue + c.red === drawn("house-2027");
  });
  const colourWords = (c: { blue: number; red: number; yellow: number }) =>
    (["blue", "red", "yellow"] as const).filter((k) => c[k]).map((k) => `${n(c[k])} ${k}`).join(", ");
  check(`every placed line is a dot: ${counts.map((c) => `${c.panel} ${colourWords(c)}`).join("; ")}; `
    + `${counts.reduce((a, c) => a + c.off, 0)} outside the drawn view [${COMPARE_VIEW.join(", ")}]`,
    ok && counts.reduce((a, c) => a + c.off, 0) <= 25 && cp.panels.map((p) => p.key).join() === topic.panels.join());
  const unmapped = data.lines.filter((l) => l.fy === 2027 && l.level === "none");
  check(`FY2027 lines not drawn: ${unmapped.length}, all budgeted nationwide and named in the notes`,
    f.unmapped.lines === unmapped.length && unmapped.every((l) => l.region == null)
      && (unmapped.length === 0 || cp.notes.includes(`${n(unmapped.length)} lines budgeted nationwide`)));
  // The figure compares totals only (Jason, 2026-11-05: "let's just compare the totals for both").
  const numbers = [...cp.cells.flatMap((c) => [c.strong, c.span]), ...cp.panels.flatMap((p) => [p.lines, ...p.amounts.map((a) => a.php)])];
  const words = [cp.notes, ...numbers, ...cp.legend.flatMap((g) => [g.title ?? "", ...g.items.map((l) => l.label)]), ...cp.panels.map((p) => p.sub)];
  // Each map's colours are named on the legend (Jason, 2026-11-05: "the legend with red made it confusing for 2025 as
  // 2025 is red"): a GAA year's colour beside its year, the House bill / 2027 map's three in their own group.
  const gaaPanels = topic.panels.filter((p): p is "gaa-2025" | "gaa-2026" => p === "gaa-2025" || p === "gaa-2026");
  // With the bicam map, its own group comes last: red and yellow (flood control: blue too, as its other maps have no NEP map).
  const bicamGroup = topic.panels.includes("bicam") ? cp.legend[cp.legend.length - 1] : null;
  const bicamLegend = !bicamGroup || (bicamGroup.title === "On the bicam map:"
    && bicamGroup.items.map((l) => l.color).join() === (topic.key === "flood" ? "blue,red,yellow" : "red,yellow"));
  const legend = bicamGroup ? cp.legend.slice(0, -1) : cp.legend;
  const matchGroup = legend[legend.length - 1];
  // With the Senate map: blue and red for every map, then yellow named for each map it means something on.
  const senateLegend = topic.panels.includes("senate")
    && legend.map((g) => `${g.title ?? ""}:${g.items.map((l) => l.color).join("+")}`).join("|") === ":blue+red|On the House bill map::yellow|On the Senate map::yellow";
  check(`the legend names each map's colours (${cp.legend.map((g) => `${g.title ? `${g.title} ` : ""}${g.items.map((l) => `${l.color} ${l.label}`).join(", ")}`).join(" | ")})`,
    bicamLegend && (senateLegend || (gaaPanels.every((p) => legend.some((g) => g.title == null && g.items.some((l) => l.color === GAA_PANEL_COLOR[p] && l.label.startsWith(p.slice(4)))))
      && matchGroup.items.map((l) => l.color).join() === "blue,red,yellow"
      && (gaaPanels.length === 0 ? legend.length === 1 : legend.length === 2 && /2027/.test(matchGroup.title ?? "")))));
  check("the figure's notes are sentences of at most 25 words", sentences(cp.notes).every((x) => o.words(x) <= 25),
    sentences(cp.notes).filter((x) => o.words(x) > 25).join(" | "));
  check("the figure's numbers compare totals only: each map's lines and amount(s), and the changes; no count by match",
    !/\b(only|in both|not in the|added)\b/i.test(numbers.join(" "))
      && /yellow lines are not in the House bill’s total/i.test(cp.notes) && /candidates, not confirmed changes/.test(cp.notes));
  check("the figure's words are plain", words.flatMap(o.readerCopyHits).length === 0, words.flatMap(o.readerCopyHits).join(", "));
  // Jason (2026-11-05): "I need a disclaimer". The figure travels without the page, so it carries its own.
  check("the figure carries its disclaimer: independent and unofficial, not evidence of wrongdoing; two sentences of at most 20 words",
    cp.disclaimer === COMPARE_CARD_DISCLAIMER && sentences(cp.disclaimer).length === 2 && sentences(cp.disclaimer).every((x) => o.words(x) <= 20)
      && /independent and unofficial/i.test(cp.disclaimer) && /not evidence of wrongdoing/.test(cp.disclaimer)
      && o.readerCopyHits(cp.disclaimer).length === 0, cp.disclaimer);
  const title = cp.title.map((line) => line.map((r) => r.text).join(""));
  check(`the large title names the subject ("${topic.subject}"), then the totals`,
    title[0] === topic.subject && /in the (2027 )?(House bill|bicam)/.test(title.slice(1).join(" ")) && title.length >= 2, title.join(" / "));
  process.stdout.write(`  ${topic.budgets.map((k) => `${k} ${f.budgets[k].lines} lines ₱${(f.budgets[k].php / 1e9).toFixed(2)}B`).join(" · ")} · House only ${f.houseOnly.lines} · NEP only ${f.nepOnly.lines}\n`);
}

/**
 * The Senate committee report on the 2027 House bill lines (Jason, 2026-11-23: "We need to add the Senate CR on the MPB
 * pages"): senate.json has one row per House bill line, its checks passed, its totals recompute from the rows, the
 * lines take its amounts (cut lines none), and senate.csv is the JSON's, row by row. Returns the file, applied to `data`.
 */
function verifyMpbSenate(check: Check, data: MpbData, dir: string, S: MpbSummary): MpbSenateFile | null {
  const path = resolve(dir, "senate.json");
  check("senate.json present (npm run build:mpb-senate)", existsSync(path), path);
  if (!existsSync(path)) return null;
  const SN = JSON.parse(readFileSync(path, "utf8")) as MpbSenateFile;
  check("senate.json: every check the build ran passed", SN.checks.length > 0 && SN.checks.every((c) => c.ok), SN.checks.filter((c) => !c.ok).map((c) => c.key).join(", "));
  const house = data.lines.filter((l) => l.fy === 2027 && l.house != null);
  const ids = new Set(SN.rows.map((r) => r[0]));
  check(`senate.json: one row per House bill line (${n(house.length)}), each status known`,
    SN.rows.length === house.length && ids.size === house.length && house.every((l) => ids.has(l.id))
      && SN.statuses.join() === MPB_SENATE_STATUSES.join() && SN.rows.every((r) => r[2] >= 0 && r[2] < SN.statuses.length));
  applyMpbSenate(data, SN);
  const kept = house.filter((l) => l.senate != null);
  const cut = house.filter((l) => l.senate == null);
  const sum = (xs: typeof house, f: (l: (typeof house)[number]) => number) => xs.reduce((a, l) => a + f(l), 0);
  check(`senate.json: its totals are its rows: ${n(kept.length)} kept (₱${n(SN.totals.senate.php)}), ${n(cut.length)} cut (₱${n(SN.totals.cut.php)} in the House bill)`,
    kept.length === SN.totals.senate.lines && sum(kept, (l) => l.senate!) === SN.totals.senate.php
      && cut.length === SN.totals.cut.lines && sum(cut, (l) => l.house!) === SN.totals.cut.php
      && cut.every((l) => l.senateStatus === "cut") && kept.every((l) => l.senateStatus !== "cut")
      && cut.filter((l) => l.cls === "house_only").length === SN.totals.cut_inserted.lines
      && SN.totals.house.lines === house.length && SN.totals.house.php === sum(house, (l) => l.house!));
  // The map's third 2027 stage (/multi-purpose/map): its year bar and placement row, counted from the lines.
  const house27 = S.budgets.find((b) => b.key === "house-2027")!;
  const st = senateBudgetStat(data, house27, SN);
  const levelSum = Object.values(st.levels).reduce((a, v) => a + v, 0);
  check(`map: the Senate stage's bar and placement row are the sidecar's (${n(st.lines)} lines, every one placed once; ${n(st.pap_lines)} on the line, ${n(st.title_only_lines)} by title)`,
    st.lines === SN.totals.senate.lines && st.php === SN.totals.senate.php && levelSum === st.lines
      && st.pap_lines + st.title_only_lines === st.lines && st.pap_php + st.title_only_php === st.php && st.listed_at_zero === SN.totals.cut.lines
      && data.lines.filter((l) => l.fy === 2027 && lineAmount(l, "senate") != null).length === st.lines);
  // The budget-by-year chart's FY2027 Senate bar (history.json, build:hgab-history) counts the budget lines only: the
  // House-bill lines on the multi-purpose building line the report keeps, at its amounts.
  const historyPath = resolve(dir, "..", "history.json");
  if (existsSync(historyPath)) {
    const H = JSON.parse(readFileSync(historyPath, "utf8")) as { columns: Array<{ key: string }>; series: Array<{ key: string; php: Array<number | null> }> };
    const ci = H.columns.findIndex((c) => c.key === "senate-2027");
    const chart = ci >= 0 ? H.series.find((x) => x.key === "mpb")?.php[ci] : undefined;
    check(`the chart by year's FY2027 Senate bar for multi-purpose buildings (₱${n(chart ?? 0)}) is the sidecar's budget lines`,
      ci >= 0 && chart === st.pap_php, `chart ${chart}, sidecar budget lines ${st.pap_php}`);
  }
  check("senate.json: the report raises no multi-purpose building line, and reduces one at most (the House row printed as two)",
    kept.filter((l) => l.senate! > l.house!).length === 0 && kept.filter((l) => l.senate! < l.house!).length <= 1);
  const csvPath = resolve(dir, "senate.csv");
  check("senate.csv present", existsSync(csvPath), csvPath);
  if (existsSync(csvPath)) {
    const buf = readFileSync(csvPath);
    const rows = csvRows(buf.toString("utf8").replace(/^\uFEFF/, "")).filter((r) => r.length > 1);
    const head = rows[0];
    const col = (k: string) => head.indexOf(k);
    const byId = new Map(SN.rows.map((r) => [r[0], r]));
    const off = rows.slice(1).filter((r) => {
      const j = byId.get(r[col("line_id")]);
      return !j || Number(r[col("senate_php")]) !== j[1] || r[col("senate_status")] !== SN.statuses[j[2]];
    });
    check(`senate.csv: one row per House bill line, its Senate amount and status the JSON's; checksum the JSON's (${head.length} columns)`,
      rows.length - 1 === SN.rows.length && off.length === 0 && createHash("sha256").update(buf).digest("hex") === SN.outputs["senate.csv"].sha256,
      off.slice(0, 3).map((r) => r[0]).join(", "));
  }
  return SN;
}

/**
 * The bicam report on a topic's 2027 lines (Jason, 2026-12-27: "We need our infrastructure pages to now include the bicam
 * values as well"): bicam.json has one row per 2027 line of the map, its checks passed, the lines only it has are in the
 * map's format with no NEP or House bill amount, its totals recount from the rows once applied, and bicam.csv is the
 * JSON's, row for row. Returns the file, applied to `data`; null when it isn't built (the pages then show three stages).
 */
function verifyBicamSidecar(check: Check, data: MpbData, dir: string, house27: MpbBudgetStat | null): MpbBicamFile | null {
  const path = resolve(dir, "bicam.json");
  check("bicam.json present (npm run build:infra-bicam)", existsSync(path), path);
  if (!existsSync(path)) return null;
  const BC = JSON.parse(readFileSync(path, "utf8")) as MpbBicamFile;
  check("bicam.json: every check the build ran passed", BC.checks.length > 0 && BC.checks.every((c) => c.ok), BC.checks.filter((c) => !c.ok).map((c) => c.key).join(", "));
  const fy27 = data.lines.filter((l) => l.fy === 2027);
  const ids = new Set(BC.rows.map((r) => r[0]));
  check(`bicam.json: one row per 2027 line of the map (${n(fy27.length)}), each status and origin known`,
    BC.rows.length === fy27.length && ids.size === fy27.length && fy27.every((l) => ids.has(l.id))
      && BC.statuses.join() === MPB_BICAM_STATUSES.join() && BC.origins.join() === MPB_BICAM_ORIGINS.join()
      && BC.rows.every((r) => r[2] >= 0 && r[2] < BC.statuses.length) && BC.extra_rows.every((r) => r[1] >= 0 && r[1] < BC.statuses.length && r[2] >= 0 && r[2] < BC.origins.length));
  const extra = decodeMpbLines(BC.extra);
  check(`bicam.json: the ${n(extra.lines.length)} lines only it has are in the map's format, 2027, with no NEP or House bill amount, each funded`,
    extra.lines.length === BC.extra_rows.length && extra.lines.length === BC.totals.extra.lines
      && extra.lines.every((l) => l.fy === 2027 && l.nep == null && l.house == null && l.gaa == null && !ids.has(l.id))
      && BC.extra_rows.every((r) => r[0] > 0) && BC.extra_rows.reduce((a, r) => a + r[0], 0) === BC.totals.extra.php);
  const before = data.lines.length;
  applyMpbBicam(data, BC);
  const funded = data.lines.filter((l) => l.fy === 2027 && l.bicam != null);
  const house = data.lines.filter((l) => l.fy === 2027 && l.house != null);
  const dropped = house.filter((l) => l.bicam == null);
  const sum = (xs: MpbData["lines"], f: (l: MpbData["lines"][number]) => number) => xs.reduce((a, l) => a + f(l), 0);
  check(`bicam.json: its totals are its rows: ${n(funded.length)} lines (₱${n(BC.totals.bicam.php)}); ${n(dropped.length)} House bill lines not in it (₱${n(BC.totals.dropped_house.php)} in the House bill)`,
    data.lines.length === before + extra.lines.length && data.lines.slice(before).every((l) => l.cls === "bicam_only" && l.bicamOrigin != null)
      && funded.length === BC.totals.bicam.lines && sum(funded, (l) => l.bicam!) === BC.totals.bicam.php
      && dropped.length === BC.totals.dropped_house.lines && sum(dropped, (l) => l.house!) === BC.totals.dropped_house.php
      && house.length === BC.totals.house.lines && sum(house, (l) => l.house!) === BC.totals.house.php
      && fy27.every((l) => l.bicamStatus != null) && dropped.every((l) => l.bicamStatus !== "same"));
  if (house27) {
    // The map's fourth 2027 stage (/multi-purpose/map): its year bar and placement row, counted from the lines.
    const st = bicamBudgetStat(data, house27, BC);
    check(`map: the bicam stage's bar and placement row are the sidecar's (${n(st.lines)} lines, every one placed once)`,
      st.lines === BC.totals.bicam.lines && st.php === BC.totals.bicam.php && Object.values(st.levels).reduce((a, v) => a + v, 0) === st.lines
        && st.listed_at_zero === BC.totals.dropped_house.lines && data.lines.filter((l) => l.fy === 2027 && lineAmount(l, "bicam") != null).length === st.lines);
  }
  const csvPath = resolve(dir, "bicam.csv");
  check("bicam.csv present", existsSync(csvPath), csvPath);
  if (existsSync(csvPath)) {
    const buf = readFileSync(csvPath);
    const rows = csvRows(buf.toString("utf8").replace(/^\uFEFF/, "")).filter((r) => r.length > 1);
    const [head, ...body] = rows;
    const col = (k: string) => head.indexOf(k);
    const want = [
      ...BC.rows.map((r) => [r[0], r[1] || "", BC.statuses[r[2]], "house_bill_or_nep"]),
      ...extra.lines.map((l, k) => [l.id, BC.extra_rows[k][0], BC.statuses[BC.extra_rows[k][1]], "bicam_report"]),
    ];
    const off = body.filter((r, i) => !want[i] || r[col("line_id")] !== want[i][0] || r[col("bicam_php")] !== String(want[i][1])
      || r[col("bicam_status")] !== want[i][2] || r[col("line_source")] !== want[i][3]);
    check(`bicam.csv: one row per line (${n(body.length)}), its bicam amount, status and source the JSON's; checksum the JSON's (${head.length} columns)`,
      body.length === want.length && off.length === 0 && createHash("sha256").update(buf).digest("hex") === BC.outputs["bicam.csv"].sha256,
      off.slice(0, 3).map((r) => r[0]).join(", "));
  }
  return BC;
}

export function verifyMpbCompare(check: Check, o: Opts): void {
  const C = verifyCongressSeats(check, o);
  process.stdout.write("\nmulti-purpose/nep-vs-house-bill (the 2027 NEP, House bill, Senate committee report and bicam report side by side)\n");
  const dir = resolve(o.out, "mpb-years");
  const files = ["lines.json", "summary.json"].map((f) => resolve(dir, f));
  check("the map's lines and summary present", files.every((f) => existsSync(f)), dir);
  if (files.every((f) => existsSync(f))) {
    const data = decodeMpbLines(JSON.parse(readFileSync(files[0], "utf8")) as MpbLinesFile);
    const S = JSON.parse(readFileSync(files[1], "utf8")) as MpbSummary;
    const SN = verifyMpbSenate(check, data, dir, S);
    if (!SN) return;
    const BC = verifyBicamSidecar(check, data, dir, S.budgets.find((b) => b.key === "house-2027") ?? null);
    const topic = topicFor(COMPARE_TOPICS.mpb, !!BC);
    const total = (key: string) => (key === "senate-2027" ? SN.totals.senate : key === "bicam-2027" ? BC?.totals.bicam : S.budgets.find((x) => x.key === key));
    verifyTopic(check, o, topic, data, S.built_at, (key) => total(key)!, []);
    const m = linesMatrix(data, [
      ...S.budgets.map((b) => ({ key: b.key, fy: b.fy, stage: b.stage, ...(b.pap_rule ? {} : { note: "title_only" as const }) })),
      { key: "senate-2027", fy: 2027, stage: "senate" as const },
      ...(BC ? [{ key: "bicam-2027", fy: 2027, stage: "bicam" as const }] : []),
    ]);
    verifyMatrix(check, topic, data, m, total, o, S.built_at);
    if (C) verifyPartyMatrix(check, o, topic, linesDistrictMatrix(data, m.budgets), m.totals, C, S.built_at);
    // About this data (Jason, 2026-11-06: "Let's do the same for MPBs"): the grouping, the fields, the CSV.
    const all = mpbScope(data, S, SN, BC);
    const senateRow = all[S.budgets.length];
    check("how we grouped them: the Senate committee report's row, after the budgets: its lines and amount, by heading, its cuts listed at ₱0",
      all.length === S.budgets.length + 1 + (BC ? 1 : 0) && senateRow.stage === "senate" && senateRow.lines === SN.totals.senate.lines
        && senateRow.php === SN.totals.senate.php && senateRow.parts.reduce((a, p) => a + p.php, 0) === SN.totals.senate.php
        && senateRow.left_out?.lines === SN.totals.cut.lines && senateRow.check === "senate_report" && senateRow.source === budgetSource(2027, "senate"));
    if (BC) {
      const bicamRow = all[all.length - 1];
      check("how we grouped them: the bicam report's row, last: its lines and amount, by heading, the House bill lines it doesn't fund listed",
        bicamRow.stage === "bicam" && bicamRow.lines === BC.totals.bicam.lines && bicamRow.php === BC.totals.bicam.php
          && bicamRow.parts.reduce((a, p) => a + p.php, 0) === BC.totals.bicam.php && bicamRow.parts.reduce((a, p) => a + p.lines, 0) === BC.totals.bicam.lines
          && bicamRow.left_out?.lines === BC.totals.dropped_house.lines && bicamRow.check === "bicam_report" && bicamRow.source === budgetSource(2027, "bicam"));
    }
    const sc = all.slice(0, S.budgets.length);
    check(`how we grouped them: one row per budget; budget lines by heading, then lines in by title; each adds up to the map's figures (${[...new Set(sc.flatMap((r) => r.parts.map((p) => p.label)))].join(" | ")})`,
      sc.length === S.budgets.length && sc.every((r, i) => {
        const b = S.budgets[i];
        const title = r.parts.find((p) => p.label.startsWith("Lines under other headings"));
        const budgetLines = r.parts.filter((p) => p !== title).reduce((a, p) => a + p.php, 0);
        return r.php === b.php && r.lines === b.lines && r.parts.reduce((a, p) => a + p.php, 0) === b.php
          && budgetLines === b.pap_php && (title?.php ?? 0) === b.title_only_php && (b.pap_rule || budgetLines === 0);
      }));
    check("how we grouped them: from 2020 the budget lines equal our chart by year; 2019 against the printed headings; the ₱0 items left out are counted",
      sc.every((r, i) => (r.fy >= 2020 ? r.check === "chart_budget_lines" && S.budgets[i].pap_php === r.chart_php : r.fy === 2019 ? r.check === "printed_headings" : r.check === null))
        && sc.every((r, i) => r.left_out?.lines === S.budgets[i].listed_at_zero) && sc.some((r) => r.left_out?.lines)
        && sc.every((r) => r.source === budgetSource(r.fy, r.stage)));
    const mpbCsv = resolve(dir, "lines.csv");
    if (existsSync(mpbCsv)) {
      const fd = readFileSync(mpbCsv).subarray(0, 4096).toString("utf8").replace(/^\uFEFF/, "");
      const head = fd.split("\n")[0].split(",");
      check(`the map's lines.csv: its ${head.length} columns are the fields the page describes, in order`,
        head.join() === MPB_CSV_FIELDS.map((f) => f.name).join(), head.join(","));
    }
    const mpbWords = [...MPB_CSV_FIELDS.map((f) => f.about), ...sc.map((r) => r.source), ...sc.flatMap((r) => r.parts.map((p) => p.label))];
    check("the fields and the grouping are in plain words", mpbWords.flatMap(o.readerCopyHits).length === 0, mpbWords.flatMap(o.readerCopyHits).join(", "));
    check(`matrix: the budgets with no multi-purpose building line (${m.budgets.filter((b) => b.note).map((b) => b.fy).join(", ")}) are marked`,
      m.budgets.filter((b) => b.note).every((b) => b.fy < 2018 && b.note === "title_only") && m.budgets.some((b) => b.note));
  }
  verifyFloodCompare(check, o, C);
}

function verifyFloodCompare(check: Check, o: Opts, C: CongressSeatsFile | null): void {
  process.stdout.write("\nflood-control (flood control in 2025, 2026 and 2027, side by side)\n");
  const dir = resolve(o.out, "flood-compare");
  const files = ["lines.json", "summary.json"].map((f) => resolve(dir, f));
  check("the flood control lines and summary present (npm run build:hgab-flood-compare)", files.every((f) => existsSync(f)), dir);
  if (!files.every((f) => existsSync(f))) return;
  const data = decodeMpbLines(JSON.parse(readFileSync(files[0], "utf8")) as MpbLinesFile);
  const S = JSON.parse(readFileSync(files[1], "utf8")) as FloodCompareSummary;
  const H = JSON.parse(readFileSync(resolve(o.out, "history.json"), "utf8")) as HistoryData;
  const col = (key: string) => H.columns.findIndex((c) => c.key === key);
  const flood = H.series.find((s) => s.key === "flood")!;
  const chart = (key: string) => flood.php[col(key)];
  check(`every budget equals the flood control chart by year: ${S.budgets.map((b) => `${b.key} ₱${n(b.php)}`).join(", ")}`,
    S.budgets.length === 4 && S.budgets.every((b) => b.php === chart(b.key) && b.history_php === b.php) && S.checks.every((c) => c.ok));
  const foreignOnly = foreignOnlyBudgets(S);
  check(`2026 is all foreign-assisted, as the chart has it (₱${n(flood.foreign_php?.[col("gaa-2026")] ?? 0)}), and only 2026`,
    foreignOnly.join() === "gaa-2026");
  check("every line is in the chart's flood control scope, in the build's format", data.lines.length > 0
    && data.lines.every((l) => l.rule === "pap" && (l.fy === 2027 ? l.cls != null : (l.fy === 2025 || l.fy === 2026) && l.gaa != null)));
  check(`the 2025 and 2026 lines are all drawn (head-office lines: ${Object.entries(S.head_office).map(([fy, h]) => `${fy} ${h.province_named} by the province named, ${h.listed_region} at the listed region`).join("; ")})`,
    data.lines.filter((l) => l.fy < 2027 && l.level === "none").length === 0
      && S.budgets.filter((b) => b.stage === "gaa").every((b) => b.not_drawn.lines === 0));
  check(`the FY2027 lines not on the map are the ${S.nationwide.lines} budgeted nationwide`,
    data.lines.filter((l) => l.fy === 2027 && l.level === "none").length === S.nationwide.lines);
  check("the page's disclaimer: enacted budgets beside proposals not yet law, placement our reading, candidates, no allegations, not spending",
    /enacted budgets/.test(DISCLAIMER_FLOOD.body) && /not yet law/.test(DISCLAIMER_FLOOD.body) && /can be wrong/.test(DISCLAIMER_FLOOD.body)
      && /candidates/.test(DISCLAIMER_FLOOD.body) && /irregularity or wrongdoing/.test(DISCLAIMER_FLOOD.body) && /not spending/.test(DISCLAIMER_FLOOD.body)
      && sentences(DISCLAIMER_FLOOD.body).every((x) => o.words(x) <= 25) && o.readerCopyHits(DISCLAIMER_FLOOD.body).length === 0,
    sentences(DISCLAIMER_FLOOD.body).map((x) => o.words(x)).join(", "));
  const BC = verifyBicamSidecar(check, data, dir, null);
  const topic = topicFor(COMPARE_TOPICS.flood, !!BC);
  if (BC) {
    const fap = BC.totals.foreign_assisted ?? { lines: 0, php: 0 };
    check(`bicam: the report's Flood Management Program (₱${n(BC.totals.program_php ?? 0)}) and the ${n(fap.lines)} foreign-assisted flood projects it prints under Foreign-Assisted Projects (₱${n(fap.php)}) make its total`,
      BC.totals.program_php != null && BC.totals.program_php + fap.php === BC.totals.bicam.php);
    const row = floodBicamScope(BC);
    check("how we grouped them: the bicam report's row, its parts adding up to its total",
      row.parts.reduce((a, p) => a + p.php, 0) === row.php && row.parts.reduce((a, p) => a + p.lines, 0) === row.lines && row.php === BC.totals.bicam.php);
    // Its column on the region and party grids is counted from the lines (withLinesColumn): it adds up to the total.
    const mx = withLinesColumn(floodMatrix(S), data, { key: "bicam-2027", fy: 2027, stage: "bicam" });
    const last = mx.totals[mx.totals.length - 1];
    check(`matrix: the bicam column adds up to the report's total (${n(last.lines)} lines, ₱${n(last.php)}); the other columns unchanged`,
      last.php === BC.totals.bicam.php && last.lines === BC.totals.bicam.lines
        && mx.rows.reduce((a, r) => a + r.cells[r.cells.length - 1].php, 0) === BC.totals.bicam.php
        && floodMatrix(S).totals.every((t, i) => t.php === mx.totals[i].php && t.lines === mx.totals[i].lines));
  }
  const floodTotal = (key: BudgetKey) => (key === "bicam-2027" ? BC!.totals.bicam : S.budgets.find((x) => x.key === key)!);
  verifyTopic(check, o, topic, data, S.built_at, floodTotal, foreignOnly);
  // The matrix's totals: the chart's from FY2020; before, the build's own (FY2019's lines add up to its printed headings).
  verifyMatrix(check, topic, data, BC ? withLinesColumn(floodMatrix(S), data, { key: "bicam-2027", fy: 2027, stage: "bicam" }) : floodMatrix(S), (key) => {
    if (key === "bicam-2027") return BC?.totals.bicam;
    const i = S.matrix.budgets.findIndex((b) => b.key === key);
    const php = col(key) >= 0 ? chart(key) : S.matrix.totals[i]?.[1];
    return i < 0 || php == null || php !== S.matrix.totals[i][1] ? undefined : { lines: S.matrix.totals[i][0], php };
  }, o, S.built_at);
  const years = Array.from({ length: 12 }, (_, i) => `gaa-${2015 + i}`).concat("nep-2027", "house-2027");
  if (C) verifyPartyMatrix(check, o, topic, floodDistrictMatrix(S), floodMatrix(S).totals, C, S.built_at);
  check(`matrix: every budget we have, FY2015 GAA to the 2027 House bill; 2015 to 2017 marked as the older code set`,
    S.matrix.budgets.map((b) => b.key).join() === years.join()
      && S.matrix.budgets.every((b) => (b.note === "former_codes") === (b.stage === "gaa" && b.fy <= 2017)));

  // How we grouped them (Jason, 2026-11-06: "we need a description how we grouped them, what fields and caveats").
  const partsOk = S.scope.every((r) => r.parts.length > 0 && r.parts.reduce((a, p) => a + p.php, 0) === r.php
    && r.parts.reduce((a, p) => a + p.lines, 0) === r.lines);
  const sameAsMatrix = S.scope.every((r, i) => r.key === S.matrix.budgets[i].key && r.php === S.matrix.totals[i][1] && r.lines === S.matrix.totals[i][0]);
  check(`how we grouped them: one row per budget; each row's parts add up to its total, which is the matrix's (${S.scope.map((r) => r.parts.map((p) => p.label).join(" + ")).filter((v, i, a) => a.indexOf(v) === i).join(" | ")})`,
    partsOk && sameAsMatrix && S.scope.length === years.length);
  check("how we grouped them: each total's check named — the chart from 2020, the printed headings in 2019, none before; flood-titled lines elsewhere tallied",
    S.scope.every((r) => (r.fy >= 2020 ? r.check === "chart" && r.chart_php === r.php : r.fy === 2019 ? r.check === "printed_headings" : r.check === null))
      && S.scope.every((r) => r.flood_titled_elsewhere.lines >= 0) && S.scope.some((r) => r.flood_titled_elsewhere.lines > 0)
      && S.scope.filter((r) => r.fy <= 2017).every((r) => r.parts.length === 1 && /Former flood control codes/.test(r.parts[0].label)));
  // The CSV: its header is the fields the page describes; one row per line; each budget's amounts add up to the matrix.
  const csvPath = resolve(dir, "lines.csv");
  check("lines.csv present, its checksum the summary's", existsSync(csvPath)
    && createHash("sha256").update(readFileSync(csvPath)).digest("hex") === S.outputs["lines.csv"].sha256);
  if (existsSync(csvPath)) {
    const rows = csvRows(readFileSync(csvPath, "utf8").replace(/^\uFEFF/, ""));
    const [head, ...body] = rows;
    const at = Object.fromEntries(head.map((h, i) => [h, i]));
    const sum = (k: string, fy: number) => body.reduce((a, r) => (Number(r[at.fiscal_year]) === fy && r[at[k]] !== "" ? { lines: a.lines + 1, php: a.php + Number(r[at[k]]) } : a), { lines: 0, php: 0 });
    const csvTotals = S.matrix.budgets.map((b) => sum(b.stage === "gaa" ? "gaa_php" : b.stage === "nep" ? "nep_php" : "house_bill_php", b.fy));
    check(`lines.csv: its ${head.length} columns are the fields the page describes, in order`, head.join() === FLOOD_CSV_FIELDS.map((f) => f.name).join(), head.join(","));
    check(`lines.csv: ${n(body.length)} rows, one per line; every budget's amounts add up to the matrix`,
      body.every((r) => r.length === head.length)
        && csvTotals.every((t, i) => t.lines === S.matrix.totals[i][0] && t.php === S.matrix.totals[i][1]));
  }
  const fieldWords = FLOOD_CSV_FIELDS.map((f) => f.about).concat(S.scope.map((r) => r.source), S.scope.flatMap((r) => r.parts.map((p) => p.label)));
  check("the fields and the grouping are in plain words", fieldWords.flatMap(o.readerCopyHits).length === 0, fieldWords.flatMap(o.readerCopyHits).join(", "));
}
