# Caveat Emptor — Redesign Master Plan (Phases P1–P9)

## Architecture & Design Principles
- **Single source of truth (`src/components/ui/` + `src/styles/tokens.css`):** Every page, modal, drawer, and generated SEO page consumes the same tokens and shared UI primitives.
- **Top-only navigation:** Remove the left sidebar completely; consolidate into a 32px solid index ribbon + 64px solid sticky top bar (max 8 items, Markets mega menu) + slide-over Watchlist drawer + 5-item mobile bottom tab bar (`< 768px`).
- **Lawful, source-stamped data:** Official NSE EOD files (`scripts/fetch_eod.py`), edge-cached Yahoo v8 proxy (`frontend/api/quotes.ts`), and Google News RSS headlines (headline, source, time, link only). Zero fabricated numbers; zero advice wording.
- **Performance & Accessibility:** Solid sticky bars, `<= 3` glass elements (welcome-stage buttons only), no `backdrop-filter` in scrolling content, `>= 12px` text, WCAG AA contrast, 1 `<h1>` per route, `prefers-reduced-motion` and `prefers-reduced-transparency` honoured.

---

## Phase-by-Phase File Plan

### Phase P1 — Shared Design System (`src/components/ui/`) & Top-Only Shell
- **Create `src/components/ui/`:** `PageShell.tsx`, `PageHeader.tsx`, `SectionHeader.tsx`, `Card.tsx`, `Button.tsx`, `SegmentedControl.tsx`, `Tabs.tsx`, `Select.tsx`, `Input.tsx`, `NumberInput.tsx`, `Switch.tsx`, `Checkbox.tsx`, `Tooltip.tsx`, `Popover.tsx`, `Badge.tsx`, `DataTable.tsx`, `Toolbar.tsx`, `StatCard.tsx`, `Sparkline.tsx`, `EmptyState.tsx`, `Skeleton.tsx`, `ErrorCard.tsx`, `Modal.tsx`, `Drawer.tsx`, `Toast.tsx`, `index.ts`.
- **Create `src/components/WatchlistDrawer.tsx`:** Slide-over watchlist panel triggered from the top bar.
- **Update `src/components/TerminalNav.tsx` & `src/styles/terminal.css`:**
  - Remove `TerminalSidebar` and `.t-sidebar` layout rules.
  - Build 32px `.t-ribbon` (scrollable index tape + right Data Health chip) and 64px `.t-topbar` (Caveat Emptor mark + wordmark, tagline hidden `< 1280px`, max 8 nav items, keyboard-accessible **Markets mega menu**, search `/`, Watchlist button, Theme/Colour-blind settings, Portfolio button).
  - Build `< 768px` mobile bottom bar (`Home`, `Markets`, `Heatmap`, `Movers`, `More`) with `44px` targets and `aria-current`.
- **Update `src/App.tsx` & `src/styles/components.css`:** Remove `.t-shell` sidebar grid, adopt `max-width: 1440px` container, wire `WatchlistDrawer`, and migrate existing buttons/selects/inputs across all pages to `src/components/ui/`.
- **Remove:** `TerminalSidebar` export/usage, `WatchlistRail.tsx` (replaced by `WatchlistDrawer.tsx` + Charts side rail), `"CB Palette"` label.

### Phase P2 — Welcome Stage (`100svh`) & Home Terminal Blocks (`/`)
- **Update `src/components/OverviewWorkspace.tsx`:**
  - **Stage 1 (`100svh`):** Centred `160px` Caveat Emptor mark (single 700ms line draw on load, `prefers-reduced-motion` safe) + `72px` wordmark + `"Indian market intelligence, without the noise."` + 2 glass buttons (`Open the terminal`, `How it works`) + live status chip + bottom `"Scroll"` chevron cue.
  - **Stage 2 (Home terminal):** Ordered blocks with title, 1-line description, `as of` stamp, source badge, and `View all` link using existing data:
    1. All 7 Index cards (with 30d sparklines, mood word, `Open chart`)
    2. Nifty 50 heatmap preview (same treemap component, no controls, + top 5 gainers / top 5 losers)
    3. Top movers preview (tabs `Gainers`, `Losers`, `Volume surge`, `52-week`, top 8 each)
    4. Live signals (Momentum, Volume anomaly, Relative strength top 5 each + `"How is this calculated?"` popover)
    5. Market breadth (advancers, decliners, unchanged, A/D ratio, % above SMA20/50, within 2% of 52W high/low, session bias, 30-session A/D sparkline)
    6. Sector rotation strip + Footer.
  - Reserve clean labelled placeholders for Phase P6 blocks (News, Commodities & FX, F&O OI).

