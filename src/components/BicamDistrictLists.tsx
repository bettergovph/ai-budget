/**
 * The bicam district lists as cards or one table. Jason, 2026-12-23: "The districts districts?view=list-legislative
 * should have the card and table view"; "Both district views should have the table and card view".
 *
 * - District Engineering Offices as a table (`?view=list&layout=table`; the cards are the House bill's, through
 *   BicamDistrictBits): a row per card, a lone district with its office or a shared office with every district it
 *   serves, and the office's House bill, Senate and bicam amounts, change, put back, left out and the projects the House
 *   bill doesn't have, once, not split.
 * - Legislative Districts (`?view=list-legislative`): each district's own placed projects, as cards (the default) or a
 *   table (`layout=table`).
 *
 * Search, region and order live in the address (`q`, `region`, `tsort`/`tdir`); a column header sorts by its figure;
 * `#d-<district>` lands on a district's card or row. "Show as: Cards · Table" (LayoutToggle) heads both lists.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import SiteFooter from './SiteFooter';
import { SectionHead } from './shared';
import { SignedPhp } from './HgabBits';
import { Fy27Headline, Portrait, RepresentativeBlock } from './HgabDistrictBits';
import { BicamHeader, BicamHero, BicamNotice } from './BicamBits';
import { LayoutToggle, StatusTable } from './BicamDistrictBits';
import * as fmt from '../lib/format';
import { formatPct, pctChange, regionKeyOf, type DistrictCard, type DistrictRepresentative, type HgabDistrictIndex } from '../lib/hgab';
import {
  TIER_MEANING, cardOffices, districtAnchor, districtRegionKey, dpwhOfficeName, filterDistricts, groupDistrictsByRegion, listUnits, regionFilterKey,
  regionNames, regionOptionLabel, regionsOf, unitDistricts, type ListUnit, type RegionSectionKey,
} from '../lib/hgab-districts';
import { displayName } from '../lib/hgab-leaderboard';
import { useDistrictSite } from '../lib/district-site';
import {
  BICAM_DISTRICTS_ROOT, DEFAULT_LIST_SORT, HOUSE_STATUSES, LIST_SORT_COLUMNS, LIST_SORT_PRESETS, bicamDistrictPath, districtOffices, firstDir,
  layoutOf, listSortOf, sortByFigure, statusRows, sumOffices, type BicamDistrictsData, type BicamPlaced, type ListDir, type ListFigures,
  type ListSort, type ListSortKey,
} from '../lib/bicam-districts';

const n = (v: number) => v.toLocaleString('en-US');
/** Cards drawn before "Show more". */
const PAGE = 60;
const byLabel = (a: DistrictCard, b: DistrictCard) => a.label.localeCompare(b.label, 'en', { numeric: true });

// ---------------------------------------------------------------------------------------------------------------------
// The address: search, region, order, layout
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
  return { q: params.get('q') ?? '', region: params.get('region') ?? '', sort, layout: layoutOf(params), update, setSort };
}
type ListParams = ReturnType<typeof useListParams>;

/** The districts the search and region keep, in the list's order; by region, the region groups too. */
function orderDistricts(index: HgabDistrictIndex, lp: ListParams, figures: (c: DistrictCard) => ListFigures | null) {
  const kept = filterDistricts(index, { q: lp.q, region: lp.region, tier: '', office: '' });
  const { key, dir } = lp.sort;
  if (key === 'region') {
    const groups = groupDistrictsByRegion([...kept].sort(byLabel));
    if (dir === 'desc') groups.reverse();
    return { cards: groups.flatMap((g) => g.cards), groups };
  }
  if (key === 'name') {
    const cards = [...kept].sort(byLabel);
    return { cards: dir === 'desc' ? cards.reverse() : cards, groups: null };
  }
  return { cards: sortByFigure(kept, figures, (c) => c.label, lp.sort), groups: null };
}

/** Scrolls to `#d-<district>` (a card or a row) once it is drawn, and marks it for a moment. */
function useHashTarget(drawn: unknown) {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('is-flash');
    const t = window.setTimeout(() => el.classList.remove('is-flash'), 2000);
    return () => window.clearTimeout(t);
  }, [hash, drawn]);
  return hash;
}

