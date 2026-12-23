/**
 * Where the FY2027 budget is in the budget cycle: NEP → House hearings → House bill → Senate → bicameral → ratification
 * → the President's signature → GAA.
 * One list for the House bill section's timeline (HgabStageStrip) and the notice on the NEP overview's hero
 * (Nep2027Story), so both always show the same stage. Stages that happened carry their month; later ones say what
 * comes next, never an invented date.
 *
 * When the budget moves on, move `current` here, then rewrite the notices that name the current stage: the NEP
 * overview's hero (Nep2027Story.tsx, StageNotice) and the landing page's (BudgetOverview.tsx, StageNotice), and the
 * notes that say where the bicam report is (BicamBits.tsx BicamNotice, BicamOverview.tsx, BicamApp.tsx, the Worker's
 * bicam notice). The House bill section's timeline (.hgab-timeline-track in hgab.css) has a column per stage.
 */

export type StageState = 'done' | 'current' | 'future';

export interface BudgetStage {
  name: string;
  /** For the compact timeline on the NEP overview's hero notice. */
  short: string;
  when: string;
  meta: string;
  /** The site's page for this stage, if it has one. */
  to?: string;
  state: StageState;
}

export const BUDGET_2027_STAGES: readonly BudgetStage[] = [
  { name: 'NEP', short: 'NEP', when: 'Aug 2026', meta: 'Submitted by the President to Congress', to: '/2027', state: 'done' },
  { name: 'House hearings', short: 'Hearings', when: 'Aug–Sep 2026', meta: 'Agencies answer questions on their budgets', to: '/hearings', state: 'done' },
  { name: 'House bill', short: 'House bill', when: 'Approved', meta: 'HB 10858, approved on 3rd reading', to: '/hgab/2027/overview', state: 'done' },
  { name: 'Senate', short: 'Senate', when: 'Approved', meta: 'Committee report (Nov 2026), second reading, approved on 3rd reading (Dec 2026)', to: '/senate/2027/overview', state: 'done' },
  { name: 'Bicameral', short: 'Bicameral', when: 'Done', meta: 'Both chambers settled one text from the House bill and the Senate’s (Dec 2026)', to: '/bicam/2027/overview', state: 'done' },
  // Jason, 2026-12-15: the bicam is done; we wait for its committee report, which both chambers then ratify. The report
  // came out 2026-12-23 and both chambers ratified it the same day (Jason: "it has been ratified just today").
  { name: 'Ratification', short: 'Ratification', when: 'Dec 23, 2026', meta: 'The House and the Senate ratified the bicameral conference committee report', state: 'done' },
  // With the President, who signs it into law and may veto items; move `current` to the GAA once it is signed.
  { name: 'Signing', short: 'Signing', when: 'Now', meta: 'The President signs the ratified bill into law and may veto items', state: 'current' },
  { name: 'Enacted budget (GAA)', short: 'GAA', when: 'Last', meta: 'Signed into law; FY2020–2026 so far', to: '/gaa', state: 'future' },
];
