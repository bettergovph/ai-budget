/**
 * `/senate/2027/provisions/<version>`: one Senate version's amendments to the bill's special and general provisions
 * (its Annex B), by department, each with the House bill page and line it amends and its page in the version's
 * Annex B. Text as published. Without a version the address opens the newest (useSenateVersion).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { SectionHead } from '../components/shared';
import { SenateError, SenateHeader, SenateHero, SenateLoading, SenateNotice, SenateReviewBanner, SenateVersionSwitch } from '../components/SenateBits';
import { pdfUrl } from '../lib/hgab';
import { titleCase } from '../lib/hgab-explorer';
import { pageMeta } from '../lib/seo';
import { loadSenateOverview, loadSenateProvisions, senateExplorerPath, senatePdfUrl, type SenateOverview, type SenateProvision } from '../lib/senate';
import { senateVersionPath, versionDate, type SenateVersionKey } from '../lib/senate-versions';
import { useSenateVersion } from '../lib/use-senate-version';
import '../nep2027.css';
import '../hgab-explorer.css';

/**
 * The version's Annex B document key: its overview's `version.documents` by role (versions.py), else the key the
 * pipeline gives every version's Annex B.
 */
function annexBKey(o: SenateOverview, v: SenateVersionKey): string {
  const docs = (o as SenateOverview & { version?: { documents?: Array<{ key: string; role: string }> } }).version?.documents;
  return docs?.find((d) => d.role === 'annex_b')?.key ?? `senate-${v}-annex-b`;
}

export default function SenateProvisions() {
  const { version, redirect } = useSenateVersion('provisions');
  const [s, setS] = useState<{ v: SenateVersionKey; items: SenateProvision[] | null; annexB: string; err: string | null } | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (redirect) return;
    document.title = pageMeta(senateVersionPath('provisions', version)).title;
    const v = version.key;
    let live = true;
    Promise.all([loadSenateProvisions(v), loadSenateOverview(v)])
      .then(([x, o]) => { if (live) setS({ v, items: x.amendments, annexB: annexBKey(o, v), err: null }); })
      .catch((e) => { if (live) setS({ v, items: null, annexB: '', err: String(e?.message || e) }); });
    return () => { live = false; };
  }, [version, redirect]);
  const cur = s?.v === version.key ? s : null;
  const d = cur?.items ?? null;
  const groups = useMemo(() => {
    const m = new Map<string, SenateProvision[]>();
    const needle = q.trim().toLowerCase();
    for (const p of d ?? []) {
      if (needle && !`${p.dept} ${p.agency} ${p.instruction} ${p.amended_text}`.toLowerCase().includes(needle)) continue;
      const k = p.part === 'general' ? 'General provisions' : p.dept ?? 'Other';
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(p);
    }
    return m;
  }, [d, q]);
  if (redirect) return <Navigate to={redirect} replace />;
  if (cur?.err) return <SenateError message={cur.err} />;
  if (!d || !cur) return <SenateLoading what="the amendments to the provisions" />;
  return (
    <>
      <SenateHeader crumb="Provisions" />
      <SenateHero
        compact
        crumb="Provisions"
        title={`${d.length} Senate amendments to the bill's provisions`}
        dek="The rules attached to the budget: the amounts written into special provisions, conditions on releasing funds, and reports agencies must file. Each amendment cites the House bill page and line it changes."
        note={<>Annex B of {version.name}, prepared {versionDate(version)}.</>}
      />
      <main className="nep-main hgab-ex-main">
        <SenateVersionSwitch section="provisions" version={version} />
        <SenateReviewBanner compact />
        <div className="hgab-ex-controls">
          <input className="text-input nep-filter" type="search" placeholder="Find a word, an agency or an amount…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the amendments" />
        </div>
        {[...groups.entries()].map(([dept, items]) => (
          <section className="nep-section" key={dept}>
            <SectionHead
              eyebrow={items[0].part === 'general' ? 'General provisions' : 'Special provisions'}
              headline={titleCase(dept.replace(/^[IVXL]+\.\s*/, ''))}
              right={items[0].dept_id ? <Link to={senateExplorerPath(items[0].dept_id)}>Its amounts, line by line →</Link> : undefined}
            />
            {items.map((p, i) => (
              <article className="senate-prov" key={i}>
                <h3>
                  {p.agency ? `${titleCase(p.agency.replace(/^[A-Z]{1,2}(\.\d+)?\.\s*/, ''))} · ` : ''}
                  {p.volume ? `Vol. ${p.volume}, ` : ''}page {p.hb_page ?? '—'}, {/^\d/.test(p.line_ref) ? `line ${p.line_ref}` : p.line_ref}
                </h3>
                <p>{p.instruction}</p>
                {p.amended_text && (
                  <details>
                    <summary>The provision as amended</summary>
                    <p className="senate-prov-text">{p.amended_text}</p>
                  </details>
                )}
                <p className="senate-refs">
                  {p.hb_doc && p.hb_pdf_page && <a href={pdfUrl(p.hb_doc, p.hb_pdf_page)} target="_blank" rel="noreferrer">House bill page {p.hb_page} →</a>}
                  <a href={senatePdfUrl(cur.annexB, p.senate_pdf_page)} target="_blank" rel="noreferrer">Senate {version.short.toLowerCase()}, Annex B page {p.senate_pdf_page} →</a>
                </p>
              </article>
            ))}
          </section>
        ))}
        {!groups.size && <p className="nep-empty">No amendment matches.</p>}
        <SenateNotice />
      </main>
      <SiteFooter />
    </>
  );
}
