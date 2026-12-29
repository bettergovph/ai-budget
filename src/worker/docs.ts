/**
 * /docs — self-contained HTML documentation for the public API and MCP server.
 *
 * Rendered server-side with the request origin injected so every example is
 * copy-pasteable against the host it was read from. No external assets, no
 * JS framework — the page must work even when the SPA bundle doesn't.
 */

import {
  DEO_RESTRICTIONS_PATH, DEO_RESTRICTIONS_UPSTREAM_URL, DISCLAIMER_NO_ALLEGATIONS, DISCLAIMER_OFFICES,
  type Disclaimer,
} from "../lib/hgab-disclaimers";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const SITE = "https://budget.bettergov.ph";
/** The public data host: the House bill files that have no endpoint in front of them live here. */
const DATA = "https://budget-assets.bettergov.ph";

/** One House bill disclaimer, word for word, as a quoted paragraph. */
function disclaimerHtml(d: Disclaimer): string {
  return `<blockquote id="hgab-${esc(d.id)}"><b>${esc(d.title)}</b> ${esc(d.body)}</blockquote>`;
}

export function docsHtml(origin: string): string {
  const O = origin;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Philippine Budget Data API — Documentation</title>
<meta name="description" content="Public REST API and MCP server for Philippine GAA (FY2020–2026), NEP FY2027, the FY2027 House bill, and the House budget hearings.">
<style>
  :root {
    --bg: #ffffff; --fg: #1a1d21; --muted: #5b6470; --line: #e4e7eb;
    --accent: #0b5cad; --code-bg: #f4f6f8; --side-bg: #fafbfc;
    --badge-get: #0b7a3e; --badge-post: #8a4b08; --warn-bg: #fff8e6; --warn-line: #e8c76a;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #101318; --fg: #e6e9ed; --muted: #9aa4b0; --line: #262c34;
      --accent: #6ab0f3; --code-bg: #191f27; --side-bg: #14181e;
      --badge-get: #4cc27d; --badge-post: #e0a35c; --warn-bg: #2a2413; --warn-line: #6b5a1e;
    }
  }
  * { box-sizing: border-box; }
  :root { --topbar-h: 52px; }
  body { margin: 0; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--fg); }
  a { color: var(--accent); text-decoration: none; }
  a:hover { text-decoration: underline; }
  .topbar { position: sticky; top: 0; z-index: 10; height: var(--topbar-h); background: var(--bg); border-bottom: 1px solid var(--line); }
  .topbar-inner { max-width: 1180px; margin: 0 auto; height: 100%; display: flex; align-items: center; gap: 18px; padding: 0 20px; }
  .topbar .brand-link { display: flex; align-items: center; gap: 10px; color: var(--fg); font-weight: 700; font-size: 15px; white-space: nowrap; }
  .topbar .brand-link:hover { text-decoration: none; color: var(--accent); }
  .topbar .brand-link img { height: 22px; display: block; }
  .topbar .brand-sep { color: var(--line); }
  .topbar .brand-sub { color: var(--muted); font-weight: 400; font-size: 14px; }
  .topbar .spacer { flex: 1; }
  .topbar .tlink { color: var(--muted); font-size: 14px; white-space: nowrap; }
  .topbar .tlink:hover { color: var(--accent); text-decoration: none; }
  .topbar .tlink.active { color: var(--fg); font-weight: 600; }
  .layout { display: grid; grid-template-columns: 260px minmax(0, 1fr); max-width: 1180px; margin: 0 auto; }
  nav { position: sticky; top: var(--topbar-h); align-self: start; height: calc(100vh - var(--topbar-h)); overflow-y: auto; padding: 24px 16px; border-right: 1px solid var(--line); background: var(--side-bg); font-size: 14px; }
  html { scroll-padding-top: calc(var(--topbar-h) + 8px); }
  nav .brand { font-weight: 700; font-size: 15px; margin-bottom: 4px; }
  nav .sub { color: var(--muted); font-size: 12px; margin-bottom: 16px; }
  nav h4 { margin: 16px 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
  nav a { display: block; padding: 3px 0; color: var(--fg); }
  nav a:hover { color: var(--accent); text-decoration: none; }
  main { padding: 32px 40px 96px; min-width: 0; }
  h1 { font-size: 30px; margin: 0 0 4px; }
  h2 { font-size: 22px; margin: 48px 0 12px; padding-top: 16px; border-top: 1px solid var(--line); }
  h3 { font-size: 17px; margin: 32px 0 8px; }
  h4 { font-size: 14px; margin: 20px 0 6px; }
  p, ul, ol { max-width: 76ch; }
  .lead { color: var(--muted); font-size: 17px; margin-bottom: 24px; }
  code { font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; background: var(--code-bg); padding: 2px 5px; border-radius: 4px; }
  pre { background: var(--code-bg); border: 1px solid var(--line); border-radius: 8px; padding: 14px 16px; overflow-x: auto; max-width: 860px; }
  pre code { background: none; padding: 0; }
  table { border-collapse: collapse; width: 100%; max-width: 860px; margin: 12px 0; font-size: 14px; }
  th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
  td code { white-space: nowrap; }
  .ep { margin: 28px 0 8px; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .ep .method { font: 700 12px/1 ui-monospace, monospace; color: #fff; background: var(--badge-get); padding: 4px 8px; border-radius: 5px; }
  .ep .method.post { background: var(--badge-post); }
  .ep code { font-size: 15px; background: none; padding: 0; }
  blockquote { margin: 12px 0; padding: 4px 0 4px 16px; border-left: 3px solid var(--warn-line); max-width: 812px; }
  .note { background: var(--warn-bg); border: 1px solid var(--warn-line); border-radius: 8px; padding: 12px 16px; max-width: 828px; margin: 16px 0; }
  .pill-row { display: flex; gap: 8px; flex-wrap: wrap; margin: 16px 0 8px; }
  .pill { border: 1px solid var(--line); border-radius: 999px; padding: 4px 12px; font-size: 13px; color: var(--muted); }
  @media (prefers-color-scheme: dark) {
    .topbar .brand-link img { filter: brightness(0) invert(1); }
  }
  @media (max-width: 860px) {
    .layout { grid-template-columns: 1fr; }
    nav { position: static; height: auto; border-right: 0; border-bottom: 1px solid var(--line); }
    main { padding: 24px 20px 80px; }
  }
  @media (max-width: 700px) {
    .topbar .brand-sub, .topbar .brand-sep, .topbar .thide { display: none; }
    .topbar-inner { gap: 14px; padding: 0 16px; }
  }
</style>
</head>
<body>
<header class="topbar">
  <div class="topbar-inner">
    <a class="brand-link" href="/">
      <img src="https://assets.bettergov.ph/logos/png/horizontal-primary.png" alt="BetterGov.ph">
      <span class="brand-sep">|</span>
      <span class="brand-sub">Budget Data API</span>
    </a>
    <span class="spacer"></span>
    <a class="tlink" href="/2027">NEP 2027</a>
    <a class="tlink" href="/gaa">GAA 2020–2026</a>
    <a class="tlink active" href="/docs">API docs</a>
    <a class="tlink thide" href="/api/v1/openapi.json">OpenAPI</a>
    <a class="tlink thide" href="#mcp">MCP</a>
  </div>
</header>
<div class="layout">
<nav>
  <div class="brand">PH Budget Data API</div>
  <div class="sub">v1 · REST + MCP</div>
  <h4>Getting started</h4>
  <a href="#overview">Overview</a>
  <a href="#datasets">Datasets &amp; units</a>
  <a href="#changelog">What's new</a>
  <a href="#conventions">Conventions</a>
  <a href="#pagination">Pagination</a>
  <a href="#errors">Errors</a>
  <h4>GAA FY2020–2026</h4>
  <a href="#gaa-national">National totals</a>
  <a href="#gaa-departments">Departments</a>
  <a href="#gaa-department">Department detail</a>
  <a href="#gaa-expense-classes">Expense classes</a>
  <a href="#gaa-programs">Programs</a>
  <a href="#gaa-objects">Line items</a>
  <a href="#gaa-search">Search</a>
  <h4>NEP FY2027</h4>
  <a href="#nep-overview">National overview</a>
  <a href="#nep-departments">Departments</a>
  <a href="#nep-department">Department detail</a>
  <a href="#nep-dept-rollup">Department rollups</a>
  <a href="#nep-rollup">National rollups</a>
  <h4>Budget cycle</h4>
  <a href="#cycle-overview">Coverage</a>
  <a href="#cycle-department">Department facts</a>
  <h4>Budget hearings</h4>
  <a href="#hearings-list">List hearings</a>
  <a href="#hearings-search">Search what was said</a>
  <a href="#hearings-topics">Deliberation record by topic</a>
  <a href="#hearings-timeline">Timeline &amp; transcript</a>
  <h4>Bicam FY2027</h4>
  <a href="#bicam">Rules</a>
  <a href="#bicam-overview">Overview</a>
  <a href="#bicam-department">Department, line by line</a>
  <a href="#bicam-changes">Decisions</a>
  <h4>House bill FY2027</h4>
  <a href="#hgab-rules">Rules &amp; terms</a>
  <a href="#hgab-disclaimers">Disclaimers</a>
  <a href="#hgab-overview">Overview</a>
  <a href="#hgab-datasets">Programs</a>
  <a href="#hgab-projects">Project rows</a>
  <a href="#hgab-project">One project row</a>
  <a href="#hgab-regions">Regions</a>
  <a href="#hgab-documents">Documents &amp; checks</a>
  <a href="#hgab-districts">Districts</a>
  <a href="#hgab-files">Data files</a>
  <h4>Machine access</h4>
  <a href="#openapi">OpenAPI spec</a>
  <a href="#mcp">MCP server</a>
  <a href="#mcp-install">— install in AI clients</a>
  <a href="#mcp-examples">— example prompts</a>
</nav>
<main>

<h1 id="overview">Philippine Budget Data API</h1>
<p class="lead">A free, public, read-only API over Philippine national budget data — the enacted
General Appropriations Act (FY2020–2026), the FY2027 National Expenditure Program,
budget-cycle execution data, the House budget hearings (what was actually said, topic by
topic, with timestamps), and the FY2027 House bill set against the NEP project by
project. Also available as an <a href="#mcp">MCP server</a> for AI agents.</p>

<div class="pill-row">
  <span class="pill">Base URL <code>${O}/api/v1</code></span>
  <span class="pill">No auth required</span>
  <span class="pill">CORS: open (<code>*</code>)</span>
  <span class="pill">All amounts in exact ₱ pesos</span>
</div>

<pre><code>curl ${O}/api/v1/gaa/departments
curl "${O}/api/v1/gaa/search?q=school%20building"
curl ${O}/api/v1/nep/2027</code></pre>

<p>The API is free for public use under fair-use conditions. Responses are cached at the edge
(<code>Cache-Control: public, max-age=300, s-maxage=3600</code>); data updates at most a few times a year,
so aggressive client-side caching is encouraged. Please identify heavy automated use with a
descriptive <code>User-Agent</code>.</p>

<h2 id="datasets">Datasets &amp; units</h2>
<table>
  <tr><th>Dataset</th><th>Coverage</th><th>What it is</th></tr>
  <tr><td><code>gaa</code></td><td>FY2020–2026, 38 departments</td>
      <td>The <b>enacted</b> General Appropriations Act, down to UACS object-level line items (~2M rows).
      Hierarchy: department → agency → program (P/A/P) → operating unit → fund → expense class → object.</td></tr>
  <tr><td><code>nep/2027</code></td><td>FY2027, 39 departments</td>
      <td>The Executive's <b>proposed</b> ₱7.20&nbsp;T National Expenditure Program. Every figure carries
      <code>amount</code> (FY2027 proposal), <code>base_amount</code> (FY2026 GAA baseline), <code>delta</code>, and <code>pct</code>.</td></tr>
  <tr><td><code>budget-cycle</code></td><td>FY2018–2026, selected departments</td>
      <td>How appropriations moved through the cycle: NEP → GAA → authorized/adjusted appropriation →
      adjusted allotment → obligations → disbursements, per program × year × stage × expense class.</td></tr>
  <tr><td><code>hearings</code></td><td>FY2027 season, House Committee on Appropriations</td>
      <td>The budget <b>deliberations</b>: for each hearing (2–9 hours of video), a per-topic record of what
      transpired — the question at issue, who said what and when, the agency's answer, figures as spoken,
      commitments, and where it landed — plus a section-by-section timeline and the transcript. Every item
      is timestamped and deep-linked to the video.</td></tr>
  <tr><td><code>hgab/2027</code></td><td>FY2027, four programs, plus DPWH by district; the whole bill as files</td>
      <td>The House of Representatives' version of the FY2027 budget (<b>House Bill 10858</b>) set against
      the NEP, line by line, for the four programs where the bill lists projects:
      DPWH infrastructure, farm-to-market roads, health facilities and irrigation. Also DPWH money by
      district engineering office, with the congressional districts each office serves. The rest of the
      House bill section (every line of the bill, DPWH contractors, seats by party, multi-purpose
      buildings) is published as <a href="#hgab-files">data files</a>, not endpoints.</td></tr>
</table>

<p><b>Units.</b> Every amount anywhere in this API is an <b>exact Philippine peso</b> figure.
Each response's <code>meta</code> restates this (<code>"currency": "PHP", "scale": "pesos"</code>). The upstream
source publishes GAA figures in thousands; this API rescales them so you never have to.</p>

<p><b>Department ids.</b> GAA ids are two digits (<code>07</code> = Department of Education,
<code>18</code> = Public Works). The NEP FY2027 dataset uses the same two-digit ids <i>plus</i> two
synthetic departments carved out for correctness: <code>SPF</code> (special purpose funds) and
<code>AUTO</code> (automatic appropriations).</p>

<div class="note"><b>Caveats worth knowing.</b>
(1)&nbsp;<code>AUTO</code> is a synthetic NEP department — it is not GAA department <code>04</code>.
(2)&nbsp;Budget-cycle figures cover <i>Current New Appropriations only</i>, a narrower scope than the
main GAA series — never compare the two 1:1.
(3)&nbsp;GAA and NEP are different stages of the budget process: NEP is the proposal, GAA is the law.
(4)&nbsp;In NEP rollups, <code>__unassigned__</code> buckets rows the source didn't tag with that dimension,
and <code>__other__</code> is an explicit remainder row on capped lists — both exist so lists always
sum to the true total.</div>

<h2 id="conventions">Conventions</h2>
<p>Every endpoint is <code>GET</code> and returns JSON in a common envelope:</p>
<pre><code>{
  "meta": { "dataset": "gaa", "currency": "PHP", "scale": "pesos", ... },
  "data": [ ... ] | { ... },
  "next_cursor": "..." | null        // paginated lists only
}</code></pre>
<p>GAA rows carry per-year figures as a nested map — every year key is always present
(zeroed if the source has no row for that year):</p>
<pre><code>"years": { "2020": { "count": 12, "amount": 4491000 }, ..., "2026": { "count": 15, "amount": 5120000 } }</code></pre>
<p>Filtered list endpoints also report whole-result-set totals in <code>meta.matched</code> /
<code>meta.matched_amount</code>, so a single request answers "how many and how much in total?"
without fetching every page.</p>

<h2 id="pagination">Pagination</h2>
<p>Large lists use opaque keyset cursors. Take <code>next_cursor</code> from a response and pass it back
as <code>cursor</code>; when it is <code>null</code>, the list is exhausted. Cursors are tied to the exact filter
combination that produced them — changing any filter invalidates the cursor (you'll get
<code>400 bad_cursor</code> or wrong pages). The GAA and NEP lists have no page-number or offset
pagination; cursor performance does not degrade with depth.</p>
<p>The hearings and House bill lists are smaller and use <code>limit</code> / <code>offset</code>
instead. House bill lists also return <code>total</code> (rows matched) and <code>next_offset</code>
(<code>null</code> on the last page).</p>

<h2 id="errors">Errors</h2>
<p>Errors are JSON with a machine-readable slug and a human-readable message:</p>
<pre><code>{ "error": "not_found", "message": "No GAA department 99" }</code></pre>
<table>
  <tr><th>Status</th><th>Slug</th><th>Meaning</th></tr>
  <tr><td>400</td><td><code>bad_request</code></td><td>Invalid parameter (year out of range, malformed id, …)</td></tr>
  <tr><td>400</td><td><code>bad_cursor</code></td><td>The cursor was not issued by this API (or filters changed)</td></tr>
  <tr><td>404</td><td><code>not_found</code></td><td>Unknown department / endpoint</td></tr>
  <tr><td>405</td><td><code>method_not_allowed</code></td><td>The API is read-only — use GET</td></tr>
  <tr><td>503</td><td><code>not_loaded</code></td><td>The dataset is not loaded on this deployment</td></tr>
  <tr><td>500</td><td><code>query_failed</code></td><td>Unexpected database error</td></tr>
</table>

<h2>GAA — General Appropriations Act, FY2020–2026</h2>

<div class="ep" id="gaa-national"><span class="method">GET</span><code>/api/v1/gaa</code></div>
<p>National totals per fiscal year, summed across all departments.</p>
<pre><code>curl ${O}/api/v1/gaa</code></pre>
<pre><code>{
  "meta": { "dataset": "gaa", "years": [2020, ..., 2026], "currency": "PHP", "scale": "pesos", "departments": 38 },
  "data": [
    { "year": 2020, "line_items": 725178, "amount": 4100000000000 },
    ...
    { "year": 2026, "line_items": 810081, "amount": 6326000000000 }
  ]
}</code></pre>

<div class="ep" id="gaa-departments"><span class="method">GET</span><code>/api/v1/gaa/departments</code></div>
<p>All 38 departments with per-year appropriations and line-item counts, largest FY2026 budget
first. This is where you discover valid <code>{id}</code> values.</p>
<pre><code>curl ${O}/api/v1/gaa/departments</code></pre>

<div class="ep" id="gaa-department"><span class="method">GET</span><code>/api/v1/gaa/departments/{id}</code></div>
<p>One department in full: yearly totals, its agencies/bureaus (whose <code>id</code>s work as
<code>agency_id</code> filters elsewhere), and the expense-class breakdown.</p>
<pre><code>curl ${O}/api/v1/gaa/departments/07</code></pre>

<div class="ep" id="gaa-expense-classes"><span class="method">GET</span><code>/api/v1/gaa/departments/{id}/expense-classes</code></div>
<p>Personnel Services / MOOE / Financial Expenses / Capital Outlays totals per year.</p>
<table>
  <tr><th>Code</th><th>Class</th></tr>
  <tr><td><code>1</code></td><td>Personnel Services (PS)</td></tr>
  <tr><td><code>2</code></td><td>Maintenance and Other Operating Expenses (MOOE)</td></tr>
  <tr><td><code>3</code></td><td>Financial Expenses (FinEx)</td></tr>
  <tr><td><code>6</code></td><td>Capital Outlays (CO)</td></tr>
</table>

<div class="ep" id="gaa-programs"><span class="method">GET</span><code>/api/v1/gaa/departments/{id}/programs</code></div>
<p>Program/activity/project (P/A/P) families — raw P/A/P rows deduplicated by normalized name
within an agency — ranked by appropriation in the chosen year. Paginated.</p>
<table>
  <tr><th>Param</th><th>Type</th><th>Description</th></tr>
  <tr><td><code>year</code></td><td>2020–2026</td><td>Ranking year (default 2026)</td></tr>
  <tr><td><code>q</code></td><td>string</td><td>Substring filter on program name</td></tr>
  <tr><td><code>agency_id</code></td><td>string</td><td>Scope to one agency/bureau</td></tr>
  <tr><td><code>limit</code></td><td>1–500</td><td>Page size (default 100)</td></tr>
  <tr><td><code>cursor</code></td><td>string</td><td>From a previous <code>next_cursor</code></td></tr>
</table>
<pre><code>curl "${O}/api/v1/gaa/departments/07/programs?year=2026&amp;q=computerization&amp;limit=5"</code></pre>

<div class="ep" id="gaa-objects"><span class="method">GET</span><code>/api/v1/gaa/departments/{id}/objects</code></div>
<p>UACS object-level line items — the finest granularity in the GAA (DepEd alone has about a
million rows). Filter tightly and paginate. Rows with a zero amount in the chosen year are
hidden unless <code>include_zero=1</code>.</p>
<table>
  <tr><th>Param</th><th>Type</th><th>Description</th></tr>
  <tr><td><code>year</code></td><td>2020–2026</td><td>Filter/ranking year (default 2026)</td></tr>
  <tr><td><code>q</code></td><td>string</td><td>Substring filter on description or UACS code</td></tr>
  <tr><td><code>agency_id</code></td><td>string</td><td>Scope to one agency/bureau</td></tr>
  <tr><td><code>expense_class</code></td><td>1, 2, 3, 6</td><td>1=PS, 2=MOOE, 3=FinEx, 6=CO</td></tr>
  <tr><td><code>sort</code></td><td>amount | description | code | total</td><td><code>total</code> ranks by the 7-year sum (implies include_zero)</td></tr>
  <tr><td><code>dir</code></td><td>asc | desc</td><td>Defaults: desc for amounts, asc otherwise</td></tr>
  <tr><td><code>limit</code>, <code>cursor</code></td><td></td><td>Page size 1–500 (default 100); keyset cursor</td></tr>
</table>
<pre><code>curl "${O}/api/v1/gaa/departments/07/objects?year=2026&amp;q=textbooks&amp;limit=10"</code></pre>
<p>Note that free-text search here matches the <em>object-level</em> description (the UACS
expense object, e.g. "Textbooks and Instructional Materials"), not program names — search
programs with <a href="#gaa-search"><code>/gaa/search</code></a> instead.</p>

<div class="ep" id="gaa-search"><span class="method">GET</span><code>/api/v1/gaa/search</code></div>
<p>Search program names across <em>all</em> departments at once — the quickest route from a topic
("school building", "flood control", "irrigation") to who funds it and with how much.</p>
<table>
  <tr><th>Param</th><th>Type</th><th>Description</th></tr>
  <tr><td><code>q</code></td><td>string, required</td><td>Search text (min 2 chars)</td></tr>
  <tr><td><code>department_id</code></td><td>string</td><td>Optional two-digit scope</td></tr>
  <tr><td><code>year</code></td><td>2020–2026</td><td>Ranking year (default 2026)</td></tr>
  <tr><td><code>limit</code></td><td>1–100</td><td>Max results (default 25)</td></tr>
</table>
<pre><code>curl "${O}/api/v1/gaa/search?q=flood%20control&amp;year=2026&amp;limit=10"</code></pre>

<div class="ep" id="gaa-year"><span class="method">GET</span><code>/api/v1/gaa/years/{year}</code></div>
<p>One fiscal year in isolation: the national total plus every department's appropriation,
line-item count, and share of that year's budget, largest first. The per-year counterpart of
<a href="#gaa-departments"><code>/gaa/departments</code></a>, which returns all seven years per row.
This is the API face of the <a href="https://budget.bettergov.ph/gaa/2022">per-year budget
browser</a>.</p>
<pre><code>curl ${O}/api/v1/gaa/years/2022</code></pre>
<pre><code>{
  "meta": { "dataset": "gaa", "year": 2022, "departments": 37, ... },
  "data": {
    "total": { "year": 2022, "line_items": 628666, "amount": 5023600000000 },
    "departments": [
      { "id": "07", "slug": "department-of-education-deped", "description": "Department of Education (DepEd)",
        "year": 2022, "line_items": 308586, "amount": 633323678000, "share": 0.12607 },
      ...
    ]
  }
}</code></pre>

<div class="ep" id="gaa-year-children"><span class="method">GET</span><code>/api/v1/gaa/years/{year}/departments/{id}/children</code></div>
<p>Walk one department's hierarchy a level at a time, scoped to a single fiscal year — the same
drill the per-year browser does: department → agency (bureau) → program (FPAP) → operating unit
→ fund → expense class. Rows carry that year's figures only, ranked largest first, and keep
their parent-id columns so each row's <code>id</code> feeds the next level's <code>parent</code>.
Rows with a zero amount in that year are hidden unless <code>include_zero=1</code>.</p>
<table>
  <tr><th>Param</th><th>Type</th><th>Description</th></tr>
  <tr><td><code>level</code></td><td>agencies | fpaps | operating_units | fund_subcategories | expenses</td><td>Level to list (default <code>agencies</code>)</td></tr>
  <tr><td><code>parent</code></td><td>string</td><td>Parent entity id — required below <code>agencies</code></td></tr>
  <tr><td><code>include_zero</code></td><td>1</td><td>Keep rows the year doesn't fund</td></tr>
  <tr><td><code>limit</code>, <code>cursor</code></td><td></td><td>Page size 1–500 (default 100); keyset cursor</td></tr>
</table>
<pre><code># DepEd's bureaus in FY2022
curl "${O}/api/v1/gaa/years/2022/departments/07/children"

# then programs of one bureau...
curl "${O}/api/v1/gaa/years/2022/departments/07/children?level=fpaps&amp;parent=07-001"

# ...down to the expense classes of one fund
curl "${O}/api/v1/gaa/years/2022/departments/07/children?level=expenses&amp;parent=07-001-310400100002000-0807002-01101101"</code></pre>

<h2>NEP FY2027 — National Expenditure Program</h2>
<p>The Executive's ₱7.20&nbsp;T proposal for FY2027, measured line by line against the FY2026 GAA.
Every row carries <code>amount</code>, <code>base_amount</code>, <code>delta</code>, and <code>pct</code> (null when the FY2026
baseline is zero, i.e. a new item).</p>

<div class="ep" id="nep-overview"><span class="method">GET</span><code>/api/v1/nep/2027</code></div>
<p>National overview: every department with its delta, expense classes, regions, top funds and
programs, and the biggest movers up/down.</p>
<pre><code>curl ${O}/api/v1/nep/2027</code></pre>

<div class="ep" id="nep-departments"><span class="method">GET</span><code>/api/v1/nep/2027/departments</code></div>
<p>All 39 departments (including synthetic <code>SPF</code> and <code>AUTO</code>) with amounts, baselines, and
per-dimension counts.</p>

<div class="ep" id="nep-department"><span class="method">GET</span><code>/api/v1/nep/2027/departments/{id}</code></div>
<p>Full department view: agencies, programs, expense classes, funds, and regions in full;
objects, operating units, and divisions capped at the top 50 with an explicit
<code>__other__</code> remainder row so lists still sum to the department total.</p>
<pre><code>curl ${O}/api/v1/nep/2027/departments/07
curl ${O}/api/v1/nep/2027/departments/SPF</code></pre>

<div class="ep" id="nep-dept-rollup"><span class="method">GET</span><code>/api/v1/nep/2027/departments/{id}/rollups/{dimension}</code></div>
<p>The complete, untruncated list for one dimension within one department, paginated.
Dimensions: <code>agency</code>, <code>program</code>, <code>expense_class</code>, <code>fund</code>, <code>region</code>, <code>object</code>,
<code>operating_unit</code>, <code>division</code>.</p>
<pre><code>curl "${O}/api/v1/nep/2027/departments/07/rollups/operating_unit?limit=500"</code></pre>

<div class="ep" id="nep-rollup"><span class="method">GET</span><code>/api/v1/nep/2027/rollups/{dimension}</code></div>
<p>National rollups. Two modes:</p>
<ul>
  <li>Default — national totals per code in the dimension, summed across all departments.
  Every dimension is complete, so these sums are exact.</li>
  <li><code>?code=X&amp;by=department</code> — one code broken down across departments
  (e.g. which departments spend in region <code>13</code>, or on object <code>5020399000</code>).</li>
</ul>
<pre><code>curl ${O}/api/v1/nep/2027/rollups/expense_class
curl "${O}/api/v1/nep/2027/rollups/region?code=13&amp;by=department"</code></pre>

<h2>Budget cycle — NEP → GAA → execution</h2>

<div class="ep" id="cycle-overview"><span class="method">GET</span><code>/api/v1/budget-cycle</code></div>
<p>Dataset manifest and coverage: which departments are included, fiscal years (2018–2026),
stages, and expense classes. <b>Scope is Current New Appropriations only</b> — narrower than the
main GAA series; do not compare the two directly.</p>
<pre><code>curl ${O}/api/v1/budget-cycle</code></pre>

<div class="ep" id="cycle-department"><span class="method">GET</span><code>/api/v1/budget-cycle/departments/{id}</code></div>
<p>For one covered department: its programs (with the source→portal crosswalk and match
confidence) and facts — one row per program × fiscal year × stage × expense class.</p>
<table>
  <tr><th>Field</th><th>Values</th></tr>
  <tr><td><code>stage</code></td><td><code>nep</code>, <code>gaa</code>, <code>authorized_appropriation</code>, <code>adjusted_appropriation</code>, <code>adjusted_allotment</code>, <code>obligations</code>, <code>disbursements</code></td></tr>
  <tr><td><code>expense_class</code></td><td><code>ps</code>, <code>mooe</code>, <code>finex</code>, <code>co</code>, <code>total</code></td></tr>
</table>
<pre><code>curl ${O}/api/v1/budget-cycle/departments/14</code></pre>

<h2>Budget hearings — what was said, topic by topic</h2>
<p>The House Committee on Appropriations deliberates each agency's proposed budget in hearings that
run 2–9 hours. We transcribe the streams (speaker-labelled) and build a <b>deliberation record</b>:
not a summary of the hearing, but an account of what transpired on <i>each topic</i>. Machine
transcripts are imperfect — names and figures are as heard — so every item carries a timestamp and a
<code>url</code> that opens the hearing page with the video at that moment. Treat the records as an
index into the video, and verify before you quote.</p>

<div class="ep" id="hearings-list"><span class="method">GET</span><code>/api/v1/hearings</code></div>
<p>All hearings, newest first. Filters: <code>fiscal_year</code>, <code>agency</code> (acronym as in the title,
e.g. <code>DOH</code>), <code>q</code> (title keyword), <code>limit</code>, <code>offset</code>. <code>has_record</code>
says whether the topic record exists; <code>transcript_source</code> says how the transcript was made.</p>
<pre><code>curl "${O}/api/v1/hearings?agency=DOH"</code></pre>

<div class="ep" id="hearings-search"><span class="method">GET</span><code>/api/v1/hearings/search?q=…</code></div>
<p>Keyword search over every topic record across all hearings — the topic, its summary, question, outcome,
and every spoken moment. All terms must match. Each hit returns the topic and the specific
<code>matching_moments</code> (timestamp, speaker, what was said, url). Optional <code>fiscal_year</code>,
<code>agency</code>, <code>status</code> (<code>resolved | committed | parked | unresolved | informational</code>).</p>
<pre><code>curl "${O}/api/v1/hearings/search?q=philhealth%20subsidy"
curl "${O}/api/v1/hearings/search?q=flood%20control&amp;status=committed"</code></pre>

<div class="ep" id="hearings-topics"><span class="method">GET</span><code>/api/v1/hearings/{video_id}</code></div>
<p>One hearing's metadata and its topic index (topic, status, first timestamp, summary, outcome).</p>
<div class="ep"><span class="method">GET</span><code>/api/v1/hearings/{video_id}/topics</code>
  &nbsp;·&nbsp; <code>/topics/{index}</code></div>
<p>The full deliberation record. For each topic: <code>question</code> (what the committee was trying to
establish), <code>thread</code> (chronological moments: <code>timestamp</code>, <code>speaker</code>, <code>side</code>,
<code>kind</code>, <code>said</code>, <code>url</code>), <code>agency_position</code>, <code>positions</code>,
<code>figures</code> (as spoken; <code>amount</code> is a best-effort peso parse), <code>actions</code> (document
requests, commitments, motions, rulings), <code>outcome</code> and <code>status</code>. <code>?thread=0</code> omits the
moment-by-moment thread.</p>
<pre><code>curl ${O}/api/v1/hearings/7U4YvhlnbZY/topics
curl "${O}/api/v1/hearings/7U4YvhlnbZY/topics?thread=0"</code></pre>

<div class="ep" id="hearings-timeline"><span class="method">GET</span><code>/api/v1/hearings/{video_id}/timeline</code></div>
<p>The proceedings in order — roll call, presentation, each interpellation, motions, suspensions — with
per-section summaries, exchanges, figures and actions.</p>
<div class="ep"><span class="method">GET</span><code>/api/v1/hearings/{video_id}/transcript?from=&amp;to=</code></div>
<p>Raw transcript segments for a time window (seconds; default 20 minutes from <code>from</code>, at most
1000 segments), with the inferred speaker name when known.</p>
<pre><code>curl "${O}/api/v1/hearings/7U4YvhlnbZY/transcript?from=3600&amp;to=3900"</code></pre>

<h2>House bill FY2027 — the House's version against the NEP</h2>
<p>For the four programs where House Bill 10858 lists projects one by one, every project line in the House
bill is set against the NEP (the budget the President submits to Congress each August): what was added,
dropped, raised, reduced or left unchanged. The programs (the <code>{key}</code> in every path):</p>
<table>
  <tr><th>Key</th><th>Program</th><th>Each row</th><th>House version compared</th></tr>
  <tr><td><code>dpwh</code></td><td>DPWH infrastructure (roads, bridges, flood control, buildings)</td><td>One named project</td><td>Third reading</td></tr>
  <tr><td><code>fmr</code></td><td>DA farm-to-market roads</td><td>One road</td><td>Second reading (the list is the same at third)</td></tr>
  <tr><td><code>hfep</code></td><td>DOH Health Facilities Enhancement Program</td><td>One facility and funding column</td><td>Second reading (the same at third)</td></tr>
  <tr><td><code>nia</code></td><td>NIA irrigation</td><td>One irrigation project</td><td>Second reading (the same at third)</td></tr>
</table>

<div class="note" id="hgab-rules"><b>Rules every House bill endpoint follows.</b>
(1)&nbsp;Amounts are integer pesos. <code>null</code> means "this version has no such line", never zero.
(2)&nbsp;The NEP and the House bill are <b>two versions of one budget</b>: compare them,
never add them. Sums over a filtered set come per version, marked <code>not_additive_across_versions: true</code>.
(3)&nbsp;Pairings are <b>candidates</b>: matches and gaps found by comparing names, places and amounts. They
are leads for checking, not confirmed changes. A line found in one version only is an <i>insertion
candidate</i> or a <i>deletion candidate</i>, never a confirmed insertion or deletion. Each row has a plain
<code>status_label</code> next to its raw <code>trace</code> code.
(4)&nbsp;<code>held: true</code> marks an unconfirmed match (a fuzzy or ambiguous pairing). Bridge figures
include unconfirmed matches (so the six groups add up to <code>net_php</code>); each group's
<code>unconfirmed_rows</code> / <code>unconfirmed_php</code> says how much of it is unconfirmed. The 10
largest per group leave unconfirmed matches out.
(5)&nbsp;District figures carry their tier. A shared (tier B) office's money is never split between the
districts it serves, and the money no district card shows (the residual) comes with every district list.
(6)&nbsp;Every response's <code>meta</code> carries the disclaimer <code>notice</code>, and every response
carries <code>disclaimers</code> (<a href="#hgab-disclaimers">below</a>). Rows with a page on the
site carry <code>url</code>; document page references carry <code>pdf_url</code>, which opens the source PDF
at that page (<code>#page=N</code>).</div>

<h3 id="hgab-disclaimers">Disclaimers</h3>
<p>Every House bill response carries <code>disclaimers</code>, an array of
<code>{ "id", "title", "body", "url" }</code> beside <code>meta</code> and <code>data</code>: the House bill
section's own paragraphs, word for word as the pages print them. Every route carries
<code>${esc(DISCLAIMER_NO_ALLEGATIONS.id)}</code>. Office-based views (<code>/districts</code>,
<code>/districts/{id}</code>, and DPWH project lists filtered with <code>office</code>) carry
<code>${esc(DISCLAIMER_OFFICES.id)}</code> as well, with <code>restrictions_url</code> and
<code>upstream_restrictions_url</code>. Keep them with any figure you republish. The MCP tools return the same field.</p>
${disclaimerHtml(DISCLAIMER_OFFICES)}
${disclaimerHtml(DISCLAIMER_NO_ALLEGATIONS)}
<p>DEO mapping restrictions: <a href="${SITE}${esc(DEO_RESTRICTIONS_PATH)}">our summary</a> ·
<a href="${esc(DEO_RESTRICTIONS_UPSTREAM_URL)}">upstream (DEO2LEG/README.md)</a>.</p>

<p><b>The six groups (the bridge).</b> Every row falls in exactly one:
<code>house_only</code> (in the House bill only: insertion candidates),
<code>nep_only</code> (in the NEP only: deletion candidates),
<code>unchanged</code> (same amount in both), <code>increased</code> (higher in the House bill),
<code>decreased</code> (lower in the House bill), and <code>scope_review</code> (a different stretch of the
same road, not counted as a change). The identity
<code>house_only − nep_only + increased − decreased + scope_review = net_php</code> holds to the peso.</p>
<p><b>Versions on a row.</b> <code>nep_php</code> (the NEP), <code>hgab2_php</code> /
<code>hgab3_php</code> (House bill at second / third reading), <code>house_php</code> (the latest House
reading), <code>api_php</code> (the DPWH transparency website's list, DPWH only), <code>delta_php</code>
(House minus the NEP, when both exist).</p>

<div class="ep" id="hgab-overview"><span class="method">GET</span><code>/api/v1/hgab/2027</code></div>
<p>Start here. The four programs (plain summary, caveats, totals per version, record counts, the bridge
with plain labels, links), the source documents, reconciliation status counts, the plain meaning
of every term, the rules, and the stage order NEP → House → Senate → GAA.</p>
<pre><code>curl ${O}/api/v1/hgab/2027</code></pre>
<pre><code>{
  "meta": { "dataset": "hgab", "fiscal_year": 2027, "currency": "PHP", "scale": "pesos",
            "source_commit": "a0caa77…", "built_at": "2026-10-25T08:01:58.449Z",
            "notice": "Independent and unofficial. …" },
  "disclaimers": [
    { "id": "disclaimer-no-allegations", "title": "No allegations.",
      "body": "An insertion, deletion, or amount-change candidate describes a provisional comparison …",
      "url": "https://budget.bettergov.ph/hgab/2027/methodology#disclaimer-no-allegations" }
  ],
  "data": {
    "datasets": [
      { "key": "dpwh", "label": "DPWH national infrastructure", "house_stage": "hgab3",
        "totals": { "nep_php": 572924074000, "hgab2_php": 586941661000, "hgab3_php": 587075661000,
                    "api_php": 445378063000, "not_additive_across_versions": true },
        "bridge": { "net_php": 14151587000, "groups": {
          "house_only": { "label": "In the House bill only", "sub": "insertion candidates",
                          "rows": 6193, "php": 172149788000,
                          "unconfirmed_rows": 389, "unconfirmed_php": 10517119000 }, … } },
        "url": "https://budget.bettergov.ph/hgab/2027/dpwh" }, …
    ], …
  }
}</code></pre>

<div class="ep" id="hgab-datasets"><span class="method">GET</span><code>/api/v1/hgab/2027/datasets</code>
  &nbsp;·&nbsp; <code>/datasets/{key}</code></div>
<p><code>/datasets</code> lists the four programs, compact. <code>/datasets/{key}</code> returns one program in
full: everything in its overview entry plus <code>controls</code> (the totals published in each document, with
<code>nep_pdf_url</code> / <code>house_pdf_urls</code>; <code>house_doc</code> names the volume they are published
in, Volume I-C for DPWH and Volume I-B for the other three), <code>dims</code> (House against the NEP by region,
office kind, program and program line, as each program records them), <code>regions</code>,
<code>readings</code> (DPWH only: second against third reading), and <code>top</code>: the 10 largest rows
in each group by that group's amount, unconfirmed matches left out. Unknown keys return <code>404</code>.</p>
<pre><code>curl ${O}/api/v1/hgab/2027/datasets
curl ${O}/api/v1/hgab/2027/datasets/hfep</code></pre>

<div class="ep" id="hgab-projects"><span class="method">GET</span><code>/api/v1/hgab/2027/datasets/{key}/projects</code></div>
<p>Filter, sort and page one program's rows. Filters combine with AND. <code>total</code> counts every matched
row and <code>sums</code> adds each version over every matched row, not just the page; never add the sums
across versions. Rows with no amount in the sorted column always sort last. Filtered with <code>office</code>
(DPWH), the list is one office's ledger, so it also returns <code>office_lens</code> (the office's tier and
every district it is associated with; no row is assigned to any one of them) and both disclaimers.</p>
<table>
  <tr><th>Param</th><th>Values</th><th>Description</th></tr>
  <tr><td><code>q</code></td><td>words</td><td>Every word must appear in the title, program, program line, region or office</td></tr>
  <tr><td><code>group</code></td><td>comma list</td><td><code>house_only</code>, <code>nep_only</code>, <code>unchanged</code>, <code>increased</code>, <code>decreased</code>, <code>scope_review</code></td></tr>
  <tr><td><code>held</code></td><td>all | hide | only</td><td>Unconfirmed matches: keep (default), hide, or only them</td></tr>
  <tr><td><code>region</code></td><td>key or label</td><td>A region key (<code>NCR</code>, <code>CAR</code>, <code>I</code> … <code>IV-A</code>, <code>MIMAROPA</code> … <code>XIII</code>, <code>BARMM</code>, <code>NIR</code>) or a region label exactly as published</td></tr>
  <tr><td><code>program</code>, <code>pap</code>, <code>office</code>, <code>office_kind</code></td><td>exact text</td><td>As published (<code>office</code> is the DPWH implementing office)</td></tr>
  <tr><td><code>zone</code></td><td>local | fap</td><td>Locally funded or foreign-assisted (DPWH)</td></tr>
  <tr><td><code>trace</code>, <code>reading_status</code></td><td>code</td><td>Exact raw status, or DPWH second/third reading status (e.g. <code>third_only</code>)</td></tr>
  <tr><td><code>flag</code></td><td>code</td><td>One review flag that must be present, e.g. <code>office_difference</code></td></tr>
  <tr><td><code>has_coordinates</code></td><td>1 | 0</td><td>Rows whose documents publish map coordinates (all farm-to-market roads, some DPWH)</td></tr>
  <tr><td><code>sort</code></td><td>house | nep | delta | abs_delta | title</td><td>Default <code>house</code> (latest House amount); <code>abs_delta</code> = size of the change</td></tr>
  <tr><td><code>order</code></td><td>desc | asc</td><td>Default desc for amounts, asc for title</td></tr>
  <tr><td><code>limit</code>, <code>offset</code></td><td>1–200, ≥ 0</td><td>Page size (default 50) and rows to skip</td></tr>
</table>
<pre><code># Insertion candidates in DPWH, largest first, unconfirmed matches hidden
curl "${O}/api/v1/hgab/2027/datasets/dpwh/projects?group=house_only&amp;held=hide&amp;limit=10"

# Calabarzon flood-control lines, biggest change first
curl "${O}/api/v1/hgab/2027/datasets/dpwh/projects?region=IV-A&amp;q=flood&amp;sort=abs_delta"

# Farm-to-market roads with published coordinates
curl "${O}/api/v1/hgab/2027/datasets/fmr/projects?has_coordinates=1"</code></pre>
<pre><code>{
  "meta": { "dataset": "hgab", "dataset_key": "dpwh", "filters": { "group": ["house_only"], "held": "hide" },
            "sort": "house", "order": "desc", "limit": 10, "offset": 0, "returned": 10, "total": 5804, … },
  "data": {
    "total": 5804,
    "sums": { "nep_php": null, "hgab2_php": …, "hgab3_php": 161632669000, "api_php": null,
              "not_additive_across_versions": true, … },
    "rows": [
      { "id": "house-reading:848", "title": "Daang Maharlika Road Development Project - Package B3-A, …",
        "trace": "house_only_candidate", "status_label": "House bill only", "held": false,
        "nep_php": null, "hgab3_php": 1845741000, "house_php": 1845741000, "delta_php": null,
        "pdf_url": { "nep": null, "hgab3": "https://budget-assets.bettergov.ph/hgab/2027/pdf/hb10858-3r-vol-ic.pdf#page=150", … },
        "url": "https://budget.bettergov.ph/hgab/2027/dpwh/p/house-reading%3A848" }, …
    ],
    "next_offset": 10
  }
}</code></pre>

<div class="ep" id="hgab-project"><span class="method">GET</span><code>/api/v1/hgab/2027/datasets/{key}/projects/{id}</code></div>
<p>One row in full: its amounts, plain labels for its status (with what it means), how the pairing was made,
second against third reading, the DPWH website listing, zone and every review flag; a <code>pdf_url</code>
per version (for farm-to-market roads, health facilities and irrigation, whose House list is identical at both
readings, <code>hgab3</code> opens the third-reading copy at the page the line was read from); the row's page
<code>url</code>; and <code>record</code>, the source workbench's full record as
the workbench writes it. Percent-encode the id (ids can contain <code>:</code> and <code>|</code>).</p>
<pre><code>curl ${O}/api/v1/hgab/2027/datasets/dpwh/projects/house-reading%3A0
curl ${O}/api/v1/hgab/2027/datasets/hfep/projects/ib%3Ap877%3Ar12%7Cinfrastructure</code></pre>

<div class="ep" id="hgab-regions"><span class="method">GET</span><code>/api/v1/hgab/2027/datasets/{key}/regions</code></div>
<p>All 18 regions, north to south, under the region each document lists (<code>null</code> where a document
lists nothing there), plus <code>not_on_map</code>: amounts listed as nationwide or with no region. Nothing
is placed from place names. The irrigation lists give no region, so all of NIA is in
<code>not_on_map</code>.</p>
<pre><code>curl ${O}/api/v1/hgab/2027/datasets/dpwh/regions</code></pre>

<div class="ep" id="hgab-documents"><span class="method">GET</span><code>/api/v1/hgab/2027/documents</code>
  &nbsp;·&nbsp; <code>/reconciliation</code></div>
<p><code>/documents</code>: the eight source PDFs (NEP and House bill volumes) with <code>pdf_url</code>,
the page range used, sha256, size, and which programs cite each. The third-reading volumes are the copies
published on the Senate Budget Transparency Portal (same sha256). Page numbers everywhere are positions in
the file, not the page numbers shown on the pages. <code>/reconciliation</code>: the 69 checks of the source's
figures against this portal's own FY2027 NEP data (<code>ours_php</code>, from the DBM CSV) and the
source's extraction from the PDFs (<code>theirs_php</code>); filter with <code>dataset</code> and
<code>status</code> (<code>exact</code>, <code>explained</code>, <code>mismatch</code>, <code>info</code>).</p>
<pre><code>curl ${O}/api/v1/hgab/2027/documents
curl "${O}/api/v1/hgab/2027/reconciliation?dataset=dpwh&amp;status=explained"</code></pre>

<div class="ep" id="hgab-districts"><span class="method">GET</span><code>/api/v1/hgab/2027/districts</code>
  &nbsp;·&nbsp; <code>/districts/{id}</code></div>
<p>DPWH money by the district engineering office the documents list, with the congressional districts each
office serves. No project is assigned to a district. A <b>lone</b> office (tier <code>A</code>) serves one district, so its figure
can be read as that district's. A <b>shared</b> office (tier <code>B</code>) serves several, so its figure is shared and is
<b>not split</b>: when a card's <code>attribution</code> is <code>B</code> or <code>mixed</code>, its headline
carries <code>shared_office_total: true</code> and the co-served district ids, and should be read as a
range. Headline amounts are the 2026 enacted budget and the 2027 NEP (whole office) and the 2027 House
bill (named projects only); <code>fy2027_vs_proposal</code> is the like-for-like 2027 change on the same
project rows. Every list also returns <code>residual</code>: for all nine year slots, the DPWH money under
the Central Office, regional offices and unplaced office names, which no district card shows.
Representatives are listed so a reader can find their district; nothing here says a representative
requested or controlled any amount. These are <b>office associations</b>: keep each figure's tier, never split
a shared total, and report the residual beside district figures. Both routes carry both
<a href="#hgab-disclaimers">disclaimers</a>.</p>
<table>
  <tr><th>Param</th><th>Values</th><th>Description</th></tr>
  <tr><td><code>region</code></td><td>key or label</td><td>Region key (e.g. <code>III</code>) or a region label as published</td></tr>
  <tr><td><code>q</code></td><td>words</td><td>Every word must appear in the district, representative or office name</td></tr>
  <tr><td><code>attribution</code></td><td>A | B | mixed | none</td><td>Whose budget the figure is (none = no office found)</td></tr>
  <tr><td><code>sort</code></td><td>hgab3 | gaa2026 | change | name</td><td>Default <code>hgab3</code> (largest House bill amount)</td></tr>
  <tr><td><code>limit</code>, <code>offset</code></td><td>1–254, ≥ 0</td><td>Page size (default 50) and rows to skip</td></tr>
</table>
<p><code>/districts/{id}</code> returns one card, its representative, and every serving office's full
history: FY2020–2026 enacted, the FY2027 NEP and House bill, totals per Congress, the 2027 six-group
comparison, notes, and links to the office's DPWH project rows. Each office's <code>fy2027.annotations</code>
keeps the source's uncertainty markers apart: unconfirmed matches (<code>unconfirmed_rows</code> /
<code>unconfirmed_php</code>, also on each bridge group and on the card's <code>fy2027_vs_proposal</code>),
different-stretch rows and second-to-third-reading markers; <code>fy2027.office_change</code> lists the office's
paired lines whose other side names a different office group, which are in no figure on the card. The page also
returns the <code>residual</code>, whose FY2027 House bill slot carries those lines as
<code>office_change_php</code> / <code>office_change_rows</code>, and lines whose grouped records name no office as
<code>no_office_php</code> / <code>no_office_rows</code> (an office's own such lines are its <code>fy2027.no_office</code>).
Both are counted in <code>not_on_any_district_php</code>: deo + central office + regional offices + unmatched +
no_office + office_change = total.</p>
<pre><code>curl "${O}/api/v1/hgab/2027/districts?region=III&amp;sort=change&amp;limit=5"
curl "${O}/api/v1/hgab/2027/districts?q=bulacan"
curl ${O}/api/v1/hgab/2027/districts/leg%3Aabra%3Alone</code></pre>
<pre><code>{
  "data": {
    "total": 24,
    "districts": [
      { "id": "leg:nueva-ecija:1st", "label": "Nueva Ecija, 1st District", "region_key": "III",
        "attribution": { "code": "B", "label": "Shared · the office total, not split", "meaning": "…" },
        "headline": { "fy2026_gaa_php": …, "fy2027_hgab3_php": 3856983000,
                      "shared_office_total": true, "co_served_district_ids": ["leg:nueva-ecija:2nd"] },
        "fy2027_vs_proposal": { "nep_php": …, "hgab3_php": …, "delta_php": 1146570000 },
        "url": "https://budget.bettergov.ph/hgab/2027/districts/leg%3Anueva-ecija%3A1st" }, …
    ],
    "residual": [ { "fy": 2027, "stage": "hgab3", "total_php": 587075661000, "deo_php": 176097432000,
                    "central_office_php": 410825229000, "not_on_any_district_php": 410978229000, … }, … ]
  }
}</code></pre>

<h3 id="hgab-files">Data files (not endpoints)</h3>
<p>The endpoints above cover the four programs and the districts. The rest of the House bill section on
the site is published as plain files on the data host, <code>${DATA}</code>, with no API in front of them:
JSON summaries, CSV and Parquet tables, each set listed in a <code>manifest.json</code> that gives every
file's rows, size, SHA-256 and columns, plus a <code>notice</code> to keep with anything you republish.
The <a href="#hgab-rules">rules</a> and <a href="#hgab-disclaimers">disclaimers</a> above apply to these
files as they do to the endpoints. Parquet files can be queried in place: DuckDB reads them over HTTP
with range requests.</p>
<table>
  <tr><th>What</th><th>Start here</th><th>Page</th></tr>
  <tr><td>The whole House bill, line by line, against the NEP: every department, every appropriation line
      (third reading)</td>
      <td><code>hgab/2027/explorer/downloads/manifest.json</code> — a zip of every CSV, two Parquet tables
      (the lines; the lines against the NEP) and a README of the columns</td>
      <td><a href="${SITE}/hgab/2027/explorer#downloads">/hgab/2027/explorer</a></td></tr>
  <tr><td>DPWH contractors, 2016–2026: DPWH's contract list, and the GAA lines (FY2016–2026) its contracts carry</td>
      <td><code>hgab/2027/contractors/downloads/manifest.json</code> — contracts, contractors, GAA lines and
      line-to-contract links, each as CSV and Parquet, plus a README</td>
      <td><a href="${SITE}/hgab/2027/contractors#downloads">/hgab/2027/contractors</a></td></tr>
  <tr><td>Seats by party: each district's representative and May 2025 party, and the DPWH budget by party</td>
      <td><code>hgab/2027/parties/parties.json</code></td>
      <td><a href="${SITE}/hgab/2027/parties">/hgab/2027/parties</a></td></tr>
  <tr><td>Multi-purpose buildings, FY2015 GAA to the FY2027 House bill, with coordinates</td>
      <td><code>hgab/2027/mpb-years/lines.csv</code>, <code>hgab/2027/mpb-years/summary.json</code></td>
      <td><a href="${SITE}/gaa/multi-purpose/map">/gaa/multi-purpose/map</a></td></tr>
  <tr><td>The four programs' own tables (what the endpoints above read)</td>
      <td><code>hgab/2027/overview.json</code>, <code>hgab/2027/{key}/summary.json</code>,
      <code>hgab/2027/{key}/projects.parquet</code></td>
      <td><a href="${SITE}/hgab/2027/sources#hgab-src-dl">/hgab/2027/sources</a></td></tr>
</table>
<pre><code># every file in the line-by-line set, with its size
curl -s ${DATA}/hgab/2027/explorer/downloads/manifest.json | jq '.files[] | [.csv.file, .csv.bytes]'

# query a program's project table in place (DuckDB)
SELECT title, region, trace, nep_php, hgab3_php, delta_php
FROM read_parquet('${DATA}/hgab/2027/dpwh/projects.parquet')
WHERE trace = 'candidate_increase' ORDER BY delta_php DESC LIMIT 25;</code></pre>

<h2 id="bicam">Bicam FY2027 (bicam/2027)</h2>
<p>The FY2027 budget as the bicameral conference settled it, line by line, as on <a href="${SITE}/bicam/2027">Bicam</a>:
every line of the bill and every DPWH, farm-to-market road, NIA and HFEP project, with its NEP, House bill (HB 10858),
Senate (third reading) and bicameral amounts. <b>The bicam is final</b> (since 2026-12-23): its amounts are the committee
report's, fixed like the other versions' (<code>meta.final: true</code>).</p>
<div class="note"><b>Rules.</b>
(1)&nbsp;Amounts are integer pesos.
(2)&nbsp;<code>bicam_php</code> is the amount in the bicameral conference committee report: <code>status</code>
<code>changed</code> where the report changed the House bill's amount, <code>unchanged</code> where it's the same.
While the conference sat, BetterGov's encoders entered its decisions one by one (<code>decided</code>,
<code>carried_over</code>, or <code>pending</code> until approved); <a href="#bicam-changes">/changes</a> keeps that history.
(3)&nbsp;A total adds up its lines and projects; every department equals the report's General Summary.
(4)&nbsp;Encoders' drafts, names and notes were never public.
(5)&nbsp;The conference's committee report is out (2026-12-23) and every amount is its, the General Appropriations
Act as enrolled. <code>only_in: "gaa"</code> on a line or project: in the report, but in neither the House bill nor the
Senate's version as BetterGov reads them. Both chambers ratified the report on 23 December 2026; the President signs it
into law and may veto items. Every response's <code>meta.notice</code> says so; keep it with any figure you republish.
(6)&nbsp;The NEP, the House bill, the Senate and the bicam are versions of one budget: compare them, never add them.</div>

<div class="ep" id="bicam-overview"><span class="method">GET</span><code>/api/v1/bicam/2027</code></div>
<p>Start here. Programmed and unprogrammed totals per version, the bicam's programmed total against the NEP's
(<code>ceiling.status</code>: <code>under</code>, <code>at</code> or <code>over</code>; Congress can't appropriate
more), how many lines the bicam report changed from the House bill, every department's totals with its
<code>id</code>, and the project annexes.</p>
<pre><code>curl ${O}/api/v1/bicam/2027</code></pre>
<pre><code>{
  "meta": { "dataset": "bicam", "fiscal_year": 2027, "starting_version": "house_bill",
            "senate_version": { "key": "r3", "label": "Third reading", "date": "2026-12-10" },
            "final": true, "source": "BICAM Report (H.B. No. 10858), …", "notice": "The bicam is final: …" },
  "data": {
    "totals": { "programmed": { "nep_php": 4494082001000, "house_php": 4494082001000,
                                "senate_php": 4494082001000, "bicam_php": … },
                "ceiling": { "nep_programmed_php": 4494082001000, "under_ceiling_php": 0, "status": "at" } },
    "changed": { "lines": 4556, "unchanged_lines": 66823, "set_on": "2026-12-23" },
    "departments": [ { "id": "department-of-health", "roman": "XIV", "house_php": 276260493000,
                       "senate_php": 281191056000, "bicam_php": …, "changed": …, "unchanged": …, "api_url": "…" }, … ]
  }
}</code></pre>

<div class="ep" id="bicam-department"><span class="method">GET</span><code>/api/v1/bicam/2027/departments/{id}</code></div>
<p>One department's lines (an expense class at the deepest level the bill prints) and projects (DPWH's one by one;
farm-to-market roads, NIA and HFEP under the line they make up, <code>parent_id</code>), each with its headings, the
four amounts, <code>status</code> (<code>changed</code> or <code>unchanged</code> from the House bill) and PDF pages (<code>pdf_pages.nep</code>,
<code>.house</code>, <code>.senate</code>, and <code>.bicam</code>: its page in the bicam report, the GAA as enrolled); a line its projects make up has <code>projects_changed</code>. A project also has
its Senate label (<code>senate_status</code>: <code>cut</code> is removed by the Senate) and what the bicam did with it,
<code>bicam_move</code>: <code>put_back</code> (removed by the Senate, back in the bicam report), <code>stays_removed</code>,
<code>removed</code>, <code>kept_insertion</code>, <code>insertion_new_amount</code>, <code>senate_amount</code>,
<code>house_amount</code>, <code>new_amount</code>, <code>put_back_nep</code> or <code>added</code> (the report only), or
<code>null</code> (the same in all three). Parameters: <code>senate_status</code> and <code>bicam_move</code> (only projects
with that label), <code>changed</code>
(<code>true</code>: only what the bicam report changed from the House bill; <code>false</code>: only what it left unchanged;
<code>decided</code>, the old name, still works),
<code>differ</code> (<code>nep-house</code> or <code>house-senate</code>: only lines where those two versions differ),
<code>q</code> (words in the headings, a project's title, office or region), <code>limit</code> (500, at most 5,000)
and <code>cursor</code> (<code>next_cursor</code> from the page before).</p>
<pre><code>curl "${O}/api/v1/bicam/2027/departments/department-of-health?differ=house-senate&amp;limit=50"
curl "${O}/api/v1/bicam/2027/departments/department-of-public-works-and-highways?changed=true"</code></pre>

<div class="ep" id="bicam-changes"><span class="method">GET</span><code>/api/v1/bicam/2027/changes</code></div>
<p>History: how BetterGov's encoders entered the conference's decisions, newest first, ending with the committee
report's amounts on 23 December 2026 (the amounts are final; this list no longer grows). Each line or project, <code>change</code>
(<code>decided</code>, <code>carried_over</code>, or <code>withdrawn</code> when an approval is taken back and the line is pending again), its
<code>bicam_php</code> beside the NEP, House and Senate amounts, <code>at</code> and <code>seq</code>. Parameters:
<code>department</code>, <code>since</code> (only changes after this <code>seq</code>: poll with the last one you
have), <code>limit</code> (100, at most 1,000), <code>cursor</code>.</p>
<pre><code>curl "${O}/api/v1/bicam/2027/changes?since=0&amp;limit=20"</code></pre>

<h2 id="openapi">OpenAPI specification</h2>
<p>A machine-readable OpenAPI 3.1 description of every endpoint, parameter, and schema:</p>
<pre><code>${O}/api/v1/openapi.json</code></pre>
<p>Import it into Postman, Insomnia, or any OpenAPI-aware code generator.</p>

<h2 id="mcp">MCP server</h2>
<p>The same data is exposed as an <a href="https://modelcontextprotocol.io">MCP</a> server for AI
agents — Claude, Cursor, and any other MCP-capable client. The transport is stateless
Streamable HTTP: no auth, no sessions, JSON-RPC over POST.</p>
<div class="pill-row"><span class="pill">Endpoint <code>${O}/mcp</code></span><span class="pill">Transport: Streamable HTTP</span><span class="pill">Read-only tools</span></div>

<h3 id="mcp-install">Install in your AI client</h3>

<h4>Claude Code (CLI)</h4>
<pre><code>claude mcp add --transport http ph-budget ${O}/mcp</code></pre>
<p>Then just ask: <i>"Using ph-budget, which departments gain the most in the FY2027 proposal?"</i></p>

<h4>Claude Desktop &amp; claude.ai</h4>
<p>Settings → <b>Connectors</b> → <b>Add custom connector</b> → paste
<code>${O}/mcp</code>. No authentication is needed; the server is read-only.</p>

<h4>Cursor</h4>
<p>Add to <code>~/.cursor/mcp.json</code> (global) or <code>.cursor/mcp.json</code> in a project:</p>
<pre><code>{
  "mcpServers": {
    "ph-budget": { "url": "${O}/mcp" }
  }
}</code></pre>

<h4>Windsurf</h4>
<p>Add to <code>~/.codeium/windsurf/mcp_config.json</code>:</p>
<pre><code>{
  "mcpServers": {
    "ph-budget": { "serverUrl": "${O}/mcp" }
  }
}</code></pre>

<h4>VS Code (Copilot Chat)</h4>
<p>Run <b>MCP: Add Server…</b> from the command palette (choose HTTP), or add to
<code>.vscode/mcp.json</code>:</p>
<pre><code>{
  "servers": {
    "ph-budget": { "type": "http", "url": "${O}/mcp" }
  }
}</code></pre>

<h4>Gemini CLI</h4>
<p>Add to <code>~/.gemini/settings.json</code>:</p>
<pre><code>{
  "mcpServers": {
    "ph-budget": { "httpUrl": "${O}/mcp" }
  }
}</code></pre>

<h4>Anything else</h4>
<p>Any client that speaks MCP over Streamable HTTP works: point it at
<code>${O}/mcp</code>, no auth, no session setup. Most clients accept the generic
<code>{"mcpServers": {"ph-budget": {"url": "${O}/mcp"}}}</code> shape.</p>

<h3>Tools</h3>
<table>
  <tr><th>Tool</th><th>What it answers</th></tr>
  <tr><td><code>list_gaa_departments</code></td><td>Which departments exist, with per-year budgets (start here)</td></tr>
  <tr><td><code>get_gaa_national_trends</code></td><td>National GAA totals per year, 2020–2026</td></tr>
  <tr><td><code>get_gaa_department</code></td><td>One department: yearly totals, agencies, expense classes</td></tr>
  <tr><td><code>search_gaa_programs</code></td><td>Find programs by name across all departments</td></tr>
  <tr><td><code>get_gaa_department_programs</code></td><td>All programs of one department, paginated</td></tr>
  <tr><td><code>search_gaa_line_items</code></td><td>Object-level line items with text/agency/expense-class filters</td></tr>
  <tr><td><code>get_gaa_year_snapshot</code></td><td>One fiscal year in isolation: national total and every department's share, largest first</td></tr>
  <tr><td><code>browse_gaa_hierarchy</code></td><td>Drill one department's hierarchy for a single year: agencies → programs → operating units → funds → expenses</td></tr>
  <tr><td><code>get_nep_2027_overview</code></td><td>The FY2027 proposal at national level, vs FY2026</td></tr>
  <tr><td><code>list_nep_2027_departments</code></td><td>All 39 NEP departments with deltas</td></tr>
  <tr><td><code>get_nep_2027_department</code></td><td>One department's FY2027 proposal in full</td></tr>
  <tr><td><code>get_nep_2027_rollup</code></td><td>Slice FY2027 by agency/program/region/object/… nationally, per department, or cross-department</td></tr>
  <tr><td><code>get_budget_cycle</code></td><td>NEP→GAA→execution stages for covered departments</td></tr>
  <tr><td><code>list_hearings</code></td><td>House appropriations hearings, newest first, filterable by fiscal year, agency, or title keyword</td></tr>
  <tr><td><code>search_hearings</code></td><td>What was said on a subject across all hearings: matching topics plus timestamped moments (start here for hearings)</td></tr>
  <tr><td><code>get_hearing</code></td><td>One hearing's metadata and topic index, with each topic's status, summary, and outcome</td></tr>
  <tr><td><code>get_hearing_topics</code></td><td>Full deliberation record per topic: who said what, positions, figures as spoken, commitments</td></tr>
  <tr><td><code>get_hearing_timeline</code></td><td>The proceedings in order, section by section</td></tr>
  <tr><td><code>get_hearing_transcript</code></td><td>Raw machine transcript for a time window, to check exact wording</td></tr>
  <tr><td><code>get_hgab_2027_overview</code></td><td>The FY2027 House bill against the NEP for the four programs: totals per version, the six groups, documents, rules (start here for the House bill)</td></tr>
  <tr><td><code>get_hgab_2027_dataset</code></td><td>One program in full: the totals published in each document, House against the NEP by region and program, the 10 largest rows per group</td></tr>
  <tr><td><code>search_hgab_2027_projects</code></td><td>Filter, sort and page one program's project rows (at most 50 per call; <code>total</code> says when to page)</td></tr>
  <tr><td><code>get_hgab_2027_project</code></td><td>One project row with plain labels, PDF page links and the source record</td></tr>
  <tr><td><code>list_hgab_2027_districts</code></td><td>DPWH money by congressional district, with office tiers, representatives and the money on no district card</td></tr>
  <tr><td><code>get_hgab_2027_district</code></td><td>One district and the full history of every office that serves it</td></tr>
</table>
<p>Hearing records are built from machine transcripts: speaker names are inferred and figures are
recorded as spoken. Each moment carries a <code>url</code> that opens the video at that second —
cite it when quoting, and verify figures against the video or official documents.</p>
<p>House bill rows are <b>candidates</b>, not findings: a line found in one version only is an insertion or
deletion candidate. The NEP and the House bill are compared, never added. Bridge figures
include unconfirmed matches (so the six groups add up to <code>net_php</code>); each group's
<code>unconfirmed_rows</code> / <code>unconfirmed_php</code> says how much of it is unconfirmed. The 10
largest per group leave unconfirmed matches out. Cite each row's <code>url</code> and <code>pdf_url</code>.
District results are office associations: keep each figure's tier, never split a shared total, report the
residual, and attribute nothing to a representative. Every House bill tool result carries the same
<a href="#hgab-disclaimers"><code>disclaimers</code></a> as the REST response, and the server instructions
quote both paragraphs.</p>

<h3 id="mcp-examples">Example prompts</h3>
<p>Once connected, ask your assistant things like:</p>
<ul>
  <li><i>"Which departments get the biggest increases in the FY2027 budget proposal, in pesos and in percent?"</i></li>
  <li><i>"How much has the government appropriated for flood control programs each year since 2020, and under which departments?"</i></li>
  <li><i>"Break down DepEd's FY2026 budget by expense class, then show its largest line items for capital outlays."</i></li>
  <li><i>"Which regions gain and which lose in the FY2027 NEP compared to the FY2026 GAA?"</i></li>
  <li><i>"For the Department of Health, compare what was proposed (NEP), enacted (GAA), obligated, and disbursed across recent years."</i></li>
  <li><i>"What are the special purpose funds in the FY2027 proposal and how much is each?"</i></li>
  <li><i>"What did the DOH say in its budget hearing about the PhilHealth subsidy, and what did members demand? Link me to the moments."</i></li>
  <li><i>"Across all FY2027 hearings, which topics ended with the agency committing to submit documents?"</i></li>
  <li><i>"Which DPWH projects in the FY2027 House bill are not in the NEP, largest first? Link the PDF pages."</i></li>
  <li><i>"How did the House bill change health facilities funding compared with the NEP?"</i></li>
  <li><i>"Which DPWH offices serve Bulacan's districts, and how did their budgets change from 2020 to the 2027 House bill?"</i></li>
</ul>

<h3>How an agent typically chains the tools</h3>
<p>A question like <i>"how much of DepEd's 2026 budget is textbooks?"</i> resolves in three calls:</p>
<ol>
  <li><code>list_gaa_departments</code> → find DepEd's id (<code>07</code>)</li>
  <li><code>get_gaa_department {"department_id": "07"}</code> → totals and agencies for context</li>
  <li><code>search_gaa_line_items {"department_id": "07", "query": "textbooks", "year": 2026}</code> →
  the matched line items, plus <code>meta.matched_amount</code> answering the question in one number</li>
</ol>
<p>National "who spends on X?" questions go straight to <code>search_gaa_programs</code> (GAA) or
<code>get_nep_2027_rollup</code> with <code>by_department: true</code> (FY2027 proposal).</p>
<p>Hearing questions like <i>"what did DOH say about medical assistance (MAIFIP) in its FY2027 hearing?"</i>
chain the same way:</p>
<ol>
  <li><code>search_hearings {"query": "MAIFIP", "agency": "DOH", "fiscal_year": "2027"}</code> → matching
  topics with their status and outcome, plus the timestamped moments that mention the term</li>
  <li><code>get_hearing_topics {"video_id": "…", "topic_index": 2}</code> → that topic's full thread,
  positions, figures, and commitments</li>
  <li><code>get_hearing_transcript {"video_id": "…", "from_seconds": 3600, "to_seconds": 3900}</code> →
  the exact wording around a moment, when a quote or figure needs checking</li>
</ol>
<p>Pair the result with <code>get_nep_2027_department</code> to set what was said against what was proposed.</p>
<p>House bill questions like <i>"which flood-control projects did the House add in Calabarzon?"</i>:</p>
<ol>
  <li><code>get_hgab_2027_overview</code> → the four programs, their totals and the six groups</li>
  <li><code>search_hgab_2027_projects {"dataset": "dpwh", "query": "flood", "region": "IV-A", "group": ["house_only"], "held": "hide"}</code>
  → the matching rows, <code>total</code>, and the per-version sums</li>
  <li><code>get_hgab_2027_project {"dataset": "dpwh", "id": "…"}</code> → one row's status explained, its source
  record, and the PDF pages to check</li>
</ol>

<h3>Raw protocol examples (curl)</h3>
<p>The transport is stateless JSON-RPC over POST — you can drive it with curl. Handshake:</p>
<pre><code>curl -X POST ${O}/mcp -H "Content-Type: application/json" -d '{
  "jsonrpc": "2.0", "id": 1, "method": "initialize",
  "params": { "protocolVersion": "2025-06-18", "capabilities": {},
              "clientInfo": { "name": "curl", "version": "1.0" } }
}'

curl -X POST ${O}/mcp -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'</code></pre>
<p>Search flood-control programs across all departments:</p>
<pre><code>curl -X POST ${O}/mcp -H "Content-Type: application/json" -d '{
  "jsonrpc": "2.0", "id": 3, "method": "tools/call",
  "params": { "name": "search_gaa_programs",
              "arguments": { "query": "flood control", "limit": 3 } }
}'</code></pre>
<p>Break FY2027 spending in NCR (region code <code>13</code>) down by department:</p>
<pre><code>curl -X POST ${O}/mcp -H "Content-Type: application/json" -d '{
  "jsonrpc": "2.0", "id": 4, "method": "tools/call",
  "params": { "name": "get_nep_2027_rollup",
              "arguments": { "dimension": "region", "code": "13", "by_department": true, "limit": 5 } }
}'</code></pre>
<p>Tool results arrive as JSON text inside <code>result.content[0].text</code>, in the same envelopes
the <a href="#overview">REST API</a> returns. Invalid inputs come back as a result with
<code>isError: true</code> and a message explaining what to fix.</p>

<h2 id="changelog">What's new</h2>
<p>Recent additions to the site, the API and the data, newest first. Endpoints and MCP tools are
noted where a feature has them; the rest are pages and <a href="#hgab-files">data files</a>.</p>

<h3>29 December 2026</h3>
<ul>
  <li><b>Two reports made public</b>: the <a href="${SITE}/hgab/2027/review/report">project red-flag report</a> (every DPWH
      project in the House bill: its red flags, documents and volunteer members' reviews, with final statuses by region and
      office), linked from the <a href="${SITE}/hgab/2027/review">project reviewer</a>, and the
      <a href="${SITE}/bicam/2027/report">Bicam report</a>, our executive report on the bicameral conference committee
      report. Each links to the other. In the project red-flag report, members show as Member 1, Member 2 and so on, never by
      name, and the overview and By region count the House bill's DPWH projects the bicam report kept, at its amounts, unless
      you pick the whole House bill. The report's pages now load a light summary of the reviews (about 190 KB instead of 5 MB);
      each project's page loads what its members wrote, and the downloads read every review in full when you click them.
      The data files did not change.</li>
</ul>

<h3>28 December 2026</h3>
<ul>
  <li><b>The bicam report on the infrastructure pages</b>: <a href="${SITE}/gaa/roads">roads and bridges</a> has a 2027
      Bicam stage and its <a href="${SITE}/gaa/roads/leaderboards?year=2027">leaderboards</a> a "2027 bicam" button,
      ranked by type and by region on their own (ratified, not yet signed, so never added to the enacted budgets):
      ₱401.40B in 8,696 lines, 860 of them new (618 added by the Senate, 242 new in the report), 204 House bill lines
      (₱7.22B) left out. <a href="${SITE}/gaa/multi-purpose/nep-vs-house-bill">Multi-purpose buildings, NEP to bicam</a> and
      <a href="${SITE}/gaa/flood-control">flood control</a> add a fourth map and bicam columns in every table; the
      <a href="${SITE}/gaa/multi-purpose/map">map of every line</a> has a Bicam stage, each line tagged with what the bicam
      did to it; <a href="${SITE}/gaa/multi-purpose/per-person">per person</a> adds the 2027 bicam report (₱898 per person).
      The map, the roads page and per person now open on the bicam report (<code>?stage=house</code>, or the per-person
      picker, for the House bill).
      Multi-purpose buildings: ₱101.19B in 6,269 lines, 570 of them not in the House bill (384 added by the Senate, 186 new
      in the report); 128 House bill lines are not in it. Flood control: ₱89.47B in 1,483 lines, the report's Flood
      Management Program and six House foreign-assisted flood projects it prints under Foreign-Assisted Projects. Every 2027
      line on these pages now opens its row in the <a href="${SITE}/bicam/2027/dpwh?view=projects">bicam report's DPWH
      list</a>, with its NEP, House bill, Senate and bicam amounts and pages, and the Infrastructure menu's DPWH projects
      opens with that list. New data files: <code>gaa/roads/lines-bicam-2027.json</code>, <code>geom-bicam-2027.json</code>,
      <code>bicam.json</code> and <code>bicam.csv</code> (and a <code>bicam</code> section in <code>boards.json</code>);
      <code>hgab/2027/mpb-years/bicam.json</code> and <code>bicam.csv</code>, <code>hgab/2027/flood-compare/bicam.json</code>
      and <code>bicam.csv</code>; two budgets in <code>mpb-years/population.json</code>. The API did not change.</li>
  <li><b>Correction: health facilities (HFEP), per facility and per component</b>: a colleague cross-checked the health
      facilities counted as first in the bicam report, and four were read wrong. Northwestern Cagayan District Hospital
      (₱30M, infrastructure) and Eversley Childs Sanitarium's halfway house (₱10M) are Senate insertions: our reading of
      the Senate's version had added them to Northwestern Cagayan General Hospital and to Eversley Childs Sanitarium and
      General Hospital, which the Senate's version and the report keep at the House bill's ₱50M and ₱25M. Davao de Oro
      Provincial Hospital - Montevista's ₱25M of infrastructure is the report's own (the Senate's version funds only its
      equipment, ₱75M, which the report keeps; we had ₱100M on the equipment). Ospital ng Maynila's ₱30M of equipment is
      the report's own too; the Senate's ₱30M of infrastructure is left out. Checking the rest of the Senate's health
      facilities the same way: four Senate lines we counted as insertions left out are raises to House bill facilities
      the report prints as one line (Teresita L. Jalandoni Provincial Hospital, Senate ₱100M, bicam ₱75M; Lanao del
      Norte Provincial Hospital - Baroy, ₱51.75M; Sta. Rosa City Community Hospital, ₱50M; Dauis Super Health Center,
      ₱6.75M); Tagbuelan Cebu Polyclinic (₱2.5M) is the NEP's Tabuelan line put back; Quezon Provincial Hospital
      Network's ₱80M is its infrastructure and ₱100M its equipment, the other way around before; and the Lung Center's
      ₱10M (infrastructure) and ₱15M (equipment) now sit on the right component. On the
      <a href="${SITE}/bicam/2027/insertions">insertions page</a>: first in the bicam report 584 (₱19.48B, was
      ₱19.46B), its health facilities 4 (₱325M, was ₱310M); first in the Senate's version and in the report 2,059
      (₱102.30B), was 2,058 (₱102.31B); Senate insertions left out 157 (₱19.79B), was 161 (₱19.89B); in the report
      9,522, was 9,521 (Montevista's two components are two lines), ₱331.94B. The Senate's pages: HFEP insertions in its
      third reading 210 (₱6.30B), was 213 (₱6.38B); in the committee report 155, was 159. No HFEP, DOH or budget total
      changes. Data: <code>bicam/2027/programs/hfep/</code>, <code>bicam/2027/insertions.json</code> and
      <code>.csv</code>, <code>bicam/2027/d/department-of-health.json</code>,
      <code>senate/2027/{cr,r2,r3}/hfep/</code>, <code>senate/2027/compare/hfep/</code> and the Senate downloads. The API
      did not change.</li>
  <li><b>Insertions: a new expense class on an NEP line isn't one</b>: on the
      <a href="${SITE}/bicam/2027/insertions">insertions page</a>, an expense class a version adds to a line the NEP
      already funds (Capital Outlays beside the NEP's Personnel Services and MOOE) is no longer counted as an insertion,
      as the line is the NEP's. A reader pointed to the last other line first in the bicam report, Davao Regional Medical
      Center's ₱50M of capital outlays: the NEP, the House bill and the Senate's version fund the hospital. The same rule
      takes out 28 House bill lines (₱5.17B in the report) and 112 of the Senate's (104 in the report, ₱6.82B); the
      overview's "Not counted here" lists all 141. In the report: 9,521 (₱331.94B), was 9,654 (₱343.98B); first in the
      House bill 6,879 (was 6,907), in the Senate's version 2,058 (was 2,162; left out 161, was 169), in the bicam report
      584 (was 585). The four project lists don't change. Data: <code>bicam/2027/insertions.json</code> (its
      <code>not_counted.new_class</code>: the tallies by origin and the rows) and <code>.csv</code>. The API did not
      change.</li>
  <li><b>Correction: DepEd high schools the Senate adds, and three more Senate changes on their lines</b>: a reader asked
      about the high-school MOOE lines counted as first in the bicam report. The ten DepEd schools (₱4.59M; the entry
      below says they stay the bicam's) are the Senate's: its third reading adds them as non-implementing-unit schools
      (Annex A-2.a), and Annex A prints them inside each division office's MOOE increase (Lucena City +₱849,000,
      Occidental Mindoro +₱1.868M and +₱482,000, Biñan City +₱651,000, Romblon +₱737,000; page 54). Our House data has a
      division office as its schools, so those increases had no line to land on; each school is now a Senate line under
      its division. Also on page 54, Annex A's deletion of Sta. Fe National High School (Guinbirayan National High School -
      Sta. Fe Extension), ₱1.653M of MOOE in the House bill, wraps its name around its line numbers; it is now read, so the
      Senate's version, like the bicam report, has it at 0. Together these were DepEd's ₱2.934M "rest of the Senate's
      change", which is gone. And the Light Rail Transit Authority's and the Philippine National Railways' General
      Management and Supervision MOOE (−₱40M and +₱40M, pages 223–224), printed without "MOOE", are now on their lines,
      not a "rest" line. On the <a href="${SITE}/senate/2027">Senate pages</a>: Annex A rows matched to a House line 2,694
      in the second and third readings (was 2,691), unmatched 34 (was 37); the amounts per department don't change. On
      the <a href="${SITE}/bicam/2027/insertions">insertions page</a>: first in the bicam report 585 (₱19.51B, was 595,
      ₱19.52B), first in the Senate's version 2,162 (was 2,152), Senate insertions 2,331 (was 2,321); the total doesn't
      change. Data: <code>senate/2027/</code> (the second and third readings' <code>lines/</code>,
      <code>explorer/</code> and <code>downloads/</code> for DepEd and budgetary support to government corporations,
      <code>leaderboard.json</code>, <code>overview.json</code>, <code>compare/lines/</code>) and <code>bicam/2027/</code>
      (those two department files, <code>insertions.json</code> and <code>.csv</code>, <code>leaderboard.json</code>,
      <code>overview.json</code>). The API did not change.</li>
  <li><b>Correction: lines the Senate inserts, Senate and bicam</b>: a reader found bicam-only insertions printed in the
      Senate's third reading (Annex A). Annex A prints a project the Senate inserts with its amount three times, on the
      project, its region and its office; our reading took the region and office lines as more lines of the project printed
      before it, so the inserted project lost its name and sat under another (four airports under Borongan Airport), and
      some were counted twice or three times. It now reads them as one line, under its own name. Also fixed: the Department
      of Tourism heading printed without its numeral (page 189, filed under DSWD), an "insert the following" with no colon
      (NICA, page 208), the misspelt "Bureau of Jail Managment and Penology", and two misprinted rows read as printed:
      DepEd's new school personnel positions for Regional Office X (₱1.889B) printed as MOOE, not PS, and the National
      Privacy Commission's ₱4M, a new Capital Outlays line printed with the House bill's MOOE amount. On the
      <a href="${SITE}/senate/2027">Senate pages</a>: Senate insertions in Annex A 1,603 in the second and third readings
      (was 1,995) and 910 in the committee report (was 954); the amounts per department don't change. On the
      <a href="${SITE}/bicam/2027/insertions">insertions page</a>, 18 lines move from the bicam report to the Senate's
      version (₱1.35B: the Mati, Camiguin, Daet and New Siargao airports; CHED's ₱235.04M for allied health students; NICA's
      ₱225M office building; DOLE's Labor Attorney's Office; and others): first in the bicam report 595 (₱19.52B, was 613,
      ₱20.87B), first in the Senate's version 2,152 (was 2,134), Senate insertions left out 169 (₱20.17B, was 202,
      ₱22.61B); the total doesn't change. Ten DepEd school lines the bicam report lists (₱4.59M) aren't in Annex A and stay
      the bicam's. The <a href="${SITE}/bicam/2027/leaderboard">whole-bill boards</a> show the Senate's lines on their own:
      the DOH zero balance billing fund (₱11.44B in the bicam) is a new item, and the Medical Assistance Program a ₱7.84B
      cut (was a ₱3.60B increase). Data: <code>senate/2027/</code> (each version's <code>lines/</code>,
      <code>downloads/</code>, <code>explorer/</code> and summaries, <code>compare/lines/</code>) and
      <code>bicam/2027/</code> (department files, <code>insertions.json</code> and <code>.csv</code>,
      <code>leaderboard.json</code>, <code>overview.json</code>). The API did not change.</li>
  <li><b>Bicam insertions against the NEP</b>: the <a href="${SITE}/bicam/2027/insertions">Insertions</a> page's "By list"
      table now starts with each list's whole budget and projects in the NEP, the baseline, and in the bicam report, and how
      many projects changed, then the insertions the report funds. The DPWH list is ₱572.92B (11,420 projects) in the NEP
      and ₱609.08B (17,442) in the report; 9,601 projects changed, and ₱234.36B of the list goes to insertions. Across the
      four project lists, the projects the NEP had get ₱217.71B less than the NEP gave them. The other budget lines are the rest of the programmed budget, ₱4,494.08B in the NEP and in the
      report. <code>insertions.json</code> adds <code>tabs[].whole</code> and <code>whole</code>.</li>
  <li><b>Project counts on the bicam overview</b>: "From the NEP to the bicam report" on the
      <a href="${SITE}/bicam/2027/overview">bicam overview</a> shows each project list's projects with an amount in every
      version (DPWH 11,420 in the NEP, 16,272 in the House bill, 13,821 in the Senate's version, 17,442 in the report) and
      foreign-assisted projects' lines, and the total and programmed rows show the whole budget's projects and printed lines
      (programmed: 13,460 projects and 47,535 lines in the NEP, 19,956 and 48,337 in the report). Unprogrammed
      appropriations have 5 lines in the NEP, the House bill and the report, and 55 in the Senate's version, which lists its
      support to foreign-assisted projects one purpose at a time.</li>
  <li><b>House bill documents and red flags at the bicam stage.</b> The House transparency portal's DPWH documents
      (7,302 project folders, 44,630 files redacted by Congress) are counted in the
      <a href="${SITE}/hgab/2027/review">project reviewer</a>, its report and the House bill DPWH dataset: 10,406 files
      beyond the Senate copies are listed, linked to Congress's copy, and the portal's listing tied 2,261 Senate folders
      and moved 70 to the right project. Projects with the automatic red flag (no key document, no file) went from 2,091 to
      349; projects missing a program of work from 2,280 to 409. A new <b>bicam</b> column says what changed for each project
      at this stage, the red flags give each count at the House stage and in the bicam version, and the
      <a href="${SITE}/bicam/2027/dpwh?view=projects">bicam DPWH list</a> shows each project's documents. Changed data files:
      <code>hgab/2027/documents/review.json</code> (rows gain the portal's files; new <code>bicam</code> block),
      <code>documents/projects.parquet</code>, <code>files.parquet</code>, the detail shards, the new
      <code>documents/bicam.parquet</code> and the downloads in <code>documents/downloads/</code> (new columns
      <code>house_portal_files</code>, <code>bicam</code>, <code>bicam_move</code>, <code>bicam_amount_php</code>; red flags
      gain <code>bicam</code>: still, new or cleared). The API did not change.</li>
  <li><b>Bicam DPWH department page, corrected</b>: on <a href="${SITE}/bicam/2027/d/department-of-public-works-and-highways">the
      department page</a> (and <code>d/department-of-public-works-and-highways.json</code>), DPWH's projects now sit under
      the headings the bicameral conference committee report prints them under: its seven programs (Foreign-Assisted
      Projects one of them), then activity, region and office, with Central Office projects under National Capital Region
      as the report prints them. Multi-Purpose Buildings/Facilities to support Social Services: ₱98,714,674,000, the
      report's figure, was ₱83,546,744,000 plus ₱14,757,930,000 under a second, all-capitals Convergence and Special
      Support Program heading; Network Development ₱100.98B, was ₱113.75B. Every program equals the report's Volume I-C
      total and every activity, region and office equals Volume I-B's. Project amounts, the DPWH total, the
      <a href="${SITE}/bicam/2027/dpwh">DPWH list</a>, districts and leaderboards don't change.</li>
</ul>

<h3>27 December 2026</h3>
<ul>
  <li><b>Insertions</b>: <a href="${SITE}/bicam/2027/insertions">a page</a> for every project and line the NEP had no
      amount for that a later version funds, by where it first appeared: the House bill, the Senate's version or the
      bicameral conference committee report, with a filter for each. In the report: 9,654, ₱343.98B (6,907 first in the
      House bill, 3,269 of them removed by the Senate and restored; 2,134 first in the Senate's version; 613 first in the
      bicam report; see the corrections below); 361 House and 202 Senate insertions aren't in it. An overview (where they came from, by list, by
      region, the largest), then a tab each for DPWH, farm-to-market roads, irrigation, health facilities and other budget
      lines. Each opens in the Browser and links its printed page. Projects restored from the NEP, the DPWH page's "New"
      amounts and unprogrammed appropriations are counted apart. Data: <code>bicam/2027/insertions.json</code> and
      <code>.csv</code>. The API did not change.</li>
  <li><b>Correction: budgetary support to government corporations, Senate and bicam</b>: a reader found the Sugar
      Regulatory Administration's ₱50M pest control and El Niño response line counted as a bicam insertion although the
      Senate's version has it (₱350M). Not the “ñ”: our reading of the Senate's Annex A missed the agency headings the
      Senate renumbered after inserting the National Tobacco Administration (“A.[7]8.”), so four agencies' lines
      (Philippine Coconut Authority, Philippine Crop Insurance Corporation, Philippine Fisheries Development Authority,
      Sugar Regulatory Administration) sat under the National Tobacco Administration; and it skipped the annexes with the
      National Tobacco Administration's ₱300M (Annex A-6) and TIEZA's ₱5M and the Tourism Promotions Board's ₱15M (Annex
      A-7; A-5 in the committee report). On the <a href="${SITE}/senate/2027">Senate pages</a> these lines are now under
      their agencies; Senate insertions in Annex A: 1,995 in the second and third readings (was 1,989), 954 in the
      committee report (was 950). On the <a href="${SITE}/bicam/2027/insertions">insertions page</a> the four lines move
      from the bicam report to the Senate's version: 2,129 first in the Senate's version (was 2,125), 629 first in the
      bicam report (₱21.34B, was 633, ₱21.71B), 207 Senate insertions left out (₱22.72B, was 208, ₱23.07B); the total
      doesn't change. The <a href="${SITE}/bicam/2027/leaderboard">whole-bill boards</a> show the four lines' Senate
      amounts. The bicam's line is now <code>?item=s:328c4ebf70</code> on the department page. Data:
      <code>senate/2027/{cr,r2,r3,compare}</code>, <code>bicam/2027</code> (overview, the department, leaderboard,
      insertions). <code>/api/v1/bicam/2027/departments/budgetary-support-to-government-corporations</code> returns the
      corrected agency amounts; its shape didn't change.</li>
  <li><b>Correction: 16 DPWH projects “only in the bicam report” are House bill or Senate projects</b>: a second, fuzzy
      check of the 475 (typos, abbreviations, every office; each candidate checked on the report's, the House bill's and the
      Senate's pages) found 16 lines (₱477M) the report prints in other words, which now count as that project with the
      report's wording: five Senate bridge insertions in Tarlac (₱108M; the Senate's list in capitals, the report by bridge
      code), seven House projects (misspellings such as “Pobloacion” and “Antonio” for Antonino, “MPB”, added stations) and
      four the report prints under another office, which keep the House bill's office (Guimbal, Colambutan–Mitugas–Gala
      Road, East Bank Road box culvert, Batasan Bata). <a href="${SITE}/bicam/2027/dpwh?view=projects&amp;mv=added">Only in
      the report</a>: 459 DPWH projects (₱15.42B), was 475 (₱15.90B); on the <a href="${SITE}/bicam/2027/insertions">insertions
      page</a>, 613 first in the bicam report (₱20.87B), was 629; 9,654 in the report, was 9,655. The
      <a href="${SITE}/bicam/2027/leaderboard">leaderboards</a> and <a href="${SITE}/bicam/2027/districts">district pages</a>
      follow (ten office cards; the DPWH total doesn't change). Placed in legislative districts, four districts gain:
      Misamis Occidental 2nd +₱150M, Misamis Occidental 1st +₱100M, Isabela 3rd +₱25M, Pasig City +₱5M (as report-only
      lines under the Central Office or a shared office they were placed nowhere). A House bill project its cards hold back
      is now placed where its title names when the report prints it under an office that serves that district, so Guimbal's
      ₱30M stays in Iloilo 1st. Data: <code>bicam/2027</code> (the DPWH file and program list, districts, leaderboard,
      insertions). The API's shape didn't change.</li>
</ul>

<h3>24 December 2026</h3>
<ul>
  <li><b>Bicam: “restored from House”, and “left out” as the Senate's cuts not restored</b>: on the
      <a href="${SITE}/bicam/2027/leaderboard">leaderboards</a>, the <a href="${SITE}/bicam/2027/districts">district
      pages</a> and the project labels, “put back” is now “restored from House” (House bill projects the Senate removed that
      the bicam report restores: 3,333, ₱94.08B) and the NEP projects the report restores are “restored from NEP” (38,
      ₱1.90B; they were counted with the others on the DPWH office boards). “Left out” now counts only House bill projects
      the Senate removed that the report does not restore (207, ₱8.05B, was 422, ₱16.62B); the 215 House bill projects the
      Senate kept that the report removes (₱8.57B) are “removed in the bicam”, a status, a column and a legislative district
      board of their own. The district boards say “legislative district”. Every DPWH office and region board adds to each
      DEO the Central Office projects placed in the districts it serves, and every row, on the page and in the images,
      shows the DEO and Central parts under its amount (the legislative district boards' amounts don't change; the
      Senate-inserted and report-only boards stay DEO only). The share images' notes and source are shorter, so more rows
      fit. In <code>leaderboard.json</code> and <code>districts.json</code>: <code>put_back</code> is House bill projects
      only, new <code>nep_put_back_*</code>, <code>bicam_removed_*</code> (and status <code>bicam_removed</code>), and a
      <code>central</code> block on each office group, legislative district and region. The DPWH total doesn't
      change.</li>
  <li><b>Bicam DPWH programs follow the report</b>: the <a href="${SITE}/bicam/2027/dpwh">DPWH page</a>'s By program line and
      the <code>program</code> column of <code>bicam/2027/programs/dpwh/projects.parquet</code> group each project under the
      heading the report prints it under: its five programs, then Locally-Funded Projects and Foreign-Assisted Projects.
      Every program now equals the report's printed total (Network Development ₱100.98B, was ₱113.75B under the House
      bill's and the Senate's headings, which put foreign-assisted projects under their program). No project's amount
      changes.</li>
  <li><b>Bicam quality checks</b>, on <a href="${SITE}/bicam/2027/data#checks">Download data</a>: every build reads the
      report's PDFs again and checks the data against them. 1,000 of 1,000 total checks pass: the General Summary's own sums,
      and every department and agency of ours against it (bicam and House bill columns, to the peso); the totals the DPWH,
      farm-to-market road, HFEP and NIA lists print; and the files against each other. 67,955 of 67,955 page links open a
      page that prints the amount, and seeded random samples both ways (1,000 lines and projects of ours, 1,000 printed
      project lines) all match, and the DPWH page's programs equal the report's printed ones.
      <code>bicam/2027/checks.json</code> and <code>checks.csv</code> hold every check.</li>
  <li><b>Fixes the checks found</b>: 16 Senate lines the bicam kept (a capital outlay or MOOE line under an agency's
      General Management and Supervision or Central Office, such as the Office of Civil Defense's ₱302.7M) linked a page
      of another agency; they now open their own. 17 lines with no bicam budget lost a page link that pointed elsewhere.
      DPWH project 3781 in Bacolod City (₱302.1M) was named "Oriental", a word the Senate's 2nd and 3rd reading lists
      carried over from the next line; it now has the report's name. No amount changes.</li>
  <li><b>Bicam report pages corrected</b>: every project and line only the bicam report has (475 DPWH, 50 farm-to-market
      roads, 4 HFEP, 71 NIA and 33 other lines), and 49 DPWH projects that take the page of a report line printed in other
      words, opened the page after the one that prints them. They now open the right page.</li>
  <li><b>Two DPWH projects keep their House bill amounts in the bicam</b>. Each is two printed lines that our House data
      shows as one row, and the report prints both. Banga Pantar, Marantao (₱150M) was shown cut to ₱75M, plus a ₱75M project
      only the report has. Poblacion West, Taysan (₱25M) was shown cut to ₱15M, plus the NEP's ₱10M line put back. DPWH
      projects only in the report: 475 (₱15.90B), was 476 (₱15.97B); NEP lines put back: 38, was 39. The DPWH total doesn't
      change. Logged on the <a href="${SITE}/bicam/2027/dpwh">DPWH</a>, Leaderboards and Districts pages.</li>
  <li><b>Senate double appropriations, pair #30</b> (Taysan) shows the NEP's ₱10M on its second line; no count changes.
      The API did not change.</li>
</ul>

<h3>23 December 2026</h3>
<ul>
  <li><b>Double appropriations in the bicam</b>: <a href="${SITE}/bicam/2027/double-appropriations">a page</a> that follows
      the Senate page's 116 pairs of DPWH lines funded twice into the bicameral conference committee report, and adds 9
      pairs that became double in the report. 55 of the 125 pairs are double in the bicam (₱2.86B on their lines; the
      Senate's version had 33). 30 of them are pairs the Senate had fixed: the bicam put the cut lines back at their House
      amounts. Every funded line links its printed page in the report, with the report's wording. Data:
      <code>bicam/2027/double-appropriations.json</code> and <code>.csv</code>. The API did not change.</li>
  <li><b>The landing page is the People's Budget Portal, built on the version Congress ratified</b>. It opens with
      the whole 2027 budget, ₱7.20 trillion: the ₱4.49 trillion of new appropriations in the bicam report and ₱2.71
      trillion of automatic appropriations, which standing laws set (the NEP's amounts), with the largest departments.
      Then what the conference decided, as charts: whose amount it took where the House bill and the Senate differed, DPWH and foreign-assisted
      projects in all four versions. The NEP, the House hearings, the House bill and the Senate are one timeline, each
      stage opening to what it changed. A shorter hero with a "See the Bicam version" button, and the top tab now reads
      "Bicam 2027".</li>
  <li><b>The Bicam overview follows the budget from the NEP to the bicam report</b>. The
      <a href="${SITE}/bicam/2027/overview">Bicam overview</a> is a summary of the budget as the report has it, with the NEP,
      the House bill and the Senate beside every figure, a new "From the NEP to the bicam report" table, and a "Compare
      with" switch (NEP, House bill, Senate) for the departments. The report keeps the NEP's new appropriations to the peso,
      takes the Senate's amount on 1,256 lines where the chambers differ and the House bill's on 258, and ends 37 of 43
      departments and funds with another total than the NEP's. The NEP's unprogrammed appropriations are its printed
      ₱111,984,494,000, the same as the House bill's and the report's.</li>
  <li><b>Correction: bicam projects the report rewords or splits</b>. 51 DPWH lines in the bicam report (₱2.86B) were
      counted as projects only the report has, and the project they reprint showed as removed. Each is a NEP, House bill
      or Senate project the report prints in other words, other km posts, or as several lines (checked against the
      report's pages). They now count as that project, and its row shows the report's wording ("Bicam report: …").
      DPWH projects only in the report: 476 (₱15.97B), was 527 (₱18.83B). 34 projects read the same as the House bill
      (were removed), 8 are put back, 2 are NEP projects put back, 4 have the report's lower amount, and 1 Senate
      insertion is kept. Department totals don't change. The <a href="${SITE}/bicam/2027/dpwh?view=projects&amp;mv=added">DPWH
      list</a>, the leaderboards ("New bicam inserted projects": 476) and the districts follow. Data:
      <code>bicam/2027/programs/dpwh/projects.parquet</code> (<code>report_title</code>, <code>report_lines</code>),
      <code>bicam/2027/d/department-of-public-works-and-highways.json</code> (<code>gt</code>, <code>gs</code>).</li>
  <li><b>Bicam leaderboards by legislative district</b>: <a href="${SITE}/bicam/2027/leaderboard">seven new boards</a>
      rank the legislative districts by the bicam report's DPWH projects placed in each, exactly as the Legislative
      Districts list places them: biggest budgets, increases, cuts, put back, left out, budget not in the House bill, and
      Central Office projects by the district their titles name. Each project counts once, so no amount is shared. Data:
      <code>bicam/2027/leaderboard.json</code> (<code>placed_entries</code>).</li>
  <li><b>Bicam Legislative Districts, the bicam's own projects</b>: <a href="${SITE}/bicam/2027/districts?view=list-legislative">each
      district</a> now holds the bicam report's projects, not only the House bill's. The 938 projects the House bill
      doesn't have (₱16.61B: Senate-added and kept, new in the report, NEP put back) are placed by their DPWH office when it
      serves only one district, so a district's own-office figure matches its office's on the bicam leaderboards
      (Ilocos Norte 1st: ₱4.89B, was ₱4.68B). Those under a shared office or the Central Office are not placed. The table
      adds a "Not in House bill" column. Data: <code>bicam/2027/districts.json</code> (<code>placed[*].added_php</code>,
      <code>not_placed</code>).</li>
  <li><b>Bicam districts</b>: <a href="${SITE}/bicam/2027/districts">the bicam report by DPWH office and legislative
      district</a>, in the House bill's district pages' design: every district's card with House bill → Bicam, the
      projects the bicam puts back, leaves out and adds, a page per district, and the projects placed in each district.
      Both lists have the district sidebar and show as cards or as one table with each representative's face, sortable
      by any column. Each district's placed projects are split as the House bill's cards split them: by the
      office that lists them (its own district, another district office, the Central Office) and by how they were placed. The bicam leaderboards now link each office to
      its district page. Data: <code>bicam/2027/districts.json</code>.</li>
  <li><b>Bicam leaderboards</b>: <a href="${SITE}/bicam/2027/leaderboard">22 boards</a> of what the bicameral conference
      committee report changes from the House bill: DPWH budgets by region; DPWH offices by the budget the bicam puts back,
      leaves out, adds or keeps; and departments, agencies and budget items across the whole bill. Each board is an image
      to download, with the NEP, House bill, Senate and bicam amounts on every row. Data:
      <code>bicam/2027/leaderboard.json</code>.</li>
  <li><b>The Bicam's Browser has its own menu</b>: the General Summary, Volume I-A and Volume I-B (the summary's two
      volumes), the four annexes (A-1 farm-to-market roads, A-3 HFEP, A-4 NIA, A-5 DPWH) and Changed in the bicam report.</li>
  <li><b>Congress has ratified the 2027 budget.</b> The House and the Senate ratified the bicameral conference committee
      report on 23 December; it goes to the President, who signs it into law and may veto items. The stage timeline marks
      Ratification done and a new Signing stage current; the landing page, the NEP overview, the Bicam pages and the API's
      <code>meta.notice</code> say so.</li>
  <li><b>The Bicam has a section menu, like the Senate's.</b> <a href="${SITE}/bicam/2027/overview">Overview</a> (what the
      committee report settled: whose amounts it took, the departments that change most, the four project lists against the
      House bill), Browser (the line-by-line page at <code>/bicam/2027</code>, now without its title row and notice), DPWH, Farm to
      Market, Health and Irrigation (each with an overview, by label, region, program line and office, and every project in a
      filterable list with a CSV, the projects in the report by default: <a href="${SITE}/bicam/2027/dpwh">DPWH</a>, <a href="${SITE}/bicam/2027/fmr">farm-to-market
      roads</a>, <a href="${SITE}/bicam/2027/hfep">HFEP</a>, <a href="${SITE}/bicam/2027/nia">NIA</a>; the files are in
      <code>bicam/2027/programs/</code>), <a href="${SITE}/bicam/2027/foreign-assisted">Foreign-assisted</a> (every loan- and grant-financed line
      against the NEP, the House bill and the Senate, with a CSV) and About (<a href="${SITE}/bicam/2027/sources">Sources</a>, with
      the report's PDFs and their SHA-256; Methodology; Download data). The Bicam tab opens the Overview.</li>
  <li><b>The bicameral conference committee report is out, and the <a href="${SITE}/bicam/2027">Bicam</a> follows it.</b>
      Every bicam amount, line by line and project by project (DPWH, farm-to-market roads, HFEP and NIA included), is now
      the report's: the General Appropriations Act as enrolled. Lines and projects the report itemizes that neither the
      House bill nor the Senate's version has are added, marked "Bicam report only" (<code>only_in: "gaa"</code> in
      <code>/api/v1/bicam/2027</code>); DepEd's non-implementing schools list now has an id per line. The Overview, the
      NEP overview and the API's <code>meta.notice</code> say the report is out.</li>
  <li><b>The Bicam is final.</b> Its amounts are now fixed in the data, like the House bill's and the Senate's: every line
      and project has its bicameral amount beside its NEP, House and Senate amounts (<code>meta.final: true</code>,
      <code>bicam_php</code> on the annexes too). <code>status</code> is <code>changed</code> where the report's amount differs
      from the House bill's, <code>unchanged</code> where it's the same (it read <code>decided</code> / <code>carried_over</code>,
      the encoders' approvals); the counts are <code>changed</code> / <code>unchanged</code>, the filter <code>changed=true</code>
      (<code>decided</code> still works); <code>approved</code> and <code>approved_at</code> are gone. <code>/changes</code> is now
      the history of how the amounts were encoded. The Bicam page says “changed” and “unchanged” too.</li>
  <li><b>What the bicam did with each project.</b> A project the Senate removed may be back in the bicam report: every
      project now has a second label after the Senate's, such as “Put back in the bicam”, “Stays removed in the bicam”,
      “Kept in the bicam” (a Senate insertion) or “House amount in the bicam”. The annex pages (DPWH, farm-to-market roads,
      NIA, HFEP) filter by both labels, and the CSV has them. API: <code>bicam_move</code> on each project, and the
      <code>senate_status</code> and <code>bicam_move</code> filters.</li>
  <li><b>The bicam report's page on every line and project.</b> Lines and projects link to their page in the bicam report
      (the GAA as enrolled, Volumes I-A, I-B and I-C) beside their NEP, House and Senate pages: 67,365 of them, every annex
      project the report has included. API: <code>pdf_pages.bicam</code>.</li>
  <li><b>The annexes' label filter is one multiple-choice dropdown.</b> Check any of the bicam labels (“Put back in the
      bicam”, “Stays removed in the bicam”, “Kept in the bicam”…) to see projects with any of them; the Senate label filter
      is gone (“Put back in the bicam” is every project the Senate removed that the report has). Whatever a filter, a search
      or labels match is now added up above the table: how many lines and projects, and their NEP, House, Senate and bicam
      totals.</li>
</ul>

<h3>15 December 2026</h3>
<ul>
  <li><b>The bicameral conference is done.</b> The conference has settled the House bill and the Senate's version into
      one text; its committee report, which both chambers ratify, is not out yet. "Live Bicam" is now
      <a href="${SITE}/bicam/2027">Bicam</a> (same address, no flashing dot), and it, the
      <a href="${SITE}/">Overview</a> and the NEP overview say so: our team is still reconciling the conference's work
      line by line while we wait for the report. The stage timeline marks the bicameral conference done and adds
      ratification, current. The API's <code>meta.notice</code> for <code>bicam/2027</code> says the same; its data
      did not change.</li>
</ul>

<h3>14 December 2026</h3>
<ul>
  <li><b>66 more double appropriations.</b> <a href="${SITE}/senate/2027/double-appropriations">The double appropriations
      page</a> adds 66 pairs of DPWH lines we found by comparing every line in the NEP, the House bill and the Senate version,
      beside the Center for National Budget's 50. Only strict matches: the same project name, the same road and chainage, or
      the same barangay with coordinates within 5 m, each checked against its printed page. 29 started in the NEP (22 of
      them barangay halls and covered courts in Lanao del Norte, listed twice), 34 in the House and 3 in the Senate; 16 are
      still funded twice. In all, 33 of 116 pairs are still double (₱1.59 billion on both lines, ₱588 million on the smaller
      line of each). One correction: a pair the NEP made double and the House left with one line now counts as fixed by the
      House, so the Caubian Island seawall moved from "removed by the Senate". Same files, now with <code>source</code>
      and <code>match</code>. The API did not change.</li>
  <li><b>Double appropriations in DPWH.</b> <a href="${SITE}/senate/2027/double-appropriations">A page</a> that follows
      the Center for National Budget's 50 pairs of DPWH lines funded twice from the NEP through the House bill to the
      Senate's third reading: 17 pairs are still funded twice (₱868 million on both lines, ₱305 million on the smaller
      line of each), 21 were resolved by the Senate and 11 by the House. Each pair shows the stage where it became double
      (the NEP 22, the House 27, the Senate 1) and links every line to its page in the documents. Data:
      <code>senate/2027/compare/double-appropriations.json</code> and <code>.csv</code>. The API did not change.</li>
</ul>

<h3>12 December 2026</h3>
<ul>
  <li><b>Live Bicam in the API.</b> Three endpoints and three MCP tools (<code>get_bicam_2027_overview</code>,
      <code>get_bicam_2027_department</code>, <code>list_bicam_2027_changes</code>): the bicameral conference as it
      stands, <a href="#bicam-overview">overall</a>, <a href="#bicam-department">department by department, line by
      line</a>, and <a href="#bicam-changes">decision by decision</a>, by the same rules as the
      <a href="${SITE}/bicam/2027">Live Bicam</a> page.</li>
</ul>

<h3>11 December 2026</h3>
<ul>
  <li><b>Live Bicam.</b> <a href="${SITE}/bicam/2027">Live Bicam</a>, a new top tab after the Overview, follows the bicameral
      conference line by line: every line of the bill and every DPWH, farm-to-market road, NIA and HFEP project in any
      version, with the NEP, the House bill and the Senate's version beside the bicameral amount as BetterGov's encoders
      record what the conference changes, live, against the NEP's ceiling. It reads like the documents: the General
      Summary, Volume I-A and I-B department by department, the project annexes, and every change. Data:
      <code>bicam/2027/</code> (the versions' amounts; the changes come from the site's own log). Not part of the API.</li>
</ul>

<h3>10 December 2026</h3>
<ul>
  <li><b>A new landing page: the 2027 budget so far.</b> <a href="${SITE}/">The home page</a> now tells the budget's story
      stage by stage, ahead of the bicameral conference: the President's proposal, the House hearings, the House bill, the
      Senate's versions, what the conference has to settle and where to follow it. The top tabs now run Overview, Senate
      2027, House Bill 2027, NEP 2027. The NEP's overview is still at <code>/2027/overview</code>. The API did not change.</li>
  <li><b>The Senate's third reading.</b> The Senate section adds the version the Senate approved on third reading
      (<code>/senate/2027/leaderboard/third-reading</code>, ...), now the newest version everywhere and the Senate's side in
      the bicameral conference. Its amounts and amendments are the second reading's, unchanged: ten of its twelve
      documents are the second reading's files, and the other two are reissued with only their headers changed. Data:
      <code>senate/2027/r3/</code>, and the twelve PDFs as received in <code>senate/2027/pdf/</code>. The API did not change.</li>
</ul>

<h3>9 December 2026</h3>
<ul>
  <li><b>Red flags in the Senate.</b> <a href="${SITE}/senate/2027/red-flags">A page</a> that follows the People's Budget
      Coalition's red-flag budget lines (aid programs, lump sums, Congress, DPWH programs and more) through each Senate
      version, from our own reading of the Senate's documents. The House bill raised 11 of them by ₱158.19 billion over the
      NEP; the committee report takes back 64% of that, line by line, and the second reading 52%. With the DPWH projects
      flagged in the project reviewer that each version removes. Data: <code>senate/2027/compare/redflags.json</code> and
      <code>redflags.csv</code>. The API did not change.</li>
  <li><b>Foreign-assisted projects in the Senate.</b> <a href="${SITE}/senate/2027/foreign-assisted">A page</a> for the
      65 loan- and grant-financed projects in each Senate version beside the House bill and the NEP: the House bill cut
      them from ₱416.59 billion to ₱285.90 billion; the committee report has ₱356.82 billion, the second reading
      ₱339.37 billion. By project and department, loan proceeds and government counterpart, and what changed from the
      committee report to the second reading. Both versions also replace the House bill's ₱42.55 billion unprogrammed
      "Support to Foreign-Assisted Projects", one amount, with a line per project (₱102.94 billion for 47 projects on
      second reading). Data: <code>senate/2027/compare/fap.json</code> and <code>fap.csv</code>. The API did not change.</li>
  <li><b>The Senate's second reading, beside its committee report.</b> The Senate section now keeps each version of the
      Senate's budget bill: the committee report (19 November) and the version amended on second reading (8 December,
      printed "For Third Reading"); the third reading will be one more. Tables show a column per version: the
      <a href="${SITE}/senate/2027/overview">overview</a>, Line by line, the DPWH, farm-to-market roads, health facilities
      and irrigation lists (with a filter for what the second reading changed from the committee report) and project pages.
      Leaderboards, district pages, the provisions and the dataset have a page per version
      (<code>/senate/2027/leaderboard/second-reading</code>, <code>/senate/2027/data/committee-report</code>, ...); their
      old addresses open the committee report's. On second reading DPWH projects total ₱563.00 billion (the committee
      report: ₱520.88 billion): 3,540 House projects removed, and 1,089 projects the Senate inserts (₱56.94 billion).
      A project no Senate document prints at all reads "Untouched". The House bill pages' Senate column is now the second
      reading. Data: each version under <code>senate/2027/&lt;version&gt;/</code> (<code>cr</code>, <code>r2</code>), every
      version side by side in <code>senate/2027/versions.json</code> and
      <code>senate/2027/compare/&lt;program&gt;/projects.parquet</code>, and the second reading's 12 PDFs, byte for byte,
      in <code>senate/2027/pdf/</code>. The API did not change.</li>
