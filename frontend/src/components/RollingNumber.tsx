import { memo, useEffect, useRef, useState } from "react";

/**
 * Lightweight zero-dependency rolling odometer number display.
 * Smoothly animates value changes on the GPU compositor with tabular numerals
 * (inspired by barvian/number-flow, tuned for mobile 60/120fps).
 */
export const RollingNumber = memo(function RollingNumber({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  className = "",
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const [pulse, setPulse] = useState<"up" | "dn" | null>(null);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = to;
    if (from === to || !Number.isFinite(to) || !Number.isFinite(from)) {
      setDisplay(to);
      return;
    }

    const dir: "up" | "dn" = to > from ? "up" : "dn";
    setPulse(dir);
    const pulseTimer = window.setTimeout(() => setPulse(null), 280);

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(to);
      return () => window.clearTimeout(pulseTimer);
    }

    const start = performance.now();
    const duration = 380;
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // easeOutExpo for snappy financial readout settle
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplay(from + (to - from) * eased);
      if (t < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(pulseTimer);
    };
  }, [value]);

  const formatted = Number.isFinite(display) ? display.toFixed(decimals) : "—";

  return (
    <span
      className={`ce-roll-num num${pulse ? ` ce-tick-${pulse}` : ""}${className ? ` ${className}` : ""}`}
    >
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
});
