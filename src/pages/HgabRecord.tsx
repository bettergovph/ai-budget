/**
 * `/hgab/2027/:dataset/p/:id` — one comparison record across its stages, with
 * the evidence that backs each figure.
 *
 * The row comes from the dataset's parquet (one DuckDB-Wasm lookup by id);
 * `record_json` is the workbench's full source record and is rendered
 * defensively, because its shape differs per dataset: DPWH rows carry
 * `second` / `third` / `nep` / `api` sides and fuzzy `suggestions`; the annex
 * rows carry `house` / `nep` sides with `path_labels` and a `comparison` (or,
 * for HFEP, a per-column `record`). Whatever the shape, the raw JSON is one
 * click away at the bottom of the page.
 *
 * Copy: plain first. Labels on the page are the section's plain words
 * ("Type of line", "Checked against the scan", "How this match was made");
 * scores, internal statuses, the raw source record and the query live in the
 * "Details for analysts" boxes.
 */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { DisclaimerNotice, HgabDetails, HgabError, HgabHeader, HgabLoading, StatusChip } from '../components/HgabBits';
import { Amt } from '../components/HgabProjects';
import HgabEvidence from '../components/HgabEvidence';
import HgabRecordDocuments from '../components/HgabRecordDocuments';
import { SENATE_DOC, SENATE_STATUS, coerceSenateProject, senatePdfUrl, senateProjectsUrl, senateRecordPath, statusOf, type SenateProject } from '../lib/senate';
import '../senate.css';
import { runQuery } from '../lib/duckdb';
import * as fmt from '../lib/format';
import {
  HGAB_ROOT, READING_LABELS, STAGE_LABELS, type DatasetKey,
  datasetPath, formatPct, houseAmount, isDatasetKey, loadHgabOverview, pctChange, pdfUrl, projectsParquetUrl,
  traceInfo,
  type HgabDatasetMeta, type HgabOverview, type ProjectRecord, type StageKey,
} from '../lib/hgab';
import {
  apiPresenceInfo, coerceRow, flagLabel, matchLabel, papLabel, recordSql, recordSqlLiteral, splitFlags,
  zoneLabel,
} from '../lib/hgab-query';
import { houseCitations, pickHouseDoc } from '../lib/hgab-citations';
import { DATASET_SHORT } from '../lib/hgab-ui';
import '../hgab-dataset.css';

/**
 * The NEP scan's per-row amount check (`evidence`), in plain words. The DBM
 * DPWH volume is a scan; each amount was read twice and graded. Unknown grades
 * are shown humanised; the raw code is in the tooltip.
 */
const EVIDENCE_LABELS: Record<string, string> = {
  within_bbox_agreement: 'Yes — a second read of the scan agrees',
  native_row_ambiguity: 'Under review — the line is hard to pin down on the scan',
  nearby_alignment_candidate: 'Under review — lined up with a nearby amount',
  native_text_review: 'Under review — the text needs a second look',
  not_checked: 'Not checked',
};

type Side = Record<string, unknown>;

/** A DPWH line's office, named as a DPWH office so its number is never read as a legislative district's. */
const officeField = (dataset: string, office: string): string => (dataset === 'dpwh' ? `DPWH office: ${office}` : office);

const obj = (v: unknown): Side | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Side) : null);
const arr = (v: unknown): unknown[] | null => (Array.isArray(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : typeof v === 'number' ? String(v) : null);
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
};

interface Loaded {
  key: string;
  id: string;
  row: ProjectRecord | null;
  err: string | null;
  ms: number;
}

interface Card {
  stage: StageKey;
  label: string;
  sub: string;
  amount: number | null;
  page: number | null;
  doc: string | null;
  side: Side | null;
  /** A second copy of the same page (one-list programs: the second-reading copy the line was read from). */
  alt?: { label: string; doc: string; page: number } | null;
  /** One plain sentence under the amount. */
  note?: string | null;
}

