/**
 * The bicam stage's data for the team's report (src/components/HgabReportBicam.tsx): the House bill stage's snapshot
 * (HOUSE_SNAPSHOT_DIR, as published on 2026-12-06), documents/bicam-update.json, and the Documents page's stage.
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HGAB_BASE, cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { REVIEW_INDEX_PATH, detailShardPath, type ReviewDetailShard, type ReviewIndex } from './hgab-documents';
import { decodeIndex, type ReviewProject } from './hgab-review';
import { BICAM_UPDATE_PATH, HOUSE_SNAPSHOT_DATE, HOUSE_SNAPSHOT_DIR, type BicamUpdate } from './hgab-house-portal';
import { DOC_STAGES, bicamVersion, filesBySource, n, type DocStage } from './hgab-review-report';
import { longDate } from './page-changes';
import { useReport } from './hgab-report-data';

export const snapUrl = (file: string) => dataUrl(`${HGAB_BASE}/${HOUSE_SNAPSHOT_DIR}/${file}`);
const loadSnapshotIndex = () => cached('review-index-house-snapshot', () => getJson<ReviewIndex>(snapUrl(REVIEW_INDEX_PATH.replace(/^documents\//, '')), 'Failed to load the House bill stage'));
const loadBicamUpdate = () => cached('bicam-update', () => getJson<BicamUpdate>(dataUrl(`${HGAB_BASE}/${BICAM_UPDATE_PATH}`), 'Failed to load the bicam update'));
export const loadSnapshotShard = (seq: number) => {
  const path = detailShardPath(seq).replace(/^documents\//, '');
  return cached(`review-detail-house-snapshot:${path}`, () => getJson<ReviewDetailShard>(snapUrl(path), 'Failed to load the House bill stage’s documents'));
};
export const snapDate = longDate(HOUSE_SNAPSHOT_DATE);

/** The House bill stage, decoded like review.json (loaded only when `on`). */
export function useHouseSnapshot(on = true): { projects: ReviewProject[] | null; error: string | null } {
  const [s, setS] = useState<{ projects: ReviewProject[] | null; error: string | null }>({ projects: null, error: null });
  useEffect(() => {
    if (!on) return;
    let live = true;
    loadSnapshotIndex().then((ix) => { if (live) setS({ projects: decodeIndex(ix), error: null }); })
      .catch((e: unknown) => { if (live) setS({ projects: null, error: e instanceof Error ? e.message : String(e) }); });
    return () => { live = false; };
  }, [on]);
  return s;
}

export function useBicamUpdate(): { u: BicamUpdate | null; error: string | null } {
  const [s, setS] = useState<{ u: BicamUpdate | null; error: string | null }>({ u: null, error: null });
  useEffect(() => {
    let live = true;
    loadBicamUpdate().then((u) => { if (live) setS({ u, error: null }); })
      .catch((e: unknown) => { if (live) setS({ u: null, error: e instanceof Error ? e.message : String(e) }); });
    return () => { live = false; };
  }, []);
  return s;
}

/**
 * A page's stage: `?stage=` (the bicam version unless the project list predates the bicam stage). The Documents page
 * offers the House bill stage's snapshot too; the overview and By region (`snapshot: false`, 2026-12-29) don't: their
 * final statuses are today's.
 */
export function useDocStage({ snapshot = true }: { snapshot?: boolean } = {}): { stage: DocStage; projects: ReviewProject[] | null; error: string | null; setStage: (s: DocStage) => void } {
  const { all, index } = useReport();
  const [params, setParams] = useSearchParams();
  const hasBicam = !!index.bicam;
  const raw = params.get('stage');
  const ok = (DOC_STAGES as readonly string[]).includes(raw ?? '') && (hasBicam || raw !== 'bicam') && (snapshot || raw !== 'snapshot');
  const stage: DocStage = ok ? raw as DocStage : hasBicam ? 'bicam' : 'house';
  const snap = useHouseSnapshot(stage === 'snapshot');
  const projects = useMemo(() => (stage === 'bicam' ? bicamVersion(all) : stage === 'house' ? [...all] : snap.projects), [stage, all, snap.projects]);
  const setStage = (s: DocStage) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (s === (hasBicam ? 'bicam' : 'house')) next.delete('stage'); else next.set('stage', s);
    return next;
  }, { replace: true });
  return { stage, projects, error: stage === 'snapshot' ? snap.error : null, setStage };
}

/** The "Documents found" card's note: files by where they come from. */
export function filesNote(ps: readonly ReviewProject[]): string {
  const f = filesBySource(ps);
  return [
    `${n(f.copies)} Senate copies`, f.portal ? `${n(f.portal)} House portal` : '', f.late ? `${n(f.late)} DPWH amendment (came late)` : '', `${n(f.nep)} NEP (DPWH Transparency)`,
  ].filter(Boolean).join(' · ');
}

