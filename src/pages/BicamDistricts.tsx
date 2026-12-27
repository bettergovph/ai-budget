/**
 * `/bicam/2027/districts`: the bicam report by DPWH office and legislative district, in the House bill and Senate
 * district pages' design (Jason, 2026-12-23: "Let's add the districts pages"). Three views, as theirs: the overview
 * (`?view` absent), every district's offices (`?view=list`, the House bill's cards with the bicam's figures) and the
 * projects placed in each legislative district (`?view=list-legislative`).
 *
 * Data: the House district index and the bicam layer (src/lib/bicam-districts.ts). An office's figure is the whole
 * office's: one that serves several districts is shown whole, never split.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { KpiStrip } from '../components/Nep2027Bits';
import { SignedPhp } from '../components/HgabBits';
import { BicamError, BicamHeader, BicamHero, BicamLoading, BicamNotice } from '../components/BicamBits';
import { PageChanges } from '../components/PageChanges';
import type { PageChange } from '../lib/page-changes';
import { BicamDistrictsProvider } from '../components/BicamDistrictBits';
import { OfficeTablePage, PlacedView } from '../components/BicamDistrictLists';
import { DistrictsCardsList } from './HgabDistricts';
import * as fmt from '../lib/format';
import { pageMeta } from '../lib/seo';
import { REGION_ORDER, formatPct, pctChange, regionKeyOf } from '../lib/hgab';
import { regionNames } from '../lib/hgab-districts';
import { DEO_MEANING } from '../lib/hgab-leaderboard';
import {
  BICAM_DISTRICT_VIEWS, addsOnCards, bicamDistrictSources, bicamDistrictsHref, layoutOf, loadBicamDistricts,
  statusOnCards, type BicamDistrictView, type BicamDistrictsData, type BicamTally,
} from '../lib/bicam-districts';
import '../nep2027.css';
import '../hgab-dataset.css';
import '../hgab-districts.css';
import '../senate-districts.css';
import '../bicam-section.css';
import '../bicam-districts.css';

const n = (v: number) => v.toLocaleString('en-US');
/** Corrections to figures this page has shown, newest first. */
const PAGE_CHANGES: readonly PageChange[] = [
  {
    date: '2026-12-27',
    text: 'Placed in legislative districts, after the same 16 projects: Misamis Occidental 2nd district ₱2.99B, was ₱2.84B (Colambutan–Mitugas–Gala Road, ₱150M); Misamis Occidental 1st ₱2.11B, was ₱2.01B (Oroquieta City diversion road, ₱100M); Isabela 3rd ₱963M, was ₱938M (Antonino, Alicia, ₱25M); Pasig City ₱945.6M, was ₱940.6M (East Bank Road, ₱5M). As lines only in the report, under the Central Office or an office that serves more than one district, they were placed in no district; as House bill projects they sit where the House bill’s cards place them. Iloilo 1st district stays at ₱3.75B: Guimbal’s ₱30M building, which the House bill printed under the Capiz 2nd DEO and its cards hold back, is placed in Iloilo 1st, because the report prints it under the Iloilo 1st DEO.',
  },
  {
    date: '2026-12-27',
    text: '16 DPWH projects counted as only in the bicam report are House bill or Senate projects the report prints in other words; ten office cards change. The Tarlac DEO’s five bridges (₱108M) are Senate insertions kept, not report-only; its total doesn’t change. Four keep the House bill’s office although the report prints them under another: Misamis Occidental 2nd DEO ₱1.99B, was ₱1.84B (₱150M road the report puts under the Central Office); Capiz 2nd DEO ₱728.3M, was ₱698.3M, and Iloilo 1st DEO ₱1.37B, was ₱1.40B (Guimbal’s ₱30M multi-purpose building, which the report prints under Iloilo 1st); Bulacan 3rd DEO ₱667.3M, was ₱687.3M; Metro Manila 1st DEO ₱1.97B, ₱5M less. Ifugao 1st, Iloilo 2nd, Isabela 3rd and Zamboanga City 2nd keep their totals; their report-only projects become the House projects they are. The DPWH total doesn’t change.',
  },
  {
    date: '2026-12-24',
    text: '“Put back” is now “restored from House”, and “NEP project put back” is “restored from NEP”. “Left out” now counts only House bill projects the Senate removed that the bicam report does not restore; House bill projects the Senate kept that the bicam report removes are their own line, “removed in the bicam”. On district cards: 141 projects left out (₱2.18B) and 167 removed in the bicam (₱2.70B), together the 308 (₱4.88B) shown as left out before. Placed in legislative districts: 191 left out (₱6.57B) and 199 removed in the bicam (₱7.24B), was 390 left out (₱13.82B). The DPWH total doesn’t change.',
  },
  {
    date: '2026-12-24',
    text: 'Poblacion West, Taysan, Batangas (₱25M in the House bill) is two printed lines that our House data shows as one row; the report prints both, so it now keeps its ₱25M. It was shown cut to ₱15M, with the NEP’s ₱10M line put back on the Batangas 4th DEO card: ₱2.29B, was ₱2.30B. Banga Pantar, Marantao (₱150M, Central Office) likewise keeps its House amount; it was shown cut to ₱75M, plus a ₱75M project only the report has. The DPWH total doesn’t change.',
  },
];
/** The DPWH offices with a project in any of the three (the House index's count; BARMM's grouping has none). */
const officeCount = (d: BicamDistrictsData) => Object.values(d.bicam.offices).filter((o) => o.rows > 0).length;

