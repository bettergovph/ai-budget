/**
 * `/senate/2027/explorer/:deptId`: one department in the Senate's versions.
 *
 *   1. What the Senate changes: a version's Annex A rows for the department (the newest first; a tab per version), by
 *      agency and activity (Jason, 2026-11-21: "the text is overwhelming especially the Annex A"): what changes and
 *      where on one line, the expense class as a tag, rows that share an activity under its name, long agencies
 *      folded after 12 rows.
 *   2. Every line: the House bill explorer's tree for the department with a column per Senate version (Jason,
 *      2026-12-09: "we will add a 2nd reading column in the table views"); "Change" and "only lines that differ"
 *      compare the newest with the House bill, and a line no version changes reads "Untouched".
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { KpiStrip } from '../components/Nep2027Bits';
import { ExTree } from '../components/HgabExplorerBits';
import {
  SenateError, SenateHeader, SenateHero, SenateLoading, SenateNotice, SenateReviewBanner, SignedChange,
} from '../components/SenateBits';
import * as fmt from '../lib/format';
import { pdfUrl } from '../lib/hgab';
import { explorerPath, loadExplorerDept, titleCase, type ExAgency, type ExDept } from '../lib/hgab-explorer';
import {
  SENATE_EXPLORER_ROOT, changeKpi, loadSenateExplorer, loadSenateLines, nameCase, senateLookup, senatePdfUrl,
  type SenateExplorerDept as SenateEx, type SenateLineRow, type SenateLines,
} from '../lib/senate';
import { SENATE_CURRENT, SENATE_PREVIOUS, SENATE_VERSIONS, versionDate, type SenateVersionKey } from '../lib/senate-versions';
import '../nep2027.css';
import '../hgab-explorer.css';

const ROW_NOTE: Record<string, string> = {
  new: 'Inserted',
  new_class: 'New expense class',
  unmatched: 'House line not found',
  ref_only: 'House amount differs from the bill',
  no_hb_table: '',
};

export default function SenateExplorerDept() {
  const { deptId = '' } = useParams();
  // Every version's Annex A rows and explorer amounts for the department (a version may not touch it: no file, no rows).
  const [state, setState] = useState<{
    id: string; lines: Partial<Record<SenateVersionKey, SenateLines>>; ex: Partial<Record<SenateVersionKey, SenateEx>>; dept: ExDept | null; err: string | null;
  } | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([
      Promise.all(SENATE_VERSIONS.map((v) => loadSenateLines(deptId, v.key).catch(() => null))),
      Promise.all(SENATE_VERSIONS.map((v) => loadSenateExplorer(deptId, v.key).catch(() => null))),
      loadExplorerDept(deptId).catch(() => null),
    ])
      .then(([ls, xs, dept]) => {
        if (!live) return;
        if (!ls[ls.length - 1]) throw new Error("Could not load this department's Senate changes");
        const lines: Partial<Record<SenateVersionKey, SenateLines>> = {};
        const ex: Partial<Record<SenateVersionKey, SenateEx>> = {};
        SENATE_VERSIONS.forEach((v, i) => {
          if (ls[i]) lines[v.key] = ls[i]!;
          if (xs[i]) ex[v.key] = xs[i]!;
        });
        setState({ id: deptId, lines, ex, dept, err: null });
      })
      .catch((e) => { if (live) setState({ id: deptId, lines: {}, ex: {}, dept: null, err: String(e?.message || e) }); });
    return () => { live = false; };
  }, [deptId]);
  const cur = state?.id === deptId ? state : null;
  const exNow = cur?.ex[SENATE_CURRENT.key] ?? null;
  const exPrev = SENATE_PREVIOUS ? cur?.ex[SENATE_PREVIOUS.key] ?? null : null;
  const lookup = useMemo(() => (exNow ? senateLookup(exNow) : undefined), [exNow]);
  const before = useMemo(
    () => (SENATE_PREVIOUS && exPrev ? [{ label: SENATE_PREVIOUS.short, lookup: senateLookup(exPrev) }] : []),
    [exPrev],
  );
  // Whose Annex A the box shows: the newest by default.
  const [annexOf, setAnnexOf] = useState<SenateVersionKey>(SENATE_CURRENT.key);
  const [showObjects, setShowObjects] = useState(false);
  const [changedOnly, setChangedOnly] = useState(false);
  const [q, setQ] = useState('');

  const nowLines = cur?.lines[SENATE_CURRENT.key];
  useEffect(() => {
    if (nowLines) document.title = `${titleCase(nowLines.name)}: the Senate, line by line · budget.bettergov.ph`;
  }, [nowLines]);

  if (cur?.err) return <SenateError message={cur.err} />;
  if (!cur || !nowLines) return <SenateLoading what="this department in the Senate" />;
  const { dept } = cur;
  const ex = exNow;
  const lines = cur.lines[annexOf] ?? { ...nowLines, rows: [] };
  const name = titleCase(nowLines.name);
  const crumb = (
    <>
      <Link to={SENATE_EXPLORER_ROOT}>Line by line</Link>
      <span className="hgab-crumb-sep" aria-hidden="true">·</span>
      <span className="hgab-crumb-here">{name}</span>
    </>
  );
  const house = ex?.house ?? dept?.house ?? 0;
  const senate = ex?.senate ?? null;
  const senatePrev = exPrev?.senate ?? null;
  const annexVersion = SENATE_VERSIONS.find((v) => v.key === annexOf)!;
  const annexKey = `senate-${annexOf}-annex-a`;
  // Expense-class rows (TOTAL repeats them); the object-of-expenditure view of the same money on request.
  const classRows = lines.rows.filter((r) => r.kind === 'class' && r.label.toUpperCase() !== 'TOTAL');
  const shownRows = lines.rows.filter((r) => (r.kind === 'class' && r.label.toUpperCase() !== 'TOTAL') || (showObjects && r.kind === 'object'));
  const byAgency = groupBy(shownRows, (r) => r.agency ?? name);

  return (
    <>
      <SenateHeader crumb={crumb} />
      <SenateHero
        compact
        crumb={crumb}
        title={`${name} in the Senate`}
        dek="What each Senate version changes in this department, then every House bill line with its amount in each version."
      />
      <main className="nep-main hgab-ex-main">
        <SenateReviewBanner compact />
        <div className={SENATE_PREVIOUS ? 'senate-kpi6' : 'senate-kpi5'}><KpiStrip
          items={[
            { label: 'NEP', value: dept?.nep ? fmt.shortPhp(dept.nep) : '—', sub: dept?.nep ? `₱${dept.nep.toLocaleString()}` : undefined },
            { label: 'House bill', value: fmt.shortPhp(house), sub: `₱${house.toLocaleString()}` },
            ...(SENATE_PREVIOUS ? [{ label: `Senate ${SENATE_PREVIOUS.short.toLowerCase()}`, value: senatePrev != null ? fmt.shortPhp(senatePrev) : '—', sub: senatePrev != null ? `₱${senatePrev.toLocaleString()}` : undefined }] : []),
            { label: `Senate ${SENATE_CURRENT.short.toLowerCase()}`, value: senate != null ? fmt.shortPhp(senate) : '—', sub: senate != null ? `₱${senate.toLocaleString()}` : undefined },
            changeKpi('vs House bill', senate, house, 'the House bill'),
            changeKpi('vs NEP', senate, dept?.nep || null, 'the NEP'),
          ]}
        /></div>

        <section className="nep-section senate-annex-box">
          <SectionHead
            size="sm"
            eyebrow="What the Senate changes"
            headline={classRows.length ? `${classRows.length.toLocaleString()} Senate ${classRows.length === 1 ? 'amendment' : 'amendments'} in the ${annexVersion.short.toLowerCase()}'s Annex A` : `No amendments to this department in the Senate's ${annexVersion.short.toLowerCase()}`}
            dek={`Each line ${annexVersion.name} changes, by agency and activity, beside the NEP. Each version states every amendment against the House bill. Tags: PS personnel, MOOE operating expenses, CO capital outlays. Page links open the House bill and the Senate's Annex A.`}
            right={
              <label className="nep-toggle">
                <input type="checkbox" checked={showObjects} onChange={(e) => setShowObjects(e.target.checked)} /> Also by object of expenditure
              </label>
            }
          />
          {SENATE_VERSIONS.length > 1 && (
            <div className="senate-version-switch" role="tablist" aria-label="Whose Annex A">
              <span className="senate-version-switch-label">Annex A of</span>
              {[...SENATE_VERSIONS].reverse().map((v) => (
                <button key={v.key} type="button" role="tab" aria-selected={v.key === annexOf} className={v.key === annexOf ? 'is-on' : ''}
                  onClick={() => setAnnexOf(v.key)}>
                  <b>{v.label}</b>
                  <span>{versionDate(v)} · {(cur.lines[v.key]?.rows.filter((r) => r.kind === 'class' && r.label.toUpperCase() !== 'TOTAL').length ?? 0).toLocaleString()} lines</span>
                </button>
              ))}
            </div>
          )}
          {[...byAgency.entries()].map(([agency, rows]) => (
            <AmendmentAgency key={`${annexOf}:${agency}`} agency={titleCase(agency)} rows={rows} single={byAgency.size === 1} annexKey={annexKey} label={annexVersion.short} />
          ))}
        </section>

        {dept && lookup && (
          <section className="nep-section">
            <SectionHead
              eyebrow="Every line, with the Senate amount"
              headline="The House bill’s lines with their Senate amounts"
              dek="The House bill's own tables, by agency, program, region and office, with each Senate version's amount for each line. A line a version does not change keeps its House bill amount; a line no version changes reads Untouched."
            />
            <div className="hgab-ex-controls">
              <input className="text-input nep-filter" type="search" placeholder="Find a program, activity, region or office…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search this department" />
              <label className="nep-toggle">
                <input type="checkbox" checked={changedOnly} onChange={(e) => setChangedOnly(e.target.checked)} /> Only lines the Senate changes
              </label>
            </div>
            {dept.agencies.map((a) => (
              <AgencyTree key={a.id} a={a} ex={ex} exPrev={exPrev} lookup={lookup} before={before} changedOnly={changedOnly} query={q} single={dept.agencies.length === 1} />
            ))}
            <p className="nep-provenance">
              <Link to={explorerPath(deptId)}>This department in the House bill, against the NEP</Link>
            </p>
          </section>
        )}
        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}

/** A region heading in a House bill path ("Region IX - Zamboanga Peninsula", "National Capital Region (NCR)"). */
const REGION_PART = /^(Region\b|National Capital Region|Cordillera|Negros Island|Bangsamoro|BARMM\b|Nationwide)/i;

