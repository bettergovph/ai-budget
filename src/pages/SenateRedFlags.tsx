/**
 * `/senate/2027/red-flags` — Red flags in the Senate: the People's Budget Coalition's red-flag basket (the House bill
 * page `/hgab/2027/1T-redflags`) followed through every Senate version in our own data, and the DPWH projects with red
 * flags in the project reviewer that each version removes (Jason, 2026-12-09: "let's make our own red flags page for
 * senate and see how close we get", after a claim that the Senate had addressed almost 70% of the red flags).
 *
 * The amounts are `senate/2027/compare/redflags.json` (scripts/senate-cr/build_redflags.py, contract in
 * src/lib/senate-redflags.ts); the lines' names and groups are the House page's (src/lib/hgab-redflags.ts). The copy
 * names versions from the registry, so the third reading is one more column. As on the House page: red is more budget
 * on a red-flag line, blue less, and a red flag is a reason to look closer, never a finding.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { HgabDetails } from '../components/HgabBits';
import { SenateError, SenateHeader, SenateHero, SenateLoading, SenateNotice, SenateReviewBanner } from '../components/SenateBits';
import { dataUrl } from '../lib/data-url';
import { billions } from '../lib/hgab-history-view';
import {
  PBC_REPORT, RED_FLAGS_ROOT, RED_FLAG_GROUPS, RED_FLAG_LINES, RED_FLAG_UNPROGRAMMED, pbcBillions, pbcChange, type RedFlagLine,
} from '../lib/hgab-redflags';
import { REVIEW_ROOT } from '../lib/hgab-review';
import { senateExplorerPath, senateListPath, senatePdfUrl } from '../lib/senate';
import {
  SENATE_RED_FLAGS_CSV_NAME, SENATE_RED_FLAGS_CSV_PATH, SENATE_RED_FLAGS_TITLE, SENATE_RED_FLAG_END, loadSenateRedFlags, redFlagEnd,
  type SenateFlagSet, type SenateRedFlagLine, type SenateRedFlagsData, type SenateTakenBack,
} from '../lib/senate-redflags';
import { SENATE_VERSIONS, versionDate, type SenateVersion, type SenateVersionKey } from '../lib/senate-versions';
import '../nep2027.css';
import '../hgab-redflags.css';
import '../hgab-fap.css';
import '../senate-redflags.css';

const pct = (share: number | null | undefined) => (share == null ? '—' : `${Math.round(share * 100)}%`);
const META = new Map<string, RedFlagLine>(RED_FLAG_LINES.map((l) => [l.key, l]));
const cap = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`;

function Change({ php }: { php: number }) {
  if (php === 0) return <span className="hgab-rf-same">same</span>;
  return <span className={php > 0 ? 'hgab-rf-up' : 'hgab-rf-down'}>{pbcChange(php)}</span>;
}

/** The page that shows a line's data in the Senate section: its department's lines, or its DPWH program's projects. */
function lineHref(l: SenateRedFlagLine): string | null {
  if (l.kind === 'dpwh' && l.programs?.length) return senateListPath('dpwh', 'program', l.programs[0]);
  const meta = META.get(l.key);
  const dept = l.dept ?? (meta && meta.bill.kind !== 'pbc' && meta.bill.kind !== 'dpwh' ? meta.bill.ref.dept : null);
  return dept ? senateExplorerPath(dept) : null;
}

