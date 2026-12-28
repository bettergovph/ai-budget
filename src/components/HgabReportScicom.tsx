/**
 * The team report's SCICOM page (Jason, 2026-12-28: "These are some feedback/flags by the scientific community, can we
 * factor these in if you can find them? Then have a separate label 'Flagged by SCICOM'"): SCICOM's entries by reason,
 * the House bill lines they reach, the entries the House bill doesn't have, the ties settled by hand, and where the
 * workbook names another line than ours. Shown in this report only (Jason, 2026-12-28: "Only display it in the review
 * report"): scicom.json comes from the report's shell (useReport().scicom), never the public reviewer.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { pesoShort } from '../lib/hgab-review';
import { SCICOM_HOW_LABEL, SCICOM_LABEL, SCICOM_SOURCE, type ScicomIndexEntry } from '../lib/hgab-scicom';
import { flagPath, inBicam, n, projectPath } from '../lib/hgab-review-report';
import { longDate } from '../lib/page-changes';
import { useReport } from '../lib/hgab-report-data';
import { PageHead } from './HgabReportParts';

export function ScicomPage() {
  const { byId, scicom: { s, error } } = useReport();
  const [showAll, setShowAll] = useState(false);
  const who = (h: string | null) => {
    if (!h) return <span className="rr-muted">—</span>;
    const p = byId.get(h);
    return p ? <><Link to={projectPath(h)}>{p.title}</Link> <small className="rr-muted">{h} · {pesoShort(p.amount)}</small></> : <span>{h}</span>;
  };
  const entry = (x: ScicomIndexEntry) => <>{x.title} <small className="rr-muted">{x.code} · {pesoShort(x.amount)}</small></>;
  const groups = useMemo(() => {
    if (!s) return null;
    const rowsIn = (xs: readonly ScicomIndexEntry[]) => [...new Set(xs.flatMap((x) => (x.hgab_id ? [x.hgab_id] : [])))];
    const bicamOf = (ids: readonly string[]) => ids.filter((h) => { const p = byId.get(h); return !!p && inBicam(p); });
    const all = rowsIn(s.entries);
    return {
      reasons: s.reasons.map((r) => ({ ...r, bicam: bicamOf(rowsIn(s.entries.filter((x) => x.flag === r.flag))).length })),
      bicam: bicamOf(all).length,
      untied: s.entries.filter((x) => !x.hgab_id),
      byHand: s.entries.filter((x) => x.how === 'reviewed'),
      other: s.entries.filter((x) => x.hgab_id && x.their_hgab_id && x.hgab_id !== x.their_hgab_id && x.how !== 'reviewed'),
    };
  }, [s, byId]);
  return (
    <>
      <PageHead title={SCICOM_LABEL}>
        <p>
          On {longDate(SCICOM_SOURCE.received)} SCICOM sent us its list of flagged DPWH projects, each with its reason. We tied each entry to a House bill line ourselves: by DPWH’s
          proposal code, the title without its program heading, the amount and the stations, or by hand. The lines tied carry the reason as a red flag, under “{SCICOM_LABEL}”,
          on this report’s pages only: the public project reviewer and the dataset don’t show them.
        </p>
      </PageHead>
      {error && <p className="rr-error">{error}</p>}
      {!s || !groups ? !error && <p className="rr-muted" role="status">Loading SCICOM’s flags…</p> : (
        <>
          <section className="rr-sec">
            <h3 className="rr-h3 is-first">By reason</h3>
            <div className="rr-table-wrap">
              <table className="rr-table">
                <thead>
                  <tr>
                    <th scope="col">SCICOM’s reason</th><th scope="col" className="num">Entries</th><th scope="col" className="num">SCICOM’s amount</th>
                    <th scope="col" className="num">Tied</th><th scope="col" className="num">House bill lines</th><th scope="col" className="num">House bill amount</th>
                    <th scope="col" className="num">In the bicam version</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.reasons.map((r) => (
                    <tr key={r.flag}>
                      <th scope="row">{r.label} <small className="rr-muted">“{r.reason}”</small></th>
                      <td className="num">{n(r.entries)}</td><td className="num">{pesoShort(r.scicom_php)}</td><td className="num">{n(r.tied)}</td>
                      <td className="num"><Link to={flagPath(r.flag)}>{n(r.rows)}</Link></td><td className="num">{pesoShort(r.php)}</td><td className="num">{n(r.bicam)}</td>
                    </tr>
                  ))}
                  <tr className="rr-total">
                    <th scope="row">All</th>
                    <td className="num">{n(s.totals.entries)}</td><td className="num">{pesoShort(s.entries.reduce((t, x) => t + x.amount, 0))}</td><td className="num">{n(s.totals.tied)}</td>
                    <td className="num">{n(s.totals.rows)}</td><td className="num">{pesoShort(s.totals.php)}</td><td className="num">{n(groups.bicam)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="rr-note">
              A line can carry more than one reason, and two entries can name the same line, so the lines add up to fewer than the entries. The amounts in the
              House bill are the lines’ own, which can differ from SCICOM’s. SCICOM’s workbook: {SCICOM_SOURCE.file}, sheet {SCICOM_SOURCE.sheet} ({n(s.source.entries)} entries).
            </p>
          </section>

          <section className="rr-sec">
            <h3 className="rr-h3 is-first">Not in the House bill <span className="rr-muted">({n(groups.untied.length)})</span></h3>
            <p className="rr-note">Entries we found no House bill line for, each with why. The workbook names a line for each of them, and we read each of those lines as another project.</p>
            <div className="rr-table-wrap">
              <table className="rr-table">
                <thead><tr><th scope="col">SCICOM’s entry</th><th scope="col">Reason</th><th scope="col">Why not tied</th><th scope="col">The workbook names</th></tr></thead>
                <tbody>{groups.untied.map((x) => (
                  <tr key={x.sheet_row}><td>{entry(x)}</td><td>{x.reason}</td><td>{x.note}</td><td>{who(x.their_hgab_id)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </section>

          <section className="rr-sec">
            <h3 className="rr-h3 is-first">Tied by hand <span className="rr-muted">({n(groups.byHand.length)})</span></h3>
            <p className="rr-note">Entries the matching couldn’t settle alone, read against DPWH Transparency’s proposals and the House bill.</p>
            <div className="rr-table-wrap">
              <table className="rr-table">
                <thead><tr><th scope="col">SCICOM’s entry</th><th scope="col">Tied to</th><th scope="col">Why</th></tr></thead>
                <tbody>{groups.byHand.map((x) => <tr key={x.sheet_row}><td>{entry(x)}</td><td>{who(x.hgab_id)}</td><td>{x.note}</td></tr>)}</tbody>
              </table>
            </div>
          </section>

          {groups.other.length > 0 && (
            <section className="rr-sec">
              <h3 className="rr-h3 is-first">Where the workbook names another line <span className="rr-muted">({n(groups.other.length)})</span></h3>
              <p className="rr-note">The workbook found these lines from the proposal code, but its line names another place or stretch than SCICOM’s entry. Ours is the line whose title, with its place and stations, is the entry’s.</p>
              <div className="rr-table-wrap">
                <table className="rr-table">
                  <thead><tr><th scope="col">SCICOM’s entry</th><th scope="col">Ours</th><th scope="col">The workbook’s</th></tr></thead>
                  <tbody>{groups.other.map((x) => <tr key={x.sheet_row}><td>{entry(x)}</td><td>{who(x.hgab_id)}</td><td>{who(x.their_hgab_id)}</td></tr>)}</tbody>
                </table>
              </div>
            </section>
          )}

          <section className="rr-sec">
            <h3 className="rr-h3 is-first">Every entry <span className="rr-muted">({n(s.entries.length)})</span></h3>
            {showAll ? (
              <div className="rr-table-wrap">
                <table className="rr-table">
                  <thead><tr><th scope="col" className="num">Row</th><th scope="col">SCICOM’s entry</th><th scope="col">Reason</th><th scope="col">Tied to</th><th scope="col">How</th></tr></thead>
                  <tbody>{s.entries.map((x) => (
                    <tr key={x.sheet_row}>
                      <td className="num">{x.sheet_row}</td><td>{entry(x)}</td><td>{x.reason}</td><td>{who(x.hgab_id)}</td>
                      <td>{x.how ? SCICOM_HOW_LABEL[x.how] : 'not tied'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p><button type="button" className="rr-btn" onClick={() => setShowAll(true)}>Show the {n(s.entries.length)} entries</button></p>}
          </section>
        </>
      )}
    </>
  );
}