</ul>

<h3>28 November 2026</h3>
<ul>
  <li><b>DPWH contracts from 2016.</b> GAA lines from 2016 to 2019 are now matched to DPWH contracts too, by the same
      rules as 2020 to 2026, since DPWH's contract list starts in 2016. On
      <a href="${SITE}/hgab/2027/contractors">/hgab/2027/contractors</a>, 3,254 of the 6,728 contractors show more budget
      lines, and the share of DPWH lines with a contract now counts 2016 to 2025: 149,270 of 217,803 lines (69%,
      ₱3.91 trillion), where 2020 to 2025 read 105,003 of 146,157 (72%, ₱3.14 trillion). On the
      <a href="${SITE}/gaa/multi-purpose/map">multi-purpose buildings map</a>, 2016 to 2019 lines show their contract,
      and Top contractors over every year ranks 55,706 lines (₱465.6 billion) where it ranked 39,436 (₱397.8 billion).
      The 2020 to 2026 links did not change, nor did contracts, contract amounts or the roads pages. A hand check of
      140 links from 2016 to 2019 found about 3 in 100 wrong. Changed data files in
      <code>hgab/2027/contractors/</code>: <code>index.json</code>, <code>c/NN.json</code>, <code>mpb-links.json</code>,
      <code>summary.json</code> (<code>totals.map_lines_fy2020_2026</code> is now
      <code>map_lines_in_linked_years</code>, with <code>linked_years</code> and
      <code>linked_contracts_without_contractor</code>) and <code>contractors.csv</code> (the column
      <code>gaa_lines_linked_2020_2026</code> is now <code>gaa_lines_linked</code>). In <code>downloads/</code>,
      <code>gaa-2016-2026-dpwh-line-contracts</code>, <code>gaa-2016-2026-dpwh-lines</code> and
      <code>dpwh-contractors-gaa-2016-2026.zip</code> replace the 2020–2026 files; start from
      <code>manifest.json</code>. The API did not change.</li>
