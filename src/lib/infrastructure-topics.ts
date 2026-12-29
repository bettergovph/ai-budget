/**
 * The Infrastructure section's menu (components/InfraBits.tsx) and hub (pages/Infrastructure.tsx): its topics and
 * the links to the DPWH project lists of each 2027 stage. The section's addresses are in ./infrastructure.ts, which
 * the masthead reads on every page; this file pulls in the topics' modules, so only the section's pages load it.
 */
import { ROADS_BOARDS_ROOT, ROADS_ROOT } from './gaa-roads';
import { HISTORY_ROOT, HISTORY_TITLE } from './hgab-history';
import { MPB_MAP_ROOT } from './hgab-mpb-years';
import { FLOOD_COMPARE_ROOT, MPB_COMPARE_ROOT } from './mpb-compare';
import { MPB_POPULATION_ROOT } from './mpb-population';
import { MPB_DOCS_ROOT } from './mpb-documents';
import { datasetPath } from './hgab';
import { SENATE_DOC, senateProgramPath } from './senate';
import { bicamProgramPath } from './bicam-programs';
import { SCHOOLS_ABOUT, SCHOOLS_LIST, SCHOOLS_OVERVIEW, SCHOOLS_PROPOSED_2027, SCHOOLS_ROOT, SCHOOLS_SHORTAGE } from './schools';

/** The NEP's DPWH department (UACS 18): its line items, the NEP's project-level list. */
const NEP_DPWH_LINES = '/2027/search?dept=18';

/**
 * DPWH projects in each stage of the 2027 budget, newest first. The newest stage is the main list to browse (`main`):
 * the bicam report's since 2026-12-27 (Jason: "The DPWH projects dropdown need to link the latest bicam path as well"),
 * the Senate's before. Its project list also shows each project's Senate, House bill and NEP amounts.
 */
export const DPWH_PROJECT_LINKS: ReadonlyArray<{
  key: string; label: string; short: string; to: string; main?: boolean; note: string;
  /** The hub's main card's title (pages/Infrastructure.tsx). */
  title?: string;
}> = [
  {
    key: 'bicam', label: 'Bicam report', short: 'Bicam', to: bicamProgramPath('dpwh', 'projects'), main: true,
    title: 'Browse the DPWH projects in the bicam report',
    note: 'The latest stage, ratified by both chambers. Every DPWH project with its bicam, Senate, House bill and NEP amounts, and what the bicam changed.',
  },
  {
    key: 'senate', label: SENATE_DOC.label, short: 'Senate', to: senateProgramPath('dpwh', 'projects'),
    note: 'Every DPWH project with its Senate, House bill and NEP amounts, and what the Senate changed.',
  },
  {
    key: 'house', label: 'House bill', short: 'House', to: datasetPath('dpwh', 'projects'),
    note: 'House Bill 10858 against the NEP: insertions, deletions and amount changes, with the page behind each amount.',
  },
  {
    key: 'nep', label: 'NEP', short: 'NEP', to: NEP_DPWH_LINES,
    note: 'The National Expenditure Program as submitted: every DPWH line item.',
  },
];


/**
 * The Infrastructure topics: a dropdown of their pages, or a plain tab when a topic has one. Multi-purpose buildings
 * and flood control came from the House bill nav on 2026-11-23 (Jason: "Next is we move the MPBs as well, Flood Control
 * there as well"), with the House menu's labels; their old addresses redirect (lib/moved-pages.ts). The DPWH project
 * lists stay in their stage's section; the menu links to them, the newest stage's (the bicam's) first and marked as the main list.
 */
export const INFRA_TOPICS: ReadonlyArray<{
  key: string; label: string; items: ReadonlyArray<{ key: string; label: string; to: string; badge?: string }>;
  /** Every page under this address belongs to the topic (a school's own page, say), not only the listed ones. */
  prefix?: string;
}> = [
  {
    key: 'dpwh',
    label: 'DPWH projects',
    items: DPWH_PROJECT_LINKS.map((l) => ({ key: l.key, label: l.label, to: l.to, badge: l.main ? 'Main list' : undefined })),
  },
  {
    key: 'roads',
    label: 'Roads and bridges',
    items: [
      { key: 'overview', label: 'Overview', to: ROADS_ROOT },
      { key: 'leaderboards', label: 'Leaderboards', to: ROADS_BOARDS_ROOT },
    ],
  },
  {
    key: 'multi-purpose',
    label: HISTORY_TITLE,
    items: [
      { key: 'history', label: 'Budget by year', to: HISTORY_ROOT },
      { key: 'map', label: 'Map of every line', to: MPB_MAP_ROOT },
      { key: 'compare', label: 'NEP, House bill, Senate and bicam', to: MPB_COMPARE_ROOT },
      { key: 'per-person', label: 'Per person', to: MPB_POPULATION_ROOT },
      { key: 'documents', label: 'What the documents say', to: MPB_DOCS_ROOT },
    ],
  },
  { key: 'flood-control', label: 'Flood control', items: [{ key: 'flood-control', label: 'Flood control', to: FLOOD_COMPARE_ROOT }] },
  // Jason (2026-11-24): "The schools should be in the GAA 2000-2026 sub link for now."; under Infrastructure since 2026-12-01.
  {
    key: 'schools',
    label: 'Schools',
    prefix: SCHOOLS_ROOT,
    items: [
      { key: 'overview', label: 'Overview', to: SCHOOLS_OVERVIEW },
      { key: 'map', label: 'Map', to: SCHOOLS_ROOT },
      { key: 'list', label: 'List', to: SCHOOLS_LIST },
      { key: 'shortage', label: 'Shortages vs classrooms', to: SCHOOLS_SHORTAGE },
      { key: '2027', label: '2027 LGU proposal', to: SCHOOLS_PROPOSED_2027 },
      { key: 'about', label: 'About the data', to: SCHOOLS_ABOUT },
    ],
  },
];

