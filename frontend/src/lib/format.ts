export const IST_OFFSET = 19800;
export const MINUS = "\u2212";
export const EN_DASH = "\u2013";
export type Direction = "up" | "down" | "flat";

const INR_FMT = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const INT_FMT = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const DEC1_FMT = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const DEC2_FMT = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function formatDecimal(n: number, decimals = 0): string {
  const abs = Math.abs(n);
  if (decimals === 2) return DEC2_FMT.format(abs);
  if (decimals === 1) return DEC1_FMT.format(abs);
  return INT_FMT.format(abs);
}

export const fmtNum = (n: number, decimals = 0): string => {
  if (!Number.isFinite(n)) return "—";
  return `${n < 0 ? MINUS : ""}${formatDecimal(n, decimals)}`;
};

export const fmtINR = (n: number): string => {
  if (!Number.isFinite(n)) return "—";
  return `${n < 0 ? MINUS : ""}${INR_FMT.format(Math.abs(n))}`;
};

export const fmtCurrency = (n: number, opts?: { signed?: boolean }): string => {
  if (!Number.isFinite(n)) return "—";
  const body = `₹${INR_FMT.format(Math.abs(n))}`;
  if (opts?.signed) return `${n >= 0 ? "+" : MINUS}${body}`;
  return `${n < 0 ? MINUS : ""}${body}`;
};

export const fmtPct = (n: number, decimals = 2): string => {
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) < 0.005 && decimals === 2) return `${formatDecimal(0, decimals)}%`;
  return `${n >= 0 ? "+" : MINUS}${formatDecimal(n, decimals)}%`;
};

export const dirOf = (n: number): Direction => {
  if (!Number.isFinite(n) || Math.abs(n) < 0.005) return "flat";
  return n > 0 ? "up" : "down";
};

export const dirGlyph = (d: Direction): string => (d === "up" ? "▲" : d === "down" ? "▼" : EN_DASH);

export const dirClass = (d: Direction): string => (d === "up" ? "txt-up" : d === "down" ? "txt-down" : "txt-flat");

export const fmtDirPct = (n: number, decimals = 2): string => {
  if (!Number.isFinite(n)) return "—";
  const d = dirOf(n);
  return `${dirGlyph(d)} ${fmtPct(n, decimals)}`;
};

export const fmtDirCurrency = (n: number): string => {
  if (!Number.isFinite(n)) return "—";
  const d = dirOf(n);
  return `${dirGlyph(d)} ${d === "flat" ? fmtCurrency(0) : fmtCurrency(n, { signed: true })}`;
};

export const fmtCompact = (n: number): string => {
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n >= 1e7) return `${DEC2_FMT.format(n / 1e7)} Cr`;
  if (n >= 1e5) return `${DEC2_FMT.format(n / 1e5)} L`;
  if (n >= 1e3) return `${DEC1_FMT.format(n / 1e3)} K`;
  return INT_FMT.format(Math.round(n));
};

export const fmtCrore = (n: number): string => {
  if (!Number.isFinite(n)) return "—";
  const sign = n < 0 ? MINUS : "";
  const abs = Math.abs(n);
  return abs >= 1e7 ? `${sign}₹${INT_FMT.format(Math.round(abs / 1e7))} Cr` : `${sign}₹${DEC1_FMT.format(abs / 1e5)} L`;
};

export const tickerOf = (symbol: string): string => symbol.replace(/\.NS$/, "");

export const istDate = (): string => new Date(Date.now() + IST_OFFSET * 1000).toISOString().slice(0, 10);

export const istClock = (ts: number): string =>
  new Date(ts * 1000).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

export const istTimestamp = (ts: number): string =>
  new Date(ts * 1000).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

export const ago = (nowMs: number, epochSec: number): string => {
  if (!epochSec) return "no data yet";
  const s = Math.max(0, Math.round(nowMs / 1000 - epochSec));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

export const timeAgo = (epochSec: number | null, nowMs: number): string => {
  if (!epochSec) return "";
  const s = Math.max(0, Math.round(nowMs / 1000 - epochSec));
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};

export const avatarHue = (sym: string): number => {
  let h = 7;
  for (const c of sym) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};

export const currentIstSessionStartEpoch = (): number => {
  const istNow = new Date(Date.now() + IST_OFFSET * 1000);
  const utcMidnightIst = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate(), 3, 30, 0);
  return Math.floor(utcMidnightIst / 1000);
};