</ul>

<h3>26 November 2026</h3>
<ul>
  <li><b>Project reviewer: regions corrected.</b> Each project's region in the
      <a href="${SITE}/hgab/2027/review">project reviewer</a>, its report and the House bill DPWH dataset now comes from our
      own reading of the House bill, by the project's office. research.bettergov.ph's reading gave 612 projects of NCR's
      district engineering offices the region heading printed above them (561 Region XIII, 46 Region XII, 4 Region X,
      1 Region XI) and 17 Central Office "Nationwide" lines a region. Parañaque–Sucat Rd (Metro Manila 2nd District
      Engineering Office, ₱1.4 million) read Region X; it now reads National Capital Region, which has 970 projects
      (₱93.0 billion) instead of 358 (₱80.8 billion). Totals did not change. Changed data files:
      <code>hgab/2027/documents/review.json</code>, <code>documents/projects.parquet</code> (with the research site's
      region kept as <code>region_upstream</code>) and the downloads in <code>documents/downloads/</code>. The API did not
      change.</li>
</ul>

<h3>24 November 2026</h3>
<ul>
  <li><b>Project reviewer: every DPWH line of the House bill.</b> The <a href="${SITE}/hgab/2027/review">project
      reviewer</a> and its report add the 296 DPWH lines outside research.bettergov.ph's document check: 29
      foreign-assisted projects and 267 small facility lines (₱46.3 billion), among them the Metro Manila Priority Bridges
      Seismic Improvement Project, JICA Loan No. PH-P272. Their documents read "not checked yet", and the automatic review
      leaves them out: 16,275 projects (₱587.1 billion) instead of 15,979 (₱540.8 billion). <code>review.json</code> lists
      them in <code>unchecked</code>; the dataset gains a <code>documents_checked</code> column. The API did not change.</li>
