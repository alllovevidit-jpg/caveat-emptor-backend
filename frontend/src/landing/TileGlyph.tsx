import type { ReactNode } from "react";
import type { Glyph } from "./tileData";

export function TileGlyph({ kind }: { kind: Glyph }): ReactNode {
  const a = "#2dd4ff";
  const g = "#3ddc97";
  const track = "rgba(164,193,221,.22)";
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
      return (
        <svg viewBox="0 0 100 56" preserveAspectRatio="none">
          <path d={`${d} L98 56 L2 56Z`} fill={a} fillOpacity=".12" />
          <path d={d} {...common} stroke={a} strokeWidth="3.2" />
        </svg>
      );
    }
    case "gauge":
      return (
        <svg viewBox="0 0 100 56">
          <path d="M12 52 A38 38 0 0 1 88 52" {...common} stroke={track} strokeWidth="8" />
          <path d="M12 52 A38 38 0 0 1 80 28" {...common} stroke={a} strokeWidth="8" />
          <path d="M50 52 L72 30" {...common} stroke="#eef4fa" strokeWidth="3" />
          <circle cx="50" cy="52" r="4" fill="#eef4fa" />
        </svg>
      );
    case "cross":
      return (
        <svg viewBox="0 0 100 56">
          <path d="M2 42 C25 40 40 30 52 24 S82 12 98 8" {...common} stroke={a} strokeWidth="3.2" />
          <path d="M2 18 C25 22 40 28 52 30 S82 34 98 30" {...common} stroke={g} strokeWidth="3.2" />
          <circle cx="50" cy="27" r="4.5" fill="#eef4fa" />
        </svg>
      );
    case "range":
      return (
        <svg viewBox="0 0 100 56">
          {[14, 36, 58, 80].map((x, i) => (
            <g key={x}>
              <path d={`M${x} ${6 + i * 3} L${x} ${50 - i * 2}`} {...common} stroke={track} strokeWidth="2" />
              <rect x={x - 6} y={16 + i * 2} width="12" height={20 - i * 2} rx="3" fill={i % 2 ? g : a} />
            </g>
          ))}
        </svg>
      );
    case "ring":
      return (
        <svg viewBox="0 0 100 56">
          <circle cx="50" cy="28" r="22" {...common} stroke={track} strokeWidth="9" />
          <circle cx="50" cy="28" r="22" {...common} stroke={g} strokeWidth="9" pathLength="100" strokeDasharray="58 100" transform="rotate(-90 50 28)" />
        </svg>
      );
    case "hist":
      return (
        <svg viewBox="0 0 100 56">
          <path d="M2 28 L98 28" stroke={track} strokeWidth="1.5" />
          {[-14, -8, -2, 6, 14, 20, 12, 4].map((h, i) => (
            <rect key={i} x={6 + i * 12} y={h >= 0 ? 28 - h : 28} width="8" height={Math.abs(h) || 2} rx="2" fill={h >= 0 ? g : "#ff5d5d"} />
          ))}
        </svg>
      );
    case "stamp":
      return (
        <svg viewBox="0 0 100 56">
          <circle cx="50" cy="28" r="22" {...common} stroke={a} strokeWidth="3.2" />
          <path d="M50 14 L50 28 L61 34" {...common} stroke="#eef4fa" strokeWidth="3.2" />
        </svg>
      );
    case "check":
      return (
        <svg viewBox="0 0 100 56">
          <path d="M50 4 L78 14 L78 32 C78 44 64 51 50 54 C36 51 22 44 22 32 L22 14 Z" fill={g} fillOpacity=".16" stroke={g} strokeWidth="3" strokeLinejoin="round" />
          <path d="M38 28 L47 37 L63 19" {...common} stroke="#eef4fa" strokeWidth="4" />
        </svg>
      );
  }
}
