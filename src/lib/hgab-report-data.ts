/**
 * What every page of the team's report shares (src/pages/HgabReviewReport.tsx): the project list (review.json), the
 * members' reviews from the Worker, and each project's place in the report. The shell loads them once; the pages read
 * them with useReport().
 */
import { createContext, useContext } from 'react';
import type { ReviewIndex } from './hgab-documents';
import type { ScicomIndex } from './hgab-scicom';
import type { ReviewProject } from './hgab-review';
import type { ProjectGroup, ReportProject, ReportSummary } from './hgab-review-report';

/** SCICOM's flags (documents/scicom.json), for this report only: null while loading or if it failed. */
export interface ScicomLoad { s: ScicomIndex | null; error: string | null }

/** The members' reviews, light (the Worker's summary): statuses and answers; each project's page loads its own in full. */
export type ReviewsLoad = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; res: ReportSummary };

export interface ReportData {
  /** The project list, with SCICOM's flags added once scicom.json loads (withScicom). */
  index: ReviewIndex;
  scicom: ScicomLoad;
  all: ReviewProject[];
  byId: ReadonlyMap<string, ReviewProject>;
  /** The members' reviews; while they load or if they fail, the report shows the automatic review only. */
  reviews: ReviewsLoad;
  reload: () => void;
  /** Projects members reviewed, and those only the automatic review marked (reportProjects with the automatic ones). */
  rows: ReportProject[];
  rowById: ReadonlyMap<string, ReportProject>;
  names: ReadonlyMap<string, string>;
  groupOf: (hgabId: string) => ProjectGroup;
}

export const ReportDataContext = createContext<ReportData | null>(null);
export function useReport(): ReportData {
  const v = useContext(ReportDataContext);
  if (!v) throw new Error('useReport outside the report');
  return v;
}
