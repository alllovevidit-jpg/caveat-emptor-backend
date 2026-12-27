import { useState } from "react";
import { triggerHaptic } from "../lib/haptics";
import "./mobile-welcome-exp.css";

interface ScanPreset {
  id: string;
  query: string;
  results: { sym: string; meta: string; pct: string; up: boolean }[];
}

const SCAN_PRESETS: ScanPreset[] = [
  {
    id: "high",
    query: "near 52w high",
    results: [
      { sym: "ICICIBANK", meta: "−1.2% off high · RSI 64", pct: "+1.84%", up: true },
      { sym: "TRENT", meta: "−0.8% off high · SMA50 ↑", pct: "+2.41%", up: true },
      { sym: "BAJFINANCE", meta: "−1.9% off high · 1.7× vol", pct: "+1.12%", up: true },
    ],
  },
  {
    id: "oversold",
    query: "oversold rsi < 35",
    results: [
      { sym: "INFY", meta: "RSI 31.4 · near support", pct: "−1.65%", up: false },
      { sym: "TCS", meta: "RSI 33.8 · −9% off high", pct: "−0.92%", up: false },
      { sym: "ASIANPAINT", meta: "RSI 29.6 · 1.4× vol", pct: "−2.18%", up: false },
    ],
  },
  {
    id: "vol",
    query: "volume surge > 2x",
    results: [
      { sym: "JUBLINGREA", meta: "17.2× avg vol · breakout", pct: "+14.49%", up: true },
      { sym: "GMDCLTD", meta: "15.7× avg vol · momentum", pct: "+5.28%", up: true },
      { sym: "BOSCHLTD", meta: "9.0× avg vol · distribution", pct: "−11.32%", up: false },
    ],
  },
];

function moodMeta(score: number): { label: string; color: string; line: string } {
  if (score < 25) return { label: "Extreme Fear", color: "#ff4d6a", line: "Everyone's panicking. Receipts say check breadth first." };
  if (score < 45) return { label: "Fear", color: "#ff7a59", line: "Sellers control the tape. Size small, stay patient." };
  if (score < 58) return { label: "Neutral", color: "#e5c158", line: "Tug-of-war session. Let setups come to you." };
  if (score < 78) return { label: "Greed", color: "#3ddc97", line: "Strong momentum — watch volume before chasing." };
  return { label: "Extreme Greed", color: "#2dd4ff", line: "Euphoria zone. Trim hype, protect your stops." };
}

/**
 * Mobile-only Interactive Playground (<= 900px).
 * Replaces monotonous text scrolling with tactile, memorable mini-tools:
 *   1. Draggable Market Mood Simulator (live SVG arc + cat verdict + haptics)
 *   2. 1-Tap Plain-English Scanner Sandbox (instant sample NIFTY results)
 */
export function MobileWelcomeExperience() {
  const [mood, setMood] = useState(64);
  const [scanId, setScanId] = useState("high");
  const info = moodMeta(mood);
  const arcLen = 188.5;
  const dashOffset = arcLen - (mood / 100) * arcLen;
  const activeScan = SCAN_PRESETS.find((p) => p.id === scanId) ?? SCAN_PRESETS[0];

  return (
    <section className="mwx-wrap" aria-label="Interactive preview">
      <div className="mwx-head">
        <span className="mwx-kicker">Play before you enter</span>
        <h2>Feel the desk <em>with your thumb.</em></h2>
      </div>

      {/* Interactive Widget 1: Draggable Mood Arc Simulator */}
      <div className="mwx-card mwx-mood-card">
        <div className="mwx-card-top">
          <span className="mwx-pill">01 · Mood Simulator</span>
          <span className="mwx-drag-hint">Slide the tape ↔</span>
        </div>

        <div className="mwx-gauge-stage">
          <svg className="mwx-arc" viewBox="0 0 140 80" aria-hidden="true">
            <path
              d="M 10 70 A 60 60 0 0 1 130 70"
              fill="none"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M 10 70 A 60 60 0 0 1 130 70"
              fill="none"
              stroke={info.color}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={arcLen}
              strokeDashoffset={dashOffset}
              style={{ transition: "stroke-dashoffset 80ms linear, stroke 180ms ease" }}
            />
          </svg>
          <div className="mwx-gauge-readout num">
            <strong style={{ color: info.color }}>{mood}</strong>
            <span>{info.label}</span>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          value={mood}
          aria-label="Simulate market mood score"
          className="mwx-slider"
          style={{ accentColor: info.color }}
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Math.floor(next / 10) !== Math.floor(mood / 10)) triggerHaptic("light");
            setMood(next);
          }}
        />
        <p className="mwx-verdict">&ldquo;{info.line}&rdquo;</p>
      </div>

      {/* Interactive Widget 2: 1-Tap Plain-English Scanner Sandbox */}
      <div className="mwx-card mwx-scan-card">
        <div className="mwx-card-top">
          <span className="mwx-pill mwx-pill-cyan">02 · 1-Tap Scanner</span>
          <span className="mwx-drag-hint">Sample preview</span>
        </div>

        <div className="mwx-chips" role="tablist" aria-label="Sample scan queries">
          {SCAN_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={scanId === p.id}
              className={`mwx-chip${scanId === p.id ? " is-on" : ""}`}
              onClick={() => {
                triggerHaptic("select");
                setScanId(p.id);
              }}
            >
              {p.query}
            </button>
          ))}
        </div>

        <ul className="mwx-results num" aria-live="polite">
          {activeScan.results.map((r) => (
            <li key={r.sym}>
              <div>
                <strong>{r.sym}</strong>
                <small>{r.meta}</small>
              </div>
              <span className={r.up ? "pos" : "neg"}>{r.pct}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
