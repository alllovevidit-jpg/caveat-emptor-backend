import { useEffect, useId, useMemo, useState } from "react";
import { computeMarketClockState, useMarketClock, type DisplayTz } from "../lib/marketClock";
import { triggerHaptic } from "../lib/haptics";
import "./market-chronograph.css";

const TZ_ORDER: DisplayTz[] = ["IST", "UTC", "EST", "GMT"];

const TIME_PRESETS: Array<{ label: string; istMins: number | null }> = [
  { label: "Live", istMins: null },
  { label: "Pre 09:00", istMins: 9 * 60 + 2 },
  { label: "Bell 09:15", istMins: 9 * 60 + 15 },
  { label: "Overlap", istMins: 14 * 60 },
  { label: "Power Hr", istMins: 15 * 60 + 5 },
  { label: "Close", istMins: 15 * 60 + 35 },
  { label: "US 20:30", istMins: 20 * 60 + 30 },
];

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const delta = ((endDeg - startDeg) % 360 + 360) % 360;
  const s = polar(cx, cy, r, startDeg);
  const e = polar(cx, cy, r, startDeg + delta);
  const large = delta > 180 ? 1 : 0;
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

/** Builds a Date on the next weekday matching target IST minutes (for clean time-travel simulation). */
function makeSimulatedDate(liveNow: Date, targetIstMins: number): Date {
  const d = new Date(liveNow.getTime());
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  }).formatToParts(liveNow);
  const wk = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hr = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const mn = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const sc = Number(parts.find((p) => p.type === "second")?.value ?? 0);
  const curIstMins = hr * 60 + mn;

  // If currently weekend, shift to Monday so time-travel shows live weekday market sessions!
  const weekendShift = wk === "Sat" ? 2 * 86400 : wk === "Sun" ? 86400 : 0;
  const diffSec = (targetIstMins - curIstMins) * 60 - sc + weekendShift;
  d.setTime(liveNow.getTime() + diffSec * 1000);
  return d;
}

/**
 * Layer B — Orbital Solar-Day "Earth Terminator" Market Chronograph.
 * Features:
 *  - Solar day/night conic ring (midnight → dawn → solar noon → dusk)
 *  - Dynamic radar sweep aura anchored to the NOW hand
 *  - Interactive Time-Travel scrubber (drag/scrub anywhere on dial or tap presets)
 *  - DST-aware concentric global rings + NSE × London overlap bridge + glowing beacons
 */
