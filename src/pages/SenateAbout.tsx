/**
 * `/senate/2027/sources` and `/senate/2027/methodology`: every Senate version's documents, and how the section reads
 * them and matches them to the House bill. The full write-up is docs/senate-cr-2027.md.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { SenateHeader, SenateHero, SenateNotice } from '../components/SenateBits';
import { HgabDetails } from '../components/HgabBits';
import { HGAB_ROOT } from '../lib/hgab';
import { pageMeta } from '../lib/seo';
import { SENATE_DOC, SENATE_ROOT, loadSenateOverview, senatePdfUrl, type SenateOverview } from '../lib/senate';
import { SENATE_VERSIONS, senateVersionPath, versionDate } from '../lib/senate-versions';
import '../nep2027.css';
import '../hgab-explorer.css';

export default function SenateAbout({ which }: { which: 'sources' | 'methodology' }) {
  // Every version's overview: its documents, newest first.
  const [os, setOs] = useState<SenateOverview[]>([]);
  useEffect(() => {
    document.title = pageMeta(`${SENATE_ROOT}/${which}`).title;
    Promise.all(SENATE_VERSIONS.map((v) => loadSenateOverview(v.key).catch(() => null)))
      .then((xs) => setOs(xs.filter((x): x is SenateOverview => !!x).reverse()));
  }, [which]);
  const title = which === 'sources' ? 'Sources' : 'Methodology';
  return (
    <>
      <SenateHeader crumb={title} />
      <SenateHero compact crumb={title} title={which === 'sources' ? 'Where the Senate figures come from' : "How we read the Senate's versions"} dek={SENATE_DOC.plain} />
      <main className="nep-main hgab-ex-main">
        {which === 'sources' ? (
          <>
            {os.map((o) => {
              const v = SENATE_VERSIONS.find((x) => x.key === (o.version?.key ?? 'cr'))!;
              return (
                <section className="nep-section" key={v.key}>
                  <SectionHead eyebrow={`${v.label} · ${versionDate(v)}`} headline={o.report.title}
                    dek={<>{o.report.committee}; prepared {o.report.prepared}. Its dataset, with these files' SHA-256 and the checks: <Link to={senateVersionPath('data', v)}>Download data →</Link></>} />
                  <div className="nep-table-wrap">
                    <table className="nep-table">
                      <thead><tr><th>Document</th><th>File as received</th><th>What it holds</th><th>SHA-256</th></tr></thead>
                      <tbody>
                        {o.documents.map((d) => (
                          <tr key={d.key}>
                            <td><a href={senatePdfUrl(d.key)} target="_blank" rel="noreferrer">{d.title}</a></td>
                            <td className="hgab-ex-sub">{d.file}</td>
                            <td className="hgab-ex-sub">{ABOUT_DOC[d.key.replace(/^senate-[a-z0-9]+-/, '')]?.(v.key) ?? ''}</td>
                            <td><code title={d.sha256}>{d.sha256.slice(0, 12)}…</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
            <p className="nep-provenance">
              Each version's PDFs are published as received (byte for byte: compare the SHA-256). The House bill and NEP documents are
              on the <Link to={`${HGAB_ROOT}/sources`}>House bill section's Sources page</Link>.
            </p>
          </>
        ) : (
          <>
            <section className="nep-section">
              <SectionHead eyebrow="Reading" headline="Read from the PDFs' text, checked against their own totals" />
              <p>
                Each Senate version (the committee report, then the version amended on second reading) is published as PDFs
                with a text layer, so every figure is read from the text with its position on the page: no scanning and no
                AI reading the numbers. Each version states the whole Senate version against the House bill, so each is read
                and matched on its own, the same way, and kept: the tables show them side by side. Every row's House bill
                amount, increase, decrease, net change and Senate amount are checked to add up, and every program and
                department to the version's printed totals. They do, to the peso, except where the PDF itself prints a row
                that does not add up (or rounds a thousand differently); those are listed in each version's checks.
              </p>
            </section>
            <section className="nep-section">
              <SectionHead eyebrow="Matching" headline="Each Senate change, tied to the House bill line it amends" />
              <ul>
                <li>
                  <strong>Line-by-line amendments (Annex A)</strong> cite the House bill volume, page and line they change.
                  A row is matched to the House bill line printed there only when that line carries the same House bill
                  amount. A changed line keeps the Senate's amount; a line the Senate doesn't mention keeps the House bill's,
                  and reads Untouched when no version mentions it.
                </li>
                <li>
                  <strong>DPWH projects (Annex A-4 in the committee report, A-5 on second reading)</strong> print the House bill's
                  project name and amount beside the Senate's revised name, so a renamed project stays linked to its House bill
                  version. In the committee report all 8,713 rows match a House bill project (8,682 by exact name and amount);
                  on second reading 8,895 of 9,984 do, and the other 1,089 are projects the Senate inserts (no House bill
                  amount). A House bill project no annex prints is untouched: at its House bill amount.
                </li>
                <li>
                  <strong>Farm-to-market roads and irrigation (Annex A-1; NIA's A-3, then A-4)</strong> are matched by name and House bill
                  amount; every House bill project is found. When the report removes a road and inserts it back with a corrected
                  name or new coordinates, the two are linked if they name the same municipality and the same site.
                </li>
                <li>
                  <strong>Health facilities (Annex A-2, then A-3)</strong> lists the Senate's changes by facility; each is added to the
                  House bill row for the same facility and kind of budget, or listed as a facility the House bill doesn't fund.
                </li>
                <li>
                  <strong>Between versions</strong>, a House bill project is the same project by its House bill id; a project the
                  Senate inserts, by its name, region and office (the health facilities' "SHC" and "Super Health Center" read
                  alike). Each list then says what the newest version did against the one before: put back, newly removed,
                  raised, reduced, a new Senate project, or an insertion dropped.
                </li>
              </ul>
            </section>
            <HgabDetails>
              <p>
                Pipeline: <code>npm run build:senate</code> (scripts/senate-cr/; the versions are in versions.py), documented in docs/senate-cr-2027.md in
                the site's repository. Outputs are rebuilt from the PDFs; nothing is entered by hand.
              </p>
              <p>
                Known issues in the source: a few rows print no Senate amount or print it on the line above; the
                farm-to-market roads annex's regional totals count gross movements while its rows print net changes. In our
                House bill data, one DPWH row (a multi-purpose building in Taysan, Batangas) holds two printed lines; the
                report's two rows are matched to it together.
              </p>
            </HgabDetails>
          </>
        )}
        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}

/** What each document holds, by its key without the version (`annex-a4`); the annexes were renumbered on second reading. */
const ABOUT_DOC: Record<string, (v: string) => string> = {
  'general-summary': () => 'House bill vs the Senate by department, agency and fund, in thousand pesos.',
  'annex-a': () => 'Every line amended in Vol. I-A and I-B, citing the House bill page and line.',
  'annex-a1': () => 'Farm-to-market roads: House bill description, Senate description, amounts.',
  'annex-a2': (v) => (v === 'cr' ? "The committee's changes to the Health Facilities Enhancement Program, by facility." : ''),
  'annex-a2a': () => 'DepEd non-implementing-unit secondary schools whose operating budget the Senate raises.',
  'annex-a2b': () => 'DepEd School Building Program: each school building the Senate funds, by region, province and district.',
  'annex-a2c': () => 'DepEd Last Mile Schools Program: each school building, as the School Building Program.',
  'annex-a3': (v) => (v === 'cr' ? 'National Irrigation Administration projects, as for farm-to-market roads.' : "The Senate's changes to the Health Facilities Enhancement Program, by facility."),
  'annex-a4': (v) => (v === 'cr' ? 'DPWH programs and projects (House bill Vol. I-C) changed or renamed.' : 'National Irrigation Administration projects, as for farm-to-market roads.'),
  'annex-a5': (v) => (v === 'cr' ? 'The Tourism Infrastructure and Enterprise Zone Authority and Tourism Promotions Board, inserted.'
    : 'The whole DPWH budget (House bill Vol. I-C): support lines, then every project changed, renamed or inserted.'),
  'annex-a6': () => 'The National Tobacco Administration, inserted under budgetary support to government corporations.',
  'annex-a7': () => 'The Tourism Infrastructure and Enterprise Zone Authority and Tourism Promotions Board, inserted.',
  'annex-b': () => 'Amendments to the special and general provisions.',
};
