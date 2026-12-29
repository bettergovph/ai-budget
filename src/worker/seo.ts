/**
 * Edge-side SEO for the SPA.
 *
 * Crawlers and social scrapers don't run JavaScript, so the static
 * index.html's metadata is all they would ever see. This module rewrites the
 * <title>, meta description, canonical link, and og:* tags per route as the
 * HTML streams out of the assets binding (HTMLRewriter), enhancing the shared
 * route table (src/lib/seo.ts) with real department names from D1 where the
 * URL identifies one. It also serves /robots.txt and /sitemap.xml — the
 * sitemap enumerates every department portal and per-year browser page from
 * the same D1 tables.
 */

import {
  deptTitle,
  hearingMeta,
  pageMeta,
  type HearingSeoRow,
  type PageMeta,
} from "../lib/seo";
import { SENATE_VERSIONS, senateVersionPath } from "../lib/senate-versions";
import { BOARDS, LEADERBOARD_ROOT } from "../lib/hgab-leaderboard";
import { CHANGES_LIST_ROOT } from "../lib/hgab-changes-list";
import { LETTER_ROOT } from "../lib/hgab-letter";
import { HISTORY_ROOT } from "../lib/hgab-history";
import { MPB_MAP_ROOT } from "../lib/hgab-mpb-years";
import { FLOOD_COMPARE_ROOT, MPB_COMPARE_ROOT } from "../lib/mpb-compare";
import { CONTRACTORS_ROOT } from "../lib/hgab-contractors";
import { PARTIES_ROOT } from "../lib/hgab-parties";
import { PARTY_DATA_ROOT } from "../lib/hgab-congress-seats";
import { CITIZEN_REPORTS_ROOT } from "../lib/citizen-reports";
import { INFRA_ROOT } from "../lib/infrastructure";
import { INDICATORS, INDICATORS_ROOT } from "../lib/indicators";
import { MPB_POPULATION_ROOT } from "../lib/mpb-population";
import { RED_FLAGS_ROOT } from "../lib/hgab-redflags";

const CANONICAL_HOST = "https://budget.bettergov.ph";

async function one<T>(env: Env, sql: string, ...binds: unknown[]): Promise<T | null> {
  const { results } = await env.DB.prepare(sql).bind(...binds).all<T>();
  return results?.[0] ?? null;
}

/** Best-effort department-name lookups; a D1 hiccup must never break HTML. */
async function enhanceWithDeptName(env: Env, pathname: string, meta: PageMeta): Promise<PageMeta> {
  try {
    const gaaDept = /^\/d\/(\d{2})(?:\/|$)/.exec(pathname);
    if (gaaDept) {
      const row = await one<{ description: string }>(
        env, `SELECT description FROM departments WHERE id = ?`, gaaDept[1],
      );
      if (row) return { ...meta, title: deptTitle(row.description, "gaa") };
    }
    const yearDept = /^\/gaa\/(20\d{2})\/(\d{2})(?:\/|$)/.exec(pathname);
    if (yearDept) {
      const row = await one<{ description: string }>(
        env, `SELECT description FROM departments WHERE id = ?`, yearDept[2],
      );
      if (row) return { ...meta, title: deptTitle(row.description, { year: yearDept[1] }) };
    }
    const nepDept = /^\/2027\/d\/([A-Z0-9]{1,6})(?:\/|$)/.exec(pathname);
    if (nepDept) {
      const row = await one<{ description: string }>(
        env, `SELECT description FROM nep_departments WHERE id = ?`, nepDept[1],
      );
      if (row) return { ...meta, title: deptTitle(row.description, "nep") };
    }
    const hearing = /^\/hearings\/([A-Za-z0-9_-]{6,20})(?:\/|$)/.exec(pathname);
    if (hearing) {
      const row = await one<HearingSeoRow>(
        env,
        `SELECT video_id, title, agency, fiscal_year, published_at, length_text,
                has_sections
           FROM hearings WHERE video_id = ?`,
        hearing[1],
      );
      if (row) return hearingMeta(row);
    }
  } catch {
    /* fall through to the static meta */
  }
  return meta;
}