export function MarketChronograph({ inSheet = false }: { inSheet?: boolean }) {
  const liveClk = useMarketClock();
  const [tz, setTz] = useState<DisplayTz>("IST");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [scrubMins, setScrubMins] = useState<number | null>(null);
  const uid = useId().replace(/:/g, "");

  const isSim = scrubMins !== null;
  const clk = useMemo(
    () => (scrubMins === null ? liveClk : computeMarketClockState(makeSimulatedDate(liveClk.now, scrubMins))),
    [liveClk, scrubMins]
  );

  const nextTz = () => {
    triggerHaptic("select");
    setTz((cur) => TZ_ORDER[(TZ_ORDER.indexOf(cur) + 1) % TZ_ORDER.length]);
  };

  const cx = 140;
  const cy = 140;
  const nseArc = clk.arcs.find((a) => a.id === "nse")!;
  const tyoArc = clk.arcs.find((a) => a.id === "tse")!;
  const ldnArc = clk.arcs.find((a) => a.id === "lse")!;
  const nycArc = clk.arcs.find((a) => a.id === "nyse")!;
  const handStart = polar(cx, cy, 80, clk.handAngle);
  const tip = polar(cx, cy, 118, clk.handAngle);
  const sunPos = polar(cx, cy, 134, clk.handAngle);
  const isDaylight = clk.istMins >= 6 * 60 && clk.istMins < 18 * 60;

  const timeFull = clk.fmtTime(tz);
  const hhmm = timeFull.slice(0, 5);
  const ss = timeFull.slice(6, 8);

  const ringOpacity = (id: string, isOpen: boolean) => {
    if (focusId) return focusId === id ? 1 : 0.16;
    return isOpen ? 1 : 0.4;
  };

  return (
    <section className="mc-card" aria-label="Orbital 24-hour market chronograph">
      <header className="mc-card-head" style={inSheet ? { paddingRight: 40 } : undefined}>
        <div className="mc-card-title">
          <span className="mc-kicker">
            <i
              className={`mc-kicker-dot ${isSim ? "is-sim" : clk.phase.code === "LIVE" ? "is-live" : ""}`}
              aria-hidden="true"
            />
            {isSim ? "Time-Travel Preview" : "Orbital Chronograph · 24H"}
          </span>
          <span className="mc-sub">
            {isSim ? "Session preview · Tap ● LIVE to return" : "IST-anchored · DST-aware global rings"}
          </span>
        </div>
        <div className="mc-head-btns">
          {isSim && (
            <button
              type="button"
              className="mc-live-reset"
              onClick={() => {
                triggerHaptic("select");
                setScrubMins(null);
              }}
            >
              ● LIVE
            </button>
          )}
          <button type="button" className="mc-tz-toggle" onClick={nextTz} title="Switch timezone">
            {tz} ↻
          </button>
        </div>
      </header>

      {/* Solar-Day Orbital Dial */}
      <div className="mc-dial-wrap">
        {/* Solar Day/Night Horizon Band */}
        <div className="mc-solar-ring" aria-hidden="true" />
        {/* Radar Sweep Aura Following NOW Hand */}
        <div
          className="mc-radar-sweep"
          style={{ transform: `rotate(${clk.handAngle}deg)` }}
          aria-hidden="true"
        />

        <svg className="mc-dial-svg" viewBox="-12 -12 304 304" role="img" aria-label={`${timeFull} ${tz}, ${clk.phase.label}`}>
          <defs>
            <linearGradient id={`mc-bz-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#465773" />
              <stop offset="48%" stopColor="#121a28" />
              <stop offset="100%" stopColor="#2a374c" />
            </linearGradient>
            <radialGradient id={`mc-well-${uid}`} cx="50%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#122036" stopOpacity="0.65" />
              <stop offset="72%" stopColor="#070d18" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#04070e" />
            </radialGradient>
            <filter id={`mc-glow-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="2.8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Machined Titanium Bezel */}
          <circle cx={cx} cy={cy} r="134" fill="none" stroke={`url(#mc-bz-${uid})`} strokeWidth="4.5" />
          <circle cx={cx} cy={cy} r="129" fill={`url(#mc-well-${uid})`} />

          {/* Base concentric tracks */}
          <circle cx={cx} cy={cy} r="118" fill="none" stroke="rgba(255,255,255,0.065)" strokeWidth="10" />
          <circle cx={cx} cy={cy} r="102" fill="none" stroke="rgba(255,255,255,0.048)" strokeWidth="6.5" />
          <circle cx={cx} cy={cy} r="89" fill="none" stroke="rgba(255,255,255,0.042)" strokeWidth="6.5" />
          <circle cx={cx} cy={cy} r="76" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.8" strokeDasharray="2 4" />

          {/* 48 precision half-hour/hour ticks */}
          {Array.from({ length: 48 }, (_, i) => {
            const isHour = i % 2 === 0;
            const isMajor = i % 12 === 0;
            const ang = i * 7.5;
            const p1 = polar(cx, cy, isMajor ? 123.5 : isHour ? 125.5 : 126.5, ang);
            const p2 = polar(cx, cy, isMajor ? 131 : 129, ang);
            return (
              <line
                key={i}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isMajor ? "rgba(235,244,255,0.8)" : isHour ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.11)"}
                strokeWidth={isMajor ? 1.8 : 0.9}
                strokeLinecap="round"
              />
            );
          })}

          {/* Cardinal IST Numerals */}
          <text x={cx} y="-2" textAnchor="middle" fill="#8fa5bd" fontSize="9.5" fontFamily="ui-monospace, monospace">00h</text>
          <text x="280" y={cy + 3} textAnchor="start" fill="#e5b870" fontSize="9.5" fontFamily="ui-monospace, monospace">06</text>
          <text x={cx} y="288" textAnchor="middle" fill="#8ad8f5" fontSize="9.5" fontFamily="ui-monospace, monospace">12h</text>
          <text x="-2" y={cy + 3} textAnchor="end" fill="#b79bf2" fontSize="9.5" fontFamily="ui-monospace, monospace">18</text>

          {/* Outer Ring: NSE Pre-Open / Core / Post-Close */}
          <path
            d={arcPath(cx, cy, 118, clk.preOpenArc.startAngle, clk.preOpenArc.endAngle)}
            fill="none"
            stroke="#e5c158"
            strokeWidth="10"
            strokeOpacity={ringOpacity("nse", true) * 0.65}
            strokeDasharray="3 2"
            className="mc-ring-arc"
          />
          <path
            d={arcPath(cx, cy, 118, nseArc.startAngle, nseArc.endAngle)}
            fill="none"
            stroke="#e5c158"
            strokeWidth={focusId === "nse" || nseArc.isOpen ? 12 : 10}
            strokeOpacity={ringOpacity("nse", nseArc.isOpen)}
            strokeLinecap="round"
            filter={nseArc.isOpen || focusId === "nse" ? `url(#mc-glow-${uid})` : undefined}
            className="mc-ring-arc"
          />
          <path
            d={arcPath(cx, cy, 118, clk.postCloseArc.startAngle, clk.postCloseArc.endAngle)}
            fill="none"
            stroke="#2dd4ff"
            strokeWidth="8"
            strokeOpacity={ringOpacity("nse", true) * 0.65}
            className="mc-ring-arc"
          />

          {/* Overlap Highlight Bridge (NSE × London) */}
          {clk.overlapArc && (
            <path
              d={arcPath(cx, cy, 110, clk.overlapArc.startAngle, clk.overlapArc.endAngle)}
              fill="none"
              stroke="#ffeaab"
              strokeWidth={clk.overlapArc.active ? 3.2 : 2.1}
              strokeOpacity={clk.overlapArc.active ? 0.98 : 0.38}
              strokeLinecap="round"
            />
          )}

          {/* Middle Ring: Tokyo (TYO) + London (LDN) */}
          <path
            d={arcPath(cx, cy, 102, tyoArc.startAngle, tyoArc.endAngle)}
            fill="none"
            stroke={tyoArc.color}
            strokeWidth={focusId === "tse" || tyoArc.isOpen ? 8 : 6.5}
            strokeOpacity={ringOpacity("tse", tyoArc.isOpen)}
            strokeLinecap="round"
            filter={tyoArc.isOpen || focusId === "tse" ? `url(#mc-glow-${uid})` : undefined}
            className="mc-ring-arc"
          />
          <path
            d={arcPath(cx, cy, 102, ldnArc.startAngle, ldnArc.endAngle)}
            fill="none"
            stroke={ldnArc.color}
            strokeWidth={focusId === "lse" || ldnArc.isOpen ? 8 : 6.5}
            strokeOpacity={ringOpacity("lse", ldnArc.isOpen)}
            strokeLinecap="round"
            filter={ldnArc.isOpen || focusId === "lse" ? `url(#mc-glow-${uid})` : undefined}
            className="mc-ring-arc"
          />

          {/* Inner Ring: New York (NYSE) */}
          <path
            d={arcPath(cx, cy, 89, nycArc.startAngle, nycArc.endAngle)}
            fill="none"
            stroke={nycArc.color}
            strokeWidth={focusId === "nyse" || nycArc.isOpen ? 8 : 6.5}
            strokeOpacity={ringOpacity("nyse", nycArc.isOpen)}
            strokeLinecap="round"
            filter={nycArc.isOpen || focusId === "nyse" ? `url(#mc-glow-${uid})` : undefined}
            className="mc-ring-arc"
          />

          {/* Precision bezel marker needle (starts outside center readout so zero collision) */}
          <line
            x1={handStart.x}
            y1={handStart.y}
            x2={tip.x}
            y2={tip.y}
            stroke={isSim ? "rgba(45, 212, 255, 0.9)" : "rgba(45, 212, 255, 0.72)"}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx={tip.x}
            cy={tip.y}
            r="5"
            fill={isSim ? "#ffffff" : "#2dd4ff"}
            stroke="#040912"
            strokeWidth="1.8"
            filter={`url(#mc-glow-${uid})`}
            className="mc-beacon"
          />

          {/* Orbiting Solar / Lunar Beacon on outer titanium bezel */}
          <circle
            cx={sunPos.x}
            cy={sunPos.y}
            r="4.2"
            fill={isDaylight ? "#ffe184" : "#9ec5ff"}
            filter={`url(#mc-glow-${uid})`}
          />
        </svg>

        {/* Big Center Time Readout */}
        <div className="mc-dial-center">
          {isSim && <span className="mc-sim-tag">Simulated</span>}
          <span className="mc-big-time">
            {hhmm}
            <span className="mc-big-sec">:{ss}</span>
          </span>
          <span className="mc-tz-label">{tz}</span>
          <span className={`mc-phase-badge is-${clk.phase.code.toLowerCase()}`}>
            {clk.phase.code}
          </span>
          <span className="mc-center-cd">
            {clk.phase.nextLabel} {clk.phase.nextCountdown}
          </span>
        </div>
      </div>

      {/* Time-Travel Quick Preset Pills */}
      <div className="mc-presets" role="group" aria-label="Time-travel market day presets">
        {TIME_PRESETS.map((p) => {
          const active = p.istMins === null ? scrubMins === null : scrubMins === p.istMins;
          return (
            <button
              key={p.label}
              type="button"
              className={`mc-preset-btn ${active ? "is-active" : ""}`}
              onClick={() => {
                triggerHaptic("select");
                setScrubMins(p.istMins);
              }}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Prev → Current → Next Indian Phase Strip */}
      <div className="mc-phases" aria-label="NSE trading phases">
        <div className="mc-pstep">
          <span>Prev</span>
          <strong>{clk.phase.prev}</strong>
        </div>
        <div className="mc-pstep is-now">
          <span>Now</span>
          <strong>{clk.phase.label}</strong>
        </div>
        <div className="mc-pstep">
          <span>Next</span>
          <strong>{clk.phase.next}</strong>
        </div>
      </div>

      {/* Interactive Global Exchange Legend */}
      <div className="mc-legend">
        {clk.arcs.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`mc-leg-item ${a.isOpen ? "is-open" : ""} ${focusId === a.id ? "is-focused" : ""}`}
            onMouseEnter={() => setFocusId(a.id)}
            onMouseLeave={() => setFocusId(null)}
            onClick={() => {
              triggerHaptic("select");
              setFocusId((cur) => (cur === a.id ? null : a.id));
            }}
            title={`${a.label}: ${a.istRange}`}
          >
            <span
              className="mc-leg-dot"
              style={{
                background: a.isOpen ? a.color : `${a.color}66`,
                boxShadow: a.isOpen ? `0 0 8px ${a.color}` : undefined,
              }}
            />
            <span className="mc-leg-name">{a.short}</span>
            <span className="mc-leg-time">{a.isOpen ? "OPEN" : a.isWeekend ? "WKND" : "CLSD"}</span>
          </button>
        ))}
      </div>

      {clk.overlapArc && (
        <div className={`mc-overlap-pill ${clk.overlapArc.active ? "is-active" : ""}`}>
          ⚡ {clk.overlapArc.label}
          {clk.overlapArc.active ? " · ACTIVE" : ""}
        </div>
      )}
    </section>
  );
}

