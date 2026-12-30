import { memo, useState } from "react";
import type { StockScorecardResult } from "../lib/marketMood";
import { triggerHaptic } from "../lib/haptics";
import { RollingNumber } from "./RollingNumber";

function barColor(score: number): string {
  if (score < 40) return "var(--down)";
  if (score < 58) return "var(--warn)";
  return "var(--up)";
}

export const StockScorecard = memo(function StockScorecard({
  ticker,
  card,
}: {
  ticker: string;
  card: StockScorecardResult;
}) {
  const [copied, setCopied] = useState(false);
  if (card.total == null) return null;

  const accent =
    card.tone === "up"
      ? "var(--up)"
      : card.tone === "down"
        ? "var(--down)"
        : card.tone === "warn"
          ? "var(--warn)"
          : "var(--accent)";

  const radius = 26;
  const circ = 2 * Math.PI * radius;
  const offset = circ * (1 - card.total / 100);

  const handleCopy = async () => {
    triggerHaptic("light");
    try {
      await navigator.clipboard.writeText(card.shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="ce-sc-card" aria-label={`${ticker} technical scorecard`}>
      <div className="ce-sc-head">
        <div className="ce-sc-ring-wrap">
          <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r={radius} fill="none" stroke="var(--surface-3)" strokeWidth="6" />
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke={accent}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={offset}
              transform="rotate(-90 32 32)"
            />
          </svg>
          <span className="ce-sc-score num" style={{ color: accent }}>
            <RollingNumber value={card.total} />
          </span>
        </div>

        <div className="ce-sc-title-block">
          <div className="ce-sc-eyebrow">
            <span>{ticker} Scorecard</span>
            <span className={`ce-grade-badge ce-grade-${card.tone}`}>Grade {card.grade}</span>
          </div>
          <div className="ce-sc-verdict">{card.verdict}</div>
          {card.var95Pct != null && (
            <div className="ce-sc-var muted small num">
              Est. 1D 95% VaR: <strong>−{card.var95Pct.toFixed(2)}%</strong> · rule-based technical score (not a loss cap or probability)
            </div>
          )}
        </div>

        <button type="button" className="ce-pill-btn" onClick={handleCopy} title="Copy scorecard summary">
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>

      <div className="ce-sc-pillars">
        {card.pillars.map((p) => (
          <div key={p.id} className="ce-sc-pillar" title={p.hint}>
            <div className="ce-sc-pillar-top">
              <strong>{p.label}</strong>
              <span className="num muted small">{p.metric}</span>
              <span className="num ce-sc-pval" style={{ color: barColor(p.score) }}>
                {p.score}
              </span>
            </div>
            <div className="ce-bar-track" aria-hidden="true">
              <span className="ce-bar-fill" style={{ width: `${p.score}%`, background: barColor(p.score) }} />
            </div>
          </div>
        ))}
      </div>

      <p className="ce-sc-disclaimer">
        Educational research scorecard built from historical price &amp; volatility data — not a buy/sell recommendation.
      </p>
    </section>
  );
});
