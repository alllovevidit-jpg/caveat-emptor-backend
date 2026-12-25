import { useState } from "react";
import { Link } from "react-router-dom";

type TabId = "mood" | "score" | "scan" | "flow";

const SAMPLE_CARDS = [
  {
    sym: "RELIANCE",
    score: 78,
    grade: "A",
    verdict: "Strong Setup · Moderate Risk",
    var95: "−1.72%",
    pillars: [
      { label: "Momentum", val: 82 },
      { label: "Trend", val: 80 },
      { label: "52W & RS", val: 76 },
      { label: "Stability", val: 72 },
    ],
  },
  {
    sym: "TCS",
    score: 66,
    grade: "B+",
    verdict: "Constructive · Low Risk",
    var95: "−1.34%",
    pillars: [
      { label: "Momentum", val: 62 },
      { label: "Trend", val: 68 },
      { label: "52W & RS", val: 60 },
      { label: "Stability", val: 82 },
    ],
  },
  {
    sym: "HDFCBANK",
    score: 71,
    grade: "B+",
    verdict: "Constructive · Low Risk",
    var95: "−1.41%",
    pillars: [
      { label: "Momentum", val: 70 },
      { label: "Trend", val: 74 },
      { label: "52W & RS", val: 66 },
      { label: "Stability", val: 79 },
    ],
  },
];

const SAMPLE_SCANS: Record<string, Array<{ sym: string; tag: string; pct: string; up: boolean }>> = {
  "52W High": [
    { sym: "ICICIBANK", tag: "−1.4% off high · RSI 64", pct: "+1.8%", up: true },
    { sym: "BAJFINANCE", tag: "−2.1% off high · 1.7× vol", pct: "+2.4%", up: true },
    { sym: "TRENT", tag: "−0.9% off high · SMA50↑", pct: "+1.2%", up: true },
  ],
  "Mom > 70": [
    { sym: "BEL", tag: "Mom 81 · 2.1× vol", pct: "+3.1%", up: true },
    { sym: "HAL", tag: "Mom 77 · Trend A", pct: "+2.2%", up: true },
    { sym: "SUNPHARMA", tag: "Mom 73 · Calm vol", pct: "+1.1%", up: true },
  ],
  "RSI < 35": [
    { sym: "ASIANPAINT", tag: "RSI 31.2 · Near support", pct: "−0.9%", up: false },
    { sym: "INDUSINDBK", tag: "RSI 29.8 · Elevated vol", pct: "−1.6%", up: false },
    { sym: "DABUR", tag: "RSI 33.4 · Low risk", pct: "−0.4%", up: false },
  ],
};

function moodZone(v: number): { label: string; color: string; ad: string; vix: string } {
  if (v < 25) return { label: "Extreme Fear", color: "#ef4444", ad: "19% ↑", vix: "24.8" };
  if (v < 45) return { label: "Fear", color: "#ff5d5d", ad: "38% ↑", vix: "18.6" };
  if (v < 56) return { label: "Neutral", color: "#ffb84d", ad: "51% ↑", vix: "14.9" };
  if (v < 76) return { label: "Greed", color: "#3ddc97", ad: "67% ↑", vix: "12.4" };
  return { label: "Extreme Greed", color: "#10b981", ad: "84% ↑", vix: "10.6" };
}

