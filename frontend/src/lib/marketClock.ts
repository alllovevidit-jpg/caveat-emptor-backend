import { useEffect, useMemo, useState } from "react";

export type DisplayTz = "IST" | "UTC" | "EST" | "GMT";

export const TZ_MAP: Record<DisplayTz, string> = {
  IST: "Asia/Kolkata",
  UTC: "UTC",
  EST: "America/New_York",
  GMT: "Europe/London",
};

export interface GlobalSessionSpec {
  id: "nse" | "tse" | "lse" | "nyse";
  label: string;
  short: string;
  tz: string;
  color: string;
  windows: Array<[number, number, number, number]>;
  preOpen?: [number, number, number, number];
  postClose?: [number, number, number, number];
}

export const GLOBAL_SESSIONS: GlobalSessionSpec[] = [
  {
    id: "nse",
    label: "NSE India",
    short: "NSE",
    tz: "Asia/Kolkata",
    color: "#e5c158",
    preOpen: [9, 0, 9, 15],
    windows: [[9, 15, 15, 30]],
    postClose: [15, 30, 16, 0],
  },
  {
    id: "tse",
    label: "Tokyo",
    short: "TYO",
    tz: "Asia/Tokyo",
    color: "#2dd4ff",
    windows: [
      [9, 0, 11, 30],
      [12, 30, 15, 30],
    ],
  },
  {
    id: "lse",
    label: "London",
    short: "LDN",
    tz: "Europe/London",
    color: "#a78bfa",
    windows: [[8, 0, 16, 30]],
  },
  {
    id: "nyse",
    label: "New York",
    short: "NYC",
    tz: "America/New_York",
    color: "#3ddc97",
    windows: [[9, 30, 16, 0]],
  },
];

export interface NsePhaseInfo {
  code: "LIVE" | "PRE-OPEN" | "POST-CLOSE" | "CLOSED";
  label: string;
  short: string;
  prev: string;
  next: string;
  nextCountdown: string;
  nextLabel: string;
  dayProgressPct: number;
}

export interface ProjectedArc {
  id: string;
  label: string;
  short: string;
  color: string;
  startAngle: number; // 0 = 00:00 IST, 180 = 12:00 IST
  endAngle: number;
  isOpen: boolean;
  isWeekend: boolean;
  istRange: string;
  localRange: string;
}

export interface MarketClockState {
  now: Date;
  istMins: number;
  istSec: number;
  handAngle: number;
  phase: NsePhaseInfo;
  arcs: ProjectedArc[];
  preOpenArc: { startAngle: number; endAngle: number };
  postCloseArc: { startAngle: number; endAngle: number };
  overlapArc: { startAngle: number; endAngle: number; label: string; active: boolean } | null;
  activeExchanges: string[];
  fmtTime: (tz: DisplayTz) => string;
}

const DAY_MIN = 1440;

function getTzParts(now: Date, timeZone: string) {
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
  const sec = Number(parts.find((p) => p.type === "second")?.value ?? 0);

  const utcDate = new Date(now.toLocaleString("en-US", { timeZone: "UTC" }));
  const tzDate = new Date(now.toLocaleString("en-US", { timeZone }));
  const offsetMin = Math.round((tzDate.getTime() - utcDate.getTime()) / 60000);

  return { wk, mins: hr * 60 + min, sec, isWeekend: wk === "Sat" || wk === "Sun", offsetMin };
}