/**
 * Layer A — Always-visible ambient clock pill in the top header ribbon.
 * Opens the full Orbital 24H Market Chronograph modal/sheet from ANY page.
 */
export function HeaderClockPill() {
  const clk = useMarketClock();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={`mc-pill is-${clk.phase.code.toLowerCase()}`}
        onClick={() => {
          triggerHaptic("select");
          setOpen(true);
        }}
        title={`${clk.phase.label} — ${clk.phase.nextLabel} ${clk.phase.nextCountdown}. Click to open Orbital Market Chronograph.`}
        aria-label={`Open orbital market chronograph. ${clk.fmtTime("IST")} IST, ${clk.phase.short}.`}
      >
        <span className="mc-pill-dot" aria-hidden="true" />
        <span className="mc-pill-time">{clk.fmtTime("IST")} IST</span>
        <span className="mc-pill-sub">{clk.phase.short}</span>
      </button>

      {open && (
        <div
          className="mc-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Orbital Market Chronograph"
          onClick={() => setOpen(false)}
        >
          <div className="mc-sheet" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="mc-sheet-close"
              onClick={() => setOpen(false)}
              aria-label="Close Market Chronograph"
            >
              ✕
            </button>
            <MarketChronograph inSheet />
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Slim persistent context bar displayed beneath the header on EVERY route
 * except /desk (where the full Orbital Chronograph is already visible).
 * Click anywhere on the bar to open the full 24H Chronograph modal/bottom-sheet.
 */
export function SessionMiniBar() {
  const clk = useMarketClock();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const cues = clk.arcs.filter((a) => a.id !== "nse");

  return (
    <>
      <button
        type="button"
        className={`mc-minibar is-${clk.phase.code.toLowerCase()}`}
        onClick={() => {
          triggerHaptic("select");
          setOpen(true);
        }}
        aria-label={`Market session status: ${clk.phase.code}, ${clk.fmtTime("IST")} IST, ${clk.phase.nextLabel} ${clk.phase.nextCountdown}. Tap for full chronograph.`}
      >
        <span className="mc-mb-left">
          <span className={`mc-mb-phase is-${clk.phase.code.toLowerCase()}`}>
            <i aria-hidden="true" />
            {clk.phase.code}
          </span>
          <strong className="mc-mb-time">{clk.fmtTime("IST")} IST</strong>
          <span className="mc-mb-cd">
            {clk.phase.nextLabel} <em>{clk.phase.nextCountdown}</em>
          </span>
        </span>
        <span className="mc-mb-right">
          {clk.overlapArc?.active && (
            <span className="mc-mb-ov">⚡ NSE × LDN</span>
          )}
          <span className="mc-mb-cues" aria-hidden="true">
            {cues.map((g) => (
              <span key={g.id} className={`mc-mb-cue ${g.isOpen ? "is-open" : ""}`}>
                <i style={g.isOpen ? { background: g.color, boxShadow: `0 0 6px ${g.color}` } : undefined} />
                {g.short}
              </span>
            ))}
          </span>
          <span className="mc-mb-cta">Dial ↗</span>
        </span>
      </button>

      {open && (
        <div
          className="mc-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Orbital Market Chronograph"
          onClick={() => setOpen(false)}
        >
          <div className="mc-sheet" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="mc-sheet-close"
              onClick={() => setOpen(false)}
              aria-label="Close Market Chronograph"
            >
              ✕
            </button>
            <MarketChronograph inSheet />
          </div>
        </div>
      )}
    </>
  );
}
