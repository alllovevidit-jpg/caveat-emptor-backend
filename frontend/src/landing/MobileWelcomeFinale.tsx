import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TileGlyph } from "./TileGlyph";
import type { Glyph } from "./tileData";
import { DECK, FAQ, PROOF } from "./copy";
import { triggerHaptic } from "../lib/haptics";
import "./mobile-welcome-finale.css";

const ACCENTS = ["cyan", "gold", "violet", "emerald", "rose"] as const;
const INDICES_ROW = ["NIFTY 50", "BANK NIFTY", "SENSEX", "FIN NIFTY", "MIDCAP SELECT", "NIFTY IT", "INDIA VIX"];

/** Smooth desktop-parity count-up animation triggered once when scrolled into view. */
function CountUpNum({ target }: { target: number }) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setVal(target);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || started.current) return;
        started.current = true;
        const start = performance.now();
        const dur = target >= 100 ? 1150 : 750;
        const step = (now: number) => {
          const t = Math.min(1, (now - start) / dur);
          const eased = 1 - Math.pow(1 - t, 3);
          setVal(Math.round(target * eased));
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        io.disconnect();
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [target]);

  return <strong ref={ref}>{val}</strong>;
}

/**
 * Mobile-only Cinematic Welcome Finale (<= 900px).
 * Unifies BOTH instrument decks cleanly with zero repetition:
 *   - Tab 1: "Core Suite (04)" — Market Mood, Stock Scorecard, English Scanner, Smart Money
 *   - Tab 2: "Workspace (05)" — Breadth, Signals, Provenance, Portfolio, Movers
 * Followed by: Brushed Obsidian Numbers + Kinetic Index Marquee → FAQ → Finale Vault.
 */