</ul>

<h3>23 November 2026</h3>
<ul>
  <li><b>Multi-purpose buildings: the Senate committee report.</b> The
      <a href="${SITE}/gaa/multi-purpose/nep-vs-house-bill">NEP, House bill and Senate</a> page now adds the Senate
      Committee on Finance's report on House Bill 10858 as a third map and a column in every table: it keeps 4,007 of
      the House bill's 5,807 multi-purpose building lines (₱57.1 billion of ₱86.3 billion) and cuts 1,800 to ₱0.
      New data files: <code>hgab/2027/mpb-years/senate.json</code> and <code>senate.csv</code>, one row per House bill
      line with its Senate amount and status. The API did not change.</li>
</ul>

<h3>9 November 2026</h3>
<ul>
  <li><b>Where the 2027 budget is now.</b> The <a href="${SITE}/2027/overview">NEP overview</a>, where the site
      opens, now leads with the current stage: the House has approved its version, House Bill No. 10858, on third
      reading, and the Senate is next, with a link to the <a href="${SITE}/hgab/2027/overview">House bill</a>.
      The API and the data files did not change.</li>
</ul>

<h3>8 November 2026</h3>
<ul>
  <li><b>Terms of Service and Disclaimer.</b> <a href="${SITE}/terms-of-service">/terms-of-service</a> and
      <a href="${SITE}/disclaimer">/disclaimer</a>. On their first visit, and again when the terms change, readers
      accept them before using the site. The terms are an agreement with the People's Budget Coalition and
      BetterGov.ph, and they cover the API and the MCP server too: keep the disclaimers each result carries, and
      credit People's Budget Coalition × BetterGov.PH. The API and the data files did not change.</li>
