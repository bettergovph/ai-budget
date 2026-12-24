/**
 * `/bicam/2027/districts/:id`: one legislative district in the bicam report, in the House bill and Senate district
 * pages' design and layout (Jason, 2026-12-23: "Let's add the districts pages"): the sidebar of regions and districts,
 * the representative, whose budget it is, then each DPWH office that serves the district: what the bicam report does
 * with its House bill projects (unchanged, restored from House, raised, reduced, left out, removed in the bicam) and the
 * projects it adds, the House insertions it keeps, its largest projects restored, left out, removed and new, and its budget since 2020; then the projects
 * placed in the district. An office that serves several districts is shown whole, never split. The House district
 * components read the bicam's addresses and figures through `BicamDistrictsProvider` (BicamDistrictBits.tsx).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { KpiStrip } from '../components/Nep2027Bits';
import { DeoBadges, DisclaimerNotice, SignedPhp } from '../components/HgabBits';
import {
  AttributionBadge, ChartKeyRow, CoServedLinks, CongressCaveat, HistoryChart, Portrait, PortraitCredit, RepresentativeBlock, TierBadge,
} from '../components/HgabDistrictBits';
import DistrictSidebar from '../components/HgabDistrictSidebar';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice } from '../components/BicamBits';
import { BicamDistrictsProvider } from '../components/BicamDistrictBits';
import { HistoryTable } from './HgabDistrict';
import * as fmt from '../lib/format';
import { pageMeta } from '../lib/seo';
import { districtPath, formatPct, pctChange, type DistrictCard, type HgabDistrictIndex, type OfficeHistory } from '../lib/hgab';
import {
  ATTRIBUTION_LABELS, DEFAULT_DISTRICT_FILTERS, browseFromParams, cardOffices, cardRegionalGroups, coServedIds, districtAnchor, districtListHref,
  districtRegionKey, dpwhOfficeName, filterDistricts, findDistrict, officeKindText, regionAnchor, regionNames, sidebarOfficeRegions,
  sidebarRegions, type DistrictBrowse,
} from '../lib/hgab-districts';
import { DEO_MEANING } from '../lib/hgab-leaderboard';
import { PROGRAM_DEPT, bicamItemPath } from '../lib/bicam-programs';
import { senateDistrictPath } from '../lib/senate-districts';
import {
  BICAM_DISTRICTS_ROOT, BICAM_DPWH_SOURCE, BICAM_OFFICE_STATUSES, BICAM_ONLY_STATUSES, BICAM_STATUS_WORDS, bicamAdds, bicamDistrictSources, bicamPlacedHref,
  bicamRows, districtOffices, houseRows, loadBicamDistricts, officeProjectsHref, officeStatus, sumOffices, type BicamDistrictsData, type BicamOffice, type BicamOfficeStatus,
  type BicamTop,
} from '../lib/bicam-districts';
import '../nep2027.css';
import '../hgab-dataset.css';
import '../hgab-districts.css';
import '../senate-districts.css';
import '../bicam-districts.css';

const n = (v: number) => v.toLocaleString('en-US');
const root = BICAM_DISTRICTS_ROOT;

export default function BicamDistrict() {
  const { id = '' } = useParams();
  const { pathname, hash } = useLocation();
  const [data, setData] = useState<BicamDistrictsData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadBicamDistricts().then((d) => live && setData(d)).catch((e) => live && setErr(String(e?.message || e)));
    return () => { live = false; };
  }, []);
  const card = data ? findDistrict(data.house, id) ?? null : null;
  useEffect(() => {
    const title = pageMeta(pathname).title;
    document.title = card ? `${card.label} · Bicam · ${title.split(' · ').pop()}` : title;
  }, [card, pathname]);
  // Moving between districts from the sidebar keeps this page mounted; start each district at the top, as a new page would.
  useEffect(() => { if (!hash) window.scrollTo(0, 0); }, [id, hash]);
  if (err) return <BicamError message={err} />;
  if (!data) return <BicamLoading what="this district" />;
  if (!card) return <BicamError message={`There is no legislative district “${id}”. See every district on the Districts page.`} />;
  return <BicamDistrictsProvider data={data}><District data={data} card={card} /></BicamDistrictsProvider>;
}

function District({ data, card }: { data: BicamDistrictsData; card: DistrictCard }) {
  const index = data.house;
  // The sidebar's own filter and browse mode, as on the House bill's page (`?by=office` keeps the tree under the offices).
  const [find, setFind] = useState('');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const by = browseFromParams(params);
  const setBy = (next: DistrictBrowse) => navigate({ search: next === 'office' ? '?by=office' : '', hash: window.location.hash }, { replace: true });
  const tree = useMemo(() => {
    const cards = filterDistricts(index, { ...DEFAULT_DISTRICT_FILTERS, q: find });
    return by === 'office' ? sidebarOfficeRegions(cards, index) : sidebarRegions(cards, index);
  }, [index, find, by]);
  const regionSize = useMemo(() => {
    const m = new Map<ReturnType<typeof districtRegionKey>, number>();
    for (const d of index.districts) m.set(districtRegionKey(d), (m.get(districtRegionKey(d)) ?? 0) + 1);
    return m;
  }, [index]);

  const offices = districtOffices(data, cardOffices(card, index).map((o) => o.id));
  const groups = cardRegionalGroups(card, index);
  const t = sumOffices(offices);
  const placed = data.bicam.placed[card.id] ?? null;
  const rep = card.representative;
  const ambiguous = rep?.status === 'ambiguous';
  const coServed = coServedIds(card, index);
  const attribution = ATTRIBUTION_LABELS[card.attribution];
  const regionKey = districtRegionKey(card);
  const region = regionNames(regionKey);
  const regionHref = districtListHref(regionAnchor(regionKey), 'district', root);
  const regionCount = index.districts.filter((d) => districtRegionKey(d) === regionKey).length;
  const one = offices.length === 1 ? offices[0].house : null;
  return (
    <>
      <BicamHeader
        crumb={<><Link to={root}>Districts</Link> › <Link to={regionHref}>{region.name}</Link> › {card.label}</>}
        compiledMeta={`${offices.length} DPWH ${offices.length === 1 ? 'office' : 'offices'} · ${attribution.label}`}
      />
      <BicamHero
        compact
        crumb={
          <>
            <Link to={root}>Districts</Link>
            <span className="hgab-crumb-sep" aria-hidden="true">·</span>
            <Link to={regionHref}>{region.name}</Link>
            <span className="hgab-crumb-sep" aria-hidden="true">·</span>
            <span className="hgab-crumb-here">{card.label}</span>
          </>
        }
        title={<>{card.label}<DeoBadges offices={offices.map((o) => o.house.name)} jurisdiction={card.jurisdiction} /></>}
        dek={
          <>
            {regionKey === 'other' ? <>A legislative district ({card.region ?? 'no region recorded'}).</> : <>A legislative district in {region.name} ({region.short}).</>}{' '}
            {offices.length === 0 && attribution.help}
            {one && <>Its DPWH office is the {one.name}. </>}
            {offices.length > 1 && <>It is served by {offices.length} DPWH offices: {offices.map((o) => o.house.name).join(' and ')}. Each office is shown on its own. </>}
            {offices.length > 0 && <>The page compares the House bill (third reading), the Senate’s version and the bicam report, project by project, and shows each office’s budget since 2020.</>}
          </>
        }
        note={<>This page follows the office, not the district: a shared office’s figures are the whole office’s, not this district’s share.{' '}{offices.length > 0 && DEO_MEANING}</>}
      >
        <p className="hgab-dd-backlink">
          <Link to={regionHref}>← All {n(regionCount)} {regionCount === 1 ? 'district' : 'districts'} in {region.name}</Link>
        </p>
      </BicamHero>

      <main className="nep-main sdx-main">
        <div className="hgab-dx-layout">
          <DistrictSidebar
            mode="page"
            regions={tree}
            regionSize={regionSize}
            query={find}
            onQuery={setFind}
            selectedId={card.id}
            focusRegion={regionKey}
            narrowed={find.trim() !== '' && tree.reduce((a, r) => a + r.districts.length, 0) <= 40}
            by={by}
            onBy={setBy}
          />
          <div className="hgab-dx-content hgab-dd-content">
            {/* ---- representative ---- */}
            <section className={`hgab-dd-rep ${ambiguous ? 'is-ambiguous' : ''}`.trim()} aria-labelledby="bdx-d-rep">
              {/* As the House bill's page: a seat with more than one possible member shows each credit, no portrait. */}
              {!ambiguous && <Portrait rep={rep} large />}
              <div>
                <p className="hgab-dd-rep-eyebrow" id="bdx-d-rep">Representative · 20th Congress</p>
                <RepresentativeBlock rep={rep} large showProfile />
                {!ambiguous && <PortraitCredit rep={rep} />}
                {ambiguous && rep?.candidates?.map((c) => <PortraitCredit key={c.name} rep={c} />)}
                <p className="hgab-dd-rep-source">The seat holder is from the House of Representatives’ member list for the 20th Congress.</p>
                <CongressCaveat />
                <p className="hgab-dd-letter">
                  <Link to={districtPath(card.id)}>This district in the House bill →</Link>
                  <span>The NEP against the House bill, the office’s largest projects, and a letter to the representative.</span>
                </p>
                <p className="hgab-dd-letter">
                  <Link to={senateDistrictPath(card.id)}>This district in the Senate’s version →</Link>
                  <span>What the Senate cut, changed and added.</span>
                </p>
              </div>
            </section>

            {/* ---- whose budget is this? ---- */}
            <section className="nep-section" aria-labelledby="bdx-d-attr">
              <SectionHead
                eyebrow="Whose budget is this?"
                headline={<span id="bdx-d-attr"><AttributionBadge attribution={card.attribution} /> {attribution.label}</span>}
                dek={attribution.help}
              />
              {coServed.length > 0 && (
                <p className="hgab-dd-coserved">
                  <strong>Other legislative districts {offices.length === 1 ? 'this DPWH office serves' : 'these DPWH offices serve'}:</strong>{' '}
                  <CoServedLinks ids={coServed} index={index} />. Their pages show the same office figures. Do not add them together, or the
                  budget is counted twice.
                </p>
              )}
              {groups.map((g) => (
                <p className="hgab-dd-coserved" key={g.id}>
                  {g.name} is a regional grouping, not a DPWH district engineering office (DEO). Its budget is not assigned to a district and
                  appears on no card.
                </p>
              ))}
            </section>

            {offices.length > 0 && (
              <div className="hgab-dx-kpis">
                <KpiStrip items={[
                  { label: offices.length === 1 ? 'Office · House bill' : `${offices.length} offices · House bill`, value: fmt.php(t.house_php), sub: `${n(t.house_rows)} projects` },
                  {
                    label: 'Bicam', value: fmt.php(t.bicam_php), tone: t.bicam_php < t.house_php ? 'down' : 'up',
                    sub: <><SignedPhp value={t.bicam_php - t.house_php} /> {formatPct(pctChange(t.bicam_php, t.house_php))} · {n(t.bicam_rows)} projects</>,
                  },
                  { label: 'Restored from House', value: n(t.put_back_rows), sub: `projects the Senate removed, ${fmt.php(t.put_back_php)} in the bicam` },
                  {
                    label: 'Left out', value: n(t.left_out_rows),
                    sub: `the Senate removed them, ${fmt.php(t.left_out_php)}${t.bicam_removed_rows ? ` · ${n(t.bicam_removed_rows)} removed in the bicam (${fmt.php(t.bicam_removed_php)})` : ''}${t.added_rows ? ` · ${n(t.added_rows)} added (${fmt.php(t.added_php)})` : ''}`,
                  },
                ]} />
              </div>
            )}

            {/* ---- one section per office ---- */}
            {offices.map((o, i) => (
              <OfficeSection
                key={o.id}
                index={index}
                card={card}
                office={o.house}
                bicam={o.bicam}
                position={offices.length > 1 ? { n: i + 1, of: offices.length } : null}
                first={i === 0}
              />
            ))}

            {placed && (
              <section className="nep-section" aria-labelledby="bdx-d-placed">
                <SectionHead
                  eyebrow="Projects placed in this district"
                  headline={<span id="bdx-d-placed">{n(placed.rows)} projects placed here: {fmt.php(placed.bicam_php)} in the bicam report, {fmt.php(placed.house_php)} in the House bill</span>}
                  dek={`A House bill project is placed by the place its title names, or by its office when that office serves only this district, so they include projects listed under the Central Office; a project the House bill doesn’t have is placed by its office when it serves only this district${placed.by_office?.own ? `. ${n(placed.by_office.own.rows)} are listed under the district’s own office (${fmt.php(placed.by_office.own.bicam_php)} in the bicam report)${placed.by_office.other_deo.rows ? `, ${n(placed.by_office.other_deo.rows)} under another district office (${fmt.php(placed.by_office.other_deo.bicam_php)})` : ''} and ${n(placed.by_office.central.rows)} under the Central Office (${fmt.php(placed.by_office.central.bicam_php)})` : ''}. Of the House bill projects the Senate removed, the bicam report restores ${n(placed.put_back_rows)} (${fmt.php(placed.put_back_php)}) and leaves out ${n(placed.left_out_rows)} (${fmt.php(placed.left_out_php)})${placed.bicam_removed_rows ? `; it removes ${n(placed.bicam_removed_rows)} the Senate kept (${fmt.php(placed.bicam_removed_php ?? 0)})` : ''}${placed.added_rows ? ` and has ${n(placed.added_rows)} the House bill doesn’t (${fmt.php(placed.added_php ?? 0)})` : ''}. A placement is where the work is, not who asked for it.`}
                  right={<Link className="hgab-ds-seeall" to={bicamPlacedHref(districtAnchor(card.id))}>Every district’s placed projects →</Link>}
                />
              </section>
            )}

            {/* ---- how to read ---- */}
            <aside className="hgab-dd-howto" aria-labelledby="bdx-d-howto">
              <h2 id="bdx-d-howto">How to read this page</h2>
              <ol>
                <li>
                  <strong>Every figure says whose it is.</strong> Lone: the office serves only this district. Shared: it serves several,
                  and its figure is shared, not split.
                </li>
                <li>
                  <strong>The bicam report settles one list from the House bill and the Senate’s version.</strong> It restores House bill projects
                  the Senate removed, leaves out others the Senate removed, removes some the Senate kept, and adds projects the House bill doesn’t have. It does not
                  say why, or who asked.
                </li>
                <li>
                  <strong>Most DPWH budget is on no district card.</strong> Projects listed under the DPWH Central Office or a regional
                  office are not assigned to a district. <Link to={root}>The Districts overview</Link> shows how much.
                </li>
                <li>
                  <strong>The House bill, the Senate’s version and the bicam report are versions of one budget.</strong> Compare them;
                  never add them.
                </li>
              </ol>
            </aside>

            <DisclaimerNotice compact offices />
            <BicamNotice />
            <p className="nep-provenance">
              Sources: {BICAM_DPWH_SOURCE}, the Senate’s version on third reading, House Bill 10858 at third reading, the enacted
              budgets for 2020–2026, the DEO2LEG office-to-district map, and bills.juris.ph for representatives.
              {' · '}<Link to={regionHref}>All districts in {region.name}</Link>
            </p>
          </div>
        </div>
      </main>
      <SiteFooter source={bicamDistrictSources('ENACTED BUDGETS (GAA) 2020–2026; DPWH OFFICE-TO-DISTRICT CROSSWALK (DEO2LEG)')} />
    </>
  );
}

