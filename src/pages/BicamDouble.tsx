/**
 * `/bicam/2027/double-appropriations` — Double appropriations in DPWH, followed into the bicam (Jason, 2026-12-23: "Let's
 * add the duplicates page like the one we have in the senate but make one for the bicam"): the Senate page's pairs
 * (SenateDouble.tsx: the Center for National Budget's 50 and the 66 we found), each line with its amount in the
 * bicameral conference committee report, and the pairs that became double in the bicam.
 *
 * Data: `bicam/2027/double-appropriations.json` (scripts/bicam/build_double.py, contract in src/lib/bicam-double.ts).
 * Every amount links to its page in the source PDF; pages are shown as printed (the NEP, House and bicam documents
 * number their pages lower than the PDF; the Senate annex's are PDF pages).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { HgabDetails } from '../components/HgabBits';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice } from '../components/BicamBits';
import { dataUrl } from '../lib/data-url';
import { pdfUrl } from '../lib/hgab';
import { senatePdfUrl } from '../lib/senate';
import { bicamDocUrl } from '../lib/bicam-section';
import { PROGRAM_DEPT, bicamItemPath } from '../lib/bicam-programs';
import { SENATE_DOUBLE_ROOT } from '../lib/senate-double';
import {
  BICAM_DOUBLE_CSV_NAME, BICAM_DOUBLE_CSV_PATH, BICAM_DOUBLE_ORIGIN, BICAM_DOUBLE_STATUS, BICAM_DOUBLE_TITLE, DOUBLE_IN_BICAM, loadBicamDouble,
  type BicamDoubleData, type BicamDoubleLine, type BicamDoublePair, type BicamDoubleStage,
} from '../lib/bicam-double';
import '../nep2027.css';
import '../hgab-fap.css';
import '../senate-double.css';
import '../bicam-double.css';

const peso = (n: number) => `₱${n.toLocaleString('en-PH')}`;
const millions = (n: number) => `₱${(n / 1e6).toLocaleString('en-PH', { maximumFractionDigits: 2 })}M`;
const billions = (n: number) => `₱${(n / 1e9).toLocaleString('en-PH', { maximumFractionDigits: 2 })}B`;
const short = (n: number) => (n >= 1e9 ? billions(n) : millions(n));
const lines = (n: number) => `${n} line${n === 1 ? '' : 's'}`;
const STAGES: BicamDoubleStage[] = ['nep', 'house', 'senate', 'bicam'];
const STAGE_NAME: Record<BicamDoubleStage, string> = { nep: 'NEP', house: 'House bill', senate: 'Senate version', bicam: 'Bicam report' };

type Show = 'all' | 'double' | 'again' | 'fixed' | 'apart';
const SHOW: { key: Show; label: string }[] = [
  { key: 'all', label: 'All pairs' },
  { key: 'double', label: 'Double in the bicam' },
  { key: 'again', label: 'Double again' },
  { key: 'fixed', label: 'Fixed' },
  { key: 'apart', label: 'Worded apart' },
];
type From = 'cnb' | 'bettergov';
const SOURCES: { key: From; label: string }[] = [
  { key: 'cnb', label: 'CNB list' },
  { key: 'bettergov', label: 'Found by BetterGov' },
];
const isDouble = (p: BicamDoublePair) => DOUBLE_IN_BICAM.has(p.status);
const isFixed = (p: BicamDoublePair) => ['fixed', 'gone'].includes(BICAM_DOUBLE_STATUS[p.status].tone);
const isApart = (p: BicamDoublePair) => p.status === 'named_apart';
const funded = (p: BicamDoublePair) => p.lines.filter((l) => (l.bicam_php ?? 0) > 0);

/** Where the pair became double, in a sentence. */
function originText(p: BicamDoublePair): string {
  if (p.origin === 'nep') return `The NEP already had both lines (${millions(p.stages.nep.php)} in all).`;
  if (p.origin === 'house') {
    return p.stages.nep.n === 1 ? 'The NEP had one of the lines. The House added the second.' : 'Neither line is in the NEP. The House added both.';
  }
  if (p.origin === 'senate') {
    return p.stages.house.n === 1
      ? 'The House bill had one of the lines. The Senate inserted the second.'
      : 'Neither line is in the NEP or the House bill. The Senate inserted both.';
  }
  return 'No version before the bicam funded both lines.';
}