function ListControls({ index, lp, offices = false, children }: { index: HgabDistrictIndex; lp: ListParams; offices?: boolean; children?: ReactNode }) {
  const { q, update } = lp;
  // The search box shows what you type at once; the address follows 250 ms after a pause.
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
  const regionOptions = useMemo(() => regionsOf(index), [index]);
  const regionKey = regionFilterKey(lp.region);
  const regionValue = regionKey ? regionOptions.find((r) => regionKeyOf(r) === regionKey) ?? lp.region : lp.region;
  const presets = LIST_SORT_PRESETS.filter((p) => offices || !p.offices);
  const current = `${lp.sort.key}:${lp.sort.dir}`;
  const known = presets.some((p) => `${p.key}:${p.dir}` === current);
  return (
    <div className="nep-explore-controls hgab-dx-controls bdx-controls">
      <label className="hgab-dx-search">
        <span>Search</span>
        <input
          className="text-input"
          type="search"
          placeholder="district, representative, office…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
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
      {children}
    </div>
  );
}

/** A column header that sorts the list by its figure (largest first; again, smallest first). */
function SortTh({ k, lp, children, num = true }: { k: ListSortKey; lp: ListParams; children: ReactNode; num?: boolean }) {
  const on = lp.sort.key === k;
  return (
    <th scope="col" className={num ? 'num' : undefined} aria-sort={on ? (lp.sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button
        type="button"
        onClick={() => lp.setSort({ key: k, dir: on ? (lp.sort.dir === 'asc' ? 'desc' : 'asc') : firstDir(k) })}
        title={`Sort by ${LIST_SORT_COLUMNS[k].toLowerCase()}`}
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

function repText(rep: DistrictRepresentative | null | undefined): string {
  if (!rep) return 'No representative found';
  if (rep.status === 'ambiguous') return `${(rep.candidates ?? []).length || 'Several'} members listed`;
  return displayName(rep.name);
}
const regionLabel = (k: RegionSectionKey) => (k === 'other' ? 'Other' : regionNames(k).name);

function RegionRow({ k, count, cols }: { k: RegionSectionKey; count: number; cols: number }) {
  return (
    <tr className="bdx-dt-region">
      <th scope="colgroup" colSpan={cols}>{regionLabel(k)}<small>{n(count)} {count === 1 ? 'district' : 'districts'}</small></th>
    </tr>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// District Engineering Offices, as one table
// ---------------------------------------------------------------------------------------------------------------------

/** An office group's figures: its offices' projects in the three, added up once. */
function officeFigures(data: BicamDistrictsData, ids: readonly string[]): (ListFigures & { added_rows: number; put_back_rows: number; left_out_rows: number }) | null {
  const offices = districtOffices(data, ids);
  return offices.length ? sumOffices(offices) : null;
}

/** `?view=list&layout=table`: every card of the District Engineering Offices list as a row. */
export function OfficeTablePage({ data }: { data: BicamDistrictsData }) {
  const site = useDistrictSite();
  const copy = site.list ?? {};
  const index = data.house;
  const lp = useListParams();
  const cardFigures = useMemo(() => {
    const m = new Map<string, ReturnType<typeof officeFigures>>();
    for (const c of index.districts) m.set(c.id, officeFigures(data, cardOffices(c, index).map((o) => o.id)));
    return m;
  }, [data, index]);
  const { cards, groups } = orderDistricts(index, lp, (c) => cardFigures.get(c.id) ?? null);
  const sections: Array<{ key: RegionSectionKey | null; units: ListUnit[]; count: number }> = groups
    ? groups.map((g) => ({ key: g.key, units: listUnits(g.cards, index), count: g.cards.length }))
    : [{ key: null, units: listUnits(cards, index), count: cards.length }];
  const rows = sections.reduce((a, s) => a + s.units.length, 0);
  useHashTarget(rows);
  const COLS = 10;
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
            report puts back, leaves out and adds. {TIER_MEANING}
          </>
        }
        note={copy.heroNote}
      />
      <main className="nep-main sdx-main">
        <LayoutToggle />
        {copy.offCard}
        <ListControls index={index} lp={lp} offices />
        <p className="bdx-count" role="status">
          <strong>{n(cards.length)}</strong> of {n(index.districts.length)} districts · in {n(rows)} {rows === 1 ? 'row' : 'rows'} · a shared office is one row,
          its amounts not split
        </p>
        {copy.asOf}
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
                  <SortTh k="put_back" lp={lp}>Put back</SortTh>
                  <SortTh k="left_out" lp={lp}>Left out</SortTh>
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
        {copy.note}
        {copy.foot}
        <BicamNotice />
      </main>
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
                  <li key={c.id} id={u.kind === 'shared' ? districtAnchor(c.id) : undefined}>
                    <Link to={bicamDistrictPath(c.id)}>{c.label}</Link><small>{repText(c.representative)}</small>
                  </li>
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
                <Count rows={f.added_rows} php={f.added_php ?? 0} />
              </>
            ) : <td colSpan={8} className="hgab-ds-null">No DPWH office, so no figure</td>}
          </tr>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Legislative Districts: each district's placed projects, as cards or a table
// ---------------------------------------------------------------------------------------------------------------------

/** `?view=list-legislative`: the switch, the controls, then the cards or the table. */
export function PlacedView({ data }: { data: BicamDistrictsData }) {
  const index = data.house;
  const lp = useListParams();
  const placed = data.bicam.placed;
  const { cards, groups } = orderDistricts(index, lp, (c) => placed[c.id] ?? null);
  const t = Object.values(placed).reduce((a, p) => a + p.rows, 0);
  return (
    <>
      <LayoutToggle />
      <SectionHead
        eyebrow="Projects placed in each district"
        headline={`${n(t)} House bill projects placed in a legislative district`}
        dek="A project is placed by the place its title names, or by its office when that office serves one district. A placement is where the work is, not who asked for it. Only House bill projects are placed; the projects the bicam report adds are not."
      />
      <ListControls index={index} lp={lp} />
      <p className="bdx-count" role="status"><strong>{n(cards.length)}</strong> of {n(index.districts.length)} districts</p>
      {cards.length === 0 ? <p className="hgab-dx-empty">No district matches these filters.</p>
        : lp.layout === 'table' ? <PlacedTable data={data} cards={cards} groups={groups} lp={lp} />
          : <PlacedCards data={data} cards={cards} grouped={groups != null} />}
    </>
  );
}

function PlacedTable({ data, cards, groups, lp }: {
  data: BicamDistrictsData; cards: DistrictCard[]; groups: Array<{ key: RegionSectionKey; cards: DistrictCard[] }> | null; lp: ListParams;
}) {
  useHashTarget(cards.length);
  const sections = groups ?? [{ key: null, cards }];
  const all = Object.values(data.bicam.placed).reduce((a, p) => ({
    rows: a.rows + p.rows, house_php: a.house_php + p.house_php, senate_php: a.senate_php + p.senate_php, bicam_php: a.bicam_php + p.bicam_php,
    put_back_rows: a.put_back_rows + p.put_back_rows, put_back_php: a.put_back_php + p.put_back_php,
    left_out_rows: a.left_out_rows + p.left_out_rows, left_out_php: a.left_out_php + p.left_out_php,
  }), { rows: 0, house_php: 0, senate_php: 0, bicam_php: 0, put_back_rows: 0, put_back_php: 0, left_out_rows: 0, left_out_php: 0 });
  const COLS = 8;
  return (
    <div className="nep-table-wrap">
      <table className="nep-table sdx-table bdx-dt">
        <caption className="visually-hidden">House bill projects placed in each legislative district, in the bicam report</caption>
        <thead>
          <tr>
            <SortTh k="name" lp={lp} num={false}>Legislative district · representative</SortTh>
            <SortTh k="rows" lp={lp}>Projects</SortTh>
            <SortTh k="house" lp={lp}>House bill</SortTh>
            <SortTh k="senate" lp={lp}>Senate</SortTh>
            <SortTh k="bicam" lp={lp}>Bicam</SortTh>
            <SortTh k="change" lp={lp}>Change</SortTh>
            <SortTh k="put_back" lp={lp}>Put back</SortTh>
            <SortTh k="left_out" lp={lp}>Left out</SortTh>
          </tr>
        </thead>
        <tbody>
          {sections.map((s) => (
            <PlacedSectionRows key={s.key ?? 'all'} k={s.key} cards={s.cards} placed={data.bicam.placed} cols={COLS} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Placed in a district, all {n(Object.keys(data.bicam.placed).length)}</th><td className="num">{n(all.rows)}</td>
            <Money v={all.house_php} /><Money v={all.senate_php} /><Money v={all.bicam_php} /><Change to={all.bicam_php} from={all.house_php} />
            <Count rows={all.put_back_rows} php={all.put_back_php} /><Count rows={all.left_out_rows} php={all.left_out_php} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function PlacedSectionRows({ k, cards, placed, cols }: { k: RegionSectionKey | null; cards: DistrictCard[]; placed: Record<string, BicamPlaced>; cols: number }) {
  return (
    <>
      {k && <RegionRow k={k} count={cards.length} cols={cols} />}
      {cards.map((d) => {
        const p = placed[d.id] ?? null;
        return (
          <tr key={d.id} id={districtAnchor(d.id)}>
            <th scope="row"><Link to={bicamDistrictPath(d.id)}>{d.label}</Link><small>{repText(d.representative)}</small></th>
            {p ? (
              <>
                <td className="num">{n(p.rows)}</td><Money v={p.house_php} /><Money v={p.senate_php} /><Money v={p.bicam_php} />
                <Change to={p.bicam_php} from={p.house_php} />
                <Count rows={p.put_back_rows} php={p.put_back_php} /><Count rows={p.left_out_rows} php={p.left_out_php} />
              </>
            ) : <td colSpan={cols - 1} className="hgab-ds-null">No House bill project placed here</td>}
          </tr>
        );
      })}
    </>
  );
}

function PlacedCards({ data, cards, grouped }: { data: BicamDistrictsData; cards: DistrictCard[]; grouped: boolean }) {
  const hash = useLocation().hash;
  const [limit, setLimit] = useState(PAGE);
  // A link to one district (`#d-…`) draws every card, so it can land on it.
  const shown = hash ? cards : cards.slice(0, limit);
  useHashTarget(shown.length);
  const sections = grouped ? groupDistrictsByRegion(shown) : [{ key: null as RegionSectionKey | null, cards: shown }];
  // Keep the region order the list chose (groupDistrictsByRegion re-sorts by region).
  if (grouped && shown.length && districtRegionKey(shown[0]) !== sections[0]?.key) sections.reverse();
  const totalIn = (k: RegionSectionKey) => cards.filter((c) => districtRegionKey(c) === k).length;
  const rest = cards.length - shown.length;
  // `.hgab-dx-content` sizes the grid to its column (three cards, two, one), as on the House bill's lists.
  return (
    <div className="hgab-dx-content">
      {sections.map((s) => (
        <section key={s.key ?? 'all'} aria-label={s.key ? regionLabel(s.key) : 'Legislative districts'}>
          {s.key && <h2 className="bdx-region-head">{regionLabel(s.key)}<small>{n(totalIn(s.key))} {totalIn(s.key) === 1 ? 'district' : 'districts'}</small></h2>}
          <div className="hgab-dx-grid">
            {s.cards.map((c) => <PlacedCard key={c.id} card={c} p={data.bicam.placed[c.id] ?? null} />)}
          </div>
        </section>
      ))}
      {rest > 0 && (
        <p className="hgab-dx-more">
          <button type="button" className="nep-more" onClick={() => setLimit(limit + PAGE)}>Show {n(Math.min(PAGE, rest))} more</button>{' '}
          <button type="button" className="nep-more" onClick={() => setLimit(cards.length)}>Show all {n(cards.length)}</button>
        </p>
      )}
    </div>
  );
}

/** One legislative district's placed projects: House bill → bicam, then each status in the card table. */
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
            scope="The House bill projects placed in this district, in the House bill and the bicam report"
          />
          <StatusTable
            caption={`${card.label}: its placed projects by what the bicam report does with them`}
            rows={p.status
              ? statusRows((s) => p.status?.[s as (typeof HOUSE_STATUSES)[number]], HOUSE_STATUSES)
              : statusRows((s) => (s === 'put_back' ? { rows: p.put_back_rows, house_php: 0, senate_php: 0, bicam_php: p.put_back_php }
                : s === 'left_out' ? { rows: p.left_out_rows, house_php: p.left_out_php, senate_php: 0, bicam_php: 0 } : undefined), ['put_back', 'left_out'])}
          />
        </div>
      ) : (
        <p className="hgab-dc-br-empty hgab-dp-none">No House bill project is placed in this district. Its office’s projects name other places, or none.</p>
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
