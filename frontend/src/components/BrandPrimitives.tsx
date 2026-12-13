import type React from "react";
import { avatarHue, tickerOf } from "../lib/format";
import { verdictClass, verdictColor, verdictShort } from "../lib/quant";
import type { Verdict } from "../types/market";

export function BrandLogo({ onClick }: { onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <a className="brand" href="#market-overview" onClick={onClick}>
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
          <path
            d="M7.5 23.5V16.5M13 23.5V12.5M18.5 23.5V15M24 23.5V9.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M7 13L13 8.8L18.5 11.8L24.5 6.8"
            stroke="#F1F5F9"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="24.5" cy="6.8" r="2.2" fill="#34D399" />
        </svg>
      </span>
      <span className="brand-lockup">
        <span className="brand-name">SignalDesk</span>
        <span className="brand-sub">India Equity Research</span>
      </span>
    </a>
  );
}

/**
 * Bespoke geometric SVG monogram crest for SignalDesk collaborative owners.
 * Precision bevelled frame, subtle corner alignment ticks, and balanced typography.
 */
export function OwnerCrest({ initials, variant = "primary" }: { initials: "VP" | "VT"; variant?: "primary" | "secondary" }) {
  const gradId = `crest-${initials}-${variant}`;
  const strokeId = `crest-stroke-${initials}-${variant}`;
  return (
    <span className={`owner-crest owner-crest-${variant}`} aria-hidden="true">
      <svg viewBox="0 0 56 56" width="52" height="52" fill="none">
        <defs>
          <linearGradient id={gradId} x1="6" y1="6" x2="50" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={variant === "primary" ? "#1B2E4B" : "#1D2644"} />
            <stop offset="100%" stopColor="#0E1525" />
          </linearGradient>
          <linearGradient id={strokeId} x1="4" y1="4" x2="52" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={variant === "primary" ? "#38BDF8" : "#818CF8"} stopOpacity="0.7" />
            <stop offset="50%" stopColor={variant === "primary" ? "#34D399" : "#38BDF8"} stopOpacity="0.28" />
            <stop offset="100%" stopColor={variant === "primary" ? "#3B82F6" : "#34D399"} stopOpacity="0.5" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="52" height="52" rx="14" fill={`url(#${gradId})`} stroke={`url(#${strokeId})`} strokeWidth="1.5" />
        <rect
          x="6.5"
          y="6.5"
          width="43"
          height="43"
          rx="10"
          stroke="rgba(241, 245, 249, 0.08)"
          strokeWidth="1"
        />
        <path
          d="M11 8.5H14M42 8.5H45M11 47.5H14M42 47.5H45"
          stroke={variant === "primary" ? "#38BDF8" : "#818CF8"}
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <text
          x="28"
          y="29.5"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#F1F5F9"
          fontFamily="'Sora', 'DM Sans', system-ui, sans-serif"
          fontSize="17"
          fontWeight="700"
          letterSpacing="0.06em"
        >
          {initials}
        </text>
      </svg>
    </span>
  );
}

export function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path
        d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8L12 3.2z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ScoreRing({ score, verdict, size = 34 }: { score: number; verdict: Verdict; size?: number }) {
  const style = {
    width: size,
    height: size,
    background: `conic-gradient(${verdictColor(verdict)} ${score * 3.6}deg, rgba(148,163,184,0.14) 0)`,
  } as React.CSSProperties;
  return (
    <span className="ring" style={style} title={`Quant score ${score} out of 99`}>
      <span className="ring-in" style={{ fontSize: size * 0.34 }}>
        {score}
      </span>
    </span>
  );
}

export function VerdictChip({ verdict, full, prelim }: { verdict: Verdict; full?: boolean; prelim?: boolean }) {
  return (
    <span
      className={`vchip ${verdictClass(verdict)} ${prelim ? "vchip-prelim" : ""}`}
      title={prelim ? "Preliminary: based on today's price action only" : undefined}
    >
      {full ? verdict : verdictShort(verdict)}
      {prelim ? "*" : ""}
    </span>
  );
}

export function StockAvatar({ symbol }: { symbol: string }) {
  const hue = avatarHue(symbol);
  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{
        background: `linear-gradient(145deg, hsla(${hue}, 62%, 44%, 0.28), hsla(${(hue + 38) % 360}, 68%, 34%, 0.4))`,
        borderColor: `hsla(${hue}, 70%, 62%, 0.34)`,
        color: `hsl(${hue}, 82%, 82%)`,
      }}
    >
      {tickerOf(symbol).slice(0, 2)}
    </span>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: "up" | "down" }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${tone === "up" ? "txt-up" : tone === "down" ? "txt-down" : ""}`}>{value}</span>
    </div>
  );
}
