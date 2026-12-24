/**
 * The bicam district lists as cards or one table. Jason, 2026-12-23: "The districts districts?view=list-legislative
 * should have the card and table view"; "Both district views should have the table and card view"; then "Put the cards
 * and table flip just below the filter", "Table view still needs the images", "[List legislative] needs the sidebar",
 * "Make the two look consistent".
 *
 * Both lists are laid out as the House bill's District Engineering Offices list: the line on what no card holds, then the
 * district sidebar beside a column of controls, "Show as: Cards · Table" (LayoutToggle) just under them, the count, and
 * the cards or the table. Table rows carry each representative's face, as the shared cards do.
 *
 * - District Engineering Offices as a table (`?view=list&layout=table`; the cards are the House bill's, through
 *   BicamDistrictBits): a row per card, a lone district with its office or a shared office with every district it
 *   serves, and the office's House bill, Senate and bicam amounts, change, restored from House, left out, removed in the bicam and the projects the House
 *   bill doesn't have, once, not split. Its sidebar is the cards' (by district or by office, the bicam's figures).
 * - Legislative Districts (`?view=list-legislative`): each district's own placed projects (the bicam report's: House bill
 *   projects where the House bill's cards place them, the rest by an office that serves only that district), as cards
 *   (the default) or a table (`layout=table`); the sidebar gives each district's placed projects' bicam amount.
 *
 * Search, region, order and the sidebar's browse mode live in the address (`q`, `region`, `tsort`/`tdir`, `by`); a column
 * header sorts by its figure; `#d-<district>` lands on a district's card or row, `#region-<key>` on a region's heading
 * when the list is by region.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import SiteFooter from './SiteFooter';
import DistrictSidebar from './HgabDistrictSidebar';
import { SignedPhp } from './HgabBits';
import { Fy27Headline, Portrait, RepresentativeBlock } from './HgabDistrictBits';
import { BicamHeader, BicamHero, BicamNotice } from './BicamBits';
import { LayoutToggle, StatusTable } from './BicamDistrictBits';
import * as fmt from '../lib/format';
import { formatPct, pctChange, regionKeyOf, type DistrictCard, type DistrictRepresentative, type HgabDistrictIndex } from '../lib/hgab';
import {
  TIER_MEANING, cardOffices, districtAnchor, districtAnchorFromHash, districtRegionKey, dpwhOfficeName, filterDistricts, groupDistrictsByRegion,
  listUnits, regionAnchor, regionFilterKey, regionFromHash, regionNames, regionOptionLabel, regionsOf, sidebarOfficeRegions, sidebarRegions,
  unitDistricts, type DistrictBrowse, type ListUnit, type RegionSectionKey, type SidebarDistrict, type SidebarOffice, type SidebarRegion,
} from '../lib/hgab-districts';
import { DEO_MEANING, displayName } from '../lib/hgab-leaderboard';
import { useDistrictSite } from '../lib/district-site';
import {
  BICAM_DISTRICTS_ROOT, BICAM_STATUS_WORDS, DEFAULT_LIST_SORT, CARD_STATUSES, LIST_SORT_COLUMNS, LIST_SORT_PRESETS, PLACED_BASES, PLACED_BASIS_WORDS, PLACED_OFFICES, PLACED_OFFICE_WORDS, bicamDistrictPath, bicamDistrictsHref,
  bicamDistrictSources, districtOffices, firstDir, layoutOf, listSortOf, sortByFigure, statusRows, sumOffices, type BicamDistrictsData,
  type BicamPlaced, type BicamTally, type ListDir, type ListFigures, type ListSort, type ListSortKey, type PlacedOffice,
} from '../lib/bicam-districts';
import '../hgab-districts-placed.css';

const n = (v: number) => v.toLocaleString('en-US');
/** Cards drawn before "Show more". */
const PAGE = 60;
/** When a search or region leaves this few districts, the sidebar opens every region (as on the House bill's lists). */
const NARROW = 40;
const byLabel = (a: DistrictCard, b: DistrictCard) => a.label.localeCompare(b.label, 'en', { numeric: true });

// ---------------------------------------------------------------------------------------------------------------------
// The address: search, region, order, layout, browse mode
// ---------------------------------------------------------------------------------------------------------------------

function useListParams() {
  const [params, setParams] = useSearchParams();
  const update = useCallback((patch: Record<string, string | null>) => {
    // Written from the address bar as it is at write time (the router's params can lag a quick second change).
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true });
  }, [setParams]);
  const sort = listSortOf(params);
  const setSort = useCallback((s: ListSort) => update({
    tsort: s.key === DEFAULT_LIST_SORT.key && s.dir === DEFAULT_LIST_SORT.dir ? null : s.key,
    tdir: s.dir === firstDir(s.key) ? null : s.dir,
  }), [update]);
  const by: DistrictBrowse = params.get('by') === 'office' ? 'office' : 'district';
  return { q: params.get('q') ?? '', region: params.get('region') ?? '', sort, layout: layoutOf(params), by, update, setSort };
}
type ListParams = ReturnType<typeof useListParams>;

/** The search box, shared by the sidebar and the controls: shows what you type at once; the address follows 250 ms later. */
function useSearchDraft(lp: ListParams) {
  const { q, update } = lp;
  const [draft, setDraft] = useState(q);
  const written = useRef(q);
  useEffect(() => {
    if (q !== written.current) {
      written.current = q;
      setDraft(q);
    }
  }, [q]);
  useEffect(() => {
    const next = draft.trim();
    if (next === written.current) return;
    const t = window.setTimeout(() => {
      written.current = next;
      update({ q: next || null });
    }, 250);
    return () => window.clearTimeout(t);
  }, [draft, update]);
  const commit = useCallback(() => {
    const next = draft.trim();
    written.current = next;
    update({ q: next || null });
  }, [draft, update]);
  return { draft, setDraft, commit };
}
type SearchDraft = ReturnType<typeof useSearchDraft>;

