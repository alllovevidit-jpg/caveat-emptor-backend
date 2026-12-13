import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { subscribeChart, tickHistory, type ChartPoint } from "../lib/chartBus";
import { dirClass, dirOf, fmtCurrency, fmtDirPct, fmtINR, fmtNum, IST_OFFSET } from "../lib/format";
import type { Quote } from "../types/market";

export type ChartMode = "live" | "hist";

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
  totalHistCount,
  stop,
  stopLabel = "Stop",
  target = null,
  sma50 = null,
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
  totalHistCount: number;
  stop: number | null;
  stopLabel?: string;
  target?: number | null;
  sma50?: number | null;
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
  const sma50Ref = useRef<number | null>(sma50);
  const scheduleRef = useRef<() => void>(() => undefined);
  const focusIdxRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    stopRef.current = stop;
    targetRef.current = target;
    sma50Ref.current = sma50;
  }, [stop, target, sma50]);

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

  const pts: ChartPoint[] = useMemo(
    () => (mode === "live" ? liveTicks : hist.map(([t, v]) => ({ time: t + IST_OFFSET, value: v }))),
    [mode, liveTicks, hist]
  );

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
      const sma50Level = sma50Ref.current;

      const pw = w - padL - padR;
      const ph = h - padT - padB;
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of pts) {
        if (p.value < lo) lo = p.value;
        if (p.value > hi) hi = p.value;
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

      // Subtle volume bar in bottom 18% when session volume is available in live mode
      if (mode === "live" && quote?.volume && quote.volume > 0 && pts.length >= 2) {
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

      // Price trajectory (1.75px cyan accent)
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
        ctx.lineTo(X(pts[pts.length - 1].time), padT + ph);
        ctx.lineTo(X(t0), padT + ph);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, padT, 0, padT + ph);
        grad.addColorStop(0, `${pal.accent}2e`);
        grad.addColorStop(1, `${pal.accent}00`);
        ctx.fillStyle = grad;
        ctx.fill();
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
  }, [mode, pts, stopLabel, quote?.volume]);

  useEffect(() => {
    scheduleRef.current();
  }, [stop, target, sma50]);

  return (
    <>
      <div className={`chart-wrap ${loading && !hasData ? "chart-skeleton" : ""}`} ref={wrapRef} aria-busy={loading && !hasData}>
        <canvas
          ref={canvasRef}
          className="chart-el"
          tabIndex={0}
          role="img"
          aria-label={summaryText}
          onKeyDown={handleCanvasKeyDown}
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
              {[...pts].reverse().map((p) => (
                <tr key={p.time}>
                  <td>{formatPointDate(p.time, mode)}</td>
                  <td className="col-num">—</td>
                  <td className="col-num">—</td>
                  <td className="col-num">—</td>
                  <td className="col-num">{fmtCurrency(p.value)}</td>
                  <td className="col-num">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
});