export function MobileInteractiveDeck({ onEnter }: { onEnter?: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const [tab, setTab] = useState<TabId>("mood");
  const [mood, setMood] = useState(64);
  const [stockIdx, setStockIdx] = useState(0);
  const [scanKey, setScanKey] = useState<keyof typeof SAMPLE_SCANS>("52W High");
  const [flowMode, setFlowMode] = useState<"acc" | "dist">("acc");

  const mz = moodZone(mood);
  const needleAngle = -90 + (mood / 100) * 180;
  const activeStock = SAMPLE_CARDS[stockIdx];
  const r = 24;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - activeStock.score / 100);

  return (
    <div className="ld-id-deck" aria-label="Interactive mobile preview">
      <div className="ld-id-top">
        <span className="ld-id-label">Try it live</span>
        <div className="ld-id-tabs" role="tablist" aria-label="Preview features">
          {(
            [
              ["mood", "Mood"],
              ["score", "Score"],
              ["scan", "Scan"],
              ["flow", "Flow"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`ld-id-tab${tab === id ? " is-on" : ""}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="ld-id-stage">
        {tab === "mood" && (
          <div className="ld-id-pane">
            <div className="ld-id-gauge-wrap">
              <svg viewBox="0 0 220 124" aria-hidden="true">
                <defs>
                  <linearGradient id="ld-id-arc" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#ef4444" />
                    <stop offset="30%" stopColor="#ff5d5d" />
                    <stop offset="50%" stopColor="#ffb84d" />
                    <stop offset="75%" stopColor="#3ddc97" />
                    <stop offset="100%" stopColor="#10b981" />
                  </linearGradient>
                </defs>
                <path d="M22 108 A88 88 0 0 1 198 108" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="12" strokeLinecap="round" />
                <path d="M22 108 A88 88 0 0 1 198 108" fill="none" stroke="url(#ld-id-arc)" strokeWidth="9" strokeLinecap="round" />
                <g style={{ transform: `rotate(${needleAngle}deg)`, transformOrigin: "110px 108px", transition: "transform 220ms cubic-bezier(0.16,1,0.3,1)" }}>
                  <line x1="110" y1="108" x2="110" y2="38" stroke="#f4f5f7" strokeWidth="2.6" strokeLinecap="round" />
                  <circle cx="110" cy="108" r="6" fill="#0c131f" stroke="#f4f5f7" strokeWidth="2" />
                </g>
              </svg>
              <div className="ld-id-mood-read">
                <strong style={{ color: mz.color }}>{mood}<small>/100</small></strong>
                <span style={{ color: mz.color, borderColor: mz.color }}>{mz.label}</span>
              </div>
            </div>
            <label className="ld-id-slider-lbl">
              <span>Drag to simulate market mood</span>
              <input
                type="range"
                min={0}
                max={100}
                value={mood}
                onChange={(e) => setMood(Number(e.target.value))}
                aria-label="Simulate market mood score"
              />
            </label>
            <div className="ld-id-kv-row">
              <div><small>Breadth A/D</small><strong>{mz.ad}</strong></div>
              <div><small>India VIX</small><strong>{mz.vix}</strong></div>
            </div>
          </div>
        )}

        {tab === "score" && (
          <div className="ld-id-pane">
            <div className="ld-id-chips">
              {SAMPLE_CARDS.map((c, idx) => (
                <button
                  key={c.sym}
                  type="button"
                  className={`ld-id-chip${idx === stockIdx ? " is-on" : ""}`}
                  onClick={() => setStockIdx(idx)}
                >
                  {c.sym}
                </button>
              ))}
            </div>
            <div className="ld-id-score-head">
              <div className="ld-id-ring">
                <svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true">
                  <circle cx="29" cy="29" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="5.5" />
                  <circle
                    cx="29"
                    cy="29"
                    r={r}
                    fill="none"
                    stroke="#3ddc97"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={offset}
                    transform="rotate(-90 29 29)"
                    style={{ transition: "stroke-dashoffset 360ms cubic-bezier(0.16,1,0.3,1)" }}
                  />
                </svg>
                <span>{activeStock.score}</span>
              </div>
              <div className="ld-id-score-meta">
                <strong>{activeStock.sym} · Grade {activeStock.grade}</strong>
                <small>{activeStock.verdict}</small>
                <small>Est. 1D 95% VaR: {activeStock.var95}</small>
              </div>
            </div>
            <div className="ld-id-bars">
              {activeStock.pillars.map((p) => (
                <div key={p.label} className="ld-id-bar">
                  <div><span>{p.label}</span><b>{p.val}</b></div>
                  <div className="ld-id-track"><i style={{ width: `${p.val}%` }} /></div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "scan" && (
          <div className="ld-id-pane">
            <div className="ld-id-chips">
              {(Object.keys(SAMPLE_SCANS) as Array<keyof typeof SAMPLE_SCANS>).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`ld-id-chip${k === scanKey ? " is-on" : ""}`}
                  onClick={() => setScanKey(k)}
                >
                  {k}
                </button>
              ))}
            </div>
            <ul className="ld-id-list">
              {SAMPLE_SCANS[scanKey].map((item) => (
                <li key={item.sym}>
                  <div>
                    <strong>{item.sym}</strong>
                    <small>{item.tag}</small>
                  </div>
                  <span className={item.up ? "is-up" : "is-dn"}>{item.pct}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === "flow" && (
          <div className="ld-id-pane">
            <div className="ld-id-chips">
              <button type="button" className={`ld-id-chip${flowMode === "acc" ? " is-on" : ""}`} onClick={() => setFlowMode("acc")}>
                Accumulation
              </button>
              <button type="button" className={`ld-id-chip${flowMode === "dist" ? " is-on" : ""}`} onClick={() => setFlowMode("dist")}>
                Distribution
              </button>
            </div>
            <div className="ld-id-bars">
              {(flowMode === "acc"
                ? [
                    { label: "Banking", val: 78, txt: "+₹420 Cr" },
                    { label: "Auto", val: 64, txt: "+₹210 Cr" },
                    { label: "Pharma", val: 58, txt: "+₹145 Cr" },
                  ]
                : [
                    { label: "IT Services", val: 72, txt: "−₹310 Cr" },
                    { label: "Metals", val: 60, txt: "−₹185 Cr" },
                    { label: "FMCG", val: 46, txt: "−₹90 Cr" },
                  ]
              ).map((row) => (
                <div key={row.label} className="ld-id-bar">
                  <div>
                    <span>{row.label}</span>
                    <b style={{ color: flowMode === "acc" ? "#3ddc97" : "#ff5d5d" }}>{row.txt}</b>
                  </div>
                  <div className="ld-id-track">
                    <i
                      style={{
                        width: `${row.val}%`,
                        background: flowMode === "acc" ? "#3ddc97" : "#ff5d5d",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="ld-id-foot">
        <small>Illustrative preview · Live data inside desk</small>
        <Link to="/desk" onClick={onEnter} className="ld-id-go">Open live →</Link>
      </div>
    </div>
  );
}
