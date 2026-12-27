import { useEffect, useState } from "react";

interface SessionClock {
  istTime: string;
  utcTime: string;
  phase: "LIVE" | "PRE-OPEN" | "CLOSED";
  countdown: string;
}

function computeIstClock(now: Date): SessionClock {
  const istFmt = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const utcFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(now);

  const wk = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hr = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const min = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const mins = hr * 60 + min;

  const isWeekend = wk === "Sat" || wk === "Sun";
  const preOpenStart = 9 * 60;
  const openStart = 9 * 60 + 15;
  const closeEnd = 15 * 60 + 30;

  let phase: SessionClock["phase"] = "CLOSED";
  let countdown = "";

  if (!isWeekend && mins >= openStart && mins < closeEnd) {
    phase = "LIVE";
    const left = closeEnd - mins;
    countdown = `Closes in ${Math.floor(left / 60)}h ${left % 60}m`;
  } else if (!isWeekend && mins >= preOpenStart && mins < openStart) {
    phase = "PRE-OPEN";
    countdown = `Opens in ${openStart - mins}m`;
  } else {
    phase = "CLOSED";
    let daysAhead = 0;
    if (wk === "Sat") daysAhead = 2;
    else if (wk === "Sun") daysAhead = 1;
    else if (wk === "Fri" && mins >= closeEnd) daysAhead = 3;
    else if (mins >= closeEnd) daysAhead = 1;

    const totalMins = daysAhead * 1440 + openStart - mins;
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    const targetDay =
      daysAhead === 0 ? "today" : daysAhead === 1 && wk !== "Sun" ? "tomorrow" : "Mon";
    countdown = `Opens ${targetDay} 09:15 IST · in ${h}h ${m}m`;
  }

  return {
    istTime: `${istFmt.format(now)} IST`,
    utcTime: `${utcFmt.format(now)} UTC`,
    phase,
    countdown,
  };
}

/**
 * Compact dual-timezone (IST + UTC) market clock and next-open countdown strip
 * designed for both Indian retail and foreign / NRI investors.
 */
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
  const [clock, setClock] = useState<SessionClock>(() => computeIstClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => setClock(computeIstClock(new Date())), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const adRatio =
    decliners > 0 ? (advancers / decliners).toFixed(2) : advancers > 0 ? "∞" : "—";
  const vixRegime =
    vix == null ? "—" : vix < 14 ? "Calm" : vix <= 20 ? "Moderate" : "Elevated";

  return (
    <section className="ce-nri-strip" aria-label="Market session clock and global context">
      <div className="ce-nri-cell">
        <span className="ce-nri-k">NSE Session</span>
        <strong className={`ce-nri-phase is-${clock.phase.toLowerCase()}`}>
          <i aria-hidden="true" />
          {clock.phase} · {clock.countdown}
        </strong>
      </div>
      <div className="ce-nri-cell">
        <span className="ce-nri-k">India / Global Time</span>
        <strong className="num">
          {clock.istTime.slice(0, 5)} IST <small>· {clock.utcTime}</small>
        </strong>
      </div>
      <div className="ce-nri-cell">
        <span className="ce-nri-k">NIFTY 50 / VIX</span>
        <strong className="num">
          {niftyPrice ? niftyPrice.toLocaleString("en-IN", { maximumFractionDigits: 1 }) : "—"}{" "}
          <small>· VIX {vix != null ? `${vix.toFixed(1)} (${vixRegime})` : "—"}</small>
        </strong>
      </div>
      <div className="ce-nri-cell">
        <span className="ce-nri-k">Market Breadth (A/D)</span>
        <strong className="num">
          {adRatio}{" "}
          <small>
            ({advancers}↑ / {decliners}↓)
          </small>
        </strong>
      </div>
    </section>
  );
}
