import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { pageMeta } from './lib/seo';
import { RED_FLAGS_ROOT } from './lib/hgab-redflags';
import { FAP_ROOT } from './lib/hgab-fap';
import { REVIEW_ROOT } from './lib/hgab-review';
import { REPORT_ROOT } from './lib/hgab-review-report';
import { HOWTO_ROOT } from './lib/hgab-review-howto';
import { SHORT_PATHS, shortLinkTarget } from './lib/short-links';
import { MOVED_PAGES, movedTarget } from './lib/moved-pages';
import { HISTORY_ROOT } from './lib/hgab-history';
import { MPB_MAP_ROOT } from './lib/hgab-mpb-years';
import { MPB_POPULATION_ROOT } from './lib/mpb-population';
import { MPB_DOCS_ROOT } from './lib/mpb-documents';
import { FLOOD_COMPARE_ROOT, MPB_COMPARE_ROOT } from './lib/mpb-compare';
import { PARTY_DATA_ROOT } from './lib/hgab-congress-seats';
import { SCHOOLS_ABOUT, SCHOOLS_LIST, SCHOOLS_OVERVIEW, SCHOOLS_PROPOSED_2027, SCHOOLS_ROOT, SCHOOLS_SHORTAGE } from './lib/schools';
import TermsGate from './components/TermsGate';

