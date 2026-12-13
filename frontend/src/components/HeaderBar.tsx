import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtCurrency, fmtDirPct, tickerOf } from "../lib/format";
import type { Row } from "../types/market";
import { BrandLogo, NavIcon } from "./BrandPrimitives";

export function HeaderBar({
  searchRef,
  query,
  setQuery,
  rows,
  onPickStock,
  activeChapter,
  navigateToSection,
  holdingsCount,
  onOpenPortfolio,
  onOpenHelp,
  colorBlind,
  onToggleColorBlind,
  theme,
  onToggleTheme,
}: {
  searchRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (q: string) => void;
  rows: Row[];
  onPickStock: (symbol: string) => void;
  activeChapter: "overview" | "market" | "evidence" | "about";
  navigateToSection: (e: React.MouseEvent<HTMLAnchorElement>, id: string) => void;
  holdingsCount: number;
  onOpenPortfolio: () => void;
  onOpenHelp: () => void;
  colorBlind: boolean;
  onToggleColorBlind: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  const navRef = useRef<HTMLElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return rows
      .filter((r) => `${r.stock.symbol} ${r.stock.name} ${r.stock.sector}`.toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, rows]);

  const comboOpen = focused && matches.length > 0;
  const clampedIdx = matches.length > 0 ? Math.min(activeIdx, matches.length - 1) : 0;

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || nav.scrollWidth <= nav.clientWidth) return;
    const current = nav.querySelector<HTMLAnchorElement>('a[aria-current="location"]');
    if (!current) return;
    const navRect = nav.getBoundingClientRect();
    const curRect = current.getBoundingClientRect();
    if (curRect.left < navRect.left + 8 || curRect.right > navRect.right - 8) {
      const targetLeft = current.offsetLeft - Math.max(0, (nav.clientWidth - current.offsetWidth) / 2);
      nav.scrollTo({ left: targetLeft, behavior: "auto" });
    }
  }, [activeChapter]);

  const handleComboKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!comboOpen) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + matches.length) % matches.length);
    } else if (e.key === "Enter" && matches[clampedIdx]) {
      e.preventDefault();
      onPickStock(matches[clampedIdx].stock.symbol);
      setFocused(false);
    } else if (e.key === "Escape") {
      setFocused(false);
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <BrandLogo onClick={(e) => navigateToSection(e, "market-overview")} />
        <div className="search-wrap" role="search">
          <label className="search">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              ref={searchRef}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={comboOpen}
              aria-controls="stock-search-listbox"
              aria-activedescendant={comboOpen && matches[clampedIdx] ? `combo-opt-${matches[clampedIdx].stock.symbol}` : undefined}
              aria-keyshortcuts="/ Control+K Meta+K"
              placeholder="Search NIFTY 500 by company or symbol…"
              value={query}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 140)}
              onKeyDown={handleComboKey}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
              }}
              aria-label="Search stocks"
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
            <kbd>/</kbd>
          </label>
          {comboOpen && (
            <ul id="stock-search-listbox" role="listbox" className="search-listbox" aria-label="Matching stocks">
              {matches.map((r, idx) => {
                const active = idx === clampedIdx;
                return (
                  <li
                    key={r.stock.symbol}
                    id={`combo-opt-${r.stock.symbol}`}
                    role="option"
                    aria-selected={active}
                    className={`search-option ${active ? "search-option-active" : ""}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onPickStock(r.stock.symbol);
                      setFocused(false);
                    }}
                  >
                    <span className="search-opt-main">
                      <strong>{tickerOf(r.stock.symbol)}</strong>
                      <span className="search-opt-name">{r.stock.name}</span>
                    </span>
                    <span className="search-opt-meta">
                      <span>{r.stock.sector}</span>
                      {r.quote && <span className="num">{fmtCurrency(r.price)} ({fmtDirPct(r.pct)})</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <nav ref={navRef} className="top-nav" aria-label="Main navigation">
          <a
            href="#market-overview"
            onClick={(e) => navigateToSection(e, "market-overview")}
            aria-current={activeChapter === "overview" ? "location" : undefined}
          >
            Overview
          </a>
          <a
            href="#market-board"
            onClick={(e) => navigateToSection(e, "market-board")}
            aria-current={activeChapter === "market" ? "location" : undefined}
          >
            Market
          </a>
          <a
            href="#signal-track-record"
            onClick={(e) => navigateToSection(e, "signal-track-record")}
            aria-current={activeChapter === "evidence" ? "location" : undefined}
          >
            Evidence
          </a>
          <a
            href="#about"
            onClick={(e) => navigateToSection(e, "about")}
            aria-current={activeChapter === "about" ? "location" : undefined}
          >
            About
          </a>
        </nav>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-pressed={theme === "light"}
          aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
          title={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
        >
          <NavIcon name={theme === "light" ? "moon" : "sun"} size={16} />
        </button>
        <button
          type="button"
          className={`btn btn-ghost cb-toggle ${colorBlind ? "btn-cb-on" : ""}`}
          onClick={onToggleColorBlind}
          aria-pressed={colorBlind}
          title="Swap up/down colours to blue and orange"
        >
          Colour-blind friendly
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onOpenHelp}
          aria-label="Keyboard shortcuts"
          aria-keyshortcuts="?"
          title="Keyboard shortcuts (?)"
        >
          ?
        </button>
        <button type="button" className="btn btn-accent" onClick={onOpenPortfolio}>
          Paper portfolio
          {holdingsCount > 0 && <span className="badge">{holdingsCount}</span>}
        </button>
      </div>
    </header>
  );
}
