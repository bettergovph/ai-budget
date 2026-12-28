/**
 * `/bicam/2027/leaderboard` and `/bicam/2027/leaderboard/:board`: the bicam leaderboards, in the House bill and Senate
 * leaderboards' design (their tiles, place cells and styles, src/components/HgabLeaderboardBits.tsx), with the bicam's
 * boards (src/lib/bicam-leaderboard.ts) and tables that show the House bill, the Senate and the bicam side by side.
 * Jason, 2026-12-23: "Merge 162. Then let's work on the leaderboards"; then "create a leaderboard for the legislative
 * list": a section ranking legislative districts by the projects placed in each (`entrySet: 'placed'`).
 * Each board opens as an image to download or share, in four shapes, drawn by the House leaderboards' renderer
 * (HgabShareCard, hgab-share-render.ts) with the bicam's source line, link, file names and four amounts per row.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import {
  BoardLinks, BoardPager, BoardTile, CardBoundary, EmptyRow, PlaceCell, ResidualNote, TableFoot, ValueCell,
} from '../components/HgabLeaderboardBits';
import type { ShareCardApi } from '../components/HgabShareCard';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice } from '../components/BicamBits';
import { PageChanges } from '../components/PageChanges';
import type { PageChange } from '../lib/page-changes';
import { copyText, downloadBlob, shareImage } from '../lib/hgab-share';
import { pageMeta } from '../lib/seo';
import { REGION_LABELS, REGION_ORDER, type RegionKey } from '../lib/hgab';
import {
  DEO_MEANING, SHARE_FORMATS, SHARE_FORMAT_ORDER, asOfText, formatPesoFull, formatValue, isPlacedBoard, isShareFormat, rankEntries, rankLines,
  rankRegions, changeTone, valueTone, type BoardDef, type LeaderboardData, type ShareFormat,
} from '../lib/hgab-leaderboard';
import { LeaderboardSiteContext, type LeaderboardSite } from '../lib/leaderboard-site';
import {
  BICAM_BOARDS, BICAM_BOARD_SECTIONS, BICAM_DOC, bicamBoardById, bicamLeaderboardPath, loadBicamLeaderboard,
  type BicamLeaderEntry, type BicamLeaderRegion, type BicamLeaderboardData,
} from '../lib/bicam-leaderboard';
import { BICAM_ROOT, pdfHref } from '../lib/bicam';
import '../nep2027.css';
import '../hgab-leaderboard.css';
import '../bicam-section.css';

const HgabShareCard = lazy(() => import('../components/HgabShareCard'));
const SITE_ORIGIN = 'https://budget.bettergov.ph';
const FIRST = 20;
const regionName = (k: string | null) => (k ? REGION_LABELS[k as RegionKey]?.name ?? k : 'All regions');
const isRegionKey = (v: string | null): v is RegionKey => !!v && (REGION_ORDER as readonly string[]).includes(v);
const SITE: LeaderboardSite = { boards: BICAM_BOARDS, path: (id, opts) => bicamLeaderboardPath(id, opts) };
/** Corrections to figures these boards have shown, newest first. */
const PAGE_CHANGES: readonly PageChange[] = [
  {
    date: '2026-12-28',
    text: 'On the whole bill’s boards, lines the Senate inserts now stand on their own. Our reading of the Senate’s Annex A had filed many of them under the item printed before them, and counted some two or three times (Annex A prints an inserted project’s amount on the project, its region and its office). Biggest new items: the DOH Universal Health Care Fund for Zero Balance Billing in LGU hospitals, ₱11.44B in the bicam report (₱1B in the Senate’s version), was inside the Medical Assistance Program, which is now a ₱7.84B cut (₱48.19B in the House bill, ₱40.36B in the bicam), was a ₱3.60B increase; the Department of Agriculture’s livestock program lines (PSS ₱1.52B, PAEF ₱897M and ₱627M) and the Benguet postharvest facility (₱1B) were under the Metro Arakan Valley Complex. 18 lines counted as new in the bicam report are the Senate’s. Budget items: 994, was 978.',
  },
  {
    date: '2026-12-27',
    text: 'Placed in legislative districts, after the same 16 projects: Misamis Occidental 2nd district ₱2.99B, was ₱2.84B (Colambutan–Mitugas–Gala Road, ₱150M); Misamis Occidental 1st ₱2.11B, was ₱2.01B (Oroquieta City diversion road, ₱100M); Isabela 3rd ₱963M, was ₱938M (Antonino, Alicia, ₱25M); Pasig City ₱945.6M, was ₱940.6M (East Bank Road, ₱5M). As lines only in the report, under the Central Office or an office that serves more than one district, they were placed in no district; as House bill projects they sit where the House bill’s cards place them. Iloilo 1st district stays at ₱3.75B: Guimbal’s ₱30M building, which the House bill printed under the Capiz 2nd DEO and its cards hold back, is placed in Iloilo 1st, because the report prints it under the Iloilo 1st DEO.',
  },
  {
    date: '2026-12-27',
    text: '16 DPWH projects counted as only in the bicam report are House bill or Senate projects the report prints in other words, and now count as those projects. “Bicam report only”: 459 projects, ₱15.42B, was 475 (₱15.90B). The Tarlac DEO’s five bridges (₱108M) are Senate insertions kept: its Senate insertions kept ₱285M, was ₱177M. Four keep the House bill’s office although the report prints them under another, so their amounts move: Misamis Occidental 2nd DEO ₱1.99B in the bicam, was ₱1.84B (Colambutan–Mitugas–Gala Road, ₱150M, the report’s Central Office); Capiz 2nd DEO ₱728.3M, was ₱698.3M, and Iloilo 1st DEO ₱1.37B, was ₱1.40B (Guimbal, ₱30M, which the report prints under Iloilo 1st); Bulacan 3rd DEO ₱667.3M, was ₱687.3M; Metro Manila 1st DEO ₱5M less. Restored from House: 3,335, was 3,333; left out: 205, was 207; removed in the bicam: 206, was 215. The DPWH total doesn’t change.',
  },
  {
    date: '2026-12-27',
    text: 'On the whole bill’s boards, four lines in budgetary support to government corporations now carry the Senate’s amounts. The Sugar Regulatory Administration’s pest control (red-striped soft scale insect) and El Niño response for sugarcane: ₱350M in the Senate’s version, was ₱0. The National Tobacco Administration’s ₱300M, TIEZA’s ₱5M (Pink Mosque) and the Tourism Promotions Board’s ₱15M were shown as only in the bicam report; the Senate’s version has them at the same amounts. The National Tobacco Administration’s Senate amount: ₱300M, was ₱350M. Bicam amounts and the department’s total don’t change.',
  },
  {
    date: '2026-12-24',
    text: 'Every DPWH office and region board now counts, as “Biggest DPWH budgets” does, the Central Office projects placed in the districts each office serves, and every row on the page and in the images shows its DEO and Central parts. The legislative district boards’ amounts don’t change; they show the same split. Biggest cut: Samar 2nd district −₱1.95B (DEO +₱50M, Central −₱2.00B), was Benguet −₱75M. Biggest left out: Cagayan 3rd district ₱405M (DEO ₱5M, Central ₱400M), was the Cebu 6th DEO’s ₱176.7M. Restored from House: Ilocos Norte 1st district ₱3.99B, was ₱3.79B. Over the NEP: Ilocos Norte 1st district +₱3.97B, was +₱4.53B. Regions: Northern Mindanao +₱2.34B, was +₱2.86B; Calabarzon restores ₱17.08B, was ₱6.57B; Metro Manila leads left out with ₱1.10B, was Central Visayas with ₱340.7M. The Senate-inserted and report-only boards stay DEO only: Central Office projects not in the House bill are placed in no district. The DPWH total doesn’t change.',
  },
  {
    date: '2026-12-24',
    text: '“Put back” is now “restored from House” and counts only House bill projects the Senate removed that the bicam report restores: 3,333 projects, ₱94.08B, was 3,371 (₱95.98B) with the 38 NEP projects the report restores (₱1.90B), now “restored from NEP”. “Left out” now counts only House bill projects the Senate removed that the bicam report does not restore: 207 projects, ₱8.05B, was 422 (₱16.62B). The other 215 (₱8.57B), which the Senate kept and the bicam report removes, have their own legislative district board, “Most amounts removed in the bicam by legislative district”, and count in the cuts; Ilocos Norte 1st district’s ₱900M, first on “left out” before, is all of this kind. The district boards’ titles say “legislative district”. “Biggest DPWH budgets” now ranks each DEO by its own projects plus the Central Office projects placed in the districts it serves, with the two shown under each amount: Ilocos Norte 1st district ₱7.67B (DEO ₱4.89B, Central Office ₱2.78B), was ₱4.89B. Its rows count ₱285.34B of Central Office projects; ₱130.4B is in no district a DEO serves, was ₱415.7B. The DPWH total doesn’t change.',
  },
  {
    date: '2026-12-24',
    text: 'Two DPWH projects that our House data shows as one row are two lines in the report as well, and now keep their House amounts. Lanao del Sur 1st district: ₱2.32B in the bicam, was ₱2.24B (Banga Pantar, Marantao, ₱150M, was counted as cut to ₱75M, plus a ₱75M project only the report has at the Central Office). Batangas 4th district: ₱1.43B, was ₱1.42B, and the Batangas 4th DEO puts back ₱890.9M, was ₱900.9M (Poblacion West, Taysan, ₱25M, was counted as cut to ₱15M, plus the NEP’s ₱10M line put back). The DPWH total doesn’t change.',
  },
];
const NOTE = `Amounts belong to DPWH offices, not to people. The representative shown holds the legislative district’s seat in the 20th Congress. The bicam report does not say why it restores, removes or changes a project, or who asked for it. ${DEO_MEANING}`;