</ul>

<h3>7 November 2026</h3>
<ul>
  <li><b>Correction, Districts.</b> On the <a href="${SITE}/hgab/2027/districts">Districts</a> cards and region
      table, the 2027 NEP figure now counts named projects only, like the House bill figure beside it; it had
      shown the whole office's NEP listing. The change shown was always on the same projects and is unchanged,
      as is the API (<code>headline.fy2027_nep_php</code> is still the whole office;
      <code>fy2027_vs_proposal</code> is the like-for-like pair). The page now shows an "As of" date and a
      list of changes.</li>
</ul>

<h3>4 November 2026</h3>
<ul>
  <li><b>API docs.</b> The House bill <a href="#hgab-files">data files</a> that have no endpoint (the whole
      bill line by line, DPWH contractors, seats by party, multi-purpose buildings) are listed here with
      their manifests, and this changelog starts.</li>
</ul>

<h3>3 November 2026</h3>
<ul>
  <li><b>DPWH contractors.</b> <a href="${SITE}/hgab/2027/contractors">/hgab/2027/contractors</a>: every
      contractor's DPWH contracts from 2016 to 2026, and which FY2020–2026 GAA lines each contract carries.
      A page per contractor, and the data as CSV and Parquet with a <code>manifest.json</code>.</li>
  <li><b>The House bill by party.</b> <a href="${SITE}/hgab/2027/parties">/hgab/2027/parties</a>: each
      district's representative and May 2025 party, the DPWH budget by party across three Congresses, a
      same-office comparison, and a page per party with every line.</li>
  <li><b>Multi-purpose buildings.</b> Top contractors, DPWH contract links and four leaderboards on the
      <a href="${SITE}/gaa/multi-purpose">multi-purpose buildings page</a>; map marks never cover one
      another at any zoom.</li>
  <li><b>Citizen Reports.</b> <a href="${SITE}/citizen-reports">/citizen-reports</a>: budget analyses
      published on other sites, in one place.</li>
