export const IST_OFFSET = 19800;

export const fmtINR = (n: number): string =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtPct = (n: number): string => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

export const fmtCompact = (n: number): string => {
  if (!isFinite(n) || n <= 0) return "—";
  if (n >= 1e7) return `${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `${(n / 1e5).toFixed(2)} L`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} K`;
  return String(Math.round(n));
};

export const fmtCrore = (n: number): string =>
  n >= 1e7
    ? `₹${(n / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr`
    : `₹${(n / 1e5).toFixed(1)} L`;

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
