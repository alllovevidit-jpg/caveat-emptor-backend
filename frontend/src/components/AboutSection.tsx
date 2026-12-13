import { OwnerCrest } from "./BrandPrimitives";

export function AboutSection() {
  return (
    <section className="panel about-panel" id="about" aria-labelledby="about-title" data-reveal="">
      <div className="about-copy">
        <span className="section-eyebrow">ABOUT SIGNALDESK · COLLABORATIVE STUDENT PROJECT</span>
        <h2 id="about-title">Built by students, for clear market context.</h2>
        <p>
          SignalDesk is created and maintained by <strong>Vidit Pandey</strong> (Owner &amp; Lead Coder) alongside{" "}
          <strong>Vedant Shekhar Tripathi</strong> (Co-Owner). As students who love coding, exploring financial data, and building
          practical tools, we designed SignalDesk to bring NIFTY 500 market breadth, rule-based indicators, and verifiable quote
          timestamps together—helping everyday investors read market context clearly without hype.
        </p>
        <div className="about-pillars" aria-label="Platform highlights">
          <span className="about-pillar">NIFTY 500 Universe</span>
          <span className="about-pillar">Verified IST Timestamps</span>
          <span className="about-pillar">Honest Signal Backtest</span>
        </div>
      </div>

      <div className="about-owners">
        <div className="about-owners-header">
          <span className="about-owners-heading">Collaborative Owners</span>
          <span className="about-owners-sub">Student Builders · India</span>
        </div>
        <div className="about-owners-grid">
          <article className="owner-card owner-card-lead">
            <div className="owner-head">
              <OwnerCrest initials="VP" variant="primary" />
              <div className="owner-meta">
                <strong className="owner-name">Vidit Pandey</strong>
                <span className="owner-role">Owner · Lead Coder</span>
              </div>
            </div>
            <p className="owner-bio">
              Primary owner and lead coder behind SignalDesk—built the live market feed pipeline, technical analytics, and interface
              as a student passionate about coding useful, transparent tools.
            </p>
            <div className="owner-links">
              <a
                className="owner-link owner-link-primary"
                href="https://www.linkedin.com/in/vidit-pandey-095194309/"
                target="_blank"
                rel="noreferrer"
                aria-label="View Vidit Pandey's LinkedIn profile (opens in a new tab)"
              >
                LinkedIn <span aria-hidden="true">↗</span>
              </a>
              <a
                className="owner-link"
                href="https://github.com/alllovevidit-jpg"
                target="_blank"
                rel="noreferrer"
                aria-label="View Vidit Pandey's GitHub profile (opens in a new tab)"
              >
                GitHub <span aria-hidden="true">↗</span>
              </a>
            </div>
          </article>

          <article className="owner-card">
            <div className="owner-head">
              <OwnerCrest initials="VT" variant="secondary" />
              <div className="owner-meta">
                <strong className="owner-name">Vedant Shekhar Tripathi</strong>
                <span className="owner-role">Co-Owner · Product &amp; Support</span>
              </div>
            </div>
            <p className="owner-bio">
              Co-owner of SignalDesk—helped shape the retail investor perspective, product direction, and steady collaboration that
              turned this student idea into a helpful market workspace.
            </p>
            <div className="owner-links">
              <span className="owner-badge">Collaborative Co-Owner</span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

export function DisclaimerFooter() {
  return (
    <footer className="site-foot" role="contentinfo" aria-label="Risk disclaimer" data-reveal="">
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
      </div>
    </footer>
  );
}
