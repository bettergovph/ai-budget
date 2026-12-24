/**
 * `/senate/2027/double-appropriations` — Double appropriations in DPWH: the 50 pairs of DPWH lines in the Center for
 * National Budget's list (pp. 53-56), each followed from the NEP through the House bill to the latest Senate version
 * (Jason, 2026-12-14: "mark the ones doubled and the ones that were resolved and their state so the public will see the
 * explanation. We also need to indicate at what stage it became a duplicate if it's NEP, House, Senate so we know who
 * caused it").
 *
 * Data: `senate/2027/compare/double-appropriations.json` (scripts/senate-cr/build_double_appropriations.py, contract in
 * src/lib/senate-double.ts). Every amount links to its page in the source PDF; pages are shown as printed, the numbers
 * the CNB list cites.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { HgabDetails } from '../components/HgabBits';
import { SenateError, SenateHeader, SenateHero, SenateLoading, SenateNotice, SenateReviewBanner } from '../components/SenateBits';
import { dataUrl } from '../lib/data-url';
import { pdfUrl } from '../lib/hgab';
import { senatePdfUrl, senateRecordPath } from '../lib/senate';
import {
  DOUBLE_ORIGIN, DOUBLE_STATUS, SENATE_DOUBLE_CSV_NAME, SENATE_DOUBLE_CSV_PATH, SENATE_DOUBLE_TITLE, loadSenateDouble,
  type DoubleData, type DoubleLine, type DoublePair, type DoubleStage,
} from '../lib/senate-double';
import { senateVersion, versionDate } from '../lib/senate-versions';
import '../nep2027.css';
import '../hgab-fap.css';
import '../senate-double.css';

const peso = (n: number) => `₱${n.toLocaleString('en-PH')}`;
const millions = (n: number) => `₱${(n / 1e6).toLocaleString('en-PH', { maximumFractionDigits: 2 })}M`;
const lines = (n: number) => `${n} line${n === 1 ? '' : 's'}`;
const STAGES: DoubleStage[] = ['nep', 'house', 'senate'];

type Show = 'all' | 'still' | 'resolved';
const SHOW: { key: Show; label: string }[] = [
  { key: 'all', label: 'All pairs' },
  { key: 'still', label: 'Still double' },
  { key: 'resolved', label: 'Resolved' },
];
type From = 'cnb' | 'bettergov';
const SOURCES: { key: From; label: string }[] = [
  { key: 'cnb', label: 'CNB list' },
  { key: 'bettergov', label: 'Found by BetterGov' },
];
const isStill = (p: DoublePair) => p.status === 'still';
const isResolved = (p: DoublePair) => p.status !== 'still' && p.status !== 'named_apart';

/** Where the pair became double, in a sentence. */
function originText(p: DoublePair): string {
  if (p.origin === 'nep') return `The NEP already had both lines (${millions(p.stages.nep.php)} in all).`;
  if (p.origin === 'house') {
    return p.stages.nep.n === 1
      ? 'The NEP had one of the lines. The House added the second.'
      : 'Neither line is in the NEP. The House added both.';
  }
  return p.stages.house.n === 1
    ? 'The House bill had one of the lines. The Senate inserted the second.'
    : 'Neither line is in the NEP or the House bill. The Senate inserted both.';
}