/** What a row changes and where: the activity or project, and the region and office below it. */
function whatWhere(r: SenateLineRow): { what: string; where: string | null } {
  // The House bill's own path when matched (clean names); else the report's text above the row, whose lines wrap
  // mid-name, so its pieces are words of one name unless one is a region.
  const parts = r.hb_path ? r.hb_path.split(' > ') : (r.context ?? '').replace(/^\[|\]$/g, '').split(' > ');
  const at = parts.findIndex((x) => REGION_PART.test(x.trim()));
  const head = at > 0 ? parts.slice(0, at) : parts;
  const what = (r.hb_path ? head[head.length - 1] : head.join(' ')).replace(/^(Project\(s\)\s*)?(Locally-Funded Project\(s\)\s*)/i, '');
  const where = at > 0 ? parts.slice(at).filter((x, i, xs) => i === 0 || x !== xs[i - 1]).join(' · ') : null;
  return { what: nameCase((what || r.hb_label || r.label).trim()), where: where ? nameCase(where) : null };
}

const CLASS_TAG: Record<string, string> = { PS: 'PS', MOOE: 'MOOE', CO: 'CO', FINEX: 'FinEx' };

/** One agency's amendments: rows sharing an activity under its name, folded after FOLD rows. */
function AmendmentAgency({ agency, rows, single, annexKey, label }: { agency: string; rows: SenateLineRow[]; single: boolean; annexKey: string; label: string }) {
  const FOLD = 12;
  const [all, setAll] = useState(false);
  // The report's instruction ("Between lines 36 and 37, insert ...") once, at the first row it covers.
  const items = rows.map((r, k) => ({ r, ...whatWhere(r), instruction: r.instruction && r.instruction !== rows[k - 1]?.instruction ? r.instruction : null }));
  const groups: Array<{ what: string; items: typeof items }> = [];
  for (const it of items) {
    const g = groups[groups.length - 1];
    if (g && g.what === it.what) g.items.push(it);
    else groups.push({ what: it.what, items: [it] });
  }
  const classes = rows.filter((r) => r.kind === 'class');
  const net = classes.reduce((t, r) => t + (r.net ?? 0), 0);
  const house = classes.reduce((t, r) => t + (r.house ?? 0), 0);
  // Fold by rows shown, whole groups at a time.
  let shown = 0;
  const visible = all ? groups : groups.filter((g) => { const keep = shown < FOLD; shown += g.items.length; return keep; });
  const hidden = rows.length - visible.reduce((t, g) => t + g.items.length, 0);
  const sum = (xs: Array<number | null>) => (xs.some((x) => x != null) ? xs.reduce<number>((t, x) => t + (x ?? 0), 0) : null);
  return (
    <div className="hgab-ex-agency is-open senate-am">
      <header className="hgab-ex-agency-head">
        <span className="hgab-ex-agency-name">{single ? 'Senate amendments' : agency}</span>
        <span className="hgab-ex-agency-figs">
          <span>{classes.length.toLocaleString()} {classes.length === 1 ? 'line' : 'lines'}</span>
          <span title="The Senate's net change in these lines, vs the House bill"><SignedChange v={net} base={house || null} /></span>
        </span>
      </header>
      <div className="nep-table-wrap">
        <table className="nep-table hgab-ex-tree senate-am-table">
          <thead>
            <tr>
              <th className="nep-th-name">Line</th>
              <th className="num">NEP</th>
              <th className="num">House bill</th>
              <th className="num senate-col-senate">{label}</th>
              <th className="num" title="The Senate minus the House bill">vs House bill</th>
              <th className="num" title="The Senate minus the NEP">vs NEP</th>
              <th>Pages</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((g, gi) => {
              const grouped = g.items.length > 1;
              const cls = g.items.filter((x) => x.r.kind === 'class').map((x) => x.r);
              const gNep = sum(cls.map((r) => r.nep)), gHouse = sum(cls.map((r) => r.house)), gSenate = sum(cls.map((r) => r.senate));
              return [
                grouped && (
                  <tr key={`g${gi}`} className="senate-am-group">
                    <td className="hgab-ex-name">{g.what} <span className="senate-am-count">{g.items.length} lines</span></td>
                    <td className="num nep-td-base">{gNep != null ? fmt.shortPhp(gNep) : '—'}</td>
                    <td className="num">{gHouse != null ? fmt.shortPhp(gHouse) : '—'}</td>
                    <td className="num senate-col-senate">{gSenate != null ? fmt.shortPhp(gSenate) : '—'}</td>
                    <td className="num"><SignedChange v={gSenate != null && gHouse != null ? gSenate - gHouse : null} base={gHouse} /></td>
                    <td className="num"><SignedChange v={gSenate != null && gNep != null ? gSenate - gNep : null} base={gNep} /></td>
                    <td />
                  </tr>
                ),
                ...g.items.map((it, i) => (
                  <AmendmentRow key={`${gi}-${i}`} r={it.r} annexKey={annexKey} what={grouped ? null : g.what} where={it.where}
                    instruction={it.instruction} indent={grouped} />
                )),
              ];
            })}
          </tbody>
        </table>
      </div>
      {hidden > 0 && (
        <button type="button" className="senate-am-more" onClick={() => setAll(true)}>Show {hidden.toLocaleString()} more {hidden === 1 ? 'line' : 'lines'}</button>
      )}
    </div>
  );
}

