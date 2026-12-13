import type React from "react";
import { BrandLogo } from "./BrandPrimitives";

export function HeaderBar({
  searchRef,
  query,
  setQuery,
  activeChapter,
  navigateToSection,
  holdingsCount,
  onOpenPortfolio,
  colorBlind,
  onToggleColorBlind,
}: {
  searchRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (q: string) => void;
  activeChapter: "overview" | "market" | "evidence" | "about";
  navigateToSection: (e: React.MouseEvent<HTMLAnchorElement>, id: string) => void;
  holdingsCount: number;
  onOpenPortfolio: () => void;
  colorBlind: boolean;
  onToggleColorBlind: () => void;
}) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <BrandLogo onClick={(e) => navigateToSection(e, "market-overview")} />
        <label className="search">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            ref={searchRef}
            placeholder="Search NIFTY 500 by company or symbol…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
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
        <nav className="top-nav" aria-label="Main navigation">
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
          className={`btn btn-ghost cb-toggle ${colorBlind ? "btn-cb-on" : ""}`}
          onClick={onToggleColorBlind}
          aria-pressed={colorBlind}
          title="Swap up/down colours to blue and orange"
        >
          Colour-blind friendly
        </button>
        <button className="btn btn-accent" onClick={onOpenPortfolio}>
          Paper portfolio
          {holdingsCount > 0 && <span className="badge">{holdingsCount}</span>}
        </button>
      </div>
    </header>
  );
}
