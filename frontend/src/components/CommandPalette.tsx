import { useEffect, useMemo, useRef, useState } from "react";
import { useDialogFocus } from "../hooks/useMotion";
import { FRIENDSHIP_NOTE } from "../data/friendshipNote";
import { fmtINR, fmtPct, tickerOf } from "../lib/format";
import type { Row, WorkspaceView } from "../types/market";
import { NavIcon } from "./BrandPrimitives";

interface PaletteItem {
  id: string;
  kind: "action" | "stock" | "lookup" | "note";
  title: string;
  subtitle: string;
  rightText?: string;
  tone?: "up" | "down";
  run: () => void;
}

export function CommandPalette({
  open,
  rows,
  onClose,
  onSelectStock,
  onWorkbenchStock,
  onNavigate,
  onOpenPortfolio,
  onToggleTheme,
  onLookupSymbol,
  onOpenFriendshipNote,
}: {
  open: boolean;
  rows: Row[];
  onClose: () => void;
  onSelectStock: (symbol: string) => void;
  onWorkbenchStock: (symbol: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenPortfolio: () => void;
  onToggleTheme: () => void;
  onLookupSymbol: (sym: string) => void;
  onOpenFriendshipNote?: (returnFocusTo: HTMLElement | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const preSearchFocusRef = useRef<HTMLElement | null>(null);
  useDialogFocus(dialogRef, open);

  useEffect(() => {
    if (!open) return;
    // Capture whichever element had focus right before the search palette opened.
    preSearchFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const id = requestAnimationFrame(() => {
      setQuery("");
      setActiveIdx(0);
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  const items: PaletteItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (onOpenFriendshipNote && q === FRIENDSHIP_NOTE.secretWord.toLowerCase()) {
      return [
        {
          id: "secret-friendship-note",
          kind: "note",
          title: FRIENDSHIP_NOTE.resultLabel,
          subtitle: FRIENDSHIP_NOTE.resultSubtitle,
          run: () => onOpenFriendshipNote(preSearchFocusRef.current),
        },
      ];
    }
    const actions: PaletteItem[] = [
      { id: "v-overview", kind: "action", title: "Go to Command Overview", subtitle: "Indices, NIFTY 500 breadth, 52W highs & rotation", run: () => onNavigate("overview") },
      { id: "v-heatmap", kind: "action", title: "Open NIFTY 500 Sector Heatmap", subtitle: "Interactive sector performance map", run: () => onNavigate("heatmap") },
      { id: "v-workbench", kind: "action", title: "Open Chart Workbench", subtitle: "OHLC bars, SMA 20/50, volume & comparison", run: () => onNavigate("workbench") },
      { id: "v-screener", kind: "action", title: "Open Pro Stock Screener", subtitle: "Filters, saved screens, compare & CSV export", run: () => onNavigate("screener") },
      { id: "v-portfolio", kind: "action", title: "Open Paper Portfolio Risk Desk", subtitle: "Live P&L, trailing stops, Sharpe & drawdown", run: () => onOpenPortfolio() },
      { id: "v-research", kind: "action", title: "Inspect Signal Track Record & Feed Health", subtitle: "10-day backtest & quote provenance telemetry", run: () => onNavigate("research") },
      { id: "v-theme", kind: "action", title: "Toggle Dark / Light Theme", subtitle: "Switch terminal visual contrast", run: () => onToggleTheme() },
    ];

    const matchedActions = q
      ? actions.filter((a) => `${a.title} ${a.subtitle}`.toLowerCase().includes(q))
      : actions;

    const matchedStocks: PaletteItem[] = (q
      ? rows.filter((r) => `${r.stock.symbol} ${r.stock.name} ${r.stock.sector}`.toLowerCase().includes(q))
      : rows.slice(0, 8)
    )
      .slice(0, 12)
      .map((r) => ({
        id: `st-${r.stock.symbol}`,
        kind: "stock",
        title: `${tickerOf(r.stock.symbol)} · ${r.stock.name}`,
        subtitle: `${r.stock.sector}${r.signal ? ` · ${r.signal.verdict} (Q${r.signal.score})` : ""}`,
        rightText: r.quote ? `₹${fmtINR(r.price)} (${fmtPct(r.pct)})` : "Waiting",
        tone: r.quote ? (r.pct >= 0 ? "up" : "down") : undefined,
        run: () => onSelectStock(r.stock.symbol),
      }));

    const out = [...matchedStocks, ...matchedActions];
    const cleanSym = query.trim().toUpperCase().replace(/\.NS$/, "");
    if (cleanSym && /^[A-Z0-9&-]{2,15}$/.test(cleanSym) && !rows.some((r) => tickerOf(r.stock.symbol) === cleanSym)) {
      out.push({
        id: `lookup-${cleanSym}`,
        kind: "lookup",
        title: `Fetch NSE quote for "${cleanSym}"`,
        subtitle: "Request live quote and technical analytics on demand",
        run: () => onLookupSymbol(cleanSym),
      });
    }
    return out;
  }, [query, rows, onNavigate, onOpenPortfolio, onToggleTheme, onSelectStock, onLookupSymbol, onOpenFriendshipNote]);

  const clampedIdx = items.length > 0 ? Math.min(activeIdx, items.length - 1) : 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === "Enter" && items[clampedIdx]) {
        e.preventDefault();
        items[clampedIdx].run();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items, clampedIdx, onClose]);

  if (!open) return null;

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="palette"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className="palette-input-row">
          <NavIcon name="search" size={16} />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-listbox"
            aria-activedescendant={items[clampedIdx] ? `pal-opt-${items[clampedIdx].id}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Search 500 stocks. Press / to focus."
            aria-label="Command palette search"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd>ESC</kbd>
        </div>
        <div className="palette-list" id="palette-listbox" role="listbox" aria-label="Command palette results">
          {items.length === 0 ? (
            <div className="muted small palette-empty">No matching stocks or terminal commands.</div>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.id}
                id={`pal-opt-${item.id}`}
                role="option"
                aria-selected={idx === clampedIdx}
                className={`palette-item ${idx === clampedIdx ? "palette-item-active" : ""}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  item.run();
                  onClose();
                }}
              >
                <div className="palette-item-main">
                  <div className="palette-item-title">{item.title}</div>
                  <div className="palette-item-sub">{item.subtitle}</div>
                </div>
                <div className="palette-item-right">
                  {item.rightText && (
                    <span className={`mono ${item.tone === "up" ? "txt-up" : item.tone === "down" ? "txt-down" : "muted"}`}>
                      {item.rightText}
                    </span>
                  )}
                  {item.kind === "stock" && (
                    <button
                      className="palette-mini-btn"
                      title="Open directly in Chart Workbench"
                      onClick={(e) => {
                        e.stopPropagation();
                        onWorkbenchStock(item.id.replace(/^st-/, ""));
                        onClose();
                      }}
                    >
                      Chart ↗
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
        <div className="palette-foot">
          <span>↑↓ Navigate · ↵ Open · ESC Close</span>
          <span>Live NIFTY 500 Command Terminal</span>
        </div>
      </div>
    </div>
  );
}
