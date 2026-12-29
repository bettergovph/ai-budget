/**
 * The bicam stage in the team's report (Jason, 2026-12-28: "update this /review/report/documents with the numbers from
 * the bicam. We also need to have a snapshot so we can see what was changed and fixed"): the House bill stage as
 * published on 2026-12-06 (the snapshot, HOUSE_SNAPSHOT_DIR), what the House transparency portal's files changed and
 * fixed (documents/bicam-update.json), the automatic red flag before and after, and the Documents page's stage switch.
 * Data: src/lib/hgab-report-bicam.ts.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HGAB_BASE } from '../lib/hgab';
import { dataUrl } from '../lib/data-url';
import { NAMED_TYPES, type DetailFile } from '../lib/hgab-documents';
import { NAMED_SHORT, docCount, pesoFull, pesoShort, type ReviewProject } from '../lib/hgab-review';
import { BICAM_CHANGES, BICAM_CHANGE_LABEL, BICAM_CHANGE_NOTE, BICAM_UPDATE_PATH, OUT_OF_BICAM, PORTAL_SOURCE } from '../lib/hgab-house-portal';
import {
  DOC_LEVEL_LABEL, DOC_STAGES, DOC_STAGE_LABEL, docTally, filesBySource, inBicam, n, projectPath, reportPath, sumAmount, type DocStage, type DocTally,
} from '../lib/hgab-review-report';
import { loadSnapshotShard, snapDate, snapUrl, useBicamUpdate, useHouseSnapshot } from '../lib/hgab-report-bicam';
import { BICAM_RATIFIED, BICAM_REPORT_ROOT, BICAM_ROOT, MOVE_LABEL, type BicamMove } from '../lib/bicam';
import { longDate } from '../lib/page-changes';
import { useReport } from '../lib/hgab-report-data';
import { PageHead } from './HgabReportParts';

/** What each stage counts, under the switch. */
export function StageSwitch({ stage, setStage, only = DOC_STAGES }: { stage: DocStage; setStage: (s: DocStage) => void; only?: readonly DocStage[] }) {
  const { all, index } = useReport();
  const kept = useMemo(() => all.filter(inBicam), [all]);
  const { u } = useBicamUpdate();
  const stages = only.filter((s) => s !== 'bicam' || index.bicam);
  return (
    <div className="rr-stage">
      <div className="rr-switch" role="group" aria-label="Which projects">
        <span className="rr-filters-l">Projects</span>
        {stages.map((s) => (
          <button key={s} type="button" className={`rr-chip${stage === s ? ' is-on' : ''}`} aria-pressed={stage === s} onClick={() => setStage(s)}>{DOC_STAGE_LABEL[s]}</button>
        ))}
      </div>
      <p className="rr-note">
        {stage === 'bicam' && <>
          The House bill’s DPWH projects that the bicam kept: {n(kept.length)} of {n(all.length)} (the bicam report removed {n(all.length - kept.length)}). Today’s documents, with the
          House transparency portal’s ({longDate(PORTAL_SOURCE.received)}); budgets are the bicam’s amounts.
          {u && u.extra_lines.lines > 0 && <> The bicam also has {n(u.extra_lines.lines)} DPWH lines ({pesoShort(u.extra_lines.amount_php)}) that aren’t House bill projects, so neither the document
            check nor members’ reviews covered them: <Link to={`${reportPath('bicam')}#extra`}>see the Bicam update</Link>.</>}
        </>}
        {stage === 'house' && <>Every DPWH line of the House bill ({n(all.length)}), with today’s documents, the House transparency portal’s included; budgets are the House bill’s.</>}
        {stage === 'snapshot' && <>
          Every DPWH line of the House bill as the project list stood on {snapDate}, before the House transparency portal’s files (the snapshot). Links open today’s
          project list, so they’re off here. <Link to={reportPath('bicam')}>What changed since</Link>.
        </>}
      </p>
    </div>
  );
}

// --- The automatic red flag at the House stage and now ----------------------------------------------------------------