export function MobileWelcomeFinale({
  onEnter,
}: {
  onEnter?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  const [deckMode, setDeckMode] = useState<"core" | "workspace">("core");
  const [openFaq, setOpenFaq] = useState<number>(0);

  return (
    <div className="mwf-root" aria-label="Caveat Emptor overview">
      {/* 1. Unified Interactive Instruments Hub (Core 04 + Workspace 05) */}
      <section className="mwf-sec" aria-label="Instruments showcase">
        <div className="mwf-head">
          <span className="mwf-kicker">The Complete Suite · 09 Instruments</span>
          <h2>
            One discipline. <em>Every angle.</em>
          </h2>
        </div>

        {/* Sleek Segmented Switcher combining both 4-card & 5-card decks */}
        <div className="mwf-seg" role="tablist" aria-label="Instrument collections">
          <button
            type="button"
            role="tab"
            aria-selected={deckMode === "core"}
            className={`mwf-seg-btn${deckMode === "core" ? " is-on" : ""}`}
            onClick={() => {
              triggerHaptic("select");
              setDeckMode("core");
            }}
          >
            Core Suite <b>04</b>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={deckMode === "workspace"}
            className={`mwf-seg-btn${deckMode === "workspace" ? " is-on" : ""}`}
            onClick={() => {
              triggerHaptic("select");
              setDeckMode("workspace");
            }}
          >
            Workspaces <b>05</b>
          </button>
        </div>

        {deckMode === "core" ? (
          <div className="mwf-carousel" role="region" aria-label="Core four instruments">
            {/* Core 1: Market Mood Index */}
            <article className="mwf-icard mwf-acc-rose">
              <div className="mwf-icard-top">
                <span className="mwf-icard-idx num">01 / 04</span>
                <span className="mwf-icard-tag">Market Mood</span>
              </div>
              <div className="mwf-core-vis">
                <svg viewBox="0 0 160 88" className="mwf-mini-arc" aria-hidden="true">
                  <path d="M 16 78 A 64 64 0 0 1 144 78" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="10" strokeLinecap="round" />
                  <path d="M 16 78 A 64 64 0 0 1 116 26" fill="none" stroke="#3ddc97" strokeWidth="9" strokeLinecap="round" />
                </svg>
                <div className="mwf-core-metric num">
                  <strong>67</strong>
                  <span>Greed</span>
                </div>
              </div>
              <h3>Read fear or greed in 2 seconds.</h3>
              <p>Transparent 4-pillar formula combining breadth, SMA trend, India VIX &amp; momentum.</p>
              <Link to="/desk" className="mwf-icard-cta" onClick={() => triggerHaptic("select")}>
                Open Mood Index <span>→</span>
              </Link>
            </article>

            {/* Core 2: Stock Scorecard */}
            <article className="mwf-icard mwf-acc-emerald">
              <div className="mwf-icard-top">
                <span className="mwf-icard-idx num">02 / 04</span>
                <span className="mwf-icard-tag">Scorecard</span>
              </div>
              <div className="mwf-core-row">
                <div className="mwf-score-ring num">
                  <strong>78</strong>
                  <small>Grade A</small>
                </div>
                <div className="mwf-score-bars">
                  <div><span>Momentum</span><i style={{ width: "82%" }} /></div>
                  <div><span>Trend</span><i style={{ width: "76%" }} /></div>
                  <div><span>Stability</span><i style={{ width: "70%" }} /></div>
                </div>
              </div>
              <h3>Every NIFTY 500 stock graded.</h3>
              <p>1-card technical setup, volatility regime &amp; historical risk profile — zero hype.</p>
              <Link to="/screener" className="mwf-icard-cta" onClick={() => triggerHaptic("select")}>
                Grade a stock <span>→</span>
              </Link>
            </article>

            {/* Core 3: Plain-English Scanner */}
            <article className="mwf-icard mwf-acc-gold">
              <div className="mwf-icard-top">
                <span className="mwf-icard-idx num">03 / 04</span>
                <span className="mwf-icard-tag">English Scan</span>
              </div>
              <div className="mwf-query-box">&ldquo;near 52w high above sma 50&rdquo;</div>
              <ul className="mwf-mini-rows num">
                <li><strong>ICICIBANK</strong><span className="pos">+1.8%</span></li>
                <li><strong>BAJFINANCE</strong><span className="pos">+2.4%</span></li>
                <li><strong>TRENT</strong><span className="pos">+1.2%</span></li>
              </ul>
              <h3>Plain English. Instant matches.</h3>
              <p>Removable filter chips with zero LLM latency across all 500 stocks.</p>
              <Link to="/screener" className="mwf-icard-cta" onClick={() => triggerHaptic("select")}>
                Launch Scanner <span>→</span>
              </Link>
            </article>

            {/* Core 4: Smart Money & Institutional Flow */}
            <article className="mwf-icard mwf-acc-cyan">
              <div className="mwf-icard-top">
                <span className="mwf-icard-idx num">04 / 04</span>
                <span className="mwf-icard-tag">Smart Money</span>
              </div>
              <div className="mwf-score-bars mwf-flow-bars num">
                <div><span>Banking</span><i className="up" style={{ width: "84%" }} /><b>+₹420 Cr</b></div>
                <div><span>Auto</span><i className="up" style={{ width: "62%" }} /><b>+₹210 Cr</b></div>
                <div><span>IT</span><i className="dn" style={{ width: "44%" }} /><b>−₹185 Cr</b></div>
              </div>
              <h3>Track heavy rupee volume.</h3>
              <p>Accumulation footprints, official FII/DII cash activity &amp; EOD F&amp;O open interest.</p>
              <Link to="/desk" className="mwf-icard-cta" onClick={() => triggerHaptic("select")}>
                View Flow <span>→</span>
              </Link>
            </article>
          </div>
        ) : (
          <div className="mwf-carousel" role="region" aria-label="Workspace five instruments">
            {DECK.cards.map((c, i) => {
              const accent = ACCENTS[i % ACCENTS.length];
              return (
                <article key={c.tag} className={`mwf-icard mwf-acc-${accent}`}>
                  <div className="mwf-icard-top">
                    <span className="mwf-icard-idx num">0{i + 1} / 05</span>
                    <span className="mwf-icard-tag">{c.tag}</span>
                  </div>

                  <div className="mwf-icard-orb" aria-hidden="true">
                    <TileGlyph kind={c.glyph as Glyph} />
                  </div>

                  <h3>{c.title}</h3>
                  <p>{c.blurb}</p>

                  <dl className="mwf-icard-facts">
                    {c.facts.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>

                  <Link
                    to={c.to}
                    className="mwf-icard-cta"
                    onClick={() => triggerHaptic("select")}
                  >
                    {c.cta} <span>→</span>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Brushed Obsidian Numbers Strip + Kinetic Index Marquee */}
      <section className="mwf-sec mwf-proof-sec" aria-label="In numbers">
        <div className="mwf-head">
          <span className="mwf-kicker">In Numbers</span>
          <h2>
            Built on <em>real receipts.</em>
          </h2>
        </div>

        <div className="mwf-num-grid num">
          {PROOF.items.map(([label, n]) => (
            <div key={label} className="mwf-num-tile">
              <CountUpNum target={n} />
              <span>{label}</span>
            </div>
          ))}
        </div>

        <div className="mwf-marquee" aria-hidden="true">
          <div className="mwf-marquee-track">
            {[...INDICES_ROW, ...INDICES_ROW].map((name, i) => (
              <span key={`${name}-${i}`} className="mwf-idx-pill">
                <i /> {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Tactile Interactive FAQ Accordion */}
      <section className="mwf-sec" aria-label="Questions answered">
        <div className="mwf-head">
          <span className="mwf-kicker">Straight Talk</span>
          <h2>
            Questions, <em>answered plainly.</em>
          </h2>
        </div>

        <div className="mwf-faq-list">
          {FAQ.items.map((item, i) => {
            const isOpen = openFaq === i;
            return (
              <div key={item.q} className={`mwf-qa${isOpen ? " is-open" : ""}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => {
                    triggerHaptic("light");
                    setOpenFaq(isOpen ? -1 : i);
                  }}
                >
                  <span className="mwf-qa-num num">0{i + 1}</span>
                  <span>{item.q}</span>
                  <i className="mwf-qa-toggle" aria-hidden="true">+</i>
                </button>
                {isOpen && <p>{item.a}</p>}
              </div>
            );
          })}
          <Link to="/research" className="mwf-faq-link" onClick={() => triggerHaptic("select")}>
            Read full research notes <span>→</span>
          </Link>
        </div>
      </section>

      {/* 4. Show-Stopping Finale Vault (Zero Tiny Ugly Phones!) */}
      <section className="mwf-finale" aria-label="Enter Caveat Emptor">
        <div className="mwf-vault">
          <span className="mwf-vault-chip">
            <i aria-hidden="true" /> NIFTY 500 · Free · Zero Trackers
          </span>
          <h2>
            Your desk <em>is ready.</em>
          </h2>
          <p>
            Market Mood, 24H Orbital Chronograph, Plain-English Scans, Smart Money &amp; Paper Risk —
            composed on one calm surface.
          </p>

          <div className="mwf-vault-stats num">
            <div>
              <strong>500</strong>
              <span>Stocks</span>
            </div>
            <div>
              <strong>₹0</strong>
              <span>Forever</span>
            </div>
            <div>
              <strong>0</strong>
              <span>Trackers</span>
            </div>
          </div>

          <div className="mwf-vault-actions">
            <Link
              to="/desk"
              className="mwf-btn-gold"
              onClick={(e) => {
                triggerHaptic("select");
                onEnter?.(e);
              }}
            >
              Enter to Desk <span>→</span>
            </Link>
            <a href="/pro/" className="mwf-btn-obs">
              <i aria-hidden="true" /> Claim Founding Access (₹0)
            </a>
          </div>

          <span className="mwf-sign">Built by Vidit &amp; Vedant</span>
        </div>
      </section>
    </div>
  );
}
