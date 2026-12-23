import type { ReactNode } from "react";
import type { Glyph } from "./tileData";

export function TileGlyph({ kind }: { kind: Glyph }): ReactNode {
  const a = "#2dd4ff";
  const g = "#3ddc97";
  const au = "#e3c567";
  const track = "rgba(164,193,221,.18)";
  const common = { fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "up":
    case "mix":
    case "down": {
      const d = {
        up: "M2 48 L18 42 L32 46 L46 30 L60 34 L74 18 L88 22 L98 8",
        mix: "M2 30 L16 18 L30 36 L44 24 L58 40 L72 20 L86 28 L98 16",
        down: "M2 10 L18 16 L32 12 L46 28 L60 24 L74 38 L88 34 L98 50",
      }[kind];
      const endPt = kind === "up" ? [98, 8] : kind === "mix" ? [98, 16] : [98, 50];
      return (
        <svg viewBox="0 0 100 56" preserveAspectRatio="none" className="tg-svg">
          <defs>
            <linearGradient id={`tg-grad-${kind}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={kind === "down" ? "#ff5d5d" : a} stopOpacity=".28" />
              <stop offset="1" stopColor={kind === "down" ? "#ff5d5d" : a} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${d} L98 56 L2 56Z`} fill={`url(#tg-grad-${kind})`} />
          <path className="tg-trace" d={d} {...common} stroke={kind === "down" ? "#ff5d5d" : a} strokeWidth="3.2" />
          <circle className="tg-pulse" cx={endPt[0]} cy={endPt[1]} r="3.4" fill={au} />
        </svg>
      );
    }
    case "gauge":
      return (
        <svg viewBox="0 0 100 56" className="tg-svg">
          <defs>
            <linearGradient id="tg-gauge-arc" x1="12" y1="52" x2="88" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor={a} />
              <stop offset="0.65" stopColor={g} />
              <stop offset="1" stopColor={au} />
            </linearGradient>
          </defs>
          {/* Outer precision bezel */}
          <path d="M8 52 A42 42 0 0 1 92 52" {...common} stroke="rgba(227,197,103,.16)" strokeWidth="1.2" strokeDasharray="2 4" />
          <path d="M14 52 A36 36 0 0 1 86 52" {...common} stroke={track} strokeWidth="7" />
          <path className="tg-arc" d="M14 52 A36 36 0 0 1 81 30" {...common} stroke="url(#tg-gauge-arc)" strokeWidth="7" />
          <g className="tg-needle" style={{ transformOrigin: "50px 52px" }}>
            <path d="M50 52 L73 27" {...common} stroke="#f4f5f7" strokeWidth="2.8" />
            <circle cx="73" cy="27" r="2.2" fill={au} />
          </g>
          <circle cx="50" cy="52" r="5.5" fill="#0c121c" stroke={au} strokeWidth="2" />
        </svg>
      );
    case "cross":
      return (
        <svg viewBox="0 0 100 56" className="tg-svg">
          <path className="tg-trace" d="M2 42 C25 40 40 30 52 24 S82 12 98 8" {...common} stroke={a} strokeWidth="3.2" />
          <path d="M2 18 C25 22 40 28 52 30 S82 34 98 30" {...common} stroke={g} strokeWidth="3.2" />
          <circle cx="50" cy="27" r="7" fill={au} fillOpacity=".18" className="tg-pulse" />
          <circle cx="50" cy="27" r="3.8" fill={au} />
        </svg>
      );
    case "range":
      return (
        <svg viewBox="0 0 100 56" className="tg-svg">
          {[14, 36, 58, 80].map((x, i) => (
            <g key={x}>
              <path d={`M${x} ${5 + i * 3} L${x} ${51 - i * 2}`} {...common} stroke={track} strokeWidth="2" />
              <rect className="tg-bar" style={{ animationDelay: `${i * 180}ms`, transformOrigin: `${x}px 28px` }} x={x - 6} y={16 + i * 2} width="12" height={20 - i * 2} rx="3.5" fill={i === 3 ? au : i % 2 ? g : a} />
            </g>
          ))}
        </svg>
      );
    case "ring":
      return (
        <svg viewBox="0 0 100 56" className="tg-svg">
          <defs>
            <linearGradient id="tg-ring-g" x1="28" y1="6" x2="72" y2="50" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor={g} />
              <stop offset="0.6" stopColor={a} />
              <stop offset="1" stopColor={au} />
            </linearGradient>
          </defs>
          {/* Outer orbital calibration ring */}
          <circle cx="50" cy="28" r="26" {...common} stroke="rgba(227,197,103,.24)" strokeWidth="1" strokeDasharray="2 4" />
          <circle cx="50" cy="28" r="20" {...common} stroke={track} strokeWidth="7.5" />
          <circle className="tg-ring-sweep" cx="50" cy="28" r="20" {...common} stroke="url(#tg-ring-g)" strokeWidth="7.5" pathLength="100" strokeDasharray="64 100" transform="rotate(-90 50 28)" />
          <polygon className="tg-pulse" points="50,20 55,28 50,36 45,28" fill={au} fillOpacity=".9" />
        </svg>
      );
    case "hist":
      return (
        <svg viewBox="0 0 100 56" className="tg-svg">
          <path d="M2 28 L98 28" stroke={track} strokeWidth="1.5" />
          {[-14, -8, -2, 6, 14, 20, 12, 4].map((h, i) => (
            <rect
              key={i}
              className="tg-bar"
              style={{ animationDelay: `${i * 130}ms`, transformOrigin: `${10 + i * 12}px 28px` }}
              x={6 + i * 12}
              y={h >= 0 ? 28 - h : 28}
              width="8"
              height={Math.abs(h) || 2}
              rx="2.5"
              fill={i === 5 ? au : h >= 0 ? g : "#ff5d5d"}
            />
          ))}
          <path d="M10 38 L22 34 L34 29 L46 21 L58 13 L70 8 L82 15 L94 23" {...common} stroke={a} strokeWidth="1.8" strokeOpacity=".75" />
          <circle className="tg-pulse" cx="70" cy="8" r="3" fill={au} />
        </svg>
      );
    case "stamp":
      return (
        <svg viewBox="0 0 100 56" className="tg-svg">
          {/* Horological precision dial */}
          <circle cx="50" cy="28" r="24" {...common} stroke="rgba(45,212,255,.35)" strokeWidth="1.5" />
          <circle cx="50" cy="28" r="21" {...common} stroke={au} strokeWidth="1.2" strokeDasharray="1.5 5.1" strokeOpacity=".75" />
          <circle cx="50" cy="28" r="15" {...common} stroke={track} strokeWidth="1" />
          <g className="tg-hand" style={{ transformOrigin: "50px 28px" }}>
            <path d="M50 12 L50 28 L61 34" {...common} stroke="#f4f5f7" strokeWidth="2.8" />
          </g>
          <circle cx="50" cy="28" r="3.2" fill={au} />
        </svg>
      );
    case "check":
      return (
        <svg viewBox="0 0 100 56" className="tg-svg">
          <defs>
            <linearGradient id="tg-shield-fill" x1="22" y1="4" x2="78" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#1e3a5f" stopOpacity=".9" />
              <stop offset="1" stopColor="#081221" stopOpacity=".96" />
            </linearGradient>
            <linearGradient id="tg-shield-rim" x1="22" y1="4" x2="78" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#fff2c2" />
              <stop offset="0.5" stopColor={au} />
              <stop offset="1" stopColor={g} />
            </linearGradient>
            <linearGradient id="tg-check-stroke" x1="36" y1="36" x2="66" y2="16" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor={a} />
              <stop offset="0.5" stopColor={g} />
              <stop offset="1" stopColor="#fff2c2" />
            </linearGradient>
          </defs>
          {/* Faceted obsidian-gold shield */}
          <path
            className="tg-shield"
            d="M50 3 L78 13 L78 30 C78 43 64 51 50 54 C36 51 22 43 22 30 L22 13 Z"
            fill="url(#tg-shield-fill)"
            stroke="url(#tg-shield-rim)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M50 8 L72 16 V29 C72 39 61 46 50 49 C39 46 28 39 28 29 V16 Z"
            fill="none"
            stroke="rgba(45,212,255,.28)"
            strokeWidth="1"
          />
          {/* Subtle backtest equity curve etched inside shield */}
          <path d="M30 35 L39 31 L46 33 L55 24 L62 26 L70 18" {...common} stroke={a} strokeOpacity=".35" strokeWidth="1.4" />
          {/* Precision verified checkmark */}
          <path className="tg-check" d="M37 29 L46 38 L64 19" {...common} stroke="url(#tg-check-stroke)" strokeWidth="4" />
          <circle className="tg-pulse" cx="64" cy="19" r="2.6" fill={au} />
        </svg>
      );
  }
}
