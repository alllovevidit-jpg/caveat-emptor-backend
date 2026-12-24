import { BrandLogo } from "./BrandPrimitives";
import { lazy, Suspense } from "react";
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
  { key: "cx.lastVisit", purpose: "When you last opened the desk, used only to greet you on your next visit" },
];

const REGULATORY_NOTICE =
  "Caveat Emptor is not registered with SEBI as an investment adviser or research analyst. Nothing on this site is investment advice or a recommendation to buy or sell any security.";

function scrollToSection(anchor: string) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(anchor);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

const FoundersStage = lazy(() => import("../landing/FoundersStage"));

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
            <h2 id="about-title">A research desk that <em>shows its work.</em></h2>
            <p className="about-lead">
              Caveat Emptor is an independent, free research desk for India's NIFTY 500. Every price, indicator and backtest arrives with its exact source, its session timestamp and its statistical caveats, because a number without its provenance is only an opinion.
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
                Backtests are reported out-of-sample and net of simulated costs, and we say so plainly when a signal shows no live edge.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h3>Every quote, sourced</h3>
              <p>
                Each quote is marked Live, Near RT, Delayed, Last session or Stale, beside its verified exchange timestamp.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 17l5-5 4 3 7-8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 7h4v4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h3>Signals in plain language</h3>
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
                Your watchlist, paper portfolio, trade journal and preferences live only in this browser&apos;s storage.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M12 3l9 16H3L12 3z" strokeLinejoin="round" />
                <path d="M12 10v4M12 17h.01" strokeLinecap="round" />
              </svg>
              <h3>Research, never advice</h3>
              <p>
                Made for research and education only: never personalised recommendations, never live order execution.
              </p>
            </article>

            <article className="principle-card">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M14 4l-4 16" strokeLinecap="round" />
              </svg>
              <h3>Transparent by construction</h3>
              <p>
                Source-attributed NSE end-of-day data, visible freshness states and published indicator formulas. No black boxes.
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

      <Suspense fallback={<div className="fs-fallback" aria-hidden="true" />}>
        <FoundersStage />
      </Suspense>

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
              Caveat Emptor uses zero <code>IndexedDB</code>, zero cookies, zero ad-tech scripts and zero third-party behavioural analytics trackers. The welcome page keeps two short-lived flags in <code>sessionStorage</code> (whether you have seen the intro this session, and a page-transition marker) that disappear when the tab closes. No broker or demat credentials are ever collected.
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
          <li><strong>Momentum score (0–100):</strong> Risk-adjusted composite combining 6M &amp; 30D returns divided by annualized volatility, 52-week high proximity, SMA20/50 trend alignment, RSI/MACD health, and volume-confirmed session impulse.</li>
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
              <p className="foot-col-title">Resources</p>
              <a href="/tools/position-size-calculator/">ATR Calculator</a>
              <a href="/tools/stt-calculator/">STT Calculator</a>
              <a href="/lists/">Market Lists</a>
              <a href="/recaps/">Daily Recaps</a>
              <a href="/guides/">Guides</a>
              <a href="/pro/">Founding Access</a>
              <a href="/tools/embed/">Embed Badge</a>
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