### Phase P3 — Sector Map & Full-Viewport Heatmap (`/heatmap`)
- **Create `src/data/sectorMap.ts`:** Map all 20 NSE `Industry` values in `nifty500_universe.csv` into ~16 clean display sectors (`Banking & Finance`, `Technology`, `Energy & Power`, `Auto & Mobility`, `FMCG & Retail`, `Pharma & Health`, `Capital Goods & Defence`, `Consumer Services`, `Infrastructure`, `Consumer Goods`, `Telecom & Media`, `Metal & Mining`, `Chemicals`, `Real Estate`, `Aviation & Logistics`, `Textiles`), keeping original industry as sub-sector (`< 1%` Other, zero `"NIFTY 500"` catch-all).
- **Update `src/hooks/useMarketSocket.ts` & `src/data/universe.ts`:** Ensure every stock resolves its true sector/sub-sector from `sectorMap.ts`.
- **Update `src/components/StockHeatmap.tsx` & `src/styles/components.css`:**
  - Full-viewport treemap (`calc(100svh - var(--header-h) - controls)`, min `520px`).
  - Header row (`Nifty 500 Heatmap` with italic accent, `Heatmap | Table`, Index, Sector, Sub-sector, Size `Market cap (disabled with tooltip) | Equal | Traded value`, Colour `Day % | Volume | 52-week position`).
  - Stable tile ordering by size metric; deterministic rounded-square 2-letter monogram avatars; never truncate labels mid-word; rich tooltip; `Top 4 gainers / losers` + `Sectors` list below.

### Phase P4 — Charts Overhaul (`/charts/:symbol`)
- **Update `src/components/WorkbenchView.tsx` & `src/components/PriceChart.tsx`:**
  - One-row compact header + 1 toolbar row + `~70svh` chart + collapsible right rail (`Peers`, `Indices`, `Watchlist`) + Signal & Paper Ticket cards below. Remove alphabetical random symbol chips.
  - Ranges: `1W`, `1M`, `3M`, `6M`, `1Y` (plus `1D` only if intraday data exists), disabled with tooltip when no data.
  - Types: `Candles`, `Heikin-Ashi`, `OHLC bars`, `Line`, `Area`; `Log/Linear` toggle; `EMA 20/50/200`; `MACD(12,26,9)` pane; `Fullscreen`; `Download PNG`.
  - Pixel-width auto-aggregation (`< 4px`/candle -> weekly candles with `"Showing weekly candles"` notice or Area on narrow cards).
  - State machine (`loading`, `ready`, `empty`, `error`), incremental updates without destroying canvas, error boundary, drag-pan + pinch-zoom + double-click reset.

### Phase P5 — Top Movers Page (`/top-movers`) & Screener Alignment
- **Create `src/components/TopMoversPage.tsx` & `src/lib/topMovers.ts`:**
  - Tabs: `Momentum`, `Gainers`, `Losers`, `Volume surge`, `Near 52-week high`, `Near 52-week low`.
  - Filters: Index, Sector, Price range, Search, `Show 50 more · N left` pagination.
  - Columns: Rank, Stock (monogram avatar, symbol, name), Price, Change %, Vol ratio, 30d sparkline, Momentum score, 1–3 factual data-only reason chips.
  - `"How the ranking works"` popover + neutral copy (`"Ranked by recent price and volume activity. Not investment advice."`).

