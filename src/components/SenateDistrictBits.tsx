/**
 * The Senate district cards, one Senate version at a time. Jason (2026-11-23): "the senate's design district is
 * different, where are the cards??" The Senate list (`/senate/2027/districts/<version slug>?view=list`) draws the House
 * bill's cards, list and sidebar (HgabDistrictBits, HgabDistrictSidebar, HgabDistricts' `DistrictsCardsList`) through
 * `DistrictSiteContext` (lib/district-site.ts), with the version's addresses, figures and words:
 *
 * - the card's first tab, "2027: House bill vs Senate": House bill → Senate on the office's projects, a bar of the
 *   budget the version moves (cut to ₱0, reduced, raised, inserted or restored by the Senate), and each status's
 *   projects and pesos, beside the House insertions it keeps;
 * - a fourth figure under History, the Senate's, with its change from the House bill;
 * - the sorts by the Senate's figure ("Largest Senate 2nd reading amount", "Biggest cut from the House bill");
 * - the sidebar's and each region heading's figure, the Senate's;
 * - every address in the version shown (`senateDistrictsRoot(v)`), and the version switch above the list.
 *
 * Office figures follow the House pages' rules (scripts/senate-cr/build_districts.py): an office that serves several
 * districts is shown whole, never split; lines that changed office or have none are held out.
 */
import { useMemo, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DisclaimerNotice, SignedPhp } from './HgabBits';
import { Fy27Headline } from './HgabDistrictBits';
import { SenateHeader, SenateHero, SenateReviewBanner, SenateVersionSwitch } from './SenateBits';
import * as fmt from '../lib/format';
import { longDate } from '../lib/seo';
import { DistrictSiteContext, type DistrictSite } from '../lib/district-site';
import type { DistrictCard, HgabDistrictIndex, OfficeHistory } from '../lib/hgab';
import { DISTRICT_SORT_LABELS, TIER_MEANING, cardOffices, dpwhOfficeName, type DistrictSortKey, type OfficeGroup } from '../lib/hgab-districts';
import { DEO_MEANING } from '../lib/hgab-leaderboard';
import { senateListPath } from '../lib/senate';
import type { SenateVersion } from '../lib/senate-versions';
import {
  SENATE_ONLY_STATUSES, SenateDistrictsContext, dpwhAnnex, officeStatus, senateDistrictPath, senateDistrictSources, senateDistrictsHref,
  senateDistrictsRoot, senateOnly, senateOnlyOnCards, sumOfficeIds, useSenateDistricts, versionHeading, versionNameCap, versionSource,
  type SenateDistrictsData, type SenateDistrictsFile, type SenateOfficeStatus,
} from '../lib/senate-districts';

/**
 * The panel's cells, in the House panel's colours: a cut reads as a deletion, a reduction as a decrease; the projects the
 * Senate adds in the Senate's colours (SENATE_STATUS), shown only when the version has any, so the committee report's
 * cards look as before.
 */
const PANEL_ROWS: ReadonlyArray<{ status: SenateOfficeStatus; group: string; label: string; sub: string }> = [
  { status: 'cut', group: 'nep_only', label: 'Cut to ₱0', sub: 'the Senate removes it' },
  { status: 'reduced', group: 'decreased', label: 'Reduced', sub: 'less in the Senate' },
  { status: 'raised', group: 'increased', label: 'Raised', sub: 'more in the Senate' },
  { status: 'added', group: 'senate_added', label: 'Inserted by the Senate', sub: 'not in the House bill' },
  { status: 'restored', group: 'senate_restored', label: 'Restored from the NEP', sub: 'not in the House bill' },
  { status: 'renamed', group: 'scope_review', label: 'Wording edited', sub: 'same amount; stations, coordinates or name corrected' },
  { status: 'unchanged', group: 'unchanged', label: 'Unchanged', sub: 'not changed by the Senate' },
];

/** "−₱1.2B", "+₱30.0M", "₱688.8M"; "—" when the group is empty. */
function amount(sign: '+' | '−' | '', rows: number, php: number): string {
  if (!rows && !php) return '—';
  return `${php ? sign : ''}${fmt.php(Math.abs(php))}`;
}

/** The 2027 House bill label the Senate rows carry for an office (the project list's office filter). */
const officeLabel = (o: OfficeHistory) => o.years.find((y) => y.fy === 2027 && y.stage === 'hgab3')?.matched_label ?? o.name;

/** What the version does, in a sentence's verb: "changes amounts", "changes amounts and adds projects". */
const doesWhat = (added: number) => (added ? 'changes amounts and adds projects' : 'changes amounts');

/**
 * One office in a Senate version, in the House card's 2027 panel: House bill → Senate and the net change, a bar of the
 * budget the version moves (cuts hatched), then each status with its projects and pesos.
 */