export default function BicamLeaderboard() {
  const { board: boardId } = useParams<{ board?: string }>();
  const [params, setParams] = useSearchParams();
  const [s, setS] = useState<{ data: BicamLeaderboardData | null; err: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    loadBicamLeaderboard()
      .then((data) => { if (live) setS({ data, err: null }); })
      .catch((e) => { if (live) setS({ data: null, err: String(e?.message || e) }); });
    return () => { live = false; };
  }, []);
  const data = s?.data ?? null;
  const board = bicamBoardById(boardId);
  const raw = params.get('region');
  const region = isRegionKey(raw) && (!board || board.regionFilter) ? raw : null;
  const rawFormat = params.get('format');
  const format: ShareFormat = isShareFormat(rawFormat) ? rawFormat : 'portrait';
  useEffect(() => {
    const base = pageMeta(bicamLeaderboardPath()).title;
    document.title = board ? `${board.title} · ${base}` : base;
    window.scrollTo(0, 0);
  }, [board]);
  const regions = useMemo(() => (data ? REGION_ORDER.filter((k) => [...data.entries, ...(data.placed_entries ?? [])].some((e) => e.region === k)) : []), [data]);
  const onRegion = (r: string | null) => {
    const n = new URLSearchParams(params);
    if (r) n.set('region', r); else n.delete('region');
    setParams(n, { replace: true });
  };
  const onFormat = (f: ShareFormat) => {
    const n = new URLSearchParams(params);
    if (f === 'portrait') n.delete('format'); else n.set('format', f);
    setParams(n, { replace: true });
  };

  if (boardId && !board) {
    return (
      <LeaderboardSiteContext.Provider value={SITE}>
        <BicamHeader crumb="Leaderboards" compiledMeta={BICAM_DOC} />
        <BicamHero compact crumb="Leaderboards" title="Board not found" dek={`No bicam leaderboard is called “${boardId}”. These are the ${BICAM_BOARDS.length} boards.`} />
        <main className="nep-main hgab-lb-main"><BoardLinks /></main>
        <SiteFooter />
      </LeaderboardSiteContext.Provider>
    );
  }
  if (s?.err) return <BicamError message={s.err} />;
  if (!data) return <BicamLoading what="the bicam leaderboards" />;
  return (
    <LeaderboardSiteContext.Provider value={SITE}>
      {board
        ? <BoardPage data={data} board={board} region={region} regions={regions} format={format} onRegion={onRegion} onFormat={onFormat} />
        : <Gallery data={data} region={region} regions={regions} onRegion={onRegion} />}
    </LeaderboardSiteContext.Provider>
  );
}

