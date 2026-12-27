import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Skydiver } from "../landing/Skydiver";
import { TileGlyph } from "../landing/TileGlyph";
import type { Glyph } from "../landing/tileData";
import { fmtNum } from "../lib/format";
import type { WorkspaceView } from "../types/market";

const QUICK: { to: string; label: string; sub: string; glyph: Glyph }[] = [
  { to: "/heatmap", label: "Breadth", sub: "Heatmap and sectors", glyph: "ring" },
  { to: "/screener", label: "Signals", sub: "Rule-based screener", glyph: "gauge" },
  { to: "/markets", label: "Provenance", sub: "Source and timestamp", glyph: "stamp" },
  { to: "/top-movers", label: "Movers", sub: "What moved, and why", glyph: "hist" },
  { to: "/portfolio", label: "Portfolio", sub: "Paper risk sizing", glyph: "check" },
];

const MOBILE_PILLS: { id: WorkspaceView; label: string }[] = [
  { id: "heatmap", label: "Heatmap" },
  { id: "markets", label: "Markets" },
  { id: "movers", label: "Movers" },
  { id: "workbench", label: "Charts" },
  { id: "research", label: "Evidence" },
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

export interface DeskHeroProps {
  moodScore?: number | null;
  moodLabel?: string;
  advances?: number;
  declines?: number;
  vix?: number | null;
  onNavigate?: (view: WorkspaceView) => void;
}

/**
 * Opening block of /desk:
 * - Desktop (>= 768px): keeps the signature skydiver + 5 workspace tiles hero intact.
 * - Mobile (<= 767px): renders an ultra-clean Executive Snapshot strip (Market Mood,
 *   A/D count, India VIX, and a horizontal swipeable pill dock) so real data shows first.
 */
export function DeskHero({
  moodScore,
  moodLabel,
  advances = 0,
  declines = 0,
  vix = null,
  onNavigate,
}: DeskHeroProps) {
  const lastVisit = useLastVisit();
  const tone =
    moodScore == null ? "neutral" : moodScore >= 55 ? "up" : moodScore <= 45 ? "down" : "neutral";

  return (
    <>
      {/* Mobile-only Executive Snapshot (above the fold, zero bloat) */}
      <section className="ce-mob-exec" aria-label="Market snapshot">
        <div className="ce-mob-exec-top">
          <div className="ce-mob-exec-id">
            <span className="ce-mob-exec-kicker">
              {lastVisit ? `Welcome back · ${lastVisit}` : "NIFTY 500 Desk"}
            </span>
            <h1 className="ce-mob-exec-title">
              Market <em>with receipts.</em>
            </h1>
          </div>
          <button
            type="button"
            className={`ce-mob-mood-badge ce-mob-mood-${tone}`}
            aria-label="Jump to Market Mood breakdown"
            onClick={() => {
              const el = document.querySelector(".ce-mood-card");
              el?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <span className="ce-mob-mood-val num">{moodScore != null ? Math.round(moodScore) : "—"}</span>
            <span className="ce-mob-mood-lbl">{moodLabel || "Mood"}</span>
          </button>
        </div>

        <div className="ce-mob-exec-stats num">
          <div className="ce-mob-stat">
            <span>Advancing</span>
            <strong className="pos">{fmtNum(advances)}↑</strong>
          </div>
          <div className="ce-mob-stat">
            <span>Declining</span>
            <strong className="neg">{fmtNum(declines)}↓</strong>
          </div>
          <div className="ce-mob-stat">
            <span>India VIX</span>
            <strong>{vix != null && vix > 0 ? fmtNum(vix, 2) : "—"}</strong>
          </div>
        </div>

        <nav className="ce-mob-pill-dock" aria-label="Quick workspaces">
          {MOBILE_PILLS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="ce-mob-pill"
              onClick={() => onNavigate?.(p.id)}
            >
              {p.label}
            </button>
          ))}
        </nav>
      </section>

      {/* Desktop Hero (untouched visual signature) */}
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