export default function BicamDistricts() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const view = (BICAM_DISTRICT_VIEWS.find((v) => v.key === params.get('view'))?.key ?? 'overview') as BicamDistrictView;
  const [data, setData] = useState<BicamDistrictsData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadBicamDistricts().then((d) => live && setData(d)).catch((e) => live && setErr(String(e?.message || e)));
    return () => { live = false; };
  }, []);
  useEffect(() => { document.title = pageMeta(pathname).title; }, [pathname]);
  if (err) return <BicamError message={err} />;
  if (!data) return <BicamLoading what="the bicam report by district" />;
  // Both lists, in the House bill's list layout (sidebar, controls, "Show as: Cards · Table"): the District Engineering
  // Offices (the House bill's cards with the bicam's figures, or one table) and each district's placed projects.
  if (view === 'list' || view === 'list-legislative') {
    return (
      <BicamDistrictsProvider data={data}>
        {view === 'list-legislative' ? <PlacedView data={data} />
          : layoutOf(params) === 'table' ? <OfficeTablePage data={data} /> : <DistrictsCardsList index={data.house} />}
      </BicamDistrictsProvider>
    );
  }
  return (
    <>
      <BicamHeader crumb="Districts" compiledMeta={`${n(data.house.districts.length)} districts · ${n(officeCount(data))} DPWH offices`} />
      <BicamHero
        compact
        crumb="Districts"
        title="DPWH budget by office and district"
        dek={`The DPWH budget the bicam report gives each DPWH office, beside the House bill, the Senate’s version and the legislative districts it serves. ${DEO_MEANING} An office that serves several districts is shown whole, not split.`}
      />
      <main className="nep-main sdx-main">
        <Overview data={data} />
        <p className="sdx-note">
          Amounts belong to DPWH offices, not to people. The representative shown holds the district’s seat in the 20th Congress.
          The bicam report changes amounts and adds projects; it does not say why, or who asked. The House bill, the Senate’s
          version and the bicam report are versions of one budget: compare them, never add them.
        </p>
        <PageChanges changes={PAGE_CHANGES} className="bco-changes" />
        <BicamNotice />
      </main>
      <SiteFooter source={bicamDistrictSources('DPWH OFFICE-TO-DISTRICT CROSSWALK (DEO2LEG)')} />
    </>
  );
}

/** "+₱17.3B" with its percentage under it. */
function Change({ to, from }: { to: number; from: number }) {
  return (
    <td className="num sdx-change" title={fmt.php(to - from, { unit: 'full' })}>
      <SignedPhp value={to - from} />
      {from ? <small>{formatPct(pctChange(to, from))}</small> : null}
    </td>
  );
}
const Money = ({ v }: { v: number }) => <td className="num" title={fmt.php(v, { unit: 'full' })}>{fmt.php(v)}</td>;
/** A count with its pesos under it. */
const Count = ({ rows, php }: { rows: number; php: number }) => (
  <td className="num" title={fmt.php(php, { unit: 'full' })}>{n(rows)}<small>{fmt.php(php)}</small></td>
);
const Stages = ({ t }: { t: BicamTally }) => <><Money v={t.house_php} /><Money v={t.senate_php} /><Money v={t.bicam_php} /><Change to={t.bicam_php} from={t.house_php} /></>;
const STAGE_HEADS = (
  <><th scope="col" className="num">House bill</th><th scope="col" className="num">Senate</th><th scope="col" className="num">Bicam</th><th scope="col" className="num">Change<small>vs the House bill</small></th></>
);

