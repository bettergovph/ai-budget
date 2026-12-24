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
import { Link, useSearchParams } from 'react-router-dom';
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
  BICAM_DISTRICTS_ROOT, BICAM_DPWH_SOURCE, BICAM_ONLY_STATUSES, BicamDistrictsContext, addsOnCards, bicamAdds, bicamDistrictPath, bicamDistrictSources,
  bicamPlacedHref, layoutOf, officeProjectsHref, officeStatus, statusRows, sumOfficeIds, useBicamDistricts, type BicamDistrictsData,
  type BicamDistrictsFile, type BicamLayout, type StatusRow,
} from '../lib/bicam-districts';

/** "₱3.79B"; "—" for none (a project the House bill doesn't have). */
const cellPhp = (v: number, none: boolean) => (none ? '—' : fmt.php(v));

/**
 * A card's projects by what the bicam report does with them, as one compact table (Jason, 2026-12-23: "the inside cards
 * (Put back, left out, reduce, raised) should be just a table and more compact"): the House bill and bicam amounts of
 * each status with projects, the meaning on hover. Above it, a bar of the budget the report moves against the House bill.
 */
export function StatusTable({ rows, caption, foot }: { rows: readonly StatusRow[]; caption: string; foot?: ReactNode }) {
  const shown = rows.filter((r) => r.t.rows > 0);
  const moving = shown
    .map((r) => ({ ...r, moved: r.key === 'unchanged' ? 0 : Math.abs(r.t.bicam_php - r.t.house_php) }))
    .filter((r) => r.moved > 0);
  const total = moving.reduce((a, r) => a + r.moved, 0);
  return (
    <>
      {total > 0 && (
        <span
          className="hgab-dc-br-bar"
          role="img"
          aria-label={`What the bicam report changes from the House bill: ${moving.map((r) => `${r.label} ${fmt.php(r.t.bicam_php - r.t.house_php)}`).join(', ')}`}
        >
          {moving.map((r) => <span key={r.key} className={`is-${r.group}`} style={{ width: `${(r.moved / total) * 100}%` }} />)}
        </span>
      )}
      <table className="bdx-st">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr><th scope="col"><span className="visually-hidden">What the bicam report does</span></th><th scope="col" className="num">Projects</th><th scope="col" className="num">House bill</th><th scope="col" className="num">Bicam</th></tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const notInHouse = BICAM_ONLY_STATUSES.includes(r.key);
            return (
              <tr
                key={r.key}
                className={`is-${r.group}`}
                title={`${r.label}: ${r.sub}. ${r.t.rows.toLocaleString()} ${r.t.rows === 1 ? 'project' : 'projects'}, House bill ${fmt.php(r.t.house_php, { unit: 'full' })} → Senate ${fmt.php(r.t.senate_php, { unit: 'full' })} → Bicam ${fmt.php(r.t.bicam_php, { unit: 'full' })}`}
              >
                <th scope="row"><i aria-hidden="true" />{r.label}</th>
                <td className="num">{r.t.rows.toLocaleString()}</td>
                <td className="num">{cellPhp(r.t.house_php, notInHouse)}</td>
                <td className="num">{cellPhp(r.t.bicam_php, r.key === 'left_out' || r.key === 'bicam_removed')}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {foot}
    </>
  );
}

/**
 * One office in the bicam report, in the House card's 2027 panel: House bill → bicam and the net change, then its
 * projects by status in one compact table.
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
      <StatusTable
        caption={`${dpwhOfficeName(office.name)}: its projects by what the bicam report does with them`}
        rows={statusRows((st) => officeStatus(s, st))}
        foot={ins.rows > 0 && (
          <p
            className="bdx-st-foot"
            title={`House insertions (no matching NEP line): ${ins.rows.toLocaleString()}, ${fmt.php(ins.house_php, { unit: 'full' })} in the House bill. The bicam report leaves out ${ins.left_rows.toLocaleString()} (${fmt.php(ins.left_php, { unit: 'full' })}) and keeps ${ins.kept_rows.toLocaleString()} (${fmt.php(ins.kept_php, { unit: 'full' })}). Also counted above.`}
          >
            House insertions kept: <strong>{ins.kept_rows.toLocaleString()} of {ins.rows.toLocaleString()}</strong> ({fmt.php(ins.kept_php)}), not in the NEP
          </p>
        )}
      />
      <p className="hgab-dc-br-note">The bicam report does not say why it changes a project, or who asked.</p>
    </div>
  );
}

/** "Show as: Cards · Table", just under both lists' controls; keeps the rest of the address. */
export function LayoutToggle() {
  const [params, setParams] = useSearchParams();
  const layout = layoutOf(params);
  const set = (next: BicamLayout) => {
    const p = new URLSearchParams(window.location.search);
    if (next === 'table') p.set('layout', 'table');
    else p.delete('layout');
    setParams(p, { replace: true });
  };
  return (
    <div className="bdx-layoutbar" role="group" aria-label="Show as">
      <span className="hgab-dsb-by-label" aria-hidden="true">Show as</span>
      <span className="hgab-dsb-by-seg">
        <button type="button" aria-pressed={layout === 'cards'} onClick={() => set('cards')} title="One card each">Cards</button>
        <button type="button" aria-pressed={layout === 'table'} onClick={() => set('table')} title="One table, every row at once">Table</button>
      </span>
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
    placedAmountLabel: '2027 Bicam',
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
      controlsFoot: <LayoutToggle />,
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
          The bicam report settles one list of DPWH projects from the House bill and the Senate’s version. It restores most
          of the House bill projects the Senate removed, leaves out the rest, removes some the Senate kept, and has {added.rows.toLocaleString()} projects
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
