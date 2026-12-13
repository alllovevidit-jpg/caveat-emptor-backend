import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { subscribeChart, tickHistory, type ChartPoint } from "../lib/chartBus";
import { fmtCurrency, fmtDirPct, fmtINR, fmtNum, IST_OFFSET } from "../lib/format";

export type ChartMode = "live" | "hist";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const PriceChart = memo(function PriceChart({
  symbolKey,
  mode,
  hist,
  up,
  stop,
}: {
  symbolKey: string;
  mode: ChartMode;
  hist: [number, number][];
  up: boolean;
  stop: number | null;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef<number | null>(stop);
  const scheduleRef = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    stopRef.current = stop;
  }, [stop]);
  const [hasData, setHasData] = useState<boolean>(() =>
    mode === "live" ? (tickHistory.get(symbolKey)?.length ?? 0) > 0 : hist.length > 1
  );

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const styles = getComputedStyle(document.documentElement);
    const readTone = () => {
      const s = getComputedStyle(document.documentElement);
      const upC = s.getPropertyValue("--up").trim() || "#3ddc97";
      const downC = s.getPropertyValue("--down").trim() || "#ff5d5d";
      const c = up ? upC : downC;
      return {
        color: c,
        downColor: downC,
        bg: s.getPropertyValue("--bg").trim() || "#070b12",
        muted: s.getPropertyValue("--muted").trim() || "#94a7ba",
      };
    };
    let tone = readTone();
    void styles;
    const padL = 12;
    const padR = 84;
    const padT = 18;
    const padB = 30;
    let raf = 0;
    let hoverX: number | null = null;
    let cancelled = false;
    let fontsReady = typeof document === "undefined" || !("fonts" in document) || document.fonts.status === "loaded";

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const drawStartedAt = performance.now();
    const introMs = reducedMotion ? 0 : 420;

    const points = (): ChartPoint[] =>
      mode === "live" ? tickHistory.get(symbolKey) ?? [] : hist.map(([t, v]) => ({ time: t + IST_OFFSET, value: v }));

    const label = (t: number): string => {
      const iso = new Date(t * 1000).toISOString();
      return mode === "live" ? iso.slice(11, 19) : `${iso.slice(8, 10)} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
    };

    const draw = () => {
      raf = 0;
      if (!fontsReady) return;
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

      const pts = points();
      if (pts.length === 0) return;
      const stopLevel = stopRef.current;

      const elapsed = performance.now() - drawStartedAt;
      const rawT = introMs > 0 ? Math.min(1, elapsed / introMs) : 1;
      const revealProgress = 1 - Math.pow(1 - rawT, 3);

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

      // Subtle dashed price grid lines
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
        ctx.strokeStyle = "rgba(148,163,184,0.12)";
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = "#94A3B8";
        ctx.fillText(fmtNum(v, decimals), w - padR + 8, y);
      }

      // Clipped reveal sweep for crisp draw-in without axis jitter
      const clipWidth = padL + pw * revealProgress + 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, clipWidth, h);
      ctx.clip();

      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = X(p.time);
        const y = Y(p.value);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = tone.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.lineTo(X(pts[pts.length - 1].time), padT + ph);
      ctx.lineTo(X(t0), padT + ph);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, padT, 0, padT + ph);
      grad.addColorStop(0, `${tone.color}38`);
      grad.addColorStop(1, `${tone.color}00`);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // Stop-loss line
      if (stopLevel !== null && stopLevel > 0) {
        const sy = Y(stopLevel);
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = tone.downColor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(padL, sy);
        ctx.lineTo(w - padR, sy);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = tone.downColor;
        ctx.textAlign = "left";
        ctx.fillText(`Stop ${fmtCurrency(stopLevel)}`, padL + 4, sy - 9);
      }

      // Time axis
      ctx.fillStyle = tone.muted;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillText(label(t0), padL, h - padB + 10);
      ctx.textAlign = "center";
      ctx.fillText(label((t0 + t1) / 2), padL + pw / 2, h - padB + 10);
      ctx.textAlign = "right";
      ctx.fillText(label(t1), w - padR, h - padB + 10);

      // Last price marker & pill
      if (revealProgress >= 0.96) {
        const last = pts[pts.length - 1];
        const lx = X(last.time);
        const ly = Y(last.value);
        ctx.fillStyle = tone.color;
        ctx.beginPath();
        ctx.arc(lx, ly, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(w - padR + 4, ly - 10, padR - 6, 20, 5);
        ctx.fill();
        ctx.fillStyle = tone.bg;
        ctx.font = "600 12px 'Inter Variable', system-ui, sans-serif";
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText(fmtINR(last.value), w - padR + 8, ly);
      }

      // Responsive crosshair tooltip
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
        const hp = pts[a];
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

        ctx.fillStyle = tone.bg;
        ctx.strokeStyle = tone.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const text = `${fmtCurrency(hp.value)}  (${fmtDirPct(deltaPct)})  ·  ${label(hp.time)}`;
        ctx.font = "600 12px 'Inter Variable', system-ui, sans-serif";
        const tw = ctx.measureText(text).width + 20;
        const bx = Math.min(Math.max(hx - tw / 2, padL), w - padR - tw);
        ctx.fillStyle = "#1E293B";
        ctx.strokeStyle = "rgba(148,163,184,0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, 2, tw, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#F1F5F9";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(text, bx + 10, 13);
      }

      if (rawT < 1) {
        raf = requestAnimationFrame(draw);
      }
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    scheduleRef.current = schedule;

    const onMove = (e: MouseEvent) => {
      hoverX = e.clientX - canvas.getBoundingClientRect().left;
      schedule();
    };
    const onLeave = () => {
      hoverX = null;
      schedule();
    };
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", onLeave);
    const ro = new ResizeObserver(schedule);
    ro.observe(wrap);
    const mo = new MutationObserver(() => {
      tone = readTone();
      schedule();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-cb"] });

    const unsubscribe =
      mode === "live"
        ? subscribeChart(symbolKey, () => {
            setHasData((prev) => (prev ? prev : true));
            schedule();
          })
        : () => undefined;

    const initialHasData = points().length > 1 || (mode === "live" && points().length > 0);
    const initRaf = requestAnimationFrame(() => setHasData(initialHasData));
    if (!fontsReady && "fonts" in document) {
      void document.fonts.ready.then(() => {
        if (cancelled) return;
        fontsReady = true;
        schedule();
      });
    } else {
      schedule();
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(initRaf);
      unsubscribe();
      ro.disconnect();
      mo.disconnect();
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [symbolKey, mode, hist, up]);

  useEffect(() => {
    scheduleRef.current();
  }, [stop]);

  return (
    <div className="chart-wrap" ref={wrapRef}>
      <canvas ref={canvasRef} className="chart-el" />
      {!hasData && (
        <div className="chart-empty">
          {mode === "live" ? "Waiting for live ticks…" : "Price history is not loaded for this stock yet."}
        </div>
      )}
    </div>
  );
});
