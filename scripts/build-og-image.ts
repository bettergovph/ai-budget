/**
 * public/og.png: the site's social preview card (1200 × 630). The landing page's blue hero band, titled "The People's
 * Budget Portal" (Jason, 2026-12-23: "I want the og image to be a blue image (similar to our hero and call it ... "The
 * People's Budget Portal". Then a subtitle "The volunteer-powered and citizen-funded budget portal for the 2027 Philippine
 * National Budget"").
 *
 * Draws on the landing page (BudgetOverview.tsx) in headless Chromium (playwright-core), so the card keeps the hero's
 * blue band, fonts and colours. The script accepts the terms gate in localStorage, hides the campaign strip, the masthead,
 * the stage notice and the hero's eyebrow, paragraph and chapter links, swaps in TITLE and SUBTITLE, puts the white
 * BetterGov logo, the People's Budget Coalition's logo and the site URL at the top, and captures the 1200 × 630 band.
 *
 *   npm run build:og                                  # from the live site
 *   OG_URL=http://localhost:5173/ npm run build:og    # from a dev server
 *
 * After a new image, set index.html's og:image ?v= to the first 8 hex of its MD5 (md5sum public/og.png), so social sites
 * fetch it again instead of their cached copy.
 *
 * CHROMIUM_PATH picks the browser if playwright-core's own isn't installed. The script fails rather than crop the words.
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
const TITLE = "The People’s Budget Portal";
const SUBTITLE = "The volunteer-powered and citizen-funded budget portal for the 2027 Philippine National Budget";
const png = (file: string) => `data:image/png;base64,${readFileSync(resolve(ROOT, "public/brand", file)).toString("base64")}`;
const LOGO = png("bettergov-horizontal-white.png");
// PBC's logo beside BetterGov's, in its own colours (the "color-dark" file is the one for dark backgrounds, white
// lettering), sized to sit with BetterGov's (Jason, 2026-12-23: "keep the blue, just make it smaller").
const PBC_LOGO = png("pbc-logo-color-dark.png");

const CSS = `
  .campaign-strip, .masthead, .bo-notice, .bo-hero .nep-dept-hero-eyebrow, .bo-dek, .bo-toc { display: none !important; }
  .bo-hero { height: ${H}px; box-sizing: border-box; overflow: hidden; }
  .bo-hero .nep-dept-hero-inner { height: 100%; box-sizing: border-box; display: flex; flex-direction: column;
    padding-top: 40px !important; padding-bottom: 64px !important; }
  .og-brand { display: flex; align-items: center; justify-content: space-between; }
  .og-brand .logos { display: flex; align-items: center; gap: 26px; }
  .og-brand .logos i { width: 1px; height: 46px; background: rgba(255, 255, 255, 0.4); }
  .og-brand img { height: 40px; width: auto; display: block; }
  .og-brand img.pbc { height: 62px; }
  .og-brand span { font: 500 18px/1 var(--font-mono); color: rgba(255, 255, 255, 0.8); letter-spacing: 0.01em; }
  .bo-hero .bo-title { margin-top: auto !important; max-width: none !important; font-size: 112px !important; line-height: 0.98 !important; }
  .bo-hero .bo-subtitle { margin-top: 28px !important; max-width: 40ch !important; font-size: 34px !important; line-height: 1.25 !important; }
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
  await page.evaluate(([logo, pbcLogo, host, title, subtitle]) => {
    const h1 = document.querySelector(".bo-hero .bo-title");
    const sub = document.querySelector(".bo-hero .bo-subtitle");
    if (!h1 || !sub) throw new Error("no hero title or subtitle on the page");
    // Two lines, "The People’s / Budget Portal".
    h1.replaceChildren(...title.split(" Budget ").flatMap((part, i) => (i ? [document.createElement("br"), `Budget ${part}`] : [part])));
    sub.textContent = subtitle;
    const inner = document.querySelector(".bo-hero .nep-dept-hero-inner");
    if (!inner) throw new Error("no .bo-hero on the page");
    const brand = document.createElement("div");
    brand.className = "og-brand";
    brand.innerHTML = `<div class="logos"><img alt="BetterGov.ph"><i></i><img class="pbc" alt="People’s Budget Coalition"></div><span></span>`;
    const [bg, pbc] = brand.querySelectorAll("img");
    bg.src = logo;
    pbc.src = pbcLogo;
    (brand.querySelector("span") as HTMLSpanElement).textContent = host;
    inner.prepend(brand);
    window.scrollTo(0, 0);
  }, [LOGO, PBC_LOGO, new globalThis.URL(URL).hostname === "localhost" ? "budget.bettergov.ph" : new globalThis.URL(URL).hostname, TITLE, SUBTITLE] as const);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>(".og-brand img")].every((img) => img.complete && img.naturalWidth > 0));

  const hero = await page.evaluate(() => {
    const r = document.querySelector(".bo-hero")!.getBoundingClientRect();
    const brand = document.querySelector(".og-brand")!.getBoundingClientRect();
    const title = document.querySelector(".bo-hero .bo-title")!.getBoundingClientRect();
    const sub = document.querySelector(".bo-hero .bo-subtitle")!.getBoundingClientRect();
    return { top: r.top + window.scrollY, height: r.height, gap: title.top - brand.bottom, end: sub.bottom - r.top };
  });
  if (hero.height !== H || hero.gap < 24 || hero.end > H - 24) throw new Error(`the words don't fit: ${JSON.stringify(hero)}`);
  await page.screenshot({ path: OUT, clip: { x: 0, y: hero.top, width: W, height: H } });
  console.log(`wrote ${OUT} (${W}×${H}) from ${URL}`);
} finally {
  await browser.close();
}
