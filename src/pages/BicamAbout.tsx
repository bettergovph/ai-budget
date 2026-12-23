/**
 * `/bicam/2027/sources`, `/methodology` and `/data`: the bicameral conference committee report's documents, how the
 * section reads them and matches them to the House bill and the Senate's version, and where to get the data (the
 * Senate section's About pages, for the bicam). The full write-up is docs/bicam-2027.md.
 */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { HgabDetails } from '../components/HgabBits';
import { BicamHeader, BicamHero, BicamNotice } from '../components/BicamBits';
import { HGAB_ROOT } from '../lib/hgab';
import { SENATE_ROOT } from '../lib/senate';
import { dataUrl } from '../lib/data-url';
import { pageMeta } from '../lib/seo';
import { BICAM_ROOT, MOVE_GROUPS, MOVE_LABEL, MOVE_TITLE } from '../lib/bicam';
import { BICAM_ABOUT, BICAM_DOCS, BICAM_FAP_ROOT, bicamDocUrl, type BicamAboutKey } from '../lib/bicam-section';
import { bicamProgramPath } from '../lib/bicam-programs';
import '../nep2027.css';
import '../hgab-explorer.css';
import '../bicam-section.css';

const HEAD: Record<BicamAboutKey, { title: string; dek: string }> = {
  sources: {
    title: 'Where the bicam figures come from',
    dek: 'The bicameral conference committee report on House Bill 10858: the budget as both chambers’ conferees settled it, published as the General Appropriations Act as enrolled.',
  },
  methodology: {
    title: 'How we read the bicam report',
    dek: 'Every amount is read from the report’s PDFs and matched to the same line or project in the House bill and the Senate’s version, so the four versions sit side by side.',
  },
  data: {
    title: 'Download the bicam data',
    dek: 'The same figures the pages show: an open API, the static files behind the Browser, CSV downloads and the report’s PDFs.',
  },
};

export default function BicamAbout({ which }: { which: BicamAboutKey }) {
  const label = BICAM_ABOUT.find((a) => a.key === which)!.label;
  useEffect(() => { document.title = pageMeta(`${BICAM_ROOT}/${which}`).title; }, [which]);
  return (
    <>
      <BicamHeader crumb={label} />
      <BicamHero compact crumb={label} title={HEAD[which].title} dek={HEAD[which].dek} />
      <main className="nep-main hgab-ex-main">
        {which === 'sources' ? <Sources /> : which === 'methodology' ? <Methodology /> : <Data />}
        <BicamNotice />
      </main>
      <SiteFooter />
    </>
  );
}

