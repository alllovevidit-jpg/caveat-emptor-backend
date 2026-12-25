import type React from "react";
import { useId } from "react";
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
  const uid = useId().replace(/:/g, "");
  const bgId = `ce-bg-${uid}`;
  const platId = `ce-plat-${uid}`;
  const lineId = `ce-line-${uid}`;
  return (
    <Link className={`brand ${compact ? "brand-compact" : ""} ${size === "footer" ? "brand-footer" : ""}`} to="/" onClick={onClick} aria-label="Caveat Emptor welcome page">
      <span className="brand-mark-svg" aria-hidden="true">
        <svg viewBox="0 0 64 64" width={iconPx} height={iconPx} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#121c2c" />
              <stop offset="1" stopColor="#070b12" />
            </linearGradient>
            <linearGradient id={platId} x1="14" y1="14" x2="42" y2="50" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#f4f5f7" />
              <stop offset="1" stopColor="#94a3b8" />
            </linearGradient>
            <linearGradient id={lineId} x1="28" y1="46" x2="50" y2="18" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#2dd4ff" />
              <stop offset="1" stopColor="#e3c567" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill={`url(#${bgId})`} stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
          <path d="M36 17 H22 L15 24 V40 L22 47 H36" fill="none" stroke={`url(#${platId})`} strokeWidth="3.6" strokeLinecap="square" strokeLinejoin="miter" />
          <path d="M32 32 H49 M37 23 H49 M37 41 H49" fill="none" stroke={`url(#${lineId})`} strokeWidth="3.6" strokeLinecap="square" />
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
        <svg viewBox="0 0 96 96" width="76" height="76" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <radialGradient id="vp-bg" cx="40%" cy="30%" r="70%">
              <stop offset="0" stopColor="#1b3454" />
              <stop offset="0.65" stopColor="#0a1220" />
              <stop offset="1" stopColor="#05080f" />
            </radialGradient>
            <linearGradient id="vp-gold" x1="12" y1="8" x2="84" y2="88" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#f7e7a6" />
              <stop offset="0.48" stopColor="#e3c567" />
              <stop offset="1" stopColor="#2dd4ff" />
            </linearGradient>
          </defs>
          {/* Outer compass ring + cardinal ticks */}
          <circle cx="48" cy="48" r="44" fill="url(#vp-bg)" stroke="url(#vp-gold)" strokeWidth="1.6" strokeOpacity=".55" />
          <circle cx="48" cy="48" r="39" fill="none" stroke="url(#vp-gold)" strokeWidth="1" strokeDasharray="2 5" strokeOpacity=".4" />
          {/* Inner architectural shield */}
          <path d="M48 14 L77 25 V47 C77 65 63 76 48 83 C33 76 19 65 19 47 V25 Z" fill="#0c1626" fillOpacity=".9" stroke="url(#vp-gold)" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="48,7 52,11 48,15 44,11" fill="#e3c567" />
          {/* Sculptural interlocked VP monogram */}
          <path d="M28 35 L37.5 60 L47 35" fill="none" stroke="url(#vp-gold)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M52 60 V35 H62.5 a8 8 0 0 1 0 16 H52" fill="none" stroke="url(#vp-gold)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="33" y1="68" x2="63" y2="68" stroke="#2dd4ff" strokeWidth="1.4" strokeOpacity=".55" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 96 96" width="76" height="76" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <radialGradient id="vt-bg" cx="40%" cy="30%" r="70%">
              <stop offset="0" stopColor="#143242" />
              <stop offset="0.65" stopColor="#0a131e" />
              <stop offset="1" stopColor="#05080f" />
            </radialGradient>
            <linearGradient id="vt-gold" x1="10" y1="8" x2="86" y2="88" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#f7e7a6" />
              <stop offset="0.48" stopColor="#e3c567" />
              <stop offset="1" stopColor="#3ddc97" />
            </linearGradient>
          </defs>
          {/* Chamfered octagonal outer frame */}
          <path d="M30 4 H66 L92 30 V66 L66 92 H30 L4 66 V30 Z" fill="url(#vt-bg)" stroke="url(#vt-gold)" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M33 11 H63 L85 33 V63 L63 85 H33 L11 63 V33 Z" fill="none" stroke="url(#vt-gold)" strokeWidth="1" strokeOpacity=".35" strokeLinejoin="round" />
          {/* Inner diamond prism */}
          <polygon points="48,14 78,48 48,82 18,48" fill="#0b1724" fillOpacity=".78" stroke="url(#vt-gold)" strokeWidth="1.6" strokeLinejoin="round" />
          <polygon points="48,8 51.5,11.5 48,15 44.5,11.5" fill="#e3c567" />
          {/* Sculptural VT monogram */}
          <path d="M27 36 L36.5 60 L46 36" fill="none" stroke="url(#vt-gold)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M51 36 H69 M60 36 V60" fill="none" stroke="url(#vt-gold)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="48" cy="70" r="2.2" fill="#3ddc97" />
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