export function fmtHms(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function fmtHHMM(minOfDay: number): string {
  const m = ((minOfDay % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function minToDeg(istMin: number): number {
  return (((istMin % DAY_MIN) + DAY_MIN) % DAY_MIN) * 0.25; // 360 / 1440
}

export function computeMarketClockState(now: Date): MarketClockState {
  const ist = getTzParts(now, "Asia/Kolkata");
  const totalSec = ist.mins * 60 + ist.sec;
  const handAngle = (totalSec / 86400) * 360;

  // NSE Indian trader phases
  const sPre = 9 * 3600;
  const sMatch = (9 * 60 + 8) * 60;
  const sOpen = (9 * 60 + 15) * 60;
  const sOpenVolEnd = (9 * 60 + 45) * 60;
  const sPower = 15 * 3600;
  const sClose = (15 * 60 + 30) * 60;
  const sPostEnd = 16 * 3600;

  let phase: NsePhaseInfo;
  if (!ist.isWeekend && totalSec >= sPre && totalSec < sMatch) {
    phase = {
      code: "PRE-OPEN",
      label: "Pre-Open Entry",
      short: "Pre-Open",
      prev: "GIFT Nifty",
      next: "Matching",
      nextLabel: "Order matching in",
      nextCountdown: fmtHms(sMatch - totalSec),
      dayProgressPct: 0,
    };
  } else if (!ist.isWeekend && totalSec >= sMatch && totalSec < sOpen) {
    phase = {
      code: "PRE-OPEN",
      label: "Opening Match",
      short: "Matching",
      prev: "Pre-Open",
      next: "Opening Bell",
      nextLabel: "Opening bell in",
      nextCountdown: fmtHms(sOpen - totalSec),
      dayProgressPct: 0,
    };
  } else if (!ist.isWeekend && totalSec >= sOpen && totalSec < sOpenVolEnd) {
    phase = {
      code: "LIVE",
      label: "Opening Range",
      short: "Live · Open",
      prev: "Pre-Open",
      next: "Mid-Session",
      nextLabel: "Closing bell in",
      nextCountdown: fmtHms(sClose - totalSec),
      dayProgressPct: ((totalSec - sOpen) / (sClose - sOpen)) * 100,
    };
  } else if (!ist.isWeekend && totalSec >= sOpenVolEnd && totalSec < sPower) {
    phase = {
      code: "LIVE",
      label: "Continuous Session",
      short: "Live",
      prev: "Opening Range",
      next: "Power Hour",
      nextLabel: "Closing bell in",
      nextCountdown: fmtHms(sClose - totalSec),
      dayProgressPct: ((totalSec - sOpen) / (sClose - sOpen)) * 100,
    };
  } else if (!ist.isWeekend && totalSec >= sPower && totalSec < sClose) {
    phase = {
      code: "LIVE",
      label: "Power Hour",
      short: "Power Hr",
      prev: "Mid-Session",
      next: "Closing Bell",
      nextLabel: "Closing bell in",
      nextCountdown: fmtHms(sClose - totalSec),
      dayProgressPct: ((totalSec - sOpen) / (sClose - sOpen)) * 100,
    };
  } else if (!ist.isWeekend && totalSec >= sClose && totalSec < sPostEnd) {
    phase = {
      code: "POST-CLOSE",
      label: "Auction / Post-Close",
      short: "Post-Close",
      prev: "Power Hour",
      next: "Closed",
      nextLabel: "Post-close ends in",
      nextCountdown: fmtHms(sPostEnd - totalSec),
      dayProgressPct: 100,
    };
  } else {
    let daysAhead = 0;
    if (ist.wk === "Sat") daysAhead = 2;
    else if (ist.wk === "Sun") daysAhead = 1;
    else if (ist.wk === "Fri" && totalSec >= sPostEnd) daysAhead = 3;
    else if (totalSec >= sPostEnd) daysAhead = 1;

    const secsToPre = daysAhead * 86400 + sPre - totalSec;
    const dayName = daysAhead === 0 ? "today" : daysAhead === 1 && ist.wk !== "Sun" ? "tomorrow" : "Mon";
    phase = {
      code: "CLOSED",
      label: ist.isWeekend ? "Weekend Closed" : "After Hours",
      short: "Closed",
      prev: "Post-Close",
      next: `${dayName} Pre-Open`,
      nextLabel: `Pre-Open ${dayName} in`,
      nextCountdown: fmtHms(secsToPre),
      dayProgressPct: 0,
    };
  }

  const activeExchanges: string[] = [];
  const arcs: ProjectedArc[] = GLOBAL_SESSIONS.map((s) => {
    const loc = getTzParts(now, s.tz);
    const isOpen =
      !loc.isWeekend &&
      s.windows.some(([sh, sm, eh, em]) => loc.mins >= sh * 60 + sm && loc.mins < eh * 60 + em);
    if (isOpen) activeExchanges.push(s.short);

    const [sh, sm] = s.windows[0];
    const [, , eh, em] = s.windows[s.windows.length - 1];
    const startIst = sh * 60 + sm - loc.offsetMin + ist.offsetMin;
    const endIst = eh * 60 + em - loc.offsetMin + ist.offsetMin;

    return {
      id: s.id,
      label: s.label,
      short: s.short,
      color: s.color,
      startAngle: minToDeg(startIst),
      endAngle: minToDeg(endIst),
      isOpen,
      isWeekend: loc.isWeekend,
      istRange: `${fmtHHMM(startIst)}–${fmtHHMM(endIst)} IST`,
      localRange: `${fmtHHMM(sh * 60 + sm)}–${fmtHHMM(eh * 60 + em)}`,
    };
  });

  // Compute NSE × London overlap arc dynamically (DST-aware)
  const lse = getTzParts(now, "Europe/London");
  const ldnOpenIst = ((8 * 60 - lse.offsetMin + ist.offsetMin) % DAY_MIN + DAY_MIN) % DAY_MIN;
  const nseCloseIst = 15 * 60 + 30;
  const overlapActive = !ist.isWeekend && ist.mins >= ldnOpenIst && ist.mins < nseCloseIst;
  const overlapArc =
    ldnOpenIst < nseCloseIst
      ? {
          startAngle: minToDeg(ldnOpenIst),
          endAngle: minToDeg(nseCloseIst),
          label: `NSE × London (${fmtHHMM(ldnOpenIst)}–${fmtHHMM(nseCloseIst)} IST)`,
          active: overlapActive,
        }
      : null;

  const fmtTime = (tz: DisplayTz) =>
    new Intl.DateTimeFormat(tz === "IST" ? "en-IN" : "en-GB", {
      timeZone: TZ_MAP[tz],
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(now);

  return {
    now,
    istMins: ist.mins,
    istSec: ist.sec,
    handAngle,
    phase,
    arcs,
    preOpenArc: { startAngle: minToDeg(9 * 60), endAngle: minToDeg(9 * 60 + 15) },
    postCloseArc: { startAngle: minToDeg(15 * 60 + 30), endAngle: minToDeg(16 * 60) },
    overlapArc,
    activeExchanges,
    fmtTime,
  };
}

export function useMarketClock(): MarketClockState {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return useMemo(() => computeMarketClockState(now), [now]);
}
