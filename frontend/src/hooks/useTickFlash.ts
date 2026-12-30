import { useEffect, useRef, useState } from "react";

export type TickDir = "up" | "down" | null;

/**
 * Alphave / TradingView-style directional tick-flash hook.
 * Alternates between `-a` / `-b` animation classes on consecutive ticks
 * so rapid back-to-back NSE updates ALWAYS replay the flash immediately
 * with zero setTimeout races and zero layout shift.
 */
export function useTickFlash(value: number | null | undefined): string {
  const prevRef = useRef<number | null>(null);
  const flipRef = useRef<0 | 1>(0);
  const [cls, setCls] = useState("");

  useEffect(() => {
    if (value == null || !Number.isFinite(value) || value <= 0) {
      prevRef.current = null;
      return;
    }
    const prev = prevRef.current;
    prevRef.current = value;
    if (prev == null || value === prev) return;
    flipRef.current = flipRef.current === 0 ? 1 : 0;
    const dir = value > prev ? "up" : "down";
    setCls(`ce-tick-${dir}-${flipRef.current === 0 ? "a" : "b"}`);
  }, [value]);

  return cls;
}
