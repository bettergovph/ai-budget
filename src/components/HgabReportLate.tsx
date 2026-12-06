/**
 * The late documents in the team's report (src/lib/hgab-late-documents.ts): the "Addtl Documents" page (slug late), the late-update
 * box on each project the update reaches, and the short notes on the overview, automatic and documents pages. Only the
 * report says the update came late (the maintainer, 2026-12-06); the reviewer lists the files without a word on it.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HGAB_BASE, cached, getJson, recordPath } from '../lib/hgab';
import { toCsv } from '../lib/hgab-redflags-team';
import { download } from '../lib/hgab-review-export';
import { dataUrl } from '../lib/data-url';
import { NAMED_TYPES } from '../lib/hgab-documents';
import {
  LATE_CSV_COLUMNS, LATE_INDEX_PATH, LATE_IN_REVIEWER_AT, lateCsvRows, LATE_LISTS, LATE_LIST_NOUN, LATE_MATCH_LABEL, LATE_SOURCE, latePlace, reviewedWithoutLate,
  type LateIndex, type LateProject, type LateRow,
} from '../lib/hgab-late-documents';
import { NAMED_SHORT, REVIEW_ROOT, docCount, hasDoc, pesoFull, pesoShort } from '../lib/hgab-review';
import { PROJECT_GROUP_LABEL, n, projectPath, reportPath, stamp } from '../lib/hgab-review-report';
import { longDate } from '../lib/page-changes';
import { useReport } from '../lib/hgab-report-data';
import { Card, PageHead, Pill } from './HgabReportParts';

const loadLate = () => cached('late-documents', () => getJson<LateIndex>(dataUrl(`${HGAB_BASE}/${LATE_INDEX_PATH}`), 'Failed to load the late documents'));

/** The late documents' index, or null while it loads; an older data build without it reads as `missing`. */
function useLate(): LateIndex | null | 'missing' {
  const [late, setLate] = useState<LateIndex | null | 'missing'>(null);
  useEffect(() => {
    let live = true;
    loadLate().then((x) => { if (live) setLate(x); }).catch(() => { if (live) setLate('missing'); });
    return () => { live = false; };
  }, []);
  return late;
}

/** Whether a row is the one a repeat names ("oo2:002-A:23"). */
const sameRow = (r: LateRow, key: string) => !!r.sheet && `${r.list}:${r.sheet}:${r.row}` === key;
const keyDocs = (mask: number) => NAMED_TYPES.filter((_, i) => hasDoc(mask, i)).map((t) => NAMED_SHORT[t]).join(', ') || 'none';
const fileCount = (k: number) => `${n(k)} file${k === 1 ? '' : 's'}`;

/** A few lines for the overview, automatic and documents pages: what the late update added, with a link to its page. */
export function LateNote({ what }: { what: 'overview' | 'automatic' | 'documents' }) {
  const late = useLate();
  if (!late || late === 'missing') return null;
  const t = late.totals;
  const files = late.projects.filter((p) => p.late_files > 0);
  return (
    <p className="rr-latebox">
      <b>Addtl Documents</b> ({longDate(late.received)}):{' '}
      {what === 'documents'
        ? <>the House bill’s documents here include the files of DPWH’s amendment workbooks, which came after members had started reviewing: {n(files.reduce((s, p) => s + p.late_files, 0))} on {n(files.length)} projects (a folder shared by several projects counts on each).</>
        : what === 'automatic'
          ? <>{n(t.auto_before - t.auto_after)} projects no longer meet the rule since DPWH’s amendment workbooks and their files, which came late, were counted ({n(t.auto_before)} of the {n(t.projects)} projects they reach met it before, {n(t.auto_after)} now).</>
          : <>DPWH’s amendment workbooks and lump-sum request, {n(t.rows)} rows with justifications and {n(t.published)} supporting files, reached the team after members had started reviewing. They reach {n(t.projects)} projects ({pesoShort(t.budget_php)}).</>}
      {' '}<Link to={reportPath('late')}>Addtl Documents</Link>
    </p>
  );
}

// --- The page -----------------------------------------------------------------------------------------------------------

