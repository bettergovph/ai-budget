/**
 * `/senate/2027/leaderboard/:version` and `/senate/2027/leaderboard/:version/:board`: one Senate version's
 * leaderboards, in the House bill leaderboards' design (their tiles, place cells and styles,
 * src/components/HgabLeaderboardBits.tsx), with the Senate's boards (src/lib/senate-leaderboard.ts) and tables that
 * show the House bill beside the Senate. `/senate/2027/leaderboard` opens the newest version; an address from before
 * versions (`/senate/2027/leaderboard/:board`) opens the board in the committee report (useSenateVersion). A switch at
 * the top opens the same board in another version.
 * Each board opens as an image to download or share, in four shapes, drawn by the House leaderboards' renderer
 * (HgabShareCard, hgab-share-render.ts) with the version's source line, link and file names (each board's `share`;
 * Jason, 2026-11-25: "does not have the downloadable versions similar to hgab's leaderboard").
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import {
  BoardLinks, BoardPager, BoardTile, CardBoundary, EmptyRow, PlaceCell, ResidualNote, TableFoot, ValueCell,
} from '../components/HgabLeaderboardBits';
import type { ShareCardApi } from '../components/HgabShareCard';
import { copyText, downloadBlob, shareImage } from '../lib/hgab-share';
import {
  SenateError, SenateHeader, SenateHero, SenateLoading, SenateNotice, SenateReviewBanner, SenateVersionSwitch,
} from '../components/SenateBits';
import { pageMeta } from '../lib/seo';
import { REGION_LABELS, REGION_ORDER, type RegionKey } from '../lib/hgab';
import {
  DEO_MEANING, SHARE_FORMATS, SHARE_FORMAT_ORDER, asOfText, formatPesoFull, formatValue, isShareFormat, rankEntries, rankLines,
  rankRegions, changeTone, valueTone, type BoardDef, type LeaderboardData, type ShareFormat,
} from '../lib/hgab-leaderboard';
import { LeaderboardSiteContext, type LeaderboardSite } from '../lib/leaderboard-site';
import {
  loadSenateLeaderboard, nameAtStart, senateAnnexA, senateBoardById, senateBoardSections, senateBoards, senateInserts, senateLeaderboardPath,
  senateVersionDoc,
  type SenateBlock, type SenateLeaderEntry, type SenateLeaderRegion, type SenateLeaderboardData,
} from '../lib/senate-leaderboard';
import { SENATE_ROOT, senatePdfUrl } from '../lib/senate';
import { senateVersionPath, type SenateVersion, type SenateVersionKey } from '../lib/senate-versions';
import { useSenateVersion } from '../lib/use-senate-version';
import '../nep2027.css';
import '../hgab-leaderboard.css';

const HgabShareCard = lazy(() => import('../components/HgabShareCard'));
const SITE_ORIGIN = 'https://budget.bettergov.ph';
const FIRST = 20;
const regionName = (k: string | null) => (k ? REGION_LABELS[k as RegionKey]?.name ?? k : 'All regions');
const isRegionKey = (v: string | null): v is RegionKey => !!v && (REGION_ORDER as readonly string[]).includes(v);

export default function SenateLeaderboard() {
  const { version, rest, redirect } = useSenateVersion('leaderboard');
  const boardId = rest || undefined;
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  // The loaded version's data; another version's (while the next one loads) is never shown.
  const [s, setS] = useState<{ key: SenateVersionKey; data: SenateLeaderboardData | null; err: string | null } | null>(null);
  useEffect(() => {
    if (redirect) return;
    let live = true;
    loadSenateLeaderboard(version)
      .then((data) => { if (live) setS({ key: version.key, data, err: null }); })
      .catch((e) => { if (live) setS({ key: version.key, data: null, err: String(e?.message || e) }); });
    return () => { live = false; };
  }, [version, redirect]);
  const cur = s?.key === version.key ? s : null;
  const data = cur?.data ?? null;
  const inserts = senateInserts(data);
  // The board pieces' boards and addresses (pager, tiles, the list of boards) are this version's.
  const site = useMemo<LeaderboardSite>(
    () => ({ boards: senateBoards(version, inserts), path: (id, opts) => senateLeaderboardPath(version, id, opts) }),
    [version, inserts],
  );
  const board = senateBoardById(version, boardId, inserts);
  const raw = params.get('region');
  const region = isRegionKey(raw) && (!board || board.regionFilter) ? raw : null;
  const rawFormat = params.get('format');
  const format: ShareFormat = isShareFormat(rawFormat) ? rawFormat : 'portrait';
  useEffect(() => {
    if (redirect) return;
    const base = pageMeta(senateLeaderboardPath(version)).title;
    document.title = board ? `${board.title} · ${base}` : base;
    window.scrollTo(0, 0);
  }, [board, version, redirect]);
  const regions = useMemo(() => (data ? REGION_ORDER.filter((k) => data.entries.some((e) => e.region === k)) : []), [data]);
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

  if (redirect) return <Navigate to={redirect} replace />;
  const versions = <SenateVersionSwitch section="leaderboard" version={version} rest={boardId} search={search} />;
  if (boardId && !board) {
    return (
      <LeaderboardSiteContext.Provider value={site}>
        <SenateHeader crumb="Leaderboards" compiledMeta={senateVersionDoc(version)} />
        <SenateHero compact crumb="Leaderboards" title="Board not found" dek={`No Senate leaderboard is called “${boardId}”. These are the ${site.boards.length} boards.`} />
        <main className="nep-main hgab-lb-main"><BoardLinks /></main>
        <SiteFooter />
      </LeaderboardSiteContext.Provider>
    );
  }
  if (cur?.err) return <SenateError message={cur.err} />;
  if (!data) return <SenateLoading what={`the leaderboards of ${version.name}`} />;
  return (
    <LeaderboardSiteContext.Provider value={site}>
      {board
        ? <BoardPage data={data} version={version} versions={versions} board={board} region={region} regions={regions} format={format} onRegion={onRegion} onFormat={onFormat} />
        : <Gallery data={data} version={version} versions={versions} region={region} regions={regions} onRegion={onRegion} />}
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

function Gallery({ data, version, versions, region, regions, onRegion }: {
  data: SenateLeaderboardData; version: SenateVersion; versions: ReactNode; region: string | null; regions: readonly RegionKey[];
  onRegion: (r: string | null) => void;
}) {
  const t = data.totals.senate.all;
  const all = senateBoards(version, senateInserts(data));
  return (
    <>
      <SenateHeader crumb="Leaderboards" compiledMeta={`${version.label} · ${all.length} boards · ${data.entries.length.toLocaleString()} DPWH offices`} />
      <SenateHero
        compact
        crumb="Leaderboards"
        title="Senate leaderboards"
        dek={<>
          What {version.name} changes, ranked: DPWH district engineering offices (DEOs) by the House bill budget the Senate
          removes or keeps, then departments, agencies and budget lines across the whole bill. {nameAtStart(version)} removes {t.removed_rows.toLocaleString()} DPWH
          projects worth {formatValue(t.removed_php, 'php')} from the House bill
          {t.senate_added_rows > 0 && <> and inserts {t.senate_added_rows.toLocaleString()} of its own worth {formatValue(t.senate_added_php, 'php')}</>}.
          Each board opens as an image to download and share.
        </>}
        note={`Amounts belong to DPWH offices, not to people. The representative shown holds the legislative district’s seat in the 20th Congress. ${nameAtStart(version)} does not say why it removes or raises a project, or who asked for it. ${DEO_MEANING}`}
      />
      <main className="nep-main hgab-lb-main">
        {versions}
        <SenateReviewBanner compact />
        <div className="hgab-lb-toolbar">
          <RegionSelect value={region} regions={regions} onChange={onRegion} />
          <p>{region ? `Boards that rank DPWH offices show ${regionName(region)} only.` : 'Pick a region to rank only its DPWH offices.'}</p>
        </div>
        {senateBoardSections(version).map((sec) => {
          const boards = all.filter((b) => b.section === sec.key);
          return (
            <section key={sec.key} className="hgab-lb-section" aria-labelledby={`slb-${sec.key}`}>
              <header className="hgab-lb-section-head">
                <h2 id={`slb-${sec.key}`}>{sec.label} <small>{boards.length} {boards.length === 1 ? 'board' : 'boards'}</small></h2>
                <p>{sec.blurb}</p>
              </header>
              <div className="hgab-lb-grid">
                {boards.map((b) => <BoardTile key={b.id} data={data as LeaderboardData} board={b} region={region} />)}
              </div>
            </section>
          );
        })}
        <aside className="hgab-lb-notes" aria-labelledby="slb-notes">
          <h2 id="slb-notes">Before you share a board</h2>
          <ul>{data.notes.map((x) => <li key={x}>{x}</li>)}</ul>
        </aside>
        <p className="hgab-lb-credit">
          {data.credits.portraits} {data.credits.representatives}{' '}
          <Link to={`${SENATE_ROOT}/methodology`}>How the figures are built</Link> · <Link to={senateVersionPath('data', version)}>The Senate dataset</Link>
        </p>
        <SenateNotice />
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

function BoardPage({ data, version, versions, board, region, regions, format, onRegion, onFormat }: {
  data: SenateLeaderboardData; version: SenateVersion; versions: ReactNode; board: BoardDef; region: string | null;
  regions: readonly RegionKey[]; format: ShareFormat; onRegion: (r: string | null) => void; onFormat: (f: ShareFormat) => void;
}) {
  const fmtDef = SHARE_FORMATS[format];
  const cardKey = `${version.key}|${board.id}|${format}|${region ?? ''}`;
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
  const link = SITE_ORIGIN + senateLeaderboardPath(version, board.id, { region, format });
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
  const crumb = <><Link to={senateLeaderboardPath(version, undefined, { region })}>Leaderboards</Link> › {board.title}</>;

  return (
    <>
      <SenateHeader crumb="Leaderboards" compiledMeta={senateVersionDoc(version)} />
      <SenateHero compact crumb={crumb} title={titled} dek={board.subtitle} />
      <main className="nep-main hgab-lb-main">
        {versions}
        <SenateReviewBanner compact />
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
                    <input type="radio" name="slb-format" value={f} checked={f === format} onChange={() => onFormat(f)} />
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

            <section className="hgab-lb-about" aria-labelledby="slb-about-h">
              <h2 id="slb-about-h">Before you share</h2>
              <ul>{data.notes.map((x) => <li key={x}>{x}</li>)}</ul>
              <h2>About this board</h2>
              <ul>{board.notes.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="hgab-lb-about-credits">
                {board.kind === 'ranking' && <>{data.credits.portraits} {data.credits.representatives} </>}
                <Link to={`${SENATE_ROOT}/methodology`}>Methodology</Link> · <Link to={senateVersionPath('data', version)}>The Senate dataset</Link>
              </p>
            </section>
          </aside>
        </div>

        {board.kind === 'ranking' && <RankingTable data={data} board={board} region={region} />}
        {board.kind === 'lines' && <LinesTable data={data} version={version} board={board} />}
        {board.kind === 'regions' && <RegionsTable data={data} version={version} board={board} />}
        <ResidualNote data={data as LeaderboardData} board={board} />
        <BoardPager board={board} region={region} format={format} />
        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}

/** Under an office's Senate amount: the projects the Senate inserts there, which the amount includes. */
function SenateInserted({ block }: { block: SenateBlock }) {
  return (
    <small className="hgab-lb-senate-added" title={`${formatPesoFull(block.senate_added_php)} in DPWH projects the Senate inserts, with no House bill line`}>
      incl. {formatValue(block.senate_added_php, 'php')} inserted
    </small>
  );
}

