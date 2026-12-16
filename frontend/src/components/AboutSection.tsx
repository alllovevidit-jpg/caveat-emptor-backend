import { BrandLogo, OwnerCrest } from "./BrandPrimitives";
import { ExternalLink } from "./Button";
import type { WorkspaceView } from "../types/market";

export interface NavTarget {
  workspace: WorkspaceView;
  anchor?: string;
}

const LOCAL_STORAGE_KEYS: ReadonlyArray<{ key: string; purpose: string }> = [
  { key: "marketmind.portfolio.v2", purpose: "Simulated paper holdings (units and average buy price)" },
  { key: "marketmind.portfolio.history.v2", purpose: "Simulated buy/sell trade log" },
  { key: "marketmind.journal.v1", purpose: "Personal research notes attached to paper trades" },
  { key: "marketmind.watchlist.v2", purpose: "Starred NIFTY 500 symbols" },
  { key: "marketmind.view.v2", purpose: "Board vs. List screener layout preference" },
  { key: "marketmind.custom.v1", purpose: "Custom on-demand tickers added via lookup" },
  { key: "marketmind.riskbudget.v1", purpose: "Position-sizing risk budget percentage" },
  { key: "marketmind.colorblind.v1", purpose: "Colour-blind safe palette toggle" },
  { key: "marketmind.theme.v1", purpose: "Dark or light terminal theme selection" },
  { key: "marketmind.sidebar.collapsed.v1", purpose: "Desktop navigation sidebar collapse state" },
];

const REGULATORY_NOTICE =
  "Caveat Emptor is not registered with SEBI as an investment adviser or research analyst. Nothing on this site is investment advice or a recommendation to buy or sell any security.";