export function LatePage() {
  const late = useLate();
  const { byId, rowById, groupOf } = useReport();
  if (late === null) return <><PageHead title="Addtl Documents" /><section className="rr-sec"><p className="rr-muted" role="status">Loading…</p></section></>;
  if (late === 'missing') return <><PageHead title="Addtl Documents" /><section className="rr-sec"><p className="rr-muted">This build of the project list has no late documents.</p></section></>;
  const t = late.totals;
  const reviewed = late.projects.filter((p) => rowById.get(p.hgab_id)?.reviews.length);
  const without = reviewed.filter((p) => rowById.get(p.hgab_id)!.reviews.every((c) => reviewedWithoutLate(c.updated_at)));
  const unmatched = late.rows.filter((r) => r.match === 'none');
  // Long PDFs still waiting for their redaction, each file once (OO2A's folders are OO2's).
  const awaiting = new Set(late.rows.flatMap((r) => r.files.filter((f) => f.status === 'awaiting_redaction').map((f) => `${r.list === 'oo1' ? 'oo1' : 'oo2'}|${f.path}`))).size;
  const csv = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://budget.bettergov.ph';
    const rows = lateCsvRows(late, (id) => {
      const p = byId.get(id);
      return p ? {
        title: p.title, region: p.region, office: p.office.name, amount: p.amount, projectId: p.projectId,
        status: PROJECT_GROUP_LABEL[groupOf(id)], reviews: rowById.get(id)?.reviews ?? [],
      } : null;
    }, { report: (id) => `${origin}${projectPath(id)}`, reviewer: (id) => `${origin}${REVIEW_ROOT}?p=${id}`, page: (pid) => `${origin}${recordPath('dpwh', pid)}` });
    download(`bettergov-house-bill-2027-addtl-documents-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(LATE_CSV_COLUMNS, rows), 'text/csv;charset=utf-8');
  };
  const sum = (k: 'rows' | 'matched' | 'same_as_row' | 'unmatched' | 'projects' | 'files' | 'published') => late.lists.reduce((s, l) => s + l[k], 0);
  return (
    <>
      <PageHead title="Addtl Documents">
        <p>
          DPWH’s amendment workbooks (OO1, and OO2 with its supplement OO2A), their justifications and supporting files, and its priority
          lump-sum request reached the team on {longDate(late.received)}, after members had started reviewing (November 13). We counted the
          files as documents of the projects they belong to, with signatures redacted, and applied the automatic rule again. Members’ reviews
          stand as they were given. The project reviewer and the project pages list these files as “DPWH amendment” documents; only this report
          says they came late.
        </p>
        <p className="rr-noprint">
          <button type="button" className="rr-btn" onClick={csv}>Download as CSV</button>{' '}
          <small className="rr-muted">Every row of the four lists with its justification, the House bill project it reaches, what changed, its final status and links to the project.</small>
        </p>
      </PageHead>
      <section className="rr-sec">
        <div className="rr-cards is-4">
          <Card label="Rows" value={n(t.rows)} note={`in ${LATE_LISTS.length} lists, with their justifications`} />
          <Card label="Projects reached" value={n(t.projects)} note={pesoShort(t.budget_php)} />
          <Card label="Files" value={n(t.files)} note={`${n(t.published)} PDFs published, signatures redacted; ${n(awaiting)} awaiting redaction`} />
          <Card label="Automatic red flags" value={`${n(t.auto_before)} → ${n(t.auto_after)}`} note="of these projects, before and after" />
        </div>
        <h3 className="rr-h3">The lists</h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr>
              <th scope="col">List</th><th scope="col" className="num">Rows</th><th scope="col" className="num">On a House bill line</th>
              <th scope="col" className="num">Repeat another list</th><th scope="col" className="num">No House bill line</th>
              <th scope="col" className="num">Projects</th><th scope="col" className="num">Files (published)</th>
            </tr></thead>
            <tbody>
              {late.lists.map((l) => {
                const meta = LATE_LISTS.find((x) => x.key === l.key)!;
                return (
                  <tr key={l.key}>
                    <th scope="row">{meta.label}<small className="rr-sub">{meta.source}. {meta.note}</small></th>
                    <td className="num">{n(l.rows)}</td><td className="num">{n(l.matched)}</td><td className="num">{n(l.same_as_row)}</td>
                    <td className="num">{n(l.unmatched)}</td><td className="num">{n(l.projects)}</td><td className="num">{n(l.files)} ({n(l.published)})</td>
                  </tr>
                );
              })}
              <tr className="rr-total">
                <th scope="row">All</th><td className="num">{n(sum('rows'))}</td><td className="num">{n(sum('matched'))}</td><td className="num">{n(sum('same_as_row'))}</td>
                <td className="num">{n(sum('unmatched'))}</td><td className="num">{n(sum('projects'))}</td><td className="num">{n(t.files)} ({n(t.published)})</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="rr-note">
          Every row of each list is here: rows = on a House bill line + repeats + no House bill line. No project is in two lists, so the
          projects add up to {n(t.projects)}. A lump-sum request can itemize several lines. A repeat (an OO2A row copying an OO2 row) is counted
          once, under OO2; its folder’s files go to that project. Files are counted once each, though a shared folder can serve several projects.
        </p>
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">What changed</h3>
        <ul className="rr-list">
          <li>{n(late.projects.filter((p) => p.late_files > 0).length)} projects gained files; {n(late.projects.filter((p) => docCount(p.after.docs) > docCount(p.before.docs)).length)} of them gained key documents.</li>
          <li>{n(t.auto_before - t.auto_after)} no longer meet the automatic rule (no key document and no file); {n(t.auto_after)} still do: lump-sum lines, which came with justifications but no files.</li>
          <li>
            Members have reviewed {n(reviewed.length)} of the {n(t.projects)} projects; for {n(without.length)} of them, every review was saved before the
            files were in the reviewer ({stamp(LATE_IN_REVIEWER_AT)}). Their final statuses stand as given; a second look with the files may change them.
          </li>
        </ul>
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Projects <span className="rr-muted">({n(late.projects.length)})</span></h3>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr>
              <th scope="col">Project</th><th scope="col">From</th><th scope="col" className="num">Budget</th><th scope="col" className="num">Late files</th>
              <th scope="col" className="num">Key documents</th><th scope="col">Automatic rule</th><th scope="col">Final status</th>
            </tr></thead>
            <tbody>
              {late.projects.map((p) => {
                const proj = byId.get(p.hgab_id);
                const reviews = rowById.get(p.hgab_id)?.reviews ?? [];
                const before = reviews.length > 0 && reviews.every((c) => reviewedWithoutLate(c.updated_at));
                return (
                  <tr key={p.hgab_id}>
                    <th scope="row"><Link to={projectPath(p.hgab_id)}>{proj?.title ?? p.hgab_id}</Link><small className="rr-sub">{p.hgab_id}{proj ? ` · ${proj.region}` : ''}</small></th>
                    <td>{p.rows.map((i) => <span key={i} className="rr-tag" title={LATE_MATCH_LABEL[late.rows[i].match]}>{latePlace(late.rows[i])}</span>)}</td>
                    <td className="num" title={proj ? pesoFull(proj.amount) : ''}>{proj ? pesoShort(proj.amount) : ''}</td>
                    <td className="num">{n(p.late_files)}</td>
                    <td className="num" title={`Before: ${keyDocs(p.before.docs)}. After: ${keyDocs(p.after.docs)}.`}>{docCount(p.before.docs)} → {docCount(p.after.docs)}</td>
                    <td>{p.before.auto ? (p.after.auto ? 'Still marked' : 'No longer marked') : <span className="rr-muted">Not marked</span>}</td>
                    <td><Pill group={groupOf(p.hgab_id)} />{before && <small className="rr-sub">Reviewed before the files</small>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Rows with no House bill line <span className="rr-muted">({n(unmatched.length)})</span></h3>
        <p className="rr-note">
          New projects the bill doesn’t have (OO2’s changes of title whose new project isn’t in the House bill), and OO2A’s requests listed “for
          assessment”, without a justification. We looked for each by its title and amount in the House bill and found none.
        </p>
        <div className="rr-table-wrap">
          <table className="rr-table">
            <thead><tr><th scope="col">Row</th><th scope="col">Title</th><th scope="col" className="num">Amount</th><th scope="col" className="num">Files</th></tr></thead>
            <tbody>
              {unmatched.map((r) => (
                <tr key={latePlace(r)}>
                  <td>{latePlace(r)}</td>
                  <th scope="row">{r.title}{r.section && <small className="rr-sub">{r.section}</small>}</th>
                  <td className="num">{r.amount_php != null ? pesoFull(Math.round(r.amount_php)) : ''}</td>
                  <td className="num">{r.files.length ? <LateFileLinks row={r} /> : <span className="rr-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rr-sec">
        <h3 className="rr-h3 is-first">Source</h3>
        <p className="rr-note">
          The workbooks’ rows, their ties to House bill lines and the lump-sum request’s lines come from the BetterGov provenance explorer
          (<a href={`${LATE_SOURCE.repo}/tree/${LATE_SOURCE.commit}/${LATE_SOURCE.dir}`} target="_blank" rel="noopener noreferrer">update_oo2_dpwh at {LATE_SOURCE.commit.slice(0, 7)}</a>),
          checked against our House bill rows; we read each tie by a reworded title ourselves. The files come from its shared archives; PDFs
          were published once their signatures were redacted, the same way as the Senate copies. PDFs of more than 19 pages ({n(awaiting)}) are
          waiting for their redaction: until then they aren’t published or counted as documents. Other files (images, Word files, maps) are
          listed but not published. Data built {stamp(late.built_at)}.
        </p>
      </section>
    </>
  );
}

function LateFileLinks({ row }: { row: LateRow }) {
  const pub = row.files.filter((f) => f.url);
  return (
    <details className="rr-files">
      <summary>{fileCount(row.files.length)}{pub.length < row.files.length ? ` (${n(pub.length)} published)` : ''}</summary>
      <ul>{row.files.map((f) => <li key={f.path}>{f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer">{f.name}</a> : <span className="rr-muted">{f.name} ({f.status === 'awaiting_redaction' ? 'awaiting redaction' : 'not published'})</span>}</li>)}</ul>
    </details>
  );
}

// --- On a project's page ------------------------------------------------------------------------------------------------

/** The late update on one project's page: its rows (justification, the workbook's notes), what the files changed, and its reviews' timing. */
export function LateProjectBox({ hgabId }: { hgabId: string }) {
  const late = useLate();
  const { rowById } = useReport();
  if (!late || late === 'missing') return null;
  const p: LateProject | undefined = late.projects.find((x) => x.hgab_id === hgabId);
  if (!p) return null;
  const reviews = rowById.get(hgabId)?.reviews ?? [];
  const before = reviews.filter((c) => reviewedWithoutLate(c.updated_at)).length;
  return (
    <section className="rr-sec rr-late">
      <h3 className="rr-h3 is-first">Late update <span className="rr-muted">· received {longDate(late.received)}</span></h3>
      <p className="rr-note">
        DPWH’s {[...new Set(p.rows.map((i) => LATE_LIST_NOUN[late.rows[i].list]))].join(' and ')} reached the team after members had started
        reviewing. {p.late_files > 0
          ? <>Its {fileCount(p.late_files)} are counted below as the House bill’s documents (DPWH amendment): key documents {docCount(p.before.docs)} of 5 before, {docCount(p.after.docs)} after{p.before.auto ? (p.after.auto ? '; the automatic rule still marks it' : '; the automatic rule no longer marks it') : ''}.</>
          : <>No file came with it for this project{p.after.auto ? '; the automatic rule still marks it' : ''}.</>}
        {reviews.length > 0 && <> {before === reviews.length ? `All ${n(reviews.length)} members’ reviews were` : `${n(before)} of the ${n(reviews.length)} members’ reviews were`} saved before the files were in the reviewer ({stamp(LATE_IN_REVIEWER_AT)}).</>}
      </p>
      {[...p.rows, ...late.rows.flatMap((r, i) => (r.same_as && p.rows.some((j) => sameRow(late.rows[j], r.same_as!)) ? [i] : []))].map((i) => {
        const r = late.rows[i];
        return (
          <div key={i} className="rr-lateRow">
            <p className="rr-meta"><span>{latePlace(r)}</span><span>{r.same_as ? `Repeats ${r.same_as.replace(/^oo2:(.+):(\d+)$/, 'OO2 · $1 row $2')}` : LATE_MATCH_LABEL[r.match]}</span>{r.section && <span>{r.section}</span>}</p>
            <dl className="rr-facts">
              <div><dt>As DPWH wrote it</dt><dd>{r.title}{r.amount_php != null && <> · {pesoFull(Math.round(r.amount_php))}</>}</dd></div>
              {r.from && <div><dt>Replacing</dt><dd>{r.from}</dd></div>}
              {(r.docs_note || r.remarks) && <div><dt>Workbook notes</dt><dd>{[r.docs_note && `Supporting documents: ${r.docs_note}`, r.remarks].filter(Boolean).join(' · ')}</dd></div>}
              {r.list !== 'lump_sum' && <div><dt>Folder</dt><dd>{r.files.length ? <LateFileLinks row={r} /> : r.folder_status === 'failed' ? 'Its folder couldn’t be downloaded' : 'No folder given'}</dd></div>}
            </dl>
            {r.justification ? <blockquote className="rr-quote">{r.justification}</blockquote> : <p className="rr-muted">No justification given.</p>}
          </div>
        );
      })}
    </section>
  );
}