</ul>

<h3>2 November 2026</h3>
<ul>
  <li><b>Multi-purpose buildings map.</b> <a href="${SITE}/gaa/multi-purpose/map">/gaa/multi-purpose/map</a>:
      every multi-purpose building line from the FY2015 GAA to the FY2027 House bill, with repeats across
      years, as files (<code>hgab/2027/mpb-years/</code>).</li>
  <li><b>GAA Explorer, 2000–2026.</b> <a href="${SITE}/gaa">/gaa</a> now reaches back to FY2000 with the
      same explorer, summary cards and source-record browser for every year.</li>
  <li><b>Whole bill on the overview.</b> The House bill overview carries the whole bill against the NEP, not
      only the four programs; the House bill sub-navigation is reordered.</li>
</ul>

<h3>1 November 2026</h3>
<ul>
  <li><b>The whole House bill, line by line.</b> <a href="${SITE}/hgab/2027/explorer">/hgab/2027/explorer</a>:
      every appropriation line of House Bill 10858 (third reading) against the NEP, by department and
      agency, with the NEP and House bill page on every row. Downloadable as a zip of CSVs and two Parquet
      tables, listed in a <code>manifest.json</code> with links versioned by checksum. These pages carry an
      "Under citizen review" banner until the review is complete.</li>
  <li><b>Leaderboards for the whole bill.</b> Departments, agencies and budget lines, with increases and
      cuts as separate boards, on <a href="${SITE}/hgab/2027/leaderboard">/hgab/2027/leaderboard</a>.</li>
  <li><b>Letters.</b> A letter to a representative can copy the Speaker, the Majority Leader and the
      Committee on Appropriations.</li>
