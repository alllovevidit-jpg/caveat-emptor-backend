import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { subscribeChart, tickHistory, type ChartPoint } from "../lib/chartBus";
import { computeBollingerBands, computeKeyLevels } from "../lib/chartIndicators";
import { dirClass, dirOf, fmtCurrency, fmtDirPct, fmtINR, fmtNum, IST_OFFSET } from "../lib/format";
import type { Quote } from "../types/market";

export type ChartMode = "live" | "hist";
export type ChartStyle = "area" | "line" | "candles";
export type DrawTool = "none" | "trend" | "hline" | "measure";

interface ChartDrawing {
  id: string;
  kind: "trend" | "hline" | "measure";
  t1: number;
  p1: number;
  t2?: number;
  p2?: number;
}

function loadDrawings(symbolKey: string): ChartDrawing[] {
  try {
    const raw = window.localStorage.getItem(`signaldesk.chartDrawings.v1.${symbolKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveDrawings(symbolKey: string, items: ChartDrawing[]): void {
  try {
    window.localStorage.setItem(`signaldesk.chartDrawings.v1.${symbolKey}`, JSON.stringify(items.slice(0, 20)));
  } catch {
    // ignore storage errors
  }
}

interface OhlcPoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function computeSmaSeries(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function computeRsiSeries(values: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? (avgGain > 0 ? 100 : 50) : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(0, d)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -d)) / period;
    out[i] = avgLoss === 0 ? (avgGain > 0 ? 100 : 50) : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatPointDate(t: number, mode: ChartMode): string {
  const iso = new Date(t * 1000).toISOString();
  return mode === "live" ? iso.slice(11, 19) : `${iso.slice(8, 10)} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
}

export const PriceChart = memo(function PriceChart({
  symbolKey,
  stockName,
  rangeLabel,
  mode,
  hist,
  ohlcHist = [],
  totalHistCount,
  stop,
  stopLabel = "Stop",
  target = null,
  sma20 = null,
  sma50 = null,
  atr = null,
  compareSymbol = null,
  compareHist = [],
  showData = false,
  loading = false,
  error = null,
  onRetry,
  quote,
  marketOpen = true,
  feedNote = "",
}: {
  symbolKey: string;
  stockName: string;
  rangeLabel: string;
  mode: ChartMode;
  hist: [number, number][];
  ohlcHist?: [number, number, number, number, number, number][];
  totalHistCount: number;
  stop: number | null;
  stopLabel?: string;
  target?: number | null;
  sma20?: number | null;
  sma50?: number | null;
  atr?: number | null;
  compareSymbol?: string | null;
  compareHist?: [number, number][];
  showData?: boolean;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  quote?: Quote;
  marketOpen?: boolean;
  feedNote?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef<number | null>(stop);
  const targetRef = useRef<number | null>(target);
  const sma20Ref = useRef<number | null>(sma20);
  const sma50Ref = useRef<number | null>(sma50);
  const scheduleRef = useRef<() => void>(() => undefined);
  const focusIdxRef = useRef<number | null>(null);
  const [pickedStyle, setPickedStyle] = useState<ChartStyle | null>(null);
  const [showRsi, setShowRsi] = useState(false);
  const [showBb, setShowBb] = useState(false);
  const [showKeyLevels, setShowKeyLevels] = useState(false);
  const [zoomCount, setZoomCount] = useState<number | null>(null);
  const [drawTool, setDrawTool] = useState<DrawTool>("none");
  const [pendingAnchor, setPendingAnchor] = useState<{ t: number; p: number } | null>(null);
  const [drawingsBySym, setDrawingsBySym] = useState<Record<string, ChartDrawing[]>>({});
  const drawings = useMemo(
    () => drawingsBySym[symbolKey] ?? loadDrawings(symbolKey),
    [drawingsBySym, symbolKey],
  );
  const boundsRef = useRef<{ padL: number; padR: number; padT: number; ph: number; pw: number; lo: number; hi: number; t0: number; t1: number } | null>(null);

  useLayoutEffect(() => {
    stopRef.current = stop;
    targetRef.current = target;
    sma20Ref.current = sma20;
    sma50Ref.current = sma50;
  }, [stop, target, sma20, sma50]);

  const [liveTicks, setLiveTicks] = useState<ChartPoint[]>(() => tickHistory.get(symbolKey) ?? []);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (mode !== "live") return;
    const syncId = requestAnimationFrame(() => {
      setLiveTicks([...(tickHistory.get(symbolKey) ?? [])]);
    });
    const unsub = subscribeChart(symbolKey, () => {
      setLiveTicks([...(tickHistory.get(symbolKey) ?? [])]);
      scheduleRef.current();
    });
    return () => {
      cancelAnimationFrame(syncId);
      unsub();
    };
  }, [symbolKey, mode]);

  const rawOhlcPts: OhlcPoint[] = useMemo(
    () =>
      mode === "hist" && ohlcHist.length >= 2
        ? ohlcHist.map(([t, o, h, l, c, v]) => ({
            time: t + IST_OFFSET,
            open: o,
            high: h,
            low: l,
            close: c,
            volume: v,
          }))
        : [],
    [mode, ohlcHist]
  );

  const rawPts: ChartPoint[] = useMemo(
    () =>
      mode === "live"
        ? liveTicks
        : rawOhlcPts.length >= 2
          ? rawOhlcPts.map((p) => ({ time: p.time, value: p.close }))
          : hist.map(([t, v]) => ({ time: t + IST_OFFSET, value: v })),
    [mode, liveTicks, rawOhlcPts, hist]
  );

  const ohlcPts: OhlcPoint[] = useMemo(() => {
    if (zoomCount == null || rawOhlcPts.length <= 15) return rawOhlcPts;
    return rawOhlcPts.slice(-Math.max(15, Math.min(rawOhlcPts.length, zoomCount)));
  }, [rawOhlcPts, zoomCount]);

  const hasCandles = ohlcPts.length >= 2;
  const chartStyle: ChartStyle =
    pickedStyle === "candles" && !hasCandles
      ? "area"
      : pickedStyle ?? (hasCandles ? "candles" : "area");

  const pts: ChartPoint[] = useMemo(() => {
    if (zoomCount == null || rawPts.length <= 15) return rawPts;
    return rawPts.slice(-Math.max(15, Math.min(rawPts.length, zoomCount)));
  }, [rawPts, zoomCount]);

  const hasData = mode === "live" ? pts.length > 0 : pts.length > 1;

  const summaryText = useMemo(() => {
    if (!hasData) {
      return mode === "live"
        ? `${stockName} live price chart, waiting for ticks`
        : `${stockName} price chart, not enough history yet`;
    }
    const first = pts[0];
    const last = pts[pts.length - 1];
    let hiPt = first;
    let loPt = first;
    for (const p of pts) {
      if (p.value > hiPt.value) hiPt = p;
      if (p.value < loPt.value) loPt = p;
    }
    const pct = first.value > 0 ? ((last.value - first.value) / first.value) * 100 : 0;
    return `${stockName} price, ${rangeLabel}, from ${fmtCurrency(first.value)} to ${fmtCurrency(last.value)}, ${fmtDirPct(pct)}, high ${fmtCurrency(hiPt.value)} on ${formatPointDate(hiPt.time, mode)}, low ${fmtCurrency(loPt.value)} on ${formatPointDate(loPt.time, mode)}`;
  }, [hasData, mode, pts, rangeLabel, stockName]);

  const announcePoint = useCallback(
    (idx: number | null) => {
      if (idx === null || !pts[idx]) {
        setAnnouncement("");
        return;
      }
      const p = pts[idx];
      const deltaPct = pts[0]?.value > 0 ? ((p.value / pts[0].value) - 1) * 100 : 0;
      setAnnouncement(`${formatPointDate(p.time, mode)}: close ${fmtCurrency(p.value)}, ${fmtDirPct(deltaPct)}`);
    },
    [mode, pts]
  );

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (pts.length === 0) return;
    let next = focusIdxRef.current;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      next = next === null ? pts.length - 1 : Math.min(pts.length - 1, next + step);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      next = next === null ? pts.length - 1 : Math.max(0, next - step);
    } else if (e.key === "Home") {
      e.preventDefault();
      next = 0;
    } else if (e.key === "End") {
      e.preventDefault();
      next = pts.length - 1;
    } else if (e.key === "Escape" && next !== null) {
      e.preventDefault();
      next = null;
    } else {
      return;
    }
    focusIdxRef.current = next;
    announcePoint(next);
    scheduleRef.current();
  };

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const readPalette = () => {
      const s = getComputedStyle(document.documentElement);
      return {
        accent: s.getPropertyValue("--accent").trim() || "#38bdf8",
        up: s.getPropertyValue("--up").trim() || "#3ddc97",
        down: s.getPropertyValue("--down").trim() || "#ff5d5d",
        soft: s.getPropertyValue("--text-soft").trim() || "#cbd5e1",
        muted: s.getPropertyValue("--muted").trim() || "#94a7ba",
        bg: s.getPropertyValue("--bg").trim() || "#070b12",
        ink: s.getPropertyValue("--ink").trim() || "#eef4fa",
        line: s.getPropertyValue("--line-strong").trim() || "rgba(255,255,255,0.16)",
        grid: s.getPropertyValue("--line").trim() || "rgba(255,255,255,0.08)",
        surface2: s.getPropertyValue("--surface-2").trim() || "#132235",
      };
    };
    let pal = readPalette();

    const padL = 12;
    const padR = 84;
    const padT = 18;
    const padB = 30;
    let raf = 0;
    let hoverX: number | null = null;
    let cancelled = false;

    const draw = () => {
      raf = 0;
      const dpr = window.devicePixelRatio || 1;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      const pxW = Math.round(w * dpr);
      const pxH = Math.round(h * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (pts.length === 0) return;
      const stopLevel = stopRef.current;
      const targetLevel = targetRef.current;
      const sma20Level = sma20Ref.current;
      const sma50Level = sma50Ref.current;
      const useRsi = showRsi && mode === "hist" && pts.length >= 16;

      const pw = w - padL - padR;
      const totalH = h - padT - padB;
      const rsiH = useRsi ? Math.round(totalH * 0.22) : 0;
      const rsiGap = useRsi ? 12 : 0;
      const ph = totalH - rsiH - rsiGap;

      let lo = Infinity;
      let hi = -Infinity;
      if (ohlcPts.length >= 2) {
        for (const p of ohlcPts) {
          if (p.low < lo) lo = p.low;
          if (p.high > hi) hi = p.high;
        }
      } else {
        for (const p of pts) {
          if (p.value < lo) lo = p.value;
          if (p.value > hi) hi = p.value;
        }
      }
      if (stopLevel !== null && stopLevel > 0) lo = Math.min(lo, stopLevel);
      if (hi === lo) {
        const pad = Math.abs(hi) * 0.001 || 1;
        hi += pad;
        lo -= pad;
      }
      const margin = (hi - lo) * 0.09;
      lo -= margin;
      hi += margin;
      const t0 = pts[0].time;
      let t1 = pts[pts.length - 1].time;
      if (t1 === t0) t1 = t0 + 1;
      const X = (t: number) => padL + ((t - t0) / (t1 - t0)) * pw;
      const Y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * ph;
      boundsRef.current = { padL, padR, padT, ph, pw, lo, hi, t0, t1 };

      // Grid lines (8% white) + 12px secondary axis labels
      ctx.font = "12px 'Inter Variable', system-ui, sans-serif";
      ctx.lineWidth = 1;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const decimals = hi - lo < 5 ? 2 : hi - lo < 50 ? 1 : 0;
      for (let i = 0; i <= 4; i++) {
        const v = lo + ((hi - lo) * i) / 4;
        const y = Math.round(Y(v)) + 0.5;
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = pal.grid;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = pal.muted;
        ctx.fillText(fmtNum(v, decimals), w - padR + 8, y);
      }

      // Volume bars in bottom 18% of price pane (real OHLCV volume or live session activity)
      if (ohlcPts.length >= 2) {
        const maxVol = Math.max(...ohlcPts.map((p) => p.volume), 1);
        const volH = ph * 0.18;
        const barW = Math.max(2, Math.min(8, pw / Math.max(ohlcPts.length, 16) - 1));
        ctx.save();
        for (let i = 0; i < ohlcPts.length; i++) {
          const p = ohlcPts[i];
          const x = X(p.time) - barW / 2;
          const bh = Math.max(1, (p.volume / maxVol) * volH);
          ctx.fillStyle = p.close >= p.open ? `${pal.up}44` : `${pal.down}44`;
          ctx.fillRect(x, padT + ph - bh, barW, bh);
        }
        ctx.restore();
      }

      // Multi-symbol comparison overlay (%-normalized to primary series start)
      if (mode === "hist" && compareSymbol && compareHist.length >= 2 && pts.length >= 2) {
        const compInWindow = compareHist
          .map(([t, v]) => ({ time: t + IST_OFFSET, value: v }))
          .filter((p) => p.time >= t0 && p.time <= t1);
        if (compInWindow.length >= 2 && compInWindow[0].value > 0 && pts[0].value > 0) {
          const baseComp = compInWindow[0].value;
          const basePrim = pts[0].value;
          ctx.save();
          ctx.strokeStyle = "#ffb84d";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 2]);
          ctx.beginPath();
          compInWindow.forEach((cp, idx) => {
            const x = X(cp.time);
            const scaled = basePrim * (cp.value / baseComp);
            const y = Y(scaled);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Client-side drawings (Trendline, H-Line, Measure)
      if (drawings.length > 0 || pendingAnchor) {
        ctx.save();
        for (const dr of drawings) {
          if (dr.kind === "hline") {
            const y = Y(dr.p1);
            if (y < padT || y > padT + ph) continue;
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.font = "600 11px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(fmtNum(dr.p1, 1), w - padR + 8, y);
          } else if (dr.t2 != null && dr.p2 != null) {
            const x1 = X(dr.t1);
            const y1 = Y(dr.p1);
            const x2 = X(dr.t2);
            const y2 = Y(dr.p2);
            if (dr.kind === "measure") {
              ctx.fillStyle = "rgba(45, 212, 255, 0.12)";
              ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              ctx.strokeStyle = pal.accent;
              ctx.lineWidth = 1.3;
              ctx.setLineDash([3, 3]);
              ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              const dp = dr.p2 - dr.p1;
              const dpct = dr.p1 > 0 ? (dp / dr.p1) * 100 : 0;
              ctx.fillStyle = pal.ink;
              ctx.font = "600 11px Inter, system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "bottom";
              ctx.fillText(`${dp >= 0 ? "+" : "−"}₹${Math.abs(dp).toFixed(1)} (${dpct >= 0 ? "+" : "−"}${Math.abs(dpct).toFixed(2)}%)`, Math.min(x1, x2) + 4, Math.min(y1, y2) - 4);
            } else {
              ctx.strokeStyle = "#ffb84d";
              ctx.lineWidth = 1.5;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.fillStyle = "#ffb84d";
              for (const [px, py] of [[x1, y1], [x2, y2]]) {
                ctx.beginPath();
                ctx.arc(px, py, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        if (pendingAnchor) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(X(pendingAnchor.t), Y(pendingAnchor.p), 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (mode === "live" && quote?.volume && quote.volume > 0 && pts.length >= 2) {
        const volH = ph * 0.18;
        ctx.save();
        ctx.fillStyle = `${pal.accent}40`; // ~25% opacity
        const barW = Math.max(2, Math.min(8, pw / Math.max(pts.length, 16) - 1));
        for (let i = 0; i < pts.length; i++) {
          const x = X(pts[i].time) - barW / 2;
          const rel = i === 0 ? 0.5 : Math.min(1, Math.max(0.15, Math.abs(pts[i].value - pts[i - 1].value) / Math.max(0.01, (hi - lo) * 0.08)));
          const bh = volH * rel;
          ctx.fillRect(x, padT + ph - bh, barW, bh);
        }
        ctx.restore();
      }

      // Multi-symbol comparison overlay (%-normalized to primary series start)
      if (mode === "hist" && compareSymbol && compareHist.length >= 2 && pts.length >= 2) {
        const compInWindow = compareHist
          .map(([t, v]) => ({ time: t + IST_OFFSET, value: v }))
          .filter((p) => p.time >= t0 && p.time <= t1);
        if (compInWindow.length >= 2 && compInWindow[0].value > 0 && pts[0].value > 0) {
          const baseComp = compInWindow[0].value;
          const basePrim = pts[0].value;
          ctx.save();
          ctx.strokeStyle = "#ffb84d";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 2]);
          ctx.beginPath();
          compInWindow.forEach((cp, idx) => {
            const x = X(cp.time);
            const scaled = basePrim * (cp.value / baseComp);
            const y = Y(scaled);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Client-side drawings (Trendline, H-Line, Measure)
      if (drawings.length > 0 || pendingAnchor) {
        ctx.save();
        for (const dr of drawings) {
          if (dr.kind === "hline") {
            const y = Y(dr.p1);
            if (y < padT || y > padT + ph) continue;
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.font = "600 11px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(fmtNum(dr.p1, 1), w - padR + 8, y);
          } else if (dr.t2 != null && dr.p2 != null) {
            const x1 = X(dr.t1);
            const y1 = Y(dr.p1);
            const x2 = X(dr.t2);
            const y2 = Y(dr.p2);
            if (dr.kind === "measure") {
              ctx.fillStyle = "rgba(45, 212, 255, 0.12)";
              ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              ctx.strokeStyle = pal.accent;
              ctx.lineWidth = 1.3;
              ctx.setLineDash([3, 3]);
              ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              const dp = dr.p2 - dr.p1;
              const dpct = dr.p1 > 0 ? (dp / dr.p1) * 100 : 0;
              ctx.fillStyle = pal.ink;
              ctx.font = "600 11px Inter, system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "bottom";
              ctx.fillText(`${dp >= 0 ? "+" : "−"}₹${Math.abs(dp).toFixed(1)} (${dpct >= 0 ? "+" : "−"}${Math.abs(dpct).toFixed(2)}%)`, Math.min(x1, x2) + 4, Math.min(y1, y2) - 4);
            } else {
              ctx.strokeStyle = "#ffb84d";
              ctx.lineWidth = 1.5;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.fillStyle = "#ffb84d";
              for (const [px, py] of [[x1, y1], [x2, y2]]) {
                ctx.beginPath();
                ctx.arc(px, py, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        if (pendingAnchor) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(X(pendingAnchor.t), Y(pendingAnchor.p), 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Price series: Candlestick, Line, or Area
      if (pts.length === 1) {
        const py = Y(pts[0].value);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(padL, py);
        ctx.lineTo(w - padR, py);
        ctx.stroke();
        ctx.restore();
      }

      // Multi-symbol comparison overlay (%-normalized to primary series start)
      if (mode === "hist" && compareSymbol && compareHist.length >= 2 && pts.length >= 2) {
        const compInWindow = compareHist
          .map(([t, v]) => ({ time: t + IST_OFFSET, value: v }))
          .filter((p) => p.time >= t0 && p.time <= t1);
        if (compInWindow.length >= 2 && compInWindow[0].value > 0 && pts[0].value > 0) {
          const baseComp = compInWindow[0].value;
          const basePrim = pts[0].value;
          ctx.save();
          ctx.strokeStyle = "#ffb84d";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 2]);
          ctx.beginPath();
          compInWindow.forEach((cp, idx) => {
            const x = X(cp.time);
            const scaled = basePrim * (cp.value / baseComp);
            const y = Y(scaled);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Client-side drawings (Trendline, H-Line, Measure)
      if (drawings.length > 0 || pendingAnchor) {
        ctx.save();
        for (const dr of drawings) {
          if (dr.kind === "hline") {
            const y = Y(dr.p1);
            if (y < padT || y > padT + ph) continue;
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.font = "600 11px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(fmtNum(dr.p1, 1), w - padR + 8, y);
          } else if (dr.t2 != null && dr.p2 != null) {
            const x1 = X(dr.t1);
            const y1 = Y(dr.p1);
            const x2 = X(dr.t2);
            const y2 = Y(dr.p2);
            if (dr.kind === "measure") {
              ctx.fillStyle = "rgba(45, 212, 255, 0.12)";
              ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              ctx.strokeStyle = pal.accent;
              ctx.lineWidth = 1.3;
              ctx.setLineDash([3, 3]);
              ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              const dp = dr.p2 - dr.p1;
              const dpct = dr.p1 > 0 ? (dp / dr.p1) * 100 : 0;
              ctx.fillStyle = pal.ink;
              ctx.font = "600 11px Inter, system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "bottom";
              ctx.fillText(`${dp >= 0 ? "+" : "−"}₹${Math.abs(dp).toFixed(1)} (${dpct >= 0 ? "+" : "−"}${Math.abs(dpct).toFixed(2)}%)`, Math.min(x1, x2) + 4, Math.min(y1, y2) - 4);
            } else {
              ctx.strokeStyle = "#ffb84d";
              ctx.lineWidth = 1.5;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.fillStyle = "#ffb84d";
              for (const [px, py] of [[x1, y1], [x2, y2]]) {
                ctx.beginPath();
                ctx.arc(px, py, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        if (pendingAnchor) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(X(pendingAnchor.t), Y(pendingAnchor.p), 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (chartStyle === "candles" && ohlcPts.length >= 2) {
        const candleW = Math.max(2, Math.min(9, (pw / ohlcPts.length) * 0.68));
        ctx.save();
        for (const p of ohlcPts) {
          const x = X(p.time);
          const isUp = p.close >= p.open;
          const col = isUp ? pal.up : pal.down;
          const yHigh = Y(p.high);
          const yLow = Y(p.low);
          const yOpen = Y(p.open);
          const yClose = Y(p.close);
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(x, yHigh);
          ctx.lineTo(x, yLow);
          ctx.stroke();
          const top = Math.min(yOpen, yClose);
          const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
          ctx.fillStyle = col;
          ctx.fillRect(x - candleW / 2, top, candleW, bodyH);
        }
        ctx.restore();
      }

      // Multi-symbol comparison overlay (%-normalized to primary series start)
      if (mode === "hist" && compareSymbol && compareHist.length >= 2 && pts.length >= 2) {
        const compInWindow = compareHist
          .map(([t, v]) => ({ time: t + IST_OFFSET, value: v }))
          .filter((p) => p.time >= t0 && p.time <= t1);
        if (compInWindow.length >= 2 && compInWindow[0].value > 0 && pts[0].value > 0) {
          const baseComp = compInWindow[0].value;
          const basePrim = pts[0].value;
          ctx.save();
          ctx.strokeStyle = "#ffb84d";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 2]);
          ctx.beginPath();
          compInWindow.forEach((cp, idx) => {
            const x = X(cp.time);
            const scaled = basePrim * (cp.value / baseComp);
            const y = Y(scaled);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Client-side drawings (Trendline, H-Line, Measure)
      if (drawings.length > 0 || pendingAnchor) {
        ctx.save();
        for (const dr of drawings) {
          if (dr.kind === "hline") {
            const y = Y(dr.p1);
            if (y < padT || y > padT + ph) continue;
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.font = "600 11px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(fmtNum(dr.p1, 1), w - padR + 8, y);
          } else if (dr.t2 != null && dr.p2 != null) {
            const x1 = X(dr.t1);
            const y1 = Y(dr.p1);
            const x2 = X(dr.t2);
            const y2 = Y(dr.p2);
            if (dr.kind === "measure") {
              ctx.fillStyle = "rgba(45, 212, 255, 0.12)";
              ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              ctx.strokeStyle = pal.accent;
              ctx.lineWidth = 1.3;
              ctx.setLineDash([3, 3]);
              ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              const dp = dr.p2 - dr.p1;
              const dpct = dr.p1 > 0 ? (dp / dr.p1) * 100 : 0;
              ctx.fillStyle = pal.ink;
              ctx.font = "600 11px Inter, system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "bottom";
              ctx.fillText(`${dp >= 0 ? "+" : "−"}₹${Math.abs(dp).toFixed(1)} (${dpct >= 0 ? "+" : "−"}${Math.abs(dpct).toFixed(2)}%)`, Math.min(x1, x2) + 4, Math.min(y1, y2) - 4);
            } else {
              ctx.strokeStyle = "#ffb84d";
              ctx.lineWidth = 1.5;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.fillStyle = "#ffb84d";
              for (const [px, py] of [[x1, y1], [x2, y2]]) {
                ctx.beginPath();
                ctx.arc(px, py, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        if (pendingAnchor) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(X(pendingAnchor.t), Y(pendingAnchor.p), 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        ctx.save();
        ctx.beginPath();
        pts.forEach((p, i) => {
          const x = X(p.time);
          const y = Y(p.value);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.75;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();
        if (chartStyle === "area") {
          ctx.lineTo(X(pts[pts.length - 1].time), padT + ph);
          ctx.lineTo(X(t0), padT + ph);
          ctx.closePath();
          const grad = ctx.createLinearGradient(0, padT, 0, padT + ph);
          grad.addColorStop(0, `${pal.accent}2e`);
          grad.addColorStop(1, `${pal.accent}00`);
          ctx.fillStyle = grad;
          ctx.fill();
        }
        ctx.restore();
      }

      // Multi-symbol comparison overlay (%-normalized to primary series start)
      if (mode === "hist" && compareSymbol && compareHist.length >= 2 && pts.length >= 2) {
        const compInWindow = compareHist
          .map(([t, v]) => ({ time: t + IST_OFFSET, value: v }))
          .filter((p) => p.time >= t0 && p.time <= t1);
        if (compInWindow.length >= 2 && compInWindow[0].value > 0 && pts[0].value > 0) {
          const baseComp = compInWindow[0].value;
          const basePrim = pts[0].value;
          ctx.save();
          ctx.strokeStyle = "#ffb84d";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 2]);
          ctx.beginPath();
          compInWindow.forEach((cp, idx) => {
            const x = X(cp.time);
            const scaled = basePrim * (cp.value / baseComp);
            const y = Y(scaled);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Client-side drawings (Trendline, H-Line, Measure)
      if (drawings.length > 0 || pendingAnchor) {
        ctx.save();
        for (const dr of drawings) {
          if (dr.kind === "hline") {
            const y = Y(dr.p1);
            if (y < padT || y > padT + ph) continue;
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.font = "600 11px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(fmtNum(dr.p1, 1), w - padR + 8, y);
          } else if (dr.t2 != null && dr.p2 != null) {
            const x1 = X(dr.t1);
            const y1 = Y(dr.p1);
            const x2 = X(dr.t2);
            const y2 = Y(dr.p2);
            if (dr.kind === "measure") {
              ctx.fillStyle = "rgba(45, 212, 255, 0.12)";
              ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              ctx.strokeStyle = pal.accent;
              ctx.lineWidth = 1.3;
              ctx.setLineDash([3, 3]);
              ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              const dp = dr.p2 - dr.p1;
              const dpct = dr.p1 > 0 ? (dp / dr.p1) * 100 : 0;
              ctx.fillStyle = pal.ink;
              ctx.font = "600 11px Inter, system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "bottom";
              ctx.fillText(`${dp >= 0 ? "+" : "−"}₹${Math.abs(dp).toFixed(1)} (${dpct >= 0 ? "+" : "−"}${Math.abs(dpct).toFixed(2)}%)`, Math.min(x1, x2) + 4, Math.min(y1, y2) - 4);
            } else {
              ctx.strokeStyle = "#ffb84d";
              ctx.lineWidth = 1.5;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.fillStyle = "#ffb84d";
              for (const [px, py] of [[x1, y1], [x2, y2]]) {
                ctx.beginPath();
                ctx.arc(px, py, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        if (pendingAnchor) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(X(pendingAnchor.t), Y(pendingAnchor.p), 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Rolling SMA 20 & SMA 50 curves when enough closes exist
      if (mode === "hist" && pts.length >= 20) {
        const closes = pts.map((p) => p.value);
        const drawCurve = (series: (number | null)[], color: string, dash: number[]) => {
          ctx.save();
          ctx.setLineDash(dash);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          let started = false;
          for (let i = 0; i < series.length; i++) {
            const val = series[i];
            if (val === null) continue;
            const x = X(pts[i].time);
            const y = Y(val);
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
          }
          if (started) ctx.stroke();
          ctx.restore();
        };
        drawCurve(computeSmaSeries(closes, 20), pal.accent, [3, 3]);
        if (pts.length >= 50) drawCurve(computeSmaSeries(closes, 50), pal.soft, [2, 4]);
        if (showBb) {
          const bb = computeBollingerBands(closes, 20, 2);
          drawCurve(bb.upper, "rgba(56, 189, 248, 0.72)", [4, 3]);
          drawCurve(bb.lower, "rgba(56, 189, 248, 0.72)", [4, 3]);
        }
      }

      // Key support / resistance levels overlay
      if (showKeyLevels && mode === "hist" && pts.length >= 7) {
        const bars =
          ohlcPts.length >= 7
            ? ohlcPts
            : pts.map((p) => ({ close: p.value }));
        const levels = computeKeyLevels(bars, atr, 4);
        ctx.save();
        ctx.font = "600 11px Inter, system-ui, sans-serif";
        ctx.setLineDash([5, 4]);
        for (const lvl of levels) {
          const ly = Y(lvl.price);
          if (ly < padT || ly > padT + ph) continue;
          const col = lvl.kind === "support" ? pal.up : pal.down;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(padL, ly);
          ctx.lineTo(w - padR, ly);
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(
            `${lvl.kind === "support" ? "S" : "R"} ${fmtNum(lvl.price, 0)} (${lvl.touches})`,
            w - padR + 8,
            ly,
          );
        }
        ctx.restore();
      }

      // Multi-symbol comparison overlay (%-normalized to primary series start)
      if (mode === "hist" && compareSymbol && compareHist.length >= 2 && pts.length >= 2) {
        const compInWindow = compareHist
          .map(([t, v]) => ({ time: t + IST_OFFSET, value: v }))
          .filter((p) => p.time >= t0 && p.time <= t1);
        if (compInWindow.length >= 2 && compInWindow[0].value > 0 && pts[0].value > 0) {
          const baseComp = compInWindow[0].value;
          const basePrim = pts[0].value;
          ctx.save();
          ctx.strokeStyle = "#ffb84d";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 2]);
          ctx.beginPath();
          compInWindow.forEach((cp, idx) => {
            const x = X(cp.time);
            const scaled = basePrim * (cp.value / baseComp);
            const y = Y(scaled);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Client-side drawings (Trendline, H-Line, Measure)
      if (drawings.length > 0 || pendingAnchor) {
        ctx.save();
        for (const dr of drawings) {
          if (dr.kind === "hline") {
            const y = Y(dr.p1);
            if (y < padT || y > padT + ph) continue;
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.font = "600 11px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(fmtNum(dr.p1, 1), w - padR + 8, y);
          } else if (dr.t2 != null && dr.p2 != null) {
            const x1 = X(dr.t1);
            const y1 = Y(dr.p1);
            const x2 = X(dr.t2);
            const y2 = Y(dr.p2);
            if (dr.kind === "measure") {
              ctx.fillStyle = "rgba(45, 212, 255, 0.12)";
              ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              ctx.strokeStyle = pal.accent;
              ctx.lineWidth = 1.3;
              ctx.setLineDash([3, 3]);
              ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              const dp = dr.p2 - dr.p1;
              const dpct = dr.p1 > 0 ? (dp / dr.p1) * 100 : 0;
              ctx.fillStyle = pal.ink;
              ctx.font = "600 11px Inter, system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "bottom";
              ctx.fillText(`${dp >= 0 ? "+" : "−"}₹${Math.abs(dp).toFixed(1)} (${dpct >= 0 ? "+" : "−"}${Math.abs(dpct).toFixed(2)}%)`, Math.min(x1, x2) + 4, Math.min(y1, y2) - 4);
            } else {
              ctx.strokeStyle = "#ffb84d";
              ctx.lineWidth = 1.5;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.fillStyle = "#ffb84d";
              for (const [px, py] of [[x1, y1], [x2, y2]]) {
                ctx.beginPath();
                ctx.arc(px, py, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        if (pendingAnchor) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(X(pendingAnchor.t), Y(pendingAnchor.p), 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // RSI(14) sub-panel when enabled
      if (useRsi) {
        const rsiTop = padT + ph + rsiGap;
        const rsiY = (val: number) => rsiTop + (1 - Math.min(100, Math.max(0, val)) / 100) * rsiH;
        ctx.save();
        ctx.strokeStyle = pal.grid;
        ctx.setLineDash([2, 3]);
        for (const lvl of [30, 70]) {
          const y = rsiY(lvl);
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(w - padR, y);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.fillStyle = pal.muted;
        ctx.font = "11px 'Inter Variable', system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("RSI 70", w - padR + 8, rsiY(70));
        ctx.fillText("RSI 30", w - padR + 8, rsiY(30));

        const rsi = computeRsiSeries(pts.map((p) => p.value), 14);
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < rsi.length; i++) {
          const rv = rsi[i];
          if (rv === null) continue;
          const x = X(pts[i].time);
          const y = rsiY(rv);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        if (started) ctx.stroke();
        ctx.restore();
      }

      // Multi-symbol comparison overlay (%-normalized to primary series start)
      if (mode === "hist" && compareSymbol && compareHist.length >= 2 && pts.length >= 2) {
        const compInWindow = compareHist
          .map(([t, v]) => ({ time: t + IST_OFFSET, value: v }))
          .filter((p) => p.time >= t0 && p.time <= t1);
        if (compInWindow.length >= 2 && compInWindow[0].value > 0 && pts[0].value > 0) {
          const baseComp = compInWindow[0].value;
          const basePrim = pts[0].value;
          ctx.save();
          ctx.strokeStyle = "#ffb84d";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 2]);
          ctx.beginPath();
          compInWindow.forEach((cp, idx) => {
            const x = X(cp.time);
            const scaled = basePrim * (cp.value / baseComp);
            const y = Y(scaled);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Client-side drawings (Trendline, H-Line, Measure)
      if (drawings.length > 0 || pendingAnchor) {
        ctx.save();
        for (const dr of drawings) {
          if (dr.kind === "hline") {
            const y = Y(dr.p1);
            if (y < padT || y > padT + ph) continue;
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.font = "600 11px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(fmtNum(dr.p1, 1), w - padR + 8, y);
          } else if (dr.t2 != null && dr.p2 != null) {
            const x1 = X(dr.t1);
            const y1 = Y(dr.p1);
            const x2 = X(dr.t2);
            const y2 = Y(dr.p2);
            if (dr.kind === "measure") {
              ctx.fillStyle = "rgba(45, 212, 255, 0.12)";
              ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              ctx.strokeStyle = pal.accent;
              ctx.lineWidth = 1.3;
              ctx.setLineDash([3, 3]);
              ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
              const dp = dr.p2 - dr.p1;
              const dpct = dr.p1 > 0 ? (dp / dr.p1) * 100 : 0;
              ctx.fillStyle = pal.ink;
              ctx.font = "600 11px Inter, system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "bottom";
              ctx.fillText(`${dp >= 0 ? "+" : "−"}₹${Math.abs(dp).toFixed(1)} (${dpct >= 0 ? "+" : "−"}${Math.abs(dpct).toFixed(2)}%)`, Math.min(x1, x2) + 4, Math.min(y1, y2) - 4);
            } else {
              ctx.strokeStyle = "#ffb84d";
              ctx.lineWidth = 1.5;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.fillStyle = "#ffb84d";
              for (const [px, py] of [[x1, y1], [x2, y2]]) {
                ctx.beginPath();
                ctx.arc(px, py, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        if (pendingAnchor) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(X(pendingAnchor.t), Y(pendingAnchor.p), 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      const drawOverlay = (val: number | null, color: string, dash: number[], text: string) => {
        if (val === null || val <= 0 || val < lo || val > hi) return;
        const oy = Y(val);
        ctx.save();
        ctx.setLineDash(dash);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(padL, oy);
        ctx.lineTo(w - padR, oy);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = color;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(text, padL + 4, Math.max(padT + 10, oy - 3));
      };

      drawOverlay(sma20Level, pal.accent, [3, 3], `SMA20 ${fmtCurrency(sma20Level ?? 0)}`);
      drawOverlay(sma50Level, pal.soft, [2, 4], `SMA50 ${fmtCurrency(sma50Level ?? 0)}`);
      drawOverlay(targetLevel, pal.up, [8, 4], `Target ${fmtCurrency(targetLevel ?? 0)}`);
      drawOverlay(stopLevel, pal.down, [4, 4], `${stopLabel} ${fmtCurrency(stopLevel ?? 0)}`);

      // Time axis
      ctx.fillStyle = pal.muted;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillText(formatPointDate(t0, mode), padL, h - padB + 10);
      ctx.textAlign = "center";
      ctx.fillText(formatPointDate((t0 + t1) / 2, mode), padL + pw / 2, h - padB + 10);
      ctx.textAlign = "right";
      ctx.fillText(formatPointDate(t1, mode), w - padR, h - padB + 10);

      // Last price marker & pill
      {
        const last = pts[pts.length - 1];
        const lx = pts.length === 1 ? padL + pw * 0.5 : X(last.time);
        const ly = Y(last.value);
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(lx, ly, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(w - padR + 4, ly - 10, padR - 6, 20, 5);
        ctx.fill();
        ctx.fillStyle = pal.bg;
        ctx.font = "600 12px 'Inter Variable', system-ui, sans-serif";
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText(fmtINR(last.value), w - padR + 8, ly);
      }

      // Crosshair (mouse/touch hover OR keyboard focus index)
      let activeIdx: number | null = focusIdxRef.current;
      if (hoverX !== null && hoverX >= padL && hoverX <= w - padR) {
        const target = t0 + ((hoverX - padL) / pw) * (t1 - t0);
        let a = 0;
        let b = pts.length - 1;
        while (a < b) {
          const mid = (a + b) >> 1;
          if (pts[mid].time < target) a = mid + 1;
          else b = mid;
        }
        if (a > 0 && Math.abs(pts[a - 1].time - target) < Math.abs(pts[a].time - target)) a -= 1;
        activeIdx = a;
      }

      if (activeIdx !== null && pts[activeIdx]) {
        const hp = pts[activeIdx];
        const hx = X(hp.time);
        const hy = Y(hp.value);
        const deltaPct = pts[0].value > 0 ? ((hp.value / pts[0].value) - 1) * 100 : 0;

        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = "rgba(148,163,184,0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx + 0.5, padT);
        ctx.lineTo(hx + 0.5, padT + ph);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = pal.bg;
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Tooltip card that never covers (hx, hy) and flips at edges
        const dateStr = formatPointDate(hp.time, mode);
        const line1 = `${dateStr}  ·  Close ${fmtCurrency(hp.value)}`;
        const line2 = `Change ${fmtDirPct(deltaPct)}${hp.time && mode === "live" && quote?.volume ? `  ·  Vol ${fmtNum(quote.volume)}` : ""}`;
        ctx.font = "600 12px 'Inter Variable', system-ui, sans-serif";
        const tw1 = ctx.measureText(line1).width;
        ctx.font = "500 12px 'Inter Variable', system-ui, sans-serif";
        const tw2 = ctx.measureText(line2).width;
        const tw = Math.max(tw1, tw2) + 22;
        const th = 42;
        const bx = hx + 12 + tw <= w - padR ? hx + 12 : Math.max(padL, hx - tw - 12);
        const by = hy - th - 10 >= 2 ? hy - th - 10 : Math.min(h - padB - th, hy + 12);

        ctx.fillStyle = pal.surface2;
        ctx.strokeStyle = pal.line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, tw, th, 8);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = "600 12px 'Inter Variable', system-ui, sans-serif";
        ctx.fillStyle = pal.ink;
        ctx.fillText(line1, bx + 11, by + 13);
        ctx.font = "500 12px 'Inter Variable', system-ui, sans-serif";
        ctx.fillStyle = deltaPct >= 0 ? pal.up : pal.down;
        ctx.fillText(line2, bx + 11, by + 29);
      }

    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    scheduleRef.current = schedule;

    const updatePointer = (clientX: number) => {
      hoverX = clientX - canvas.getBoundingClientRect().left;
      focusIdxRef.current = null;
      schedule();
    };
    const onMove = (e: MouseEvent) => updatePointer(e.clientX);
    const onTouch = (e: TouchEvent) => {
      if (e.touches[0]) updatePointer(e.touches[0].clientX);
    };
    const onLeave = () => {
      hoverX = null;
      schedule();
    };

    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", onLeave);
    canvas.addEventListener("touchstart", onTouch, { passive: true });
    canvas.addEventListener("touchmove", onTouch, { passive: true });
    canvas.addEventListener("touchend", onLeave);

    const ro = new ResizeObserver(schedule);
    ro.observe(wrap);
    const mo = new MutationObserver(() => {
      pal = readPalette();
      schedule();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-cb", "data-theme"] });

    schedule();
    if ("fonts" in document && document.fonts.status !== "loaded") {
      void document.fonts.ready.then(() => {
        if (!cancelled) schedule();
      });
    }

    return () => {
      cancelled = true;
      unsubscribeResize();
      function unsubscribeResize() {
        ro.disconnect();
        mo.disconnect();
      }
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
      canvas.removeEventListener("touchstart", onTouch);
      canvas.removeEventListener("touchmove", onTouch);
      canvas.removeEventListener("touchend", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [mode, pts, ohlcPts, chartStyle, showRsi, showBb, showKeyLevels, atr, compareSymbol, compareHist, drawings, pendingAnchor, stopLabel, quote?.volume]);

  useEffect(() => {
    scheduleRef.current();
  }, [stop, target, sma20, sma50, atr, compareSymbol, compareHist, drawings, pendingAnchor, chartStyle, showRsi, showBb, showKeyLevels]);

  return (
    <>
      {hasData && mode === "hist" && (
        <div className="chart-style-bar">
          <div className="seg seg-small" role="group" aria-label="Chart style">
            {(["area", "line", "candles"] as const).map((st) => {
              const disabled = st === "candles" && !hasCandles;
              return (
                <button
                  key={st}
                  type="button"
                  className={chartStyle === st ? "seg-on" : ""}
                  aria-pressed={chartStyle === st}
                  disabled={disabled}
                  onClick={() => setPickedStyle(st)}
                >
                  {st === "candles" ? "Candles" : st === "line" ? "Line" : "Area"}
                </button>
              );
            })}
          </div>
          {pts.length >= 16 && (
            <button
              type="button"
              className={`btn btn-ghost chart-rsi-btn ${showRsi ? "t-ctrl-on" : ""}`}
              aria-pressed={showRsi}
              onClick={() => setShowRsi((v) => !v)}
            >
              RSI(14)
            </button>
          )}
          {mode === "hist" && pts.length >= 20 && (
            <button
              type="button"
              className={`btn btn-ghost chart-rsi-btn ${showBb ? "t-ctrl-on" : ""}`}
              aria-pressed={showBb}
              onClick={() => setShowBb((v) => !v)}
            >
              BB(20,2)
            </button>
          )}
          {mode === "hist" && pts.length >= 7 && (
            <button
              type="button"
              className={`btn btn-ghost chart-rsi-btn ${showKeyLevels ? "t-ctrl-on" : ""}`}
              aria-pressed={showKeyLevels}
              onClick={() => setShowKeyLevels((v) => !v)}
            >
              Key levels
            </button>
          )}
          {zoomCount !== null && (
            <button
              type="button"
              className="btn btn-ghost chart-rsi-btn"
              onClick={() => setZoomCount(null)}
            >
              Reset zoom
            </button>
          )}
          <div className="seg seg-small" role="group" aria-label="Chart drawing tools">
            {(["trend", "hline", "measure"] as const).map((tool) => (
              <button
                key={tool}
                type="button"
                className={drawTool === tool ? "seg-on" : ""}
                aria-pressed={drawTool === tool}
                onClick={() => {
                  setPendingAnchor(null);
                  setDrawTool((cur) => (cur === tool ? "none" : tool));
                }}
              >
                {tool === "trend" ? "Trend" : tool === "hline" ? "H-Line" : "Measure"}
              </button>
            ))}
          </div>
          {drawings.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost chart-rsi-btn"
              onClick={() => {
                setPendingAnchor(null);
                setDrawingsBySym((prev) => ({ ...prev, [symbolKey]: [] }));
                saveDrawings(symbolKey, []);
              }}
            >
              Clear ({drawings.length})
            </button>
          )}
        </div>
      )}
      {drawTool !== "none" && (
        <p className="muted small" style={{ margin: "0 0 6px" }}>
          {drawTool === "hline"
            ? "Click on the chart to place a horizontal level."
            : pendingAnchor
              ? "Click a second point to complete the drawing."
              : `Click start point on chart for ${drawTool === "trend" ? "trendline" : "% measure"}.`}
        </p>
      )}
      {compareSymbol && mode === "hist" && compareHist.length >= 2 && pts.length >= 2 && (
        <p className="muted small num" style={{ margin: "0 0 6px" }}>
          Comparing vs <strong style={{ color: "#ffb84d" }}>{compareSymbol.replace(/\.(NS|BO)$/i, "")}</strong> (%-normalized from range start)
        </p>
      )}
      {showKeyLevels && mode === "hist" && pts.length >= 7 && (
        <p className="muted small" style={{ margin: "0 0 6px" }}>
          Key levels: Where price has reacted before. Not a prediction.
        </p>
      )}

      <div
        className={`chart-wrap ${loading && !hasData ? "chart-skeleton" : ""}`}
        ref={wrapRef}
        aria-busy={loading && !hasData}
        onWheel={(e) => {
          if (!(e.ctrlKey || e.metaKey) || rawPts.length <= 15) return;
          e.preventDefault();
          const cur = zoomCount ?? rawPts.length;
          const next = e.deltaY < 0 ? Math.max(15, Math.round(cur * 0.85)) : Math.min(rawPts.length, Math.round(cur * 1.18));
          setZoomCount(next >= rawPts.length ? null : next);
        }}
      >
        <canvas
          ref={canvasRef}
          className="chart-el"
          tabIndex={0}
          role="img"
          aria-label={summaryText}
          onKeyDown={handleCanvasKeyDown}
          onClick={(e) => {
            if (drawTool === "none" || !boundsRef.current) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const b = boundsRef.current;
            const cx = e.clientX - rect.left;
            const cy = e.clientY - rect.top;
            if (cx < b.padL || cx > rect.width - b.padR || cy < b.padT || cy > b.padT + b.ph) return;
            const t = b.t0 + ((cx - b.padL) / b.pw) * (b.t1 - b.t0);
            const p = b.lo + (1 - (cy - b.padT) / b.ph) * (b.hi - b.lo);
            if (drawTool === "hline") {
              const next = [...drawings, { id: `${Date.now()}`, kind: "hline" as const, t1: t, p1: p }];
              setDrawingsBySym((prev) => ({ ...prev, [symbolKey]: next }));
              saveDrawings(symbolKey, next);
              setDrawTool("none");
              return;
            }
            if (!pendingAnchor) {
              setPendingAnchor({ t, p });
            } else {
              const next = [
                ...drawings,
                { id: `${Date.now()}`, kind: drawTool, t1: pendingAnchor.t, p1: pendingAnchor.p, t2: t, p2: p },
              ];
              setDrawingsBySym((prev) => ({ ...prev, [symbolKey]: next }));
              saveDrawings(symbolKey, next);
              setPendingAnchor(null);
              setDrawTool("none");
            }
          }}
        >
          {summaryText}
        </canvas>
        {error ? (
          <div className="chart-empty">
            <span className="txt-error">
              <span aria-hidden="true">⊗ </span>
              {error}
            </span>
            {onRetry && (
              <button type="button" className="btn btn-ghost" onClick={onRetry}>
                Retry
              </button>
            )}
          </div>
        ) : !hasData ? (
          quote ? (
            <div className="chart-fallback-range" role="region" aria-label={`${stockName} intraday and 52-week range`}>
              <div className="range-bar-card">
                <div className="range-bar-head num">
                  <span>{marketOpen ? "Today's range" : "Last session range"}</span>
                  <span className={dirClass(dirOf(quote.changePct))}>
                    Last {fmtCurrency(quote.ltp)} ({fmtDirPct(quote.changePct)})
                  </span>
                </div>
                {(() => {
                  const loDay = quote.low > 0 ? quote.low : Math.min(quote.ltp, quote.prevClose || quote.ltp);
                  const hiDay = quote.high > loDay ? quote.high : Math.max(quote.ltp, quote.prevClose || quote.ltp);
                  const spanDay = Math.max(0.01, hiDay - loDay);
                  const ltpPct = Math.min(100, Math.max(0, ((quote.ltp - loDay) / spanDay) * 100));
                  const pcPct = quote.prevClose > 0 ? Math.min(100, Math.max(0, ((quote.prevClose - loDay) / spanDay) * 100)) : null;
                  return (
                    <>
                      <div className="range-track">
                        <div className="range-fill" style={{ width: `${ltpPct}%` }} />
                        {pcPct !== null && (
                          <span className="range-pin range-pin-prev" style={{ left: `${pcPct}%` }} title={`Prev close ${fmtCurrency(quote.prevClose)}`} />
                        )}
                        <span className="range-pin range-pin-ltp" style={{ left: `${ltpPct}%` }} title={`Last ${fmtCurrency(quote.ltp)}`} />
                      </div>
                      <div className="range-bar-labels num">
                        <span>Low {fmtCurrency(loDay)}</span>
                        {quote.prevClose > 0 && <span className="muted">Prev close {fmtCurrency(quote.prevClose)}</span>}
                        <span>High {fmtCurrency(hiDay)}</span>
                      </div>
                    </>
                  );
                })()}
              </div>

              {quote.y52h != null && quote.y52l != null && quote.y52h > quote.y52l && (
                <div className="range-bar-card">
                  <div className="range-bar-head num">
                    <span>52-week range</span>
                    <span className="muted">
                      {fmtNum(((quote.ltp - quote.y52l) / (quote.y52h - quote.y52l)) * 100, 0)}% of 52W span
                    </span>
                  </div>
                  <div className="range-track">
                    <div
                      className="range-fill"
                      style={{ width: `${Math.min(100, Math.max(0, ((quote.ltp - quote.y52l) / (quote.y52h - quote.y52l)) * 100))}%` }}
                    />
                    <span
                      className="range-pin range-pin-ltp"
                      style={{ left: `${Math.min(100, Math.max(0, ((quote.ltp - quote.y52l) / (quote.y52h - quote.y52l)) * 100))}%` }}
                    />
                  </div>
                  <div className="range-bar-labels num">
                    <span>52W Low {fmtCurrency(quote.y52l)}</span>
                    <span>52W High {fmtCurrency(quote.y52h)}</span>
                  </div>
                </div>
              )}

              <div className="range-fallback-foot">
                <p className="muted small" style={{ margin: 0 }}>
                  {mode === "live" && !marketOpen && totalHistCount >= 2
                    ? "The market is closed. Showing the last session's range; select 3M or 1M for daily closes."
                    : !marketOpen
                      ? "The market is closed and price history is still loading. Showing last session's range instead."
                      : "Price history is still loading for this stock. Showing today's range instead."}
                  {feedNote ? ` (${feedNote})` : ""}
                </p>
                {onRetry && (
                  <button type="button" className="btn btn-ghost" onClick={onRetry}>
                    Retry
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="chart-empty">
              <span>
                {loading
                  ? "Loading price history…"
                  : mode === "live" && !marketOpen
                    ? "The market is closed. Waiting for session summary."
                    : "Price history is still loading for this stock."}
              </span>
              {onRetry && !loading && (
                <button type="button" className="btn btn-ghost" onClick={onRetry}>
                  Retry
                </button>
              )}
            </div>
          )
        ) : null}
      </div>

      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Overlay legend differentiated by line style + colour */}
      <div className="chart-legend" aria-label="Chart line legend">
        <span className="chart-legend-item">
          <svg width="22" height="8" aria-hidden="true">
            <line x1="0" y1="4" x2="22" y2="4" stroke="var(--accent)" strokeWidth="2" />
          </svg>
          Price
        </span>
        {sma50 !== null && sma50 > 0 && (
          <span className="chart-legend-item">
            <svg width="22" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="22" y2="4" stroke="var(--text-soft)" strokeWidth="1.5" strokeDasharray="2 4" />
            </svg>
            50-day SMA
          </span>
        )}
        {target !== null && target > 0 && (
          <span className="chart-legend-item">
            <svg width="22" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="22" y2="4" stroke="var(--up)" strokeWidth="1.5" strokeDasharray="8 4" />
            </svg>
            Target (+8%)
          </span>
        )}
        {stop !== null && stop > 0 && (
          <span className="chart-legend-item">
            <svg width="22" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="22" y2="4" stroke="var(--down)" strokeWidth="1.5" strokeDasharray="4 4" />
            </svg>
            {stopLabel}
          </span>
        )}
      </div>

      {showData && (
        <div className="chart-data-wrap">
          <table className="tr-table chart-data-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col" className="col-num">
                  Open
                </th>
                <th scope="col" className="col-num">
                  High
                </th>
                <th scope="col" className="col-num">
                  Low
                </th>
                <th scope="col" className="col-num">
                  Close
                </th>
                <th scope="col" className="col-num">
                  Volume
                </th>
              </tr>
            </thead>
            <tbody>
              {(ohlcPts.length >= 2
                ? [...ohlcPts].reverse().map((p) => (
                    <tr key={p.time}>
                      <td>{formatPointDate(p.time, mode)}</td>
                      <td className="col-num">{fmtCurrency(p.open)}</td>
                      <td className="col-num">{fmtCurrency(p.high)}</td>
                      <td className="col-num">{fmtCurrency(p.low)}</td>
                      <td className="col-num">{fmtCurrency(p.close)}</td>
                      <td className="col-num">{fmtNum(p.volume)}</td>
                    </tr>
                  ))
                : [...pts].reverse().map((p) => (
                    <tr key={p.time}>
                      <td>{formatPointDate(p.time, mode)}</td>
                      <td className="col-num">—</td>
                      <td className="col-num">—</td>
                      <td className="col-num">—</td>
                      <td className="col-num">{fmtCurrency(p.value)}</td>
                      <td className="col-num">—</td>
                    </tr>
                  )))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
});