export function SenateOfficePanel({ office, withName = false }: { office: OfficeHistory; withName?: boolean }) {
  const d = useSenateDistricts();
  const s = d?.senate.offices[office.id];
  const name = withName ? <p className="hgab-dc-br-office">{dpwhOfficeName(office.name)}</p> : null;
  if (!d || !s || !s.rows) {
    return (
      <div className="hgab-dc-br">
        {name}
        <p className="hgab-dc-br-empty">No project of this office in {d?.version.name ?? 'the Senate version'}.</p>
      </div>
    );
  }
  const v = d.version;
  const added = senateOnly(s);
  const cells = PANEL_ROWS.filter((r) => !SENATE_ONLY_STATUSES.includes(r.status) || officeStatus(s, r.status).rows).map((r) => {
    const t = officeStatus(s, r.status);
    const moved = r.status === 'cut' ? -t.house_php : r.status === 'renamed' || r.status === 'unchanged' ? null : t.senate_php - t.house_php;
    return {
      ...r, rows: t.rows,
      // Cut, reduced, raised and the Senate's own show what the version moves; renamed and unchanged, what it gives.
      text: moved != null ? amount(moved < 0 ? '−' : '+', t.rows, moved) : amount('', t.rows, t.senate_php),
      title: `${r.label}: ${t.rows.toLocaleString()} ${t.rows === 1 ? 'project' : 'projects'}, House bill ${fmt.php(t.house_php, { unit: 'full' })} → Senate ${fmt.php(t.senate_php, { unit: 'full' })}`,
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
        hgab3={s.senate_php}
        net={s.senate_php - s.house_php}
        from="House bill"
        to="Senate"
        scope={`The office’s House bill projects${added.rows ? ' and the projects the Senate adds' : ''}, in the House bill and ${v.name}`}
      />
      {total > 0 && (
        <span className="hgab-dc-br-bar" role="img" aria-label={`What ${v.name} changes: ${moving.map((c) => `${c.label} ${c.text}`).join(', ')}`}>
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
          title={`House insertions (no matching NEP line): ${ins.rows.toLocaleString()}, ${fmt.php(ins.house_php, { unit: 'full' })} in the House bill. ${versionNameCap(v)} cuts ${ins.cut_rows.toLocaleString()} (${fmt.php(ins.cut_php, { unit: 'full' })}) and keeps ${ins.kept_rows.toLocaleString()} (${fmt.php(ins.kept_php, { unit: 'full' })}). Also counted in the cells beside.`}
        >
          <dt>House insertions kept<small>not in the NEP; also counted beside</small></dt>
          <dd>
            <strong>{amount('', ins.kept_rows, ins.kept_php)}</strong>
            <span>{ins.kept_rows.toLocaleString()} of {ins.rows.toLocaleString()} {ins.rows === 1 ? 'project' : 'projects'}</span>
          </dd>
        </div>
      </dl>
      <p className="hgab-dc-br-note">{versionNameCap(v)} {doesWhat(added.rows)}; it does not say why, or who asked.</p>
    </div>
  );
}

/** A district's offices in a Senate version, added up (each office once). */
function cardSenate(d: SenateDistrictsFile, card: DistrictCard, index: HgabDistrictIndex) {
  return sumOfficeIds(d, cardOffices(card, index).map((o) => o.id));
}

/** The version switch above the list, keeping the list's query (view, region, office, sort). */
function ListVersionSwitch({ version }: { version: SenateVersion }) {
  const { search } = useLocation();
  return <SenateVersionSwitch section="districts" version={version} search={search} />;
}

function senateSite(data: SenateDistrictsData): DistrictSite {
  const { house, senate, version: v } = data;
  const byId = new Map(house.districts.map((c) => [c.id, c] as const));
  const root = senateDistrictsRoot(v);
  const placed = senateDistrictsHref('list-legislative', v);
  const offCard = senate.total.senate_php - senate.deo.senate_php;
  const added = senateOnlyOnCards(senate);
  const heading = versionHeading(v);
  const source = versionSource(v);
  const sortMetric = (t: ReturnType<typeof sumOfficeIds>, key: DistrictSortKey) =>
    !t ? undefined : key === 'hgab3' ? t.senate_php : key === 'change' ? t.house_php - t.senate_php : undefined;
  return {
    root,
    districtHref: (id) => (id ? senateDistrictPath(id, v) : root),
    placedHref: (anchor) => `${placed}${anchor ? `#${anchor}` : ''}`,
    officeProjectsHref: (o) => senateListPath('dpwh', 'office', officeLabel(o)),
    fy27Label: '2027: House bill vs Senate',
    Fy27Panel: SenateOfficePanel,
    extraFigure: (offices) => {
      const t = sumOfficeIds(senate, offices.map((o) => o.id));
      if (!t) return null;
      return {
        label: '2027 Senate',
        title: `${versionNameCap(v)} (${dpwhAnnex(v)}): the office’s House bill projects${added.rows ? ' and the projects the Senate adds' : ''}.`,
        php: t.senate_php,
        delta: (
          <span className="hgab-delta-line" title={`${heading} against the House bill: House bill ${fmt.php(t.house_php, { unit: 'full' })} → Senate ${fmt.php(t.senate_php, { unit: 'full' })}`}>
            <SignedPhp value={t.senate_php - t.house_php} /> <span className="hgab-delta">vs the House bill</span>
          </span>
        ),
      };
    },
    sortLabels: { ...DISTRICT_SORT_LABELS, hgab3: `Largest ${heading} amount`, change: 'Biggest cut from the House bill' },
    cardMetric: (card, index, key) => sortMetric(cardSenate(senate, card, index), key),
    groupMetric: (group: OfficeGroup, key) => sortMetric(sumOfficeIds(senate, group.offices.map((o) => o.id)), key),
    amountLabel: `2027 ${heading}`,
    officeAmount: (ids) => sumOfficeIds(senate, ids)?.senate_php ?? null,
    sidebarAmount: (id) => {
      const card = byId.get(id);
      const t = card ? cardSenate(senate, card, house) : null;
      return t ? { php: t.senate_php, title: `${heading} ${fmt.php(t.senate_php, { unit: 'full' })} (House bill ${fmt.php(t.house_php, { unit: 'full' })})` } : null;
    },
    regionFigure: (cards, index) => {
      const ids = cards.flatMap((c) => cardOffices(c, index).map((o) => o.id));
      const t = sumOfficeIds(senate, ids);
      return t ? { label: heading, php: t.senate_php } : null;
    },
    Header: SenateHeader,
    Hero: SenateHero,
    list: {
      dek: (
        <>
          One card per legislative district, with the DPWH office that serves it. Its first tab shows what {v.name} does
          with the office’s House bill projects{added.rows ? ', and the projects it adds' : ''}; History shows the office’s
          budget since 2020. A DPWH office that serves several districts has one card, listing each district and its
          representative. {TIER_MEANING}
        </>
      ),
      heroNote: (
        <>
          The representative shown holds the seat in the 20th Congress. Nothing here says or implies that a representative
          requested, sponsored or controlled a project. {versionNameCap(v)} {doesWhat(added.rows)}; it does not say why, or
          who asked. {DEO_MEANING}
        </>
      ),
      banner: <><ListVersionSwitch version={v} /><SenateReviewBanner compact /></>,
      offCard: (
        <p className="hgab-dx-offcard">
          <strong>{fmt.pct(offCard / senate.total.senate_php, 1)}</strong> of the DPWH budget in {v.name} ({fmt.php(offCard)})
          is on no district card, most of it under the Central Office.{' '}
          <Link to={root}>See where it is →</Link>{' '}
          <Link to={placed}>Or see each project placed in its district →</Link>
        </p>
      ),
      asOf: (
        <p className="hgab-dx-asof">
          {senate.built_at && <>As of {longDate(senate.built_at.slice(0, 10))} · </>}{source[0].toUpperCase()}{source.slice(1)}, against
          the House bill at third reading
        </p>
      ),
      lede: (
        <p className="hgab-dx-lede">
          {versionNameCap(v)} lists the House bill’s DPWH projects it changes. A project it does not list keeps its House bill
          amount. A project it cuts to ₱0 is removed.
          {added.rows > 0 && <> It also adds {added.rows.toLocaleString()} projects on district cards that the House bill doesn’t have ({fmt.php(added.senate_php)}).</>}{' '}
          The House bill and {v.name} are versions of one budget: compare them, never add them.
        </p>
      ),
      note: (
        <p className="hgab-dx-note">
          Card figures are the office’s totals. The 2020–2026 figures are the enacted budgets (GAA) for the whole office. The
          2027 House bill and Senate figures cover the office’s named House bill projects{added.rows ? ' and the projects the Senate adds under it' : ''};
          lines that changed office between the NEP and the House bill, or have no office, are held out, as on the House bill
          pages. A shared office has one card for all the districts it serves. A region’s totals add each office serving it
          once. A card’s “Projects” link opens the office’s projects in the Senate’s project list.
        </p>
      ),
      foot: <DisclaimerNotice compact offices />,
      sources: senateDistrictSources(v, 'ENACTED BUDGETS (GAA) 2020–2026; DEO2LEG OFFICE-TO-DISTRICT MAP; BILLS.JURIS.PH'),
    },
  };
}

/** The version's site and data for the House district components under it. */
export function SenateDistrictsProvider({ data, children }: { data: SenateDistrictsData; children: ReactNode }) {
  const site = useMemo(() => senateSite(data), [data]);
  return (
    <SenateDistrictsContext.Provider value={data}>
      <DistrictSiteContext.Provider value={site}>{children}</DistrictSiteContext.Provider>
    </SenateDistrictsContext.Provider>
  );
}