/** The automatic red flag before the House portal's files and now, for the whole House bill and the bicam version. */
export function AutoStageCompare() {
  const { all, index } = useReport();
  const t = useMemo(() => {
    const kept = all.filter(inBicam);
    const bicamAmt = (p: ReviewProject) => p.bicam?.bicamPhp ?? 0;
    const side = (ps: ReviewProject[], amt: (p: ReviewProject) => number) => {
      const before = ps.filter((p) => p.bicam?.before.auto), now = ps.filter((p) => p.auto);
      return { projects: ps.length, before: before.length, beforeAmt: before.reduce((s, p) => s + amt(p), 0), now: now.length, nowAmt: now.reduce((s, p) => s + amt(p), 0) };
    };
    const c = (k: string) => all.filter((p) => p.bicam?.change === k).length;
    return { house: side(all, (p) => p.amount), bicam: side(kept, bicamAmt), cleared: c('cleared'), flagged: c('flagged'), still: c('still_flagged') };
  }, [all]);
  if (!index.bicam) return null;
  const projects = reportPath('projects');
  return (
    <section className="rr-sec">
      <h3 className="rr-h3 is-first">House bill stage and now</h3>
      <p className="rr-note">
        On {longDate(PORTAL_SOURCE.received)} we added the House transparency portal’s files. Projects whose only documents are there no longer meet the rule.
      </p>
      <div className="rr-table-wrap">
        <table className="rr-table rr-narrow">
          <thead>
            <tr><th scope="col">Projects marked</th><th scope="col" className="num">House bill stage, {snapDate}</th><th scope="col" className="num">Now</th><th scope="col" className="num">Change</th></tr>
          </thead>
          <tbody>
            {([['Whole House bill', t.house, 'House bill amounts'], ['Bicam version', t.bicam, 'bicam amounts']] as const).map(([label, s, amt]) => (
              <tr key={label}>
                <th scope="row">{label} <small className="rr-muted">of {n(s.projects)} · {amt}</small></th>
                <td className="num">{n(s.before)} <span className="rr-amt">{pesoShort(s.beforeAmt)}</span></td>
                <td className="num">{n(s.now)} <span className="rr-amt">{pesoShort(s.nowAmt)}</span></td>
                <td className="num"><span className="rr-delta is-good">−{n(s.before - s.now)}</span> <span className="rr-amt">−{pesoShort(s.beforeAmt - s.nowAmt)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="rr-note">
        <Link to={`${projects}?bc=cleared`}>{n(t.cleared)} cleared</Link> (the House portal lists documents for them), <Link to={`${projects}?bc=still_flagged`}>{n(t.still)} still marked</Link>
        {t.flagged > 0 && <>, and <Link to={`${projects}?bc=flagged`}>{n(t.flagged)} newly marked</Link> (a Senate folder tied to them belongs to another project, by the portal’s listing)</>}.
        {' '}<Link to={reportPath('bicam')}>What the House portal changed and fixed</Link>.
      </p>
    </section>
  );
}

// --- The Bicam update page ----------------------------------------------------------------------------------------------

/** House bill stage vs now, side by side, for a set of measures. */
const MEASURES: { label: string; v: (t: DocTally, auto: number) => number; to?: string; fewerIsBetter?: boolean }[] = [
  { label: 'Documents (files)', v: (t) => t.files },
  { label: 'Projects with a file', v: (t) => t.withFile },
  { label: `Projects with ${DOC_LEVEL_LABEL.complete.toLowerCase()}`, v: (t) => t.levels.complete, to: 'docs=complete' },
  { label: 'Projects with fewer key documents', v: (t) => t.levels.partial, to: 'docs=partial', fewerIsBetter: true },
  { label: 'Projects with no document found', v: (t) => t.levels.none, to: 'docs=none', fewerIsBetter: true },
  { label: 'Automatic red flag', v: (_, auto) => auto, fewerIsBetter: true },
  ...NAMED_TYPES.map((type, i) => ({ label: `With the ${type === 'POW' ? 'program of work (POW)' : type === 'BP 202' ? 'BP 202' : type.toLowerCase()}`, v: (t: DocTally) => t.byType[i] })),
];

export function BicamUpdatePage() {
  const { all, byId, index } = useReport();
  const snap = useHouseSnapshot();
  const { u, error } = useBicamUpdate();
  const [showTied, setShowTied] = useState(false);
  const cmp = useMemo(() => {
    if (!snap.projects) return null;
    const keptIds = new Set(all.filter(inBicam).map((p) => p.hgabId));
    const bicamAmt = new Map(all.map((p) => [p.hgabId, p.bicam?.bicamPhp ?? 0]));
    const asBicam = (ps: readonly ReviewProject[]) => ps.filter((p) => keptIds.has(p.hgabId)).map((p) => ({ ...p, amount: bicamAmt.get(p.hgabId) ?? 0 }));
    const autos = (ps: readonly ReviewProject[]) => ps.filter((p) => p.auto).length;
    const now = all, then = snap.projects, nowB = asBicam(all), thenB = asBicam(snap.projects);
    return {
      house: { then: docTally(then), now: docTally(now), thenAuto: autos(then), nowAuto: autos(now), thenFiles: filesBySource(then), nowFiles: filesBySource(now) },
      bicam: { then: docTally(thenB), now: docTally(nowB), thenAuto: autos(thenB), nowAuto: autos(nowB) },
    };
  }, [all, snap.projects]);
  const changes = useMemo(() => BICAM_CHANGES.map((c) => {
    const ps = all.filter((p) => p.bicam?.change === c);
    const kept = ps.filter(inBicam);
    return { c, projects: ps.length, amount: sumAmount(ps), kept: kept.length };
  }).filter((x) => x.projects > 0), [all]);
  const removed = useMemo(() => all.filter((p) => OUT_OF_BICAM.has(p.bicam?.move ?? '')), [all]);
  const projects = reportPath('projects');
  const B = index.bicam;
  const who = (h: string) => {
    const p = byId.get(h);
    return p ? <><Link to={projectPath(h)}>{p.title}</Link> <small className="rr-muted">{h} · {p.region}</small></> : <span>{h}</span>;
  };
  // Green where the change is for the better (more documents, fewer red flags), red where it's for the worse.
  const delta = (a: number, b: number, fewerIsBetter = false) => (b === a ? <span className="rr-muted">—</span>
    : <span className={`rr-delta ${(b < a) === fewerIsBetter ? 'is-good' : 'is-bad'}`}>{b > a ? '+' : '−'}{n(Math.abs(b - a))}</span>);
  return (
    <>
      <PageHead title="Bicam update">
        <p>
          On {longDate(PORTAL_SOURCE.received)}, after both chambers ratified the bicam report ({longDate(BICAM_RATIFIED)}), we added the House transparency portal’s index of its files
          for the House bill’s DPWH projects: Congress’s copies, redacted by Congress. This page compares the project list with a snapshot of the House bill stage, as published on{' '}
          {snapDate}, and lists what the portal’s listing fixed.
        </p>
        <p>What the bicam report changed across the budget, DPWH included, is in <Link to={BICAM_REPORT_ROOT}>our Bicam report</Link>.</p>
      </PageHead>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">House bill stage and now</h3>
        {snap.error && <p className="rr-error">{snap.error}</p>}
        {!cmp ? !snap.error && <p className="rr-muted" role="status">Loading the House bill stage…</p> : (
          <>
            <div className="rr-table-wrap">
              <table className="rr-table rr-split">
                <thead>
                  <tr>
                    <th scope="col" rowSpan={2}><span className="rr-sr">Measure</span></th>
                    <th scope="colgroup" colSpan={3} className="num">Whole House bill <small className="rr-muted">{n(all.length)} projects</small></th>
                    <th scope="colgroup" colSpan={3} className="num">Bicam version <small className="rr-muted">{n(cmp.bicam.now.projects)} projects</small></th>
                  </tr>
                  <tr>
                    <th scope="col" className="num">{snapDate}</th><th scope="col" className="num">Now</th><th scope="col" className="num">Change</th>
                    <th scope="col" className="num">{snapDate}</th><th scope="col" className="num">Now</th><th scope="col" className="num">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {MEASURES.map((m) => {
                    const a = m.v(cmp.house.then, cmp.house.thenAuto), b = m.v(cmp.house.now, cmp.house.nowAuto);
                    const c = m.v(cmp.bicam.then, cmp.bicam.thenAuto), d = m.v(cmp.bicam.now, cmp.bicam.nowAuto);
                    return (
                      <tr key={m.label}>
                        <th scope="row">{m.label}</th>
                        <td className="num">{n(a)}</td>
                        <td className="num">{m.to ? <Link to={`${projects}?${m.to}`}>{n(b)}</Link> : n(b)}</td>
                        <td className="num">{delta(a, b, m.fewerIsBetter)}</td>
                        <td className="num">{n(c)}</td>
                        <td className="num">{m.to ? <Link to={`${projects}?${m.to}&bc=in`}>{n(d)}</Link> : n(d)}</td>
                        <td className="num">{delta(c, d, m.fewerIsBetter)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="rr-note">
              Files, whole House bill: {n(cmp.house.thenFiles.total)} on {snapDate} ({n(cmp.house.thenFiles.copies)} Senate copies, {n(cmp.house.thenFiles.late)} amendment
              documents, {n(cmp.house.thenFiles.nep)} on DPWH Transparency); now {n(cmp.house.nowFiles.total)}: {n(cmp.house.nowFiles.copies)} Senate copies
              ({n(cmp.house.nowFiles.copies - cmp.house.thenFiles.copies)} more, in the Senate folders the portal’s listing tied), {n(cmp.house.nowFiles.portal)} from the House
              portal, {n(cmp.house.nowFiles.late)} amendment documents and {n(cmp.house.nowFiles.nep)} on DPWH Transparency.
            </p>
          </>
        )}
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">What changed for each project</h3>
        <p className="rr-note">Each House bill project’s documents now against the House bill stage. The projects list’s <b>Bicam</b> column and filter show the same.</p>
        <div className="rr-table-wrap">
          <table className="rr-table rr-narrow">
            <thead><tr><th scope="col">Change</th><th scope="col" className="num">Projects</th><th scope="col" className="num">In the bicam version</th><th scope="col" className="num">Budget (House bill)</th><th scope="col" className="rr-wide-only">What it means</th></tr></thead>
            <tbody>
              {changes.map((x) => (
                <tr key={x.c}>
                  <th scope="row"><Link to={`${projects}?bc=${x.c}`}><span className={`rr-bicam is-${x.c}`}>{BICAM_CHANGE_LABEL[x.c]}</span></Link></th>
                  <td className="num">{n(x.projects)}</td>
                  <td className="num">{n(x.kept)}</td>
                  <td className="num" title={pesoFull(x.amount)}>{pesoShort(x.amount)}</td>
                  <td className="rr-muted rr-wide-only">{BICAM_CHANGE_NOTE[x.c]}</td>
                </tr>
              ))}
              <tr>
                <th scope="row"><Link to={`${projects}?bc=removed`}>Removed in the bicam</Link></th>
                <td className="num">{n(removed.length)}</td><td className="num">0</td>
                <td className="num" title={pesoFull(sumAmount(removed))}>{pesoShort(sumAmount(removed))}</td>
                <td className="rr-muted rr-wide-only">The bicam report leaves them out (counted above too, by what changed for their documents).</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {error && <section className="rr-sec"><p className="rr-error">{error}</p></section>}
      {u && (
        <>
          <section className="rr-sec">
            <h3 className="rr-h3 is-first">The House portal’s listing</h3>
            <dl className="rr-facts">
              <div><dt>Project folders</dt><dd>{n(u.portal.folders)} with a project code{u.portal.listing_without_code ? ` (and ${n(u.portal.listing_without_code)} listing entries without one)` : ''}</dd></div>
              <div><dt>Files listed</dt><dd>{n(u.portal.files_listed)}{u.portal.files_failed ? ` (the index’s scrape missed ${n(u.portal.files_failed)} more)` : ''}</dd></div>
              <div><dt>Same as our Senate copies</dt><dd>{n(u.portal.same_as_senate_copy)}: same file name in the same project folder; our redacted copy stays</dd></div>
              <div><dt>New files</dt><dd>{n(u.portal.files_added)} on {n(u.portal.rows_with_files)} projects, linked to Congress’s copy</dd></div>
              <div><dt>Tied to a House bill project</dt><dd>{n(u.ties.title_amount)} by title and amount, {n(u.ties.title)} by title, {n(u.ties.senate_tie)} by our earlier Senate tie; {n(u.ties.untied)} not tied</dd></div>
            </dl>
          </section>

          <section className="rr-sec">
            <h3 className="rr-h3 is-first">Fixed: Senate folders on the wrong project <span className="rr-muted">({n(u.moved.length)})</span></h3>
            <p className="rr-note">
              Senate copy folders that research.bettergov.ph’s matching had put on another project. The portal names each folder’s project, so their files moved there.
              The project they left may have lost its documents; the project they joined gained them.
            </p>
            <div className="rr-table-wrap">
              <table className="rr-table">
                <thead><tr><th scope="col">Folder</th><th scope="col">The portal’s title</th><th scope="col" className="num">Files</th><th scope="col">Was on</th><th scope="col">Now on</th></tr></thead>
                <tbody>
                  {u.moved.map((m) => (
                    <tr key={m.code}>
                      <td>{m.code}</td><td>{m.portal_title}</td><td className="num">{n(m.files)}</td><td>{who(m.from)}</td><td>{who(m.to)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rr-sec">
            <h3 className="rr-h3 is-first">Fixed: Senate folders nobody had tied <span className="rr-muted">({n(u.tied.length)})</span></h3>
            <p className="rr-note">Senate copy folders no project had, now on the project the portal names: {n(u.tied.reduce((s, t) => s + t.files, 0))} files.</p>
            {showTied ? (
              <div className="rr-table-wrap">
                <table className="rr-table">
                  <thead><tr><th scope="col">Folder</th><th scope="col">Now on</th><th scope="col" className="num">Files</th></tr></thead>
                  <tbody>{u.tied.map((t) => <tr key={t.code}><td>{t.code}</td><td>{who(t.hgab_id)}</td><td className="num">{n(t.files)}</td></tr>)}</tbody>
                </table>
              </div>
            ) : <p><button type="button" className="rr-btn" onClick={() => setShowTied(true)}>Show the {n(u.tied.length)} folders</button></p>}
          </section>

          {u.kept_by_pow.length > 0 && (
            <section className="rr-sec">
              <h3 className="rr-h3 is-first">Kept: where our reading of the POW stands <span className="rr-muted">({n(u.kept_by_pow.length)})</span></h3>
              <p className="rr-note">Folders we had settled by reading the program of work inside them. The portal labels them with another project; we kept our reading.</p>
              <div className="rr-table-wrap">
                <table className="rr-table">
                  <thead><tr><th scope="col">Folder</th><th scope="col">The portal says</th><th scope="col">The POW says (kept)</th></tr></thead>
                  <tbody>{u.kept_by_pow.map((k) => <tr key={k.code}><td>{k.code}</td><td>{who(k.portal)}</td><td>{who(k.pow)}</td></tr>)}</tbody>
                </table>
              </div>
            </section>
          )}

          {u.untied.length > 0 && (
            <section className="rr-sec">
              <h3 className="rr-h3 is-first">Not tied: portal folders no House bill line matches <span className="rr-muted">({n(u.untied.length)})</span></h3>
              <p className="rr-note">Their title and amount match no DPWH line of the House bill, so their files aren’t on any project.</p>
              <div className="rr-table-wrap">
                <table className="rr-table">
                  <thead><tr><th scope="col">Folder</th><th scope="col">The portal’s title</th><th scope="col">Region</th><th scope="col" className="num">Amount</th><th scope="col" className="num">Files</th></tr></thead>
                  <tbody>{u.untied.map((x) => (
                    <tr key={x.code}><td>{x.code}</td><td title={x.title}>{x.title.split('\n')[0].trim()}</td><td className="rr-nowrap">{x.region ?? ''}</td><td className="num" title={pesoFull(x.amount)}>{pesoShort(x.amount)}</td><td className="num">{n(x.files)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </section>
          )}

          <section className="rr-sec" id="extra">
            <h3 className="rr-h3 is-first">Bicam lines outside the House bill <span className="rr-muted">({n(u.extra_lines.lines)})</span></h3>
            <p className="rr-note">
              The bicam’s DPWH lines with an amount that aren’t House bill projects: the document check (and so the automatic rule) never covered them, and members
              didn’t review them. {pesoShort(u.extra_lines.amount_php)} in all. Most are the Senate’s own projects that the bicam kept; the others are NEP projects it put back and lines only the bicam report has.
              Each is on <Link to={`${BICAM_ROOT}/dpwh`}>the bicam’s DPWH projects</Link> page, and <Link to={`${BICAM_REPORT_ROOT}/dpwh`}>our Bicam report’s DPWH page</Link> sums them up.
            </p>
            <div className="rr-table-wrap">
              <table className="rr-table rr-narrow">
                <thead><tr><th scope="col">In the bicam report</th><th scope="col" className="num">Lines</th><th scope="col" className="num">Bicam amount</th></tr></thead>
                <tbody>
                  {Object.entries(u.extra_lines.by_move).sort((a, b) => b[1].amount_php - a[1].amount_php).map(([mv, x]) => (
                    <tr key={mv}><th scope="row">{MOVE_LABEL[mv as BicamMove] ?? mv}</th><td className="num">{n(x.lines)}</td><td className="num" title={pesoFull(x.amount_php)}>{pesoShort(x.amount_php)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">The snapshot</h3>
        <p className="rr-note">
          The House bill stage, kept as it was published on {snapDate}{B ? ` (project list built ${longDate(B.house_stage.built_at.slice(0, 10))}, MD5 ${B.house_stage.md5.slice(0, 12)}…)` : ''}. The public data only: no reviews.
        </p>
        <ul className="rr-downloads">
          <li><a className="rr-btn is-primary" href={snapUrl('downloads/house-bill-2027-dpwh-dataset.zip')} download>The House bill stage’s dataset (CSV, zip)</a></li>
          <li><b>Project list</b> <a href={snapUrl('review.json')} target="_blank" rel="noopener noreferrer">review.json</a></li>
          <li><b>Projects and files</b> <a href={snapUrl('projects.parquet')} download>projects.parquet</a> <a href={snapUrl('files.parquet')} download>files.parquet</a></li>
          <li><b>Build record</b> <a href={snapUrl('manifest.json')} target="_blank" rel="noopener noreferrer">manifest.json</a></li>
          <li><b>Now, for the bicam</b> <a href={dataUrl(`${HGAB_BASE}/${BICAM_UPDATE_PATH}`)} target="_blank" rel="noopener noreferrer">bicam-update.json</a> <span className="rr-muted">(the lists on this page)</span></li>
        </ul>
        <p className="rr-note">Each project’s page shows its documents at the House bill stage and now, under <b>Bicam stage</b>.</p>
      </section>
    </>
  );
}

// --- One project's files at the House stage ------------------------------------------------------------------------------

/** A project's files at the House bill stage that it no longer has, and how many it gained (loaded on request). */
export function HouseStageFiles({ p, now }: { p: ReviewProject; now: readonly DetailFile[] | null }) {
  const [then, setThen] = useState<{ files: DetailFile[] | null; error?: string } | null>(null);
  const load = () => {
    setThen({ files: null });
    loadSnapshotShard(p.seq).then((sh) => setThen({ files: sh[p.hgabId]?.files ?? [] }))
      .catch((e: unknown) => setThen({ files: null, error: e instanceof Error ? e.message : String(e) }));
  };
  if (!then) return <p><button type="button" className="rr-link" onClick={load}>Compare its files with the House bill stage</button></p>;
  if (then.error) return <p className="rr-error">{then.error}</p>;
  if (!then.files || !now) return <p className="rr-muted" role="status">Loading the House bill stage’s files…</p>;
  const nowUrls = new Set(now.map((f) => f[5]));
  const thenUrls = new Set(then.files.map((f) => f[5]));
  const gone = then.files.filter((f) => !nowUrls.has(f[5]));
  const added = now.filter((f) => !thenUrls.has(f[5]));
  return (
    <div className="rr-stagefiles">
      <p className="rr-note">
        {snapDate}: {n(then.files.length)} file{then.files.length === 1 ? '' : 's'}, {docCount(p.bicam?.before.docs ?? 0)} of 5 key documents. Now: {n(now.length)}.
        {' '}{added.length ? `${n(added.length)} added (${n(added.filter((f) => f[0] === 'portal').length)} from the House portal). ` : ''}
        {gone.length ? `${n(gone.length)} no longer on this project:` : 'None left it.'}
      </p>
      {gone.length > 0 && (
        <ul className="rr-gone">
          {gone.map((f) => <li key={f[5]}>{f[2] === 'Other' ? 'Other' : NAMED_SHORT[f[2]]} · {f[4]} <small className="rr-muted">({f[0] === 'senate' ? 'Senate copy' : f[0] === 'proposal' ? 'DPWH Transparency' : f[0]})</small></li>)}
        </ul>
      )}
      {gone.length > 0 && <p className="rr-note">Files leave a project when the House portal names another project for their Senate folder (<Link to={reportPath('bicam')}>Bicam update</Link>).</p>}
    </div>
  );
}