function RegionSelect({ value, regions, onChange }: { value: string | null; regions: readonly RegionKey[]; onChange: (r: string | null) => void }) {
  return (
    <label className="hgab-lb-select">
      <span>Region</span>
      <select className="select-input" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">All regions</option>
        {regions.map((k) => <option key={k} value={k}>{regionName(k)}</option>)}
      </select>
    </label>
  );
}

function Gallery({ data, region, regions, onRegion }: {
  data: BicamLeaderboardData; region: string | null; regions: readonly RegionKey[]; onRegion: (r: string | null) => void;
}) {
  const t = data.totals.bicam.all;
  return (
    <>
      <BicamHeader
        crumb="Leaderboards"
        compiledMeta={`${BICAM_BOARDS.length} boards · ${data.entries.length.toLocaleString()} DPWH offices${data.placed_entries ? ` · ${data.placed_entries.length.toLocaleString()} legislative districts` : ''}`}
      />
      <BicamHero
        compact
        crumb="Leaderboards"
        title="Bicam leaderboards"
        note={NOTE}
        dek={<>
          What the bicam report changes from the House bill, ranked: DPWH district engineering offices (DEOs) by the budget
          the bicam restores, leaves out or adds; legislative districts by the projects placed in each, as in the
          Legislative Districts list; then departments, agencies and budget items across the whole bill. Of the House bill’s
          DPWH projects the Senate removed, the bicam restores {t.put_back_rows.toLocaleString()} worth {formatValue(t.put_back_php, 'php')} and
          leaves out {t.left_out_rows.toLocaleString()} worth {formatValue(t.left_out_php, 'php')}
          {t.bicam_removed_rows ? <>; it also removes {t.bicam_removed_rows.toLocaleString()} House bill projects the Senate kept, worth {formatValue(t.bicam_removed_php ?? 0, 'php')}</> : null}.
          Each board opens as an image to download and share.
        </>}
      />
      <main className="nep-main hgab-lb-main">
        <div className="hgab-lb-toolbar">
          <RegionSelect value={region} regions={regions} onChange={onRegion} />
          <p>{region ? `Boards that rank DPWH offices or legislative districts show ${regionName(region)} only.` : 'Pick a region to rank only its DPWH offices and legislative districts.'}</p>
        </div>
        {BICAM_BOARD_SECTIONS.map((sec) => {
          const boards = BICAM_BOARDS.filter((b) => b.section === sec.key);
          return (
            <section key={sec.key} className="hgab-lb-section" aria-labelledby={`blb-${sec.key}`}>
              <header className="hgab-lb-section-head">
                <h2 id={`blb-${sec.key}`}>{sec.label} <small>{boards.length} {boards.length === 1 ? 'board' : 'boards'}</small></h2>
                <p>{sec.blurb}</p>
              </header>
              <div className="hgab-lb-grid">
                {boards.map((b) => <BoardTile key={b.id} data={data as LeaderboardData} board={b} region={region} />)}
              </div>
            </section>
          );
        })}
        <aside className="hgab-lb-notes" aria-labelledby="blb-notes">
          <h2 id="blb-notes">Before you share a board</h2>
          <ul>{data.notes.map((x) => <li key={x}>{x}</li>)}</ul>
        </aside>
        <p className="hgab-lb-credit">
          {data.credits.portraits} {data.credits.representatives}{' '}
          <Link to={`${BICAM_ROOT}/methodology`}>How the figures are built</Link> · <Link to={`${BICAM_ROOT}/data`}>The bicam dataset</Link>
        </p>
        <PageChanges changes={PAGE_CHANGES} className="bco-changes" />
        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}

/** Whether this browser can hand an image file to the system share sheet (as the House board page checks). */
function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files: [new File([new Blob([''], { type: 'image/png' })], 'board.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

function BoardPage({ data, board, region, regions, format, onRegion, onFormat }: {
  data: BicamLeaderboardData; board: BoardDef; region: string | null; regions: readonly RegionKey[]; format: ShareFormat;
  onRegion: (r: string | null) => void; onFormat: (f: ShareFormat) => void;
}) {
  const fmtDef = SHARE_FORMATS[format];
  const cardKey = `${board.id}|${format}|${region ?? ''}`;
  // The renderer reports when the image is drawn; an api from an earlier format or region never downloads the wrong picture.
  const [ready, setReady] = useState<{ key: string; api: ShareCardApi } | null>(null);
  const api = ready && ready.key === cardKey ? ready.api : null;
  const onReady = useCallback((a: ShareCardApi) => setReady({ key: cardKey, api: a }), [cardKey]);
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const [shareable, setShareable] = useState(canShareFiles);
  const [problem, setProblem] = useState<string | null>(null);

  // The masthead is sticky; the image's height limit subtracts it so the whole image fits on screen.
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const head = document.querySelector<HTMLElement>('.masthead');
    const root = boardRef.current;
    if (!head || !root || typeof ResizeObserver === 'undefined') return;
    const set = () => root.style.setProperty('--hgab-lb-top', `${Math.round(head.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(head);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const titled = region ? `${board.title}: ${regionName(region)}` : board.title;
  const link = SITE_ORIGIN + bicamLeaderboardPath(board.id, { region, format });
  const download = async () => {
    if (!api) return;
    setBusy('download');
    setProblem(null);
    try {
      await downloadBlob(await api.toBlob(), api.fileName);
    } catch {
      setProblem('The image could not be saved. Try again.');
    } finally {
      setBusy(null);
    }
  };
  const share = async () => {
    if (!api) return;
    setBusy('share');
    setProblem(null);
    try {
      const res = await shareImage({ blob: await api.toBlob(), fileName: api.fileName, title: titled, text: board.subtitle, url: link });
      if (res === 'unsupported') {
        setShareable(false);
        setProblem('This browser cannot share images. Download the image instead.');
      }
    } catch {
      setProblem('The image could not be shared. Download it instead.');
    } finally {
      setBusy(null);
    }
  };
  const copy = async () => setCopied((await copyText(link)) ? 'ok' : 'fail');
  const stageStyle = { '--hgab-lb-ratio': `${fmtDef.width} / ${fmtDef.height}`, '--hgab-lb-aspect': fmtDef.width / fmtDef.height } as CSSProperties;
  const crumb = <><Link to={bicamLeaderboardPath(undefined, { region })}>Leaderboards</Link> › {board.title}</>;

  return (
    <>
      <BicamHeader crumb="Leaderboards" compiledMeta={BICAM_DOC} />
      <BicamHero compact crumb={crumb} title={titled} dek={board.subtitle} />
      <main className="nep-main hgab-lb-main">
        <div className="hgab-lb-board" ref={boardRef}>
          <figure className={`hgab-lb-stage is-${format}`} style={stageStyle}>
            <div className="hgab-lb-frame">
              <CardBoundary resetKey={cardKey}>
                <Suspense fallback={<div className="hgab-lb-card-wait" aria-hidden="true" />}>
                  <HgabShareCard data={data as LeaderboardData} board={board} format={format} region={region} className="hgab-lb-card" onReady={onReady} />
                </Suspense>
              </CardBoundary>
            </div>
            <figcaption className="visually-hidden">Image preview of this board, {fmtDef.label}. The table below lists the same figures.</figcaption>
          </figure>

          <aside className="hgab-lb-panel" aria-label="Image and sharing">
            <fieldset className="hgab-lb-formats">
              <legend>Image shape</legend>
              <div className="hgab-lb-format-grid">
                {SHARE_FORMAT_ORDER.map((f) => (
                  <label key={f} className={`hgab-lb-format is-${f}`}>
                    <input type="radio" name="blb-format" value={f} checked={f === format} onChange={() => onFormat(f)} />
                    <span>
                      <i aria-hidden="true" style={{ aspectRatio: `${SHARE_FORMATS[f].width} / ${SHARE_FORMATS[f].height}` }} />
                      <strong>{SHARE_FORMATS[f].label}</strong>
                      <small>{SHARE_FORMATS[f].use}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {board.regionFilter && <RegionSelect value={region} regions={regions} onChange={onRegion} />}

            <div className="hgab-lb-actions">
              <button type="button" className="hgab-lb-btn is-primary" onClick={download} disabled={!api || busy != null}>
                {busy === 'download' ? 'Preparing…' : 'Download image'}
              </button>
              {shareable && (
                <button type="button" className="hgab-lb-btn" onClick={share} disabled={!api || busy != null}>
                  {busy === 'share' ? 'Preparing…' : 'Share…'}
                </button>
              )}
              <button type="button" className={`hgab-lb-btn ${copied === 'ok' ? 'is-done' : ''}`.trim()} onClick={copy}>
                {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Could not copy' : 'Copy link'}
              </button>
            </div>
            <p className="hgab-lb-status" role="status">
              {problem ?? (api ? `PNG, ${api.width.toLocaleString()} × ${api.height.toLocaleString()} pixels · ${asOfText(data)}` : 'Drawing the image…')}
            </p>

            <section className="hgab-lb-about" aria-labelledby="blb-about-h">
              <h2 id="blb-about-h">Before you share</h2>
              <ul>{data.notes.map((x) => <li key={x}>{x}</li>)}</ul>
              <h2>About this board</h2>
              <ul>{board.notes.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="hgab-lb-about-credits">
                {board.kind === 'ranking' && <>{data.credits.portraits} {data.credits.representatives} </>}
                <Link to={`${BICAM_ROOT}/methodology`}>Methodology</Link> · <Link to={`${BICAM_ROOT}/data`}>The bicam dataset</Link>
              </p>
            </section>
          </aside>
        </div>

        {board.kind === 'ranking' && <RankingTable data={data} board={board} region={region} />}
        {board.kind === 'lines' && <LinesTable data={data} board={board} />}
        {board.kind === 'regions' && <RegionsTable data={data} board={board} />}
        <ResidualNote data={data as LeaderboardData} board={board} />
        <BoardPager board={board} region={region} format={format} />
        <PageChanges changes={PAGE_CHANGES} className="bco-changes" />
        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}

function valueHeading(board: BoardDef): string {
  return board.value === 'count' ? 'Projects' : board.value === 'share' || board.value === 'pct' ? 'Percent' : board.value === 'signed_php' ? 'Change' : 'Amount';
}

/** The House bill, Senate and bicam amounts, the bicam's coloured by its change from the House bill. */
function StageCells({ house, senate, bicam, houseDash = false, senateDash = false }: {
  house: number; senate: number; bicam: number; houseDash?: boolean; senateDash?: boolean;
}) {
  const change = bicam - house;
  return (
    <>
      <td className="num hgab-lb-col-wide" title={houseDash ? 'No House bill amount' : formatPesoFull(house)}>{houseDash ? '—' : formatValue(house, 'php')}</td>
      <td className="num hgab-lb-col-wide" title={senateDash ? 'Not in the Senate’s version' : formatPesoFull(senate)}>{senateDash ? '—' : formatValue(senate, 'php')}</td>
      <td className={`num hgab-lb-col-wide hgab-lb-senate ${changeTone(change)}`.trim()} title={formatPesoFull(bicam)}>{formatValue(bicam, 'php')}</td>
    </>
  );
}

function RankingTable({ data, board, region }: { data: BicamLeaderboardData; board: BoardDef; region: string | null }) {
  const [open, setOpen] = useState(false);
  const { rows, eligible } = rankEntries(data as LeaderboardData, board, { region });
  const shown = open ? rows : rows.slice(0, FIRST);
  const cols = region ? 7 : 8;
  // A district board's rows are legislative districts (the projects placed in each): no office, no Lone/Shared tag.
  const districts = isPlacedBoard(board);
  return (
    <>
      <div className="nep-table-wrap">
        <table className="nep-table hgab-lb-table">
          <caption className="visually-hidden">{board.title}: {eligible.toLocaleString()} ranked</caption>
          <thead>
            <tr>
              <th className="num hgab-lb-rank">Rank</th>
              <th className="is-wrap">{districts ? 'Legislative district · representative' : 'Legislative district or DPWH office · representative'}</th>
              {!region && <th className="hgab-lb-col-wide">Region</th>}
              <th className="num">{valueHeading(board)}</th>
              <th className="num hgab-lb-col-wide">House bill</th>
              <th className="num hgab-lb-col-wide">Senate</th>
              <th className="num hgab-lb-col-wide">Bicam</th>
              <th className="hgab-lb-col-wide">Detail</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <EmptyRow cols={cols}>No {districts ? 'legislative district' : 'DPWH office'} {region ? `in ${regionName(region)} ` : ''}is on this board.</EmptyRow>}
            {shown.map((r) => {
              const b = (r.entry as BicamLeaderEntry).bicam;
              // The board's own amounts in each version ("Biggest DPWH budgets" adds the Central Office projects).
              const st = board.stages?.entry?.(r.entry);
              const house = st?.house ?? b.house_php;
              const bicam = st?.bicam ?? b.bicam_php;
              return (
                <tr key={r.entry.key} className={r.entry.tier === 'B' ? 'is-shared' : undefined}>
                  <td className="num hgab-lb-rank">{r.rank}</td>
                  <PlaceCell entry={r.entry} tier={!districts} />
                  {!region && <td className="hgab-lb-region hgab-lb-col-wide">{regionName(r.entry.region)}</td>}
                  <ValueCell value={r.value} kind={board.value} sub={board.detail?.(r.entry)} tone={valueTone(board, r.value, bicam - house)} />
                  <StageCells house={house} senate={st?.senate ?? b.senate_php} bicam={bicam} />
                  <td className="hgab-lb-detail hgab-lb-col-wide">{board.detail?.(r.entry) ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TableFoot shown={shown.length} total={eligible} open={open} onOpen={() => setOpen(true)} />
    </>
  );
}

function LinesTable({ data, board }: { data: BicamLeaderboardData; board: BoardDef }) {
  const [open, setOpen] = useState(false);
  const { rows, eligible } = rankLines(data as LeaderboardData, board);
  const shown = open ? rows : rows.slice(0, FIRST);
  const what = board.rowSet === 'departments' ? 'Department or fund' : board.rowSet === 'agencies' ? 'Agency' : 'Budget item';
  return (
    <>
      <div className="nep-table-wrap">
        <table className="nep-table hgab-lb-table">
          <caption className="visually-hidden">{board.title}: {eligible.toLocaleString()} ranked</caption>
          <thead>
            <tr>
              <th className="num hgab-lb-rank">Rank</th>
              <th className="is-wrap">{what}</th>
              <th className="num">{valueHeading(board)}</th>
              <th className="num hgab-lb-col-wide">House bill</th>
              <th className="num hgab-lb-col-wide">Senate</th>
              <th className="num hgab-lb-col-wide">Bicam</th>
              <th><span className="visually-hidden">Where to read it</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <EmptyRow cols={7}>Nothing is on this board.</EmptyRow>}
            {shown.map((r, i) => {
              const isNew = r.row.status === 'bicam_new';
              const bicam = r.row.bicam_php ?? 0;
              return (
                <tr key={`${r.row.label}|${r.row.sub}|${r.row.href}|${i}`}>
                  <td className="num hgab-lb-rank">{r.rank}</td>
                  <td className="nep-td-name">
                    <strong>{r.row.label}</strong>
                    <span className="hgab-lb-line-sub">{r.row.sub}{r.row.lines && r.row.lines > 1 ? ` · ${r.row.lines} places` : ''}</span>
                  </td>
                  <ValueCell value={r.value} kind={board.value} sub={board.rowDetail?.(r.row) ?? null} tone={valueTone(board, r.value, bicam - r.row.hgab3_php)} />
                  <StageCells house={r.row.hgab3_php} senate={r.row.senate_php ?? 0} bicam={bicam} houseDash={isNew} senateDash={isNew && !r.row.senate_php} />
                  <td className="hgab-lb-go">
                    {r.row.page && r.row.doc
                      ? <a href={pdfHref(r.row.doc, r.row.page)} target="_blank" rel="noreferrer" title="The page of the bicam report that prints it">Report p.{r.row.page}</a>
                      : <Link to={r.row.href}>Lines →</Link>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TableFoot shown={shown.length} total={eligible} open={open} onOpen={() => setOpen(true)} />
    </>
  );
}

function RegionsTable({ data, board }: { data: BicamLeaderboardData; board: BoardDef }) {
  const rows = rankRegions(data as LeaderboardData, board);
  return (
    <div className="nep-table-wrap">
      <table className="nep-table hgab-lb-table">
        <caption className="visually-hidden">{board.title}</caption>
        <thead>
          <tr>
            <th className="num hgab-lb-rank">Rank</th>
            <th>Region</th>
            <th className="num">{valueHeading(board)}</th>
            <th className="num hgab-lb-col-wide">House bill</th>
            <th className="num hgab-lb-col-wide">Senate</th>
            <th className="num hgab-lb-col-wide">Bicam</th>
            <th className="num hgab-lb-col-wide">Projects restored from House</th>
            <th className="num hgab-lb-col-wide">Projects left out</th>
            <th><span className="visually-hidden">DPWH offices in the region</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const b = (r.region as BicamLeaderRegion).bicam;
            // The region's DEOs plus the Central Office projects placed in their districts, in each version.
            const c = (r.region as BicamLeaderRegion).central ?? null;
            const st = board.stages?.region?.(r.region) ?? null;
            const restoredRows = b ? b.put_back_rows + (c?.put_back_rows ?? 0) : null;
            const restoredPhp = b ? b.put_back_php + (c?.put_back_php ?? 0) : null;
            const leftRows = b ? b.left_out_rows + (c?.left_out_rows ?? 0) : null;
            const leftPhp = b ? b.left_out_php + (c?.left_out_php ?? 0) : null;
            return (
              <tr key={r.region.region}>
                <td className="num hgab-lb-rank">{r.rank}</td>
                <td className="nep-td-name"><strong>{regionName(r.region.region)}</strong></td>
                <ValueCell value={r.value} kind={board.value} sub={board.regionDetail?.(r.region)} tone={valueTone(board, r.value, st ? (st.bicam ?? 0) - (st.house ?? 0) : null)} />
                {st
                  ? <StageCells house={st.house ?? 0} senate={st.senate ?? 0} bicam={st.bicam ?? 0} />
                  : <><td className="num hgab-lb-col-wide">—</td><td className="num hgab-lb-col-wide">—</td><td className="num hgab-lb-col-wide">—</td></>}
                <td className="num hgab-lb-col-wide" title={restoredPhp != null ? formatPesoFull(restoredPhp) : undefined}>{restoredRows?.toLocaleString() ?? '—'}</td>
                <td className="num hgab-lb-col-wide" title={leftPhp != null ? formatPesoFull(leftPhp) : undefined}>{leftRows?.toLocaleString() ?? '—'}</td>
                <td className="hgab-lb-go"><Link to={bicamLeaderboardPath('bicam-largest', { region: r.region.region })}>Offices →</Link></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
