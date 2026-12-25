import { Link } from "react-router-dom";

/**
 * Mobile-native "Sticky Stacked Wallet Cards" (Apple Wallet / Revolut / Mercury pattern).
 * Uses zero-jank CSS `position: sticky` with staggered top offsets + GSAP scrub depth scale.
 * Desktop (>= 900px) hides this completely and keeps its original pinned scroll theater.
 */
export function MobileCardStack({ onEnter }: { onEnter?: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <section className="ld-stack-sec" aria-label="Caveat Emptor interactive feature deck">
      <div className="ld-stack-head">
        <span className="ld-eyebrow">Scroll to unfold</span>
        <h2>Four instruments.<br /><em>One calm surface.</em></h2>
      </div>

      <div className="ld-stack-wrap">
        {/* Card 1: Market Mood Index */}
        <article className="ld-scard ld-scard-1">
          <div className="ld-scard-top">
            <span className="ld-scard-num">01 / 04</span>
            <span className="ld-scard-pill">Market Mood</span>
          </div>
          <h3>Know if the tape is fearful or greedy — in 2 seconds.</h3>
          <div className="ld-scard-visual">
            <div className="ld-scard-gauge">
              <svg viewBox="0 0 200 108" aria-hidden="true">
                <defs>
                  <linearGradient id="mcs-arc" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#ef4444" />
                    <stop offset="35%" stopColor="#ff5d5d" />
                    <stop offset="55%" stopColor="#ffb84d" />
                    <stop offset="80%" stopColor="#3ddc97" />
                    <stop offset="100%" stopColor="#10b981" />
                  </linearGradient>
                </defs>
                <path d="M20 96 A80 80 0 0 1 180 96" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="12" strokeLinecap="round" />
                <path d="M20 96 A80 80 0 0 1 180 96" fill="none" stroke="url(#mcs-arc)" strokeWidth="10" strokeLinecap="round" />
                <line x1="100" y1="96" x2="132" y2="32" stroke="#f4f5f7" strokeWidth="2.6" strokeLinecap="round" />
                <circle cx="100" cy="96" r="5.5" fill="#0d1522" stroke="#f4f5f7" strokeWidth="2" />
              </svg>
              <div className="ld-scard-gval">
                <strong>64<small>/100</small></strong>
                <span>Greed</span>
              </div>
            </div>
            <div className="ld-scard-kpis">
              <div><small>Breadth</small><strong>62% ↑</strong></div>
              <div><small>Above SMA50</small><strong>58%</strong></div>
              <div><small>India VIX</small><strong>Calm</strong></div>
            </div>
          </div>
          <p>Transparent 4-pillar formula — never a black box.</p>
        </article>

        {/* Card 2: Stock Scorecard */}
        <article className="ld-scard ld-scard-2">
          <div className="ld-scard-top">
            <span className="ld-scard-num">02 / 04</span>
            <span className="ld-scard-pill ld-pill-cyan">Stock Scorecard</span>
          </div>
          <h3>Every NIFTY 500 stock graded in one glance.</h3>
          <div className="ld-scard-visual">
            <div className="ld-scard-score">
              <div className="ld-scard-ring">
                <svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true">
                  <circle cx="35" cy="35" r="29" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
                  <circle cx="35" cy="35" r="29" fill="none" stroke="#3ddc97" strokeWidth="6" strokeLinecap="round" strokeDasharray="182" strokeDashoffset="40" transform="rotate(-90 35 35)" />
                </svg>
                <span>78</span>
              </div>
              <div>
                <strong>RELIANCE · Grade A</strong>
                <small>Strong Setup · Moderate Risk</small>
                <small>Est. 1D 95% VaR: −1.72%</small>
              </div>
            </div>
            <div className="ld-scard-bars">
              <div><span>Momentum</span><i style={{ width: "82%" }} /></div>
              <div><span>Trend</span><i style={{ width: "78%" }} /></div>
              <div><span>52W &amp; RS</span><i style={{ width: "74%" }} /></div>
              <div><span>Risk Stability</span><i style={{ width: "70%" }} /></div>
            </div>
          </div>
          <p>Historical technical &amp; volatility profile — zero hype.</p>
        </article>

        {/* Card 3: Plain-English Scanner */}
        <article className="ld-scard ld-scard-3">
          <div className="ld-scard-top">
            <span className="ld-scard-num">03 / 04</span>
            <span className="ld-scard-pill ld-pill-gold">English Scanner</span>
          </div>
          <h3>Type plain English. Get matching setups in 1ms.</h3>
          <div className="ld-scard-visual">
            <div className="ld-scard-query">
              <span>⌕</span> &ldquo;near 52w high above sma 50&rdquo;
            </div>
            <ul className="ld-scard-rows">
              <li><div><strong>ICICIBANK</strong><small>−1.4% off high · RSI 64</small></div><span className="up">+1.8%</span></li>
              <li><div><strong>BAJFINANCE</strong><small>−2.1% off high · 1.7× vol</small></div><span className="up">+2.4%</span></li>
              <li><div><strong>TRENT</strong><small>−0.9% off high · SMA50 ↑</small></div><span className="up">+1.2%</span></li>
            </ul>
          </div>
          <p>Removable filter chips · zero LLM delay · ₹0 cost.</p>
        </article>

        {/* Card 4: Smart Money & Institutional Flow */}
        <article className="ld-scard ld-scard-4">
          <div className="ld-scard-top">
            <span className="ld-scard-num">04 / 04</span>
            <span className="ld-scard-pill ld-pill-up">Smart Money</span>
          </div>
          <h3>See where heavy rupee volume is stepping in.</h3>
          <div className="ld-scard-visual">
            <div className="ld-scard-bars">
              <div><span>Banking</span><i className="up" style={{ width: "80%" }} /><b>+₹420 Cr</b></div>
              <div><span>Auto</span><i className="up" style={{ width: "64%" }} /><b>+₹210 Cr</b></div>
              <div><span>IT Services</span><i className="dn" style={{ width: "44%" }} /><b>−₹185 Cr</b></div>
            </div>
            <div className="ld-scard-kpis">
              <div><small>FII / DII</small><strong>NSE EOD</strong></div>
              <div><small>F&amp;O PCR</small><strong>1.14</strong></div>
            </div>
          </div>
          <Link to="/desk" onClick={onEnter} className="ld-btn ld-scard-cta">
            Open the live desk
          </Link>
        </article>
      </div>
    </section>
  );
}
