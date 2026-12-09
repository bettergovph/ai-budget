/**
 * `/senate/2027/:program/p/:id`: one project in every Senate version. Its House bill name and each version's (when it
 * renames it); NEP, House bill and each Senate version's amounts, a card each with its page (Jason, 2026-12-09: "we
 * need to preserve versions"); what the newest did against the version before; and the House bill project page with
 * its documents. A Senate insertion that revises a project it cuts links that project. The address takes any
 * version's row id (an insertion's id differs by version) or the House bill id.
 */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import {
  SenateChangeChip, SenateError, SenateHeader, SenateLoading, SenateNotice, SenateReviewBanner, SenateStatusChip,
} from '../components/SenateBits';
import { runQuery } from '../lib/duckdb';
import * as fmt from '../lib/format';
import { pdfUrl, recordPath } from '../lib/hgab';
import { PROGRAM_NAV } from '../lib/hgab-ui';
import { REVIEW_ROOT } from '../lib/hgab-review';
import { sqlStr } from '../lib/hgab-query';
import {
  SENATE_ROOT, SENATE_STATUS, coerceSenateProject as coerce, programKey, senateCompareUrl, senatePdfUrl, senateProgramPath, senateRecordPath,
  statusOf, type SenateProject, type SenateStatus,
} from '../lib/senate';
import { SENATE_CURRENT, SENATE_PREVIOUS, SENATE_VERSIONS, versionDate, type SenateChange, type SenateVersion } from '../lib/senate-versions';

/** A project in one Senate version: its status, amount, name and page (null when the version doesn't have it). */
interface InVersion { v: SenateVersion; status: SenateStatus | null; php: number | null; title: string | null; listed: boolean; doc: string | null; page: number | null }
type Row = SenateProject & { change: SenateChange | null; undocumented: boolean | null; versions: InVersion[] };
const toRow = (x: Record<string, unknown>): Row => ({
  ...coerce(x),
  change: (x.change as SenateChange | null) ?? null,
  undocumented: x.undocumented == null ? null : !!x.undocumented,
  versions: SENATE_VERSIONS.map((v) => ({
    v, status: (x[`${v.key}_status`] as SenateStatus | null) ?? null,
    php: x[`${v.key}_php`] != null ? Number(x[`${v.key}_php`]) : null, title: (x[`${v.key}_title`] as string | null) ?? null,
    listed: !!x[`${v.key}_listed`], doc: (x[`${v.key}_doc`] as string | null) ?? null,
    page: x[`${v.key}_page`] != null ? Number(x[`${v.key}_page`]) : null,
  })),
});
import '../nep2027.css';
import '../hgab-explorer.css';
import '../hgab-dataset.css';