const National = lazy(() => import('./pages/National'));
const GaaYear = lazy(() => import('./pages/GaaYear'));
const Portal = lazy(() => import('./pages/Portal'));
const Methodology = lazy(() => import('./pages/Methodology'));
const Learn = lazy(() => import('./pages/Learn'));
const Glossary = lazy(() => import('./pages/Glossary'));
const CitizenReports = lazy(() => import('./pages/CitizenReports'));
const Indicators = lazy(() => import('./pages/Indicators'));
const IndicatorDetail = lazy(() => import('./pages/IndicatorDetail'));
const IndicatorPlace = lazy(() => import('./pages/IndicatorPlace'));
const BudgetByRegion = lazy(() => import('./pages/BudgetByRegion'));
const HgabMpbPopulation = lazy(() => import('./pages/HgabMpbPopulation'));
const HgabMpbDocuments = lazy(() => import('./pages/HgabMpbDocuments'));
const Disclaimer = lazy(() => import('./pages/Disclaimer'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const Explore = lazy(() => import('./pages/Explore'));
const Nep2027Story = lazy(() => import('./pages/Nep2027Story'));
const Nep2027Department = lazy(() => import('./pages/Nep2027Department'));
const Nep2027Browse = lazy(() => import('./pages/Nep2027Browse'));
const Nep2027Explore = lazy(() => import('./pages/Nep2027Explore'));
const Nep2027Methodology = lazy(() => import('./pages/Nep2027Methodology'));
const Hearings = lazy(() => import('./pages/Hearings'));
const HearingDetail = lazy(() => import('./pages/HearingDetail'));
const HgabOverview = lazy(() => import('./pages/HgabOverview'));
const SenateOverview = lazy(() => import('./pages/SenateOverview'));
const SenateExplorer = lazy(() => import('./pages/SenateExplorer'));
const SenateExplorerDept = lazy(() => import('./pages/SenateExplorerDept'));
const SenateProgram = lazy(() => import('./pages/SenateProgram'));
const SenateRecord = lazy(() => import('./pages/SenateRecord'));
const SenateProvisions = lazy(() => import('./pages/SenateProvisions'));
const SenateFap = lazy(() => import('./pages/SenateFap'));
const BudgetOverview = lazy(() => import('./pages/BudgetOverview'));
const SenateRedFlags = lazy(() => import('./pages/SenateRedFlags'));
const SenateDouble = lazy(() => import('./pages/SenateDouble'));
const SenateAbout = lazy(() => import('./pages/SenateAbout'));
const SenateData = lazy(() => import('./pages/SenateData'));
const SenateReport = lazy(() => import('./pages/SenateReport'));
const SenateLeaderboard = lazy(() => import('./pages/SenateLeaderboard'));
const SenateDistricts = lazy(() => import('./pages/SenateDistricts'));
const SenateDistrict = lazy(() => import('./pages/SenateDistrict'));
const HgabSources = lazy(() => import('./pages/HgabSources'));
const HgabExplorer = lazy(() => import('./pages/HgabExplorer'));
const HgabExplorerDept = lazy(() => import('./pages/HgabExplorerDept'));
const HgabMethodology = lazy(() => import('./pages/HgabMethodology'));
const HgabDataset = lazy(() => import('./pages/HgabDataset'));
const HgabRecord = lazy(() => import('./pages/HgabRecord'));
const HgabDistricts = lazy(() => import('./pages/HgabDistricts'));
const HgabDistrict = lazy(() => import('./pages/HgabDistrict'));
const HgabLeaderboard = lazy(() => import('./pages/HgabLeaderboard'));
const HgabLetters = lazy(() => import('./pages/HgabLetters'));
const HgabLetter = lazy(() => import('./pages/HgabLetter'));
const HgabHistory = lazy(() => import('./pages/HgabHistory'));
const HgabMpbYears = lazy(() => import('./pages/HgabMpbYears'));
const GaaRoads = lazy(() => import('./pages/GaaRoads'));
const Infrastructure = lazy(() => import('./pages/Infrastructure'));
const GaaRoadsBoards = lazy(() => import('./pages/GaaRoadsBoards'));
const HgabMpbCompare = lazy(() => import('./pages/HgabMpbCompare'));
const HgabContractors = lazy(() => import('./pages/HgabContractors'));
const HgabParties = lazy(() => import('./pages/HgabParties'));
const HgabParty = lazy(() => import('./pages/HgabParty'));
const HgabRedFlags = lazy(() => import('./pages/HgabRedFlags'));
const HgabReview = lazy(() => import('./pages/HgabReview'));
const Bicam = lazy(() => import('./pages/Bicam'));
const BicamEditor = lazy(() => import('./pages/BicamEditor'));
const BicamReport = lazy(() => import('./pages/BicamReport'));
const BicamOverview = lazy(() => import('./pages/BicamOverview'));
const BicamFap = lazy(() => import('./pages/BicamFap'));
const BicamDouble = lazy(() => import('./pages/BicamDouble'));
const BicamInsertions = lazy(() => import('./pages/BicamInsertions'));
const BicamAbout = lazy(() => import('./pages/BicamAbout'));
const BicamProgram = lazy(() => import('./pages/BicamProgram'));
const BicamLeaderboard = lazy(() => import('./pages/BicamLeaderboard'));
const BicamDistricts = lazy(() => import('./pages/BicamDistricts'));
const BicamDistrict = lazy(() => import('./pages/BicamDistrict'));
const HgabReviewReport = lazy(() => import('./pages/HgabReviewReport'));
const HgabReviewHowto = lazy(() => import('./pages/HgabReviewHowto'));
const HgabFap = lazy(() => import('./pages/HgabFap'));
const HgabPartyData = lazy(() => import('./pages/HgabPartyData'));
const Schools = lazy(() => import('./pages/Schools'));
const SchoolsList = lazy(() => import('./pages/SchoolsList'));
const SchoolsShortage = lazy(() => import('./pages/SchoolsShortage'));
const SchoolsAbout = lazy(() => import('./pages/SchoolsAbout'));
const SchoolsOverview = lazy(() => import('./pages/SchoolsOverview'));
const SchoolsProposed2027 = lazy(() => import('./pages/SchoolsProposed2027'));
const SchoolPage = lazy(() => import('./pages/School'));

/**
 * Lazy-chunk fallback. Chunks are a few KB and cached after first load, so a
 * painted "Loading…" only flickers between routes; blank is calmer.
 */
function PageFallback() {
  return null;
}

/**
 * Keeps document.title in sync during SPA navigation. Cold loads get their
 * title from the Worker's edge rewrite (src/worker/seo.ts); data-rich pages
 * (Portal, GaaYear, Nep2027Department) refine it further once their data
 * lands — their effects run after this one, so the specific title wins.
 */
function RouteMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = pageMeta(pathname).title;
  }, [pathname]);
  return null;
}

/**
 * Routes the Worker serves as static files (they are not part of this app).
 * A client-side navigation to one reloads the page from the server; the
 * Worker always answers these paths itself, so this cannot loop.
 */
function ServerPage() {
  useEffect(() => {
    window.location.replace(window.location.pathname + window.location.search + window.location.hash);
  }, []);
  return null;
}

/** A page that moved (lib/moved-pages.ts), followed inside the app: on to its new address, query and fragment kept. */
function MovedPage() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={`${movedTarget(pathname, search) ?? '/'}${hash}`} replace />;
}

