/**
 * Per-route page metadata, shared by two consumers:
 *
 *   - the Worker (src/worker/seo.ts), which rewrites <title>, description,
 *     canonical, and og:* tags into the SPA's HTML at the edge — that's what
 *     crawlers and social scrapers see, since they don't run JavaScript;
 *   - the client (RouteMeta in App.tsx), which keeps document.title in sync
 *     during SPA navigation.
 *
 * Keep this module pure (no DOM, no fetch): it runs in both runtimes.
 * Data-dependent refinements (department names) happen in each consumer —
 * the Worker looks them up in D1, data-rich pages set document.title once
 * their data loads.
 */

import { LEADERBOARD_ROOT, boardById, shareImageKey } from "./hgab-leaderboard";
import { DISCLAIMER_PAGE, TERMS_PAGE } from "./site-legal";
import { CHANGES_LIST_ROOT, CHANGES_LIST_TITLE } from "./hgab-changes-list";
import { LETTER_ROOT } from "./hgab-letter";
import { HISTORY_ROOT, HISTORY_TITLE } from "./hgab-history";
import { FAP_ROOT, FAP_TITLE } from "./hgab-fap";
import { REVIEW_ROOT, REVIEW_TITLE } from "./hgab-review";
import { REPORT_ROOT, REPORT_TITLE } from "./hgab-review-report";
import { HOWTO_ROOT, HOWTO_SHOT_HEIGHT, HOWTO_SHOT_WIDTH, HOWTO_STEPS, HOWTO_TITLE, howtoShot } from "./hgab-review-howto";
import { MPB_MAP_ROOT, MPB_MAP_TITLE } from "./hgab-mpb-years";
import { FLOOD_COMPARE_ROOT, MPB_COMPARE_ROOT } from "./mpb-compare";
import { ROADS_BOARDS_ROOT, ROADS_ROOT } from "./gaa-roads";
import { INFRA_ROOT } from "./infrastructure";
import { CONTRACTORS_ROOT } from "./hgab-contractors";
import { PARTIES_ROOT } from "./hgab-parties";
import { versionBySlug } from "./senate-versions";
import { PARTY_DATA_ROOT } from "./hgab-congress-seats";
import { CITIZEN_REPORTS_ROOT } from "./citizen-reports";
import { INDICATORS_ROOT, INDICATOR_BY_ID } from "./indicators";
import { MPB_POPULATION_ROOT } from "./mpb-population";
import { MPB_DOCS_ROOT, MPB_DOCS_TITLE } from "./mpb-documents";
import { PBC_REPORT, RED_FLAGS_ROOT, RED_FLAG_POSTERS, RED_FLAG_TOTALS, pbcBillionsWords } from "./hgab-redflags";

export interface PageMeta {
  title: string;
  description: string;
  /** Social preview image; falls back to the site card in index.html. */
  image?: string;
  imageAlt?: string;
  imageWidth?: string;
  imageHeight?: string;
  /** Hidden pages: kept out of search results (a robots meta tag and X-Robots-Tag from the Worker). */
  noindex?: boolean;
}

/** Fields the hearings SEO needs, mirroring the D1 `hearings` row. */
export interface HearingSeoRow {
  video_id: string;
  title: string | null;
  agency: string | null;
  fiscal_year: string | null;
  published_at: string | null;
  length_text: string | null;
  has_sections: number | null;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-09-02" → "2 September 2026"; anything unparseable returns "". */
export function longDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return "";
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : "";
}

/**
 * Metadata for one hearing page.
 *
 * The YouTube titles are shouted and repetitive ("COMMITTEE ON APPROPRIATIONS -
 * BUDGET BRIEFING/HEARINGS OF THE FY 2027 PROPOSED BUDGET (DOH)"), which reads
 * badly in a search result and buries the part people actually search for. Build
 * the title from the fields instead, and use the video's own thumbnail as the
 * social card so a shared link looks like the hearing it points to.
 */
export function hearingMeta(row: HearingSeoRow): PageMeta {
  const date = longDate(row.published_at);
  const fy = row.fiscal_year ? `FY ${row.fiscal_year}` : "";
  const who = row.agency
    ? `${row.agency} budget hearing`
    : "Committee on Appropriations hearing";
  const title = [
    [who, date].filter(Boolean).join(", "),
    [fy, "House Committee on Appropriations"].filter(Boolean).join(" · "),
  ]
    .filter(Boolean)
    .join(" — ") + ` · ${SITE}`;

  const subject = row.agency
    ? `the ${row.agency}'s ${fy || "proposed"} budget`
    : `the ${fy || "proposed"} national budget`;
  const record = row.has_sections
    ? "Read what was said topic by topic, with every question, answer and peso figure timestamped to the video"
    : "Watch alongside the full transcript, timestamped to the video";
  const description =
    `${record}. House Committee on Appropriations deliberations on ${subject}` +
    (date ? `, streamed ${date}` : "") +
    (row.length_text ? ` (${row.length_text})` : "") + ".";

  return {
    title,
    description,
    image: `https://i.ytimg.com/vi/${row.video_id}/maxresdefault.jpg`,
    imageAlt: `${who}${date ? `, ${date}` : ""} — House Committee on Appropriations`,
    imageWidth: "1280",
    imageHeight: "720",
  };
}

const SITE = "BetterGov Budget";

const DEFAULT_META: PageMeta = {
  title: `Philippine National Budget — GAA FY 2000–2026 & NEP FY 2027 · ${SITE}`,
  description:
    "The Philippine national budget, visualized and browsable: GAA source records for FY 2000–2026 with coverage notes and " +
    "the FY 2027 NEP proposal, drillable from national totals down to individual line items.",
};

/**
 * The four HGAB datasets, keyed by their URL segment. Kept here (not imported
 * from lib/hgab.ts) so this module stays free of `import.meta.env` and runs
 * unchanged inside the Worker.
 */
const HGAB_DATASETS: Record<string, { short: string; long: string }> = {
  dpwh: { short: "DPWH", long: "Department of Public Works and Highways national infrastructure" },
  fmr: { short: "Farm-to-Market Roads", long: "Department of Agriculture farm-to-market roads" },
  hfep: { short: "Health Facilities", long: "DOH Health Facilities Enhancement Program" },
  nia: { short: "Irrigation", long: "National Irrigation Administration irrigation projects" },
};

