import type React from "react";
import { avatarHue, tickerOf } from "../lib/format";
import { verdictClass, verdictColor, verdictShort } from "../lib/quant";
import type { Verdict } from "../types/market";

export function BrandLogo({
  compact = false,
  onClick,
}: {
  compact?: boolean;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <a className={`brand ${compact ? "brand-compact" : ""}`} href="#market-overview" onClick={onClick}>
      <span className="brand-mark" aria-hidden="true">
        <img src="/brand-mark.png" alt="" width="40" height="40" className="brand-mark-img" decoding="async" />
      </span>
      {!compact && (
        <span className="brand-lockup">
          <span className="brand-name">
            Signal<span className="brand-name-accent">Desk</span>
          </span>
          <span className="brand-sub">India Equity Research</span>
        </span>
      )}
    </a>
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
  | "compare";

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
  const src = initials === "VP" ? "/crest-vp.png" : "/crest-vt.png";
  return (
    <span className={`owner-crest owner-crest-${variant}`} aria-hidden="true">
      <img src={src} alt="" width="64" height="64" className="owner-crest-img" loading="lazy" decoding="async" />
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

export function Stat({ label, value, tone }: { label: string; value: string; tone?: "up" | "down" | "flat" }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${tone === "up" ? "txt-up" : tone === "down" ? "txt-down" : tone === "flat" ? "txt-flat" : ""}`}>{value}</span>
    </div>
  );
}
