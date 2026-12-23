/**
 * The bicam's district cards. The bicam list (`/bicam/2027/districts?view=list`) draws the House bill's cards, list and
 * sidebar (HgabDistrictBits, HgabDistrictSidebar, HgabDistricts' `DistrictsCardsList`) through `DistrictSiteContext`
 * (lib/district-site.ts), as the Senate's do (SenateDistrictBits.tsx), with the bicam's addresses, figures and words:
 *
 * - the card's first tab, "2027: House bill vs Bicam": House bill → bicam on the office's projects, a bar of the budget
 *   the report moves against the House bill (left out, reduced, raised, the projects it adds), and each status's projects
 *   and pesos (put back, left out, …), beside the House insertions it keeps;
 * - a fourth figure under History, the bicam's, with its change from the House bill;
 * - the sorts by the bicam's figure ("Largest bicam amount", "Biggest cut from the House bill");
 * - the sidebar's and each region heading's figure, the bicam's.
 *
 * Office figures follow the House pages' rules (scripts/bicam/build_districts.py): an office that serves several
 * districts is shown whole, never split; lines that changed office or have none are held out.
 */
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { DisclaimerNotice, SignedPhp } from './HgabBits';
import { Fy27Headline } from './HgabDistrictBits';
import { BicamHeader, BicamHero } from './BicamBits';
import * as fmt from '../lib/format';
import { longDate } from '../lib/seo';
import { DistrictSiteContext, type DistrictSite } from '../lib/district-site';
import type { DistrictCard, HgabDistrictIndex, OfficeHistory } from '../lib/hgab';
import { DISTRICT_SORT_LABELS, TIER_MEANING, cardOffices, dpwhOfficeName, type DistrictSortKey, type OfficeGroup } from '../lib/hgab-districts';
import { DEO_MEANING } from '../lib/hgab-leaderboard';
import {
  BICAM_DISTRICTS_ROOT, BICAM_DPWH_SOURCE, BicamDistrictsContext, addsOnCards, bicamAdds, bicamDistrictPath, bicamDistrictSources, bicamPlacedHref,
  officeProjectsHref, officeStatus, sumOfficeIds, useBicamDistricts, type BicamDistrictsData, type BicamDistrictsFile, type BicamOfficeStatus,
} from '../lib/bicam-districts';

/**
 * The panel's cells, in the House panel's colours: left out reads as a deletion, a reduction as a decrease; put back in
 * the Senate pages' "restored" teal; the projects the House bill doesn't have in the Senate's blue (its insertions kept)
 * and the bicam's violet (its own, and NEP projects put back), shown only when the office has any.
 */
const PANEL_ROWS: ReadonlyArray<{ status: BicamOfficeStatus; group: string; label: string; sub: string; ifAny?: boolean }> = [
  { status: 'put_back', group: 'senate_restored', label: 'Put back', sub: 'the Senate removed it' },
  { status: 'left_out', group: 'nep_only', label: 'Left out', sub: 'not in the bicam report' },
  { status: 'reduced', group: 'decreased', label: 'Reduced', sub: 'less than in the House bill' },
  { status: 'raised', group: 'increased', label: 'Raised', sub: 'more than in the House bill' },
  { status: 'senate_kept', group: 'senate_added', label: 'Senate-added, kept', sub: 'not in the House bill', ifAny: true },
  { status: 'report_only', group: 'bicam_new', label: 'New in the bicam', sub: 'in neither version', ifAny: true },
  { status: 'nep_put_back', group: 'bicam_new', label: 'NEP project put back', sub: 'not in the House bill', ifAny: true },
  { status: 'unchanged', group: 'unchanged', label: 'Unchanged', sub: 'as in the House bill' },
];

/** "−₱1.2B", "+₱30.0M", "₱688.8M"; "—" when the group is empty. */
function amount(sign: '+' | '−' | '', rows: number, php: number): string {
  if (!rows && !php) return '—';
  return `${php ? sign : ''}${fmt.php(Math.abs(php))}`;
}

/**
 * One office in the bicam report, in the House card's 2027 panel: House bill → bicam and the net change, a bar of the
 * budget the report moves against the House bill (left out hatched), then each status with its projects and pesos.
 */