/** Canonical URL: production host + normalized path, redirect aliases folded
    into their targets so duplicate routes don't compete in search. */
function canonicalFor(pathname: string): string {
  let p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/2027") p = "/2027/overview";
  if (p === "/overview") p = "/";
  if (p === "/2027/explore") p = "/2027/search";
  if (p === "/hgab" || p === "/hgab/2027" || p === "/hgab/2027/intro") p = "/hgab/2027/overview";
  if (p === "/senate" || p === "/senate/2027") p = "/senate/2027/overview";
  if (p.toLowerCase() === RED_FLAGS_ROOT.toLowerCase()) p = RED_FLAGS_ROOT;
  return p === "/" ? CANONICAL_HOST + "/" : CANONICAL_HOST + p;
}

const setAttr = (name: string, value: string) => ({
  element(el: Element) {
    el.setAttribute(name, value);
  },
});

/**
 * Fetch the SPA HTML from the assets binding and stream route-specific
 * metadata into it. Non-HTML assets pass through untouched.
 */
export async function serveSpaHtml(request: Request, env: Env, url: URL): Promise<Response> {
  const res = await env.ASSETS.fetch(request);
  const contentType = res.headers.get("Content-Type") ?? "";
  if (!contentType.includes("text/html")) return res;

  const meta = await enhanceWithDeptName(env, url.pathname, pageMeta(url.pathname));
  const canonical = canonicalFor(url.pathname);

  let rewriter = new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(meta.title);
      },
    })
    .on('meta[name="description"]', setAttr("content", meta.description))
    .on('link[rel="canonical"]', setAttr("href", canonical))
    .on('meta[property="og:title"]', setAttr("content", meta.title))
    .on('meta[property="og:description"]', setAttr("content", meta.description))
    .on('meta[property="og:url"]', setAttr("content", canonical));

  // Only routes that name their own image override the site card, so every
  // other page keeps the default og.png already in index.html.
  if (meta.image) {
    rewriter = rewriter
      .on('meta[property="og:image"]', setAttr("content", meta.image))
      .on('meta[property="og:image:width"]', setAttr("content", meta.imageWidth ?? "1200"))
      .on('meta[property="og:image:height"]', setAttr("content", meta.imageHeight ?? "630"))
      .on('meta[property="og:image:alt"]', setAttr("content", meta.imageAlt ?? meta.title));
  }

  if (!meta.noindex) return rewriter.transform(res);
  // Hidden pages stay out of search results.
  const out = rewriter
    .on("head", { element(el) { el.append('<meta name="robots" content="noindex, nofollow">', { html: true }); } })
    .transform(res);
  const hidden = new Response(out.body, out);
  hidden.headers.set("X-Robots-Tag", "noindex, nofollow");
  return hidden;
}

// ---------------------------------------------------------------------------
// robots.txt + sitemap.xml
// ---------------------------------------------------------------------------

export function robotsTxt(): Response {
  return new Response(
    `User-agent: *\nAllow: /\n\nSitemap: ${CANONICAL_HOST}/sitemap.xml\n`,
    { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } },
  );
}

