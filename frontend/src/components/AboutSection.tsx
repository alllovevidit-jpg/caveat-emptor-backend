import { useState } from "react";
import { OwnerCrest } from "./BrandPrimitives";

type TeamTab = "all" | "owner" | "co-owner";

export function AboutSection() {
  const [teamTab, setTeamTab] = useState<TeamTab>("all");

  return (
    <section className="panel about-panel reveal" id="about" aria-labelledby="about-title">
      <div className="about-header">
        <div className="about-header-copy">
          <span className="section-eyebrow">ABOUT SIGNALDESK · TRUST &amp; GOVERNANCE</span>
          <h2 id="about-title">Institutional market visibility without noise or hidden tracking.</h2>
          <p className="about-subhead">
            SignalDesk brings real-time NIFTY 500 breadth, verifiable exchange provenance, and local risk analytics into one calm
            research terminal.
          </p>
        </div>
        <div className="about-pillars" aria-label="Platform principles">
          <span className="about-pillar">NIFTY 500 Coverage</span>
          <span className="about-pillar">Source-Stamped Quotes</span>
          <span className="about-pillar">Zero Tracking Cookies</span>
          <span className="about-pillar">Browser-Local Portfolio</span>
        </div>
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
            SignalDesk is an independent equity research workspace built for Indian retail investors tracking the NIFTY 500 and
            headline NSE indices. It pairs live market breadth with transparent multi-day technical context and simulated risk
            diagnostics.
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
            Prices stream from live NSE polling (or configured broker feeds) with Yahoo Finance as a ~15-minute delayed fallback.
            Every quote displays an explicit provenance badge (<code>Live</code>, <code>Near RT</code>, <code>Delayed</code>,{" "}
            <code>Last session</code>, or <code>Stale</code>) alongside its IST exchange timestamp.{" "}
            <a className="link" href="#data-methodology">
              Inspect Data &amp; Methodology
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
            Rule-based scores synthesize 14-day RSI, 20-day and 50-day SMAs, Bollinger %B, 30-day momentum, and 52-week range
            positioning.{" "}
            <a className="link" href="#signal-track-record">
              Review Historical Backtest Evidence
            </a>
            .
          </p>
          <p className="trust-caveat">
            Empirical caveat: these technical labels summarize recent price action and have not demonstrated a reliable trading edge
            in the current out-of-sample backtest.
          </p>
        </article>

        <article className="trust-card" id="privacy">
          <div className="trust-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
            </svg>
            <h3>Privacy &amp; zero-tracking architecture</h3>
          </div>
          <p>
            Paper portfolio holdings, trade journals, custom watchlists, risk budgets, and accessibility settings are stored locally
            in your browser&apos;s <code>localStorage</code> (<code>marketmind.*</code>)—nothing is uploaded to a user database or
            transmitted to any broker.
          </p>
          <p>
            SignalDesk uses zero advertising networks, zero cross-site tracking cookies, and zero behavioral analytics scripts.
            Outward requests strictly fetch public market prices, historical daily candles, backtest aggregates, and public
            financial headlines from the SignalDesk API. You can export or wipe all local state anytime inside Paper Portfolio.
          </p>
        </article>
      </div>

      <div className="limits-banner" role="note" aria-label="Regulatory limits and disclaimer">
        <div className="limits-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M12 3l9 16H3L12 3z" strokeLinejoin="round" />
            <path d="M12 10v4M12 17h.01" strokeLinecap="round" />
          </svg>
        </div>
        <div>
          <strong>Educational Research Scope Only:</strong> SignalDesk is not a SEBI-registered investment adviser, research
          analyst, or executing broker. Market feeds may lag or enter fallback states during upstream outages, and no real orders or
          demat credentials are ever handled here.
        </div>
      </div>

      <div className="leadership-shell" aria-labelledby="leadership-heading">
        <div className="leadership-head">
          <div>
            <span className="about-owners-heading" id="leadership-heading">
              Leadership &amp; Engineering
            </span>
            <p className="about-owners-sub">
              Independent team behind SignalDesk&apos;s market ingestion engine, research interface, and product stewardship.
            </p>
          </div>
          <div className="leadership-tabs" role="tablist" aria-label="Filter leadership profiles">
            <button
              type="button"
              role="tab"
              aria-selected={teamTab === "all"}
              className={`leadership-tab ${teamTab === "all" ? "leadership-tab-on" : ""}`}
              onClick={() => setTeamTab("all")}
            >
              Both Profiles (2)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={teamTab === "owner"}
              className={`leadership-tab ${teamTab === "owner" ? "leadership-tab-on" : ""}`}
              onClick={() => setTeamTab("owner")}
            >
              Owner · Vidit Pandey
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={teamTab === "co-owner"}
              className={`leadership-tab ${teamTab === "co-owner" ? "leadership-tab-on" : ""}`}
              onClick={() => setTeamTab("co-owner")}
            >
              Co-Owner · Vedant Tripathi
            </button>
          </div>
        </div>

        <div className={`about-owners-grid ${teamTab !== "all" ? "about-owners-grid-single" : ""}`} role="tabpanel">
          {(teamTab === "all" || teamTab === "owner") && (
            <article className="owner-card owner-card-lead">
              <div className="owner-top-row">
                <div className="owner-head">
                  <OwnerCrest initials="VP" variant="primary" />
                  <div className="owner-meta">
                    <div className="owner-title-line">
                      <strong className="owner-name">Vidit Pandey</strong>
                      <span className="owner-badge owner-badge-primary">Owner · Lead Architect</span>
                    </div>
                    <span className="owner-role">Lead Architect &amp; Systems Engineer</span>
                  </div>
                </div>
              </div>
              <p className="owner-bio">
                Led system architecture, FastAPI WebSocket market streaming, automated NSE/Yahoo ingestion, and core quantitative
                signal pipelines, while driving frontend terminal craftsmanship and deployment infrastructure.
              </p>
              <div className="owner-tags" aria-label="Owner focus areas">
                <span className="owner-tag">System Architecture</span>
                <span className="owner-tag">Live Feed Engine</span>
                <span className="owner-tag">Quant &amp; UI Lead</span>
              </div>
              <div className="owner-contact-row">
                <span className="owner-contact-label">Direct Email</span>
                <a className="owner-email" href="mailto:alllovevidit@gmail.com">
                  alllovevidit@gmail.com
                </a>
              </div>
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
            </article>
          )}

          {(teamTab === "all" || teamTab === "co-owner") && (
            <article className="owner-card owner-card-co">
              <div className="owner-top-row">
                <div className="owner-head">
                  <OwnerCrest initials="VT" variant="secondary" />
                  <div className="owner-meta">
                    <div className="owner-title-line">
                      <strong className="owner-name">Vedant Shekhar Tripathi</strong>
                      <span className="owner-badge owner-badge-secondary">Co-Owner</span>
                    </div>
                    <span className="owner-role owner-role-co">Co-Architect · Analytics, Risk &amp; Product</span>
                  </div>
                </div>
              </div>
              <p className="owner-bio">
                Co-architected the NIFTY 500 market data model, backtest validation logic, and paper-portfolio risk sizing
                workflows, while leading equity research accuracy, accessibility standards, and user feedback operations.
              </p>
              <div className="owner-tags" aria-label="Co-Owner focus areas">
                <span className="owner-tag">Market Data Model</span>
                <span className="owner-tag">Backtest &amp; Risk UX</span>
                <span className="owner-tag">QA &amp; Product Strategy</span>
              </div>
              <div className="owner-contact-row">
                <span className="owner-contact-label">Direct Email</span>
                <a className="owner-email" href="mailto:vedantshekhartripathi@gmail.com">
                  vedantshekhartripathi@gmail.com
                </a>
              </div>
              <div className="owner-links">
                <a
                  className="owner-link owner-link-secondary"
                  href="https://www.linkedin.com/in/vedant-shekhar-tripathi-b808b4358/"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="View Vedant Shekhar Tripathi's LinkedIn profile (opens in a new tab)"
                >
                  LinkedIn <span aria-hidden="true">↗</span>
                </a>
                <a
                  className="owner-link"
                  href="mailto:vedantshekhartripathi@gmail.com?subject=SignalDesk%20Feedback"
                >
                  Send Feedback <span aria-hidden="true">↗</span>
                </a>
              </div>
            </article>
          )}
        </div>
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
