import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  computeBollingerBands,
  computeKeyLevels,
  computeSupertrend,
  computeVwapSeries,
  computeWholeNumberLevels,
  type IndicatorBar,
} from "../lib/chartIndicators";
import { avatarHue, fmtCurrency, fmtDirPct, fmtNum, IST_OFFSET, tickerOf } from "../lib/format";
import type { Quote } from "../types/market";
import "./chart-pro.css";

export type ChartMode = "live" | "hist";
export type ChartStyle = "candles" | "heikin" | "ohlc" | "line" | "area";

interface HLineDrawing {
  id: string;
  price: number;
}

interface OhlcPoint {
  time: number; // unix sec
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface HoverSnapshot {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  pct: number | null;
}

const STUDY_DEFS = [
  { key: "sma20", label: "SMA (20)", cat: "Moving Averages", pane: "overlay", color: "#38bdf8", desc: "Simple moving average" },
  { key: "sma50", label: "SMA (50)", cat: "Moving Averages", pane: "overlay", color: "#a78bfa", desc: "Medium-term trend average" },
  { key: "ema9", label: "EMA (9)", cat: "Moving Averages", pane: "overlay", color: "#22d3ee", desc: "Fast exponential average" },
  { key: "ema21", label: "EMA (21)", cat: "Moving Averages", pane: "overlay", color: "#e5c158", desc: "Swing exponential average" },
  { key: "bb", label: "Bollinger Bands (20, 2)", cat: "Bands & Overlays", pane: "overlay", color: "#60a5fa", desc: "±2σ volatility envelope" },
  { key: "vwap", label: "Cumulative VWAP", cat: "Volume & Volatility", pane: "overlay", color: "#f59e0b", desc: "Volume-weighted average price" },
  { key: "supertrend", label: "Supertrend (10, 3)", cat: "Bands & Overlays", pane: "overlay", color: "#26a69a", desc: "ATR trend-following line" },
  { key: "keylevels", label: "Key S/R Levels", cat: "Bands & Overlays", pane: "overlay", color: "#f472b6", desc: "Auto swing support & resistance" },
  { key: "rounds", label: "Round-Number Guides", cat: "Bands & Overlays", pane: "overlay", color: "#c9b06b", desc: "WholeNumbers horizontal grid" },
  { key: "rsi", label: "RSI (14)", cat: "Oscillators", pane: "pane", color: "#a78bfa", desc: "Relative Strength Index sub-pane" },
  { key: "macd", label: "MACD (12, 26, 9)", cat: "Oscillators", pane: "pane", color: "#22d3ee", desc: "Trend momentum sub-pane" },
] as const;

type StudyKey = (typeof STUDY_DEFS)[number]["key"];

function smaSeries(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function emaSeries(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function rsiSeries(values: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let g = 0;
  let l = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) g += d;
    else l -= d;
  }
  let ag = g / period;
  let al = l / period;
  out[period] = al === 0 ? (ag > 0 ? 100 : 50) : 100 - 100 / (1 + ag / al);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    ag = (ag * (period - 1) + Math.max(0, d)) / period;
    al = (al * (period - 1) + Math.max(0, -d)) / period;
    out[i] = al === 0 ? (ag > 0 ? 100 : 50) : 100 - 100 / (1 + ag / al);
  }
  return out;
}

function macdSeries(values: number[]) {
  const e12 = emaSeries(values, 12);
  const e26 = emaSeries(values, 26);
  const macd: Array<number | null> = values.map((_, i) =>
    e12[i] != null && e26[i] != null ? (e12[i] as number) - (e26[i] as number) : null,
  );
  const start = macd.findIndex((v) => v != null);
  const sig: Array<number | null> = new Array(values.length).fill(null);
  const hist: Array<number | null> = new Array(values.length).fill(null);
  if (start >= 0) {
    const sub = emaSeries(macd.slice(start).map((v) => v ?? 0), 9);
    for (let i = 0; i < sub.length; i++) {
      const idx = start + i;
      sig[idx] = sub[i];
      if (macd[idx] != null && sub[i] != null) {
        hist[idx] = (macd[idx] as number) - (sub[i] as number);
      }
    }
  }
  return { macd, sig, hist };
}

function toHeikinAshi(bars: OhlcPoint[]): OhlcPoint[] {
  const out: OhlcPoint[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const close = (b.open + b.high + b.low + b.close) / 4;
    const open = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({
      time: b.time,
      open,
      high: Math.max(b.high, open, close),
      low: Math.min(b.low, open, close),
      close,
      volume: b.volume,
    });
  }
  return out;
}

