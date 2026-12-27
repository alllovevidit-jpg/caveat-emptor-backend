import { memo, useState } from "react";
import type { MarketMoodResult } from "../lib/marketMood";
import { shareOrDownloadMoodPng } from "../lib/shareCard";
import { triggerHaptic } from "../lib/haptics";
import { RollingNumber } from "./RollingNumber";

function toneColor(score: number | null): string {
  if (score == null) return "var(--muted)";
  if (score < 25) return "var(--down-strong)";
  if (score < 45) return "var(--down)";
  if (score < 56) return "var(--warn)";
  if (score < 76) return "var(--up)";
  return "var(--up-strong)";
}

function pillarFill(score: number): string {
  if (score < 35) return "var(--down)";
  if (score < 55) return "var(--warn)";
  return "var(--up)";
}

export const MarketMoodGauge = memo(function MarketMoodGauge({
  mood,
  asOfLabel,
  onOpenScreener,
}: {
  mood: MarketMoodResult;
  asOfLabel?: string;
  onOpenScreener?: () => void;
}) {
  const [showMethod, setShowMethod] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pngState, setPngState] = useState<"idle" | "busy" | "done">("idle");

  const score = mood.score ?? 50;
  // Semicircle: -90deg (left, 0) to +90deg (right, 100)
  const angle = -90 + (score / 100) * 180;
  const accent = toneColor(mood.score);

  const handleCopy = async () => {
    triggerHaptic("light");
    try {
      await navigator.clipboard.writeText(mood.shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleShareX = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(mood.shareText)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleWhatsApp = () => {
    triggerHaptic("light");
    const url = `https://wa.me/?text=${encodeURIComponent(mood.shareText)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handlePngCard = async () => {
    if (pngState === "busy") return;
    triggerHaptic("medium");
    setPngState("busy");
    await shareOrDownloadMoodPng(mood, asOfLabel);
    setPngState("done");
    window.setTimeout(() => setPngState("idle"), 2000);
  };

  return (
    <section className="ce-mood-card" aria-label="Caveat Emptor Market Mood Index">
      <div className="ce-mood-top">
        <div>
          <div className="ce-eyebrow">
            <span className="ce-dot" style={{ background: accent }} aria-hidden="true" />
            NIFTY 500 Market Mood Index
          </div>
          <p className="ce-mood-sub">
            Transparent 4-pillar breadth, trend, volatility &amp; momentum gauge
            {asOfLabel ? ` · ${asOfLabel}` : ""}
          </p>
        </div>
        <div className="ce-mood-actions">
          <button
            type="button"
            className="ce-pill-btn"
            aria-expanded={showMethod}
            onClick={() => { triggerHaptic("select"); setShowMethod((v) => !v); }}
          >
            Formula
          </button>
          <button type="button" className="ce-pill-btn" onClick={handleCopy}>
            {copied ? "Copied ✓" : "Copy"}
          </button>
          <button type="button" className="ce-pill-btn" onClick={handlePngCard} disabled={pngState === "busy"}>
            {pngState === "busy" ? "Rendering…" : pngState === "done" ? "Saved ✓" : "PNG Card"}
          </button>
          <button type="button" className="ce-pill-btn" onClick={handleWhatsApp}>
            WhatsApp
          </button>
          <button type="button" className="ce-pill-btn ce-pill-accent" onClick={handleShareX}>
            Share ↗
          </button>
        </div>
      </div>

      <div className="ce-mood-grid">
        <div className="ce-gauge-col">
          <svg
            className="ce-gauge-svg"
            viewBox="0 0 280 164"
            role="img"
            aria-label={`Market mood score ${mood.score ?? "unavailable"} out of 100, zone ${mood.zone}`}
          >
            <defs>
              <linearGradient id="ce-mood-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--down-strong)" />
                <stop offset="28%" stopColor="var(--down)" />
                <stop offset="50%" stopColor="var(--warn)" />
                <stop offset="72%" stopColor="var(--up)" />
                <stop offset="100%" stopColor="var(--up-strong)" />
              </linearGradient>
            </defs>

            {/* Track background */}
            <path
              d="M 28 142 A 112 112 0 0 1 252 142"
              fill="none"
              stroke="var(--surface-3)"
              strokeWidth="16"
              strokeLinecap="round"
            />
            {/* Active gradient arc */}
            <path
              d="M 28 142 A 112 112 0 0 1 252 142"
              fill="none"
              stroke="url(#ce-mood-arc-grad)"
              strokeWidth="12"
              strokeLinecap="round"
              opacity={mood.score == null ? 0.28 : 0.95}
            />

            {/* Zone tick marks */}
            {[25, 45, 56, 76].map((mark) => {
              const rad = ((180 - (mark / 100) * 180) * Math.PI) / 180;
              const x1 = 140 + Math.cos(rad) * 99;
              const y1 = 142 - Math.sin(rad) * 99;
              const x2 = 140 + Math.cos(rad) * 124;
              const y2 = 142 - Math.sin(rad) * 124;
              return (
                <line
                  key={mark}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="var(--bg)"
                  strokeWidth="2.5"
                />
              );
            })}

            {/* Needle */}
            {mood.score != null && (
              <g
                className="ce-gauge-needle"
                style={{ transform: `rotate(${angle}deg)`, transformOrigin: "140px 142px" }}
              >
                <line x1="140" y1="142" x2="140" y2="48" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
                <circle cx="140" cy="142" r="8" fill="var(--surface-1)" stroke="var(--ink)" strokeWidth="2.5" />
              </g>
            )}

            <text
              x="20"
              y="160"
              className="ce-gauge-end-lbl"
              style={{
                fill: mood.score != null && mood.score < 45 ? accent : undefined,
                opacity: mood.score == null ? 0.5 : mood.score < 45 ? 1 : 0.35,
              }}
            >
              FEAR
            </text>
            <text
              x="140"
              y="16"
              textAnchor="middle"
              className="ce-gauge-end-lbl"
              style={{
                fill: mood.score != null && mood.score >= 45 && mood.score <= 55 ? accent : undefined,
                opacity: mood.score == null ? 0.5 : mood.score >= 45 && mood.score <= 55 ? 1 : 0.35,
              }}
            >
              NEUTRAL
            </text>
            <text
              x="260"
              y="160"
              textAnchor="end"
              className="ce-gauge-end-lbl"
              style={{
                fill: mood.score != null && mood.score > 55 ? accent : undefined,
                opacity: mood.score == null ? 0.5 : mood.score > 55 ? 1 : 0.35,
              }}
            >
              GREED
            </text>
          </svg>

          <div className="ce-gauge-readout">
            <span className="ce-gauge-score num" style={{ color: accent }}>
              {mood.score != null ? <RollingNumber value={mood.score} /> : "—"}
              <small>/100</small>
            </span>
            <span className={`ce-zone-badge ce-zone-${mood.tone}`}>{mood.zone}</span>
          </div>
          <p className="ce-mood-summary">{mood.summary}</p>
        </div>

        <div className="ce-pillars-col">
          <div className="ce-pillars-head">
            <span>Live Pillar Breakdown</span>
            <span
              className="muted small"
              title="Counts reflect stocks with full recent daily history (NIFTY 500 plus eligible REITs/constituents)."
            >
              {mood.pricedCount > 0 ? `${mood.pricedCount} active · NIFTY 500` : "Syncing"}
            </span>
          </div>

          {mood.pillars.length === 0 ? (
            <div className="ce-empty-note">Waiting for market breadth and volatility data…</div>
          ) : (
            <div className="ce-pillar-list">
              {mood.pillars.map((p) => (
                <div key={p.id} className="ce-pillar-row" title={p.detail}>
                  <div className="ce-pillar-meta">
                    <strong>{p.label}</strong>
                    <span className="ce-pillar-weight">{p.weight}% wt</span>
                    <span className="ce-pillar-raw num">{p.rawLabel}</span>
                    <span className="ce-pillar-val num" style={{ color: pillarFill(p.score) }}>
                      {p.score}
                    </span>
                  </div>
                  <div className="ce-bar-track" aria-hidden="true">
                    <span
                      className="ce-bar-fill"
                      style={{ width: `${p.score}%`, background: pillarFill(p.score) }}
                    />
                  </div>
                  <div className="ce-pillar-detail">{p.detail}</div>
                </div>
              ))}
            </div>
          )}

          {onOpenScreener && (
            <div className="ce-mood-foot">
              <span className="muted small">Educational market-state indicator — not a trading signal.</span>
              <button type="button" className="link small" onClick={onOpenScreener}>
                Scan NIFTY 500 →
              </button>
            </div>
          )}
        </div>
      </div>

      {showMethod && (
        <div className="ce-method-box">
          <strong>How Caveat Emptor beats black-box mood gauges:</strong> every component is visible and computed live from
          your browser&apos;s market feed — <strong>35%</strong> Breadth (advancers vs. decliners), <strong>25%</strong> Trend
          Participation (% above SMA 50), <strong>20%</strong> India VIX regime (inverse volatility), and{" "}
          <strong>20%</strong> Momentum Health (average &amp; breadth of 0–100 composite momentum). If a pillar is temporarily
          unavailable, weights renormalize automatically.
        </div>
      )}
    </section>
  );
});