/** An office's largest projects in one list: each links to its row in the browser. */
function TopList({ title, note, items }: { title: string; note: string; items: BicamTop[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3>{title}<small>{note}</small></h3>
      <ol className="sdx-cuts">
        {items.map(([id, name, php]) => (
          <li key={id}><Link to={bicamItemPath(PROGRAM_DEPT.dpwh, id)}>{name}</Link> <span>{fmt.php(php)}</span></li>
        ))}
      </ol>
    </div>
  );
}

function OfficeSection({ index, card, office, bicam, position, first }: {
  index: HgabDistrictIndex;
  card: DistrictCard;
  office: OfficeHistory;
  bicam: BicamOffice;
  /** "1 of 2" when several offices serve the district. */
  position: { n: number; of: number } | null;
  /** The first office carries the page's one chart key. */
  first: boolean;
}) {
  const others = office.district_ids.filter((d) => d !== card.id);
  const sid = `bdx-o-${office.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const regionKey = districtRegionKey(office);
  // The bar measures a project by its largest amount in the three: a House bill project by its House bill amount, one
  // the House bill doesn't have by the Senate's or the bicam's.
  const barPhp = (s: BicamOfficeStatus) => {
    const st = officeStatus(bicam, s);
    return BICAM_ONLY_STATUSES.includes(s) ? Math.max(st.senate_php, st.bicam_php) : st.house_php;
  };
  const maxPhp = Math.max(1, ...BICAM_OFFICE_STATUSES.map(barPhp));
  const ins = bicam.inserted;
  const hb = houseRows(bicam);
  const lo = officeStatus(bicam, 'left_out');
  const rm = officeStatus(bicam, 'bicam_removed');
  const pb = officeStatus(bicam, 'put_back');
  const adds = bicamAdds(bicam);
  const projects = officeProjectsHref(office);
  return (
    <section className="hgab-dd-office" aria-labelledby={sid}>
      <p className="hgab-dd-office-eyebrow">
        The DPWH office that serves this legislative district{position ? ` · ${position.n} of ${position.of}` : ''}
      </p>
      <div className="hgab-dd-office-head">
        <h2 id={sid}>{dpwhOfficeName(office.name)}</h2>
        {office.tier && <TierBadge tier={office.tier} sharedWith={others.length} />}
        <span className="hgab-dd-office-kind">
          {officeKindText(office)}{regionKey !== 'other' ? ` · ${regionNames(regionKey).name}` : office.region ? ` · ${office.region}` : ''}
        </span>
      </div>
      <p className="hgab-dd-coserved">
        {others.length === 0 ? (
          <>This DPWH office serves only one legislative district, {card.label}, so every figure below can be read as the district’s.</>
        ) : (
          <>
            <strong>Shared office total, not split.</strong> This office also serves <CoServedLinks ids={others} index={index} />. The
            figures below are the whole office’s, shared among the {others.length + 1} districts.
          </>
        )}
      </p>

      {/* ---- 2027: the bicam report against the House bill and the Senate ---- */}
      <div className="hgab-dd-fy27">
        <SectionHead
          size="sm"
          eyebrow="2027 · House bill, Senate and Bicam"
          headline="This office’s projects in the bicam"
          dek={`The office’s House bill projects, as the bicam report leaves them: unchanged, restored from House, raised, reduced, left out or removed in the bicam${adds.rows ? '; and the projects it adds, which the House bill doesn’t have' : ''}.`}
        />
        <KpiStrip items={[
          { label: 'House bill, third reading', value: fmt.shortPhp(bicam.house_php), sub: `${n(hb)} projects` },
          {
            label: 'Bicam', value: fmt.shortPhp(bicam.bicam_php), tone: bicam.bicam_php < bicam.house_php ? 'down' : bicam.bicam_php > bicam.house_php ? 'up' : undefined,
            sub: <><SignedPhp value={bicam.bicam_php - bicam.house_php} /> vs the House bill · {formatPct(pctChange(bicam.bicam_php, bicam.house_php))}</>,
          },
          { label: 'Projects in the bicam', value: n(bicamRows(bicam)), sub: `${n(pb.rows)} restored from House (${fmt.shortPhp(pb.bicam_php)}) · ${n(lo.rows)} left out (${fmt.shortPhp(lo.house_php)})${rm.rows ? ` · ${n(rm.rows)} removed in the bicam (${fmt.shortPhp(rm.house_php)})` : ''}` },
          { label: 'House insertions kept', value: `${n(ins.kept_rows)} of ${n(ins.rows)}`, sub: ins.rows ? `not in the NEP · ${fmt.shortPhp(ins.kept_php)} kept, ${fmt.shortPhp(ins.left_php)} not kept` : 'none in this office' },
        ]} />
        <div className="nep-table-wrap">
          <table className="nep-table sdx-table">
            <thead>
              <tr>
                <th scope="col">What the bicam report does</th><th scope="col" className="num">Projects</th>
                <th scope="col" className="num">House bill</th><th scope="col" className="num">Senate</th><th scope="col" className="num">Bicam</th>
                <th scope="col" aria-label="Budget, to scale" />
              </tr>
            </thead>
            <tbody>
              {BICAM_OFFICE_STATUSES.filter((s) => officeStatus(bicam, s).rows).map((s) => {
                const st = officeStatus(bicam, s);
                return (
                  <tr key={s} className={s === 'left_out' || s === 'bicam_removed' ? 'is-cut' : `bdx-row-${s}`}>
                    <th scope="row">{BICAM_STATUS_WORDS[s].label}<small>{BICAM_STATUS_WORDS[s].plain}</small></th>
                    <td className="num">{n(st.rows)}</td>
                    <td className="num" title={fmt.php(st.house_php, { unit: 'full' })}>{fmt.php(st.house_php)}</td>
                    <td className="num" title={fmt.php(st.senate_php, { unit: 'full' })}>{fmt.php(st.senate_php)}</td>
                    <td className="num" title={fmt.php(st.bicam_php, { unit: 'full' })}>{fmt.php(st.bicam_php)}</td>
                    <td className="sdx-bar"><i style={{ width: `${Math.max(0.8, (100 * barPhp(s)) / maxPhp)}%` }} /></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">The office’s projects</th><td className="num">{n(bicam.rows)}</td><td className="num">{fmt.php(bicam.house_php)}</td>
                <td className="num">{fmt.php(bicam.senate_php)}</td><td className="num">{fmt.php(bicam.bicam_php)}</td>
                <td className="num"><SignedPhp value={bicam.bicam_php - bicam.house_php} /></td>
              </tr>
            </tfoot>
          </table>
        </div>
        {(office.fy2027?.office_change?.rows ?? 0) > 0 && (
          <p className="hgab-dd-office-change">
            <strong>{n(office.fy2027!.office_change.rows)} {office.fy2027!.office_change.rows === 1 ? 'line' : 'lines'} changed office between the NEP and the House bill</strong>{' '}
            and {office.fy2027!.office_change.rows === 1 ? 'is' : 'are'} held out of every district, as on the House bill pages: not in the figures above.
          </p>
        )}
      </div>

      {(bicam.top_put_back.length > 0 || bicam.top_left_out.length > 0 || (bicam.top_bicam_removed?.length ?? 0) > 0 || bicam.top_new.length > 0) ? (
        <div className="hgab-dd-projects">
          <SectionHead
            size="sm"
            eyebrow="Largest projects"
            headline="Restored, left out, removed and new"
            dek="Each links to its row in the bicam browser."
            right={<Link className="hgab-ds-seeall" to={projects}>See every project for this office →</Link>}
          />
          <div className="bdx-tops">
            <TopList title="Restored from House" note="bicam amount" items={bicam.top_put_back} />
            <TopList title="Left out" note="House bill amount" items={bicam.top_left_out} />
            {bicam.top_bicam_removed?.length ? <TopList title="Removed in the bicam" note="House bill amount" items={bicam.top_bicam_removed} /> : null}
            <TopList title="Not in the House bill" note="bicam amount" items={bicam.top_new} />
          </div>
        </div>
      ) : (
        <p className="sdx-more"><Link to={projects}>Every project of this office in the bicam’s project list →</Link></p>
      )}

      {/* ---- the office's budget since 2020, as on the House bill's page ---- */}
      <div className="hgab-dd-fy27">
        <SectionHead size="sm" eyebrow="Budget by year and Congress" headline="The office’s budget since 2020" dek="The enacted budgets for 2020 to 2026, the 2027 NEP and the House bill, as on the House bill’s page." />
        {first && <ChartKeyRow terms={index.terms?.length ? index.terms : undefined} />}
        <div className="hgab-dd-two">
          <div><HistoryTable office={office} /></div>
          <div><HistoryChart office={office} size="full" /></div>
        </div>
      </div>
    </section>
  );
}
