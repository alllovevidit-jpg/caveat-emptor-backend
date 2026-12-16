import { Link } from "react-router-dom";
import { Skydiver } from "../landing/Skydiver";
import { TileGlyph } from "../landing/TileGlyph";
import type { Glyph } from "../landing/tileData";

const QUICK: { to: string; label: string; sub: string; glyph: Glyph }[] = [
  { to: "/heatmap", label: "Breadth", sub: "Heatmap and sectors", glyph: "ring" },
  { to: "/screener", label: "Signals", sub: "Rule-based screener", glyph: "gauge" },
  { to: "/markets", label: "Provenance", sub: "Source and timestamp", glyph: "stamp" },
  { to: "/top-movers", label: "Movers", sub: "What moved, and why", glyph: "hist" },
  { to: "/portfolio", label: "Portfolio", sub: "Paper risk sizing", glyph: "check" },
];

/** Opening block of the dashboard: the welcome page's skydiver and feature tiles, working as shortcuts. */
export function DeskHero() {
  return (
    <section className="cx-hero" aria-labelledby="cx-hero-title">
      <div className="cx-hero-copy">
        <span className="section-eyebrow">Your desk</span>
        <h1 id="cx-hero-title">Every quote, with its source and its timestamp.</h1>
        <p>NIFTY 500 breadth, rule-based signals and paper risk in one place. Pick a workspace, or start with the benchmark indices below.</p>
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
  );
}