/** A line's own notes: where each version prints it, and what it counts. */
function LineNotes({ l, versions }: { l: SenateRedFlagLine; versions: readonly SenateVersion[] }) {
  const pages = versions.filter((v) => l.pages[v.key]?.length && l.doc[v.key]);
  const notes: string[] = [];
  for (const v of versions) {
    const p = l.parts?.[v.key];
    if (p) notes.push(`${cap(v.short)}: TUPAD ${pbcBillions(p.tupad)} and the Government Internship Program ${pbcBillions(p.gip)}, in two provisions; the House bill’s one provision covered both.`);
    const ins = l.inserted?.[v.key];
    if (ins) notes.push(`${cap(v.short)}: includes ${(l.inserted_n?.[v.key] ?? 0).toLocaleString()} projects it inserts, ${pbcBillions(ins)}.`);
    for (const r of l.new_rows[v.key] ?? []) notes.push(`${cap(v.short)}: includes a line it inserts, ${r.title} (${pbcBillions(r.php)}).`);
  }
  if (l.kind === 'change') notes.push('PBC’s level is its own; the Senate figures move it by the change in the lines we can match.');
  if (l.kind === 'pbc') notes.push('PBC’s own tally across agencies: no Senate figure, so it is left out of the totals.');
  if (!pages.length && !notes.length) return null;
  return (
    <span className="hgab-rf-why">
      {notes.map((n) => <span key={n} className="srf-note">{n}</span>)}
      {pages.length > 0 && (
        <span className="srf-pages">
          {pages.map((v, i) => (
            <Fragment key={v.key}>
              {i > 0 && ' · '}
              {v.short}{' '}
              {l.pages[v.key]!.slice(0, 3).map((pg, j) => (
                <Fragment key={pg}>{j > 0 && ', '}<a href={senatePdfUrl(l.doc[v.key]!, pg)} target="_blank" rel="noopener noreferrer">p.{pg}</a></Fragment>
              ))}
              {l.pages[v.key]!.length > 3 && ` and ${l.pages[v.key]!.length - 3} more`}
            </Fragment>
          ))}
        </span>
      )}
    </span>
  );
}

function Amounts({ nep, house, by, versions, cur, change = true }: {
  nep: number; house: number; by: Record<SenateVersionKey, number> | null; versions: readonly SenateVersion[]; cur: SenateVersion; change?: boolean;
}) {
  return (
    <>
      <td className="num hgab-rf-2027" data-label="NEP">{pbcBillions(nep)}</td>
      <td className="num" data-label="House bill">{pbcBillions(house)}</td>
      {versions.map((v) => (
        <td key={v.key} className={`num ${v.key === cur.key ? 'hgab-rf-house' : ''}`.trim()} data-label={v.short}>{by ? pbcBillions(by[v.key]) : '—'}</td>
      ))}
      {change && <td className="num" data-label="vs House">{by ? <Change php={by[cur.key] - house} /> : '—'}</td>}
    </>
  );
}

function TakenBackCells({ t, versions }: { t: SenateTakenBack; versions: readonly SenateVersion[] }) {
  return (
    <>
      <td className="num" data-label="Added by the House">{t.added ? pbcChange(t.added) : '—'}</td>
      {versions.map((v) => <td key={v.key} className="num" data-label={`Taken back, ${v.short}`}>{t.added ? pct(t.by[v.key].share) : '—'}</td>)}
    </>
  );
}

function FlagRow({ label, help, s, versions, cur }: { label: string; help: string; s: SenateFlagSet; versions: readonly SenateVersion[]; cur: SenateVersion }) {
  return (
    <tr>
      <td className="hgab-rf-name"><b>{label}</b><span className="hgab-rf-why">{help}</span></td>
      <td className="num" data-label="Projects">{s.n.toLocaleString()}</td>
      <td className="num" data-label="House bill">{pbcBillions(s.house)}</td>
      {versions.map((v) => (
        <td key={v.key} className="num" data-label={`Removed, ${v.short}`}>
          {s.by[v.key].removed_n.toLocaleString()} <span className="hgab-fa-share">{pct(s.by[v.key].removed_n / s.n)}</span>
        </td>
      ))}
      <td className="num" data-label={`Budget left, ${cur.short}`}>{pbcBillions(s.by[cur.key].senate)} <span className="hgab-fa-share">{pct(s.by[cur.key].senate / s.house)}</span></td>
    </tr>
  );
}