</ul>

<h3>28–29 October 2026</h3>
<ul>
  <li><b>Multi-purpose buildings.</b> <a href="${SITE}/gaa/multi-purpose">/gaa/multi-purpose</a>:
      DPWH multi-purpose buildings from the FY2020 GAA to the FY2027 House bill, set beside flood control,
      DepEd school facilities and DOH health facilities, with a poster.</li>
  <li><b>Write to your representative.</b> <a href="${SITE}/hgab/2027/letter">/hgab/2027/letter</a>: a
      letter for every district, filled from the district's own figures.</li>
  <li>Fix: blank NEP department pages (for example <code>/2027/d/07</code>).</li>
</ul>

<h3>26–27 October 2026</h3>
<ul>
  <li><b>We are not ignorant.</b> <a href="${SITE}/hgab/2027/we-are-not-ignorant">/hgab/2027/we-are-not-ignorant</a>:
      every inserted and adjusted DPWH project in one list, with a campaign poster and link preview.</li>
  <li><b>Districts by DPWH office.</b> Browse districts by the district engineering office that serves them;
      district cards show the net change, a Shared label and the office tier.</li>
  <li><b>Download CSV</b> on every program page; maps zoom and pan freely; a budget-process timeline on the
      House bill overview; share images carry an "As of" date.</li>
  <li><b>Disclaimers</b> on every House bill page, in every API response and in the MCP server
      (<a href="#hgab-disclaimers">above</a>); DPWH program totals cite Volume I-C, and the Senate's copies
      are the documents' source.</li>
