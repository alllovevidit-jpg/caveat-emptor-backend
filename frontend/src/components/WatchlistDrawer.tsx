import { useEffect } from "react";
import { dirClass, dirOf, tickerOf } from "../lib/format";
import { LivePct, LivePrice } from "./LivePrice";
import type { Analytics, Row } from "../types/market";
import { Button, Drawer, EmptyState, Sparkline } from "./ui";

export function WatchlistDrawer({
  open,
  onClose,
  watchRows,
  analytics,
  selectedSymbol,
  onSelectStock,
  onToggleStar,
}: {
  open: boolean;
  onClose: () => void;
  watchRows: Row[];
  analytics: Record<string, Analytics>;
  selectedSymbol: string | null;
  onSelectStock: (symbol: string) => void;
  onToggleStar: (symbol: string) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <Drawer open={open} onClose={onClose} ariaLabel="Watchlist">
      <div className="wl-drawer-head">
        <div>
          <span className="ui-eyebrow">WATCHLIST</span>
          <h2 className="ui-sec-title" style={{ margin: 0 }}>
            Saved symbols ({watchRows.length})
          </h2>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close watchlist">
          Close
        </Button>
      </div>

      {watchRows.length === 0 ? (
        <EmptyState
          title="No symbols starred yet"
          message="Star any stock from Markets, Heatmap, Screener, or Charts to pin it here."
        />
      ) : (
        <div className="wl-drawer-list">
          {watchRows.map((r) => {
            const sym = r.stock.symbol;
            const d = dirOf(r.pct ?? 0);
            const hist = analytics[sym]?.hist;
            return (
              <div key={sym} className={`wl-drawer-item${selectedSymbol === sym ? " wl-drawer-active" : ""}`}>
                <button
                  type="button"
                  className="wl-drawer-open"
                  onClick={() => {
                    onSelectStock(sym);
                    onClose();
                  }}
                >
                  <div className="wl-drawer-id">
                    <strong>{tickerOf(sym)}</strong>
                    <span className="muted small">{r.stock.name}</span>
                  </div>
                  <div className="wl-drawer-spark">
                    {hist && hist.length >= 2 ? <Sparkline hist={hist.slice(-20)} dir={d} /> : null}
                  </div>
                  <div className="wl-drawer-px num">
                    <strong>{r.price != null ? <LivePrice value={r.price} prefix="₹" roll /> : "—"}</strong>
                    {r.pct != null ? <LivePct value={r.pct} roll className={dirClass(d)} /> : <span className="muted">—</span>}
                  </div>
                </button>
                <button
                  type="button"
                  className="wl-drawer-rm"
                  aria-label={`Remove ${tickerOf(sym)} from watchlist`}
                  title="Remove from watchlist"
                  onClick={() => onToggleStar(sym)}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Drawer>
  );
}