function AmendmentRow({ r, what, where, instruction, indent, annexKey }: {
  r: SenateLineRow; what: string | null; where: string | null; instruction: string | null; indent: boolean; annexKey: string;
}) {
  const [doc, pdf, printed, line] = r.hb;
  const note = ROW_NOTE[r.status];
  const removed = r.deleted || (r.senate === 0 && (r.house ?? 0) > 0);
  // The class as a tag, unless the row's name is the class itself (a grouped row with no place).
  const tag = r.kind === 'object' || (!what && !where) ? null : (CLASS_TAG[r.label.toUpperCase()] ?? r.label);
  return (
    <tr className={`hgab-ex-line ${indent ? 'senate-am-in' : ''}`.trim()}>
      <td className="hgab-ex-name">
        <span className={removed ? 'senate-deleted' : undefined}>
          {r.kind === 'object' ? <span className="senate-am-obj">{r.label}</span> : (what ?? where ?? expense(r.label))}
        </span>
        {tag && <span className="senate-tag" title={expense(r.label)}>{tag}</span>}
        {removed && <span className="senate-tag is-removed">Removed</span>}
        {note && <span className={`senate-tag ${r.status === 'new' ? 'is-new' : ''}`.trim()}>{note}</span>}
        {what && where && <span className="senate-am-sub">{where}</span>}
        {instruction && <span className="senate-am-instr">{instruction}</span>}
      </td>
      <td className="num nep-td-base">
        {r.nep != null ? fmt.shortPhp(r.nep)
          : <span className="hgab-ds-null" title={r.house ? 'The NEP has no figure for this line at this level' : 'Not in the NEP'}>—</span>}
      </td>
      <td className="num">{r.house != null ? fmt.shortPhp(r.house) : <span className="hgab-ds-null">—</span>}</td>
      <td className="num senate-col-senate"><strong>{r.senate != null ? fmt.shortPhp(r.senate) : '—'}</strong></td>
      <td className="num"><SignedChange v={r.net} base={r.house} /></td>
      <td className="num"><SignedChange v={r.nep != null && r.senate != null ? r.senate - r.nep : null} base={r.nep} /></td>
      <td className="senate-am-refs">
        {doc && pdf ? (
          <a href={pdfUrl(doc, pdf)} target="_blank" rel="noreferrer" title={`House bill page ${printed ?? ''}${line ? `, line ${line}` : ''}`}>HB {printed ?? pdf}</a>
        ) : printed ? (
          <span title="The House bill page the report cites">HB {printed}</span>
        ) : null}
        <a href={senatePdfUrl(annexKey, r.senate_page)} target="_blank" rel="noreferrer" title="The page of the Senate's Annex A that prints this amendment">Senate {r.senate_page}</a>
      </td>
    </tr>
  );
}