</ul>

<h3>25 October 2026</h3>
<ul>
  <li><b>House bill FY2027.</b> <a href="${SITE}/hgab/2027">/hgab/2027</a> launches: House Bill 10858 set
      against the NEP, project by project, for DPWH infrastructure, farm-to-market roads, health facilities
      and irrigation, with DPWH by congressional district, leaderboards with share images, maps and an
      intro deck.</li>
  <li><b>API and MCP.</b> Ten <a href="#hgab-overview">House bill endpoints</a> under
      <code>/api/v1/hgab/2027</code> and six <code>*_hgab_2027_*</code> <a href="#mcp">MCP tools</a>,
      reading D1 tables built from the same files the pages read.</li>
</ul>

<h3>4–9 September 2026</h3>
<ul>
  <li><b>Budget hearings.</b> <a href="${SITE}/hearings">/hearings</a>: the House Committee on
      Appropriations hearings with an interactive transcript and a per-topic deliberation record (who
      said what, when, with a deep link to the video). In the API as <a href="#hearings-list">seven
      endpoints</a> and in the MCP server as six <code>*hearing*</code> tools.</li>
</ul>

<h3>24 August 2026</h3>
<ul>
  <li><b>Learn and the glossary.</b> <a href="${SITE}/learn">/learn</a> explains the budget cycle with
      visual flows; <a href="${SITE}/glossary">/glossary</a> is the full BESF glossary.</li>
</ul>

<h2>Data sources &amp; attribution</h2>
<p>Source data is derived from Department of Budget and Management publications, packaged as the
<a href="https://huggingface.co/datasets/bettergovph/gaa">BetterGov.PH GAA dataset</a>. Figures are
presented as published; always verify against official DBM documents before citing in formal
work. If this API is useful to you, attribution to <b>BetterGov.PH</b> is appreciated.</p>

</main>
</div>
</body>
</html>`;
}
