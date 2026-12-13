import { dirClass, dirOf, fmtCurrency, fmtDirPct, tickerOf } from "../lib/format";
import type { Row, SignalFilter } from "../types/market";

export function WatchlistRail({
  rows,
  tab,
  setTab,
  selected,
  onOpen,
}: {
  rows: Row[];
  tab: SignalFilter;
  setTab: (next: SignalFilter) => void;
  selected: string | null;
  onOpen: (symbol: string) => void;
}) {
  return (
    <aside className="rail" aria-label="Tracked stocks">
      <div className="rail-head">
        <div>
          <span className="rail-title">Watch &amp; Board</span>
          <span className="muted small"> · {rows.length}</span>
        </div>
        <div className="rail-filters">
          <button type="button" className={`rchip ${tab === "all" ? "rchip-on" : ""}`} onClick={() => setTab("all")}>
            All
          </button>
          <button type="button" className={`rchip ${tab === "watch" ? "rchip-on" : ""}`} onClick={() => setTab("watch")}>
            Watchlist
          </button>
          <button type="button" className={`rchip ${tab === "growth" ? "rchip-on" : ""}`} onClick={() => setTab("growth")}>
            Buy setups
          </button>
        </div>
      </div>
      <div className="rail-list">
        {rows.slice(0, 80).map((r) => {
          const isSel = selected === r.stock.symbol;
          const d = dirOf(r.pct);
          return (
            <button
              type="button"
              key={r.stock.symbol}
              className={`rail-item ${isSel ? "rail-item-on" : ""}`}
              onClick={() => onOpen(r.stock.symbol)}
            >
              <span className="rail-id">
                <span className="rail-sym">{tickerOf(r.stock.symbol)}</span>
                <span className="rail-name">{r.stock.name}</span>
              </span>
              <span className="rail-q">
                <span className="rail-p">{r.quote ? fmtCurrency(r.price) : "—"}</span>
                <span className={r.quote ? dirClass(d) : "muted small"}>{r.quote ? fmtDirPct(r.pct) : "—"}</span>
              </span>
            </button>
          );
        })}
        {rows.length === 0 && (
          <div className="muted small" style={{ padding: "12px 10px" }}>
            No stocks match this filter.
          </div>
        )}
      </div>
    </aside>
  );
}