/** Where the pair ends in the Senate version, in a sentence. */
function endText(p: DoublePair, vName: string): string {
  const left = p.lines.find((l) => (l.senate_php ?? 0) > 0);
  const house = p.lines.find((l) => (l.house_php ?? 0) > 0);
  switch (p.status) {
    case 'still': return `${vName} still funds ${lines(p.stages.senate.n)}: ${millions(p.stages.senate.php)} in all.`;
    case 'named_apart': return `${vName} still funds both lines (${millions(p.stages.senate.php)}), but names a different site for each.`;
    case 'senate_cut_one': return `The Senate cut ${p.stages.house.n - 1 === 1 ? 'one line' : `${p.stages.house.n - 1} lines`} to zero and kept one, at ${millions(left!.senate_php!)}.`;
    case 'senate_merged': return `The Senate left one line, at ${millions(left!.senate_php!)}.`;
    case 'senate_cut_all': return `The Senate cut ${p.stages.house.n > 2 ? `all ${p.stages.house.n} lines` : 'both lines'} to zero.`;
    case 'house_merged':
    case 'house_dropped': {
      const kept = house
        ? p.status === 'house_merged'
          ? `The House merged them into one line of ${millions(house.house_php!)}, their combined amount.`
          : `The House kept one line, at ${millions(house.house_php!)}.`
        : 'The House dropped both.';
      const then = !house ? '' : left ? ` ${vName} has it at ${millions(left.senate_php!)}.` : ' The Senate later cut that line too.';
      return kept + then;
    }
  }
}

/** Where the lines' printed coordinates put them, unless the note already says. */
function coordsText(p: DoublePair): string | null {
  if (p.coords_m == null || /coordinate|m apart/.test(p.note ?? '')) return null;
  const whose = p.coords_from_senate ? 'The Senate’s coordinates put' : 'The printed coordinates put';
  return p.coords_m <= 1 ? `${whose} the lines at the same spot.` : `${whose} the lines ${p.coords_m.toLocaleString('en-PH')} m apart.`;
}

function PageLink({ doc, page, offset }: { doc: string; page: number | null; offset: number }) {
  if (!page) return null;
  return <a className="sda-page" href={doc.startsWith('senate-') ? senatePdfUrl(doc, page) : pdfUrl(doc, page)} target="_blank" rel="noopener noreferrer">p.{page - offset}</a>;
}

function Amount({ l, stage, data }: { l: DoubleLine; stage: DoubleStage; data: DoubleData }) {
  const v = l[`${stage}_php`];
  const page = l[`${stage}_page`];
  const d = data.docs[stage];
  if (stage === 'senate') {
    if (v == null) return <span className="sda-none">not in the bill</span>;
    if (v === 0) return <><s className="sda-cut">cut to ₱0</s> <PageLink doc={d.key} page={page} offset={d.offset} /></>;
    return <>{peso(v)} {l.listed ? <PageLink doc={d.key} page={page} offset={d.offset} /> : <span className="sda-kept">kept, not in annex</span>}</>;
  }
  if (v == null || v === 0) return <span className="sda-none">—</span>;
  return <>{peso(v)} <PageLink doc={d.key} page={page} offset={d.offset} /></>;
}

const stageName = (st: DoubleStage, vShort: string) => (st === 'nep' ? 'NEP' : st === 'house' ? 'House bill' : `Senate, ${vShort}`);

/** One pair: a row per line, with the pair's name, where it became double, the result and what happened beside its lines. */
function PairRows({ p, data, vShort, vName }: { p: DoublePair; data: DoubleData; vShort: string; vName: string }) {
  const s = DOUBLE_STATUS[p.status];
  const n = p.lines.length;
  return (
    <tbody className={`sda-pair is-${s.tone}`} id={`pair-${p.n}`}>
      {p.lines.map((l, i) => {
        const line = (
          <td className="sda-line" data-label={i === 0 ? 'Lines' : undefined}>
            {l.record ? <Link to={senateRecordPath('dpwh', l.id)}>{l.title}</Link> : l.title}
            {l.senate_title && <span className="sda-sw">Senate wording: {l.senate_title}</span>}
            <span className="sda-sub">{l.office}{l.senate_status === 'added' ? ' · inserted by the Senate' : ''}{l.senate_status === 'nep_only' ? ' · dropped by the House' : ''}</span>
          </td>
        );
        const amounts = STAGES.map((st) => (
          <td key={st} className={`num sda-amt${p.stages[st].n >= 2 ? ' is-double' : ''}`} data-label={stageName(st, vShort)}>
            <Amount l={l} stage={st} data={data} />
          </td>
        ));
        if (i > 0) return <tr key={`${l.id}-${i}`} className="sda-more">{line}{amounts}</tr>;
        return (
          <tr key={`${l.id}-${i}`} className="sda-first">
            <td className="sda-n" rowSpan={n}>{p.n}</td>
            <td className="sda-name" rowSpan={n}>
              <b>{p.name}</b>
              <span className="sda-sub">{p.source === 'cnb' ? `CNB list p.${p.poster_page}` : 'Found by BetterGov'}</span>
            </td>
            {line}
            {amounts}
            <td className="sda-org" rowSpan={n} data-label="Became double in">
              <span className={`sda-origin is-${p.origin}`}>{p.origin === 'nep' ? 'NEP' : p.origin === 'house' ? 'House' : 'Senate'}</span>
            </td>
            <td className="sda-res" rowSpan={n} data-label="Result"><span className={`sda-badge is-${s.tone}`} title={s.label}>{s.short}</span></td>
            <td className="sda-why" rowSpan={n} data-label="What happened">
              {originText(p)} {endText(p, vName)}
              {p.note && <> {p.note}</>}
              {coordsText(p) && <> {coordsText(p)}</>}
            </td>
          </tr>
        );
      })}
    </tbody>
  );
}