function scrollToSection(anchor: string) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(anchor);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function AboutSection({
  lastRefreshIst,
  onNavigate,
}: {
  lastRefreshIst?: string | null;
  onNavigate?: (target: NavTarget) => void;
}) {
  const jump = (workspace: WorkspaceView, anchor: string) => {
    if (onNavigate) {
      onNavigate({ workspace, anchor });
    } else {
      scrollToSection(anchor);
    }
  };

  return (
    <div className="trust-workspace">
      <nav className="ui-tabs" aria-label="Trust and methodology sections" style={{ marginBottom: 4 }}>
        <button type="button" className="ui-tab" onClick={() => scrollToSection("about")}>
          About
        </button>
        <button type="button" className="ui-tab" onClick={() => scrollToSection("methodology")}>
          Methodology
        </button>
        <button type="button" className="ui-tab" onClick={() => scrollToSection("team")}>
          Team
        </button>
        <button type="button" className="ui-tab" onClick={() => scrollToSection("privacy")}>
          Privacy &amp; Terms
        </button>
      </nav>
      <section className="panel about-panel reveal" id="about" aria-labelledby="about-title">
        <div className="about-exec-head">
          <div>
            <span className="section-eyebrow">ABOUT CAVEAT EMPTOR</span>
            <h2 id="about-title">A research terminal engineered to show its work.</h2>
            <p className="about-lead">
              Caveat Emptor is an independent, free market-intelligence terminal for the Indian NIFTY 500. Every price, technical
              indicator, and historical backtest is stamped with its exact upstream source, session timestamp, and statistical caveats.
            </p>
          </div>
          <dl className="about-telemetry num" aria-label="Platform telemetry">
            <div>
              <dt>Universe</dt>
              <dd>500 Equities</dd>
            </div>
            <div>
              <dt>Sectors</dt>
              <dd>16 Normalized</dd>
            </div>
            <div>
              <dt>Archive</dt>
              <dd>250 Sessions</dd>
            </div>
            <div>
              <dt>Trackers</dt>
              <dd>Zero</dd>
            </div>
          </dl>
        </div>

        <div className="about-principles-grid" aria-label="Platform design principles">
            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="12" cy="12" r="9" />
              </svg>
              <h3>Honest by design</h3>
              <p>
                Reports out-of-sample backtest results net of simulated costs and states clearly when signals show no live edge.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h3>Source-aware data</h3>
              <p>
                Stamps every quote as Live, Near RT, Delayed, Last session, or Stale alongside its verified exchange timestamp.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 17l5-5 4 3 7-8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 7h4v4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h3>Plain-language signals</h3>
              <p>
                Translates RSI, moving averages, Bollinger %B, 30-day momentum, and 52-week range into clear technical labels.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
              </svg>
              <h3>Private by default</h3>
              <p>
                Stores your watchlist, paper portfolio, trade journal, and preferences strictly in this browser&apos;s storage.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M12 3l9 16H3L12 3z" strokeLinejoin="round" />
                <path d="M12 10v4M12 17h.01" strokeLinecap="round" />
              </svg>
              <h3>Not advice</h3>
              <p>
                Built for research and educational context only, never personalized recommendations or live order execution.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M14 4l-4 16" strokeLinecap="round" />
              </svg>
              <h3>Deterministic &amp; transparent</h3>
              <p>
                Source-attributed NSE end-of-day data, visible freshness states, and published indicator formulas with zero
                hidden black boxes.
              </p>
            </article>
          </div>

        <div className="about-sources-strip" aria-label="Data sources and refresh status">
          <span>
            Prices come from NSE&apos;s official end-of-day files and, when available, a delayed live feed. Data may be delayed or
            inaccurate.
          </span>
          <span className="num">Last data refresh: {lastRefreshIst ? `${lastRefreshIst} IST` : "Waiting for feed"}</span>
        </div>

        <nav className="about-link-row" aria-label="About section quick links">
          <button type="button" className="about-inline-link" onClick={() => jump("research", "data-methodology")}>
            Methodology
          </button>
          <a
            className="about-inline-link"
            href="#privacy"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("privacy");
            }}
          >
            Privacy
          </a>
          <a
            className="about-inline-link"
            href="mailto:alllovevidit@gmail.com?subject=Caveat%20Emptor%20Data%20Issue"
          >
            Report a data issue
          </a>
          <a
            className="about-inline-link"
            href="#team"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("team");
            }}
          >
            Contact
          </a>
        </nav>
      </section>

      <section className="panel team-panel team-showcase reveal" id="team" aria-labelledby="team-title">
        <div className="team-hero-band">
          <div className="team-hero-copy">
            <span className="section-eyebrow">THE TEAM · BUILT IN INDIA</span>
            <h2 id="team-title" className="team-hero-h2">
              The engineers behind <em>Caveat Emptor.</em>
            </h2>
            <p className="team-subhead">
              The independent team behind Caveat Emptor&apos;s data engine, research interface and product direction.
            </p>
          </div>
          <div className="team-stack-ledger num" aria-label="Core engineering stack">
            <div>
              <span>Core Engine</span>
              <strong>FastAPI + WebSocket</strong>
            </div>
            <div>
              <span>Universe</span>
              <strong>500 NSE Equities</strong>
            </div>
            <div>
              <span>Interface</span>
              <strong>React 19 + Canvas</strong>
            </div>
            <div>
              <span>Telemetry</span>
              <strong>Zero Trackers</strong>
            </div>
          </div>
        </div>

        <div className="team-grid team-dossier-grid">
          <article className="team-card team-dossier team-card-lead">
            <div className="team-dossier-kicker num">
              <span>01 · ARCHITECTURE &amp; SYSTEMS</span>
              <span className="team-pill team-pill-primary">Owner</span>
            </div>

            <div className="team-card-head">
              <OwnerCrest initials="VP" variant="primary" />
              <div className="team-identity">
                <h3 className="team-name">Vidit Pandey</h3>
                <p className="team-subtitle team-subtitle-primary">Lead Systems Architect &amp; Core Platform Engineer</p>
              </div>
            </div>

            <p className="team-bio">
              Vidit architected and engineered Caveat Emptor&apos;s end-to-end systems stack: the asynchronous FastAPI ingestion
              runtime, SQLite WAL state persistence, WebSocket sequence-numbered delta synchronization, and the monotonic
              quote-freshness state machine. He also built the HTML5 Canvas 2D OHLCV charting engine, squarified sector
              treemap, and Vercel Edge deployment pipeline.
            </p>

            <dl className="team-ownership">
              <div>
                <dt>Streaming &amp; State</dt>
                <dd>Async FastAPI, SQLite WAL persistence, WebSocket seq-sync &amp; circuit breakers</dd>
              </div>
              <div>
                <dt>Data &amp; Freshness</dt>
                <dd>NSE EOD bhavcopy pipeline, monotonic freshness FSM &amp; Yahoo Edge proxy</dd>
              </div>
              <div>
                <dt>Canvas &amp; Infra</dt>
                <dd>HTML5 Canvas 2D OHLCV/MACD engine, treemap renderer &amp; Vercel CI/CD</dd>
              </div>
            </dl>

            <div className="team-tags" aria-label="Vidit Pandey areas">
              <span className="team-tag">Systems Architecture</span>
              <span className="team-tag">Async Streaming &amp; WAL</span>
              <span className="team-tag">Canvas 2D Engine</span>
            </div>

            <div className="team-actions team-dossier-foot">
              <a className="btn btn-primary btn-md" href="mailto:alllovevidit@gmail.com">
                Email Vidit
              </a>
              <ExternalLink
                className="btn btn-secondary btn-md"
                href="https://www.linkedin.com/in/vidit-pandey-095194309/"
                aria-label="Vidit Pandey LinkedIn profile"
              >
                LinkedIn
              </ExternalLink>
              <ExternalLink
                className="btn btn-secondary btn-md"
                href="https://github.com/alllovevidit-jpg"
                aria-label="Vidit Pandey GitHub profile"
              >
                GitHub
              </ExternalLink>
            </div>
          </article>

          <article className="team-card team-dossier team-card-co">
            <div className="team-dossier-kicker num">
              <span>02 · ANALYTICS &amp; PRODUCT QA</span>
              <span className="team-pill team-pill-secondary">Co-owner</span>
            </div>

            <div className="team-card-head">
              <OwnerCrest initials="VT" variant="secondary" />
              <div className="team-identity">
                <h3 className="team-name">Vedant Shekhar Tripathi</h3>
                <p className="team-subtitle team-subtitle-secondary">Co-Architect · Quantitative Analytics, Risk &amp; QA</p>
              </div>
            </div>

            <p className="team-bio">
              Vedant co-architected Caveat Emptor&apos;s NIFTY 500 sector taxonomy, quantitative indicator verification, and
              walk-forward backtesting engine with Indian statutory cost modelling (STT, exchange fees, stamp duty, and SEBI
              charges). He also directs ATR-normalized position sizing, WCAG 2.1 AA accessibility compliance, and
              cross-viewport terminal QA.
            </p>

            <dl className="team-ownership">
              <div>
                <dt>Taxonomy &amp; Data</dt>
                <dd>NIFTY 500 GICS-aligned sector mapping, constituent validation &amp; EOD QA</dd>
              </div>
              <div>
                <dt>Quant &amp; Backtest</dt>
                <dd>Walk-forward next-open execution, NSE/STT cost model &amp; ATR risk sizing</dd>
              </div>
              <div>
                <dt>A11y &amp; Terminal QA</dt>
                <dd>WCAG 2.1 AA contrast audits, keyboard-only flows &amp; mobile viewport QA</dd>
              </div>
            </dl>

            <div className="team-tags" aria-label="Vedant Shekhar Tripathi areas">
              <span className="team-tag">Quantitative Validation</span>
              <span className="team-tag">Walk-Forward Risk</span>
              <span className="team-tag">WCAG AA &amp; QA</span>
            </div>

            <div className="team-actions team-dossier-foot">
              <a className="btn btn-primary btn-md" href="mailto:vedantshekhartripathi@gmail.com">
                Email Vedant
              </a>
              <ExternalLink
                className="btn btn-secondary btn-md"
                href="https://www.linkedin.com/in/vedant-shekhar-tripathi-b808b4358/"
                aria-label="Vedant Shekhar Tripathi LinkedIn profile"
              >
                LinkedIn
              </ExternalLink>
            </div>
          </article>
        </div>

        <aside className="team-founders-note" aria-label="Note from the founders">
          <p className="team-founders-quote">
            Crafted with conviction, precision, and care by the founders of Caveat Emptor &mdash;{" "}
            <strong>Vidit Pandey</strong> &amp; <strong>Vedant Shekhar Tripathi</strong>.
          </p>
          <p className="team-general-note">
            Prefer a single address for general feedback or data-integrity questions? Use &ldquo;Report a data issue&rdquo; above.
          </p>
        </aside>
      </section>

      <section className="panel privacy-panel reveal" id="privacy" aria-labelledby="privacy-title">
        <div className="privacy-header">
          <span className="section-eyebrow">PRIVACY &amp; TERMS</span>
          <h2 id="privacy-title">Privacy</h2>
          <p className="privacy-subhead">
            A plain record of what stays in your browser, what requests reach our servers, and which third-party hosts serve this app.
          </p>
        </div>

        <div className="privacy-grid">
          <article className="privacy-card">
            <h3>What stays on your device</h3>
            <p>
              Watchlists, paper holdings, trade logs, research notes, risk budgets, and UI preferences stay inside your browser&apos;s{" "}
              <code>localStorage</code> and are never uploaded to a user database.
            </p>
            <details className="privacy-details">
              <summary>Inspect all {LOCAL_STORAGE_KEYS.length} browser storage keys</summary>
              <ul className="privacy-key-list">
                {LOCAL_STORAGE_KEYS.map((item) => (
                  <li key={item.key}>
                    <code>{item.key}</code>
                    <span>{item.purpose}</span>
                  </li>
                ))}
              </ul>
            </details>
          </article>

          <article className="privacy-card">
            <h3>What our servers receive</h3>
            <p>
              Our hosting providers keep short-lived technical logs. These may include your IP address and the time of a request. Logs
              are available for up to 1 hour (Vercel) and up to 7 days (Render). We do not keep separate copies.
            </p>
          </article>

          <article className="privacy-card">
            <h3>What we do not do</h3>
            <p>
              Caveat Emptor uses zero <code>sessionStorage</code>, zero <code>IndexedDB</code>, zero cookies, zero ad-tech scripts, and
              zero third-party behavioral analytics trackers. No broker or demat credentials are ever collected.
            </p>
          </article>

          <article className="privacy-card">
            <h3>Third parties</h3>
            <p>
              The web interface is hosted on Vercel and the market API runs on Render (<code>market-mind-backend-aipk.onrender.com</code>).
              Prices come from NSE&apos;s official end-of-day files and, when available, a delayed live feed. Data may be delayed or
              inaccurate. The Inter UI font is self-hosted; <code>index.html</code> currently loads the <code>Sora</code> heading
              font stylesheet from Google Fonts (<code>fonts.googleapis.com</code> and <code>fonts.gstatic.com</code>).
            </p>
          </article>

          <article className="privacy-card">
            <h3>Your choices</h3>
            <p>
              Export a JSON backup or clear local portfolio data anytime inside Paper Portfolio, or clear site data in your browser
              settings. Blocking Google Fonts falls back cleanly to system geometric sans-serif headings.
            </p>
          </article>

          <article className="privacy-card">
            <h3>Contact for privacy questions</h3>
            <p>
              Write to{" "}
              <a className="link" href="mailto:alllovevidit@gmail.com">
                alllovevidit@gmail.com
              </a>{" "}
              or{" "}
              <a className="link" href="mailto:vedantshekhartripathi@gmail.com">
                vedantshekhartripathi@gmail.com
              </a>
              .
            </p>
          </article>
        </div>

        <div className="privacy-meta">
          <span className="num">Last updated: 14 Dec 2026</span>
          {/* [CONFIRM WITH A QUALIFIED PERSON: compliance wording under India's Digital Personal Data Protection Act, 2023] */}
        </div>

        <article className="terms-card" id="terms" aria-labelledby="terms-title">
          <h3 id="terms-title">Terms and disclaimer</h3>
          <p>{REGULATORY_NOTICE}</p>
          <p>
            Market feeds may lag, switch to delayed fallback sources, or become stale during upstream outages. Simulated backtests and
            paper portfolios do not guarantee future results; verify live prices directly with your broker or exchange before making
            decisions.
          </p>
        </article>
      </section>

      <section className="panel about-panel reveal" id="methodology" aria-labelledby="methodology-title">
        <span className="section-eyebrow">QUANTITATIVE METHODOLOGY</span>
        <h2 id="methodology-title" style={{ marginTop: 4 }}>Top Movers, Screener &amp; Freshness Formulas</h2>
        <p className="about-lead">
          Every ranking and technical label on Caveat Emptor is computed deterministically from verified price and volume series.
        </p>
        <ul className="muted small" style={{ margin: "10px 0 0", paddingLeft: 18, lineHeight: 1.7 }}>
          <li><strong>Momentum score:</strong> Session % change multiplied by 20-session volume ratio (fallback to session % when volume baseline is unavailable).</li>
          <li><strong>Volume anomaly:</strong> Latest session traded volume divided by trailing 20-day mean volume.</li>
          <li><strong>Relative strength:</strong> Constituent session % return minus the equal-weighted average % return of its display sector.</li>
          <li><strong>Freshness state machine:</strong> Live ticks (&le;5s), Near RT (&le;60s), Delayed (15m+ provider delay), Stale, Unknown (estimated timestamps), or Market Closed.</li>
        </ul>
      </section>
    </div>
  );
}

