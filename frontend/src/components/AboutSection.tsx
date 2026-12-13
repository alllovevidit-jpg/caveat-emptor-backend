import { OwnerCrest } from "./BrandPrimitives";

export function AboutSection() {
  return (
    <section className="panel about-panel reveal" id="about" aria-labelledby="about-title">
      <div className="about-header">
        <span className="section-eyebrow">ABOUT SIGNALDESK · TRUST &amp; TRANSPARENCY</span>
        <h2 id="about-title">Built for clear, verifiable Indian market context.</h2>
      </div>

      <div className="about-grid">
        <article className="trust-card">
          <div className="trust-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M7 14l3-3 3 2.5 4-4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h3>What SignalDesk is</h3>
          </div>
          <p>
            SignalDesk is an independent equity research workspace covering the NIFTY 500 universe and major Indian indices. It pairs
            market breadth, rule-based technical indicators, and browser-local paper portfolio diagnostics with transparent quote
            provenance.
          </p>
        </article>

        <article className="trust-card">
          <div className="trust-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h3>Where the data comes from</h3>
          </div>
          <p>
            Quotes come from live NSE polling (or configured broker streaming) with Yahoo Finance as a delayed fallback (~15 min).
            Every quote displays a Source/Freshness badge (<code>Live</code>, <code>Near RT</code>, <code>Delayed</code>,{" "}
            <code>Last session</code>, or <code>Stale</code>) and its IST timestamp.{" "}
            <a className="link" href="#data-methodology">
              View Data &amp; Methodology
            </a>
            .
          </p>
        </article>

        <article className="trust-card">
          <div className="trust-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 17l5-5 4 3 7-8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M16 7h4v4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h3>How signals work</h3>
          </div>
          <p>
            Scores combine 14-day RSI, 20-day and 50-day moving averages, 30-day return, and 52-week range position into rule-based
            labels.{" "}
            <a className="link" href="#signal-track-record">
              Inspect the Signal Track Record
            </a>
            .
          </p>
          <p className="trust-caveat">
            Important caveat: these technical labels describe recent price action and have not shown a reliable trading edge in the
            current historical backtest.
          </p>
        </article>

        <article className="trust-card">
          <div className="trust-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 3l9 16H3L12 3z" strokeLinejoin="round" />
              <path d="M12 10v4M12 17h.01" strokeLinecap="round" />
            </svg>
            <h3>Limits and disclaimer</h3>
          </div>
          <p>
            SignalDesk is an educational research tool, not investment advice or a SEBI-registered advisor. Quotes may be delayed or
            stale during provider outages, and SignalDesk is not a broker—no real orders are ever placed.
          </p>
        </article>

        <article className="trust-card" id="privacy">
          <div className="trust-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
            </svg>
            <h3>Privacy</h3>
          </div>
          <p>
            Paper portfolio holdings, trade journal entries, watchlists, and display preferences stay strictly in your browser&apos;s
            local storage and are never sent to a broker.
          </p>
          <p className="muted small">[PRIVACY_DETAILS_HERE]</p>
        </article>

        <article className="trust-card">
          <div className="trust-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 19a7 7 0 0 1 14 0" strokeLinecap="round" />
            </svg>
            <h3>Who built it &amp; contact</h3>
          </div>
          <div className="owner-head">
            <OwnerCrest initials="VP" variant="primary" />
            <div className="owner-meta">
              <strong className="owner-name">Vidit Pandey</strong>
              <span className="owner-role">Owner · Lead Coder</span>
            </div>
          </div>
          <p>
            Contact: <a className="link" href="mailto:alllovevidit@gmail.com">alllovevidit@gmail.com</a>
          </p>
          <div className="owner-links">
            <a
              className="owner-link owner-link-primary"
              href="https://github.com/alllovevidit-jpg"
              target="_blank"
              rel="noreferrer"
              aria-label="View Vidit Pandey's GitHub profile (opens in a new tab)"
            >
              GitHub <span aria-hidden="true">↗</span>
            </a>
            <a
              className="owner-link"
              href="https://www.linkedin.com/in/vidit-pandey-095194309/"
              target="_blank"
              rel="noreferrer"
              aria-label="View Vidit Pandey's LinkedIn profile (opens in a new tab)"
            >
              LinkedIn <span aria-hidden="true">↗</span>
            </a>
            <a
              className="owner-link"
              href="https://github.com/alllovevidit-jpg/market-mind-backend/issues"
              target="_blank"
              rel="noreferrer"
            >
              Report a data issue <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="owner-head" style={{ marginTop: "16px" }}>
            <OwnerCrest initials="VT" />
            <div className="owner-meta">
              <strong className="owner-name">Vedant Shekhar Tripathi</strong>
              <span className="owner-role">Co-Owner</span>
            </div>
          </div>
          <p>
            Contact: <a className="link" href="mailto:vedantshekhartripathi@gmail.com">vedantshekhartripathi@gmail.com</a>
          </p>
          <div className="owner-links">
            <a
              className="owner-link"
              href="https://www.linkedin.com/in/vedant-shekhar-tripathi-b808b4358/"
              target="_blank"
              rel="noreferrer"
              aria-label="View Vedant Shekhar Tripathi's LinkedIn profile (opens in a new tab)"
            >
              LinkedIn <span aria-hidden="true">↗</span>
            </a>
          </div>
        </article>
      </div>
    </section>
  );
}

export function DisclaimerFooter() {
  return (
    <footer className="site-foot reveal" role="contentinfo" aria-label="Risk disclaimer">
      <div className="disclaimer-card">
        <div className="disclaimer-head">
          <span className="disclaimer-eyebrow">IMPORTANT DISCLAIMER · INVEST AT YOUR OWN RISK</span>
        </div>
        <p>
          SignalDesk is an independent market research and educational context dashboard—not a SEBI-registered investment advisor,
          research analyst, broker, or portfolio management service. All technical scores, moving-average/RSI readings, historical
          backtest metrics, and paper-portfolio calculations are strictly informational and merely describe market context; they do not
          constitute investment advice or a solicitation to buy or sell any security.
        </p>
        <p>
          Investments in the securities market are subject to market risks. Market feeds may be delayed, cached, or temporarily
          unavailable during provider outages. Past performance and simulated backtests do not guarantee future results. Every investor
          should verify live prices directly with their broker or exchange, conduct independent due diligence, and invest strictly at
          their own risk.
        </p>
        <div className="foot-meta">
          <nav className="foot-links" aria-label="Footer links">
            <a href="/stocks/">Stocks</a>
            <a href="/sectors/">Sectors</a>
            <a href="#data-methodology">Methodology</a>
            <a href="#privacy">Privacy</a>
            <a href="https://github.com/alllovevidit-jpg" target="_blank" rel="noreferrer">
              GitHub
            </a>
          </nav>
          <span className="muted small num">Last updated: 13 Dec 2026</span>
        </div>
      </div>
    </footer>
  );
}