export default function SenateRecord() {
  const { dataset, id = '' } = useParams();
  const key = programKey(dataset);
  const [st, setSt] = useState<{ id: string; row: Row | null; replaced: SenateProject | null; err: string | null } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    const src = `read_parquet(${sqlStr(senateCompareUrl(key))})`;
    const any = [`id = ${sqlStr(id)}`, `house_id = ${sqlStr(id)}`, ...SENATE_VERSIONS.map((v) => `${v.key}_id = ${sqlStr(id)}`)].join(' OR ');
    runQuery<Record<string, unknown>>(`SELECT * EXCLUDE (search_text) FROM ${src} WHERE ${any} ORDER BY house_id NULLS LAST LIMIT 1`)
      .then(async (r) => {
        const row = r.rows[0] ? toRow(r.rows[0]) : null;
        let replaced: SenateProject | null = null;
        if (row?.replaces_id) {
          const x = await runQuery<Record<string, unknown>>(`SELECT * EXCLUDE (search_text) FROM ${src} WHERE house_id = ${sqlStr(row.replaces_id)} LIMIT 1`);
          replaced = x.rows[0] ? coerce(x.rows[0]) : null;
        }
        if (live) setSt({ id, row, replaced, err: row ? null : 'No such project in the Senate data.' });
      })
      .catch((e) => { if (live) setSt({ id, row: null, replaced: null, err: String(e?.message || e) }); });
    return () => { live = false; };
  }, [key, id]);
  useEffect(() => {
    if (st?.row) document.title = `${st.row.title.slice(0, 80)}: the Senate · budget.bettergov.ph`;
  }, [st?.row]);
  if (!key) return <SenateError message="No such program." />;
  const cur = st?.id === id ? st : null;
  if (cur?.err) return <SenateError message={cur.err} />;
  if (!cur?.row) return <SenateLoading what="this project" />;
  const r = cur.row;
  const delta = r.house_php != null ? r.senate_php - r.house_php : null;
  const vsNep = r.nep_php != null ? r.senate_php - r.nep_php : null;
  const pct = (v: number | null, base: number | null) => (v && base ? ` · ${v / base > 0 ? '+' : '−'}${Math.abs((v / base) * 100).toFixed(1)}%` : '');
  const signed = (v: number) => (v === 0 ? '0' : `${v > 0 ? '+' : '−'}${fmt.shortPhp(Math.abs(v))}`);
  // One card per document, as the House bill project page (HgabRecord's stage cards): its amount, the name it gives, its
  // page; a card per Senate version, oldest first.
  const cards: Array<{ stage: string; label: string; sub: string; amount: number | null; name: string | null; href: string | null; page: number | null; note?: string }> = [
    { stage: 'nep', label: 'NEP', sub: 'National Expenditure Program', amount: r.nep_php, name: null,
      href: r.nep_doc && r.nep_page ? pdfUrl(r.nep_doc, r.nep_page) : null, page: r.nep_page },
    { stage: 'hgab3', label: 'House bill', sub: 'House Bill 10858, third reading', amount: r.house_php, name: r.hb_title,
      href: r.house_doc && r.house_page ? pdfUrl(r.house_doc, r.house_page) : null, page: r.house_page },
    ...r.versions.map((x) => ({
      stage: x.v.key === SENATE_CURRENT.key ? 'senate' : 'senate-before', label: `Senate ${x.v.short.toLowerCase()}`, sub: versionDate(x.v),
      amount: x.status == null || x.status === 'nep_only' ? null : x.php,
      name: x.title && x.title !== r.hb_title ? x.title : null,
      href: x.doc && x.page ? senatePdfUrl(x.doc, x.page) : null, page: x.page,
      note: x.status == null || x.status === 'nep_only' ? undefined
        : `${SENATE_STATUS[statusOf({ status: x.status, listed: x.listed })].label}${x.status === 'unchanged' && !x.listed ? ': in none of its files' : ''}`,
    })),
  ];
  return (
    <>
      <SenateHeader crumb={`${PROGRAM_NAV.find((p) => p.key === key)?.label ?? key} · project`} compiledMeta={`${fmt.shortPhp(r.senate_php)} Senate`} />
      <main className="nep-main">
        <div className="hgab-rec-head">
          <p className="hgab-rec-crumb" aria-label="Breadcrumb">
            <Link to={SENATE_ROOT}>The Senate, 2027</Link>
            <span className="sep">›</span>
            <Link to={senateProgramPath(key)}>{PROGRAM_NAV.find((p) => p.key === key)?.label ?? key}</Link>
            <span className="sep">›</span>
            <Link to={senateProgramPath(key, 'projects')}>Projects</Link>
            <span className="sep">›</span>
            This project
          </p>
          <h1 className="hgab-rec-title">{r.title}</h1>
          <p className="hgab-rec-meta">
            {[r.program, r.pap, r.region, r.office].filter(Boolean).join(' · ')}
            {r.house_id && <span className="nep-code" title="Line reference, for citing this line">{r.house_id}</span>}
          </p>
          <div className="hgab-rec-labels">
            <span className="hgab-rec-label"><em>Newest version</em>Senate {SENATE_CURRENT.short.toLowerCase()}</span>
            {r.matched_by === 'restored_house'
              ? <span className="hgab-chip senate-chip" style={{ ['--hgab-group' as string]: 'var(--positive)' }}>Restored from the House bill</span>
              : <SenateStatusChip status={statusOf(r)} />}
            {SENATE_PREVIOUS && r.change && r.change !== 'same' && !['restored_house', 'restored_nep'].includes(r.change) && !(r.change === 'added' && r.status === 'added') && <SenateChangeChip change={r.change} />}
            {r.undocumented && (
              <span className="senate-flags is-undocumented" title="None of our documents are for this project: no Senate copies, DPWH Transparency files or DPWH amendment files.">Undocumented</span>
            )}
            {r.renamed && <span className="hgab-rec-label"><em>Name</em>Revised by the Senate</span>}
          </div>
          <p className="hgab-rec-help">
            {SENATE_STATUS[statusOf(r)].help}
            {r.undocumented && <> None of our documents are for it: it has no House bill line to carry the Senate copies or DPWH Transparency files, and DPWH’s amendment files don’t name it.</>}
          </p>
          {r.check_note && (
            <p className="senate-check is-box">
              {r.check_note}.{' '}
              {r.check_id && (r.matched_by === 'restored_nep'
                ? <Link to={recordPath(key, r.check_id)}>The NEP project →</Link>
                : r.check_id !== r.id && <Link to={senateRecordPath(key, r.check_id)}>The House bill project →</Link>)}
              {' '}Our matching paired or flagged it; check it against the annex page.
            </p>
          )}
        </div>
        <SenateReviewBanner compact />

        <div className="hgab-rec-cards">
          {cards.map((c) => (
            <div key={c.stage} className={`hgab-rec-card is-${c.stage} ${c.amount == null ? 'is-empty' : ''}`.trim()}>
              <div className="hgab-rec-card-stage">{c.label}<small>{c.sub}</small></div>
              {c.amount == null ? (
                <>
                  <div className="hgab-rec-card-amt is-empty">—</div>
                  <div className="hgab-rec-card-exact">No such line in this document</div>
                </>
              ) : (
                <>
                  <div className="hgab-rec-card-amt">{c.amount === 0 ? '₱0' : `₱${fmt.shortPhp(c.amount)}`}</div>
                  <div className="hgab-rec-card-exact">{fmt.php(c.amount, { unit: 'full' })}</div>
                </>
              )}
              {c.name && c.name !== r.title && <p className="hgab-rec-card-title" title="The name as this document lists it">“{c.name}”</p>}
              {c.name && c.stage.startsWith('senate') && <p className="hgab-rec-card-title">The name the Senate gives it.</p>}
              {c.note && <p className="hgab-rec-card-title senate-rec-status">{c.note}</p>}
              <div className="hgab-rec-card-actions">
                {c.href ? <a href={c.href} target="_blank" rel="noopener">Open page {c.page} ↗</a> : <span className="hgab-ds-null">No page linked</span>}
              </div>
            </div>
          ))}
          <div className={`hgab-rec-card is-delta ${delta == null ? 'is-empty' : ''}`.trim()}>
            <div className="hgab-rec-card-stage">Change<small>Senate {SENATE_CURRENT.short.toLowerCase()} minus each</small></div>
            <div className={`hgab-rec-card-amt ${delta != null && delta > 0 ? 'is-up' : delta != null && delta < 0 ? 'is-down' : ''}`.trim()}>
              {delta != null ? signed(delta) : '—'}
            </div>
            <div className="hgab-rec-card-exact">{delta != null ? `vs the House bill${pct(delta, r.house_php)}` : 'Not in the House bill'}</div>
            <div className={`hgab-rec-card-amt is-second ${vsNep != null && vsNep > 0 ? 'is-up' : vsNep != null && vsNep < 0 ? 'is-down' : ''}`.trim()}>
              {vsNep != null ? signed(vsNep) : '—'}
            </div>
            <div className="hgab-rec-card-exact">{vsNep != null ? `vs the NEP${pct(vsNep, r.nep_php)}` : 'Not in the NEP'}</div>
          </div>
        </div>

        <p className="senate-rec-actions">
          {key === 'dpwh' && r.house_id && (
            <Link className="senate-review-btn" to={`${REVIEW_ROOT}?p=${encodeURIComponent(r.house_id)}`}>Review this project →</Link>
          )}
          {r.house_id && <Link to={recordPath(key, r.house_id)}>This project in the House bill, with its documents →</Link>}
        </p>
        {cur.replaced && (
          <p className="hgab-ex-gap">
            The Senate inserts this project in place of one it removes, which reads almost the same:{' '}
            <Link to={senateRecordPath(key, cur.replaced.id)}>{cur.replaced.title}</Link> ({fmt.shortPhp(cur.replaced.house_php ?? 0)} in the House bill).
          </p>
        )}
        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}