function Overview({ data }: { data: BicamDistrictsData }) {
  const { house, bicam } = data;
  const all = house.districts;
  const lone = all.filter((d) => d.attribution === 'A').length;
  const shared = all.filter((d) => d.attribution === 'B' || d.attribution === 'mixed').length;
  const none = all.filter((d) => d.attribution === 'none').length;
  const offCard = { house: bicam.total.house_php - bicam.deo.house_php, bicam: bicam.total.bicam_php - bicam.deo.bicam_php };
  const putBack = statusOnCards(bicam, 'put_back');
  const leftOut = statusOnCards(bicam, 'left_out');
  const removed = statusOnCards(bicam, 'bicam_removed');
  const added = addsOnCards(bicam);
  const up = bicam.deo.bicam_php >= bicam.deo.house_php;
  const R = bicam.residual;
  const rows: Array<{ key: string; label: string; sub: string; t: BicamTally; strong?: boolean }> = [
    { key: 'deo', label: 'On district cards', sub: 'the DPWH offices that serve legislative districts', t: bicam.deo, strong: true },
    { key: 'central', label: 'Central Office', sub: 'listed under DPWH’s head office, no district office named', t: R.central_office },
    { key: 'regional', label: 'Regional offices', sub: 'listed under a DPWH regional office', t: R.regional_offices },
    { key: 'change', label: 'Lines that changed office', sub: 'a different office in the NEP and the House bill; held out of every district', t: R.office_change },
    { key: 'none', label: 'Lines with no office', sub: 'no office printed; held out of every district', t: R.no_office },
    ...(R.unmatched.rows ? [{ key: 'unmatched', label: 'Offices we could not place', sub: bicam.unmatched_labels.join(', '), t: R.unmatched }] : []),
  ];
  return (
    <>
      <div className="hgab-dx-kpis">
        <KpiStrip items={[
          { label: 'Legislative districts', value: n(all.length), sub: `${n(officeCount(data))} DPWH offices (DEOs)` },
          { label: 'Lone office', value: n(lone), sub: 'districts whose office serves only them, so its figure is the district’s' },
          { label: 'Shared or mixed', value: n(shared), sub: `the office is shared with other districts; the figure is not split${none ? ` · ${n(none)} have no office found` : ''}` },
          {
            label: 'On district cards · Bicam', value: fmt.php(bicam.deo.bicam_php), tone: up ? 'up' : 'down',
            sub: `${fmt.php(Math.abs(bicam.deo.bicam_php - bicam.deo.house_php))} ${up ? 'more' : 'less'} than the House bill’s ${fmt.php(bicam.deo.house_php)}; ${n(putBack.rows)} projects restored from House (${fmt.php(putBack.bicam_php)}), ${n(leftOut.rows)} left out (${fmt.php(leftOut.house_php)}), ${n(removed.rows)} removed in the bicam (${fmt.php(removed.house_php)}), ${n(added.rows)} not in the House bill (${fmt.php(added.bicam_php)})`,
          },
        ]} />
      </div>

      <section className="nep-section" aria-labelledby="bdx-where">
        <SectionHead
          eyebrow="Where the DPWH budget sits · House bill, Senate and Bicam"
          headline={<span id="bdx-where">{fmt.php(offCard.bicam)} of {fmt.php(bicam.total.bicam_php)} in the bicam report is on no district card</span>}
          dek={`That is ${fmt.pct(offCard.bicam / bicam.total.bicam_php, 1)} of the DPWH projects’ budget in the bicam report, against ${fmt.pct(offCard.house / bicam.total.house_php, 1)} in the House bill. Most of it is listed under the Central Office. Projects count every project in any of the three, including the ones the bicam report leaves out.`}
        />
        <div className="nep-table-wrap">
          <table className="nep-table sdx-table">
            <thead><tr><th scope="col">Where it is listed</th><th scope="col" className="num">Projects</th>{STAGE_HEADS}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className={r.strong ? 'is-strong' : undefined}>
                  <th scope="row">{r.label}<small>{r.sub}</small></th>
                  <td className="num">{n(r.t.rows)}</td>
                  <Stages t={r.t} />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row">DPWH projects</th><td className="num">{n(bicam.total.rows)}</td><Stages t={bicam.total} /></tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="nep-section" aria-labelledby="bdx-regions">
        <SectionHead
          eyebrow="By region · each office counted once"
          headline={<span id="bdx-regions">DPWH office budgets per region</span>}
          dek="Each row adds up the DEOs serving that region’s legislative districts. An office that serves several districts is counted once. Restored from House: House bill projects the Senate removed that the bicam report restores, at the bicam amount. Left out: those it does not restore; removed in the bicam: House bill projects the Senate kept that the report removes; both at the House bill amount."
          right={<Link className="hgab-ds-seeall" to={bicamDistrictsHref('list')}>Browse all {n(all.length)} districts →</Link>}
        />
        <RegionTable data={data} />
      </section>
    </>
  );
}