function Sources() {
  return (
    <>
      <section className="nep-section">
        <SectionHead eyebrow="The bicam report · December 2026" headline="The bicameral conference committee report on HB 10858"
          dek="Five documents, as received. Every line and project in the Browser links to its page in them." />
        <div className="nep-table-wrap">
          <table className="nep-table">
            <thead><tr><th>Document</th><th>File as received</th><th className="num">Pages</th><th>What it holds</th><th>SHA-256</th></tr></thead>
            <tbody>
              {BICAM_DOCS.map((d) => (
                <tr key={d.key}>
                  <td><a href={bicamDocUrl(d.key)} target="_blank" rel="noreferrer">{d.title}</a></td>
                  <td className="hgab-ex-sub">{d.file}</td>
                  <td className="num">{d.pages.toLocaleString()}</td>
                  <td className="hgab-ex-sub">{d.about}</td>
                  <td><code title={d.sha256}>{d.sha256.slice(0, 12)}…</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="nep-provenance">
          Published as received, byte for byte: compare the SHA-256. The conference also issued a joint explanation and a matrix
          of the provisions; the amounts here come from the five documents above.
        </p>
      </section>
      <section className="nep-section">
        <SectionHead eyebrow="The other versions" headline="The NEP, the House bill and the Senate’s version" />
        <ul>
          <li>The NEP and the House bill (HB 10858 as the House approved it): <Link to={`${HGAB_ROOT}/sources`}>the House bill section’s Sources</Link>.</li>
          <li>The Senate’s versions (committee report, second reading, third reading): <Link to={`${SENATE_ROOT}/sources`}>the Senate section’s Sources</Link>. The bicam compares against the third reading.</li>
        </ul>
      </section>
    </>
  );
}

function Methodology() {
  return (
    <>
      <section className="nep-section">
        <SectionHead eyebrow="Reading" headline="Read from the PDFs’ text, checked against the General Summary" />
        <p>
          The report is printed with a text layer, so every figure is read from the text with its position on the page: no
          scanning and no AI reading the numbers. The enrolled print has no line numbers; they are worked out from the row
          spacing. Every department’s lines add up to the report’s General Summary, to the peso. The programmed total is the
          NEP’s ceiling, ₱4,494,082,001,000, exactly: Congress can’t appropriate more than the President proposes.
        </p>
      </section>
      <section className="nep-section">
        <SectionHead eyebrow="Matching" headline="Each report line, tied to the same line in the House bill and the Senate’s version" />
        <ul>
          <li>
            <strong>Lines (Volumes I-A and I-B)</strong> are matched to the House bill’s by agency and full heading path. A line
            the report has and the House bill doesn’t goes on the Senate’s or the NEP’s line where one matches (same agency and
            expense class, near-identical title, same amount); otherwise it is a line only the report has. Where the report
            renames a House line, the two are paired when the titles agree in any word order, or one contains the other at the
            House bill’s or the Senate’s amount.
          </li>
          <li>
            <strong>DPWH projects (Volume I-C)</strong>: 17,446 projects matched to the House bill’s and the Senate’s by title
            within office, region and activity. A doubtful match is kept only when its place names and numbers agree; otherwise
            the House or Senate project reads 0 and the report’s is a project only the report has. We then checked the
            report-only projects by hand against the report’s pages (23 December 2026): 51 lines (₱2.86 billion) are a NEP,
            House bill or Senate project the report prints in other words or as several lines. They count as that project,
            whose row shows “Bicam report:” and the report’s wording. Projects the report prints twice stay as printed.
          </li>
          <li>
            <strong>Farm-to-market roads, health facilities and irrigation</strong>: the report’s lists in Volume I-B, matched the
            same way, and DepEd’s schools list by region, division and school.
          </li>
          <li>
            <strong>Pages</strong>: every line and project we matched links to its page in the report (“Bicam report p.N”),
            beside its NEP, House bill and Senate pages. Lines we couldn’t place, and projects the report doesn’t have, have none.
          </li>
        </ul>
      </section>
      <section className="nep-section">
        <SectionHead eyebrow="Labels" headline="Changed, unchanged, and what the bicam did with a project" />
        <p>
          A line or project is <strong>changed</strong> where the report’s amount differs from the House bill’s and
          <strong> unchanged</strong> where it’s the same. Each project in the four lists also gets a label for what the report did
          with the House bill’s and the Senate’s versions; the project lists (<Link to={bicamProgramPath('dpwh', 'projects')}>DPWH</Link>,{' '}
          <Link to={bicamProgramPath('fmr', 'projects')}>farm-to-market roads</Link>, <Link to={bicamProgramPath('hfep', 'projects')}>health facilities</Link>,{' '}
          <Link to={bicamProgramPath('nia', 'projects')}>irrigation</Link>) and the Browser’s annexes filter by them.
        </p>
        <div className="nep-table-wrap">
          <table className="nep-table">
            <thead><tr><th>Group</th><th>Label</th><th>When</th></tr></thead>
            <tbody>
              {MOVE_GROUPS.flatMap((g) => g.keys.map((k, i) => (
                <tr key={k}>
                  <td className="hgab-ex-sub">{i === 0 ? g.title : ''}</td>
                  <td>{MOVE_LABEL[k]}</td>
                  <td className="hgab-ex-sub">{MOVE_TITLE[k]}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="nep-section">
        <SectionHead eyebrow="Comparing" headline="Versions are compared, never added" />
        <ul>
          <li>The NEP, the House bill, the Senate’s version and the report are four versions of one budget. A column is one version’s amount; a change is one minus another.</li>
          <li>Our NEP data has no unprogrammed appropriations, so the NEP reads “—” there. The House bill’s ₱111,984,494,000 unprogrammed is the NEP’s, not a House addition; the report keeps it.</li>
          <li>Foreign-assisted lines are those under each agency’s “Foreign-Assisted Project(s)” heading and DPWH’s foreign-assisted projects, by the report’s own headings (<Link to={BICAM_FAP_ROOT}>Foreign-assisted</Link>).</li>
        </ul>
      </section>
      <HgabDetails>
        <p>
          Pipeline: <code>npm run build:bicam</code> (scripts/bicam/) builds the House and Senate side by side; the report’s
          amounts are in scripts/bicam/final-2027.json and its pages in scripts/bicam/report-pages-2027.json, from the scripts
          in scripts/bicam/report-2027/. Documented in docs/bicam-2027.md in the site’s repository.
        </p>
        <p>
          The team encoded the conference’s decisions as they came, then set every amount from the report when it came out;
          that history is on <Link to={`${BICAM_ROOT}/changes`}>every change</Link>. A first pass missed lines the report
          renamed and paired six Senate lines too loosely; a re-check fixed them. No department total changed.
        </p>
      </HgabDetails>
    </>
  );
}

function Data() {
  const files = [
    { path: 'bicam/2027/overview.json', what: 'Totals per version, the ceiling, every department and agency, the four project lists’ totals.' },
    { path: 'bicam/2027/manifest.json', what: 'The department files and their sizes.' },
    { path: 'bicam/2027/d/<department>.json', what: 'One department’s lines and projects with the NEP, House bill, Senate and bicam amounts, headings and PDF pages (DPWH’s is the largest).' },
    { path: 'bicam/2027/programs/<dpwh|fmr|hfep|nia>/projects.parquet', what: 'One project list, a row per project: the four amounts, the labels, region, office, program line and every version’s page (Parquet; the program pages query it).' },
    { path: 'bicam/2027/programs/<dpwh|fmr|hfep|nia>/summary.json', what: 'The same list added up: by label, region, program line and office.' },
    { path: 'bicam/2027/double-appropriations.json', what: 'The DPWH pairs funded twice, each line’s amount in the NEP, the House bill, the Senate’s version and the bicam report, with the report’s page and wording (.csv: a row per line).' },
  ];
  return (
    <>
      <section className="nep-section">
        <SectionHead eyebrow="API" headline="An open, read-only API" dek={<>No key needed; documented at <Link to="/docs#bicam">/docs</Link>, with an MCP server for AI tools.</>} />
        <div className="nep-table-wrap">
          <table className="nep-table">
            <thead><tr><th>Endpoint</th><th>What</th></tr></thead>
            <tbody>
              <tr><td><code>GET /api/v1/bicam/2027</code></td><td className="hgab-ex-sub">Totals per version, the ceiling, every department, the project lists.</td></tr>
              <tr><td><code>GET /api/v1/bicam/2027/departments/&#123;id&#125;</code></td><td className="hgab-ex-sub">A department’s lines and projects with all four amounts, changed or not, labels and PDF pages; filters and paging.</td></tr>
              <tr><td><code>GET /api/v1/bicam/2027/changes</code></td><td className="hgab-ex-sub">The team’s encoding history, newest first.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="nep-section">
        <SectionHead eyebrow="Static files" headline="The files behind the Browser" dek="JSON, every amount in pesos." />
        <div className="nep-table-wrap">
          <table className="nep-table">
            <thead><tr><th>File</th><th>What it holds</th></tr></thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.path}>
                  <td>{f.path.includes('<') ? <code>{f.path}</code> : <a href={dataUrl(f.path)} target="_blank" rel="noreferrer"><code>{f.path}</code></a>}</td>
                  <td className="hgab-ex-sub">{f.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="nep-section">
        <SectionHead eyebrow="CSV" headline="Download what you’re looking at" />
        <ul>
          <li>The <Link to={BICAM_ROOT}>Browser</Link>: each department and project list has a CSV of the rows it shows, with every version’s amount, whether the report changed it, and the labels.</li>
          <li>The four project lists (<Link to={bicamProgramPath('dpwh', 'projects')}>DPWH</Link>, <Link to={bicamProgramPath('fmr', 'projects')}>farm-to-market roads</Link>, <Link to={bicamProgramPath('hfep', 'projects')}>health facilities</Link>, <Link to={bicamProgramPath('nia', 'projects')}>irrigation</Link>): a CSV of the projects a filter shows.</li>
          <li><Link to={BICAM_FAP_ROOT}>Foreign-assisted</Link>: every line, as a CSV.</li>
        </ul>
      </section>
      <section className="nep-section">
        <SectionHead eyebrow="The documents" headline="The report’s PDFs" />
        <ul className="senate-refs bco-docs">
          {BICAM_DOCS.map((d) => (
            <li key={d.key}><a href={bicamDocUrl(d.key)} target="_blank" rel="noreferrer">{d.title}</a> <span>{d.pages.toLocaleString()} pages · SHA-256 <code title={d.sha256}>{d.sha256.slice(0, 12)}…</code></span></li>
          ))}
        </ul>
        <p className="nep-provenance">Check a figure against its page in the report before you publish it.</p>
      </section>
    </>
  );
}
