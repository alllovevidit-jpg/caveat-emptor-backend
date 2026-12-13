import React, { memo, useMemo } from "react";
import { dirOf, fmtCurrency, fmtDirPct, fmtNum, tickerOf } from "../lib/format";
import { average } from "../lib/quant";
import type { Row } from "../types/market";

function stepClass(pct: number, live: boolean): string {
  if (!live) return "hm-none";
  if (Math.abs(pct) < 0.005) return "hm-flat";
  if (pct <= -3) return "hm-d3";
  if (pct <= -1) return "hm-d2";
  if (pct < 0) return "hm-d1";
  if (pct >= 3) return "hm-u3";
  if (pct >= 1) return "hm-u2";
  return "hm-u1";
}

const LEGEND_STEPS = [
  { cls: "hm-d3", label: "≤ −3%" },
  { cls: "hm-d2", label: "−3% to −1%" },
  { cls: "hm-d1", label: "−1% to 0%" },
  { cls: "hm-flat", label: "0%" },
  { cls: "hm-u1", label: "0% to +1%" },
  { cls: "hm-u2", label: "+1% to +3%" },
  { cls: "hm-u3", label: "≥ +3%" },
];

export const StockHeatmap = memo(function StockHeatmap({
  rows,
  selected,
  onOpen,
}: {
  rows: Row[];
  selected: string | null;
  onOpen: (symbol: string) => void;
}) {
  const sectors = useMemo(() => {
    const map = new Map<string, Row[]>();
    for (const r of rows) {
      const sec = r.stock.sector || "Other";
      const list = map.get(sec);
      if (list) list.push(r);
      else map.set(sec, [r]);
    }
    return [...map.entries()]
      .map(([name, items]) => {
        const quoted = items.filter((i) => i.quote);
        const avg = average(quoted.map((i) => i.pct));
        return { name, items, avg };
      })
      .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
  }, [rows]);

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const target = e.target as HTMLElement;
    if (target.tagName !== "BUTTON") return;
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button.hm-cell"));
    const idx = buttons.indexOf(target as HTMLButtonElement);
    if (idx < 0) return;
    e.preventDefault();
    const nextIdx =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? Math.min(buttons.length - 1, idx + 1)
        : Math.max(0, idx - 1);
    buttons[nextIdx]?.focus();
  };

  return (
    <div className="hm-wrap">
      <h2 className="sr-only">NIFTY 500 sector heatmap</h2>
      <div className="hm-bar">
        <div className="hm-legend" role="region" aria-label="Heatmap colour scale">
          {LEGEND_STEPS.map((s) => (
            <span key={s.cls} className="hm-leg-item">
              <span className={`hm-swatch ${s.cls}`} aria-hidden="true" />
              <span>{s.label}</span>
            </span>
          ))}
        </div>
        <span className="hm-note">Cells are equal size · Grouped by NIFTY 500 sector</span>
      </div>

      <div className="hm-sectors">
        {sectors.map((sec) => (
          <section key={sec.name} className="hm-sector" aria-label={sec.name}>
            <header className="hm-sec-head">
              <h3>{sec.name}</h3>
              <span className="muted small num">{fmtNum(sec.items.length)}</span>
              {sec.avg !== null && (
                <span className={`hm-sec-avg ${dirOf(sec.avg) === "up" ? "txt-up" : dirOf(sec.avg) === "down" ? "txt-down" : "txt-flat"}`}>
                  {fmtDirPct(sec.avg)}
                </span>
              )}
            </header>

            <div className="hm-grid" onKeyDown={handleGridKeyDown}>
              {sec.items.map((r) => {
                const live = Boolean(r.quote);
                const sym = tickerOf(r.stock.symbol);
                const label = `${r.stock.name} (${sec.name})${live ? `, ${fmtCurrency(r.price)}, ${fmtDirPct(r.pct)}` : ", waiting for quote"}`;
                return (
                  <button
                    key={r.stock.symbol}
                    type="button"
                    className={`hm-cell ${stepClass(r.pct, live)} ${selected === r.stock.symbol ? "hm-cell-active" : ""}`}
                    aria-label={label}
                    title={label}
                    onClick={() => onOpen(r.stock.symbol)}
                  >
                    <span className="hm-cell-sym">{sym}</span>
                    <span className="hm-cell-name">{r.stock.name}</span>
                    <span className="hm-cell-pct">{live ? fmtDirPct(r.pct) : "—"}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
});