export function BicamOfficePanel({ office, withName = false }: { office: OfficeHistory; withName?: boolean }) {
  const d = useBicamDistricts();
  const s = d?.bicam.offices[office.id];
  const name = withName ? <p className="hgab-dc-br-office">{dpwhOfficeName(office.name)}</p> : null;
  if (!d || !s || !s.rows) {
    return (
      <div className="hgab-dc-br">
        {name}
        <p className="hgab-dc-br-empty">No project of this office in the bicam report.</p>
      </div>
    );
  }
  const added = bicamAdds(s);
  const cells = PANEL_ROWS.filter((r) => !r.ifAny || officeStatus(s, r.status).rows).map((r) => {
    const t = officeStatus(s, r.status);
    const moved = r.status === 'unchanged' ? null : r.status === 'left_out' ? -t.house_php : t.bicam_php - t.house_php;
    return {
      ...r, rows: t.rows,
      // Left out, reduced, raised and the new ones show what the report moves; put back and unchanged, what it gives.
      text: r.status === 'put_back' || r.status === 'unchanged' ? amount('', t.rows, t.bicam_php) : amount(moved! < 0 ? '−' : '+', t.rows, moved!),
      title: `${r.label}: ${t.rows.toLocaleString()} ${t.rows === 1 ? 'project' : 'projects'}, House bill ${fmt.php(t.house_php, { unit: 'full' })} → Senate ${fmt.php(t.senate_php, { unit: 'full' })} → Bicam ${fmt.php(t.bicam_php, { unit: 'full' })}`,
      moved: moved == null ? 0 : Math.abs(moved),
    };
  });
  const moving = cells.filter((c) => c.moved > 0);
  const total = moving.reduce((a, c) => a + c.moved, 0);
  const ins = s.inserted;
  return (
    <div className="hgab-dc-br">
      {name}
      <Fy27Headline
        nep={s.house_php}
        hgab3={s.bicam_php}
        net={s.bicam_php - s.house_php}
        from="House bill"
        to="Bicam"
        scope={`The office’s House bill projects${added.rows ? ' and the projects the bicam report adds' : ''}, in the House bill and the bicam report`}
      />
      {total > 0 && (
        <span className="hgab-dc-br-bar" role="img" aria-label={`What the bicam report changes from the House bill: ${moving.map((c) => `${c.label} ${c.text}`).join(', ')}`}>
          {moving.map((c) => <span key={c.status} className={`is-${c.group}`} style={{ width: `${(c.moved / total) * 100}%` }} />)}
        </span>
      )}
      <dl className="hgab-dc-br-grid">
        {cells.map((c) => (
          <div key={c.status} className={`hgab-dc-br-cell is-${c.group} ${c.rows ? '' : 'is-zero'}`.trim()} title={c.title}>
            <dt>{c.label}<small>{c.sub}</small></dt>
            <dd>
              <strong>{c.text}</strong>
              <span>{c.rows.toLocaleString()} {c.rows === 1 ? 'project' : 'projects'}</span>
            </dd>
          </div>
        ))}
        <div
          className={`hgab-dc-br-cell is-house_only ${ins.rows ? '' : 'is-zero'}`.trim()}
          title={`House insertions (no matching NEP line): ${ins.rows.toLocaleString()}, ${fmt.php(ins.house_php, { unit: 'full' })} in the House bill. The bicam report leaves out ${ins.left_rows.toLocaleString()} (${fmt.php(ins.left_php, { unit: 'full' })}) and keeps ${ins.kept_rows.toLocaleString()} (${fmt.php(ins.kept_php, { unit: 'full' })}). Also counted in the cells beside.`}
        >
          <dt>House insertions kept<small>not in the NEP; also counted beside</small></dt>
          <dd>
            <strong>{amount('', ins.kept_rows, ins.kept_php)}</strong>
            <span>{ins.kept_rows.toLocaleString()} of {ins.rows.toLocaleString()} {ins.rows === 1 ? 'project' : 'projects'}</span>
          </dd>
        </div>
      </dl>
      <p className="hgab-dc-br-note">The bicam report changes amounts and adds projects; it does not say why, or who asked.</p>
    </div>
  );
}

/** A district's offices in the bicam report, added up (each office once). */
function cardBicam(d: BicamDistrictsFile, card: DistrictCard, index: HgabDistrictIndex) {
  return sumOfficeIds(d, cardOffices(card, index).map((o) => o.id));
}

