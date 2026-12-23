/**
 * Where the FY2027 budget is in the budget cycle: NEP → House hearings → House bill → Senate → bicameral → ratification
 * → GAA.
 * One list for the House bill section's timeline (HgabStageStrip) and the notice on the NEP overview's hero
 * (Nep2027Story), so both always show the same stage. Stages that happened carry their month; later ones say what
 * comes next, never an invented date.
 *
 * When the budget moves on, move `current` here, then rewrite the notices that name the current stage: the NEP
 * overview's hero (Nep2027Story.tsx, StageNotice), the landing page's (BudgetOverview.tsx, StageNotice) and the Bicam
 * page's (BicamApp.tsx, Ongoing).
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
  // came out 2026-12-23; Ratification stays current until both chambers have ratified it.
  { name: 'Ratification', short: 'Ratification', when: 'Waiting', meta: 'The bicameral conference committee report is out (Dec 2026); both chambers ratify it', state: 'current' },
  { name: 'Enacted budget (GAA)', short: 'GAA', when: 'Last', meta: 'Signed into law; FY2020–2026 so far', to: '/gaa', state: 'future' },
];