function RegionTable({ data }: { data: BicamDistrictsData }) {
  const rows = useMemo(() => Object.entries(data.bicam.regions)
    .map(([raw, r]) => ({ raw, key: regionKeyOf(raw), ...r }))
    .sort((a, b) => (a.key ? REGION_ORDER.indexOf(a.key) : 99) - (b.key ? REGION_ORDER.indexOf(b.key) : 99)), [data]);
  const t = rows.reduce((a, r) => ({
    offices: a.offices + r.offices, districts: a.districts + r.districts, rows: a.rows + r.rows,
    house_php: a.house_php + r.house_php, senate_php: a.senate_php + r.senate_php, bicam_php: a.bicam_php + r.bicam_php,
    put_back_rows: a.put_back_rows + r.put_back_rows, put_back_php: a.put_back_php + r.put_back_php,
    left_out_rows: a.left_out_rows + r.left_out_rows, left_out_php: a.left_out_php + r.left_out_php,
    bicam_removed_rows: a.bicam_removed_rows + (r.bicam_removed_rows ?? 0), bicam_removed_php: a.bicam_removed_php + (r.bicam_removed_php ?? 0),
  }), {
    offices: 0, districts: 0, rows: 0, house_php: 0, senate_php: 0, bicam_php: 0, put_back_rows: 0, put_back_php: 0, left_out_rows: 0, left_out_php: 0,
    bicam_removed_rows: 0, bicam_removed_php: 0,
  });
  const list = bicamDistrictsHref('list');
  return (
    <div className="nep-table-wrap">
      <table className="nep-table hgab-dx-rt sdx-table">
        <thead>
          <tr>
            <th scope="col">Region</th><th scope="col" className="num">Districts</th><th scope="col" className="num">Offices</th>
            {STAGE_HEADS}
            <th scope="col" className="num">Restored from House</th><th scope="col" className="num">Left out</th><th scope="col" className="num">Removed in the bicam</th>
            <th scope="col"><span className="visually-hidden">Districts</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const names = r.key ? regionNames(r.key) : null;
            return (
              <tr key={r.raw}>
                <th scope="row">{names?.name ?? r.raw}<small>{names?.short ?? ''}</small></th>
                <td className="num">{n(r.districts)}</td>
                <td className="num">{n(r.offices)}</td>
                <Stages t={r} />
                <Count rows={r.put_back_rows} php={r.put_back_php} />
                <Count rows={r.left_out_rows} php={r.left_out_php} />
                <Count rows={r.bicam_removed_rows ?? 0} php={r.bicam_removed_php ?? 0} />
                <td><Link to={`${list}&region=${encodeURIComponent(r.key ?? r.raw)}`}>See districts →</Link></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">All regions</th><td className="num">{n(t.districts)}</td><td className="num">{n(t.offices)}</td>
            <Stages t={t} />
            <Count rows={t.put_back_rows} php={t.put_back_php} /><Count rows={t.left_out_rows} php={t.left_out_php} />
            <Count rows={t.bicam_removed_rows} php={t.bicam_removed_php} /><td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