export default function SenateRedFlags() {
  const [data, setData] = useState<SenateRedFlagsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadSenateRedFlags().then((d) => { if (live) setData(d); }).catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);
  const versions = useMemo(() => SENATE_VERSIONS.filter((v) => data?.versions.includes(v.key)), [data]);
  const cur = versions[versions.length - 1];
  const first = versions[0];

  if (error) return <SenateError message={error} />;
  if (!data || !cur) return <SenateLoading what={SENATE_RED_FLAGS_TITLE} />;

  const TB = data.taken_back;
  const byKey = new Map(data.lines.map((l) => [l.key, l]));
  const group = (k: string) => data.groups.find((g) => g.key === k)!;
  const pat = group('patronage');
  const infra = group('infrastructure');
  const net = (g: { nep: number; house: number; by: Record<SenateVersionKey, number> }, v: SenateVersionKey) =>
    g.house > g.nep ? (g.house - g.by[v]) / (g.house - g.nep) : null;
  const known = data.lines.filter((l) => l.by);
  const conv = byKey.get('dpwh-convergence')!;
  const convIns = conv.inserted?.[cur.key] ?? 0;
  const P = data.projects;
  const ins = P.inserted[cur.key];
  const crumb = 'Red flags';

  return (
    <>
      <SenateHeader crumb={crumb} />
      <SenateHero
        compact
        crumb={crumb}
        title={<>{SENATE_RED_FLAGS_TITLE}: the {cur.short.toLowerCase()} takes back {pct(TB.by[cur.key].share)} of what the House added</>}
        dek={
          <>
            The People’s Budget Coalition flags a fixed set of budget lines by default, because budgets like them have faced risks in the past. The
            House bill raised {TB.lines} of them by {billions(TB.added)} over the NEP.{' '}
            {versions.map((v, i) => (
              <Fragment key={v.key}>
                {i === 0 ? `${cap(v.name)} took back ${billions(TB.by[v.key].back)} of that (${pct(TB.by[v.key].share)})` : `; ${v.name}, ${billions(TB.by[v.key].back)} (${pct(TB.by[v.key].share)})`}
              </Fragment>
            ))}
            .
          </>
        }
        note={<>PBC’s lines, followed through the Senate’s versions in our own data. A red flag is a reason to look closer, not a finding that anything is wrong.</>}
      />
      <main className="nep-main hgab-rf-main">
        <SenateReviewBanner compact />
        <p className="hgab-fa-asof">
          {versions.map((v) => `${v.label} (${versionDate(v)})`).join(', ')} against House Bill 10858 and the FY2027 NEP.{' '}
          <Link to={RED_FLAGS_ROOT}>The red flags in the House bill, with PBC’s reasons →</Link>
        </p>

        <ul className="hgab-fa-tiles srf-tiles" aria-label="Key figures">
          <li className="hgab-fa-tile"><b className="hgab-rf-up">{pbcChange(TB.added)}</b><span>Added by the House</span><small>on {TB.lines} of PBC’s lines, over the NEP</small></li>
          {versions.map((v) => {
            const t = TB.by[v.key];
            return (
              <li key={v.key} className="hgab-fa-tile">
                <b>{pct(t.share)}</b><span>Taken back, {v.short.toLowerCase()}</span>
                <small>{pbcBillions(t.back)} · {t.to_nep} back to the NEP, {t.partly} partly, {t.kept} kept, {t.higher} raised further</small>
              </li>
            );
          })}
          <li className="hgab-fa-tile"><b>{pbcBillions(data.programmed.by[cur.key])}</b><span>{known.length} lines, {cur.short.toLowerCase()}</span><small>NEP {pbcBillions(data.programmed.nep)} · House {pbcBillions(data.programmed.house)}</small></li>
        </ul>

        <section className="hgab-rf-section" aria-labelledby="srf-groups">
          <h2 id="srf-groups" className="hgab-rf-h2">
            Patronage-risk programs: {pct(pat.taken_back.by[cur.key].share)} taken back on {cur.short.toLowerCase()}. Infrastructure: {pct(infra.taken_back.by[cur.key].share)}
          </h2>
          <p className="hgab-rf-dek">
            Taken back is counted line by line: how much of the House’s increase on each line it raised a version removes, at most that increase. A
            cut below the NEP on one line doesn’t make up for another line’s increase. Counted on the group’s totals instead, {first.name} takes back{' '}
            {pct(net(pat, first.key))} of the patronage group’s increase{versions.length > 1 ? ` and ${cur.name} ${pct(net(pat, cur.key))}` : ''}.
          </p>
          <div className="nep-table-wrap">
            <table className="nep-table hgab-rf-table srf-table srf-groups">
              <thead>
                <tr>
                  <th scope="col" rowSpan={2}>Group</th>
                  <th scope="colgroup" colSpan={2 + versions.length} className="hgab-rf-yr">Budget</th>
                  <th scope="col" rowSpan={2} className="num">Added by the House<br />on lines it raised</th>
                  <th scope="colgroup" colSpan={versions.length} className="hgab-rf-yr">Taken back</th>
                </tr>
                <tr>
                  <th scope="col" className="num">NEP</th>
                  <th scope="col" className="num">House bill</th>
                  {versions.map((v) => <th key={v.key} scope="col" className="num">{v.short}</th>)}
                  {versions.map((v) => <th key={v.key} scope="col" className="num">{v.short}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.groups.map((g) => (
                  <tr key={g.key}>
                    <td className="hgab-rf-name">
                      <b>{RED_FLAG_GROUPS.find((x) => x.key === g.key)?.name ?? g.name}</b>
                      <span className="hgab-rf-why">{g.lines} lines{g.left_out.length ? `; ${g.left_out.length} left out (no Senate figure)` : ''}</span>
                    </td>
                    <Amounts nep={g.nep} house={g.house} by={g.by} versions={versions} cur={cur} change={false} />
                    <TakenBackCells t={g.taken_back} versions={versions} />
                  </tr>
                ))}
                <tr className="hgab-rf-total">
                  <td>All {known.length} lines</td>
                  <Amounts nep={data.programmed.nep} house={data.programmed.house} by={data.programmed.by} versions={versions} cur={cur} change={false} />
                  <TakenBackCells t={TB} versions={versions} />
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {convIns > 0 && first.key !== cur.key && (
          <section className="nep-section hgab-rf-section" aria-labelledby="srf-conv">
            <h2 id="srf-conv" className="hgab-rf-h2">
              DPWH convergence (BIP, SIPAG): {pbcBillions(conv.house - conv.by![first.key])} cut in {first.name}, {pbcBillions(convIns)} inserted on {cur.short.toLowerCase()}
            </h2>
            <p className="hgab-rf-dek">
              The House raised the program from {pbcBillions(conv.nep)} in the NEP to {pbcBillions(conv.house)}. {cap(first.name)} cut it to{' '}
              {pbcBillions(conv.by![first.key])}. {cap(cur.name)} keeps most of those cuts to House projects but inserts{' '}
              {(conv.inserted_n?.[cur.key] ?? 0).toLocaleString()} projects of its own in the program, worth {pbcBillions(convIns)}, and ends at{' '}
              {pbcBillions(conv.by![cur.key])}, {pbcBillions(conv.house - conv.by![cur.key])} below the House bill. That is most of the gap between
              the two versions’ shares. <Link to={`${senateListPath('dpwh', 'program', 'Convergence and Special Support Program')}&chg=added`}>The program’s new Senate projects →</Link>
            </p>
          </section>
        )}

        <section className="nep-section hgab-rf-section" aria-labelledby="srf-lines">
          <h2 id="srf-lines" className="hgab-rf-h2">The {data.lines.length} lines, version by version</h2>
          <p className="hgab-rf-dek">
            In billions of pesos. Each name opens the line in the Senate section; the pages open the Senate’s document where it prints the change.
            The last column says where the line ends in the {cur.short.toLowerCase()}, against the NEP and what the House did.
          </p>
          <div className="nep-table-wrap">
            <table className="nep-table hgab-rf-table srf-table">
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  <th scope="col" className="num">NEP</th>
                  <th scope="col" className="num">House bill</th>
                  {versions.map((v) => <th key={v.key} scope="col" className="num">{v.short}</th>)}
                  <th scope="col" className="num">{cur.short} vs House</th>
                  <th scope="col">Where it ends</th>
                </tr>
              </thead>
              <tbody>
                {data.groups.map((g) => {
                  const meta = RED_FLAG_GROUPS.find((x) => x.key === g.key)!;
                  return (
                    <Fragment key={g.key}>
                      <tr className={`hgab-rf-group is-${g.key}`}>
                        <th scope="rowgroup" colSpan={5 + versions.length}>
                          <div className="hgab-rf-group-in">
                            <span className="hgab-rf-group-name">{meta.name}</span>
                            <span className="hgab-rf-group-plain">{meta.plain}</span>
                          </div>
                        </th>
                      </tr>
                      {data.lines.filter((l) => l.group === g.key).map((l) => {
                        const m = META.get(l.key);
                        const href = lineHref(l);
                        const end = l.by ? redFlagEnd(l.nep, l.house, l.by[cur.key]) : null;
                        return (
                          <tr key={l.key}>
                            <td className="hgab-rf-name">
                              {href ? <Link to={href}>{m?.name ?? l.key}</Link> : <span className="hgab-rf-nolink">{m?.name ?? l.key}</span>}
                              <LineNotes l={l} versions={versions} />
                            </td>
                            <Amounts nep={l.nep} house={l.house} by={l.by} versions={versions} cur={cur} />
                            <td data-label="Where it ends" className="srf-end-cell">{end ? <span className={`srf-end is-${end}`}>{SENATE_RED_FLAG_END[end]}</span> : '—'}</td>
                          </tr>
                        );
                      })}
                      <tr className="hgab-rf-subtotal">
                        <td>Subtotal{g.left_out.length ? `, without ${g.left_out.length} line` : ''}</td>
                        <Amounts nep={g.nep} house={g.house} by={g.by} versions={versions} cur={cur} />
                        <td />
                      </tr>
                    </Fragment>
                  );
                })}
                <tr className="hgab-rf-total">
                  <td>All {known.length} lines</td>
                  <Amounts nep={data.programmed.nep} house={data.programmed.house} by={data.programmed.by} versions={versions} cur={cur} />
                  <td />
                </tr>
                <tr>
                  <td className="hgab-rf-name">
                    <Link to={senateExplorerPath('unprogrammed-appropriations')}>{RED_FLAG_UNPROGRAMMED.name}</Link>
                    <span className="hgab-rf-why">Standby budget, released only if extra revenue or new loans come in. The Senate changes what it holds more than its total.</span>
                  </td>
                  <Amounts nep={data.unprogrammed.nep} house={data.unprogrammed.house} by={data.unprogrammed.by} versions={versions} cur={cur} />
                  <td />
                </tr>
                <tr className="hgab-rf-total is-all">
                  <td>Red flags, with unprogrammed appropriations</td>
                  <Amounts nep={data.all.nep} house={data.all.house} by={data.all.by} versions={versions} cur={cur} />
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="hgab-rf-small">
            Red is more budget on a red-flag line, blue less. The NEP and House bill figures are our exact amounts, which PBC’s rounded ones match;
            PBC’s confidential and intelligence funds have no Senate figure and are left out of every total.{' '}
            <a href={dataUrl(SENATE_RED_FLAGS_CSV_PATH)} download={SENATE_RED_FLAGS_CSV_NAME}>Download CSV</a>
          </p>
        </section>

        <section className="nep-section hgab-rf-section" aria-labelledby="srf-projects">
          <h2 id="srf-projects" className="hgab-rf-h2">
            DPWH projects: {cur.name} removes {pct(P.insertion.by[cur.key].removed_n / P.insertion.n)} of the House projects flagged as possible insertions
          </h2>
          <p className="hgab-rf-dek">
            From the red flags in the <Link to={REVIEW_ROOT}>project reviewer</Link> (research.bettergov.ph’s and ours), on the{' '}
            {P.checked.toLocaleString()} House bill DPWH projects whose documents were checked. Removed means cut to zero.
            {ins.n > 0 && (
              <>
                {' '}{cap(cur.name)} also inserts {ins.n.toLocaleString()} DPWH projects of its own ({pbcBillions(ins.senate)}); {ins.undocumented_n.toLocaleString()} of
                them ({pbcBillions(ins.undocumented)}) are pending documents: the Senate has yet to submit their documents to its official portals,
                and we already have the commitment to receive them.
              </>
            )}
          </p>
          <div className="nep-table-wrap">
            <table className="nep-table hgab-rf-table srf-table">
              <thead>
                <tr>
                  <th scope="col">House bill projects</th>
                  <th scope="col" className="num">Projects</th>
                  <th scope="col" className="num">House bill</th>
                  {versions.map((v) => <th key={v.key} scope="col" className="num">Removed, {v.short}</th>)}
                  <th scope="col" className="num">Budget left, {cur.short}</th>
                </tr>
              </thead>
              <tbody>
                <FlagRow label="Flagged as a possible insertion" help="No matching NEP line: the House put the project in." s={P.insertion} versions={versions} cur={cur} />
                <FlagRow label="No key document" help="The reviewer’s automatic red flag: none of the five key documents was found." s={P.no_key_documents} versions={versions} cur={cur} />
                <FlagRow label="Five or more red flags" help="Of the reviewer’s rules, counted on each project." s={P.five_plus} versions={versions} cur={cur} />
                <FlagRow label="Every checked project" help="For comparison." s={P.all} versions={versions} cur={cur} />
              </tbody>
            </table>
          </div>
        </section>

        <section className="nep-section hgab-rf-section" aria-labelledby="srf-how">
          <h2 id="srf-how" className="hgab-rf-h2">How we count</h2>
          <ul className="hgab-rf-sources">
            <li>
              <b>The lines are PBC’s.</b> The basket is the People’s Budget Coalition’s, from{' '}
              <a href={`${PBC_REPORT.url}${PBC_REPORT.anchor}`} target="_blank" rel="noopener noreferrer">“{PBC_REPORT.title}”</a> ({PBC_REPORT.date}). PBC
              has not published Senate figures for it; these are ours, read from the Senate’s documents at the same place in the bill as the House
              figures on the <Link to={RED_FLAGS_ROOT}>House bill page</Link>.
            </li>
            <li>
              <b>Taken back</b> is, for each line the House raised over the NEP, how much of that increase a version removes, at most the increase,
              added up over the lines and divided by what the House added. Lines the House cut, and cuts below the NEP, don’t count toward it.
            </li>
            <li>
              <b>Not a finding.</b> A red flag is a reason to look closer and ask for the documents. A cut is a change between two documents: the
              Senate’s documents don’t say why it changed a line.
            </li>
          </ul>
          <HgabDetails>
            <p>
              A line’s Senate amount: its House bill lines in the line-by-line explorer, each at the amount the version prints for it, else the House
              bill’s, plus any line the version inserts under the same heading. DPWH programs: the House projects in each program at the version’s
              amounts, plus the projects the version inserts, by the program their heading in its DPWH annex names. TUPAD: the amount its special
              provision sets (the NEP’s and the House bill’s covered TUPAD and the Government Internship Program together, so a version that gives
              each its own provision is counted as their sum). Farm equipment: PBC’s level is its own, so the Senate figures move it by the change
              in the lines we can match. Confidential and intelligence funds are PBC’s own tally and have no Senate figure.
            </p>
            <p>Checks run when the file was built (the build stops if one fails):</p>
            <ul className="hgab-fa-codes">
              <li>Every House bill amount equals the House page’s; every DPWH program’s projects add up to it.</li>
              {data.checks.map((c) => <li key={c}>{c}</li>)}
            </ul>
            <p>Sources: {versions.map((v) => data.sources[v.key]).join('; ')}; House Bill 10858 and the FY2027 NEP, as on the House bill page.</p>
          </HgabDetails>
        </section>

        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}
