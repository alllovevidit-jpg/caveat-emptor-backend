import { useEffect, useMemo, useState } from "react";

type ClockTz = "IST" | "UTC";

interface SessionDef {
  id: string;
  label: string;
  short: string;
  tz: string;
  color: string;
  /** Local hour+min open/close pairs */
  windows: Array<[number, number, number, number]>;
  preOpen?: [number, number, number, number];
}

const SESSIONS: SessionDef[] = [
  {
    id: "nse",
    label: "NSE India",
    short: "NSE",
    tz: "Asia/Kolkata",
    color: "#e5c158",
    preOpen: [9, 0, 9, 15],
    windows: [[9, 15, 15, 30]],
  },
  {
    id: "tse",
    label: "Tokyo (TSE)",
    short: "TSE",
    tz: "Asia/Tokyo",
    color: "#2dd4ff",
    windows: [[9, 0, 11, 30], [12, 30, 15, 30]],
  },
  {
    id: "lse",
    label: "London (LSE)",
    short: "LSE",
    tz: "Europe/London",
    color: "#9f7aea",
    windows: [[8, 0, 16, 30]],
  },
  {
    id: "nyse",
    label: "New York (NYSE)",
    short: "NYSE",
    tz: "America/New_York",
    color: "#3ddc97",
    windows: [[9, 30, 16, 0]],
  },
];

// Timeline axis spans 24 hours starting at 05:00 IST so Asian open → US close stays unbroken
const AXIS_START_MIN = 5 * 60;
const DAY_MIN = 1440;

function getTzMinutes(now: Date, timeZone: string): { mins: number; isWeekend: boolean; wk: string; offsetMin: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  }).formatToParts(now);

  const wk = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hr = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const min = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const mins = hr * 60 + min;

  // Compute exact UTC offset for DST-accurate projection onto IST axis
  const utcDate = new Date(now.toLocaleString("en-US", { timeZone: "UTC" }));
  const tzDate = new Date(now.toLocaleString("en-US", { timeZone }));
  const offsetMin = Math.round((tzDate.getTime() - utcDate.getTime()) / 60000);

  return { mins, isWeekend: wk === "Sat" || wk === "Sun", wk, offsetMin };
}

function toAxisPct(istMin: number): number {
  let shifted = istMin - AXIS_START_MIN;
  while (shifted < 0) shifted += DAY_MIN;
  shifted = shifted % DAY_MIN;
  return (shifted / DAY_MIN) * 100;
}

