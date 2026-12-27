import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Skydiver } from "../landing/Skydiver";
import { TileGlyph } from "../landing/TileGlyph";
import type { Glyph } from "../landing/tileData";
import { dirClass, dirOf, fmtDirPct, fmtINR, fmtNum } from "../lib/format";
import { triggerHaptic } from "../lib/haptics";
import { useMarketClock } from "../lib/marketClock";
import type { Quote } from "../types/market";

export type MobileLens = "pulse" | "flow" | "signals" | "breadth" | "macro";

const QUICK: { to: string; label: string; sub: string; glyph: Glyph }[] = [
  { to: "/heatmap", label: "Breadth", sub: "Heatmap and sectors", glyph: "ring" },
  { to: "/screener", label: "Signals", sub: "Rule-based screener", glyph: "gauge" },
  { to: "/markets", label: "Provenance", sub: "Source and timestamp", glyph: "stamp" },
  { to: "/top-movers", label: "Movers", sub: "What moved, and why", glyph: "hist" },
  { to: "/portfolio", label: "Portfolio", sub: "Paper risk sizing", glyph: "check" },
];

/** "earlier today", "yesterday", "5 days ago": read from this browser only, never sent anywhere. */
function useLastVisit(): string | null {
  const [label] = useState<string | null>(() => {
    try {
      const t = Number(localStorage.getItem("cx.lastVisit"));
      if (!t) return null;
      const days = Math.floor((Date.now() - t) / 86_400_000);
      return days < 1 ? "earlier today" : days === 1 ? "yesterday" : `${days} days ago`;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    try { localStorage.setItem("cx.lastVisit", String(Date.now())); } catch { /* storage blocked */ }
  }, []);
  return label;
}

/** Compact inline SVG sparkline for the mobile Bento Nifty 50 tile. */
function MiniSpark({ hist, positive }: { hist: [number, number][]; positive: boolean }) {
  if (!hist || hist.length < 2) {
    return <span className="ce-bento-spark-empty">—</span>;
  }
  const vals = hist.map((p) => p[1]);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(0.001, max - min);
  const W = 120;
  const H = 32;
  const pts = vals
    .map((v, i) => {
      const x = (i / (vals.length - 1)) * W;
      const y = H - 4 - ((v - min) / span) * (H - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const stroke = positive ? "#3ddc97" : "#ff5d73";
  const area = `0,${H} ${pts} ${W},${H}`;
  return (
    <svg className="ce-bento-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="ceBentoSparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill="url(#ceBentoSparkFill)" />
      <polyline points={pts} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Compact SVG half-arc Mood Ring for the mobile Bento Hero. */
function MoodArcRing({ score }: { score: number | null }) {
  const clamped = score == null ? 0 : Math.max(0, Math.min(100, score));
  // Semicircle path length for radius 40 is ~125.66
  const arcLen = 125.66;
  const dashOffset = arcLen - (clamped / 100) * arcLen;
  const color =
    score == null
      ? "#64748b"
      : score >= 56
        ? "#3ddc97"
        : score >= 45
          ? "#e5c158"
          : "#ff5d73";
  return (
    <svg className="ce-bento-arc" viewBox="0 0 100 60" aria-hidden="true">
      <path
        d="M 10 52 A 40 40 0 0 1 90 52"
        fill="none"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M 10 52 A 40 40 0 0 1 90 52"
        fill="none"
        stroke={color}
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={arcLen}
        strokeDashoffset={dashOffset}
      />
    </svg>
  );
}

export interface DeskHeroProps {
  moodScore?: number | null;
  moodLabel?: string;
  advances?: number;
  declines?: number;
  vix?: number | null;
  niftyQuote?: Quote;
  niftyHist?: [number, number][];
  onOpenNiftyChart?: () => void;
  onSelectLens?: (lens: MobileLens) => void;
}

/**
 * Opening block of /desk:
 * - Desktop (>= 768px): keeps the signature skydiver + 5 workspace tiles hero untouched.
 * - Mobile (<= 767px): renders a 3-pane Asymmetric Luxury Bento Cockpit
 *   (Market Mood Arc Ring | NIFTY 50 + Sparkline | Live Chronograph Countdown).
 */
export function DeskHero({
  moodScore = null,
  moodLabel = "Mood",
  advances = 0,
  declines = 0,
  vix = null,
  niftyQuote,
  niftyHist = [],
  onOpenNiftyChart,
  onSelectLens,
}: DeskHeroProps) {
  const lastVisit = useLastVisit();
  const clock = useMarketClock();
  const tone =
    moodScore == null ? "neutral" : moodScore >= 56 ? "up" : moodScore <= 44 ? "down" : "neutral";
  const nDir = dirOf(niftyQuote?.changePct ?? 0);
  const phaseTone =
    clock.phase.code === "LIVE"
      ? "live"
      : clock.phase.code === "PRE-OPEN" || clock.phase.code === "POST-CLOSE"
        ? "amber"
        : "closed";

  return (
    <>
      {/* Mobile-only 3-Pane Asymmetric Luxury Bento Hero */}
      <section className="ce-bento-hero" aria-label="Live market cockpit">
        {/* Left Full-Height Pane: Market Mood Arc */}
        <button
          type="button"
          className={`ce-bento-tile ce-bento-mood ce-bento-tone-${tone}`}
          onClick={() => {
            triggerHaptic("select");
            onSelectLens?.("signals");
          }}
        >
          <span className="ce-bento-kicker">Market Mood</span>
          <div className="ce-bento-arc-wrap">
            <MoodArcRing score={moodScore} />
            <div className="ce-bento-arc-val num">
              <strong>{moodScore != null ? Math.round(moodScore) : "—"}</strong>
              <span>{moodLabel}</span>
            </div>
          </div>
          <div className="ce-bento-ad num">
            <span className="pos">{fmtNum(advances)}↑</span>
            <span className="ce-bento-sep">·</span>
            <span className="neg">{fmtNum(declines)}↓</span>
          </div>
          <div className="ce-bento-vix num">
            VIX <b>{vix != null && vix > 0 ? fmtNum(vix, 2) : "—"}</b>
          </div>
          <span className="ce-bento-hint">Tap for signals →</span>
        </button>

        {/* Right Stack: NIFTY 50 Sparkline + Live Clock Countdown */}
        <div className="ce-bento-right">
          <button
            type="button"
            className="ce-bento-tile ce-bento-nifty"
            onClick={() => {
              triggerHaptic("select");
              onOpenNiftyChart?.();
            }}
          >
            <div className="ce-bento-row-top">
              <span className="ce-bento-kicker">NIFTY 50</span>
              {niftyQuote && (
                <span className={`ce-bento-pct num ${dirClass(nDir)}`}>
                  {fmtDirPct(niftyQuote.changePct)}
                </span>
              )}
            </div>
            <strong className="ce-bento-price num">
              {niftyQuote ? fmtINR(niftyQuote.ltp) : "—"}
            </strong>
            <MiniSpark hist={niftyHist} positive={(niftyQuote?.changePct ?? 0) >= 0} />
          </button>

          <button
            type="button"
            className={`ce-bento-tile ce-bento-clock ce-bento-phase-${phaseTone}`}
            onClick={() => {
              triggerHaptic("select");
              onSelectLens?.("macro");
            }}
          >
            <div className="ce-bento-row-top">
              <span className="ce-bento-kicker">IST Clock</span>
              <span className={`ce-bento-dot ce-dot-${phaseTone}`} aria-hidden="true" />
            </div>
            <strong className="ce-bento-time num">{clock.fmtTime("IST")}</strong>
            <span className="ce-bento-next num">
              {clock.phase.nextLabel} · {clock.phase.nextCountdown}
            </span>
          </button>
        </div>
      </section>

      {/* Desktop Hero (100% untouched visual signature) */}
      <section className="cx-hero" aria-labelledby="cx-hero-title">
        <div className="cx-hero-copy">
          <span className="section-eyebrow">{lastVisit ? `Welcome back · last here ${lastVisit}` : "Your desk"}</span>
          <h1 id="cx-hero-title">The market, <em>with its receipts.</em></h1>
          <p>NIFTY 500 breadth, rule-based signals and paper risk, composed on one calm surface. Choose an instrument, or begin with the benchmarks below.</p>
          <div className="cx-hero-actions">
            <Link className="btn btn-primary" to="/screener">Open the screener</Link>
            <Link className="btn btn-ghost" to="/">Replay the welcome</Link>
          </div>
        </div>
        <div className="cx-hero-art" aria-hidden="true">
          <div className="cx-halo" />
          <Skydiver className="cx-diver" />
          <span className="cx-float cx-f1"><TileGlyph kind="gauge" /></span>
          <span className="cx-float cx-f2"><TileGlyph kind="cross" /></span>
          <span className="cx-float cx-f3"><TileGlyph kind="range" /></span>
        </div>
        <nav className="cx-quick" aria-label="Workspaces">
          {QUICK.map((q) => (
            <Link key={q.to} to={q.to} className="cx-qt">
              <b>{q.label}</b>
              <span className="cx-qt-glyph"><TileGlyph kind={q.glyph} /></span>
              <small>{q.sub}</small>
              <i aria-hidden="true">→</i>
            </Link>
          ))}
        </nav>
      </section>
    </>
  );
}