function valueHeading(board: BoardDef): string {
  return board.value === 'count' ? 'Projects' : board.value === 'share' || board.value === 'pct' ? 'Percent' : board.value === 'signed_php' ? 'Change' : 'Amount';
}

function RankingTable({ data, board, region }: { data: SenateLeaderboardData; board: BoardDef; region: string | null }) {
  const [open, setOpen] = useState(false);
  const { rows, eligible } = rankEntries(data as LeaderboardData, board, { region });
  const shown = open ? rows : rows.slice(0, FIRST);
  const cols = region ? 6 : 7;
  return (
    <>
      <div className="nep-table-wrap">
        <table className="nep-table hgab-lb-table">
          <caption className="visually-hidden">{board.title}: {eligible.toLocaleString()} ranked</caption>
          <thead>
            <tr>
              <th className="num hgab-lb-rank">Rank</th>
              <th className="is-wrap">Legislative district or DPWH office · representative</th>
              {!region && <th className="hgab-lb-col-wide">Region</th>}
              <th className="num">{valueHeading(board)}</th>
              <th className="num hgab-lb-col-wide">House bill</th>
              <th className="num hgab-lb-col-wide">Senate</th>
              <th className="hgab-lb-col-wide">Detail</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <EmptyRow cols={cols}>No DPWH office {region ? `in ${regionName(region)} ` : ''}is on this board.</EmptyRow>}
            {shown.map((r) => {
              const s = (r.entry as SenateLeaderEntry).senate;
              const change = s.senate_php - s.house_php;
              return (
                <tr key={r.entry.key} className={r.entry.tier === 'B' ? 'is-shared' : undefined}>
                  <td className="num hgab-lb-rank">{r.rank}</td>
                  <PlaceCell entry={r.entry} />
                  {!region && <td className="hgab-lb-region hgab-lb-col-wide">{regionName(r.entry.region)}</td>}
                  <ValueCell value={r.value} kind={board.value} sub={board.detail?.(r.entry)} tone={valueTone(board, r.value, change)} />
                  <td className="num hgab-lb-col-wide" title={formatPesoFull(s.house_php)}>{formatValue(s.house_php, 'php')}</td>
                  <td className={`num hgab-lb-col-wide hgab-lb-senate ${changeTone(change)}`.trim()} title={formatPesoFull(s.senate_php)}>
                    {formatValue(s.senate_php, 'php')}
                    {s.senate_added_rows > 0 && <SenateInserted block={s} />}
                  </td>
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

function LinesTable({ data, version, board }: { data: SenateLeaderboardData; version: SenateVersion; board: BoardDef }) {
  const [open, setOpen] = useState(false);
  const { rows, eligible } = rankLines(data as LeaderboardData, board);
  const shown = open ? rows : rows.slice(0, FIRST);
  const what = board.rowSet === 'departments' ? 'Department or fund' : board.rowSet === 'agencies' ? 'Agency' : 'Budget line';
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
              <th><span className="visually-hidden">Where to read it</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <EmptyRow cols={6}>Nothing is on this board.</EmptyRow>}
            {shown.map((r, i) => {
              const change = (r.row.senate_php ?? 0) - (r.row.hgab3_php ?? 0);
              // Annex A prints some lines more than once under one name and page (DA farm-to-market roads): the place keeps keys apart.
              return (
              <tr key={`${r.row.label}|${r.row.sub}|${r.row.page ?? ''}|${i}`}>
                <td className="num hgab-lb-rank">{r.rank}</td>
                <td className="nep-td-name">
                  <strong>{r.row.label}</strong>
                  <span className="hgab-lb-line-sub">{r.row.sub}</span>
                </td>
                <ValueCell value={r.value} kind={board.value} sub={board.rowDetail?.(r.row) ?? null} tone={valueTone(board, r.value, change)} />
                <td className="num hgab-lb-col-wide" title={formatPesoFull(r.row.hgab3_php)}>{r.row.hgab3_php ? formatValue(r.row.hgab3_php, 'php') : '—'}</td>
                <td className={`num hgab-lb-col-wide hgab-lb-senate ${changeTone(change)}`.trim()} title={formatPesoFull(r.row.senate_php ?? 0)}>{formatValue(r.row.senate_php ?? 0, 'php')}</td>
                <td className="hgab-lb-go">
                  {r.row.page
                    ? <a href={senatePdfUrl(senateAnnexA(version), r.row.page)} target="_blank" rel="noreferrer" title={`The page of Annex A, ${version.name}, that prints it`}>Annex A p.{r.row.page}</a>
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

function RegionsTable({ data, version, board }: { data: SenateLeaderboardData; version: SenateVersion; board: BoardDef }) {
  const rows = rankRegions(data as LeaderboardData, board);
  const inserts = senateInserts(data);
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
            <th className="num hgab-lb-col-wide">Projects removed</th>
            {inserts && <th className="num hgab-lb-col-wide">Projects inserted</th>}
            <th><span className="visually-hidden">DPWH offices in the region</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const s = (r.region as SenateLeaderRegion).senate;
            const change = s ? s.senate_php - s.house_php : null;
            return (
              <tr key={r.region.region}>
                <td className="num hgab-lb-rank">{r.rank}</td>
                <td className="nep-td-name"><strong>{regionName(r.region.region)}</strong></td>
                <ValueCell value={r.value} kind={board.value} tone={valueTone(board, r.value, change)} />
                <td className="num hgab-lb-col-wide">{formatValue(s?.house_php ?? null, 'php')}</td>
                <td className={`num hgab-lb-col-wide hgab-lb-senate ${changeTone(change)}`.trim()}>{formatValue(s?.senate_php ?? null, 'php')}</td>
                <td className="num hgab-lb-col-wide">{s?.removed_rows.toLocaleString() ?? '—'}</td>
                {inserts && (
                  <td className="num hgab-lb-col-wide" title={s ? formatPesoFull(s.senate_added_php) : undefined}>
                    {s?.senate_added_rows ? `${s.senate_added_rows.toLocaleString()} · ${formatValue(s.senate_added_php, 'php')}` : '—'}
                  </td>
                )}
                <td className="hgab-lb-go"><Link to={senateLeaderboardPath(version, 'removed', { region: r.region.region })}>Offices →</Link></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