/** Portal sub-view names, keyed by the path segment after /d/:id/. */
const PORTAL_VIEWS: Record<string, string> = {
  overview: "Overview",
  "by-year": "By Year",
  programs: "Programs",
  "budget-cycle": "Budget Cycle",
  objects: "Line Items",
  data: "Data Browser",
  report: "AI Report",
  methodology: "Methodology",
};

export function pageMeta(pathname: string): PageMeta {
  const p = pathname.replace(/\/+$/, "") || "/";

  // Bicam ("Live Bicam" until the conference ended, 2026-12-15): the encoders' view (BicamEditor.tsx) is hidden (no menu,
  // not in the sitemap) and noindex; the public view (Bicam.tsx, "Bicam" in the menu) is a page like any other.
  if (p === "/bicam/2027/editor" || p.startsWith("/bicam/2027/editor/")) {
    return {
      title: `Bicam Editor: FY 2027 · ${SITE}`,
      description: "For the BetterGov team: encoding the bicameral conference's changes to the FY 2027 budget, line by line.",
      noindex: true,
    };
  }
  // The executive report on the committee report (BicamReport.tsx): public since 2026-12-29, linked from the House
  // bill's project red-flag report and in the sitemap.
  if (p === "/bicam/2027/report" || p.startsWith("/bicam/2027/report/")) {
    return {
      title: `What the bicameral conference changed in the 2027 budget — executive report · ${SITE}`,
      description: "An executive report on the bicameral conference committee report (the GAA as enrolled): what it changed in the House bill and the Senate's version.",
    };
  }
  // The section's pages beside the Browser (BicamBits.tsx's sub-nav, 2026-12-23).
  if (p === "/bicam/2027/overview") {
    return {
      title: `Bicam 2027: what the bicameral conference committee report settled · ${SITE}`,
      description:
        "The FY 2027 budget as the bicameral conference committee report has it, with the NEP, the House bill and the Senate's version beside " +
        "each figure: whose amounts it took, the departments that change most from the NEP, DPWH, farm-to-market roads, health facilities and " +
        "irrigation project by project, and the report's documents.",
    };
  }
  const bp = /^\/bicam\/2027\/(dpwh|fmr|hfep|nia)$/.exec(p);
  if (bp) {
    const names: Record<string, string> = { dpwh: "DPWH projects", fmr: "Farm-to-market roads", hfep: "Health facilities", nia: "Irrigation" };
    const name = names[bp[1]];
    return {
      title: `${name} in the 2027 bicam report vs the House bill and the Senate · ${SITE}`,
      description: `FY 2027 ${name.toLowerCase()} in the bicameral conference committee report, project by project: the NEP, House bill and Senate amounts beside the report's, what it did with each project, by region and program line.`,
    };
  }
  // The leaderboards (BicamLeaderboard.tsx): the gallery and each board, one title as the Senate's.
  if (p === "/bicam/2027/leaderboard" || p.startsWith("/bicam/2027/leaderboard/")) {
    return {
      title: `Bicam leaderboards 2027 — what the bicam changed, ranked · ${SITE}`,
      description:
        "DPWH offices and legislative districts ranked by the budget the FY 2027 bicameral conference committee report restores, leaves out or adds " +
        "against the House bill, and departments, agencies and budget items by the bicam's change. Each board is an image to download and share.",
    };
  }
  // The district pages (BicamDistricts.tsx, BicamDistrict.tsx); a district page puts its name before this title.
  if (p === "/bicam/2027/districts" || p.startsWith("/bicam/2027/districts/")) {
    return {
      title: `Bicam 2027 by district — DPWH budget per office and district · ${SITE}`,
      description:
        "The FY 2027 bicameral conference committee report's DPWH budget for every DPWH district engineering office and the legislative districts it serves, " +
        "beside the House bill and the Senate's version: projects restored, left out and added, by region and legislative district.",
    };
  }
  if (p === "/bicam/2027/double-appropriations") {
    return {
      title: `Double appropriations in DPWH in the 2027 bicam report · ${SITE}`,
      description:
        "Pairs of DPWH lines funded twice, followed from the FY 2027 NEP through the House bill and the Senate's version to the bicameral " +
        "conference committee report: which are still double, which the bicam made double again or for the first time, which were fixed, " +
        "and the printed page of every line.",
    };
  }
  if (p === "/bicam/2027/insertions") {
    return {
      title: `Insertions in the 2027 budget · ${SITE}`,
      description:
        "Every project and budget line the FY 2027 NEP had no amount for that the House bill, the Senate's version or the bicameral " +
        "conference committee report funds, by where it first appeared: DPWH, farm-to-market roads, irrigation, health facilities and " +
        "other lines, by list, region and office, with the printed page of each.",
    };
  }
  if (p === "/bicam/2027/foreign-assisted") {
    return {
      title: `Foreign-assisted projects in the 2027 bicam report · ${SITE}`,
      description:
        "The loan- and grant-financed lines of the FY 2027 budget in the bicameral conference committee report beside the NEP, the House " +
        "bill and the Senate's version, by department and line, and the unprogrammed support for them.",
    };
  }
  if (p === "/bicam/2027/sources" || p === "/bicam/2027/methodology" || p === "/bicam/2027/data") {
    const what = p.endsWith("sources") ? "sources" : p.endsWith("methodology") ? "methodology" : "download data";
    return {
      title: `Bicam 2027 — ${what} · ${SITE}`,
      description: "The FY 2027 bicameral conference committee report's documents, how this site reads them and matches them to the House bill and the Senate's version, and the data to download.",
    };
  }
  if (p === "/bicam" || p.startsWith("/bicam/")) {
    return {
      title: `Bicam: the 2027 Budget in the Bicameral Conference, Line by Line · ${SITE}`,
      description:
        "The FY 2027 budget in the bicameral conference: every line and project with the NEP, the House bill and the Senate's " +
        "version beside what the conference changed, against the NEP's ceiling, department by department and project by project. " +
        "Every amount follows the conference's committee report, the GAA as enrolled.",
    };
  }

  // The landing page (BudgetOverview.tsx): the People's Budget Portal, built on the bicam report since 2026-12-23.
  if (p === "/" || p === "/overview") {
    return {
      title: `The People's Budget Portal — the 2027 Philippine Budget as Congress Ratified It · ${SITE}`,
      description:
        "Where the FY 2027 national budget goes, as the bicameral conference committee report Congress ratified has it: its total, " +
        "its largest departments, what the conference decided, and how it got there from the President's proposal, the House bill and the Senate's version.",
    };
  }
  if (p === "/2027" || p === "/2027/overview") {
    return {
      title: `FY 2027 Philippine Budget Proposal — the ₱7.20T NEP · ${SITE}`,
      description:
        "The Executive's FY 2027 National Expenditure Program, measured line by line against the " +
        "FY 2026 GAA: every department, program, region, and expense class, with the biggest movers.",
    };
  }
  if (p === "/learn") {
    return {
      title: `How to Read the Philippine National Budget — A Citizen's Guide · ${SITE}`,
      description:
        "A citizen's guide to the Philippine budget: the four-phase budget cycle, how appropriations " +
        "become spending, where the fine print lives in the NEP and GAA volumes, and how citizens " +
        "can scrutinize the budget at every phase.",
    };
  }
  if (p === "/hearings") {
    return {
      title: `Budget Hearings — House Committee on Appropriations FY 2027 · ${SITE}`,
      description:
        "Every FY 2027 budget briefing and hearing of the Philippine House Committee on " +
        "Appropriations: searchable transcripts, a topic-by-topic record of what each " +
        "agency was asked and answered, and every peso figure timestamped to the video.",
    };
  }
  if (p.startsWith("/hearings/")) {
    return {
      title: `Budget Hearing Transcript · ${SITE}`,
      description:
        "Full transcript, summary, and highlights of a House Committee on Appropriations " +
        "budget hearing, with an interactive transcript cued to the video.",
    };
  }
  if (p === "/glossary") {
    return {
      title: `Philippine Budget Glossary — Every Term in Plain Language · ${SITE}`,
      description:
        "The complete DBM BESF Glossary of Terms rewritten in plain language: MOOE, automatic " +
        "appropriations, SARO, NCA, and 200+ other terms across documents, appropriations, taxes, " +
        "debt, and performance — searchable and filterable.",
    };
  }
  if (p === INDICATORS_ROOT) {
    return {
      title: `Indicators — Poverty, Age, Income and Budget by Province · ${SITE}`,
      description:
        "PSA statistics for every Philippine province and Metro Manila district beside the national budget: poverty " +
        "and income, population and age, the economy, farms, registered births and deaths, the provincial NTA, and " +
        "DPWH budget per person. Maps, rankings and a downloadable table.",
    };
  }
  // What the House bill's multi-purpose buildings are, from their own documents (Senate copies).
  if (p === MPB_DOCS_ROOT) {
    return {
      title: `${MPB_DOCS_TITLE} What the House's Multi-Purpose Building Insertions Are, From Their Documents · ${SITE}`,
      description:
        "We read the DPWH documents given to the Senate for the multi-purpose building projects the House inserted: project " +
        "profiles, programs of work, plans and site photos. Most are halls and covered courts; few are classrooms. Every " +
        "project links to its documents.",
      // ?v= is the image's MD5: R2 has no purge, and the image caches for a day.
      image: "https://budget-assets.bettergov.ph/hgab/2027/campaign/mpb-or-classrooms-1200x630.png?v=71739979",
      imageWidth: "1200",
      imageHeight: "630",
      imageAlt: "Multi-purpose buildings or classrooms? We read the documents of 2,035 multi-purpose building projects inserted by the House. 21 are classrooms.",
    };
  }
  if (p === MPB_POPULATION_ROOT) {
    return {
      title: `Multi-Purpose Buildings per Person — by Region, Province and Town, FY2015 to the 2027 Bicam Report · ${SITE}`,
      description:
        "Every multi-purpose building line in the budget against the census population of its region, province, or " +
        "city and municipality: budget per person and lines per 100,000 people, FY2015 GAA to the 2027 bicam report.",
    };
  }
  if (p === `${INDICATORS_ROOT}/budget-by-region`) {
    return {
      title: `Budget by Region, Beside Poverty, Children, Births and More — NEP 2027 and GAA 2026 · ${SITE}`,
      description:
        "Any PSA indicator beside the budget assigned to each Philippine region in the FY 2027 NEP and the FY 2026 GAA: " +
        "poverty beside DSWD, children beside DepEd, births beside DOH, rice land beside DA, or the whole budget.",
    };
  }
  if (p.startsWith(`${INDICATORS_ROOT}/places/`)) {
    return {
      title: `Indicators for one province or district · ${SITE}`,
      description: "Every indicator for one Philippine province or Metro Manila district, beside the Philippines, with its rank among the areas.",
    };
  }
  if (p.startsWith(`${INDICATORS_ROOT}/`)) {
    const def = INDICATOR_BY_ID.get(p.slice(INDICATORS_ROOT.length + 1));
    if (def) {
      return {
        title: `${def.title}, by province · ${SITE}`,
        description: `${def.plain} A map of every Philippine province and Metro Manila district, the areas ranked, and the source.`,
      };
    }
  }
  // Schools directory: a preview until the data is reviewed with EDCOM2 and DepEd, so out of search results.
  if (p === "/schools" || p.startsWith("/schools/")) {
    return {
      title: `Schools and classroom shortages · ${SITE}`,
      description:
        "Every school in DepEd's registry on a map, with its 2023 classroom shortage, the classrooms the 2026 " +
        "School Building Program lists for it, and field reports from people who know the school.",
      noindex: true,
    };
  }
  if (p === CITIZEN_REPORTS_ROOT) {
    return {
      title: `Citizen Reports — Philippine Budget Analysis by Citizens, Journalists and Civic Groups · ${SITE}`,
      description:
        "Budget analyses that citizens, journalists and civic groups publish on their own sites: department budget " +
        "reviews, the FY 2027 House bill against the NEP project by project and district by district, review leads " +
        "for DPWH projects, and source-linked digests of the House and Senate budget hearings.",
    };
  }
  if (p === "/2027/browse") {
    return {
      title: `Browse the FY 2027 NEP — Departments, Programs, Regions · ${SITE}`,
      description:
        "Drill through the FY 2027 National Expenditure Program: departments, agencies, programs, " +
        "regions, funds, and expense classes, each against its FY 2026 GAA baseline.",
    };
  }
  if (p === "/2027/search" || p === "/2027/explore") {
    return {
      title: `Search the FY 2027 NEP · ${SITE}`,
      description:
        "Search the FY 2027 National Expenditure Program by program, agency, or keyword and see " +
        "each match against its FY 2026 GAA baseline.",
    };
  }
  if (p === "/2027/methodology") {
    return {
      title: `FY 2027 NEP Methodology · ${SITE}`,
      description:
        "How the FY 2027 NEP dataset was parsed, aggregated, and reconciled against the FY 2026 GAA — " +
        "including caveats and known data-quality issues.",
    };
  }
  if (/^\/2027\/d\/[^/]+$/.test(p)) {
    return {
      title: `FY 2027 NEP Department Detail · ${SITE}`,
      description:
        "One department's FY 2027 proposal vs its FY 2026 GAA baseline: agencies, programs, " +
        "expense classes, regions, and the biggest movers.",
    };
  }

  // --- FY2027 House General Appropriations Bill (HB 10858) ---------------
  // `/hgab`, `/hgab/2027` and (while the Explainer is hidden) `/hgab/2027/intro`
  // redirect to the overview, the section's landing page, so they share its
  // metadata; the Worker folds their canonical onto `/hgab/2027/overview` too.
  if (p === "/hgab" || p === "/hgab/2027" || p === "/hgab/2027/intro" || p === "/hgab/2027/overview") {
    return {
      title: `House Budget Analysis — House Bill 10858 against the 2027 NEP, Line by Line · ${SITE}`,
      description:
        "House Bill 10858, the FY 2027 General Appropriations Bill, against the NEP: every line of " +
        "the bill, with the departments and lines the House raised, cut or added, and four programs " +
        "(DPWH infrastructure, farm-to-market roads, health facilities, irrigation) project by " +
        "project, each traceable to a page of the published documents.",
    };
  }
  if (p === "/hgab/2027/explorer") {
    return {
      title: `House Bill 2027 Line by Line — Every Appropriation Line against the NEP · ${SITE}`,
      description:
        "Every money line of House Bill 10858 (third reading) beside the matching FY 2027 NEP line: " +
        "by department, agency, program, region, office and school, with what is higher, lower or " +
        "found in only one document, and the page each line is published on.",
    };
  }
  if (p.startsWith("/hgab/2027/explorer/")) {
    return {
      title: `House Bill 2027 Line by Line — One Department against the NEP · ${SITE}`,
      description:
        "One department's FY 2027 House bill lines beside the NEP, agency by agency, with the " +
        "published page of each House bill line.",
    };
  }
  // FY2027 Senate: its versions of HB 10858 (src/lib/senate.ts, senate-versions.ts). Pages that are one version's carry
  // its slug (/senate/2027/leaderboard/second-reading/...): their titles name it.
  if (p === "/senate" || p === "/senate/2027" || p.startsWith("/senate/2027/")) {
    const m = /^\/senate\/2027\/(leaderboard|districts|report|provisions|data)(?:\/([^/]+))?(\/.*)?$/.exec(p);
    const v = (m && versionBySlug(m[2])) || null;
    const which = v ? `the Senate ${v.short.toLowerCase()}` : "the Senate";
    const W = v ? `Senate ${v.short}` : "Senate";
    if (p === "/senate" || p === "/senate/2027" || p === "/senate/2027/overview") {
      return {
        title: `Senate Budget Analysis 2027 — the Senate's versions vs the House bill · ${SITE}`,
        description:
          "The Senate's versions of the FY 2027 budget (House Bill 10858): its Finance Committee's report, the version " +
          "amended on second reading and the version approved on third reading, line by line against the House bill: what each cuts, raises, adds and " +
          "renames, department by department and project by project for DPWH, farm-to-market roads, health facilities and irrigation.",
      };
    }
    if (p === "/senate/2027/explorer") {
      return {
        title: `Senate 2027, line by line — every department vs the House bill · ${SITE}`,
        description: "Every department and fund in each FY 2027 Senate version beside the House bill, with the lines the Senate changes.",
      };
    }
    if (p.startsWith("/senate/2027/explorer/")) {
      return {
        title: `One department in the Senate 2027, line by line · ${SITE}`,
        description: "One department's FY 2027 Senate amendments, version by version, with the House bill page and line each one changes.",
      };
    }
    if (m?.[1] === "provisions") {
      return {
        title: `${W} 2027 — amendments to the special and general provisions · ${SITE}`,
        description: `Every amendment ${which} makes to the House bill's special and general provisions, with its page.`,
      };
    }
    // The executive report: unlinked for now, kept out of search.
    if (m?.[1] === "report" || p === "/senate/2027/report") {
      return {
        title: `What the Senate changed in the 2027 budget — executive report · ${SITE}`,
        description: `An executive report on ${which}: what the Senate changed in the House bill, and what the data shows.`,
        noindex: true,
      };
    }
    if (m?.[1] === "districts") {
      return m[3]
        ? {
          title: `A legislative district in the ${W} 2027 · ${SITE}`,
          description: `One legislative district's DPWH offices in ${which}: the House bill projects it keeps, raises and cuts, and the projects placed in the district.`,
        }
        : {
          title: `${W} 2027 by district — the DPWH budget each office gets · ${SITE}`,
          description: `The DPWH budget ${which} gives each DPWH office, beside the House bill and the legislative districts it serves: what it keeps, raises and cuts, by region and district.`,
        };
    }
    if (m?.[1] === "leaderboard") {
      return {
        title: `${W} leaderboards 2027 — what the Senate changes, ranked · ${SITE}`,
        description: `DPWH offices ranked by the House bill budget ${which} removes or keeps, and departments, agencies and budget lines by the Senate's change.`,
      };
    }
    if (m?.[1] === "data") {
      return {
        title: `${W} 2027 — download the dataset · ${SITE}`,
        description: `${v ? `The FY 2027 ${W.toLowerCase()}` : "Each FY 2027 Senate version"} as data: every project, amendment, General Summary line and provision, with SHA-256 checksums and the checks against the printed totals.`,
      };
    }
    if (p === "/senate/2027/double-appropriations") {
      return {
        title: `Double appropriations in DPWH 2027 — 50 pairs from the NEP to the Senate, and who made them double · ${SITE}`,
        description:
          "The Center for National Budget's 50 pairs of DPWH lines funded twice, each followed through the FY 2027 NEP, the House bill and " +
          "the Senate version: which are still double, which the House or the Senate resolved, and at which stage each became double, with " +
          "the page of every line.",
      };
    }
    if (p === "/senate/2027/red-flags") {
      return {
        title: `Red flags in the Senate 2027 — how much of the House's additions each version takes back · ${SITE}`,
        description:
          "The People's Budget Coalition's red-flag budget lines (aid programs, lump sums, Congress, DPWH programs and more) in each FY 2027 " +
          "Senate version beside the House bill and the NEP: how much of what the House added each version takes back, line by line, and the " +
          "DPWH projects with red flags it removes.",
      };
    }
    if (p === "/senate/2027/foreign-assisted") {
      return {
        title: `Foreign-assisted projects in the Senate 2027 — what each version puts back after the House cut · ${SITE}`,
        description:
          "The 65 loan- and grant-financed projects of the FY 2027 budget in each Senate version beside the House bill and the NEP: " +
          "by project and department, loan proceeds and government counterpart, and the unprogrammed standby each version lists project by project.",
      };
    }
    if (p === "/senate/2027/sources" || p === "/senate/2027/methodology") {
      return {
        title: `Senate 2027 — ${p.endsWith("sources") ? "sources" : "methodology"} · ${SITE}`,
        description: "The FY 2027 Senate versions' documents, and how this site reads them and matches them to the House bill.",
      };
    }
    const pm = /^\/senate\/2027\/(dpwh|fmr|hfep|nia)(\/p\/.+)?$/.exec(p);
    if (pm) {
      const names: Record<string, string> = { dpwh: "DPWH projects", fmr: "Farm-to-market roads", hfep: "Health facilities", nia: "Irrigation" };
      const name = names[pm[1]];
      return {
        title: pm[2]
          ? `A ${name.toLowerCase()} project in the Senate 2027 · ${SITE}`
          : `${name} in the Senate 2027 vs the House bill · ${SITE}`,
        description: `FY 2027 ${name.toLowerCase()}, project by project: the House bill amount, each Senate version's, and what changed.`,
      };
    }
  }
  if (p === "/hgab/2027/sources") {
    return {
      title: `House Budget Analysis 2027 Sources & Downloads — Documents, Checksums, Parquet · ${SITE}`,
      description:
        "The source documents behind the FY 2027 House bill comparison — HB 10858 volumes at both " +
        "readings and the DBM NEP volumes — with SHA-256 checksums, page ranges, downloadable " +
        "JSON and parquet files, and how to cite a figure.",
    };
  }
  if (p === "/hgab/2027/methodology") {
    return {
      title: `House Budget Analysis 2027 Methodology — How the House Bill Was Matched to the NEP · ${SITE}`,
      description:
        "How FY 2027 House bill rows were extracted and paired with NEP rows, the five-group bridge " +
        "that reconciles House to NEP, the status vocabulary, the checks against this portal's NEP " +
        "data, the limits, and the full disclaimer.",
    };
  }
  if (p === "/hgab/2027/districts") {
    return {
      title: `Districts — DPWH District Engineering Offices and the Districts They Serve, FY 2027 · ${SITE}`,
      description:
        "One card per Philippine legislative district: the representative in the 20th Congress, the " +
        "DPWH district engineering office(s) serving it, that office's budget by Congress and fiscal " +
        "year (FY 2020–2026 GAA), and the FY 2027 House bill against the NEP for its rows — with " +
        "shared offices shown undivided and the Central Office residual published every year.",
    };
  }
  if (/^\/hgab\/2027\/districts\/[^/]+$/.test(p)) {
    return {
      title: `District — DPWH Office Budget by Congress and the FY 2027 House Bill vs NEP · ${SITE}`,
      description:
        "One legislative district's DPWH district engineering office(s): attribution tier, budget by " +
        "fiscal year and Congress (FY 2020–2026 GAA, FY 2027 NEP and House bill), the FY 2027 bridge, " +
        "the largest projects, and the representative who holds the seat in the 20th Congress.",
    };
  }
  // The whole list of inserted and adjusted projects: before the dataset pattern.
  if (p === CHANGES_LIST_ROOT) {
    return {
      title: `${CHANGES_LIST_TITLE} — FY2027 House bill · ${SITE}`,
      description:
        "Every project House Bill 10858, the FY 2027 House bill, lists that is not in the NEP or carries a " +
        "different amount: DPWH infrastructure, farm-to-market roads, health facilities and irrigation, with " +
        "the amounts as published, the DPWH office that carries each out, the districts it serves and their " +
        "representatives. One page, downloadable as CSV. Matches are candidates, not findings.",
      // The campaign poster's link-preview size (npm run build:hgab-poster, published with upload:hgab).
      image: "https://budget-assets.bettergov.ph/hgab/2027/campaign/we-are-not-ignorant-1200x630.png",
      imageWidth: "1200",
      imageHeight: "630",
      imageAlt: "WE ARE NOT IGNORANT: 7,465 inserted and adjusted projects in the 2027 House budget bill, over the list of the projects themselves.",
    };
  }
  // ₱1 trillion in red flags (PBC's red-flag basket): before the dataset pattern. Any letter case, as the address has capitals.
  if (p.toLowerCase() === RED_FLAGS_ROOT.toLowerCase()) {
    const og = RED_FLAG_POSTERS.find((x) => x.key === "og")!;
    return {
      title: `₱1 Trillion in Red Flags: the People’s Budget Coalition’s Basket in the 2027 House Bill · ${SITE}`,
      description:
        `The budget lines the ${PBC_REPORT.by} calls red flags, from aid open to patronage to DPWH's public works, come to ` +
        `${pbcBillionsWords(RED_FLAG_TOTALS.all.house)} in House Bill 10858, against ${pbcBillionsWords(RED_FLAG_TOTALS.all.nep)} in the NEP. ` +
        "Every line, checked against the House bill, with the poster to share.",
      // The poster's link-preview size (npm run build:hgab-poster-redflags, published with upload:hgab); ?v= is its MD5.
      image: `https://budget-assets.bettergov.ph/hgab/2027/campaign/${og.file}?v=${og.v}`,
      imageWidth: String(og.width),
      imageHeight: String(og.height),
      imageAlt: `₱1 trillion in red flags: ${pbcBillionsWords(RED_FLAG_TOTALS.all.house)} in the 2027 House bill, past ₱1 trillion, against ${pbcBillionsWords(RED_FLAG_TOTALS.all.nep)} in the NEP.`,
    };
  }
  // Write to your representative: before the dataset pattern, which would read "letter" as a program key.
  if (p === LETTER_ROOT) {
    return {
      title: `Write to Your Representative — a Letter on the 2027 House Bill for Every District · ${SITE}`,
      description:
        "A formal letter for each of the 254 legislative districts, addressed to its representative and, where a DPWH " +
        "office serves several districts, to every representative it serves. It asks them to explain the DPWH projects " +
        "House Bill 10858 lists for that office but the NEP does not, and to share the documents behind them. PDF or text.",
    };
  }
  if (p.startsWith(`${LETTER_ROOT}/`)) {
    return {
      title: `Letter to Your Representative on the 2027 House Bill · ${SITE}`,
      description:
        "A formal letter from a legislative district's constituents to its representative(s): the DPWH projects House " +
        "Bill 10858 lists for the office serving the district with no match in the NEP, with changed amounts, or dropped, " +
        "and a request for the documents behind them. Download as PDF to sign or as text to edit.",
    };
  }
  // Multi-purpose buildings, the 2027 NEP, House bill, Senate committee report and bicam report side by side.
  if (p === MPB_COMPARE_ROOT) {
    return {
      title: `Multi-Purpose Buildings in the 2027 Budget: the NEP, the House Bill, the Senate and the Bicam, Side by Side · ${SITE}`,
      description:
        "Every DPWH multi-purpose building line in the FY 2027 NEP, House Bill 10858 (third reading), the Senate committee " +
        "report and the bicameral conference committee report, side by side on four maps, one dot per line: the amounts, " +
        "the lines the House added, the lines the Senate cuts, what the bicam kept and added, and the figures by region.",
    };
  }
  // Flood control in 2025, 2026 and 2027, side by side.
  if (p === FLOOD_COMPARE_ROOT) {
    return {
      title: `Flood Control Projects Are Back: DPWH Flood Control in 2025, 2026 and 2027 · ${SITE}`,
      description:
        "Every DPWH flood control line in the FY 2025 and FY 2026 budgets, the FY 2027 NEP, House Bill 10858 (third " +
        "reading) and the bicameral conference committee report, on four maps, one dot per line: ₱346.6 billion in 2025, " +
        "₱4.8 billion in 2026, 2027's NEP and House bill on one map, and the bicam report, by region.",
    };
  }
  // Roads and bridges (Infrastructure section): every line, FY2015 GAA to the FY2027 bicam report, and its leaderboards.
  if (p === ROADS_BOARDS_ROOT) {
    return {
      title: `Road and Bridge Leaderboards, FY 2015–2026 GAA: By Type, Region, Contractor and Repeat Funding · ${SITE}`,
      description:
        "Every DPWH road and bridge line in the FY 2015 to FY 2026 General Appropriations Acts, ranked by type of work, by " +
        "region, by contractor (FY 2020–2026, from DPWH's contract list) and by how many budgets funded the same project, " +
        "and the 2027 bicam report's road and bridge lines ranked by type and region on their own.",
    };
  }
  if (p === ROADS_ROOT) {
    return {
      title: `Roads and Bridges in Every Budget, FY 2015–2027: Every DPWH Road and Bridge Line · ${SITE}`,
      description:
        "Every DPWH road and bridge line in the FY 2015 to FY 2026 enacted budgets, the FY 2027 NEP, House Bill 10858 and " +
        "the bicam report: " +
        "national roads, bridges, access roads and district roads, on a map at the matched DPWH contract's point or the " +
        "place each title names, with lengths from the stations titles print. Search, filter and download every line.",
    };
  }
  // Multi-purpose buildings map: every line, FY2015 GAA to the FY2027 bicam report.
  if (p === MPB_MAP_ROOT) {
    return {
      title: `${MPB_MAP_TITLE}, FY 2015–2027: Every DPWH Multi-Purpose Building Line on One Map · ${SITE}`,
      description:
        "Every DPWH multi-purpose building line in the FY 2015 to FY 2026 enacted budgets, the FY 2027 NEP, House bill, Senate committee report and bicam report, " +
        "on one map: GPS published in project titles, the barangay, town or province each title names, and each legislative " +
        "district's amount by year. Search, filter and download every line.",
    };
  }
  // The seats by party: before the dataset pattern, which would read "parties" as a program key.
  if (p === PARTIES_ROOT) {
    return {
      title: `The 2027 House Bill by Party: Each District's Representative, Party and DPWH Budget · ${SITE}`,
      description:
        "Each of the 254 legislative districts with its representative and the party they ran under in May 2025, from the " +
        "election results as BetterGov Dynasties publishes them, and the DPWH projects House Bill 10858 added at the offices " +
        "serving each party's districts. Shared offices stay whole; the 18th and 19th Congresses' enacted budgets too.",
    };
  }
  // How we read each district's party, 16th to 20th Congress: before one party's page, which shares the prefix.
  if (p === PARTY_DATA_ROOT) {
    return {
      title: `How We Read Parties: House Seats by Congress, 2013–2025, from the Election Results · ${SITE}`,
      description:
        "Every legislative district in the 16th to 20th Congress with the winner and the party they ran under, as Open Halalan's " +
        "election results record them and BetterGov Dynasties publishes them; how each budget year gets its party; the race and " +
        "source for each seat; what is not captured, such as party switches; and a CSV of all 1,270 seats.",
    };
  }
  // One party's page (or the shared offices'): its people and every line behind its row. The page sets its name.
  if (p.startsWith(`${PARTIES_ROOT}/`)) {
    return {
      title: `A Party's Representatives and DPWH Projects in the 2027 House Bill · ${SITE}`,
      description:
        "One party's representatives in the 254 legislative districts, as they ran in May 2025, and every DPWH project line at the " +
        "offices serving only their districts in House Bill 10858 and the NEP, added up again on the page and linked to the documents.",
    };
  }
  // DPWH contractors and one contractor's page: before the dataset pattern, which would read "contractors" as a
  // program key. A contractor's name is set by the page once its data loads.
  if (p === CONTRACTORS_ROOT) {
    return {
      title: `DPWH Contractors, FY 2016–2026: Every Contract and the Budget Line It Carries · ${SITE}`,
      description:
        "Every contractor in DPWH's contract list from FY 2016 to FY 2026: contracts, contract amounts, joint ventures, " +
        "DPWH offices and years, with each contract matched to its line in the enacted budget from FY 2016. Search, rank " +
        "and download every contractor.",
    };
  }
  if (p.startsWith(`${CONTRACTORS_ROOT}/`)) {
    return {
      title: `DPWH Contractor: Contracts, FY 2016–2026 · ${SITE}`,
      description:
        "One contractor's DPWH contracts from FY 2016 to FY 2026, as DPWH's contract list publishes them: amounts, status, " +
        "offices, joint-venture partners, and the enacted-budget line we matched to each contract from FY 2016.",
    };
  }
  // Multi-purpose buildings (the budget-history page, "Budget by year" in its menu), before the dataset pattern.
  // Foreign-assisted projects: the House bill against the NEP, and the budgets since FY2021; before the dataset pattern.
  // The project reviewer, for volunteers; before the dataset pattern. Its short address is /review (lib/short-links.ts).
  // The project red-flag report and its pages: public since 2026-12-29, linked from the reviewer and in the sitemap.
  if (p === REPORT_ROOT || p.startsWith(`${REPORT_ROOT}/`)) {
    return {
      title: `${REPORT_TITLE}: DPWH projects in the 2027 House bill and the bicam · ${SITE}`,
      description:
        "Red flags, documents and volunteer members' reviews of every DPWH project in the FY 2027 House bill and the bicameral " +
        "conference committee report: final statuses by region and office, the automatic red flags, and each project's files.",
    };
  }
  // How to review a project: the reviewer's step-by-step guide; its link preview is the first screenshot.
  if (p === HOWTO_ROOT) {
    return {
      title: `${HOWTO_TITLE}: A Step-by-Step Guide to the Project Reviewer · ${SITE}`,
      description:
        `How to review the DPWH projects in the FY 2027 House bill, in ${HOWTO_STEPS.length} steps with screenshots: sign in, pick a ` +
        "project nobody has reviewed, read its documents, answer the team's questions and give a final status.",
      image: `https://budget.bettergov.ph${howtoShot(HOWTO_STEPS[0].key)}`,
      imageWidth: String(HOWTO_SHOT_WIDTH),
      imageHeight: String(HOWTO_SHOT_HEIGHT),
      imageAlt: HOWTO_STEPS[0].alt,
    };
  }
  if (p === REVIEW_ROOT) {
    return {
      title: `${REVIEW_TITLE}: Documents and Red Flags for Every DPWH Project in the FY 2027 House Bill · ${SITE}`,
      description:
        "Review the documents of the DPWH projects in House Bill 10858, starting with the 6,192 the House inserted. Read " +
        "each project's documents from the Senate and DPWH Transparency, answer the team's questions, and give a final status.",
      // The "Be a citizen reviewer. Help review House insertions." poster's link-preview size (npm run build:hgab-poster-review, published
      // with upload:hgab). ?v= is the image's MD5: R2 has no purge, and the image caches for a day.
      image: "https://budget-assets.bettergov.ph/hgab/2027/campaign/review-house-insertions-1200x630.png?v=aeb6bc10",
      imageWidth: "1200",
      imageHeight: "630",
      imageAlt: "Be a citizen reviewer. Help review House insertions. 6,192 DPWH projects worth ₱171.3 billion are in the House bill but not in the NEP. Start here: budget.bettergov.ph/review",
    };
  }
  if (p === FAP_ROOT) {
    return {
      title: `${FAP_TITLE}: ₱130.7 Billion Cut in the FY 2027 House Bill, and Every Budget Since 2021 · ${SITE}`,
      description:
        "Every foreign-assisted project in House Bill 10858 against the FY 2027 NEP: 65 loan- and grant-financed projects, " +
        "₱416.6 billion cut to ₱285.9 billion, by project, department and lender; and what Congress enacted for these " +
        "projects in every budget since FY 2021, with the unprogrammed appropriations that paid for them.",
    };
  }
  if (p === HISTORY_ROOT) {
    return {
      title: `${HISTORY_TITLE}, FY 2020–2027: Flood Control, BIP, SIPAG, School and Health Facilities · ${SITE}`,
      description:
        "DPWH multi-purpose buildings, flood control, the Basic Infrastructure Program (BIP), SIPAG, foreign-assisted projects, " +
        "DepEd school facilities and DOH health facilities in every enacted budget from FY 2020, the FY 2026 NEP, House and Senate " +
        "bills, and the FY 2027 NEP and House bill. Amounts and project counts, with definitions of BIP and SIPAG.",
      // The campaign poster's link-preview size (npm run build:hgab-poster-mpb, published with upload:hgab). Bump ?v= when
      // the poster is rebuilt: the data host caches images for a day and link previews keep them longer.
      image: "https://budget-assets.bettergov.ph/hgab/2027/campaign/multi-purpose-1200x630.png?v=2",
      imageWidth: "1200",
      imageHeight: "630",
      imageAlt: "₱83.7 billion for multi-purpose buildings, ₱27.5 billion for school facilities plus ₱4.3 billion in DepEd's other lines, ₱10.1 billion for health facilities in the 2027 House budget bill, with bars to scale, over the list of the projects.",
    };
  }
  // Leaderboards: before the dataset pattern, which would read "leaderboard"
  // as a program key. A board's link preview is its pre-rendered national
  // image on R2; an unknown board id falls back to the gallery.
  if (p === LEADERBOARD_ROOT || p.startsWith(`${LEADERBOARD_ROOT}/`)) {
    const gallery: PageMeta = {
      title: `House Budget Analysis 2027 Leaderboards — DPWH Offices and House Members Ranked · ${SITE}`,
      description:
        "DPWH district engineering offices (DEOs) ranked by their budgets in the FY 2027 House bill and the NEP, and by " +
        "enacted budgets from 2020 to 2026; district representatives ranked by bills authored. " +
        "Each board is an image to download and share. Amounts belong to offices, not people.",
    };
    const m = /^\/hgab\/2027\/leaderboard\/([^/]+)$/.exec(p);
    if (!m) return gallery;
    let id = m[1];
    try {
      id = decodeURIComponent(id);
    } catch {
      /* keep the raw segment */
    }
    const board = boardById(id);
    if (!board) return gallery;
    return {
      title: `${board.title} — House Budget Analysis 2027 Leaderboards · ${SITE}`,
      description: `${board.subtitle} ${board.notes[0] ?? ""}`.trim(),
      image: `https://budget-assets.bettergov.ph/${shareImageKey(board.id)}`,
      imageAlt: board.title,
      imageWidth: "1200",
      imageHeight: "630",
    };
  }
  const hgabRecord = /^\/hgab\/2027\/([a-z]+)\/p\/[^/]+$/.exec(p);
  if (hgabRecord) {
    const ds = HGAB_DATASETS[hgabRecord[1]];
    return {
      title: `${ds ? `${ds.short} project` : "Project"} — House Bill vs NEP, FY 2027 · ${SITE}`,
      description:
        `One ${ds ? ds.long : "FY 2027"} record across budget stages — NEP, House second and ` +
        "third reading — with its matching status and the PDF page each amount was read from.",
    };
  }
  const hgabDataset = /^\/hgab\/2027\/([a-z]+)$/.exec(p);
  if (hgabDataset) {
    const ds = HGAB_DATASETS[hgabDataset[1]];
    const short = ds?.short ?? hgabDataset[1].toUpperCase();
    return {
      title: `${short} · House Bill vs NEP, FY 2027 · ${SITE}`,
      description:
        `${ds ? ds.long : "FY 2027 program"} in House Bill 10858 against the NEP: the totals each document publishes, ` +
        "every project with its matching status, the largest insertions, deletions, increases and " +
        "cuts, and the PDF page behind each amount.",
    };
  }

  if (p === INFRA_ROOT) {
    return {
      title: `Infrastructure: DPWH projects, roads and bridges, flood control, multi-purpose buildings and schools · ${SITE}`,
      description:
        "DPWH projects in the 2027 bicam report, Senate version, House bill and NEP, and the roads and bridges, " +
        "multi-purpose buildings, flood control and school facilities in the national budget over the years.",
    };
  }
  if (p === "/gaa") {
    return {
      title: `Philippine GAA Explorer, FY 2000–2026 · ${SITE}`,
      description:
        "Explore 27 fiscal years of Philippine GAA records, 2000–2026: yearly Parquet downloads, source references, partial historical coverage, and reenacted budget years.",
    };
  }
  const yearMatch = /^\/gaa\/(20\d{2})(?:\/|$)/.exec(p);
  if (yearMatch) {
    const year = yearMatch[1];
    return {
      title: `FY ${year} Philippine National Budget — Per-Year Browser · ${SITE}`,
      description:
        `Explore FY ${year} GAA appropriations, available source records, downloads, and year-specific coverage notes. Historical detail varies; reenacted years are identified separately.`,
    };
  }

  const deptMatch = /^\/d\/(\d{2})(?:\/([a-z-]+))?$/.exec(p);
  if (deptMatch) {
    const view = PORTAL_VIEWS[deptMatch[2] ?? "overview"];
    const suffix = view && view !== "Overview" ? ` — ${view}` : "";
    return {
      title: `GAA Budget Portal${suffix}, FY 2020–2026 · ${SITE}`,
      description:
        "One national government group's GAA budget across FY 2020–2026: yearly totals, bureaus, " +
        "programs, expense classes, and line items.",
    };
  }

  if (p === DISCLAIMER_PAGE) {
    return {
      title: `Disclaimer · ${SITE}`,
      description:
        "BetterGov Budget is an independent analysis, not an official government record: where the figures come from, " +
        "what an insertion is and is not, projects and representatives, and how to report an error.",
    };
  }
  if (p === TERMS_PAGE) {
    return {
      title: `Terms of Service · ${SITE}`,
      description:
        "Terms for using BetterGov Budget: licences for its content, data and code, sharing posters and figures, " +
        "the API and MCP server, the letters to representatives, privacy, and corrections.",
    };
  }
  if (p === "/methodology") {
    return {
      title: `Methodology & Data Quality — Philippine GAA Data · ${SITE}`,
      description:
        "How the GAA FY 2000–2026 dataset was compiled: partial historical coverage, reenacted years, source editions, UACS recoding, " +
        "program renames, and items that moved off-GAA.",
    };
  }
  if (p === "/explore") {
    return {
      title: `Explore Philippine GAA Data · ${SITE}`,
      description: DEFAULT_META.description,
    };
  }
  return DEFAULT_META;
}

/**
 * Title for a page whose subject is one department/group — used by data-rich
 * pages (and the Worker's D1 enhancement) so cold loads and SPA navigations
 * agree on the wording.
 */
export function deptTitle(deptName: string, context: "gaa" | "nep" | { year: string | number }): string {
  if (context === "gaa") return `${deptName} — GAA Budget FY 2020–2026 · ${SITE}`;
  if (context === "nep") return `${deptName} — FY 2027 NEP vs FY 2026 GAA · ${SITE}`;
  return `${deptName} — FY ${context.year} Budget · ${SITE}`;
}