/** A short address (lib/short-links.ts) followed inside the app: on to where it points, query kept. */
function ShortLink() {
  const { pathname, search } = useLocation();
  return <Navigate to={shortLinkTarget(pathname, search) ?? '/'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <RouteMeta />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* The landing page: the 2027 budget's story so far (2026-12-10); the NEP's own overview stays at /2027/overview. */}
          <Route path="/" element={<BudgetOverview />} />
          <Route path="/overview" element={<Navigate to="/" replace />} />
          {/* Short addresses (the Worker redirects them too; these catch links inside the app). */}
          {SHORT_PATHS.map((p) => <Route key={p} path={p} element={<ShortLink />} />)}
          <Route path="/review/:id" element={<ShortLink />} />
          <Route path="/gaa" element={<National />} />
          {/* Roads and bridges, FY2015 GAA to the 2027 House bill, and its leaderboards (src/lib/gaa-roads.ts). */}
          {/* The Infrastructure hub (lib/infrastructure.ts): DPWH projects, then the topics below. */}
          <Route path="/infrastructure" element={<Infrastructure />} />
          <Route path="/gaa/roads" element={<GaaRoads />} />
          <Route path="/gaa/roads/leaderboards" element={<GaaRoadsBoards />} />
          {/* Multi-purpose buildings (GAA dropdown): the budget by year, with flood control, BIP, SIPAG, school and health facilities; every line on a map. */}
          <Route path={HISTORY_ROOT} element={<HgabHistory />} />
          <Route path={MPB_MAP_ROOT} element={<HgabMpbYears />} />
          <Route path={MPB_POPULATION_ROOT} element={<HgabMpbPopulation />} />
          <Route path={MPB_DOCS_ROOT} element={<HgabMpbDocuments />} />
          <Route path={MPB_COMPARE_ROOT} element={<HgabMpbCompare key="mpb" />} />
          {/* Flood control in 2025, 2026 and 2027, side by side ("Flood control projects are back"). */}
          <Route path={FLOOD_COMPARE_ROOT} element={<HgabMpbCompare key="flood" topic="flood" />} />
          {/* Per-year exclusive browser: same hierarchy, one fiscal year.
              The splat carries the drill path as entity ids, so every level
              is a shareable URL: /gaa/:year/:group/:bureau/:program/… */}
          <Route path="/gaa/:year/*" element={<GaaYear />} />
          <Route path="/methodology" element={<Methodology />} />
          <Route path="/learn" element={<Learn />} />
          <Route path="/glossary" element={<Glossary />} />
          <Route path="/citizen-reports" element={<CitizenReports />} />
          {/* Schools directory: map, list, shortages vs 2026 classrooms, one page per school with field reports (lib/schools.ts). */}
          <Route path={SCHOOLS_ROOT} element={<Schools />} />
          <Route path={SCHOOLS_LIST} element={<SchoolsList />} />
          <Route path={SCHOOLS_SHORTAGE} element={<SchoolsShortage />} />
          <Route path={SCHOOLS_ABOUT} element={<SchoolsAbout />} />
          <Route path={SCHOOLS_OVERVIEW} element={<SchoolsOverview />} />
          <Route path={SCHOOLS_PROPOSED_2027} element={<SchoolsProposed2027 />} />
          <Route path="/schools/:id" element={<SchoolPage />} />
          <Route path="/indicators" element={<Indicators />} />
          <Route path="/indicators/places/:area" element={<IndicatorPlace />} />
          <Route path="/indicators/budget-by-region" element={<BudgetByRegion />} />
          <Route path="/indicators/:id" element={<IndicatorDetail />} />
          {/* Site-wide: what the figures are and are not, and the terms (src/lib/site-legal.ts). */}
          <Route path="/disclaimer" element={<Disclaimer />} />
          <Route path="/terms-of-service" element={<TermsOfService />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/d/:deptId" element={<Portal />} />
          <Route path="/d/:deptId/overview" element={<Portal />} />
          <Route path="/d/:deptId/by-year" element={<Portal />} />
          <Route path="/d/:deptId/programs" element={<Portal />} />
          <Route path="/d/:deptId/budget-cycle" element={<Portal />} />
          <Route path="/d/:deptId/objects" element={<Portal />} />
          <Route path="/d/:deptId/data" element={<Portal />} />
          <Route path="/d/:deptId/report" element={<Portal />} />
          <Route path="/d/:deptId/methodology" element={<Portal />} />
          {/* FY2027 National Expenditure Program microsite */}
          <Route path="/2027/overview" element={<Nep2027Story />} />
          <Route path="/2027" element={<Navigate to="/2027/overview" replace />} />
          <Route path="/2027/browse" element={<Nep2027Browse />} />
          <Route path="/2027/search" element={<Nep2027Explore />} />
          {/* Former name of the search page; keep links working. */}
          <Route path="/2027/explore" element={<Navigate to="/2027/search" replace />} />
          <Route path="/2027/methodology" element={<Nep2027Methodology />} />
          <Route path="/2027/d/:deptId" element={<Nep2027Department />} />
          {/* Budget Briefing/Hearings (Committee on Appropriations) */}
          <Route path="/hearings" element={<Hearings />} />
          <Route path="/hearings/:videoId" element={<HearingDetail />} />
          {/* FY2027 House General Appropriations Bill (HB 10858) vs the NEP.
              The static pages and the Districts lens are declared before
              `:dataset` so they can never be mistaken for a dataset key. */}
          <Route path="/hgab" element={<Navigate to="/hgab/2027" replace />} />
          {/* The section lands on the overview. The story-style Explainer
              (pages/HgabIntro.tsx) is hidden for now; /intro goes to the overview. */}
          <Route path="/hgab/2027" element={<Navigate to="/hgab/2027/overview" replace />} />
          <Route path="/hgab/2027/intro" element={<Navigate to="/hgab/2027/overview" replace />} />
          <Route path="/hgab/2027/overview" element={<HgabOverview />} />
          <Route path="/hgab/2027/sources" element={<HgabSources />} />
          <Route path="/hgab/2027/methodology" element={<HgabMethodology />} />
          <Route path="/hgab/2027/districts" element={<HgabDistricts />} />
          <Route path="/hgab/2027/districts/:id" element={<HgabDistrict />} />
          {/* Each district's representative and party (May 2025), and the DPWH budget by party; under the Districts menu. */}
          <Route path="/hgab/2027/parties" element={<HgabParties />} />
          {/* How we read each district's party, 16th to 20th Congress: every seat and its source. */}
          <Route path={PARTY_DATA_ROOT} element={<HgabPartyData />} />
          <Route path="/hgab/2027/parties/:party" element={<HgabParty />} />
          {/* Leaderboards: the gallery, and one board with its share image. */}
          <Route path="/hgab/2027/leaderboard" element={<HgabLeaderboard />} />
          <Route path="/hgab/2027/leaderboard/:board" element={<HgabLeaderboard />} />
          {/* Write to your representative: the district picker, and one district's letter. */}
          <Route path="/hgab/2027/letter" element={<HgabLetters />} />
          <Route path="/hgab/2027/letter/:slug" element={<HgabLetter />} />
          {/* Pages that moved to the GAA (lib/moved-pages.ts; the Worker redirects them too). */}
          {Object.keys(MOVED_PAGES).map((p) => <Route key={p} path={p} element={<MovedPage />} />)}
          <Route path="/hgab/2027/contractors" element={<HgabContractors />} />
          <Route path="/hgab/2027/contractors/:key" element={<HgabContractors />} />
          {/* ₱1 trillion in red flags: the People's Budget Coalition's red-flag basket, the campaign poster's page. */}
          <Route path={RED_FLAGS_ROOT} element={<HgabRedFlags />} />
          <Route path={FAP_ROOT} element={<HgabFap />} />
          {/* The project reviewer: its own full-height layout (src/lib/hgab-review.ts). */}
          <Route path={REVIEW_ROOT} element={<HgabReview />} />
          {/* The team's report, one page each: hidden (no menu, not in the sitemap, noindex). */}
          <Route path={`${REPORT_ROOT}/*`} element={<HgabReviewReport />} />
          {/* Bicam: the public view ("Bicam" in the menu; "Live Bicam" until the conference ended), and the encoders' own
              address (Clerk sign-in, no site header, noindex). */}
          <Route path="/bicam" element={<Navigate to="/bicam/2027/overview" replace />} />
          <Route path="/bicam/2027/editor/*" element={<BicamEditor />} />
          {/* The executive report on the committee report: hidden (no menu, not in the sitemap, noindex), as the Senate's. */}
          <Route path="/bicam/2027/report/*" element={<BicamReport />} />
          {/* The section's pages beside the Browser (BicamBits.tsx's sub-nav), before the Browser's catch-all. */}
          <Route path="/bicam/2027/overview" element={<BicamOverview />} />
          <Route path="/bicam/2027/foreign-assisted" element={<BicamFap />} />
          <Route path="/bicam/2027/insertions" element={<BicamInsertions />} />
          <Route path="/bicam/2027/double-appropriations" element={<BicamDouble />} />
          <Route path="/bicam/2027/leaderboard" element={<BicamLeaderboard />} />
          <Route path="/bicam/2027/leaderboard/:board" element={<BicamLeaderboard />} />
          <Route path="/bicam/2027/districts" element={<BicamDistricts />} />
          <Route path="/bicam/2027/districts/:id" element={<BicamDistrict />} />
          {/* The four project lists, one page each (Overview, Projects), as the Senate's; not `:program`, which would
              take the Browser's own pages (/approved, /changes). */}
          <Route path="/bicam/2027/dpwh" element={<BicamProgram k="dpwh" />} />
          <Route path="/bicam/2027/fmr" element={<BicamProgram k="fmr" />} />
          <Route path="/bicam/2027/hfep" element={<BicamProgram k="hfep" />} />
          <Route path="/bicam/2027/nia" element={<BicamProgram k="nia" />} />
          <Route path="/bicam/2027/sources" element={<BicamAbout which="sources" />} />
          <Route path="/bicam/2027/methodology" element={<BicamAbout which="methodology" />} />
          <Route path="/bicam/2027/data" element={<BicamAbout which="data" />} />
          <Route path="/bicam/2027/*" element={<Bicam />} />
          {/* How to review a project, step by step with screenshots; linked from the reviewer. */}
          <Route path={HOWTO_ROOT} element={<HgabReviewHowto />} />
          {/* Every inserted and adjusted project as one list, no site chrome. */}
          {/* A static page published with the data and served by the Worker: load it from the server. */}
          <Route path="/hgab/2027/we-are-not-ignorant" element={<ServerPage />} />
          <Route path="/hgab/2027/explorer" element={<HgabExplorer />} />
          <Route path="/hgab/2027/explorer/:deptId" element={<HgabExplorerDept />} />
          <Route path="/hgab/2027/:dataset" element={<HgabDataset />} />
          <Route path="/hgab/2027/:dataset/p/:id" element={<HgabRecord />} />
          {/* FY2027 Senate committee report on HB 10858 vs the House bill (src/lib/senate.ts). Static pages are
              declared before `:dataset`. */}
          <Route path="/senate" element={<Navigate to="/senate/2027/overview" replace />} />
          <Route path="/senate/2027" element={<Navigate to="/senate/2027/overview" replace />} />
          <Route path="/senate/2027/overview" element={<SenateOverview />} />
          <Route path="/senate/2027/explorer" element={<SenateExplorer />} />
          <Route path="/senate/2027/explorer/:deptId" element={<SenateExplorerDept />} />
          {/* Pages that are one Senate version's: /<section>/<version slug>/...; without a version they open the newest,
              and addresses from before versions (a board, a district, a report page) the committee report
              (useSenateVersion, src/lib/senate-versions.ts). */}
          <Route path="/senate/2027/foreign-assisted" element={<SenateFap />} />
          <Route path="/senate/2027/red-flags" element={<SenateRedFlags />} />
          <Route path="/senate/2027/double-appropriations" element={<SenateDouble />} />
          <Route path="/senate/2027/provisions" element={<SenateProvisions />} />
          <Route path="/senate/2027/provisions/:version" element={<SenateProvisions />} />
          <Route path="/senate/2027/sources" element={<SenateAbout which="sources" />} />
          <Route path="/senate/2027/methodology" element={<SenateAbout which="methodology" />} />
          <Route path="/senate/2027/data" element={<SenateData />} />
          <Route path="/senate/2027/data/:version" element={<SenateData />} />
          <Route path="/senate/2027/leaderboard" element={<SenateLeaderboard />} />
          <Route path="/senate/2027/leaderboard/:version" element={<SenateLeaderboard />} />
          <Route path="/senate/2027/leaderboard/:version/:board" element={<SenateLeaderboard />} />
          <Route path="/senate/2027/districts" element={<SenateDistricts />} />
          <Route path="/senate/2027/districts/:version" element={<SenateDistricts />} />
          <Route path="/senate/2027/districts/:version/:id" element={<SenateDistrict />} />
          {/* Unlinked for now: no menu, not in the sitemap, noindex (seo.ts). */}
          <Route path="/senate/2027/report/*" element={<SenateReport />} />
          <Route path="/senate/2027/:dataset" element={<SenateProgram />} />
          <Route path="/senate/2027/:dataset/p/:id" element={<SenateRecord />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      {/* The first-visit agreement: after the page, so its bar on the legal pages settles below the footer. */}
      <TermsGate />
    </BrowserRouter>
  );
}
