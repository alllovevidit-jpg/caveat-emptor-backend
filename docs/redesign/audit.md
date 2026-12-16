# Caveat Emptor — Phase P0 Baseline Audit

**Date:** 14 Dec 2026  
**Baseline Commit:** `39432ef` (`main`)  
**Build & Lint:** `npm --prefix frontend run lint` (0 errors, 0 warnings) and `npm --prefix frontend run build` (passed in `1.02s`, `dist/assets/index-D0Uz1E32.js` 423.54 kB / 131.22 kB gzip, 500 stock pages + 20 sector pages + 555 sitemap URLs).  
**Screenshot Coverage:** 32 screenshots in `docs/redesign/screenshots/p0/` (`home`, `markets`, `heatmap`, `screener`, `charts`, `portfolio`, `research`, `about` × `1440px`, `1024px`, `768px`, `390px`).  
**Baseline Metrics (all 32 captures):** `h1Count = 1`, `overflowPx = 0`, `consoleErrors = 0`, `hasSidebar = true`.

---

## 1. Shell & Navigation Audit
1. **Dual navigation clutter:** `TerminalNav.tsx` renders BOTH a persistent left sidebar (`.t-sidebar`: Market, Discover, Analyse, System + Watchlist) AND a top command bar (`.t-topbar`: Markets, Heatmap, Screener, Charts, Portfolio, More, search, `+ NSE Symbol`, theme, `CB Palette`, `?`, `Portfolio`), plus a top index ribbon (`.t-ribbon`).
2. **Clipped strings:**
   - Sidebar tagline clips (`"Indian market intelligence, wit"`).
   - Ribbon clips `"Midcap Selec"` / `"Fin Nifty"` on narrower viewports.
   - Cryptic `"CB Palette"` button label instead of plain-language `"Colour-blind"` / Settings popover.
3. **No dedicated Watchlist drawer:** Watchlist lives in the left sidebar (`WatchlistRail.tsx`), which blocks removing the sidebar until migrated to a slide-over drawer + Charts side rail.

---

## 2. Welcome Stage & Home Terminal (`/`)
1. **No full-screen welcome moment:** `/` opens directly into `.sd-hero` + `.sd-tape-wrap` + `.sd-desk-sec` + `#live-terminal` inside the sidebar shell rather than a calm `100svh` centred welcome stage with a large Caveat Emptor mark (`~160px`) and scroll cue.
2. **Missing Home terminal blocks:**
   - No **Today's biggest news** block (market-wide Google News RSS headlines).
   - No **Commodities & FX** block (`GC=F`, `SI=F`, `CL=F`, `BZ=F`, `NG=F`, `HG=F`, `INR=X`).
   - No **Nifty 50 heatmap preview** (50 constituents + top 5 gainers/losers) on `/`.
   - No **F&O open interest** block (NIFTY & BANKNIFTY call/put OI, PCR, top 3 strikes, session OI change).
   - Index cards row and Top Movers preview are not yet aligned to the 9-block Home terminal sequence.

---

## 3. Heatmap (`/heatmap`)
1. **Sector grouping & universe check:** `backend/app/nifty500_universe.csv` contains 500 equities across 20 NSE `Industry` strings, while `src/data/universe.ts` (`groupOf`) maps only a subset and `useMarketSocket.ts` falls back to `"NIFTY 500"` when `known` is missing. A dedicated `src/data/sectorMap.ts` is needed to normalize all 20 NSE industries into ~16 clean display sectors with `< 1%` `"Other"` and zero `"NIFTY 500"` catch-all group.
2. **Viewport & header structure:** `.hm-stage` uses fixed JS heights (`960px` / `820px` / `680px`) instead of filling `100svh` minus header/controls (`min 520px`). Controls lack the `Market cap` (disabled with tooltip when unavailable) | `Equal` | `Traded value` grouping and `Sub-sector` filter.
3. **Tile hierarchy:** Large/medium/small/tiny rules need consistent deterministic monogram avatars (rounded square, 2 letters) + symbol + `%` without mid-word truncation.

---

## 4. Charts (`/charts/:symbol`)
1. **Wasted vertical/horizontal space:** `WorkbenchView.tsx` renders a multi-line header + alphabetical row of random stock chips (`360ONE`, `ABB`, `ACC`, `ACMESOLAR`, `AIAENG`) above the chart, shrinking the chart area.
2. **Missing ranges & types:** Missing `6M` range; missing `Heikin-Ashi` and `OHLC bars` chart types; missing `Log/linear` scale toggle, `EMA 20/50/200`, `MACD(12,26,9)` pane, `Fullscreen`, and `Download PNG`.
3. **Clustered candles on narrow/long ranges:** `PriceChart.tsx` does not auto-aggregate to weekly candles or switch to Area when pixel width per candle drops below `4px`.
4. **Instrument coverage gaps:**
   - `SENSEX` (`^BSESN`) has no `SENSEX.json` in `frontend/public/data/history/`, so 1W–1Y history is unavailable.
   - Benchmark ETFs (`NIFTYBEES`, `BANKBEES`, `GOLDBEES`, `SILVERBEES`, `JUNIORBEES`) are not yet in `scripts/fetch_eod.py` or `public/data/history/`.

---

## 5. Advice-Style Wording & Compliance Audit
`grep -rn -i -E "Buy Setups|Sell Alerts|Sell-signal|\+1 Buy|−1 Sell|-1 Sell|Risk Sized|CB Palette" frontend/src/` found 11 explicit hits:
- `frontend/src/App.tsx`: `"Buy setups ({stats.growth})"`, `"Sell alerts ({stats.sells})"`
- `frontend/src/components/OverviewWorkspace.tsx`: `"Buy Setups"`, `"Sell Alerts"`
- `frontend/src/components/WatchlistRail.tsx`: `"Buy setups"`
- `frontend/src/components/AlertBanner.tsx`: `"Sell-signal review: "` (shown globally across routes)
- `frontend/src/components/WorkbenchView.tsx`: `"+1 Buy"`, `"−1 Sell"`, `"Buy {fmtNum(sizing.qty)} (Risk Sized)"`
- `frontend/src/components/PortfolioModal.tsx`: `"+1 Buy, −1 Sell"`
- `frontend/src/components/TerminalNav.tsx`: `"CB Palette"`

All of these must be replaced with neutral descriptive labels (`Uptrend setups`, `Downtrend setups`, `Downtrend readings`, `Paper: add 1`, `Paper: reduce 1`, `Paper: add N shares (risk-sized)`, `Colour-blind`).

---

## 6. Whole-Site Consistency & Design System Gaps
- **No `src/components/ui/` shared primitive library:** Inputs, selects, number inputs (e.g. `Risk per trade`), checkboxes, tables, modals, and cards use inconsistent ad-hoc classes or browser defaults across `App.tsx`, `WorkbenchView.tsx`, `PortfolioModal.tsx`, `ScreenerBoards.tsx`, `StockHeatmap.tsx`, and `AboutSection.tsx`.
- **Portfolio & Evidence:** `/portfolio` currently renders inside `PortfolioModal` styling rather than a full structured page; `/research` (`TrackRecordPanel` + `InsightsSection`) needs unified `PageShell` / `PageHeader` / `DataTable` / `Card` primitives.
- **Static SEO pages (`generate-seo.mjs`):** Use a separate inline CSS snippet instead of sharing the Caveat Emptor header, footer, and design tokens.