export function DisclaimerFooter({ onNavigate }: { onNavigate?: (target: NavTarget) => void }) {
  const handleNav = (event: React.MouseEvent<HTMLAnchorElement>, workspace: WorkspaceView, anchor?: string) => {
    if (!onNavigate) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate({ workspace, anchor });
  };

  return (
    <footer className="site-foot reveal" role="contentinfo" aria-label="Site navigation and risk disclaimer">
      <div className="disclaimer-card">
        <div className="foot-top">
          <div className="foot-brand">
            <BrandLogo size="footer" />
          </div>

          <div className="foot-columns">
            <div className="foot-col">
              <p className="foot-col-title">Product</p>
              <a href="#overview" onClick={(e) => handleNav(e, "overview")}>
                Overview
              </a>
              <a href="#market-board" onClick={(e) => handleNav(e, "screener", "market-board")}>
                Market
              </a>
              <a href="#signal-track-record" onClick={(e) => handleNav(e, "research", "signal-track-record")}>
                Evidence
              </a>
            </div>

            <div className="foot-col">
              <p className="foot-col-title">Company</p>
              <a href="#about" onClick={(e) => handleNav(e, "about", "about")}>
                About
              </a>
              <a href="#team" onClick={(e) => handleNav(e, "about", "team")}>
                Team
              </a>
              <a href="mailto:alllovevidit@gmail.com?subject=Caveat%20Emptor%20Feedback">Contact</a>
            </div>

            <div className="foot-col">
              <p className="foot-col-title">Legal</p>
              <a href="#privacy" onClick={(e) => handleNav(e, "about", "privacy")}>
                Privacy
              </a>
              <a href="#terms" onClick={(e) => handleNav(e, "about", "terms")}>
                Terms and disclaimer
              </a>
            </div>

            <div className="foot-col">
              <p className="foot-col-title">Directories</p>
              <a href="/stocks/">Stocks A to Z</a>
              <a href="/sectors/">Sectors</a>
            </div>
          </div>
        </div>

        <div className="foot-bottom">
          <p className="foot-disclaimer">{REGULATORY_NOTICE}</p>
          <div className="foot-legal-meta num">
            <span>Last updated 14 Dec 2026</span>
            <span>© 2026 Caveat Emptor</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