const STATIC_SITEMAP_PATHS = [
  "/",
  "/bicam/2027",
  "/bicam/2027/overview",
  "/bicam/2027/leaderboard",
  "/bicam/2027/districts",
  "/bicam/2027/dpwh",
  "/bicam/2027/fmr",
  "/bicam/2027/hfep",
  "/bicam/2027/nia",
  "/bicam/2027/foreign-assisted",
  "/bicam/2027/insertions",
  "/bicam/2027/double-appropriations",
  "/bicam/2027/sources",
  "/bicam/2027/methodology",
  "/bicam/2027/data",
  // The executive report on the bicam report, and the House bill's project red-flag report (public since 2026-12-29).
  "/bicam/2027/report",
  "/hgab/2027/review/report",
  "/2027/overview",
  "/2027/browse",
  "/2027/search",
  "/2027/methodology",
  INFRA_ROOT,
  "/gaa",
  ...Array.from({ length: 27 }, (_, i) => `/gaa/${2000 + i}`),
  "/explore",
  "/methodology",
  "/docs",
  "/glossary",
  "/disclaimer",
  "/terms-of-service",
  "/hearings",
  CITIZEN_REPORTS_ROOT,
  // Indicators: the index and every indicator (the 87 area pages are linked from them).
  INDICATORS_ROOT,
  `${INDICATORS_ROOT}/budget-by-region`,
  MPB_POPULATION_ROOT,
  ...INDICATORS.map((d) => `${INDICATORS_ROOT}/${d.id}`),
  // FY2027 House bill section: the overview (its landing page), the two
  // static pages and the four dataset hubs. Record pages are too many (≈19k)
  // to list; the hubs link to them. The Explainer (/intro) is hidden for now.
  "/hgab/2027/overview",
  "/senate/2027/overview",
  "/senate/2027/explorer",
  "/senate/2027/dpwh",
  "/senate/2027/fmr",
  "/senate/2027/hfep",
  "/senate/2027/nia",
  "/senate/2027/foreign-assisted",
  "/senate/2027/red-flags",
  "/senate/2027/double-appropriations",
  "/senate/2027/sources",
  "/senate/2027/methodology",
  // The pages that are one Senate version's, for every version (the bare addresses redirect to the newest).
  ...SENATE_VERSIONS.flatMap((v) => (["provisions", "data", "leaderboard", "districts"] as const).map((s) => senateVersionPath(s, v))),
  "/hgab/2027/sources",
  "/hgab/2027/methodology",
  "/hgab/2027/dpwh",
  "/hgab/2027/fmr",
  "/hgab/2027/hfep",
  "/hgab/2027/nia",
  // The Districts lens grid; the ~250 district pages are linked from it.
  "/hgab/2027/districts",
  // The leaderboards gallery and every board (national; `?region=` views are not listed).
  LEADERBOARD_ROOT,
  ...BOARDS.map((b) => `${LEADERBOARD_ROOT}/${b.id}`),
  // Every inserted and adjusted project, one page.
  CHANGES_LIST_ROOT,
  // Write to your representative: the picker; the 254 letters are linked from it.
  LETTER_ROOT,
  // Budget history, FY2020 to the 2027 House bill.
  HISTORY_ROOT,
  // Every multi-purpose building line, FY2015 to the 2027 bicam report, on a map.
  MPB_MAP_ROOT,
  // The 2027 NEP, House bill, Senate committee report and bicam report side by side, for multi-purpose buildings.
  MPB_COMPARE_ROOT,
  // Flood control in 2025, 2026 and 2027, side by side.
  FLOOD_COMPARE_ROOT,
  // Every DPWH contractor, FY2016 to FY2026; the contractor pages are linked from it.
  CONTRACTORS_ROOT,
  // Each district's representative and party, and the DPWH budget by party.
  PARTIES_ROOT,
  // How we read each district's party, 16th to 20th Congress: every seat and its source.
  PARTY_DATA_ROOT,
  // ₱1 trillion in red flags: the People's Budget Coalition's red-flag basket, the campaign poster's page.
  RED_FLAGS_ROOT,
];

export async function sitemapXml(env: Env): Promise<Response> {
  let deptPaths: string[] = [];
  try {
    const [gaa, nep, hearings] = await Promise.all([
      env.DB.prepare(`SELECT id FROM departments ORDER BY id`).all<{ id: string }>(),
      env.DB.prepare(`SELECT id FROM nep_departments ORDER BY id`).all<{ id: string }>(),
      // Only hearings with a transcript: a page that says "no transcript" is
      // not worth a crawler's time.
      env.DB.prepare(
        `SELECT video_id FROM hearings WHERE has_transcript = 1
          ORDER BY published_at DESC`,
      ).all<{ video_id: string }>(),
    ]);
    deptPaths = [
      ...(gaa.results ?? []).map((d) => `/d/${d.id}`),
      ...(nep.results ?? []).map((d) => `/2027/d/${d.id}`),
      ...(hearings.results ?? []).map((h) => `/hearings/${h.video_id}`),
    ];
  } catch {
    /* static pages alone still make a valid sitemap */
  }

  const urls = [...STATIC_SITEMAP_PATHS, ...deptPaths]
    .map((p) => `  <url><loc>${CANONICAL_HOST}${p}</loc></url>`)
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
}