/** The districts the search and region keep; in the list's order; by region, the region groups too. */
function orderDistricts(index: HgabDistrictIndex, q: string, region: string, { key, dir }: ListSort, figures: (c: DistrictCard) => ListFigures | null) {
  const kept = filterDistricts(index, { q, region, tier: '', office: '' });
  if (key === 'region') {
    const groups = groupDistrictsByRegion([...kept].sort(byLabel));
    if (dir === 'desc') groups.reverse();
    return { kept, cards: groups.flatMap((g) => g.cards), groups };
  }
  if (key === 'name') {
    const cards = [...kept].sort(byLabel);
    return { kept, cards: dir === 'desc' ? cards.reverse() : cards, groups: null };
  }
  return { kept, cards: sortByFigure(kept, figures, (c) => c.label, { key, dir }), groups: null };
}

/** Districts per region before any filter, for the sidebar's "5 of 24". */
function useRegionSize(index: HgabDistrictIndex) {
  return useMemo(() => {
    const m = new Map<RegionSectionKey, number>();
    for (const d of index.districts) m.set(districtRegionKey(d), (m.get(districtRegionKey(d)) ?? 0) + 1);
    return m;
  }, [index]);
}

/** Brings a card, a row or a region heading into view; a district is marked for a moment. */
function land(el: HTMLElement, region: boolean, glide: boolean) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const near = Math.abs(el.getBoundingClientRect().top) < 3 * window.innerHeight;
  el.scrollIntoView({ block: region ? 'start' : 'center', behavior: glide && near && !reduce ? 'smooth' : 'auto' });
  if (region) return;
  el.classList.remove('is-flash');
  void el.offsetWidth; // restart the mark when the same district is picked again
  el.classList.add('is-flash');
  window.setTimeout(() => el.classList.remove('is-flash'), 2000);
}

/**
 * Where the reader is (`#d-<district>` or `#region-<key>`), the sidebar's picks, and the scroll to them once `drawn`
 * changes (a card or row drawn later, after "Show all").
 */