function bicamSite(data: BicamDistrictsData): DistrictSite {
  const { house, bicam } = data;
  const byId = new Map(house.districts.map((c) => [c.id, c] as const));
  const root = BICAM_DISTRICTS_ROOT;
  const placed = bicamPlacedHref();
  const offCard = bicam.total.bicam_php - bicam.deo.bicam_php;
  const added = addsOnCards(bicam);
  const sortMetric = (t: ReturnType<typeof sumOfficeIds>, key: DistrictSortKey) =>
    !t ? undefined : key === 'hgab3' ? t.bicam_php : key === 'change' ? t.house_php - t.bicam_php : undefined;
  return {
    root,
    districtHref: (id) => (id ? bicamDistrictPath(id) : root),
    placedHref: (anchor) => bicamPlacedHref(anchor),
    officeProjectsHref,
    fy27Label: '2027: House bill vs Bicam',
    Fy27Panel: BicamOfficePanel,
    extraFigure: (offices) => {
      const t = sumOfficeIds(bicam, offices.map((o) => o.id));
      if (!t) return null;
      return {
        label: '2027 Bicam',
        title: 'The bicam report (Annex A-5): the office’s House bill projects and the projects the report adds.',
        php: t.bicam_php,
        delta: (
          <span className="hgab-delta-line" title={`Bicam against the House bill: House bill ${fmt.php(t.house_php, { unit: 'full' })} → Bicam ${fmt.php(t.bicam_php, { unit: 'full' })}`}>
            <SignedPhp value={t.bicam_php - t.house_php} /> <span className="hgab-delta">vs the House bill</span>
          </span>
        ),
      };
    },
    sortLabels: { ...DISTRICT_SORT_LABELS, hgab3: 'Largest bicam amount', change: 'Biggest cut from the House bill' },
    cardMetric: (card, index, key) => sortMetric(cardBicam(bicam, card, index), key),
    groupMetric: (group: OfficeGroup, key) => sortMetric(sumOfficeIds(bicam, group.offices.map((o) => o.id)), key),
    amountLabel: '2027 Bicam',
    officeAmount: (ids) => sumOfficeIds(bicam, ids)?.bicam_php ?? null,
    sidebarAmount: (id) => {
      const card = byId.get(id);
      const t = card ? cardBicam(bicam, card, house) : null;
      return t ? { php: t.bicam_php, title: `Bicam ${fmt.php(t.bicam_php, { unit: 'full' })} (House bill ${fmt.php(t.house_php, { unit: 'full' })})` } : null;
    },
    regionFigure: (cards, index) => {
      const ids = cards.flatMap((c) => cardOffices(c, index).map((o) => o.id));
      const t = sumOfficeIds(bicam, ids);
      return t ? { label: 'Bicam', php: t.bicam_php } : null;
    },
    Header: BicamHeader,
    Hero: BicamHero,
    list: {
      dek: (
        <>
          One card per legislative district, with the DPWH office that serves it. Its first tab shows what the bicam report
          does with the office’s House bill projects, and the projects it adds; History shows the office’s budget since 2020.
          A DPWH office that serves several districts has one card, listing each district and its representative. {TIER_MEANING}
        </>
      ),
      heroNote: (
        <>
          The representative shown holds the seat in the 20th Congress. Nothing here says or implies that a representative
          requested, sponsored or controlled a project. The bicam report changes amounts and adds projects; it does not say
          why, or who asked. {DEO_MEANING}
        </>
      ),
      offCard: (
        <p className="hgab-dx-offcard">
          <strong>{fmt.pct(offCard / bicam.total.bicam_php, 1)}</strong> of the DPWH budget in the bicam report ({fmt.php(offCard)})
          is on no district card, most of it under the Central Office.{' '}
          <Link to={root}>See where it is →</Link>{' '}
          <Link to={placed}>Or see each project placed in its district →</Link>
        </p>
      ),
      asOf: (
        <p className="hgab-dx-asof">
          {bicam.built_at && <>As of {longDate(bicam.built_at.slice(0, 10))} · </>}{BICAM_DPWH_SOURCE[0].toUpperCase()}{BICAM_DPWH_SOURCE.slice(1)},
          against the House bill at third reading
        </p>
      ),
      lede: (
        <p className="hgab-dx-lede">
          The bicam report settles one list of DPWH projects from the House bill and the Senate’s version. It puts back most
          of the projects the Senate removed, leaves out some House bill projects, and has {added.rows.toLocaleString()} projects
          on district cards that the House bill doesn’t have ({fmt.php(added.bicam_php)}). The House bill, the Senate’s version
          and the bicam report are versions of one budget: compare them, never add them.
        </p>
      ),
      note: (
        <p className="hgab-dx-note">
          Card figures are the office’s totals. The 2020–2026 figures are the enacted budgets (GAA) for the whole office. The
          2027 House bill and bicam figures cover the office’s named House bill projects and the projects the bicam report
          adds under it; lines that changed office between the NEP and the House bill, or have no office, are held out, as on
          the House bill pages. A shared office has one card for all the districts it serves. A region’s totals add each
          office serving it once. A card’s “Projects” link opens the office’s projects in the bicam’s project list.
        </p>
      ),
      foot: <DisclaimerNotice compact offices />,
      sources: bicamDistrictSources('ENACTED BUDGETS (GAA) 2020–2026; DEO2LEG OFFICE-TO-DISTRICT MAP; BILLS.JURIS.PH'),
    },
  };
}

/** The bicam's site and data for the House district components under it. */
export function BicamDistrictsProvider({ data, children }: { data: BicamDistrictsData; children: ReactNode }) {
  const site = useMemo(() => bicamSite(data), [data]);
  return (
    <BicamDistrictsContext.Provider value={data}>
      <DistrictSiteContext.Provider value={site}>{children}</DistrictSiteContext.Provider>
    </BicamDistrictsContext.Provider>
  );
}
