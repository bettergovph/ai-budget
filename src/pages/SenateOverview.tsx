/**
 * `/senate/2027/overview`: the Senate's versions of House Bill 10858 against the House bill — how the Senate's
 * versions follow one another (the committee report, then second reading, ...), what the newest changed from the one
 * before, the whole bill, the departments that change most, and the four infrastructure programs project by project.
 *
 * Reads `senate/2027/versions.json`, and the newest and previous versions' `overview.json` and `departments.json`.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { KpiStrip } from '../components/Nep2027Bits';
import { HgabStageStrip } from '../components/HgabBits';
import {
  SenateError, SenateHeader, SenateHero, SenateLoading, SenateNotice, SignedChange,
} from '../components/SenateBits';
import * as fmt from '../lib/format';
import { pageMeta } from '../lib/seo';
import { titleCase } from '../lib/hgab-explorer';
import {
  PROGRAM_SHORT, SENATE_DOC, SENATE_EXPLORER_ROOT, SENATE_PROGRAMS, SENATE_ROOT,
  loadSenateDepartments, loadSenateOverview, loadSenateVersions, senateExplorerPath, senateProgramPath, senatePdfUrl,
  type SenateDepartments, type SenateOverview as Overview, type SenateProgramRow, type SenateStatus, type SenateVersionsFile,
} from '../lib/senate';
import {
  SENATE_CHANGE, SENATE_CURRENT, SENATE_PREVIOUS, SENATE_VERSIONS, senateVersion, senateVersionPath, versionDate,
  type SenateChange,
} from '../lib/senate-versions';
import { SENATE_FAP_ROOT } from '../lib/senate-fap';
import { SENATE_RED_FLAGS_ROOT, loadSenateRedFlags, type SenateRedFlagsData } from '../lib/senate-redflags';
import '../nep2027.css';
import '../hgab-explorer.css';
import '../hgab-overview.css';

export default function SenateOverview() {
  const [o, setO] = useState<Overview | null>(null);
  const [vs, setVs] = useState<SenateVersionsFile | null>(null);
  const [deps, setDeps] = useState<SenateDepartments | null>(null);
  const [prevDeps, setPrevDeps] = useState<SenateDepartments | null>(null);
  const [rf, setRf] = useState<SenateRedFlagsData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    loadSenateRedFlags().then(setRf).catch(() => { /* the red flags line is optional */ });
    document.title = pageMeta(`${SENATE_ROOT}/overview`).title;
    loadSenateOverview().then(setO).catch((e) => setErr(String(e?.message || e)));
    loadSenateVersions().then(setVs).catch(() => { /* the timeline is optional */ });
    loadSenateDepartments().then(setDeps).catch(() => { /* the table is optional */ });
    if (SENATE_PREVIOUS) loadSenateDepartments(SENATE_PREVIOUS.key).then(setPrevDeps).catch(() => { /* optional */ });
  }, []);
  if (err) return <SenateError message={err} />;
  if (!o) return <SenateLoading what="the Senate's version of the House bill" />;
  // The previous version's Senate total by department, beside the newest's.
  const prevOf = new Map((prevDeps?.departments ?? []).map((d) => [d.name, d.senate]));

  const prog = o.totals['PROGRAMMED APPROPRIATIONS'];
  const unprog = o.totals['UNPROGRAMMED APPROPRIATIONS'];
  const all = o.totals['TOTAL NEW APPROPRIATIONS'];
  const deptT = o.totals['DEPARTMENTS'];
  const spf = o.totals['SPECIAL PURPOSE FUNDS'];
  const dpwh = o.programs.find((p) => p.key === 'dpwh');
  const cuts = o.biggest.filter((d) => d.net < 0).slice(0, 8);
  const raises = [...o.biggest].filter((d) => d.net > 0).reverse().slice(0, 8);

  return (
    <>
      <SenateHeader crumb="Overview" heroBlend />
      {/* As the House overview: the hero says only the section's name; what it says opens the page. */}
      <SenateHero crumb="Overview" title="Senate Budget Analysis" />
      <main className="nep-main">
        <div className="hgab-ov-intro">
          <p className="hgab-ov-lede">
            {SENATE_CURRENT.name[0].toUpperCase()}{SENATE_CURRENT.name.slice(1)} keeps the House bill's programmed total at{' '}
            {fmt.shortPhp(prog.senate ?? 0, 'T')}, and moves {fmt.shortPhp(prog.increase ?? 0, 'B')} between lines.
            {dpwh ? <> DPWH projects fall {fmt.shortPhp(Math.abs(dpwh.change_php), 'B')}, from {fmt.shortPhp(dpwh.house_php)} in the House bill to {fmt.shortPhp(dpwh.senate_php)}.</> : null}
            {' '}This is the Senate's side in the bicameral conference.
          </p>
          <p className="hgab-ov-scope">
            {SENATE_DOC.plain} Each Senate version is kept: every table shows them side by side, and the leaderboards,
            districts and dataset have a page for each. Every line of the bill is on the{' '}
            <Link to={SENATE_EXPLORER_ROOT}>Line by line</Link> pages, and four programs project by project, further down.
          </p>
        </div>
        <WhatHappened o={o} rf={rf} />
        <KpiStrip
          items={[
            { label: `Programmed, ${SENATE_CURRENT.short}`, value: fmt.shortPhp(prog.senate ?? 0, 'T'), sub: prog.net === 0 ? 'the same as the House bill, to the peso' : `${fmt.shortPhp(prog.net ?? 0)} vs the House bill` },
            { label: 'Moved between lines', value: fmt.shortPhp(prog.increase ?? 0, 'B'), sub: 'raised in some lines, cut from others' },
            { label: 'Departments', value: fmt.shortPhp(deptT.net ?? 0, 'B'), tone: (deptT.net ?? 0) < 0 ? 'down' : 'up', sub: `special purpose funds ${(spf.net ?? 0) >= 0 ? '+' : ''}${fmt.shortPhp(spf.net ?? 0, 'B')}` },
            { label: 'Unprogrammed', value: fmt.shortPhp(unprog.senate ?? 0, 'B'), sub: `${(unprog.net ?? 0) < 0 ? '−' : '+'}${fmt.shortPhp(Math.abs(unprog.net ?? 0))} vs the House bill` },
          ]}
        />
        <HgabStageStrip here="Senate" />
        {vs && <VersionTimeline vs={vs} />}

        {vs && SENATE_PREVIOUS && vs.changes[SENATE_CURRENT.key] && <VersionChanges vs={vs} />}

        <section className="nep-section">
          <SectionHead
            eyebrow="Project by project"
            headline={`The four infrastructure programs in the Senate's ${SENATE_CURRENT.short.toLowerCase()}`}
            dek={`Every House bill project, with what ${SENATE_CURRENT.name} does to it: removed, reduced, raised, renamed or left as it is, and the projects it inserts. The lists show every Senate version side by side.`}
          />
          <div className="senate-programs">
            {o.programs.map((p) => <ProgramCard key={p.key} p={p} />)}
          </div>
        </section>

        <section className="nep-section">
          <SectionHead
            eyebrow="By department"
            headline={`${o.departments_changed} of ${o.departments} departments and funds change in the Senate`}
            dek={<>Each department's NEP, House bill and Senate totals; "vs House bill" is the Senate's {SENATE_CURRENT.short.toLowerCase()} minus the House bill. <Link to={SENATE_EXPLORER_ROOT}>See every line →</Link></>}
          />
          <div className="senate-split">
            <DeptList title="Largest Senate cuts" rows={cuts} prevOf={prevOf} />
            <DeptList title="Largest Senate increases" rows={raises} prevOf={prevOf} />
          </div>
          {deps && (
            <details className="hgab-details">
              <summary>All departments and funds</summary>
              <div className="nep-table-wrap">
                <table className="nep-table">
                  <thead><tr><th>Department or fund</th><th className="num">NEP</th><th className="num">House bill</th>{SENATE_PREVIOUS && <th className="num">{SENATE_PREVIOUS.short}</th>}<th className="num">{SENATE_CURRENT.short}</th><th className="num">vs House bill</th><th className="num">vs NEP</th></tr></thead>
                  <tbody>
                    {deps.departments.filter((d) => d.roman).map((d) => (
                      <tr key={d.name}>
                        <td className="nep-td-name">{d.id ? <Link to={senateExplorerPath(d.id)}>{titleCase(d.name)}</Link> : titleCase(d.name)}</td>
                        <td className="num nep-td-base">{d.nep != null ? fmt.shortPhp(d.nep) : '—'}</td>
                        <td className="num nep-td-base">{fmt.shortPhp(d.house ?? 0)}</td>
                        {SENATE_PREVIOUS && <td className="num nep-td-base">{prevOf.has(d.name) ? fmt.shortPhp(prevOf.get(d.name) ?? 0) : '—'}</td>}
                        <td className="num nep-td-amt">{fmt.shortPhp(d.senate ?? 0)}</td>
                        <td className="num"><SignedChange v={d.net} base={d.house} /></td>
                        <td className="num"><SignedChange v={d.nep != null && d.senate != null ? d.senate - d.nep : null} base={d.nep} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </section>

        <section className="nep-section">
          <SectionHead
            eyebrow="Beyond the amounts"
            headline={`${o.provisions} Senate amendments to the bill's provisions`}
            dek={<>The Senate also rewrites the rules attached to the budget: amounts in special provisions, conditions on releases, reports agencies must file. <Link to={senateVersionPath('provisions', SENATE_CURRENT)}>Read them →</Link></>}
          />
        </section>

        <section className="nep-section">
          <SectionHead eyebrow="The documents" headline="Each Senate version, as published" />
          {(vs?.versions ?? []).slice().reverse().map((v) => (
            <div key={v.key} className="senate-version-docs">
              <h3>{v.label} <span>{versionDate(senateVersion(v.key))}</span></h3>
              <ul className="senate-refs">
                {v.documents.map((d) => (
                  <li key={d.key}><a href={senatePdfUrl(d.key)} target="_blank" rel="noreferrer">{d.title}</a></li>
                ))}
              </ul>
              <p className="nep-provenance">
                {v.title}. <Link to={senateVersionPath('data', senateVersion(v.key))}>Its dataset, with the PDFs' SHA-256 →</Link>
              </p>
            </div>
          ))}
          <p className="nep-provenance">
            {o.report.committee}. All amounts in pesos. Built {o.built_at.slice(0, 10)}.
            {' '}Totals: House bill {fmt.php(all.house ?? 0, { unit: 'full' })}, {SENATE_CURRENT.name} {fmt.php(all.senate ?? 0, { unit: 'full' })}.
          </p>
        </section>
        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}

/**
 * What the Senate did to the House bill, in its newest version (Jason, 2026-12-10: "our senate overview summary should
 * highlight the difference of the house bill to the senate's 3rd reading ... the first portion of the overview of what
 * happened"). Six findings, each computed from the version's data and linked to the page that shows it.
 */
function WhatHappened({ o, rf }: { o: Overview; rf: SenateRedFlagsData | null }) {
  const B = (v: number | null | undefined) => fmt.shortPhp(Math.abs(v ?? 0), 'B');
  const sgn = (v: number) => `${v < 0 ? '−' : '+'}${B(v)}`;
  const name = (n: string) => titleCase(n).replace(/^Department of (the )?/i, '').replace(/^Budgetary Support to Government Corporations$/i, 'Government corporations');
  const prog = o.totals['PROGRAMMED APPROPRIATIONS'];
  const unprog = o.totals['UNPROGRAMMED APPROPRIATIONS'];
  const cuts = o.biggest.filter((d) => d.net < 0).slice(0, 3);
  const raises = [...o.biggest].filter((d) => d.net > 0).reverse().slice(0, 3);
  const P = (k: string) => o.programs.find((p) => p.key === k);
  const dpwh = P('dpwh');
  const st = dpwh?.status;
  const others = (['fmr', 'hfep', 'nia'] as const).map(P).filter((p): p is SenateProgramRow => !!p);
  const tb = rf?.taken_back.by[SENATE_CURRENT.key];
  const items: { head: React.ReactNode; body: React.ReactNode; to: string; link: string }[] = [
    {
      head: <>Largest cuts: {cuts.map((d, i) => <span key={d.name}>{i ? ', ' : ''}{name(d.name)} <b className="is-down">{sgn(d.net)}</b></span>)}</>,
      body: <>Of {o.departments} departments and funds, {o.departments_changed} change. The Senate cuts {B(prog.increase)} from some lines and adds the same to others, so the programmed total doesn't move.</>,
      to: SENATE_EXPLORER_ROOT, link: 'Every department, line by line',
    },
    {
      head: <>Largest increases: {raises.map((d, i) => <span key={d.name}>{i ? ', ' : ''}{name(d.name)} <b className="is-up">{sgn(d.net)}</b></span>)}</>,
      body: <>Departments lose {B(o.totals.DEPARTMENTS.net)} in all, and the special purpose funds gain the same.</>,
      to: SENATE_EXPLORER_ROOT, link: 'Every department, line by line',
    },
    ...(dpwh && st ? [{
      head: <>DPWH projects: {B(dpwh.house_php)} in the House bill, <b>{B(dpwh.senate_php)}</b> in the Senate</>,
      body: <>
        The Senate removes {(st.cut?.count ?? 0).toLocaleString()} House projects ({B(st.cut?.house_php)}), and puts in {(st.added?.count ?? 0).toLocaleString()} new
        projects of its own ({B(st.added?.senate_php)}){st.restored?.count ? <> and {st.restored.count} NEP projects the House had dropped ({B(st.restored.senate_php)})</> : null}.
        {' '}{(st.raised?.count ?? 0)} are raised and {(st.reduced?.count ?? 0)} reduced.
      </>,
      to: senateProgramPath('dpwh', 'projects'), link: 'Every DPWH project',
    }] : []),
    {
      head: <>{others.map((p, i) => <span key={p.key}>{i ? '; ' : ''}{PROGRAM_SHORT[p.key]} {B(p.house_php)} → <b>{B(p.senate_php)}</b></span>)}</>,
      body: <>The other three programs the Senate lists project by project. {others.filter((p) => p.change_php > 0).map((p) => PROGRAM_SHORT[p.key]).join(' and ') || 'None'} rise; {others.filter((p) => p.change_php < 0).map((p) => PROGRAM_SHORT[p.key]).join(' and ') || 'none'} fall.</>,
      to: senateProgramPath('hfep', 'projects'), link: 'Health facilities, project by project',
    },
    {
      head: <>Unprogrammed appropriations: {B(unprog.house)} → <b>{B(unprog.senate)}</b></>,
      body: <>Almost the same total, put to different uses: the Senate takes out the House bill’s standby for foreign-assisted projects, one amount with no list, and lists the projects one by one instead.</>,
      to: SENATE_FAP_ROOT, link: 'Foreign-assisted projects',
    },
    ...(tb?.share != null ? [{
      head: <>Red flags: the Senate takes back <b>{Math.round(tb.share * 100)}%</b> of what the House added</>,
      body: <>Of the {B(rf!.taken_back.added)} the House added to {rf!.taken_back.lines} of the People’s Budget Coalition’s red-flag lines over the NEP, line by line. A red flag is a reason to look closer, not a finding.</>,
      to: SENATE_RED_FLAGS_ROOT, link: 'Red flags in the Senate',
    }] : []),
  ];
  return (
    <section className="nep-section senate-what" aria-labelledby="senate-what">
      <SectionHead
        eyebrow={`The House bill → the Senate's ${SENATE_CURRENT.short.toLowerCase()}`}
        headline={<span id="senate-what">What the Senate did to the House bill</span>}
        dek={`${SENATE_CURRENT.name[0].toUpperCase()}${SENATE_CURRENT.name.slice(1)} against House Bill 10858 as the House approved it.`}
      />
      <ol className="senate-what-list">
        {items.map((it, i) => (
          <li key={i}>
            <h3>{it.head}</h3>
            <p>{it.body}</p>
            <Link to={it.to}>{it.link} →</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * One program: the House bill and the Senate as two bars on one scale (Jason, 2026-11-21: "needs a better design. They
 * are hard to understand"). What stays is grey on both; what the Senate removes is red on the House bar; what it adds
 * (raises, insertions, NEP projects it restores) is coloured on the Senate bar. Each part has a plain sentence.
 * Not a pie: a pie splits one total, and here the Senate both takes from the House budget and adds from outside it.
 */
function ProgramCard({ p }: { p: SenateProgramRow }) {
  const st = p.status;
  const h = (k: SenateStatus) => st[k]?.house_php ?? 0;
  const sv = (k: SenateStatus) => st[k]?.senate_php ?? 0;
  const n = (k: SenateStatus) => st[k]?.count ?? 0;
  // The House budget the Senate keeps as it is, and the parts that leave it or come in.
  const kept = h('unchanged') + h('untouched') + h('renamed') + h('raised') + sv('reduced');
  const removed = h('cut') + (h('reduced') - sv('reduced'));
  const raised = sv('raised') - h('raised');
  const inserted = sv('added');
  const restored = sv('restored');
  const scale = Math.max(p.house_php, p.senate_php) || 1;
  const w = (v: number) => `${(Math.max(0, v) / scale) * 100}%`;
  const same = n('unchanged') + n('untouched') + n('renamed');
  const parts: Array<{ key: string; tone: string; text: string; amount: string; show: boolean }> = [
    { key: 'removed', tone: 'is-removed', show: removed > 0,
      text: `${(n('cut') + n('reduced')).toLocaleString()} ${n('cut') + n('reduced') === 1 ? 'project' : 'projects'} removed${n('reduced') ? ` or reduced (${n('reduced')} reduced)` : ''}`,
      amount: `−${fmt.shortPhp(removed)}` },
    { key: 'raised', tone: 'is-raised', show: raised > 0,
      text: `${n('raised').toLocaleString()} ${n('raised') === 1 ? 'project' : 'projects'} raised`, amount: `+${fmt.shortPhp(raised)}` },
    { key: 'inserted', tone: 'is-inserted', show: inserted > 0,
      text: `${n('added').toLocaleString()} new Senate ${n('added') === 1 ? 'project' : 'projects'}`, amount: `+${fmt.shortPhp(inserted)}` },
    { key: 'restored', tone: 'is-restored', show: restored > 0,
      text: `${n('restored').toLocaleString()} NEP ${n('restored') === 1 ? 'project' : 'projects'} the House dropped, restored`, amount: `+${fmt.shortPhp(restored)}` },
    { key: 'kept', tone: 'is-kept', show: true,
      text: `${same.toLocaleString()} projects keep the same budget${n('renamed') ? ` (${n('renamed').toLocaleString()} under a revised name)` : ''}`,
      // Only the projects whose budget doesn't move; the grey bar also carries the raised and reduced projects' base.
      amount: fmt.shortPhp(h('unchanged') + h('untouched') + h('renamed')) },
  ];
  return (
    <Link to={senateProgramPath(p.key)} className="senate-program-card">
      <h3>{PROGRAM_SHORT[p.key]}</h3>
      <p className="senate-pc-total">
        <span>House bill <b>{fmt.shortPhp(p.house_php)}</b></span>
        <span aria-hidden="true">→</span>
        <span>Senate <b>{fmt.shortPhp(p.senate_php)}</b></span>
        <SignedChange v={p.change_php} base={p.house_php} />
      </p>
      <div className="senate-pc-bars" role="img"
        aria-label={`House bill ${fmt.shortPhp(p.house_php)}: ${fmt.shortPhp(kept)} kept, ${fmt.shortPhp(removed)} removed. Senate ${fmt.shortPhp(p.senate_php)}: ${fmt.shortPhp(kept)} kept, ${fmt.shortPhp(raised + inserted + restored)} added.`}>
        <span className="senate-pc-label">House bill</span>
        <span className="senate-pc-bar">
          <i className="is-kept" style={{ width: w(kept) }} />
          <i className="is-removed" style={{ width: w(removed) }} />
        </span>
        <span className="senate-pc-label">Senate</span>
        <span className="senate-pc-bar">
          <i className="is-kept" style={{ width: w(kept) }} />
          <i className="is-raised" style={{ width: w(raised) }} />
          <i className="is-inserted" style={{ width: w(inserted) }} />
          <i className="is-restored" style={{ width: w(restored) }} />
        </span>
      </div>
      <ul className="senate-pc-parts">
        {parts.filter((x) => x.show).map((x) => (
          <li key={x.key}><i className={x.tone} aria-hidden="true" /><span>{x.text}</span><b>{x.amount}</b></li>
        ))}
      </ul>
      <p className="senate-pc-nep">
        NEP {fmt.shortPhp(p.nep_php)} · the Senate is <SignedChange v={p.senate_php - p.nep_php} base={p.nep_php} /> from it
      </p>
      <span className="senate-pc-open">See every project →</span>
    </Link>
  );
}

function DeptList({ title, rows, prevOf }: { title: string; rows: Overview['biggest']; prevOf: Map<string, number | null> }) {
  return (
    <div>
      <h3 className="senate-split-title">{title}</h3>
      <table className="nep-table">
        <thead><tr><th>Department or fund</th><th className="num">NEP</th><th className="num">House bill</th>{SENATE_PREVIOUS && <th className="num">{SENATE_PREVIOUS.short}</th>}<th className="num">{SENATE_CURRENT.short}</th><th className="num">vs House bill</th><th className="num">vs NEP</th></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td className="nep-td-name"><Link to={senateExplorerPath(d.id)}>{titleCase(d.name)}</Link></td>
              <td className="num nep-td-base">{d.nep != null ? fmt.shortPhp(d.nep) : '—'}</td>
              <td className="num nep-td-base">{fmt.shortPhp(d.house)}</td>
              {SENATE_PREVIOUS && <td className="num nep-td-base">{prevOf.has(d.name) ? fmt.shortPhp(prevOf.get(d.name) ?? 0) : '—'}</td>}
              <td className="num nep-td-amt">{fmt.shortPhp(d.senate)}</td>
              <td className="num"><SignedChange v={d.net} base={d.house} /></td>
              <td className="num"><SignedChange v={d.nep != null && d.senate != null ? d.senate - d.nep : null} base={d.nep} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The budget's road through the Senate (Jason, 2026-12-09: "We're moving away from Senate CR na (we need to preserve
 * versions)"): the House bill, then each Senate version with its whole-bill and DPWH totals, then the readings still
 * to come. The newest is marked; each opens its own leaderboards, districts and dataset.
 */
function VersionTimeline({ vs }: { vs: SenateVersionsFile }) {
  const first = vs.versions[0];
  const houseTotal = first?.totals['TOTAL NEW APPROPRIATIONS']?.house ?? 0;
  const houseDpwh = first?.programs.find((p) => p.key === 'dpwh')?.house_php ?? 0;
  const next = SENATE_VERSIONS.length < 3 ? ['Third reading', 'Bicameral conference'] : ['Bicameral conference'];
  return (
    <section className="nep-section senate-timeline-section" aria-label="The Senate's versions">
      <ol className="senate-timeline">
        <li className="senate-tl-step is-house">
          <span className="senate-tl-kicker">House of Representatives</span>
          <b>House bill</b>
          <span className="senate-tl-figs">{fmt.shortPhp(houseTotal, 'T')} · DPWH projects {fmt.shortPhp(houseDpwh)}</span>
        </li>
        {vs.versions.map((v) => {
          const meta = senateVersion(v.key);
          const t = v.totals['TOTAL NEW APPROPRIATIONS'];
          const dp = v.programs.find((p) => p.key === 'dpwh');
          const now = v.key === vs.current;
          return (
            <li key={v.key} className={`senate-tl-step ${now ? 'is-now' : ''}`.trim()}>
              <span className="senate-tl-kicker">Senate · {versionDate(meta)}{now ? ' · newest' : ''}</span>
              <b>{v.label}</b>
              <span className="senate-tl-figs">
                {fmt.shortPhp(t?.senate ?? 0, 'T')} · DPWH projects {fmt.shortPhp(dp?.senate_php ?? 0)}
              </span>
              <span className="senate-tl-links">
                <Link to={senateVersionPath('leaderboard', meta)}>Leaderboards</Link>
                <Link to={senateVersionPath('districts', meta)}>Districts</Link>
                <Link to={senateVersionPath('data', meta)}>Dataset</Link>
              </span>
            </li>
          );
        })}
        {next.map((n) => (
          <li key={n} className="senate-tl-step is-next"><span className="senate-tl-kicker">Next</span><b>{n}</b></li>
        ))}
      </ol>
    </section>
  );
}

/** What the newest version did against the one before it, program by program (build_compare.py `change`). */
function VersionChanges({ vs }: { vs: SenateVersionsFile }) {
  const ch = vs.changes[SENATE_CURRENT.key]!;
  const from = senateVersion(ch.from);
  const order: SenateChange[] = ['restored', 'removed', 'raised', 'reduced', 'added', 'restored_house', 'restored_nep', 'dropped'];
  const delta = (x: { from_php: number; to_php: number }) => x.to_php - x.from_php;
  // A version that changes nothing (the third reading: the second reading's text, passed) says so instead of a table of dashes.
  const none = SENATE_PROGRAMS.every((k) => order.every((c) => !ch.programs[k]?.[c]?.count));
  if (none) {
    return (
      <section className="nep-section">
        <SectionHead
          eyebrow={`From the ${from.short.toLowerCase()} to the ${SENATE_CURRENT.short.toLowerCase()}`}
          headline={`Nothing changed on ${SENATE_CURRENT.label.toLowerCase()}`}
          dek={`${SENATE_CURRENT.about} Every project in every program has the same amount in ${SENATE_CURRENT.name} as in ${from.name}.`}
        />
      </section>
    );
  }
  return (
    <section className="nep-section">
      <SectionHead
        eyebrow={`From the ${from.short.toLowerCase()} to the ${SENATE_CURRENT.short.toLowerCase()}`}
        headline={`What the Senate changed on ${SENATE_CURRENT.label.toLowerCase()}`}
        dek={`Project by project, ${SENATE_CURRENT.name} against ${from.name}: each list filters to these changes.`}
      />
      <div className="nep-table-wrap">
        <table className="nep-table senate-changes-table">
          <thead>
            <tr>
              <th>Program</th>
              {order.map((c) => <th key={c} className="num" title={SENATE_CHANGE[c].help(from, SENATE_CURRENT)}>{SENATE_CHANGE[c].label}</th>)}
              <th className="num">{from.short}</th>
              <th className="num">{SENATE_CURRENT.short}</th>
            </tr>
          </thead>
          <tbody>
            {SENATE_PROGRAMS.map((k) => {
              const p = ch.programs[k] ?? {};
              const fromP = vs.versions.find((v) => v.key === ch.from)?.programs.find((x) => x.key === k);
              const toP = vs.versions.find((v) => v.key === SENATE_CURRENT.key)?.programs.find((x) => x.key === k);
              return (
                <tr key={k}>
                  <td className="nep-td-name"><Link to={senateProgramPath(k, 'projects')}>{PROGRAM_SHORT[k]}</Link></td>
                  {order.map((c) => {
                    const x = p[c];
                    return (
                      <td key={c} className="num">
                        {x && x.count ? (
                          <Link to={`${senateProgramPath(k, 'projects')}&chg=${c}`} className="senate-chg-cell">
                            <b>{x.count.toLocaleString()}</b>
                            <SignedChange v={delta(x)} />
                          </Link>
                        ) : <span className="hgab-ds-null">—</span>}
                      </td>
                    );
                  })}
                  <td className="num nep-td-base">{fmt.shortPhp(fromP?.senate_php ?? 0)}</td>
                  <td className="num nep-td-amt">{fmt.shortPhp(toP?.senate_php ?? 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