/** How a line the bicam funds got there, from its amounts in the versions before. */
function pathText(l: BicamDoubleLine): string {
  if ((l.senate_php ?? 0) > 0) return (l.house_php ?? 0) > 0 ? 'kept from the Senate version' : 'a Senate insertion';
  if ((l.house_php ?? 0) > 0) return 'a House line the Senate cut, restored from House';
  if ((l.nep_php ?? 0) > 0) return 'a NEP line, restored from NEP';
  return 'only in the bicam report';
}

/** How the Senate (or the House) had fixed a pair the bicam made double again. */
function fixedBefore(p: BicamDoublePair): string {
  switch (p.senate_result) {
    case 'senate_cut_one': return 'The Senate cut it to one line.';
    case 'senate_merged': return 'The Senate left one line.';
    case 'senate_cut_all': return 'The Senate cut every line.';
    case 'house_merged':
    case 'house_dropped': return 'The House left one line.';
    default: return '';
  }
}

/** Where the pair ends in the bicam, in a sentence or two. */
function endText(p: BicamDoublePair): string {
  const on = funded(p);
  const all = on.reduce((s, l) => s + (l.bicam_php ?? 0), 0);
  const paths = on.map((l) => `${millions(l.bicam_php!)}, ${pathText(l)}`).join('; ');
  const senateLeft = p.lines.find((l) => (l.senate_php ?? 0) > 0);
  const bicamNow = on.length === 0 ? 'The bicam funds none of the lines.' : on.length === 1 ? `The bicam funds one line, at ${millions(on[0].bicam_php!)}.` : '';
  switch (p.status) {
    case 'still': return `The bicam still funds ${lines(on.length)}: ${millions(all)} in all.`;
    case 'redoubled': return `${fixedBefore(p)} The bicam funds ${lines(on.length)} again, ${millions(all)} in all: ${paths}.`;
    case 'bicam_new': return `The bicam funds both, ${millions(all)} in all: ${paths}.`;
    case 'named_apart': return `The bicam funds both (${millions(all)}): ${paths}.`;
    case 'bicam_cut_one': return `The Senate version still funded ${lines(p.stages.senate.n)}. ${bicamNow}`;
    case 'bicam_merged': return `The Senate version still funded ${lines(p.stages.senate.n)}. The bicam funds one line, at ${millions(on[0].bicam_php!)}, more than the Senate gave it (${millions(on[0].senate_php ?? 0)}).`;
    case 'bicam_cut_all': return `The Senate version still funded ${lines(p.stages.senate.n)}. The bicam funds none of them.`;
    case 'senate_cut_one': return `The Senate cut it to one line${senateLeft ? `, at ${millions(senateLeft.senate_php!)}` : ''}. ${bicamNow}`;
    case 'senate_merged': return `The Senate left one line${senateLeft ? `, at ${millions(senateLeft.senate_php!)}` : ''}. ${bicamNow}`;
    case 'senate_cut_all': return `The Senate cut every line. ${on.length ? `The bicam put one back, at ${millions(on[0].bicam_php!)}.` : 'The bicam funds none.'}`;
    case 'house_merged': return `The House merged them into one line, at their combined amount. ${bicamNow}`;
    case 'house_dropped': return `The House kept one line, or none. ${bicamNow}`;
  }
}

/** Where the lines' printed coordinates put them, unless the note already says. */
function coordsText(p: BicamDoublePair): string | null {
  if (p.coords_m == null || /coordinate|m apart/.test(p.note ?? '')) return null;
  return p.coords_m <= 1 ? 'The printed coordinates put the lines at the same spot.' : `The printed coordinates put the lines ${p.coords_m.toLocaleString('en-PH')} m apart.`;
}

function PageLink({ doc, page, offset }: { doc: string; page: number | null; offset: number }) {
  if (!page) return null;
  const href = doc.startsWith('senate-') ? senatePdfUrl(doc, page) : doc.startsWith('gaa') ? bicamDocUrl(doc, page) : pdfUrl(doc, page);
  return <a className="sda-page" href={href} target="_blank" rel="noopener noreferrer">p.{page - offset}</a>;
}

