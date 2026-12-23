/**
 * public/og.png: the site's social preview card (1200 × 630), the landing page's blue hero without its notice
 * (Jason, 2026-12-23: "We need a new og image based on the hero (without the notice)").
 *
 * Screenshots the landing page (BudgetOverview.tsx) in headless Chromium (playwright-core) rather than redrawing it, so the
 * card keeps the hero's own words, fonts and colours. The script accepts the terms gate in localStorage, hides the
 * campaign strip, the masthead and the stage notice, puts the white BetterGov logo and the site URL at the top of the blue
 * band, and captures 1200 × 630 from the top of the hero. Re-run it when the hero's words change (budget stages).
 *
 *   npm run build:og                         # from the live site
 *   OG_URL=http://localhost:5173/ npm run build:og   # from a dev server, before the words ship
 *
 * After a new image, set index.html's og:image ?v= to the first 8 hex of its MD5 (md5sum public/og.png), so social sites
 * fetch it again instead of their cached copy.
 *
 * CHROMIUM_PATH picks the browser if playwright-core's own isn't installed. The hero must fit in 630 px; the script
 * fails rather than crop the chapter links.
 */
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TERMS_STORAGE_KEY, TERMS_VERSION } from "../src/lib/site-legal";

const ROOT = resolve(import.meta.dirname, "..");
const URL = process.env.OG_URL ?? "https://budget.bettergov.ph/";
const OUT = resolve(ROOT, "public/og.png");
const W = 1200;
const H = 630;
const LOGO = `data:image/png;base64,${readFileSync(resolve(ROOT, "public/brand/bettergov-horizontal-white.png")).toString("base64")}`;

const CSS = `
  .campaign-strip, .masthead, .bo-notice { display: none !important; }
  .bo-hero { min-height: ${H}px; box-sizing: border-box; }
  .bo-hero .nep-dept-hero-inner { padding-top: 54px !important; padding-bottom: 40px !important; }
  .og-brand { display: flex; align-items: center; justify-content: space-between; margin: 0 0 38px; }
  .og-brand img { height: 34px; width: auto; display: block; }
  .og-brand span { font: 500 17px/1 var(--font-mono); color: rgba(255, 255, 255, 0.8); letter-spacing: 0.01em; }
`;

const exe = process.env.CHROMIUM_PATH;
const browser = await chromium.launch(exe ? { executablePath: exe, args: ["--no-sandbox"] } : {});
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: 1000 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([key, version]) => localStorage.setItem(key, JSON.stringify({ version, acceptedAt: new Date().toISOString() })),
    [TERMS_STORAGE_KEY, TERMS_VERSION] as const,
  );
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: CSS });
  await page.evaluate(([logo, host]) => {
    const inner = document.querySelector(".bo-hero .nep-dept-hero-inner");
    if (!inner) throw new Error("no .bo-hero on the page");
    const brand = document.createElement("div");
    brand.className = "og-brand";
    brand.innerHTML = `<img alt="BetterGov.ph"><span></span>`;
    (brand.querySelector("img") as HTMLImageElement).src = logo;
    (brand.querySelector("span") as HTMLSpanElement).textContent = host;
    inner.prepend(brand);
    window.scrollTo(0, 0);
  }, [LOGO, new globalThis.URL(URL).hostname === "localhost" ? "budget.bettergov.ph" : new globalThis.URL(URL).hostname] as const);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => (document.querySelector(".og-brand img") as HTMLImageElement | null)?.complete === true);

  const hero = await page.evaluate(() => {
    const r = document.querySelector(".bo-hero")!.getBoundingClientRect();
    const toc = document.querySelector(".bo-toc")!.getBoundingClientRect();
    return { top: r.top + window.scrollY, height: r.height, tocBottom: toc.bottom - r.top };
  });
  if (hero.tocBottom > H - 16) throw new Error(`hero content is ${Math.round(hero.tocBottom)} px tall; it must fit in ${H}`);
  await page.screenshot({ path: OUT, clip: { x: 0, y: hero.top, width: W, height: H } });
  console.log(`wrote ${OUT} (${W}×${H}) from ${URL}; hero ${Math.round(hero.height)} px, content ends at ${Math.round(hero.tocBottom)} px`);
} finally {
  await browser.close();
}
