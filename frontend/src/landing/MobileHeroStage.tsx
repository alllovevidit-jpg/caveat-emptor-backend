import { Link } from "react-router-dom";
import { Skydiver } from "./Skydiver";
import { CatDialogue } from "./CatDialogue";
import { TileGlyph } from "./TileGlyph";
import { triggerHaptic } from "../lib/haptics";
import "./mobile-hero-stage.css";

const TICKER = [
  { name: "NIFTY 50", tag: "Index" },
  { name: "BANK NIFTY", tag: "Index" },
  { name: "SENSEX", tag: "Index" },
  { name: "INDIA VIX", tag: "Vol" },
  { name: "FIN NIFTY", tag: "Index" },
  { name: "MIDCAP SELECT", tag: "Index" },
  { name: "NIFTY IT", tag: "Sector" },
];

/**
 * Mobile-only Cinematic First Impression Hero (<= 900px).
 * Replaces the blank/sparse mobile sky with a luminous Orbital Watchmaker Stage:
 *   - Kinetic index ribbon below the header
 *   - Dual counter-rotating orbital hairline rings around the mascot
 *   - 4 glowing floating instrument satellites (no overlap, pure depth)
 *   - Borderless starlit CatDialogue whisper floating directly in the nebula
 *   - Crisp editorial typography, brushed-gold Enter to Desk CTA & 3-tile stat trio
 * Desktop (>= 901px): display: none (desktop keeps its exact original hero untouched!).
 */
export function MobileHeroStage({
  onEnter,
}: {
  onEnter?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  const scrollToPlay = () => {
    triggerHaptic("select");
    const el = document.querySelector(".mwx-wrap");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section className="mhs-hero" aria-label="Caveat Emptor welcome">
      {/* Subtle ambient cosmic aurora + micro-dot watchmaker canvas */}
      <div className="mhs-bg" aria-hidden="true" />

      {/* 1. Kinetic Top Ticker Ribbon */}
      <div className="mhs-ribbon" aria-hidden="true">
        <div className="mhs-ribbon-track">
          {[...TICKER, ...TICKER].map((t, i) => (
            <span key={`${t.name}-${i}`} className="mhs-ribbon-item">
              <i /> {t.name} <b>{t.tag}</b>
            </span>
          ))}
        </div>
      </div>

      {/* 2. Luxury Dual-Orbit Eclipse Stage with Mascot, Blended Whisper & 4 Satellites */}
      <div className="mhs-stage">
        <div className="mhs-halo" aria-hidden="true" />
        <div className="mhs-eclipse" aria-hidden="true" />
        <div className="mhs-saturn mhs-saturn-gold" aria-hidden="true">
          <span className="mhs-glint" />
        </div>
        <div className="mhs-saturn mhs-saturn-cyan" aria-hidden="true">
          <span className="mhs-glint mhs-glint-cyan" />
        </div>
        <div className="mhs-motes" aria-hidden="true">
          <i className="mhs-m1" /><i className="mhs-m2" /><i className="mhs-m3" />
          <i className="mhs-m4" /><i className="mhs-m5" /><i className="mhs-m6" />
        </div>
        <div className="mhs-ring mhs-ring-outer" aria-hidden="true" />

        {/* 4 Balanced Floating Instrument Satellites */}
        <div className="mhs-sat mhs-sat-tl" aria-hidden="true">
          <span className="mhs-sat-lbl">NIFTY 50</span>
          <div className="mhs-sat-glyph"><TileGlyph kind="cross" /></div>
        </div>
        <div className="mhs-sat mhs-sat-tr" aria-hidden="true">
          <span className="mhs-sat-lbl">RSI 14</span>
          <div className="mhs-sat-glyph"><TileGlyph kind="gauge" /></div>
        </div>
        <div className="mhs-sat mhs-sat-bl" aria-hidden="true">
          <span className="mhs-sat-lbl">MACD</span>
          <div className="mhs-sat-glyph"><TileGlyph kind="hist" /></div>
        </div>
        <div className="mhs-sat mhs-sat-br" aria-hidden="true">
          <span className="mhs-sat-lbl">BREADTH</span>
          <div className="mhs-sat-glyph"><TileGlyph kind="ring" /></div>
        </div>

        {/* Borderless Starlit Whisper Floating Directly in the Sky */}
        <div className="mhs-whisper">
          <CatDialogue />
        </div>

        {/* Luminous Circular Obsidian-Gold Portal housing our AM mascot seamlessly inside the nebula */}
        <div className="mhs-portal">
          <div className="mhs-portal-sky" aria-hidden="true" />
          <div className="mhs-actor">
            <Skydiver className="mhs-skydiver" />
          </div>
        </div>

        {/* Static horizontal front clip so the spinning rings truly wrap IN FRONT of the cat's waist */}
        <div className="mhs-front-clip" aria-hidden="true">
          <div className="mhs-saturn mhs-saturn-gold">
            <span className="mhs-glint" />
          </div>
          <div className="mhs-saturn mhs-saturn-cyan">
            <span className="mhs-glint mhs-glint-cyan" />
          </div>
        </div>
        <div className="mhs-ground-mist" aria-hidden="true" />
      </div>

      {/* 3. Crisp Editorial Headline, CTAs & Watchmaker Stat Trio */}
      <div className="mhs-copy">
        <span className="mhs-chip">
          <i aria-hidden="true" /> Caveat emptor · Let the buyer beware
        </span>
        <h1>
          The market, <em>with its receipts.</em>
        </h1>
        <p>
          NIFTY 500 breadth, rule-based signals &amp; paper risk — composed on one calm surface with
          provenance on every number.
        </p>

        <div className="mhs-actions">
          <Link
            to="/desk"
            className="mhs-btn-gold"
            onClick={(e) => {
              triggerHaptic("select");
              onEnter?.(e);
            }}
          >
            Enter to Desk <span>→</span>
          </Link>
          <button type="button" className="mhs-btn-obs" onClick={scrollToPlay}>
            <i aria-hidden="true" /> Try it live <span>↓</span>
          </button>
        </div>

        <div className="mhs-stats num" aria-label="Key figures">
          <div>
            <strong>500</strong>
            <span>NIFTY Stocks</span>
          </div>
          <div>
            <strong>1Y</strong>
            <span>OHLCV + Signals</span>
          </div>
          <div>
            <strong>0</strong>
            <span>Trackers · Free</span>
          </div>
        </div>
      </div>
    </section>
  );
}
