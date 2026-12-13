import React, { Children, useEffect, useMemo, useRef, useState } from "react";

const TILE_H = 158;
const GRID_GAP = 12;

function GridChunk({
  rows,
  initialVisible,
  children,
}: {
  rows: number;
  initialVisible: boolean;
  children: React.ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(initialVisible);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setVisible(entry.isIntersecting);
      },
      { rootMargin: "900px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [rows]);

  const estHeight = rows * TILE_H + Math.max(0, rows - 1) * GRID_GAP;

  if (!visible) {
    return (
      <div
        ref={hostRef}
        className="grid-placeholder"
        style={{ height: estHeight }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div ref={hostRef} className="grid">
      {children}
    </div>
  );
}

/**
 * Splits a sector's tiles into small row-aligned chunks (max 4 grid rows per chunk)
 * so large sectors like Banking (96 tiles) mount incrementally (~8-16 tiles at a time)
 * while maintaining exact reserved vertical height and zero scrollbar jump.
 */
export function WindowedSectorGrid({
  count,
  cols,
  initialVisible = false,
  children,
}: {
  count: number;
  cols: number;
  initialVisible?: boolean;
  children: React.ReactNode;
}) {
  const items = useMemo(() => Children.toArray(children), [children]);
  const safeCols = Math.max(1, cols);
  const rowsPerChunk = safeCols === 1 ? 5 : 2;
  const chunkSize = safeCols * rowsPerChunk;

  const chunks = useMemo(() => {
    const out: React.ReactNode[][] = [];
    for (let i = 0; i < items.length; i += chunkSize) {
      out.push(items.slice(i, i + chunkSize));
    }
    return out;
  }, [items, chunkSize]);

  if (count === 0) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: GRID_GAP }}>
      {chunks.map((slice, idx) => {
        const rows = Math.max(1, Math.ceil(slice.length / safeCols));
        return (
          <GridChunk key={idx} rows={rows} initialVisible={initialVisible && idx === 0}>
            {slice}
          </GridChunk>
        );
      })}
    </div>
  );
}
