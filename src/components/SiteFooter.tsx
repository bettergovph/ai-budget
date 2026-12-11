import { Link, useLocation } from 'react-router-dom';
import { CLAUDE_MODELS, DISCLAIMER_PAGE, GPT_MODELS, REPO_URL, TERMS_PAGE } from '../lib/site-legal';

interface SiteFooterProps {
  source?: string;
}

export default function SiteFooter({ source }: SiteFooterProps = {}) {
  // Methodology lives here rather than in the navbar. Each half of the site
  // has its own methodology page; link the one for the section you are in.
  const { pathname } = useLocation();
  const methodologyTo = pathname.startsWith('/hgab')
    ? '/hgab/2027/methodology'
    : pathname.startsWith('/2027')
    ? '/2027/methodology'
    : '/methodology';

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <p className="sf-source">
          {source ?? 'SOURCE: GENERAL APPROPRIATIONS ACT · 40 GROUPS · FY 2020 – 2026'}
        </p>
        <p className="sf-disclaimer">
          <strong>AI-assisted analysis.</strong> The figures, breakdowns, and editorial commentary on
          this site were parsed, aggregated, and drafted by{' '}
          <a href="https://www.anthropic.com/claude" target="_blank" rel="noopener">
            Claude
          </a>{' '}
          ({CLAUDE_MODELS}) and {GPT_MODELS}, with human oversight. The dataset and its interpretations may contain errors, mis-classifications,
          or stale figures — always verify against the official GAA before citing.{' '}
          <Link to={DISCLAIMER_PAGE}>Read the full disclaimer</Link>.
        </p>
        <ul className="sf-links">
          <li>
            <span className="sf-links-label">Learn</span>
            <Link to="/learn">How to read the national budget — cycle, fine print, and tips</Link>
            <Link to="/glossary">Glossary — every budget term in plain language</Link>
          </li>
          <li>
            <span className="sf-links-label">Methodology</span>
            <Link to={methodologyTo}>Coverage, corrections, and data-quality notes</Link>
          </li>
          <li>
            <span className="sf-links-label">Disclaimer and terms</span>
            <Link to={DISCLAIMER_PAGE}>Disclaimer — an independent analysis, not an official record</Link>
            <Link to={TERMS_PAGE}>Terms of Service — licences, sharing, the API, privacy</Link>
          </li>
          <li>
            <span className="sf-links-label">Data source</span>
            <a
              href="https://www.dbm.gov.ph/index.php/budget"
              target="_blank"
              rel="noopener"
            >
              Department of Budget and Management ↗
            </a>
          </li>
          <li>
            <span className="sf-links-label">Full dataset</span>
            <a
              href="https://data.bettergov.ph"
              target="_blank"
              rel="noopener"
            >
              BetterGov’s Open Data Portal · data.bettergov.ph ↗
            </a>
          </li>
          <li>
            {/* Moved here from the top tabs (Jason, 2026-12-11: "The nav is too packed now"). */}
            <span className="sf-links-label">The 2026 budget</span>
            <a href="https://2026-budget.bettergov.ph" target="_blank" rel="noopener">
              The 2026 Budget Tracker · 2026-budget.bettergov.ph ↗
            </a>
          </li>
        </ul>
        <p className="sf-credit">
          Site by People’s Budget Coalition ×{' '}
          <a href="https://about.bettergov.ph" target="_blank" rel="noopener">BetterGov</a>
          {' · '}
          Source code{' '}
          <a href={REPO_URL} target="_blank" rel="noopener">
            github.com/bettergovph/ai-budget ↗
          </a>
        </p>
      </div>
    </footer>
  );
}
