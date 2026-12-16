import type React from "react";
import { Link } from "react-router-dom";
import { avatarHue, tickerOf } from "../lib/format";
import { verdictClass, verdictColor, verdictLabel, verdictShort } from "../lib/quant";
import type { Verdict } from "../types/market";

export function BrandLogo({
  compact = false,
  size = "header",
  onClick,
}: {
  compact?: boolean;
  size?: "header" | "footer";
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  const iconPx = size === "footer" ? 24 : 36;
  return (
    <Link className={`brand ${compact ? "brand-compact" : ""} ${size === "footer" ? "brand-footer" : ""}`} to="/" onClick={onClick} aria-label="Caveat Emptor welcome page">
      <span className="brand-mark-svg" aria-hidden="true">
        <svg viewBox="0 0 64 64" width={iconPx} height={iconPx} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="sd-bg" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#12304a" />
              <stop offset="1" stopColor="#070b12" />
            </linearGradient>
            <linearGradient id="sd-line" x1="14" y1="48" x2="50" y2="16" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#2dd4ff" />
              <stop offset="1" stopColor="#3ddc97" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#sd-bg)" />
          <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="15.25" fill="none" stroke="#a4c1dd" strokeOpacity=".22" strokeWidth="1.5" />
          <path d="M43 21 A15 15 0 1 0 43 43" fill="none" stroke="url(#sd-line)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <circle className="sd-node-pulse" cx="43" cy="21" r="7.5" fill="#3ddc97" fillOpacity=".18" />
          <circle cx="43" cy="21" r="4.2" fill="#3ddc97" />
        </svg>
      </span>
      {!compact && (
        <span className="brand-lockup">
          <span className="brand-name">
            Caveat <span className="brand-name-accent">Emptor</span>
          </span>
          <span className="brand-sub">Indian market intelligence, without the noise.</span>
        </span>
      )}
    </Link>
  );
}

/** Consistent 1.75px precision SVG icon library for terminal navigation and tools. */
export type NavIconName =
  | "overview"
  | "heatmap"
  | "workbench"
  | "screener"
  | "portfolio"
  | "research"
  | "about"
  | "search"
  | "sun"
  | "moon"
  | "expand"
  | "collapse"
  | "download"
  | "compare"
  | "markets"
  | "more";

export function NavIcon({ name, size = 16 }: { name: NavIconName; size?: number }) {
  switch (name) {
    case "overview":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="8" height="8" rx="2" />
          <rect x="13" y="3" width="8" height="5" rx="2" />
          <rect x="13" y="10" width="8" height="11" rx="2" />
          <rect x="3" y="13" width="8" height="8" rx="2" />
        </svg>
      );
    case "markets":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 17l5-5 4 3 7-8" />
          <path d="M16 7h3v3" />
          <path d="M3 20h18" />
        </svg>
      );
    case "more":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="6" cy="12" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="18" cy="12" r="1.5" />
        </svg>
      );
    case "heatmap":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2.5" />
          <path d="M3 10h18M10 10v11M15 3v7" />
        </svg>
      );
    case "workbench":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 19h18M7 15v-4M7 7v1M12 16v-7M17 13v-6" />
          <rect x="5.5" y="8" width="3" height="3" rx="0.7" />
          <rect x="10.5" y="9" width="3" height="4" rx="0.7" />
          <rect x="15.5" y="7" width="3" height="4" rx="0.7" />
        </svg>
      );
    case "screener":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h10" />
          <circle cx="17" cy="18" r="2.2" />
        </svg>
      );
    case "portfolio":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="6" width="18" height="14" rx="2.5" />
          <path d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V6M3 12h18" />
        </svg>
      );
    case "research":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 18l5.5-5.5 4 3.5L20 7" />
          <path d="M16 7h4v4" />
        </svg>
      );
    case "about":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
      );
    case "search":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      );
    case "sun":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      );
    case "moon":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
        </svg>
      );
    case "expand":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" />
        </svg>
      );
    case "collapse":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16" />
        </svg>
      );
    case "download":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12m0 0l-4.5-4.5M12 15l4.5-4.5M4 19h16" />
        </svg>
      );
    case "compare":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 17l5-5 4 4 9-9M15 7h6v6" />
        </svg>
      );
  }
}