function useListNav(index: HgabDistrictIndex, drawn: unknown) {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const byAnchor = useMemo(() => new Map(index.districts.map((d) => [districtAnchor(d.id), d] as const)), [index]);
  const anchor = districtAnchorFromHash(hash);
  const hashCard = anchor ? byAnchor.get(anchor) ?? null : null;
  const hashRegion = regionFromHash(hash);
  const glide = useRef(false);
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!el) return;
    land(el, hashRegion != null, glide.current);
    glide.current = false;
  }, [hash, hashRegion, drawn]);
  const go = useCallback((id: string, region: boolean) => {
    if (window.location.hash === `#${id}`) {
      const el = document.getElementById(id);
      if (el) land(el, region, true);
      return;
    }
    glide.current = true;
    navigate({ search: window.location.search, hash: id });
  }, [navigate]);
  const goRegion = useCallback((k: RegionSectionKey) => go(regionAnchor(k), true), [go]);
  const goDistrict = useCallback((d: SidebarDistrict) => go(d.anchor, false), [go]);
  return {
    selectedId: hashCard?.id ?? null,
    focusRegion: hashCard ? districtRegionKey(hashCard) : hashRegion,
    goRegion,
    goDistrict,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The two lists' shared frame
// ---------------------------------------------------------------------------------------------------------------------

/** The line on what no card holds, the sidebar beside the controls, the switch, the count, the list, and the notes. */
function ListFrame({ offCard, sidebar, controls, count, children, foot }: {
  offCard: ReactNode; sidebar: ReactNode; controls: ReactNode; count: ReactNode; children: ReactNode; foot: ReactNode;
}) {
  const copy = useDistrictSite().list ?? {};
  return (
    <main className="nep-main hgab-dx-listmain">
      {offCard}
      <div className="hgab-dx-layout">
        {sidebar}
        <div className="hgab-dx-content">
          {controls}
          <LayoutToggle />
          {count}
          {copy.asOf}
          {children}
          {foot}
          <BicamNotice />
        </div>
      </div>
    </main>
  );
}

function ListControls({ index, lp, search, offices = false }: { index: HgabDistrictIndex; lp: ListParams; search: SearchDraft; offices?: boolean }) {
  const { update } = lp;
  const regionOptions = useMemo(() => regionsOf(index), [index]);
  const regionKey = regionFilterKey(lp.region);
  const regionValue = regionKey ? regionOptions.find((r) => regionKeyOf(r) === regionKey) ?? lp.region : lp.region;
  const presets = LIST_SORT_PRESETS.filter((p) => (offices ? !p.placed : !p.offices));
  const current = `${lp.sort.key}:${lp.sort.dir}`;
  const known = presets.some((p) => `${p.key}:${p.dir}` === current);
  return (
    <div className="nep-explore-controls hgab-dx-controls bdx-controls">
      {/* On wide screens the sidebar's filter box is the search (hgab-dx-listmain hides this one). */}
      <label className="hgab-dx-search">
        <span>Search</span>
        <input
          className="text-input"
          type="search"
          placeholder="district, representative, office…"
          value={search.draft}
          onChange={(e) => search.setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') search.commit(); }}
          aria-label="Search districts, representatives and offices"
        />
      </label>
      <label>
        <span>Region</span>
        <select className="select-input" value={regionValue} onChange={(e) => update({ region: e.target.value || null })}>
          <option value="">All regions</option>
          {regionOptions.map((r) => <option key={r} value={r}>{regionOptionLabel(r)}</option>)}
          {regionValue && !regionOptions.includes(regionValue) && <option value={regionValue}>{regionValue}</option>}
        </select>
      </label>
      <label>
        <span>Sort by</span>
        <select
          className="select-input"
          value={current}
          onChange={(e) => {
            const [key, dir] = e.target.value.split(':') as [ListSortKey, ListDir];
            lp.setSort({ key, dir });
          }}
        >
          {presets.map((p) => <option key={`${p.key}:${p.dir}`} value={`${p.key}:${p.dir}`}>{p.label}</option>)}
          {!known && <option value={current}>{LIST_SORT_COLUMNS[lp.sort.key]}, {lp.sort.dir === 'desc' ? 'largest first' : 'smallest first'}</option>}
        </select>
      </label>
    </div>
  );
}

/** "12 of 254 districts · …", with "Clear filters" when a search or region is on. */
function ListCount({ shown, total, lp, children }: { shown: number; total: number; lp: ListParams; children?: ReactNode }) {
  return (
    <p className="hgab-dx-count" role="status">
      <span><strong>{n(shown)}</strong> of {n(total)} districts</span>
      {children}
      {(lp.q.trim() || lp.region) && <button type="button" onClick={() => lp.update({ q: null, region: null })}>Clear filters</button>}
    </p>
  );
}

/** A column header that sorts the list by its figure (largest first; again, smallest first). */
function SortTh({ k, lp, children, num = true, rowSpan, title }: { k: ListSortKey; lp: ListParams; children: ReactNode; num?: boolean; rowSpan?: number; title?: string }) {
  const on = lp.sort.key === k;
  return (
    <th scope="col" rowSpan={rowSpan} className={num ? 'num' : undefined} aria-sort={on ? (lp.sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button
        type="button"
        onClick={() => lp.setSort({ key: k, dir: on ? (lp.sort.dir === 'asc' ? 'desc' : 'asc') : firstDir(k) })}
        title={title ? `${title}. Sort by this column.` : `Sort by ${LIST_SORT_COLUMNS[k].toLowerCase()}`}
      >
        {children}
      </button>
    </th>
  );
}

const Money = ({ v, none = false }: { v: number; none?: boolean }) =>
  none ? <td className="num bdx-none">—</td> : <td className="num" title={fmt.php(v, { unit: 'full' })}>{fmt.php(v)}</td>;
function Change({ to, from }: { to: number; from: number }) {
  return (
    <td className="num sdx-change" title={fmt.php(to - from, { unit: 'full' })}>
      <SignedPhp value={to - from} />
      {from ? <small>{formatPct(pctChange(to, from))}</small> : null}
    </td>
  );
}
/** A count with its pesos under it; "—" for none. */
const Count = ({ rows, php }: { rows: number; php: number }) =>
  rows ? <td className="num" title={fmt.php(php, { unit: 'full' })}>{n(rows)}<small>{fmt.php(php)}</small></td> : <td className="num bdx-none">—</td>;

/** One office's share of a district's placed projects: the bicam amount, the projects under it; "—" for none. */
function OfficeCell({ office, t }: { office: PlacedOffice; t: BicamTally | undefined }) {
  if (!t?.rows) return <td className="num bdx-none bdx-dt-by" title={`${PLACED_OFFICE_WORDS[office].label}: no project placed here is listed under it`}>—</td>;
  return (
    <td
      className="num bdx-dt-by"
      title={`${PLACED_OFFICE_WORDS[office].label}: ${n(t.rows)} ${t.rows === 1 ? 'project' : 'projects'}, House bill ${fmt.php(t.house_php, { unit: 'full' })} → Bicam ${fmt.php(t.bicam_php, { unit: 'full' })}`}
    >
      {fmt.php(t.bicam_php)}<small>{n(t.rows)}</small>
    </td>
  );
}

/** Every district's placed projects added up, each office's too. */
function placedTotals(placed: Record<string, BicamPlaced>) {
  const zero = (): BicamTally => ({ rows: 0, house_php: 0, senate_php: 0, bicam_php: 0 });
  const by_office = Object.fromEntries(PLACED_OFFICES.map((o) => [o, zero()])) as Record<PlacedOffice, BicamTally>;
  const t = { ...zero(), put_back_rows: 0, put_back_php: 0, left_out_rows: 0, left_out_php: 0, bicam_removed_rows: 0, bicam_removed_php: 0, added_rows: 0, added_php: 0, by_office };
  for (const p of Object.values(placed)) {
    for (const k of ['rows', 'house_php', 'senate_php', 'bicam_php'] as const) {
      t[k] += p[k];
      for (const o of PLACED_OFFICES) t.by_office[o][k] += p.by_office?.[o]?.[k] ?? 0;
    }
    t.put_back_rows += p.put_back_rows; t.put_back_php += p.put_back_php;
    t.left_out_rows += p.left_out_rows; t.left_out_php += p.left_out_php;
    t.bicam_removed_rows += p.bicam_removed_rows ?? 0; t.bicam_removed_php += p.bicam_removed_php ?? 0;
    t.added_rows += p.added_rows ?? 0; t.added_php += p.added_php ?? 0;
  }
  return t;
}

function repText(rep: DistrictRepresentative | null | undefined): string {
  if (!rep) return 'No representative found';
  if (rep.status === 'ambiguous') return `${(rep.candidates ?? []).length || 'Several'} members listed`;
  return displayName(rep.name);
}
/** "Oscar Malapitan" → "OM"; quoted nicknames are skipped (as on the shared cards). */
function initialsOf(name: string): string {
  return name.replace(/[“”"][^“”"]*[“”"]/g, '').split(/\s+/).filter((w) => /^\p{Lu}/u.test(w)).slice(0, 2).map((w) => w[0]).join('') || '?';
}

/** The representative's face, small and round, as on a shared office's card; initials when there is no portrait. */
function RepFace({ rep }: { rep: DistrictRepresentative | null | undefined }) {
  const ambiguous = rep?.status === 'ambiguous';
  return (
    <span className="hgab-dc-face bdx-face" aria-hidden="true">
      <span className="hgab-dc-face-initials">{ambiguous ? '2' : rep ? initialsOf(displayName(rep.name)) : '?'}</span>
      {!ambiguous && rep?.portrait_url && (
        <img src={rep.portrait_url} alt="" loading="lazy" width={34} height={34} onError={(e) => e.currentTarget.remove()} />
      )}
    </span>
  );
}

/** A table row's district: the face, the district's page, and its representative. */
function DistrictWho({ card }: { card: DistrictCard }) {
  return (
    <span className="bdx-who">
      <RepFace rep={card.representative} />
      <span className="bdx-who-body">
        <Link to={bicamDistrictPath(card.id)}>{card.label}</Link>
        <small>{repText(card.representative)}</small>
      </span>
    </span>
  );
}

const regionLabel = (k: RegionSectionKey) => (k === 'other' ? 'Other' : regionNames(k).name);

function RegionRow({ k, count, cols }: { k: RegionSectionKey; count: number; cols: number }) {
  return (
    <tr className="bdx-dt-region" id={regionAnchor(k)}>
      <th scope="colgroup" colSpan={cols}>{regionLabel(k)}<small>{n(count)} {count === 1 ? 'district' : 'districts'}</small></th>
    </tr>
  );
}

/** What the sidebar watches for the region in view: the region headings when the list is by region, else every district. */
function trackOf(cards: readonly DistrictCard[], groups: ReadonlyArray<{ key: RegionSectionKey }> | null) {
  return groups
    ? groups.map((g) => ({ id: regionAnchor(g.key), region: g.key }))
    : cards.map((c) => ({ id: districtAnchor(c.id), region: districtRegionKey(c) }));
}

// ---------------------------------------------------------------------------------------------------------------------
// District Engineering Offices, as one table
// ---------------------------------------------------------------------------------------------------------------------

/** An office group's figures: its offices' projects in the three, added up once. */
function officeFigures(data: BicamDistrictsData, ids: readonly string[]): (ListFigures & { added_rows: number; put_back_rows: number; left_out_rows: number; bicam_removed_rows: number }) | null {
  const offices = districtOffices(data, ids);
  return offices.length ? sumOffices(offices) : null;
}

/** `?view=list&layout=table`: every card of the District Engineering Offices list as a row. */
export function OfficeTablePage({ data }: { data: BicamDistrictsData }) {
  const site = useDistrictSite();
  const copy = site.list ?? {};
  const index = data.house;
  const lp = useListParams();
  const search = useSearchDraft(lp);
  const cardFigures = useMemo(() => {
    const m = new Map<string, ReturnType<typeof officeFigures>>();
    for (const c of index.districts) m.set(c.id, officeFigures(data, cardOffices(c, index).map((o) => o.id)));
    return m;
  }, [data, index]);
  const { q, region, sort: { key, dir } } = lp;
  const { kept, cards, groups } = useMemo(
    () => orderDistricts(index, q, region, { key, dir }, (c) => cardFigures.get(c.id) ?? null),
    [index, q, region, key, dir, cardFigures],
  );
  const sections: Array<{ key: RegionSectionKey | null; units: ListUnit[]; count: number }> = groups
    ? groups.map((g) => ({ key: g.key, units: listUnits(g.cards, index), count: g.cards.length }))
    : [{ key: null, units: listUnits(cards, index), count: cards.length }];
  const rows = sections.reduce((a, s) => a + s.units.length, 0);
  const nav = useListNav(index, rows);
  const regionSize = useRegionSize(index);
  // The cards' sidebar: by district, or by office (`by=office`), with the bicam's figures (the site's).
  const tree = useMemo<SidebarRegion[]>(
    () => (lp.by === 'office' ? sidebarOfficeRegions(kept, index) : sidebarRegions(kept, index)),
    [lp.by, kept, index],
  );
  const { goDistrict, goRegion } = nav;
  // An office picked in the sidebar: its row (a shared office's row starts with its first district).
  const goOffice = useCallback((o: SidebarOffice) => { if (o.districts[0]) goDistrict(o.districts[0]); }, [goDistrict]);
  const { update } = lp;
  const setBy = useCallback((by: DistrictBrowse) => update({ by: by === 'office' ? 'office' : null }), [update]);
  const narrowed = Boolean(lp.q.trim() || lp.region) && (tree.length <= 3 || kept.length <= NARROW);
  const COLS = 11;
  return (
    <>
      <BicamHeader
        crumb={<><Link to={BICAM_DISTRICTS_ROOT}>Districts</Link> › District Engineering Offices</>}
        compiledMeta={`${n(index.districts.length)} districts · ${n(rows)} rows`}
      />
      <BicamHero
        compact
        crumb={<><Link to={BICAM_DISTRICTS_ROOT}>Districts</Link><span className="hgab-crumb-sep" aria-hidden="true">·</span><span className="hgab-crumb-here">District Engineering Offices</span></>}
        title="District Engineering Offices"
        dek={
          <>
            One row per DPWH office: a legislative district with the office that serves it, or a shared office with every
            district it serves. Each row has the office’s House bill, Senate and bicam amounts, and the projects the bicam
            report restores from the House bill, leaves out, removes and adds. {TIER_MEANING}
          </>
        }
        note={copy.heroNote}
      />
      <ListFrame
        offCard={copy.offCard}
        sidebar={
          <DistrictSidebar
            mode="list"
            regions={tree}
            regionSize={regionSize}
            query={search.draft}
            onQuery={search.setDraft}
            onCommit={search.commit}
            selectedId={nav.selectedId}
            focusRegion={nav.focusRegion}
            narrowed={narrowed}
            track={trackOf(cards, groups)}
            onRegion={groups ? goRegion : undefined}
            onDistrict={goDistrict}
            by={lp.by}
            onBy={setBy}
            onOffice={goOffice}
          />
        }
        controls={<ListControls index={index} lp={lp} search={search} offices />}
        count={
          <ListCount shown={cards.length} total={index.districts.length} lp={lp}>
            <span>· in {n(rows)} {rows === 1 ? 'row' : 'rows'}</span>
            <span>· a shared office is one row, its amounts not split</span>
          </ListCount>
        }
        foot={<>{copy.note}{copy.foot}</>}
      >
        {rows === 0 ? (
          <p className="hgab-dx-empty">No district matches these filters.</p>
        ) : (
          <div className="nep-table-wrap">
            <table className="nep-table sdx-table bdx-dt">
              <caption className="visually-hidden">DPWH offices in the bicam report, one row per office card</caption>
              <thead>
                <tr>
                  <SortTh k="name" lp={lp} num={false}>Legislative district · representative</SortTh>
                  <th scope="col">DPWH office</th>
                  <SortTh k="rows" lp={lp}>Projects</SortTh>
                  <SortTh k="house" lp={lp}>House bill</SortTh>
                  <SortTh k="senate" lp={lp}>Senate</SortTh>
                  <SortTh k="bicam" lp={lp}>Bicam</SortTh>
                  <SortTh k="change" lp={lp}>Change</SortTh>
                  <SortTh k="put_back" lp={lp} title={BICAM_STATUS_WORDS.put_back.plain}>Restored from House</SortTh>
                  <SortTh k="left_out" lp={lp} title={BICAM_STATUS_WORDS.left_out.plain}>Left out</SortTh>
                  <SortTh k="bicam_removed" lp={lp} title={BICAM_STATUS_WORDS.bicam_removed.plain}>Removed in the bicam</SortTh>
                  <SortTh k="added" lp={lp}>Not in House bill</SortTh>
                </tr>
              </thead>
              <tbody>
                {sections.map((s) => (
                  <OfficeSectionRows key={s.key ?? 'all'} section={s} data={data} cardFigures={cardFigures} cols={COLS} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ListFrame>
      <SiteFooter source={copy.sources} />
    </>
  );
}

function OfficeSectionRows({ section, data, cardFigures, cols }: {
  section: { key: RegionSectionKey | null; units: ListUnit[]; count: number };
  data: BicamDistrictsData;
  cardFigures: Map<string, ReturnType<typeof officeFigures>>;
  cols: number;
}) {
  const index = data.house;
  return (
    <>
      {section.key && <RegionRow k={section.key} count={section.count} cols={cols} />}
      {section.units.map((u) => {
        const districts = unitDistricts(u);
        const offices = u.kind === 'district' ? cardOffices(u.card, index) : u.group.offices;
        const f = u.kind === 'district' ? cardFigures.get(u.card.id) ?? null : officeFigures(data, offices.map((o) => o.id));
        return (
          <tr key={u.key} id={u.kind === 'district' ? districtAnchor(u.card.id) : undefined}>
            <th scope="row">
              <ul className="bdx-dt-districts">
                {districts.map((c) => (
                  <li key={c.id} id={u.kind === 'shared' ? districtAnchor(c.id) : undefined}><DistrictWho card={c} /></li>
                ))}
              </ul>
            </th>
            <td className="bdx-dt-office">
              {offices.length ? offices.map((o) => dpwhOfficeName(o.name)).join(' + ') : <span className="bdx-none">No DPWH office found</span>}
              {u.kind === 'shared' && <small>Shared by {districts.length} districts, not split</small>}
            </td>
            {f ? (
              <>
                <td className="num">{n(f.rows)}</td>
                <Money v={f.house_php} />
                <Money v={f.senate_php} />
                <Money v={f.bicam_php} />
                <Change to={f.bicam_php} from={f.house_php} />
                <Count rows={f.put_back_rows} php={f.put_back_php} />
                <Count rows={f.left_out_rows} php={f.left_out_php} />
                <Count rows={f.bicam_removed_rows} php={f.bicam_removed_php ?? 0} />
                <Count rows={f.added_rows} php={f.added_php ?? 0} />
              </>
            ) : <td colSpan={9} className="hgab-ds-null">No DPWH office, so no figure</td>}
          </tr>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Legislative Districts: each district's placed projects, as cards or a table
// ---------------------------------------------------------------------------------------------------------------------

/** `?view=list-legislative`: the page, with the sidebar, the controls, the switch, then the cards or the table. */
export function PlacedView({ data }: { data: BicamDistrictsData }) {
  const site = useDistrictSite();
  const copy = site.list ?? {};
  const index = data.house;
  const lp = useListParams();
  const search = useSearchDraft(lp);
  const placed = data.bicam.placed;
  const { q, region, sort: { key, dir } } = lp;
  const { kept, cards, groups } = useMemo(
    () => orderDistricts(index, q, region, { key, dir }, (c) => placed[c.id] ?? null),
    [index, q, region, key, dir, placed],
  );
  const table = lp.layout === 'table';
  const regionSize = useRegionSize(index);
  // Cards drawn before "Show more"; a link to one district or region (`#d-…`, `#region-…`) draws every card, so it can land on it.
  const [limit, setLimit] = useState(PAGE);
  const { hash } = useLocation();
  const drawn = table || hash ? cards.length : Math.min(limit, cards.length);
  const nav = useListNav(index, `${lp.layout}|${drawn}`);
  const tree = useMemo<SidebarRegion[]>(
    () => groupDistrictsByRegion(kept).map((g) => ({
      key: g.key,
      anchor: regionAnchor(g.key),
      districts: g.cards
        .map<SidebarDistrict>((c) => ({
          id: c.id, label: c.label, anchor: districtAnchor(c.id), hgab3_php: placed[c.id]?.bicam_php ?? null, shared: false, none: false, placed: true,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true })),
    })),
    [kept, placed],
  );
  const narrowed = Boolean(lp.q.trim() || lp.region) && (tree.length <= 3 || kept.length <= NARROW);
  const all = useMemo(() => placedTotals(placed), [placed]);
  const { own, other_deo: other, central } = all.by_office;
  // The projects the House bill doesn't have that no district gets: under a shared office, a regional office or the Central Office.
  const np = data.bicam.not_placed;
  const addedOff = np ? [np.added_shared, np.added_central, np.added_regional, np.added_other].reduce((a, t) => ({ rows: a.rows + t.rows, php: a.php + t.bicam_php }), { rows: 0, php: 0 }) : null;
  return (
    <>
      <BicamHeader
        crumb={<><Link to={BICAM_DISTRICTS_ROOT}>Districts</Link> › Legislative Districts</>}
        compiledMeta={`${n(index.districts.length)} districts · ${n(all.rows)} projects placed`}
      />
      <BicamHero
        compact
        crumb={<><Link to={BICAM_DISTRICTS_ROOT}>Districts</Link><span className="hgab-crumb-sep" aria-hidden="true">·</span><span className="hgab-crumb-here">Legislative Districts</span></>}
        title="Legislative Districts"
        dek={
          <>
            One {table ? 'row' : 'card'} per legislative district, with the bicam report’s DPWH projects placed in it. A House
            bill project sits where the House bill’s cards place it: by the place its title names, or by a DPWH office that
            serves only that district. A project the House bill doesn’t have is placed by its office when that office serves
            only that district. Each project counts once, so no figure is shared. {table
              ? 'Each row has their House bill, Senate and bicam amounts, and the projects the bicam report restores from the House bill, leaves out, removes and adds.'
              : 'Each card shows what the bicam report does with them.'}
          </>
        }
        note={
          <>
            A placement is where the documents put the work. It is not a verified site, and it says nothing about who asked
            for a project. The representative shown holds the seat in the 20th Congress; nothing here says or implies that a
            representative requested, sponsored or controlled a project. The bicam report changes amounts; it does not say
            why, or who asked. {DEO_MEANING}
          </>
        }
      />
      <ListFrame
        offCard={
          <p className="hgab-dx-offcard">
            <strong>{n(all.rows)}</strong> projects are placed in one legislative district: {fmt.php(all.bicam_php)} in the
            bicam report, {fmt.php(all.house_php)} in the House bill. {n(own.rows)} are listed under the district’s own DPWH
            office ({fmt.php(own.bicam_php)} in the bicam report), {n(other.rows)} under another district office
            ({fmt.php(other.bicam_php)}) and {n(central.rows)} under the Central Office ({fmt.php(central.bicam_php)}).
            {all.added_rows > 0 && <> They include {n(all.added_rows)} projects the House bill doesn’t have ({fmt.php(all.added_php)}), placed by their office.</>}
            {addedOff && addedOff.rows > 0 && <> Another {n(addedOff.rows)} projects the House bill doesn’t have ({fmt.php(addedOff.php)}) are under a shared office or the Central Office, so they are not placed.</>}{' '}
            <Link to={bicamDistrictsHref('list')}>Or see each district’s DPWH office →</Link>
          </p>
        }
        sidebar={
          <DistrictSidebar
            mode="list"
            figure="placed"
            regions={tree}
            regionSize={regionSize}
            query={search.draft}
            onQuery={search.setDraft}
            onCommit={search.commit}
            selectedId={nav.selectedId}
            focusRegion={nav.focusRegion}
            narrowed={narrowed}
            track={trackOf(cards, groups)}
            onRegion={groups ? nav.goRegion : undefined}
            onDistrict={nav.goDistrict}
          />
        }
        controls={<ListControls index={index} lp={lp} search={search} />}
        count={<ListCount shown={cards.length} total={index.districts.length} lp={lp} />}
        foot={
          <>
            <p className="hgab-dx-note">
              A district’s figures add the projects placed in it, in the House bill, the Senate’s version and the bicam
              report; a project the House bill doesn’t have is ₱0 in its House bill figure. “By office” splits them by the
              office that lists them, as the House bill’s cards do: the district’s own office, another district office, or the
              Central Office (a Central Office project is placed by the place its title names). The offices add up to the
              district’s figures. A project the bicam report leaves out adds nothing to its Bicam figure. The House bill, the
              Senate’s version and the bicam report are versions of one budget: compare them, never add them.
            </p>
            {copy.foot}
          </>
        }
      >
        {cards.length === 0 ? <p className="hgab-dx-empty">No district matches these filters.</p>
          : table ? <PlacedTable data={data} cards={cards} groups={groups} lp={lp} />
            : <PlacedCards data={data} cards={cards} groups={groups} drawn={drawn} more={() => setLimit(drawn + PAGE)} showAll={() => setLimit(cards.length)} />}
      </ListFrame>
      <SiteFooter source={bicamDistrictSources('DPWH OFFICE-TO-DISTRICT CROSSWALK (DEO2LEG)')} />
    </>
  );
}

function PlacedTable({ data, cards, groups, lp }: {
  data: BicamDistrictsData; cards: DistrictCard[]; groups: Array<{ key: RegionSectionKey; cards: DistrictCard[] }> | null; lp: ListParams;
}) {
  const sections = groups ?? [{ key: null, cards }];
  const all = placedTotals(data.bicam.placed);
  // The offices with any placed project (a regional office has none now; its column comes back if one does).
  const officeCols = PLACED_OFFICES.filter((o) => all.by_office[o].rows > 0);
  const COLS = 1 + officeCols.length + 9;
  return (
    <div className="nep-table-wrap">
      <table className="nep-table sdx-table bdx-dt bdx-dt-placed">
        <caption className="visually-hidden">
          The bicam report’s projects placed in each legislative district: the bicam amount by the office that lists them,
          then all of them in the House bill, the Senate’s version and the bicam report
        </caption>
        <thead>
          <tr className="bdx-dt-groups">
            <SortTh k="name" lp={lp} num={false} rowSpan={2}>Legislative district · representative</SortTh>
            <th scope="colgroup" colSpan={officeCols.length} className="bdx-dt-group" title="The office that lists the project, as on the House bill's cards">By office, bicam · projects</th>
            <th scope="colgroup" colSpan={9} className="bdx-dt-group">All offices</th>
          </tr>
          <tr>
            {officeCols.map((o) => <SortTh key={o} k={o} lp={lp} title={PLACED_OFFICE_WORDS[o].plain}>{PLACED_OFFICE_WORDS[o].label}</SortTh>)}
            <SortTh k="rows" lp={lp}>Projects</SortTh>
            <SortTh k="house" lp={lp}>House bill</SortTh>
            <SortTh k="senate" lp={lp}>Senate</SortTh>
            <SortTh k="bicam" lp={lp}>Bicam</SortTh>
            <SortTh k="change" lp={lp}>Change</SortTh>
            <SortTh k="put_back" lp={lp} title={BICAM_STATUS_WORDS.put_back.plain}>Restored from House</SortTh>
            <SortTh k="left_out" lp={lp} title={BICAM_STATUS_WORDS.left_out.plain}>Left out</SortTh>
            <SortTh k="bicam_removed" lp={lp} title={BICAM_STATUS_WORDS.bicam_removed.plain}>Removed in the bicam</SortTh>
            <SortTh k="added" lp={lp} title="Projects the House bill doesn’t have: Senate-added and kept, new in the bicam report, NEP projects restored">Not in House bill</SortTh>
          </tr>
        </thead>
        <tbody>
          {sections.map((s) => (
            <PlacedSectionRows key={s.key ?? 'all'} k={s.key} cards={s.cards} placed={data.bicam.placed} cols={COLS} officeCols={officeCols} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Placed in a district, all {n(Object.keys(data.bicam.placed).length)}</th>
            {officeCols.map((o) => <OfficeCell key={o} office={o} t={all.by_office[o]} />)}
            <td className="num">{n(all.rows)}</td>
            <Money v={all.house_php} /><Money v={all.senate_php} /><Money v={all.bicam_php} /><Change to={all.bicam_php} from={all.house_php} />
            <Count rows={all.put_back_rows} php={all.put_back_php} /><Count rows={all.left_out_rows} php={all.left_out_php} />
            <Count rows={all.bicam_removed_rows} php={all.bicam_removed_php} /><Count rows={all.added_rows} php={all.added_php} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function PlacedSectionRows({ k, cards, placed, cols, officeCols }: {
  k: RegionSectionKey | null; cards: DistrictCard[]; placed: Record<string, BicamPlaced>; cols: number; officeCols: readonly PlacedOffice[];
}) {
  return (
    <>
      {k && <RegionRow k={k} count={cards.length} cols={cols} />}
      {cards.map((d) => {
        const p = placed[d.id] ?? null;
        return (
          <tr key={d.id} id={districtAnchor(d.id)}>
            <th scope="row"><DistrictWho card={d} /></th>
            {p ? (
              <>
                {officeCols.map((o) => <OfficeCell key={o} office={o} t={p.by_office?.[o]} />)}
                <td className="num">{n(p.rows)}</td><Money v={p.house_php} /><Money v={p.senate_php} /><Money v={p.bicam_php} />
                <Change to={p.bicam_php} from={p.house_php} />
                <Count rows={p.put_back_rows} php={p.put_back_php} /><Count rows={p.left_out_rows} php={p.left_out_php} />
                <Count rows={p.bicam_removed_rows ?? 0} php={p.bicam_removed_php ?? 0} /><Count rows={p.added_rows ?? 0} php={p.added_php ?? 0} />
              </>
            ) : <td colSpan={cols - 1} className="hgab-ds-null">No project placed here</td>}
          </tr>
        );
      })}
    </>
  );
}

function PlacedCards({ data, cards, groups, drawn, more, showAll }: {
  data: BicamDistrictsData; cards: DistrictCard[]; groups: Array<{ key: RegionSectionKey; cards: DistrictCard[] }> | null;
  drawn: number; more: () => void; showAll: () => void;
}) {
  const shown = cards.slice(0, drawn);
  const shownIds = new Set(shown.map((c) => c.id));
  // The list's own region order (by region, the groups; else one flat section).
  const sections = groups
    ? groups.map((g) => ({ key: g.key as RegionSectionKey | null, total: g.cards.length, cards: g.cards.filter((c) => shownIds.has(c.id)) })).filter((s) => s.cards.length)
    : [{ key: null as RegionSectionKey | null, total: shown.length, cards: shown }];
  const rest = cards.length - shown.length;
  return (
    <>
      {sections.map((s) => (
        <section key={s.key ?? 'all'} className="bdx-region-sec" id={s.key ? regionAnchor(s.key) : undefined} aria-label={s.key ? regionLabel(s.key) : 'Legislative districts'}>
          {s.key && <h2 className="bdx-region-head">{regionLabel(s.key)}<small>{n(s.total)} {s.total === 1 ? 'district' : 'districts'}</small></h2>}
          <div className="hgab-dx-grid">
            {s.cards.map((c) => <PlacedCard key={c.id} card={c} p={data.bicam.placed[c.id] ?? null} />)}
          </div>
        </section>
      ))}
      {rest > 0 && (
        <p className="hgab-dx-more">
          <button type="button" className="nep-more" onClick={more}>Show {n(Math.min(PAGE, rest))} more</button>{' '}
          <button type="button" className="nep-more" onClick={showAll}>Show all {n(cards.length)}</button>
        </p>
      )}
    </>
  );
}

/**
 * How a card's projects were placed and which office lists them in the House bill, as the House bill's cards show it
 * (HgabDistrictsPlaced's PlacedPanel), with the bicam's amounts.
 */
function PlacedHow({ byOffice, byBasis }: { byOffice: NonNullable<BicamPlaced['by_office']>; byBasis: NonNullable<BicamPlaced['by_basis']> }) {
  const line = (key: string, label: string, plain: string, t: BicamTally) => (
    <li key={key} title={`${plain}. ${n(t.rows)} ${t.rows === 1 ? 'project' : 'projects'}: House bill ${fmt.php(t.house_php, { unit: 'full' })} → Bicam ${fmt.php(t.bicam_php, { unit: 'full' })}`}>
      <span>{label}</span>
      <strong>{fmt.php(t.bicam_php)}</strong>
      <small>{n(t.rows)}</small>
    </li>
  );
  return (
    <div className="hgab-dp-how">
      <p className="hgab-dp-how-head">Placed by <small>bicam amounts</small></p>
      <ul>{PLACED_BASES.filter((b) => byBasis[b].rows > 0).map((b) => line(b, PLACED_BASIS_WORDS[b].short, PLACED_BASIS_WORDS[b].plain, byBasis[b]))}</ul>
      <p className="hgab-dp-how-head">Listed under <small>bicam amounts</small></p>
      <ul>{PLACED_OFFICES.filter((o) => byOffice[o].rows > 0).map((o) => line(o, PLACED_OFFICE_WORDS[o].short, PLACED_OFFICE_WORDS[o].plain, byOffice[o]))}</ul>
    </div>
  );
}

/** One legislative district's placed projects: House bill → bicam, each status in the card table, how they were placed and their offices. */
const PlacedCard = memo(function PlacedCard({ card, p }: { card: DistrictCard; p: BicamPlaced | null }) {
  const rep = card.representative;
  const ambiguous = rep?.status === 'ambiguous';
  const hid = `bdx-pc-${card.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const regionKey = districtRegionKey(card);
  return (
    <article className="hgab-dc hgab-dp" id={districtAnchor(card.id)} aria-labelledby={hid}>
      <header className="hgab-dc-head">
        {!ambiguous && <Portrait rep={rep} />}
        <div className="hgab-dc-title">
          <p className="hgab-dc-eyebrow"><span title={card.region ?? undefined}>{regionKey === 'other' ? card.region ?? 'Region not recorded' : regionNames(regionKey).name}</span></p>
          <h3 className="hgab-dc-district" id={hid} tabIndex={-1}><Link to={bicamDistrictPath(card.id)}>{card.label}</Link></h3>
          <RepresentativeBlock rep={rep} />
        </div>
      </header>
      {p ? (
        <div className="hgab-dc-br hgab-dp-panel">
          <p className="bdx-card-count">{n(p.rows)} {p.rows === 1 ? 'project' : 'projects'}</p>
          <Fy27Headline
            nep={p.house_php}
            hgab3={p.bicam_php}
            net={p.bicam_php - p.house_php}
            from="House bill"
            to="Bicam"
            scope="The projects placed in this district, in the House bill and the bicam report"
          />
          <StatusTable
            caption={`${card.label}: its placed projects by what the bicam report does with them`}
            rows={p.status
              ? statusRows((s) => p.status?.[s], CARD_STATUSES)
              : statusRows((s) => (s === 'put_back' ? { rows: p.put_back_rows, house_php: 0, senate_php: 0, bicam_php: p.put_back_php }
                : s === 'left_out' ? { rows: p.left_out_rows, house_php: p.left_out_php, senate_php: 0, bicam_php: 0 } : undefined), ['put_back', 'left_out'])}
          />
          {p.by_office?.own && p.by_basis && <PlacedHow byOffice={p.by_office} byBasis={p.by_basis} />}
        </div>
      ) : (
        <p className="hgab-dc-br-empty hgab-dp-none">No project is placed in this district. Its office’s projects name other places, or none.</p>
      )}
      <footer className="hgab-card-ctas">
        <Link className="hgab-cta hgab-cta-primary" to={bicamDistrictPath(card.id)}>Open district →</Link>
        {!ambiguous && rep?.juris_url && (
          <a className="hgab-cta hgab-cta-quiet" href={rep.juris_url} target="_blank" rel="noopener noreferrer" title="Bills and profile on bills.juris.ph">More Info ↗</a>
        )}
      </footer>
    </article>
  );
});