function AgencyTree({ a, ex, exPrev, lookup, before, changedOnly, query, single }: {
  a: ExAgency; ex: SenateEx | null; exPrev: SenateEx | null; lookup: ReturnType<typeof senateLookup>;
  before: Array<{ label: string; lookup: ReturnType<typeof senateLookup> }>; changedOnly: boolean; query: string; single: boolean;
}) {
  const s = ex?.agencies[a.id];
  const sp = exPrev?.agencies[a.id];
  const [open, setOpen] = useState<boolean | null>(null);
  const touched = !!(s?.lines_delta || s?.above || s?.new_lines || sp?.lines_delta || sp?.above || sp?.new_lines);
  const isOpen = open ?? (single || query.trim().length > 0 || !!s?.lines_delta || !!sp?.lines_delta);
  if (changedOnly && s && !touched && !query) return null;
  return (
    <section className={`hgab-ex-agency ${isOpen ? 'is-open' : ''}`.trim()}>
      <header className="hgab-ex-agency-head">
        <button type="button" className="hgab-ex-agency-toggle" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
          <span className="hgab-ex-caret" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
          <span className="hgab-ex-agency-name">{titleCase(a.name)}</span>
        </button>
        <span className="hgab-ex-agency-figs">
          <span><span className="hgab-ex-fig-label">NEP</span> {a.nep ? fmt.shortPhp(a.nep) : '—'}</span>
          <span><span className="hgab-ex-fig-label">House bill</span> {fmt.shortPhp(a.house)}</span>
          {SENATE_PREVIOUS && <span><span className="hgab-ex-fig-label">{SENATE_PREVIOUS.short}</span> {sp?.senate != null ? fmt.shortPhp(sp.senate) : '—'}</span>}
          <span><span className="hgab-ex-fig-label">{SENATE_CURRENT.short}</span> <strong>{s?.senate != null ? fmt.shortPhp(s.senate) : '—'}</strong></span>
          {s?.senate != null && <span title="vs the House bill"><SignedChange v={s.senate - a.house} base={a.house} /></span>}
          {s?.senate != null && a.nep > 0 && <span title="vs the NEP"><span className="hgab-ex-fig-label">vs NEP</span> <SignedChange v={s.senate - a.nep} base={a.nep} /></span>}
        </span>
      </header>
      {!!s?.new_lines && (
        <p className="hgab-ex-nepname">
          {s.new_lines > 0 ? '+' : '−'}{fmt.shortPhp(Math.abs(s.new_lines))} of the Senate total is in lines the House bill does not have
          (see the amendments above).
        </p>
      )}
      {isOpen && <ExTree nodes={a.tree} changedOnly={changedOnly} query={query} openDepth={single ? 2 : 1} senate={lookup}
        senateLabel={SENATE_CURRENT.short} senateBefore={before} compare="house" />}
    </section>
  );
}

function expense(label: string): string {
  const u = label.toUpperCase();
  return u === 'PS' ? 'Personnel services' : u === 'MOOE' ? 'Maintenance and other operating expenses'
    : u === 'CO' ? 'Capital outlays' : u === 'FINEX' ? 'Financial expenses' : label;
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(x);
  }
  return m;
}
