import { useEffect, useState } from "react";
import type React from "react";

const GRID_GAP = 12;
const MIN_COL_W = 260;

export function useGridColumns(containerRef: React.RefObject<HTMLElement | null>): number {
  const [cols, setCols] = useState(4);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const compute = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const next = Math.max(1, Math.floor((w + GRID_GAP) / (MIN_COL_W + GRID_GAP)));
      setCols((prev) => (prev === next ? prev : next));
    };
    compute();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  return cols;
}