### Phase P6 — Data Modules (News, Commodities/FX, F&O OI, ETFs, Sensex) & Data Health
- **Update `scripts/fetch_eod.py` & `.github/workflows/eod.yml`:**
  - Add configurable ETFs (`NIFTYBEES`, `BANKBEES`, `GOLDBEES`, `SILVERBEES`, `JUNIORBEES`, etc.) verified in NSE bhavcopy.
  - Fetch official NSE F&O EOD archive file -> compute NIFTY & BANKNIFTY total Call OI, Put OI, PCR, top 3 Call/Put strikes, OI change vs prev session -> write `frontend/public/data/fno.json`.
  - Check NSE archives for official market-cap / index constituent files; document findings.
- **Update `frontend/api/quotes.ts` & add `frontend/api/news.ts` (and `frontend/api/history.ts` for `^BSESN` 1Y):**
  - Commodities & FX (`GC=F`, `SI=F`, `CL=F`, `BZ=F`, `NG=F`, `HG=F`, `INR=X`) with 5-minute edge cache.
  - Google News RSS market-wide feed (`headline`, `source`, `time`, `link` only) with 10-minute edge cache.
  - Sensex (`^BSESN`) 1Y daily history via edge proxy (cached several hours, labelled `Yahoo · delayed`).
- **Wire into Home, `/markets`, `/news`, `/charts/:symbol`, Markets Mega Menu, and Data Health popover.**

### Phase P7 — Copy, Compliance, Trust Pages, Portfolio Page, Evidence Page & SEO
- **Copy sweep:** Replace all advice-style strings (`Buy Setups` -> `Uptrend setups`, `Sell Alerts` -> `Downtrend setups`, `Sell-signal review` -> `Downtrend readings` inside Screener only, `+1 Buy` / `−1 Sell` -> `Paper: add 1` / `Paper: reduce 1`, `Strong` -> `Technical label: Uptrend`).
- **Redesign `/portfolio` as a full page** (`PortfolioPage.tsx`), `/research` as `/evidence` (`EvidencePage.tsx`), and `/about`, `/team`, `/privacy`, `/methodology` into one unified **Trust** layout (`AboutSection.tsx`).
- **Update `frontend/scripts/generate-seo.mjs`:** Share Caveat Emptor header, footer, and CSS tokens across all generated static stock/sector/route pages, with live figures in titles/meta descriptions.

### Phase P8 — QA Harness (`scripts/qa-audit.mjs`) & Consistency Audit (`scripts/consistency-audit.mjs`)
- Add `scripts/consistency-audit.mjs` (enforcing tokens, no raw native controls, no sidebar leftovers, `>= 12px` text, no advice strings).
- Add `scripts/qa-audit.mjs` (Playwright/puppeteer-core against production build offline + mock live feed at `1440px` & `390px`, testing every nav/menu/route/chart/heatmap/mover/screener/4x-CPU-scroll/axe check) -> writes `docs/qa/report.md`. Fix all FAILs.

### Phase P9 — Final Polish & Contact Sheet
- Full spacing, Lighthouse (`Perf 80+`, `A11y 95+`, `BP 95+`, `SEO 95+`, `CLS < 0.1`), and contact-sheet screenshots of every page and state at `1440px` & `390px` in `docs/redesign/contact-sheet/`.

---

## Risks & Mitigations
1. **NSE F&O Archive URL / Schema Changes:** `nsearchives.nseindia.com` F&O bhavcopy filename/format can change; `fetch_eod.py` will verify the live URL pattern first and degrade gracefully (`"Updated after market close"`) if unavailable.
2. **Google News RSS Rate Limits / CORS:** Must be fetched server-side (`frontend/api/news.ts` or backend) with 10-minute edge cache (`s-maxage=600`), never from the browser.
3. **Whole-Site Consistency Scope:** Migrating all controls to `src/components/ui/` in P1 prevents visual drift; `scripts/consistency-audit.mjs` will catch any missed raw controls or off-token styles.
4. **Legal / Terms:** `[CONFIRM: review the terms of NSE and Yahoo Finance for redistribution]` will be tracked in phase reports (not rendered publicly).