function loadHLines(sym: string): HLineDrawing[] {
  try {
    const raw = window.localStorage.getItem(`ce.chart.hlines.${sym}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 16) : [];
  } catch {
    return [];
  }
}

function saveHLines(sym: string, list: HLineDrawing[]) {
  try {
    window.localStorage.setItem(`ce.chart.hlines.${sym}`, JSON.stringify(list.slice(0, 16)));
  } catch {
    // ignore storage limits
  }
}

function fmtVol(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1e7) return `${(v / 1e7).toFixed(2)}Cr`;
  if (v >= 1e5) return `${(v / 1e5).toFixed(2)}L`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(Math.round(v));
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
  loading = false,
  error = null,
  onRetry,
  quote,
  marketOpen = true,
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
  void totalHistCount;
  void sma20;
  void sma50;
  void rangeLabel;

  const shellRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);

  const [style, setStyle] = useState<ChartStyle>("candles");
  const [logScale, setLogScale] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [indOpen, setIndOpen] = useState(false);
  const [hlineMode, setHlineMode] = useState(false);
  const [activeRange, setActiveRange] = useState<"1M" | "3M" | "6M" | "1Y" | "ALL">(() =>
    mode === "hist" ? "3M" : "ALL",
  );
  const [hover, setHover] = useState<HoverSnapshot | null>(null);
  const [hlinesBySym, setHlinesBySym] = useState<Record<string, HLineDrawing[]>>({});

  const [studies, setStudies] = useState<Record<StudyKey, boolean>>({
    sma20: true,
    sma50: false,
    ema9: false,
    ema21: false,
    bb: false,
    vwap: false,
    supertrend: false,
    keylevels: false,
    rounds: true,
    rsi: false,
    macd: false,
  });

  const toggleStudy = useCallback((k: StudyKey) => {
    setStudies((prev) => ({ ...prev, [k]: !prev[k] }));
  }, []);

  const hlines = useMemo(
    () => hlinesBySym[symbolKey] ?? loadHLines(symbolKey),
    [hlinesBySym, symbolKey],
  );

  // Build sorted, deduplicated OHLCV bar array
  const bars = useMemo<OhlcPoint[]>(() => {
    const map = new Map<number, OhlcPoint>();
    if (ohlcHist.length >= 2) {
      for (const row of ohlcHist) {
        const [t, o, h, l, c, v] = row;
        if (!Number.isFinite(t) || !Number.isFinite(c) || c <= 0) continue;
        const ts = Math.floor(t + (mode === "live" ? IST_OFFSET : 0));
        map.set(ts, { time: ts, open: o || c, high: h || c, low: l || c, close: c, volume: v || 0 });
      }
    } else {
      for (const row of hist) {
        const [t, c] = row;
        if (!Number.isFinite(t) || !Number.isFinite(c) || c <= 0) continue;
        const ts = Math.floor(t + (mode === "live" ? IST_OFFSET : 0));
        map.set(ts, { time: ts, open: c, high: c, low: c, close: c, volume: 0 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.time - b.time);
  }, [hist, ohlcHist, mode]);

  const displayBars = useMemo(
    () => (style === "heikin" ? toHeikinAshi(bars) : bars),
    [bars, style],
  );

  const lastBar = displayBars.length > 0 ? displayBars[displayBars.length - 1] : null;
  const shown = hover ?? (lastBar
    ? {
        ...lastBar,
        pct: lastBar.open > 0 ? ((lastBar.close - lastBar.open) / lastBar.open) * 100 : null,
      }
    : null);

  const activeStudyCount = useMemo(
    () => Object.values(studies).filter(Boolean).length,
    [studies],
  );

  useEffect(() => {
    if (!isFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [isFullscreen]);

  // Apply quick range buttons to Lightweight Charts timeScale
  const applyRange = useCallback(
    (r: "1M" | "3M" | "6M" | "1Y" | "ALL") => {
      setActiveRange(r);
      const chart = chartRef.current;
      if (!chart || displayBars.length === 0) return;
      if (r === "ALL") {
        // Load ALL bars so dragging/scrolling left reveals full history smoothly,
    // starting zoomed cleanly to the last ~90 bars for readability (like Alphave/TradingView).
    if (mode === "hist" && displayBars.length > 90) {
      const n = displayBars.length;
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 92), to: n + 5 });
    } else {
      chart.timeScale().fitContent();
    }
        return;
      }
      const countMap = { "1M": 22, "3M": 66, "6M": 130, "1Y": 250 };
      const n = displayBars.length;
      const take = Math.min(n, countMap[r]);
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - take - 2), to: n + 3 });
    },
    [displayBars.length],
  );

  // Build & sync TradingView Lightweight Charts v5 instance
  useEffect(() => {
    const el = mountRef.current;
    if (!el || displayBars.length < 2) return;

    const isTouchNarrow = window.matchMedia?.("(max-width: 680px)").matches;
    const isCb = document.documentElement.dataset.cb === "true";
    const upCol = isCb ? "#38bdf8" : "#26a69a";
    const downCol = isCb ? "#f97316" : "#ef5350";

    const chart = createChart(el, {
      width: el.clientWidth || 640,
      height: el.clientHeight || (isTouchNarrow ? 340 : 420),
      layout: {
        background: { type: ColorType.Solid, color: "#0a0e13" },
        textColor: "#8b97a3",
        fontFamily: '"Inter Variable", system-ui, -apple-system, sans-serif',
        fontSize: 11,
        panes: {
          separatorColor: "rgba(255,255,255,0.08)",
          separatorHoverColor: "rgba(34,211,238,0.45)",
          enableResize: true,
        },
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(139,151,163,0.48)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#1b2636",
        },
        horzLine: {
          color: "rgba(139,151,163,0.48)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#1b2636",
        },
      },
      rightPriceScale: {
        borderColor: "rgba(255,255,255,0.07)",
        scaleMargins: { top: 0.08, bottom: 0.24 },
        mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        entireTextOnly: true,
      },
      timeScale: {
        borderColor: "rgba(255,255,255,0.07)",
        timeVisible: mode === "live",
        secondsVisible: false,
        rightOffset: 6,
        fixLeftEdge: false,
        fixRightEdge: false,
        minBarSpacing: 2,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        // Allow vertical page scroll on narrow touchscreens without getting trapped inside the chart.
        vertTouchDrag: !isTouchNarrow,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });
    chartRef.current = chart;
    priceLinesRef.current = [];

    // Primary Series (pane 0)
    const seriesOpts = { priceLineColor: "#22d3ee", lastValueVisible: true };
    let mainSeries: ISeriesApi<SeriesType>;
    if (style === "candles" || style === "heikin") {
      const s = chart.addSeries(CandlestickSeries, {
        ...seriesOpts,
        upColor: upCol,
        downColor: downCol,
        borderUpColor: upCol,
        borderDownColor: downCol,
        wickUpColor: upCol,
        wickDownColor: downCol,
      });
      s.setData(
        displayBars.map((b) => ({
          time: b.time as UTCTimestamp,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        })),
      );
      mainSeries = s;
    } else if (style === "ohlc") {
      const s = chart.addSeries(BarSeries, {
        ...seriesOpts,
        upColor: upCol,
        downColor: downCol,
      });
      s.setData(
        displayBars.map((b) => ({
          time: b.time as UTCTimestamp,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        })),
      );
      mainSeries = s;
    } else if (style === "line") {
      const s = chart.addSeries(LineSeries, {
        ...seriesOpts,
        color: "#22d3ee",
        lineWidth: 2,
      });
      s.setData(displayBars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
      mainSeries = s;
    } else {
      const s = chart.addSeries(AreaSeries, {
        ...seriesOpts,
        lineColor: "#22d3ee",
        topColor: "rgba(34,211,238,0.24)",
        bottomColor: "rgba(34,211,238,0.01)",
        lineWidth: 2,
      });
      s.setData(displayBars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
      mainSeries = s;
    }
    mainSeriesRef.current = mainSeries;

    // Volume histogram pinned to bottom 20% of pane 0
    if (bars.some((b) => b.volume > 0)) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "vol",
        lastValueVisible: false,
        priceLineVisible: false,
      });
      chart.priceScale("vol").applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      volSeries.setData(
        bars.map((b) => ({
          time: b.time as UTCTimestamp,
          value: b.volume,
          color: b.close >= b.open ? "rgba(38,166,154,0.34)" : "rgba(239,83,80,0.34)",
        })),
      );
    }

    // Helper for overlay lines
    const closes = bars.map((b) => b.close);
    const indBars: IndicatorBar[] = bars;
    const addOverlay = (arr: Array<number | null>, color: string, width: 1 | 2 = 1, lineStyle = LineStyle.Solid) => {
      const pts = [];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] != null && Number.isFinite(arr[i] as number)) {
          pts.push({ time: bars[i].time as UTCTimestamp, value: arr[i] as number });
        }
      }
      if (pts.length < 2) return;
      const ls = chart.addSeries(LineSeries, {
        color,
        lineWidth: width,
        lineStyle,
        lastValueVisible: false,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
      });
      ls.setData(pts);
    };

    if (studies.sma20) addOverlay(smaSeries(closes, 20), "#38bdf8", 1);
    if (studies.sma50) addOverlay(smaSeries(closes, 50), "#a78bfa", 1, LineStyle.Dotted);
    if (studies.ema9) addOverlay(emaSeries(closes, 9), "#22d3ee", 1);
    if (studies.ema21) addOverlay(emaSeries(closes, 21), "#e5c158", 1);
    if (studies.bb) {
      const bb = computeBollingerBands(closes, 20, 2);
      addOverlay(bb.upper, "rgba(96,165,250,0.7)", 1, LineStyle.Dashed);
      addOverlay(bb.lower, "rgba(96,165,250,0.7)", 1, LineStyle.Dashed);
    }
    if (studies.vwap) addOverlay(computeVwapSeries(indBars), "#f59e0b", 1);
    if (studies.supertrend) {
      const st = computeSupertrend(indBars, 10, 3);
      const stUp: Array<number | null> = st.line.map((v, i) => (st.dir[i] === 1 ? v : null));
      const stDn: Array<number | null> = st.line.map((v, i) => (st.dir[i] === -1 ? v : null));
      addOverlay(stUp, upCol, 2);
      addOverlay(stDn, downCol, 2);
    }

    // WholeNumbers subtle horizontal guides
    if (studies.rounds && !logScale) {
      const lo = Math.min(...bars.map((b) => b.low));
      const hi = Math.max(...bars.map((b) => b.high));
      for (const lv of computeWholeNumberLevels(lo, hi, 5)) {
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: lv,
            color: "rgba(229,193,88,0.12)",
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: false,
            title: "",
          }),
        );
      }
    }

    // Auto Key S/R Levels
    if (studies.keylevels && bars.length >= 7) {
      for (const lv of computeKeyLevels(indBars, atr, 4)) {
        const col = lv.kind === "support" ? upCol : downCol;
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: lv.price,
            color: col,
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: `${lv.kind === "support" ? "S" : "R"} (${lv.touches})`,
          }),
        );
      }
    }

    // Stop / Target lines
    if (stop != null && Number.isFinite(stop)) {
      priceLinesRef.current.push(
        mainSeries.createPriceLine({
          price: stop,
          color: "#ef5350",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: stopLabel,
        }),
      );
    }
    if (target != null && Number.isFinite(target)) {
      priceLinesRef.current.push(
        mainSeries.createPriceLine({
          price: target,
          color: "#26a69a",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "Target",
        }),
      );
    }

    // User-drawn H-Lines
    for (const hl of hlines) {
      priceLinesRef.current.push(
        mainSeries.createPriceLine({
          price: hl.price,
          color: "#e5c158",
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: "H-Line",
        }),
      );
    }

    // Compare overlay (%-normalized to start price)
    if (mode === "hist" && compareSymbol && compareHist.length >= 2 && bars[0].close > 0) {
      const baseC = compareHist[0][1];
      const baseP = bars[0].close;
      if (baseC > 0) {
        const cmpPts = compareHist
          .map(([t, v]) => ({ time: Math.floor(t) as UTCTimestamp, value: baseP * (v / baseC) }))
          .filter((p) => p.time >= (bars[0].time as UTCTimestamp));
        if (cmpPts.length >= 2) {
          const cmpS = chart.addSeries(LineSeries, {
            color: "#ffb84d",
            lineWidth: 2,
            lineStyle: LineStyle.Dashed,
            lastValueVisible: true,
            priceLineVisible: false,
            title: tickerOf(compareSymbol),
          });
          cmpS.setData(cmpPts);
        }
      }
    }

    // Sub-pane index counter
    let nextPane = 1;
    if (studies.rsi && bars.length > 16) {
      const rData = rsiSeries(closes, 14);
      const pts = rData
        .map((v, i) => (v != null ? { time: bars[i].time as UTCTimestamp, value: v } : null))
        .filter((x): x is { time: UTCTimestamp; value: number } => x !== null);
      if (pts.length > 2) {
        const rs = chart.addSeries(
          LineSeries,
          { color: "#a78bfa", lineWidth: 2, lastValueVisible: true, priceLineVisible: false, title: "RSI" },
          nextPane,
        );
        rs.setData(pts);
        rs.createPriceLine({ price: 70, color: "rgba(239,83,80,0.45)", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
        rs.createPriceLine({ price: 30, color: "rgba(38,166,154,0.45)", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
        nextPane += 1;
      }
    }

    if (studies.macd && bars.length > 30) {
      const m = macdSeries(closes);
      const hPts = m.hist
        .map((v, i) =>
          v != null
            ? {
                time: bars[i].time as UTCTimestamp,
                value: v,
                color: v >= 0 ? "rgba(38,166,154,0.65)" : "rgba(239,83,80,0.65)",
              }
            : null,
        )
        .filter((x): x is { time: UTCTimestamp; value: number; color: string } => x !== null);
      const mPts = m.macd
        .map((v, i) => (v != null ? { time: bars[i].time as UTCTimestamp, value: v } : null))
        .filter((x): x is { time: UTCTimestamp; value: number } => x !== null);
      const sPts = m.sig
        .map((v, i) => (v != null ? { time: bars[i].time as UTCTimestamp, value: v } : null))
        .filter((x): x is { time: UTCTimestamp; value: number } => x !== null);
      if (hPts.length > 2) {
        const hs = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, nextPane);
        hs.setData(hPts);
        const ms = chart.addSeries(LineSeries, { color: "#22d3ee", lineWidth: 1, priceLineVisible: false, lastValueVisible: true, title: "MACD" }, nextPane);
        ms.setData(mPts);
        const ss = chart.addSeries(LineSeries, { color: "#f59e0b", lineWidth: 1, priceLineVisible: false, lastValueVisible: false }, nextPane);
        ss.setData(sPts);
      }
    }

    // Alphave 4:1 pane stretch factor (price pane gets 4× height of each oscillator!)
    try {
      chart.panes().forEach((pane, idx) => {
        pane.setStretchFactor(idx === 0 ? 4 : 1);
      });
    } catch {
      // ignore older runtime quirk
    }

    // Live hover OHLCV readout
    const barByTime = new Map<number, OhlcPoint>();
    for (const b of displayBars) barByTime.set(b.time, b);

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== "number") {
        setHover(null);
        return;
      }
      const b = barByTime.get(param.time);
      if (!b) return;
      setHover({
        ...b,
        pct: b.open > 0 ? ((b.close - b.open) / b.open) * 100 : null,
      });
    });

    // Click to place H-Line when tool is active
    chart.subscribeClick((param) => {
      if (!hlineMode || !param.point) return;
      const price = mainSeries.coordinateToPrice(param.point.y);
      if (price == null || !Number.isFinite(price)) return;
      const next = [...hlines, { id: String(Date.now()), price: Number(price.toFixed(2)) }];
      setHlinesBySym((prev) => ({ ...prev, [symbolKey]: next }));
      saveHLines(symbolKey, next);
      setHlineMode(false);
    });

    // Load ALL bars so dragging/scrolling left reveals full history smoothly,
    // starting zoomed cleanly to the last ~90 bars for readability (like Alphave/TradingView).
    if (mode === "hist" && displayBars.length > 90) {
      const n = displayBars.length;
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 92), to: n + 5 });
    } else {
      chart.timeScale().fitContent();
    }

    const ro = new ResizeObserver(() => {
      if (!mountRef.current || !chartRef.current) return;
      chartRef.current.applyOptions({
        width: mountRef.current.clientWidth,
        height: mountRef.current.clientHeight,
      });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      priceLinesRef.current = [];
    };
  }, [
    displayBars,
    bars,
    style,
    logScale,
    mode,
    studies,
    atr,
    stop,
    stopLabel,
    target,
    hlines,
    hlineMode,
    symbolKey,
    compareSymbol,
    compareHist,
  ]);

  const handlePng = () => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      const c = chart.takeScreenshot();
      const a = document.createElement("a");
      a.download = `${tickerOf(symbolKey)}-chart.png`;
      a.href = c.toDataURL("image/png");
      a.click();
    } catch {
      // ignore screenshot errors
    }
  };

  const sym = tickerOf(symbolKey);
  const lastPrice = quote?.ltp ?? lastBar?.close ?? null;
  const lastPct = quote?.changePct ?? shown?.pct ?? null;
  const dirCls = lastPct == null ? "flat" : lastPct > 0.005 ? "up" : lastPct < -0.005 ? "dn" : "flat";
  const hue = avatarHue(sym);

  return (
    <div ref={shellRef} className={`cp-shell${isFullscreen ? " cp-fullscreen" : ""}`}>
      {/* Top Header Bar */}
      <div className="cp-topbar">
        <div className="cp-id">
          <span
            className="cp-logo"
            style={{ background: `linear-gradient(145deg, hsl(${hue}, 62%, 38%), hsl(${hue}, 58%, 22%))` }}
            aria-hidden="true"
          >
            {sym.slice(0, 2)}
          </span>
          <div className="cp-id-text">
            <div className="cp-id-row">
              <span className="cp-sym">{sym}</span>
              <span className={`cp-live-pill${marketOpen ? " is-live" : ""}`}>
                <i className="cp-live-dot" aria-hidden="true" />
                {marketOpen ? "Live" : "EOD"}
              </span>
            </div>
            <span className="cp-name">{stockName}</span>
          </div>
        </div>
        <div className="cp-price-group">
          <span className="cp-price">{lastPrice != null ? fmtCurrency(lastPrice) : "—"}</span>
          <span className={`cp-chg ${dirCls}`}>{lastPct != null ? fmtDirPct(lastPct) : "—"}</span>
        </div>
      </div>

      {/* Primary Toolbar */}
      <div className="cp-toolbar" role="toolbar" aria-label="Chart controls">
        {(
          [
            ["candles", "Candles"],
            ["heikin", "Heikin"],
            ["ohlc", "Bars"],
            ["line", "Line"],
            ["area", "Area"],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`cp-btn${style === k ? " is-on" : ""}`}
            aria-pressed={style === k}
            onClick={() => setStyle(k)}
          >
            {lbl}
          </button>
        ))}

        <span className="cp-vsep" aria-hidden="true" />

        <button
          type="button"
          className={`cp-btn cp-btn-gold${activeStudyCount > 0 ? " is-on" : ""}`}
          onClick={() => setIndOpen(true)}
        >
          <span>Indicators</span>
          {activeStudyCount > 0 && <span className="cp-ind-count">{activeStudyCount}</span>}
        </button>

        <button
          type="button"
          className={`cp-btn${studies.rsi ? " is-on" : ""}`}
          onClick={() => toggleStudy("rsi")}
        >
          RSI
        </button>
        <button
          type="button"
          className={`cp-btn${studies.macd ? " is-on" : ""}`}
          onClick={() => toggleStudy("macd")}
        >
          MACD
        </button>
        <button
          type="button"
          className={`cp-btn${studies.supertrend ? " is-on" : ""}`}
          onClick={() => toggleStudy("supertrend")}
        >
          Supertrend
        </button>

        <span className="cp-spacer" />

        <button type="button" className="cp-btn" onClick={handlePng} title="Save chart image">
          PNG
        </button>
        <button
          type="button"
          className={`cp-btn${isFullscreen ? " is-on" : ""}`}
          onClick={() => setIsFullscreen((v) => !v)}
        >
          {isFullscreen ? "Exit Full" : "Fullscreen"}
        </button>
      </div>

      {/* Body: Left Drawing Rail + Lightweight Charts v5 Canvas */}
      <div className="cp-body">
        <div className="cp-drawbar" aria-label="Chart drawing tools">
          <button
            type="button"
            className={`cp-tool${!hlineMode ? " is-on" : ""}`}
            title="Crosshair / Pan"
            onClick={() => setHlineMode(false)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M12 2v20M2 12h20" />
            </svg>
          </button>
          <button
            type="button"
            className={`cp-tool${hlineMode ? " is-on" : ""}`}
            title="Drop Horizontal Price Line"
            onClick={() => setHlineMode((v) => !v)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 12h18" />
              <circle cx="12" cy="12" r="2.5" fill="currentColor" />
            </svg>
          </button>
          <button
            type="button"
            className="cp-tool"
            title="Fit entire history"
            onClick={() => applyRange("ALL")}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
          </button>
          {hlines.length > 0 && (
            <button
              type="button"
              className="cp-tool"
              title={`Clear ${hlines.length} H-Lines`}
              onClick={() => {
                setHlinesBySym((prev) => ({ ...prev, [symbolKey]: [] }));
                saveHLines(symbolKey, []);
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
              </svg>
            </button>
          )}
        </div>

        <div className="cp-plot-wrap">
          <div ref={mountRef} className="cp-tv-mount" />

          {/* Live OHLC Legend Overlay */}
          {shown && (
            <div className="cp-legend">
              <div className="cp-ohlc-row">
                <b>{sym}</b>
                <span>O <em className={shown.close >= shown.open ? "up" : "dn"}>{fmtNum(shown.open, 2)}</em></span>
                <span>H <em className={shown.close >= shown.open ? "up" : "dn"}>{fmtNum(shown.high, 2)}</em></span>
                <span>L <em className={shown.close >= shown.open ? "up" : "dn"}>{fmtNum(shown.low, 2)}</em></span>
                <span>C <em className={shown.close >= shown.open ? "up" : "dn"}>{fmtNum(shown.close, 2)}</em></span>
                {shown.volume > 0 && <span>V <em>{fmtVol(shown.volume)}</em></span>}
              </div>
              <div className="cp-study-pills">
                {STUDY_DEFS.filter((d) => studies[d.key]).map((d) => (
                  <span key={d.key} className="cp-study-pill">
                    <i className="cp-study-dot" style={{ background: d.color }} aria-hidden="true" />
                    <span>{d.label.split(" (")[0]}</span>
                    <button
                      type="button"
                      className="cp-study-x"
                      onClick={() => toggleStudy(d.key)}
                      aria-label={`Remove ${d.label}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {hlineMode && (
            <div className="cp-hint-banner">Click anywhere on the chart to drop a horizontal line</div>
          )}

          {(loading || error || displayBars.length < 2) && (
            <div className="cp-state-box">
              {loading ? (
                <span>Loading chart history…</span>
              ) : error ? (
                <>
                  <span>{error}</span>
                  {onRetry && (
                    <button type="button" className="cp-btn is-on" onClick={onRetry}>
                      Retry
                    </button>
                  )}
                </>
              ) : (
                <span>Not enough data points to render chart yet.</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Quick-Range Strip */}
      <div className="cp-bottom">
        <div className="cp-ranges">
          {(["1M", "3M", "6M", "1Y", "ALL"] as const).map((r) => (
            <button
              key={r}
              type="button"
              className={`cp-btn${activeRange === r ? " is-on" : ""}`}
              onClick={() => applyRange(r)}
            >
              {r}
            </button>
          ))}
          <span className="cp-scroll-hint">Scroll to zoom · Drag to pan · Drag price axis to scale</span>
        </div>
        <div className="cp-scales">
          <button
            type="button"
            className={`cp-btn${logScale ? " is-on" : ""}`}
            onClick={() => setLogScale((v) => !v)}
          >
            Log
          </button>
          <button type="button" className="cp-btn" onClick={() => applyRange("ALL")}>
            Fit
          </button>
        </div>
      </div>

      {/* Indicators Modal / Mobile Bottom Sheet */}
      {indOpen && (
        <div className="cp-ind-backdrop" onClick={() => setIndOpen(false)}>
          <div className="cp-ind-modal" role="dialog" aria-modal="true" aria-label="Indicators" onClick={(e) => e.stopPropagation()}>
            <div className="cp-ind-hd">
              <h3>Indicators &amp; Overlays</h3>
              <button type="button" className="cp-btn" onClick={() => setIndOpen(false)}>
                Done
              </button>
            </div>
            <div className="cp-ind-list">
              {(["Moving Averages", "Bands & Overlays", "Volume & Volatility", "Oscillators"] as const).map((cat) => (
                <div key={cat}>
                  <div className="cp-ind-cat">{cat}</div>
                  {STUDY_DEFS.filter((d) => d.cat === cat).map((d) => {
                    const on = studies[d.key];
                    return (
                      <button
                        key={d.key}
                        type="button"
                        className={`cp-ind-row${on ? " is-on" : ""}`}
                        onClick={() => toggleStudy(d.key)}
                      >
                        <div>
                          <b>{d.label}</b>
                          <small>{d.desc}</small>
                        </div>
                        <span className="cp-ind-badge">{on ? "Active" : "Add"}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