export function OwnerCrest({ initials, variant = "primary" }: { initials: "VP" | "VT"; variant?: "primary" | "secondary" }) {
  return (
    <span className={`owner-crest owner-crest-${variant}`} aria-hidden="true">
      {initials === "VP" ? (
        <svg viewBox="0 0 96 96" width="72" height="72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="vp-g" x1="0" y1="0" x2="96" y2="96" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#2dd4ff" />
              <stop offset="1" stopColor="#7c5cff" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="44" fill="#0d1724" />
          <circle cx="48" cy="48" r="44" fill="none" stroke="url(#vp-g)" strokeWidth="3" strokeLinecap="round" strokeDasharray="230 46" transform="rotate(-70 48 48)" />
          <circle cx="48" cy="48" r="36" fill="none" stroke="#a4c1dd" strokeOpacity=".15" />
          <circle cx="82" cy="26" r="4" fill="#7c5cff" />
          <text x="48" y="58" textAnchor="middle" fontFamily="Sora, Inter Variable, system-ui, sans-serif" fontWeight="700" fontSize="30" letterSpacing="-1" fill="#eef4fa">
            VP
          </text>
        </svg>
      ) : (
        <svg viewBox="0 0 96 96" width="72" height="72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="vt-g" x1="8" y1="4" x2="88" y2="92" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#3ddc97" />
              <stop offset="1" stopColor="#2dd4ff" />
            </linearGradient>
          </defs>
          <path d="M48 4 L88 26 V70 L48 92 L8 70 V26 Z" fill="#0d1724" stroke="url(#vt-g)" strokeWidth="3" strokeLinejoin="round" />
          <path d="M48 14 L79 31 V65 L48 82 L17 65 V31 Z" fill="none" stroke="#a4c1dd" strokeOpacity=".14" />
          <path d="M48 4 V14 M88 26 L79 31 M88 70 L79 65 M48 92 V82 M8 70 L17 65 M8 26 L17 31" stroke="url(#vt-g)" strokeWidth="2" strokeLinecap="round" />
          <text x="48" y="58" textAnchor="middle" fontFamily="Sora, Inter Variable, system-ui, sans-serif" fontWeight="700" fontSize="30" letterSpacing="-1" fill="#eef4fa">
            VT
          </text>
        </svg>
      )}
    </span>
  );
}

export function StarIcon({ filled, size = 20 }: { filled: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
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
      <span className="ring-in" style={{ fontSize: Math.max(12, Math.round(size * 0.36)) }}>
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
      {full ? verdictLabel(verdict) : verdictShort(verdict)}
      {prelim ? "*" : ""}
    </span>
  );
}

export function StockAvatar({ symbol }: { symbol: string }) {
  const hue = avatarHue(symbol);
  const ticker = tickerOf(symbol);
  const chars = ticker.length <= 3 ? ticker : ticker.slice(0, 2);
  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{
        background: `linear-gradient(155deg, hsla(${hue}, 42%, 28%, 0.55), hsla(${(hue + 24) % 360}, 48%, 18%, 0.72))`,
        borderColor: `hsla(${hue}, 58%, 58%, 0.30)`,
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.08)",
        color: `hsl(${hue}, 78%, 84%)`,
        letterSpacing: chars.length === 3 ? "-0.04em" : "-0.02em",
      }}
    >
      {chars}
    </span>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: "up" | "down" | "flat" }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${tone === "up" ? "txt-up" : tone === "down" ? "txt-down" : tone === "flat" ? "txt-flat" : ""}`}>{value}</span>
    </div>
  );
}