function Amount({ l, stage, data }: { l: BicamDoubleLine; stage: BicamDoubleStage; data: BicamDoubleData }) {
  const v = l[`${stage}_php`];
  const page = l[`${stage}_page`];
  const d = data.docs[stage];
  if (stage === 'senate') {
    if (v == null) return <span className="sda-none">not in the bill</span>;
    if (v === 0) return <><s className="sda-cut">cut to ₱0</s> <PageLink doc={d.key} page={page} offset={d.offset} /></>;
    return <>{peso(v)} {l.listed ? <PageLink doc={d.key} page={page} offset={d.offset} /> : <span className="sda-kept">kept, not in annex</span>}</>;
  }
  if (stage === 'bicam') {
    if (v == null) return <span className="sda-none">not in the report</span>;
    if (v === 0) return <span className="sda-none">not funded</span>;
    return <>{peso(v)} <PageLink doc={d.key} page={page} offset={d.offset} /></>;
  }
  if (v == null || v === 0) return <span className="sda-none">—</span>;
  return <>{peso(v)} <PageLink doc={d.key} page={page} offset={d.offset} /></>;
}

/** One pair: a row per line, with the pair's name, where it became double, the result and what happened beside its lines. */
function PairRows({ p, data }: { p: BicamDoublePair; data: BicamDoubleData }) {
  const s = BICAM_DOUBLE_STATUS[p.status];
  const n = p.lines.length;
  return (
    <tbody className={`sda-pair is-${s.tone}`} id={`pair-${p.n}`}>
      {p.lines.map((l, i) => {
        const tags = [
          l.senate_status === 'added' ? 'inserted by the Senate' : null,
          l.bicam_move === 'added' ? 'only in the bicam report' : null,
          l.senate_status === 'nep_only' ? (l.bicam_move === 'put_back_nep' ? 'dropped by the House, restored from NEP by the bicam' : 'dropped by the House') : null,
        ].filter(Boolean);
        const line = (
          <td className="sda-line" data-label={i === 0 ? 'Lines' : undefined}>
            {l.bicam_id && l.bicam_php != null ? <Link to={bicamItemPath(PROGRAM_DEPT.dpwh, `dpwh:${l.bicam_id}`)}>{l.title}</Link> : l.title}
            {l.senate_title && <span className="sda-sw">Senate wording: {l.senate_title}</span>}
            {l.bicam_reworded && l.bicam_title && <span className="sda-sw bda-bw">Bicam wording: {l.bicam_title}</span>}
            <span className="sda-sub">{[l.office, ...tags].join(' · ')}</span>
          </td>
        );
        const amounts = STAGES.map((st) => (
          <td key={st} className={`num sda-amt${st === 'bicam' ? ' bda-amt-bicam' : ''}${p.stages[st].n >= 2 ? ' is-double' : ''}`} data-label={STAGE_NAME[st]}>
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
              <span className={`sda-origin is-${p.origin}`}>{BICAM_DOUBLE_ORIGIN[p.origin].short}</span>
            </td>
            <td className="sda-res" rowSpan={n} data-label="Result"><span className={`sda-badge is-${s.tone}`} title={s.label}>{s.short}</span></td>
            <td className="sda-why" rowSpan={n} data-label="What happened">
              {originText(p)} {endText(p)}
              {p.note && <> {p.note}</>}
              {coordsText(p) && <> {coordsText(p)}</>}
            </td>
          </tr>
        );
      })}
    </tbody>
  );
}

/** How many of the page's pairs each version funds twice: a bar per stage, the bicam's in its colour. */
function StageBars({ data }: { data: BicamDoubleData }) {
  const rows = STAGES.map((st) => {
    // The Senate and the bicam as their pages count: a pair worded apart isn't counted as double.
    const ps = data.pairs.filter((p) =>
      st === 'bicam' ? isDouble(p) : st === 'senate' ? p.stages.senate.n >= 2 && p.senate_result !== 'named_apart' : p.stages[st].n >= 2);
    return { st, n: ps.length, php: ps.reduce((s, p) => s + p.stages[st].php, 0) };
  });
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <figure className="bda-stages" aria-labelledby="bda-stages-cap">
      <figcaption id="bda-stages-cap">Pairs funded twice, version by version (of the {data.summary.pairs} on this page)</figcaption>
      <ul>
        {rows.map((r) => (
          <li key={r.st} className={r.st === 'bicam' ? 'is-bicam' : undefined}>
            <span className="bda-stage-name">{STAGE_NAME[r.st]}</span>
            <span className="bda-stage-bar" aria-hidden="true"><i style={{ width: `${(r.n / max) * 100}%` }} /></span>
            <span className="bda-stage-val"><b>{r.n}</b> pairs · {billions(r.php)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export default function BicamDouble() {
  const [data, setData] = useState<BicamDoubleData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    let live = true;
    loadBicamDouble().then((d) => { if (live) setData(d); }).catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);
  const show = (SHOW.find((s) => s.key === params.get('show'))?.key ?? 'all') as Show;
  const from = STAGES.find((o) => o === params.get('from')) ?? null;
  const src = SOURCES.find((s) => s.key === params.get('src'))?.key ?? null;
  const set = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const shown = useMemo(
    () => (data?.pairs ?? []).filter((p) =>
      (show === 'all' || (show === 'double' ? isDouble(p) : show === 'again' ? p.status === 'redoubled' : show === 'fixed' ? isFixed(p) : isApart(p)))
      && (!from || p.origin === from) && (!src || p.source === src)),
    [data, show, from, src],
  );

  if (error) return <BicamError message={error} />;
  if (!data) return <BicamLoading what={BICAM_DOUBLE_TITLE} />;
  const S = data.summary;
  const bs = (k: keyof typeof S.by_status) => S.by_status[k] ?? 0;
  const byBicam = bs('bicam_cut_one') + bs('bicam_merged') + bs('bicam_cut_all');
  const before = bs('senate_cut_one') + bs('senate_merged') + bs('senate_cut_all') + bs('house_merged') + bs('house_dropped');
  const newPairs = data.pairs.filter((p) => p.origin === 'bicam');
  const again = data.pairs.filter((p) => p.status === 'redoubled');
  // The lines those pairs had lost in the Senate version that the bicam funds.
  const putBack = again.flatMap((p) => p.lines.filter((l) => (l.bicam_php ?? 0) > 0 && !((l.senate_php ?? 0) > 0)));
  const atHouse = putBack.filter((l) => l.bicam_php === l.house_php).length;
  const count = (pred: (p: BicamDoublePair) => boolean) => data.pairs.filter(pred).length;
  const crumb = 'Double appropriations';

  return (
    <>
      <BicamHeader crumb={crumb} />
      <BicamHero
        compact
        crumb={crumb}
        title={BICAM_DOUBLE_TITLE}
        dek={
          <>
            A double appropriation is one project given budget twice in the same bill, on two lines. The bicam report funds {S.still.n} of
            the {S.pairs} pairs we follow twice, {billions(S.still.php)} in all. The Senate’s version funded {S.senate_still.n} twice.
          </>
        }
        note={<>A pair is a reason to ask, not proof of wrongdoing: two lines with the same name can be two phases or two structures. The report doesn’t say why the bicam changed a line.</>}
      />
      <main className="nep-main sda-main bda-main">
        <p className="hgab-fa-asof">
          The bicameral conference committee report (ratified 23 December 2026) against the Senate’s third reading, House Bill 10858 and the FY2027
          NEP. {S.by_source.cnb.n} pairs from “{data.source.title}”, pp. {data.source.pages}, by the {data.source.by}; {S.by_source.bettergov.n} found
          by BetterGov, {newPairs.length} of them in the bicam report. The <Link to={SENATE_DOUBLE_ROOT}>Senate page</Link> follows the same pairs to the
          Senate’s version. Updated 23 December 2026.
        </p>

        <StageBars data={data} />

        <ul className="hgab-fa-tiles sda-tiles" aria-label="Where the pairs end">
          <li className="hgab-fa-tile sda-tile is-still">
            <b>{S.still.n}</b><span>Double in the bicam</span>
            <small>{bs('still')} still double · {bs('redoubled')} double again · {bs('bicam_new')} new · {short(S.still.php)} on every line, {short(S.still.smaller_php)} on the smaller</small>
          </li>
          <li className="hgab-fa-tile sda-tile is-fixed"><b>{byBicam}</b><span>Fixed by the bicam</span><small>Double in the Senate version: {bs('bicam_cut_one')} with one line cut, {bs('bicam_merged')} with one line left at a higher amount</small></li>
          <li className="hgab-fa-tile sda-tile is-fixed"><b>{before}</b><span>Fixed before the bicam</span><small>By the House or the Senate; the bicam funds one line or none</small></li>
          <li className="hgab-fa-tile sda-tile is-apart"><b>{bs('named_apart')}</b><span>Worded apart</span><small>Both funded, but worded as different works</small></li>
        </ul>

        <section className="nep-section sda-section" aria-labelledby="bda-again">
          <h2 id="bda-again" className="sda-h2">{again.length} pairs the Senate had fixed are double again</h2>
          <p className="sda-dek">
            The Senate cut {again.filter((p) => p.senate_result !== 'senate_merged').length} of them to one line or none
            {again.some((p) => p.senate_result === 'senate_merged') && <>, and left {again.filter((p) => p.senate_result === 'senate_merged').length} as one line</>}. The bicam
            put {putBack.length} cut lines back, {atHouse === putBack.length ? 'each at its House amount' : `${atHouse} of them at their House amounts`}:{' '}
            {short(again.reduce((s, p) => s + p.stages.bicam.php, 0))} on these pairs’ lines in all.{' '}
            <button type="button" className="sda-linkbtn" onClick={() => { set('show', 'again'); document.getElementById('bda-pairs')?.scrollIntoView(); }}>See them in the list</button>.
          </p>
        </section>

        <section className="nep-section sda-section" aria-labelledby="sda-who">
          <h2 id="sda-who" className="sda-h2">
            Who made them double: the NEP {S.by_origin.nep.n}, the House {S.by_origin.house.n}, the Senate {S.by_origin.senate.n}, the bicam {S.by_origin.bicam.n}
          </h2>
          <p className="sda-dek">
            A pair started at the first stage where both its lines had budget. The NEP is the President’s budget proposal, prepared by the Department of
            Budget and Management from the agencies’ requests. The House and then the Senate amend it, and the bicameral conference committee settles one
            text from the two.
          </p>
          <div className="nep-table-wrap">
            <table className="nep-table sda-who bda-who">
              <thead>
                <tr>
                  <th scope="col">Started in</th>
                  <th scope="col" className="num">Pairs</th>
                  <th scope="col" className="num">Double in the bicam</th>
                  <th scope="col" className="num">Fixed</th>
                  <th scope="col" className="num">From the CNB list</th>
                  <th scope="col" className="num">Found by BetterGov</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map((o) => (
                  <tr key={o}>
                    <td><button type="button" className="sda-linkbtn" onClick={() => set('from', from === o ? null : o)}>{BICAM_DOUBLE_ORIGIN[o].label.replace('Started in the ', 'The ')}</button></td>
                    <td className="num" data-label="Pairs">{S.by_origin[o].n}</td>
                    <td className="num" data-label="Double in the bicam">{S.by_origin[o].still}</td>
                    <td className="num" data-label="Fixed">{count((p) => p.origin === o && isFixed(p))}</td>
                    <td className="num" data-label="CNB list">{S.by_origin[o].cnb}</td>
                    <td className="num" data-label="Found by BetterGov">{S.by_origin[o].bettergov}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="nep-section sda-section" aria-labelledby="bda-pairs">
          <h2 id="bda-pairs" className="sda-h2">The {S.pairs} pairs, stage by stage</h2>
          <p className="sda-dek">
            Every line of each pair, with its amount at each stage; red where two or more of the pair’s lines carry budget. Each name opens the line in
            the bicam Browser, and each page number opens the document at that page, numbered as printed. The CNB’s pairs come first, in the list’s
            order; then the ones we found, with the ones from the bicam report last.
          </p>
          <div className="sda-filters" role="group" aria-label="Filter the pairs">
            {SHOW.map((s) => (
              <button key={s.key} type="button" className={show === s.key ? 'is-on' : ''} aria-pressed={show === s.key} onClick={() => set('show', s.key === 'all' ? null : s.key)}>
                {s.label} <span>{s.key === 'all' ? S.pairs : s.key === 'double' ? S.still.n : s.key === 'again' ? again.length : s.key === 'fixed' ? count(isFixed) : count(isApart)}</span>
              </button>
            ))}
            <span className="sda-sep" aria-hidden="true" />
            {STAGES.map((o) => (
              <button key={o} type="button" className={from === o ? 'is-on' : ''} aria-pressed={from === o} onClick={() => set('from', from === o ? null : o)}>
                {BICAM_DOUBLE_ORIGIN[o].label}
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
              <table className="nep-table sda-table bda-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Pair</th>
                    <th scope="col">Line</th>
                    <th scope="col" className="num">NEP</th>
                    <th scope="col" className="num">House bill</th>
                    <th scope="col" className="num">Senate version</th>
                    <th scope="col" className="num bda-th-bicam">Bicam report</th>
                    <th scope="col">Became double</th>
                    <th scope="col">Result</th>
                    <th scope="col">What happened</th>
                  </tr>
                </thead>
                {shown.map((p) => <PairRows key={p.n} p={p} data={data} />)}
              </table>
            </div>
          ) : <p className="sda-dek">No pair matches these filters.</p>}
          <p className="sda-small">
            <a href={dataUrl(BICAM_DOUBLE_CSV_PATH)} download={BICAM_DOUBLE_CSV_NAME}>Download CSV</a> (every line, with the bicam’s printed wording and printed and PDF pages)
          </p>
        </section>

        <section className="nep-section sda-section" aria-labelledby="sda-how">
          <h2 id="sda-how" className="sda-h2">How we read it</h2>
          <ul className="sda-how">
            <li>
              <b>The Senate page’s {S.pairs - newPairs.length} pairs</b> ({S.by_source.cnb.n} from the CNB list, the rest found by BetterGov), each followed into the
              bicam report. We found every line the report funds in the report itself: its amount on its page, and the printed line that carries its
              place names. “Bicam wording” shows how the report prints a line when it words it differently.
            </li>
            <li>
              <b>{newPairs.length} pairs became double in the bicam.</b> We compared every DPWH line the report funds, with the same strict matches as the
              Senate page: the same project name once spelling and word forms are evened out; the same road with exactly the same chainage, in the same
              program; or the same barangay with coordinates within 5 m. No version before the bicam funded both lines. We checked each one against its
              printed page. The report words {count((p) => p.origin === 'bicam' && isApart(p))} of them as different works, such as a building type in
              brackets on one line only, or “completion” on one and “construction” on the other: those are “worded apart”, shown but not counted as double.
            </li>
            <li>
              <b>Double in the bicam</b> means two or more lines of a pair both have budget in the report: <b>still double</b> if the Senate’s version
              funded two as well, <b>double again</b> if the Senate or the House had left one line or none. <b>Fixed</b> means only one line, or none, is
              left; a pair the House or the Senate fixed keeps that label, whatever the bicam did with the line left.
            </li>
            <li>
              <b>“Kept, not in annex.”</b> The Senate’s DPWH annex prints only the lines it changed. A House line it doesn’t print keeps its House amount.
              The bicam report prints every DPWH line it funds.
            </li>
            <li>
              <b>Not a finding.</b> Some pairs may be two separate structures that share a name. The notes say when the printed coordinates or wording tell
              the lines apart.
            </li>
          </ul>
          <HgabDetails>
            <p>
              Pages: NEP Volume II-B pages are printed 4 lower than the PDF, House Bill Volume I-C (third reading) pages 8 lower, and the bicam report’s
              DPWH volume (GAA Volume I-C) pages {data.docs.bicam.offset} lower. The links open the right PDF page. Senate Annex A-5 pages are PDF pages.
              Three pairs (Guagua, Banga Pantar, Taysan) are two House lines that our DPWH project list shows as one row; here they are shown line by
              line, with amounts read from the pages.
            </p>
            <p>Checks run when the file was built (the build stops if one fails):</p>
            <ul className="hgab-fa-codes">
              {data.checks.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </HgabDetails>
        </section>

        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}
