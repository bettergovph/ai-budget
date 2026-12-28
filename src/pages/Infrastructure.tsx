/**
 * /infrastructure: the Infrastructure section's hub (src/lib/infrastructure.ts). DPWH projects in the 2027 budget
 * first, with the newest stage's list as the main one to browse (Jason, 2026-12-01: "With highlighting Senate as the
 * main one to browse"; the bicam report's since 2026-12-27), the earlier stages' beside it; then the topics that span
 * the years.
 * No data is fetched: every number lives on the pages it links to.
 */
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { InfraHeader, InfraPageHead } from '../components/InfraBits';
import { DPWH_PROJECT_LINKS, INFRA_TOPICS } from '../lib/infrastructure-topics';
import { INFRA_TITLE } from '../lib/infrastructure';
import '../nep2027.css';
import '../infrastructure.css';

/** One line per topic, in the words of the topic's own page. */
const TOPIC_BLURB: Record<string, string> = {
  roads: 'Every DPWH road and bridge line in the enacted budgets and the 2027 House bill and bicam report, on a map by year, and ranked by type, region and contractor.',
  'multi-purpose': 'Multi-purpose buildings from the 2015 budget to 2027: by year, on a map of every line, per person, the 2027 stages side by side, and what the project documents say.',
  'flood-control': 'Flood control lines in the 2025 and 2026 budgets and 2027’s NEP, House bill and bicam report, side by side, with every line on the map.',
  schools: 'DepEd’s classroom shortages, the 2026 School Building Program, the 2027 LGU proposal, and what DPWH built at school facilities.',
};

export default function Infrastructure() {
  const [main, ...others] = DPWH_PROJECT_LINKS;
  const topics = INFRA_TOPICS.filter((t) => t.key !== 'dpwh');
  return (
    <>
      <InfraHeader crumb={INFRA_TITLE} />
      <InfraPageHead
        trail={[{ label: 'Overview' }]}
        title={INFRA_TITLE}
        dek="DPWH projects in each stage of the 2027 budget, and the roads, bridges, multi-purpose buildings, flood control and school facilities in the budgets over the years."
      />
      <main className="nep-main infra-main">
        <section className="infra-section" aria-labelledby="infra-dpwh">
          <h2 id="infra-dpwh" className="infra-h2">DPWH projects, 2027 budget</h2>
          <div className="infra-dpwh">
            <Link to={main.to} className="infra-card infra-card-main">
              <span className="infra-eyebrow">Start here · {main.label}</span>
              <span className="infra-card-title">{main.title ?? `Browse the DPWH projects in the ${main.label}`}</span>
              <span className="infra-card-note">{main.note}</span>
              <span className="infra-cta">Browse the projects <span aria-hidden="true">→</span></span>
            </Link>
            <div className="infra-dpwh-others">
              {others.map((l) => (
                <Link key={l.key} to={l.to} className="infra-card">
                  <span className="infra-eyebrow">{l.label}</span>
                  <span className="infra-card-note">{l.note}</span>
                  <span className="infra-more">Open the {l.label} list <span aria-hidden="true">→</span></span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="infra-section" aria-labelledby="infra-years">
          <h2 id="infra-years" className="infra-h2">Over the years</h2>
          <div className="infra-topics">
            {topics.map((t) => (
              <div key={t.key} className="infra-topic">
                <h3 className="infra-topic-title">
                  <Link to={t.items[0].to}>{t.label}</Link>
                </h3>
                <p className="infra-card-note">{TOPIC_BLURB[t.key]}</p>
                {t.items.length > 1 && (
                  <ul className="infra-topic-links">
                    {t.items.map((x) => (
                      <li key={x.key}><Link to={x.to}>{x.label}</Link></li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