export default function SenateDouble() {
  const [data, setData] = useState<DoubleData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    let live = true;
    loadSenateDouble().then((d) => { if (live) setData(d); }).catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);
  const show = (SHOW.find((s) => s.key === params.get('show'))?.key ?? 'all') as Show;
  const from = (['nep', 'house', 'senate'] as const).find((o) => o === params.get('from')) ?? null;
  const src = SOURCES.find((s) => s.key === params.get('src'))?.key ?? null;
  const set = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const shown = useMemo(
    () => (data?.pairs ?? []).filter((p) => (show === 'all' || (show === 'still' ? isStill(p) : isResolved(p))) && (!from || p.origin === from) && (!src || p.source === src)),
    [data, show, from, src],
  );

  if (error) return <SenateError message={error} />;
  if (!data) return <SenateLoading what={SENATE_DOUBLE_TITLE} />;
  const v = senateVersion(data.version);
  const vName = `The Senate’s ${v.short}`;
  const S = data.summary;
  const bs = (k: keyof typeof S.by_status) => S.by_status[k] ?? 0;
  const bySenate = bs('senate_cut_one') + bs('senate_merged') + bs('senate_cut_all');
  const byHouse = bs('house_merged') + bs('house_dropped');
  const crumb = 'Double appropriations';
  const count = (pred: (p: DoublePair) => boolean) => data.pairs.filter(pred).length;

  return (
    <>
      <SenateHeader crumb={crumb} />
      <SenateHero
        compact
        crumb={crumb}
        title={<>{SENATE_DOUBLE_TITLE}: {S.still.n} of {S.pairs} pairs are still funded twice in the Senate’s {v.short.toLowerCase()}</>}
        dek={
          <>
            A double appropriation is one project given budget twice in the same bill, on two lines. The Center for National Budget listed{' '}
            {S.by_source.cnb.n} such pairs of DPWH lines, and we found {S.by_source.bettergov.n} more in the NEP, the House bill and the Senate
            version. We followed each pair from the NEP through the House bill to {v.name}, to show where it became double and where it ends.{' '}
            {S.still.n} pairs still have both lines funded, {millions(S.still.php)} in all. If each pair is one project, the extra budget is{' '}
            {millions(S.still.smaller_php)}: the smaller line of each.
          </>
        }
        note={<>A pair is a reason to ask, not proof of wrongdoing: two lines with the same name can be two phases or two structures. The Senate’s documents don’t say why it changed a line.</>}
      />
      <main className="nep-main sda-main">
        <SenateReviewBanner compact />
        <p className="hgab-fa-asof">
          {v.label} ({versionDate(v)}) against House Bill 10858 and the FY2027 NEP. {S.by_source.cnb.n} pairs from “{data.source.title}”, pp.{' '}
          {data.source.pages}, by the {data.source.by}; {S.by_source.bettergov.n} found by BetterGov. Updated 24 December 2026.
        </p>

        <ul className="hgab-fa-tiles sda-tiles" aria-label="Where the pairs end">
          <li className="hgab-fa-tile sda-tile is-still"><b>{S.still.n}</b><span>Still double</span><small>{millions(S.still.php)} on both lines · {millions(S.still.smaller_php)} on the smaller line</small></li>
          <li className="hgab-fa-tile sda-tile is-fixed"><b>{bySenate}</b><span>Resolved by the Senate</span><small>{bs('senate_cut_one')} one line cut · {bs('senate_merged')} merged · {bs('senate_cut_all')} every line cut</small></li>
          <li className="hgab-fa-tile sda-tile is-fixed"><b>{byHouse}</b><span>Resolved by the House</span><small>NEP pairs: {bs('house_merged')} merged into one line, {bs('house_dropped')} with one line kept</small></li>
          <li className="hgab-fa-tile sda-tile is-apart"><b>{bs('named_apart')}</b><span>Named as two sites</span><small>Both funded; the Senate now names a different place for each</small></li>
        </ul>

        <section className="nep-section sda-section" aria-labelledby="sda-who">
          <h2 id="sda-who" className="sda-h2">
            Who made them double: the NEP {S.by_origin.nep.n}, the House {S.by_origin.house.n}, the Senate {S.by_origin.senate.n}
          </h2>
          <p className="sda-dek">
            A pair started at the first stage where both its lines had budget. The NEP is the President’s budget proposal, prepared by the
            Department of Budget and Management from the agencies’ requests. The House and then the Senate amend it.
          </p>
          <div className="nep-table-wrap">
            <table className="nep-table sda-who">
              <thead>
                <tr>
                  <th scope="col">Started in</th>
                  <th scope="col" className="num">Pairs</th>
                  <th scope="col" className="num">Still double, {v.short}</th>
                  <th scope="col" className="num">Resolved</th>
                  <th scope="col" className="num">From the CNB list</th>
                  <th scope="col" className="num">Found by BetterGov</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map((o) => (
                  <tr key={o}>
                    <td><button type="button" className="sda-linkbtn" onClick={() => set('from', from === o ? null : o)}>{DOUBLE_ORIGIN[o].label.replace('Started in the ', 'The ')}</button></td>
                    <td className="num" data-label="Pairs">{S.by_origin[o].n}</td>
                    <td className="num" data-label="Still double">{S.by_origin[o].still}</td>
                    <td className="num" data-label="Resolved">{count((p) => p.origin === o && isResolved(p))}</td>
                    <td className="num" data-label="CNB list">{S.by_origin[o].cnb}</td>
                    <td className="num" data-label="Found by BetterGov">{S.by_origin[o].bettergov}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="nep-section sda-section" aria-labelledby="sda-pairs">
          <h2 id="sda-pairs" className="sda-h2">The {S.pairs} pairs, stage by stage</h2>
          <p className="sda-dek">
            Every line of each pair, with its amount at each stage; red where two or more of the pair’s lines carry budget. Each name opens the line
            in the Senate section, and each page number opens the document at that page, numbered as printed, the same pages the CNB list cites. The CNB’s
            pairs come first, in the list’s order; then the ones we found, by the stage where they became double.
          </p>
          <div className="sda-filters" role="group" aria-label="Filter the pairs">
            {SHOW.map((s) => (
              <button key={s.key} type="button" className={show === s.key ? 'is-on' : ''} aria-pressed={show === s.key} onClick={() => set('show', s.key === 'all' ? null : s.key)}>
                {s.label} <span>{s.key === 'all' ? S.pairs : s.key === 'still' ? S.still.n : data.pairs.filter(isResolved).length}</span>
              </button>
            ))}
            <span className="sda-sep" aria-hidden="true" />
            {STAGES.map((o) => (
              <button key={o} type="button" className={from === o ? 'is-on' : ''} aria-pressed={from === o} onClick={() => set('from', from === o ? null : o)}>
                {DOUBLE_ORIGIN[o].label}
              </button>
            ))}
            <span className="sda-sep" aria-hidden="true" />
            {SOURCES.map((s) => (
              <button key={s.key} type="button" className={src === s.key ? 'is-on' : ''} aria-pressed={src === s.key} onClick={() => set('src', src === s.key ? null : s.key)}>
                {s.label} <span>{S.by_source[s.key].n}</span>
              </button>
            ))}
          </div>
          {shown.length ? (
            <div className="nep-table-wrap">
              <table className="nep-table sda-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Pair</th>
                    <th scope="col">Line</th>
                    <th scope="col" className="num">NEP</th>
                    <th scope="col" className="num">House bill</th>
                    <th scope="col" className="num">Senate, {v.short}</th>
                    <th scope="col">Became double</th>
                    <th scope="col">Result</th>
                    <th scope="col">What happened</th>
                  </tr>
                </thead>
                {shown.map((p) => <PairRows key={p.n} p={p} data={data} vShort={v.short} vName={vName} />)}
              </table>
            </div>
          ) : <p className="sda-dek">No pair matches these filters.</p>}
          <p className="sda-small">
            <a href={dataUrl(SENATE_DOUBLE_CSV_PATH)} download={SENATE_DOUBLE_CSV_NAME}>Download CSV</a> (every line, with printed and PDF pages)
          </p>
        </section>

        <section className="nep-section sda-section" aria-labelledby="sda-how">
          <h2 id="sda-how" className="sda-h2">How we read it</h2>
          <ul className="sda-how">
            <li>
              <b>{S.by_source.cnb.n} pairs are the CNB list’s.</b> We matched each of its lines to the NEP, the House bill and the Senate’s DPWH annex,
              and checked that our amounts add up to the totals the list prints for each of its three columns.
            </li>
            <li>
              <b>{S.by_source.bettergov.n} pairs we found</b> by comparing every DPWH line in the NEP, the House bill and the Senate version. We kept
              only strict matches, where both lines have budget at the same stage: the same project name once spelling and word forms are evened
              out; the same road with exactly the same chainage, in the same program; or the same barangay with coordinates within 5 m. We checked
              every one by hand and against its printed page. Looser matches, such as near-identical names, are not on this page.
            </li>
            <li>
              <b>Still double</b> means two lines of a pair both have budget in {v.name}. <b>Resolved</b> means only one line, or none, is left.
            </li>
            <li>
              <b>“Kept, not in annex.”</b> The Senate’s DPWH annex prints only the lines it changed. A House line it doesn’t print keeps its House
              amount, which is how the annex’s printed subtotals add up.
            </li>
            <li>
              <b>Not a finding.</b> Some pairs may be two separate structures that share a name. The Senate gave some lines coordinates or chainages,
              and the notes say when those tell the lines apart.
            </li>
          </ul>
          <h3 className="sda-h3">Changes to this page</h3>
          <ul className="sda-how">
            <li>
              <b>24 December 2026.</b> Pair #30 (Taysan) now shows the NEP’s ₱10M on its second line, NEP Volume II-B p. 608. The note
              already said the NEP had that line; no count changes.
            </li>
            <li>
              <b>14 December 2026.</b> Added {S.by_source.bettergov.n} pairs we found in our own data. A pair that the NEP made double and the House
              left with one line now counts as fixed by the House, even when the Senate later cut that line. One CNB pair moved: the Caubian Island
              seawall (#1), which the House merged into one line, was counted as removed by the Senate.
            </li>
          </ul>
          <HgabDetails>
            <p>
              Pages: the CNB list and the printed documents number NEP Volume II-B pages 4 lower than the PDF, and House Bill Volume I-C (third
              reading) pages 8 lower. The links open the right PDF page. Senate Annex A-5 pages are PDF pages. Three pairs (Guagua, Banga Pantar,
              Taysan) are two House lines that our DPWH project list shows as one row because they share a name and office. Here they are shown
              line by line, with amounts read from the pages.
            </p>
            <p>Checks run when the file was built (the build stops if one fails):</p>
            <ul className="hgab-fa-codes">
              {data.checks.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </HgabDetails>
        </section>

        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}