export default function HgabRecord() {
  const { dataset: key = '', id = '' } = useParams();
  const [overview, setOverview] = useState<{ data: HgabOverview | null; err: string | null } | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  /** Which stage card has its evidence pane open — one at a time. */
  const [evidence, setEvidence] = useState<StageKey | null>(null);

  useEffect(() => {
    let live = true;
    loadHgabOverview()
      .then((o) => { if (live) setOverview({ data: o, err: null }); })
      .catch((e) => { if (live) setOverview({ data: null, err: String(e?.message || e) }); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!isDatasetKey(key) || !id) return;
    let live = true;
    const url = projectsParquetUrl(key);
    const t = setTimeout(async () => {
      try {
        let res;
        try {
          res = await runQuery(recordSql(url), [id]);
        } catch {
          // Parameter binding unavailable or rejected: the escaped literal is equivalent.
          res = await runQuery(recordSqlLiteral(url, id));
        }
        if (!live) return;
        const raw = res.rows[0] as Record<string, unknown> | undefined;
        if (!raw) { setLoaded({ key, id, row: null, err: null, ms: Math.round(res.ms) }); return; }
        let record: unknown = null;
        const rj = raw.record_json;
        if (typeof rj === 'string' && rj) {
          try { record = JSON.parse(rj); } catch { record = rj; }
        }
        setLoaded({ key, id, row: { ...coerceRow(raw), record }, err: null, ms: Math.round(res.ms) });
      } catch (e) {
        if (live) setLoaded({ key, id, row: null, err: String((e as Error)?.message || e), ms: 0 });
      }
    }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [key, id]);

  const current = loaded?.key === key && loaded.id === id ? loaded : null;
  const row = current?.row ?? null;
  const data = overview?.data ?? null;
  const meta = (data?.datasets.find((x) => x.key === key) as HgabDatasetMeta | undefined) ?? null;
  const docs = data?.documents ?? null;

  useEffect(() => {
    if (row) document.title = `${row.title} · House bill vs NEP, FY2027 · BetterGov Budget`;
  }, [row]);

  if (!isDatasetKey(key)) {
    return <HgabError message={`There is no House-bill program called “${key}”. The four programs are dpwh, fmr, hfep and nia.`} />;
  }
  if (overview?.err) return <HgabError message={overview.err} />;
  if (current?.err) {
    return <HgabError message={`Could not load this project line (${id}). Try reloading the page. The error was: ${current.err}`} />;
  }
  if (!current || !data) return <HgabLoading what="this project line" />;
  if (!row) return <HgabError message={`There is no line “${id}” in the ${DATASET_SHORT[key]} list.`} />;

  const datasetMeta: HgabDatasetMeta = meta ?? {
    key, label: key.toUpperCase(), short: key.toUpperCase(), agency: '', dept_id: '',
    summary: '', one_row: '', caveats: [], grain: '', scope: '',
    totals: { nep_php: 0, hgab2_php: null, hgab3_php: null, api_php: null },
    counts: { nep: 0, hgab2: null, hgab3: null, api: null }, printed: null,
    bridge: {} as HgabDatasetMeta['bridge'], documents: { nep: [], house: [] },
    controls_label: '', has_readings: true, has_map: false,
  };
  const docTitle = (k: string | null) => docs?.find((x) => x.key === k)?.title ?? k ?? null;

  const rec = obj(row.record);
  const info = traceInfo(row.trace);
  const twoReadings = meta ? meta.has_readings : row.hgab3_page != null;

  // Stage sides from the source record. DPWH: second / third / nep / api.
  // Annexes: house / nep (one House side; both readings print the same text).
  const sideNep = obj(rec?.nep);
  const sideSecond = obj(rec?.second);
  const sideThird = obj(rec?.third);
  const sideHouse = obj(rec?.house);
  const sideApi = obj(rec?.api);

  const cards: Card[] = [
    {
      stage: 'nep',
      label: STAGE_LABELS.nep.short,
      sub: 'National Expenditure Program',
      amount: row.nep_php,
      page: row.nep_page,
      doc: row.nep_doc ?? datasetMeta.documents.nep[0] ?? null,
      side: sideNep,
    },
  ];
  if (twoReadings) {
    cards.push(
      {
        stage: 'hgab2',
        label: STAGE_LABELS.hgab2.short,
        sub: STAGE_LABELS.hgab2.label,
        amount: row.hgab2_php,
        page: row.hgab2_page,
        doc: row.hgab2_doc ?? pickHouseDoc(docs, datasetMeta, 2),
        side: sideSecond ?? (sideThird ? null : sideHouse),
      },
      {
        stage: 'hgab3',
        label: STAGE_LABELS.hgab3.short,
        sub: STAGE_LABELS.hgab3.label,
        amount: row.hgab3_php,
        page: row.hgab3_page,
        doc: row.hgab3_doc ?? pickHouseDoc(docs, datasetMeta, 3),
        side: sideThird ?? sideHouse,
      },
    );
  } else {
    // One list, identical at both readings: link the third-reading copy (as
    // published on the Senate portal) at the page the line was read from in
    // the second-reading copy, and keep that copy one click away.
    const cites = houseCitations(row, datasetMeta, docs);
    const read = cites.find((c) => c.basis === 'read') ?? null;
    const same = cites.find((c) => c.basis === 'same_page') ?? null;
    const main = same ?? read;
    cards.push({
      stage: 'hgab2',
      label: 'House bill',
      sub: 'House Bill 10858 · the second and third reading publish the same list',
      amount: houseAmount(row),
      page: main?.page ?? row.hgab2_page ?? row.hgab3_page,
      doc: main?.doc ?? row.hgab2_doc ?? row.hgab3_doc ?? pickHouseDoc(docs, datasetMeta, 2),
      side: sideHouse ?? sideSecond ?? sideThird,
      alt: same && read?.doc ? { label: 'Second-reading copy', doc: read.doc, page: read.page } : null,
      note: same ? `Both House readings publish this list word for word, so page ${same.page} is the same in both.` : null,
    });
  }
  if (row.api_php != null || sideApi) {
    cards.push({
      stage: 'api',
      label: STAGE_LABELS.api.short,
      sub: STAGE_LABELS.api.label,
      amount: row.api_php,
      page: null,
      doc: null,
      side: sideApi,
    });
  }

  const house = houseAmount(row);
  const delta = row.delta_php ?? (house != null && row.nep_php != null ? house - row.nep_php : null);
  const deltaPct = pctChange(house, row.nep_php);
  const open = evidence ? cards.find((c) => c.stage === evidence && c.doc && c.page) ?? null : null;

  const flags = splitFlags(row.flags);
  const suggestions = (arr(rec?.suggestions) ?? []).map(obj).filter((s): s is Side => Boolean(s));
  const nepDoc = row.nep_doc ?? datasetMeta.documents.nep[0] ?? null;
  const api = apiPresenceInfo(row.api_presence);
  const match = matchLabel(row.house_match);
  const reading = row.reading_status ? (READING_LABELS[row.reading_status] ?? row.reading_status) : null;

  // "How this match was made": scalar fields the workbench attaches to explain
  // a pairing. Plain ones show on the page; scores and internal statuses go
  // into the section's "Details for analysts".
  const notes: Array<[string, string]> = [];
  const techNotes: Array<[string, string]> = [];
  const note = (label: string, v: unknown, list = notes) => { const s = str(v); if (s) list.push([label, s]); };
  note('Reason, as the analysis words it', rec?.reason, techNotes);
  note('Match key', rec?.match_basis, techNotes);
  note('Third minus second reading', num(rec?.reading_delta_php) != null ? fmt.php(num(rec?.reading_delta_php), { unit: 'full' }) : null);
  const diffTags = (arr(rec?.diff_tags) ?? []).map(str).filter(Boolean) as string[];
  if (diffTags.length) notes.push(['How the names differ', diffTags.map((t) => t.replace(/_/g, ' ')).join(', ')]);
  const comparison = obj(rec?.comparison);
  const method = str(comparison?.method);
  note('How it was matched', method ? matchLabel(method) ?? method : null);
  const hfep = obj(rec?.record);
  note(papLabel(key) ?? 'What it pays for', hfep?.column_label ?? hfep?.column);
  note('Event code', hfep?.event, techNotes);
  note('Identity score (0–1)', num(rec?.identity_score) != null ? num(rec?.identity_score)!.toFixed(3) : null, techNotes);
  note('Segment overlap (0–1)', num(rec?.segment_overlap_ratio) != null ? num(rec?.segment_overlap_ratio)!.toFixed(3) : null, techNotes);
  note('Grouping flag', obj(rec?.road_group)?.flag, techNotes);
  note('Pairing method code', method, techNotes);
  note('Comparison status', comparison?.status, techNotes);
  note('Strict status', comparison?.strict_status, techNotes);
  note('Name similarity (0–1)', num(hfep?.similarity) != null ? num(hfep?.similarity)!.toFixed(3) : null, techNotes);

  // Source-tree paths: annex sides carry `path_labels`; also accept a flat string.
  const paths: Array<{ label: string; steps: string[] }> = [];
  const pushPath = (label: string, v: unknown) => {
    const list = arr(v);
    if (list) {
      const steps = list.map((x) => str(x) ?? str(obj(x)?.label)).filter(Boolean) as string[];
      if (steps.length) paths.push({ label, steps });
      return;
    }
    const s = str(v);
    if (s && s.includes('→')) paths.push({ label, steps: s.split('→').map((x) => x.trim()).filter(Boolean) });
  };
  for (const c of cards) {
    if (c.side) pushPath(c.label, c.side.path_labels ?? c.side.path);
  }
  pushPath('Record', rec?.path_labels ?? rec?.path);

  return (
    <>
      <HgabHeader crumb={`${DATASET_SHORT[key]} · project`} compiledMeta={house != null ? `${fmt.shortPhp(house)} House` : undefined} />
      <main className="nep-main">
        <div className="hgab-rec-head">
          <p className="hgab-rec-crumb" aria-label="Breadcrumb">
            <Link to={HGAB_ROOT}>The House bill, 2027</Link>
            <span className="sep">›</span>
            <Link to={datasetPath(key)}>{DATASET_SHORT[key]}</Link>
            <span className="sep">›</span>
            <Link to={datasetPath(key, 'projects')}>Projects</Link>
            <span className="sep">›</span>
            This line
          </p>
          <h1 className="hgab-rec-title">{row.title}</h1>
          <p className="hgab-rec-meta">
            {[row.program, row.pap, row.region, row.office && officeField(row.dataset, row.office)].filter(Boolean).join(' · ') || datasetMeta.label}
            <span className="nep-code" title="Line reference, for citing this line">{row.id}</span>
          </p>
          <div className="hgab-rec-labels">
            <StatusChip trace={row.trace} />
            {match && <span className="hgab-rec-label" title={row.house_match ? `Code: ${row.house_match}` : undefined}><em>How it was matched</em>{match}</span>}
            {reading && twoReadings && <span className="hgab-rec-label" title={row.reading_status ? `Code: ${row.reading_status}` : undefined}><em>Between the House votes</em>{reading}</span>}
            {api && <span className="hgab-rec-label" title={api.help}><em>DPWH website</em>{api.label}</span>}
            {row.confidence != null && (
              <span className="hgab-rec-label" title="How alike the two names are, from 0 to 1. A text measure, not a probability."><em>Name similarity</em>{row.confidence.toFixed(3)}</span>
            )}
            {row.zone && <span className="hgab-rec-label"><em>Funding</em>{zoneLabel(row.zone)}</span>}
            {row.length_m != null && <span className="hgab-rec-label" title="Worked out from the kilometre markers in the name"><em>Road length</em>{(row.length_m / 1000).toLocaleString('en-US', { maximumFractionDigits: 2 })} km</span>}
          </div>
          {(info.help || api?.help) && (
            <p className="hgab-rec-help">
              {info.help}{info.held && !/ranked lists/i.test(info.help) ? ' This unconfirmed match is counted under ‘In the House bill only’ and left out of the ranked lists of largest changes.' : ''}
              {api?.help ? ` ${api.help}` : ''}
            </p>
          )}
        </div>

        <div className="hgab-rec-cards">
          {cards.map((c) => <StageCard key={c.stage} card={c} row={row} docTitle={docTitle} open={evidence === c.stage} onToggle={() => setEvidence(evidence === c.stage ? null : c.stage)} />)}
          <div className={`hgab-rec-card is-delta ${delta == null ? 'is-empty' : ''}`.trim()}>
            <div className="hgab-rec-card-stage">
              Change
              <small>{twoReadings ? 'Latest House reading minus the NEP' : 'House bill minus the NEP'}</small>
            </div>
            {delta == null ? (
              <>
                <div className="hgab-rec-card-amt is-empty">—</div>
                <p className="hgab-rec-card-title">
                  {row.nep_php == null && house == null
                    ? 'Neither document lists an amount.'
                    : row.nep_php == null
                      ? 'No matching line was found in the NEP, so there is no difference to show. A House-only line is an insertion candidate: a lead to check, not a confirmed addition.'
                      : 'No matching line was found in the House bill, so there is no difference to show. An NEP-only line is a deletion candidate: a lead to check, not a confirmed removal.'}
                </p>
              </>
            ) : (
              <>
                <div className={`hgab-rec-card-amt ${delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : ''}`.trim()}>
                  {delta === 0 ? '0' : `${delta > 0 ? '+' : '−'}${fmt.shortPhp(Math.abs(delta))}`}
                </div>
                <div className="hgab-rec-card-exact">
                  {delta === 0
                    ? 'Same amount in both versions'
                    : `${delta > 0 ? '+' : '−'}${fmt.php(Math.abs(delta), { unit: 'full' })}${deltaPct != null ? ` · ${formatPct(deltaPct)}` : row.nep_php ? '' : ' · no NEP amount to compare'}`}
                </div>
                {info.group === 'scope_review' && (
                  <p className="hgab-rec-card-title">A different stretch of the same road: this difference is not counted as an increase or a reduction.</p>
                )}
              </>
            )}
          </div>
        </div>

        {open && open.doc && (
          <HgabEvidence docKey={open.doc} page={open.page} docTitle={docTitle(open.doc)} onClose={() => setEvidence(null)} />
        )}

        <SenateVersion k={key} id={row.id} house={house} />

        {/* DPWH lines: the project's own documents (Senate copies once redacted, DPWH Transparency files). */}
        {key === 'dpwh' && <HgabRecordDocuments projectId={row.id} />}

        {(flags.length > 0 || notes.length > 0 || techNotes.length > 0) && (
          <div className="hgab-rec-section">
            <SectionHead
              size="sm"
              eyebrow="For checking"
              headline={notes.length ? 'How this match was made' : `Marked for checking (${flags.length})`}
              dek="Marks show what a reviewer should look at. They do not show an error or anyone’s intent."
            />
            {flags.length > 0 && (
              <ul className="hgab-rec-flags">
                {flags.map((f) => (
                  <li className="hgab-rec-flag" key={f} title={`Code: ${f}`}>{flagLabel(f)}</li>
                ))}
              </ul>
            )}
            {notes.length > 0 && (
              <dl className="hgab-rec-kv" style={{ marginTop: flags.length ? 14 : 0, maxWidth: 820 }}>
                {notes.map(([k, v]) => (<div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>))}
              </dl>
            )}
            {(techNotes.length > 0 || flags.length > 0) && (
              <HgabDetails>
                <dl>
                  {flags.length > 0 && <><dt>Flag codes</dt><dd>{flags.map((f) => <code key={f} style={{ marginRight: 6 }}>{f}</code>)}</dd></>}
                  {techNotes.map(([k, v]) => (<div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>))}
                </dl>
              </HgabDetails>
            )}
          </div>
        )}

        {suggestions.length > 0 && (
          <div className="hgab-rec-section">
            <SectionHead
              size="sm"
              eyebrow="Not matched"
              headline={`${suggestions.length} similar line${suggestions.length === 1 ? '' : 's'} in the NEP`}
              dek="Lines with a similar name that the rules did not accept as a match. They add nothing to any total. Check them for a renamed or re-scoped version before reading this line as new."
            />
            <div className="nep-table-wrap">
              <table className="nep-table hgab-rec-sugg">
                <thead>
                  <tr>
                    <th className="num" title="How alike the names are, from 0 to 1. A text measure, not a probability.">Name similarity</th>
                    <th className="num" title="The matching rules' identity score, from 0 to 1">Match score</th>
                    <th className="nep-th-name">Line in the NEP</th>
                    <th className="num" title={STAGE_LABELS.nep.label}>{STAGE_LABELS.nep.short}</th>
                    <th>How it differs</th>
                    <th>Page</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.map((s, i) => {
                    const n = obj(s.nep) ?? s;
                    const page = num(n.pdf_page) ?? num(obj(n.source)?.pdf_page);
                    const tags = (arr(s.diff_tags) ?? []).map(str).filter(Boolean) as string[];
                    const where = [str(n.region), str(n.office), str(n.pap)].filter(Boolean).join(' · ');
                    return (
                      <tr key={str(n.id) ?? i}>
                        <td className="num">{num(s.confidence)?.toFixed(3) ?? '—'}</td>
                        <td className="num">{num(s.identity_score)?.toFixed(3) ?? '—'}</td>
                        <td className="nep-td-name">
                          {str(n.title) ?? '—'}
                          {where && <span className="nep-code">{where}</span>}
                          {str(n.id) && <span className="nep-code">{str(n.id)}</span>}
                        </td>
                        <td className="num"><Amt v={num(n.amount_php)} /></td>
                        <td>
                          <span className="hgab-rec-tags">{tags.map((t) => <span key={t}>{t.replace(/_/g, ' ')}</span>)}</span>
                        </td>
                        <td>
                          {page && nepDoc ? (
                            <span className="hgab-ds-pages">
                              <a href={pdfUrl(nepDoc, page)} target="_blank" rel="noopener">NEP p.{page}</a>
                            </span>
                          ) : <span className="hgab-ds-null">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {paths.length > 0 && (
          <div className="hgab-rec-section">
            <SectionHead size="sm" eyebrow="Where it sits" headline="Headings above this line" dek="The headings each document shows above this line, from the agency down." />
            {paths.map((p) => (
              <div key={p.label}>
                <p className="hgab-rec-path-stage">{p.label}</p>
                <ol className="hgab-rec-path">{p.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
              </div>
            ))}
          </div>
        )}

        <div className="hgab-rec-section">
          <p className="nep-hier-note">
            <Link to={datasetPath(key, 'projects')}>Back to all {DATASET_SHORT[key]} projects</Link>
          </p>
          <HgabDetails>
            <dl>
              <dt>Line reference</dt><dd><code>{row.id}</code></dd>
              <dt>Status code</dt><dd><code>{row.trace}</code></dd>
              <dt>Query</dt><dd><code>hgab/2027/{key}/projects.parquet</code>, read in the browser in {current.ms.toLocaleString()} ms</dd>
            </dl>
            <p style={{ marginTop: 10 }}>The full source record, as the analysis repository builds it:</p>
            <pre className="hgab-rec-json">{row.record == null ? 'No source record attached.' : typeof row.record === 'string' ? row.record : JSON.stringify(row.record, null, 2)}</pre>
          </HgabDetails>
        </div>

        <DisclaimerNotice compact />
      </main>
      <SiteFooter source={`SOURCE: HOUSE BILL 10858 VS NEP · FY 2027 · ${datasetMeta.agency.toUpperCase()}`} />
    </>
  );
}

function StageCard({
  card,
  row,
  docTitle,
  open,
  onToggle,
}: {
  card: Card;
  row: ProjectRecord;
  docTitle: (k: string | null) => string | null;
  open: boolean;
  onToggle: () => void;
}) {
  const s = card.side;
  const empty = card.amount == null && !s;
  const sideTitle = str(s?.title);
  const source = obj(s?.source);
  const printed = num(source?.printed_page) ?? num(s?.printed_page);
  const kv: Array<[string, string]> = [];
  const put = (k: string, v: unknown) => { const t = str(v); if (t) kv.push([k, t]); };
  put('Region', s?.region ?? (card.stage === 'nep' || !s ? row.region : null));
  put(row.dataset === 'dpwh' ? 'DPWH office' : 'Office', s?.office ?? (!s ? row.office : null));
  put('Program', s?.program ?? s?.program_group);
  put(row.dataset === 'nia' ? 'Sub-program' : 'Program line', s?.pap ?? s?.subprogram_label ?? s?.sub_program ?? (!s ? row.pap : null));
  put('Funding', zoneLabel(str(s?.zone) ?? (!s ? row.zone : null)));
  put('Category', s?.category);
  put('Sub-category', s?.subcategory);
  put('Province', s?.province);
  put('Line reference', s?.id);
  put('Type of line', typeof s?.record_kind === 'string' ? s.record_kind.replace(/_/g, ' ') : null);
  const evidence = str(s?.evidence);
  if (evidence) kv.push(['Checked against the scan', EVIDENCE_LABELS[evidence] ?? evidence.replace(/_/g, ' ')]);
  if (printed) kv.push(['Page number shown on the page', String(printed)]);
  const amounts = obj(s?.amounts_php);
  const members = arr(s?.records);
  const funding = obj(s?.funding_php);

  return (
    <div className={`hgab-rec-card is-${card.stage} ${empty ? 'is-empty' : ''}`.trim()}>
      <div className="hgab-rec-card-stage">{card.label}<small>{card.sub}</small></div>
      {card.amount == null ? (
        <>
          <div className="hgab-rec-card-amt is-empty">—</div>
          <div className="hgab-rec-card-exact">No such line in this document</div>
        </>
      ) : (
        <>
          <div className="hgab-rec-card-amt">{card.amount === 0 ? '₱0' : `₱${fmt.shortPhp(card.amount)}`}</div>
          <div className="hgab-rec-card-exact">{fmt.php(card.amount, { unit: 'full' })}</div>
        </>
      )}
      {sideTitle && sideTitle !== row.title && (
        <p className="hgab-rec-card-title" title="The name as this document lists it">“{sideTitle}”</p>
      )}
      {kv.length > 0 && (
        <dl className="hgab-rec-kv">
          {kv.map(([k, v]) => (<div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>))}
        </dl>
      )}
      {amounts && (
        <dl className="hgab-rec-kv">
          {Object.entries(amounts).map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}><dt>{k.replace(/_/g, ' ')}</dt><dd><Amt v={num(v)} /></dd></div>
          ))}
        </dl>
      )}
      {funding && (
        <dl className="hgab-rec-kv">
          {Object.entries(funding).map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}><dt>{k.replace(/_/g, ' ')} funding</dt><dd><Amt v={num(v)} /></dd></div>
          ))}
        </dl>
      )}
      {members && members.length > 1 && (
        <p className="hgab-rec-card-title">
          Grouped: {members.length} published lines share the same name and place
          {members.every((m) => num(obj(m)?.amount_php) != null)
            ? ` (${members.map((m) => fmt.shortPhp(num(obj(m)?.amount_php))).join(' + ')})`
            : ''}.
        </p>
      )}
      {card.note && <p className="hgab-rec-card-title">{card.note}</p>}
      <div className="hgab-rec-card-actions">
        {card.doc && card.page ? (
          <>
            <a href={pdfUrl(card.doc, card.page)} target="_blank" rel="noopener" title={docTitle(card.doc) ?? undefined}>
              Open page {card.page} ↗
            </a>
            <button type="button" aria-expanded={open} onClick={onToggle}>
              {open ? 'Hide the page' : 'Show the page here'}
            </button>
            {card.alt && (
              <a href={pdfUrl(card.alt.doc, card.alt.page)} target="_blank" rel="noopener" title={docTitle(card.alt.doc) ?? undefined}>
                {card.alt.label} ↗
              </a>
            )}
          </>
        ) : card.stage === 'api' ? (
          <span className="hgab-ds-null">Website listing · no page</span>
        ) : (
          <span className="hgab-ds-null">No page recorded</span>
        )}
      </div>
    </div>
  );
}

/** What the newest Senate version does to this House project: its amount, its name there, and a link to its page. */
function SenateVersion({ k, id, house }: { k: DatasetKey; id: string; house: number | null }) {
  const [v, setV] = useState<{ id: string; row: SenateProject | null } | null>(null);
  useEffect(() => {
    let live = true;
    runQuery(`SELECT * EXCLUDE (search_text) FROM read_parquet('${senateProjectsUrl(k)}') WHERE house_id = '${id.replace(/'/g, "''")}' LIMIT 1`)
      .then((r) => { if (live) setV({ id, row: r.rows[0] ? coerceSenateProject(r.rows[0] as Record<string, unknown>) : null }); })
      .catch(() => {});
    return () => { live = false; };
  }, [k, id]);
  const row = v?.id === id ? v.row : null;
  if (!row) return null;
  const st = SENATE_STATUS[statusOf(row)];
  const d = house != null ? row.senate_php - house : null;
  return (
    <div className="hgab-rec-section senate-rec-box">
      <SectionHead size="sm" eyebrow="Next stage" headline={`In the ${SENATE_DOC.label}`} />
      <p>
        <span className="hgab-chip senate-chip" style={{ ['--hgab-group' as string]: st.tone }}>{st.label}</span>{' '}
        <strong>{fmt.shortPhp(row.senate_php)}</strong>
        {d != null && d !== 0 && <> ({d > 0 ? '+' : '−'}{fmt.shortPhp(Math.abs(d))} vs the House bill)</>}. {st.help}
      </p>
      {row.renamed && <p className="senate-rename-full"><strong>Name in the Senate:</strong> {row.title}</p>}
      <p className="senate-refs">
        <Link to={senateRecordPath(k, row.id)}>This project in every Senate version →</Link>
        {row.senate_page && <a href={senatePdfUrl(row.senate_doc, row.senate_page)} target="_blank" rel="noreferrer">The Senate's page →</a>}
      </p>
    </div>
  );
}