function fmtHms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function fmtMinHHMM(minOfDay: number): string {
  const m = ((minOfDay % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function projectSegments(startLocalMin: number, endLocalMin: number, localOffsetMin: number, istOffsetMin: number): Array<{ left: number; width: number }> {
  const startIst = ((startLocalMin - localOffsetMin + istOffsetMin) % DAY_MIN + DAY_MIN) % DAY_MIN;
  const endIst = ((endLocalMin - localOffsetMin + istOffsetMin) % DAY_MIN + DAY_MIN) % DAY_MIN;
  const sPct = toAxisPct(startIst);
  const ePct = toAxisPct(endIst);
  if (ePct > sPct) return [{ left: sPct, width: ePct - sPct }];
  // Wraps past 05:00 IST right edge
  return [
    { left: sPct, width: 100 - sPct },
    ...(ePct > 0.2 ? [{ left: 0, width: ePct }] : []),
  ];
}

export function MarketClockStrip({
  niftyPrice,
  vix,
  advancers,
  decliners,
}: {
  niftyPrice?: number;
  vix?: number;
  advancers: number;
  decliners: number;
}) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [tzMode, setTzMode] = useState<ClockTz>("IST");
  const [expanded, setExpanded] = useState<boolean>(true);
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const state = useMemo(() => {
    const ist = getTzMinutes(now, "Asia/Kolkata");
    const istSec = now.getSeconds();
    const istTotalSec = ist.mins * 60 + istSec;

    const preOpenS = 9 * 60 * 60;
    const openS = (9 * 60 + 15) * 60;
    const closeS = (15 * 60 + 30) * 60;

    let phase: "LIVE" | "PRE-OPEN" | "CLOSED" = "CLOSED";
    let countdownLabel = "";
    let progressPct = 0;

    if (!ist.isWeekend && istTotalSec >= openS && istTotalSec < closeS) {
      phase = "LIVE";
      countdownLabel = `Closes in ${fmtHms(closeS - istTotalSec)}`;
      progressPct = ((istTotalSec - openS) / (closeS - openS)) * 100;
    } else if (!ist.isWeekend && istTotalSec >= preOpenS && istTotalSec < openS) {
      phase = "PRE-OPEN";
      countdownLabel = `Opens in ${fmtHms(openS - istTotalSec)}`;
    } else {
      phase = "CLOSED";
      let daysAhead = 0;
      if (ist.wk === "Sat") daysAhead = 2;
      else if (ist.wk === "Sun") daysAhead = 1;
      else if (ist.wk === "Fri" && istTotalSec >= closeS) daysAhead = 3;
      else if (istTotalSec >= closeS) daysAhead = 1;
      const secsToOpen = daysAhead * 86400 + openS - istTotalSec;
      const nextDay = daysAhead === 0 ? "today" : daysAhead === 1 && ist.wk !== "Sun" ? "tomorrow" : "Mon";
      countdownLabel = `Opens ${nextDay} 09:15 IST · ${fmtHms(secsToOpen)}`;
    }

    const activeNames: string[] = [];
    const tracks = SESSIONS.map((s) => {
      const loc = getTzMinutes(now, s.tz);
      const isOpen =
        !loc.isWeekend &&
        s.windows.some(([sh, sm, eh, em]) => loc.mins >= sh * 60 + sm && loc.mins < eh * 60 + em);
      if (isOpen) activeNames.push(s.short);

      const bars = s.windows.flatMap(([sh, sm, eh, em]) =>
        projectSegments(sh * 60 + sm, eh * 60 + em, loc.offsetMin, ist.offsetMin)
      );
      const preBars = s.preOpen
        ? projectSegments(
            s.preOpen[0] * 60 + s.preOpen[1],
            s.preOpen[2] * 60 + s.preOpen[3],
            loc.offsetMin,
            ist.offsetMin
          )
        : [];

      const [sh, sm] = s.windows[0];
      const [, , eh, em] = s.windows[s.windows.length - 1];
      const istRange = `${fmtMinHHMM(sh * 60 + sm - loc.offsetMin + ist.offsetMin)}–${fmtMinHHMM(eh * 60 + em - loc.offsetMin + ist.offsetMin)} IST`;
      const utcRange = `${fmtMinHHMM(sh * 60 + sm - loc.offsetMin)}–${fmtMinHHMM(eh * 60 + em - loc.offsetMin)} UTC`;

      return { ...s, isOpen, isWeekend: loc.isWeekend, bars, preBars, istRange, utcRange };
    });

    const clockText = new Intl.DateTimeFormat(tzMode === "IST" ? "en-IN" : "en-GB", {
      timeZone: tzMode === "IST" ? "Asia/Kolkata" : "UTC",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(now);

    const nowPct = toAxisPct(ist.mins + istSec / 60);
    return { phase, countdownLabel, progressPct, tracks, activeNames, clockText, nowPct };
  }, [now, tzMode]);

  const adRatio = decliners > 0 ? (advancers / decliners).toFixed(2) : advancers > 0 ? "∞" : "—";
  const vixRegime = vix == null ? "—" : vix < 14 ? "Calm" : vix <= 20 ? "Moderate" : "Elevated";
  const activeTrack = hovered ? state.tracks.find((t) => t.id === hovered) : null;
  const ticks = [0, 3, 6, 9, 12, 15, 18, 21]; // hours from 05:00 IST

  return (
    <section className="ce-clk-shell" aria-label="Live market hours clock and global session timeline">
      {/* Header Row */}
      <div className="ce-clk-head">
        <div className="ce-clk-status">
          <span className={`ce-clk-badge is-${state.phase.toLowerCase()}`}>
            <i aria-hidden="true" />
            {state.phase}
          </span>
          <span className="ce-clk-countdown num">{state.countdownLabel}</span>
          {state.activeNames.length >= 2 && (
            <span className="ce-clk-overlap">
              ⚡ Overlap: {state.activeNames.join(" + ")}
            </span>
          )}
        </div>

        <div className="ce-clk-right">
          <span className="ce-clk-time num">{state.clockText} {tzMode}</span>
          <div className="ce-clk-tz" role="group" aria-label="Clock timezone">
            <button
              type="button"
              className={tzMode === "IST" ? "is-on" : ""}
              onClick={() => setTzMode("IST")}
            >
              IST
            </button>
            <button
              type="button"
              className={tzMode === "UTC" ? "is-on" : ""}
              onClick={() => setTzMode("UTC")}
            >
              UTC
            </button>
          </div>
          <button
            type="button"
            className="ce-clk-toggle"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? "Hide" : "Timeline"}
          </button>
        </div>
      </div>

      {/* Live NSE Intraday Progress Bar (only fills when market is open) */}
      {state.phase === "LIVE" && (
        <div className="ce-clk-dayprog" aria-label="NSE trading session progress">
          <span style={{ width: `${state.progressPct}%` }} />
        </div>
      )}

      {/* 24-Hour Global Session Timeline (IST anchored, live DST aware) */}
      {expanded && (
        <div className="ce-clk-timeline">
          <div className="ce-clk-axis">
            <span className="ce-clk-lbl-spacer" />
            <div className="ce-clk-axis-track">
              {ticks.map((hOffset) => {
                const istH = (5 + hOffset) % 24;
                const display = tzMode === "IST" ? fmtMinHHMM(istH * 60) : fmtMinHHMM(istH * 60 - 330);
                return (
                  <span key={hOffset} style={{ left: `${(hOffset / 24) * 100}%` }}>
                    {display.slice(0, 2)}h
                  </span>
                );
              })}
            </div>
          </div>

          <div className="ce-clk-rows">
            {state.tracks.map((t) => (
              <div
                key={t.id}
                className={`ce-clk-row ${t.isOpen ? "is-open" : ""}`}
                onMouseEnter={() => setHovered(t.id)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => setHovered((cur) => (cur === t.id ? null : t.id))}
              >
                <div className="ce-clk-mkt">
                  <i style={{ background: t.isOpen ? t.color : "rgba(255,255,255,0.22)" }} />
                  <span className="ce-clk-mkt-full">{t.label}</span>
                  <span className="ce-clk-mkt-short">{t.short}</span>
                </div>
                <div className="ce-clk-bar-area">
                  {t.preBars.map((b, i) => (
                    <span
                      key={`pre-${i}`}
                      className="ce-clk-seg is-pre"
                      style={{ left: `${b.left}%`, width: `${b.width}%` }}
                    />
                  ))}
                  {t.bars.map((b, i) => (
                    <span
                      key={`core-${i}`}
                      className={`ce-clk-seg ${t.isOpen ? "is-live" : ""}`}
                      style={{
                        left: `${b.left}%`,
                        width: `${b.width}%`,
                        background: t.isOpen ? t.color : `${t.color}38`,
                        borderColor: t.isOpen ? t.color : `${t.color}66`,
                      }}
                    />
                  ))}
                  <span
                    className="ce-clk-now"
                    style={{ left: `${state.nowPct}%` }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="ce-clk-foot">
            {activeTrack ? (
              <span>
                <strong>{activeTrack.label}</strong>: {activeTrack.istRange} · {activeTrack.utcRange} ·{" "}
                <em>{activeTrack.isOpen ? "Open now" : activeTrack.isWeekend ? "Weekend closed" : "Closed"}</em>
              </span>
            ) : (
              <span>Hover or tap any exchange row for exact IST / UTC hours (DST-aware).</span>
            )}
          </div>
        </div>
      )}

      {/* Compact Market Context Strip */}
      <div className="ce-nri-strip ce-nri-strip--flush">
        <div className="ce-nri-cell">
          <span className="ce-nri-k">NIFTY 50</span>
          <strong className="num">
            {niftyPrice ? niftyPrice.toLocaleString("en-IN", { maximumFractionDigits: 1 }) : "—"}
          </strong>
        </div>
        <div className="ce-nri-cell">
          <span className="ce-nri-k">India VIX</span>
          <strong className="num">
            {vix != null ? `${vix.toFixed(1)}` : "—"} <small>{vixRegime}</small>
          </strong>
        </div>
        <div className="ce-nri-cell">
          <span className="ce-nri-k">Breadth (A/D)</span>
          <strong className="num">
            {adRatio} <small>({advancers}↑ / {decliners}↓)</small>
          </strong>
        </div>
        <div className="ce-nri-cell">
          <span className="ce-nri-k">Active Exchanges</span>
          <strong className="num">
            {state.activeNames.length > 0 ? state.activeNames.join(" · ") : "None (Weekend/Off-hours)"}
          </strong>
        </div>
      </div>
    </section>
  );
}
