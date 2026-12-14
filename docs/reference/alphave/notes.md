# Reference Study Notes — Alphave (`https://www.alphave.in`)

**Observed:** 14 Dec 2026 (`11:24–11:29 IST`, NSE market open) as an unauthenticated visitor.  
**Viewports:** `1440×900` desktop and `390×844` mobile.  
**Private screenshots:** Saved locally in `docs/reference/alphave/*.png` (gitignored, never shipped).

---

## 1. Global Shell & Navigation
- **Desktop Top Bar:** Brand mark + dropdown/links (`Markets`, `Alpha AI`, `Charts`, `F&O` [locked], `Heatmap`, `Screener`, `Financials`, `Portfolio`, `More`), `/` search trigger (`Search stocks or pages`), `Log in` / `Sign up` CTAs.
- **Mobile Bottom Bar (390px):** Fixed 6-item bottom tab bar (`Home`, `Markets`, `Charts`, `Alpha AI`, `Screener`, `More`) with icon + 1-word label.
- **Status & Timestamps:** Every data page displays a live/closed status dot (`● NSE open`, `● Live`) and IST timestamp (`11:28 am IST`, `Mon, 14 Dec 2026`).
- **States Observed:** On `/heatmap`, initial load rendered a centred three-dot loading state inside the treemap canvas before hydrating; `/heatmap/sector/banking-and-finance` rendered all tiles immediately once data arrived.

## 2. Page-by-Page Breakdown & Gating

### `/markets` (`markets-desktop.png`, `markets-mobile.png`)
- **Layout & Hierarchy:** Hero title + `/` search bar + `Ask Alpha AI` CTA (`PAID/ACCOUNT`), followed by a 5-card horizontal index strip (`Nifty 50`, `BSE Sensex`, `Bank Nifty`, `India VIX`, `Midcap 150`), then 4-column news/deals/calendar/world grid, breadth & movers, and SEO explainer/FAQ below.
- **Index Cards:** Name, one-word mood pill (`Weak`, `Bearish`, `Calm`, `Flat`), bold tabular index level, point + percentage move, compact intraday sparkline, gainer/loser split bar (`28 gainers | 22 losers`), and `View heatmap →` link.
- **Mobile Behaviour:** Top search collapses to a magnifier icon; index cards scroll horizontally (`overflow-x`), institutional FII/DII card stacks above tabbed news cards (`Stocks | Deals | Coming up | World`).
- **Gating:**
  - Index strip, Market breadth, Top movers, Sector strip, At-a-glance & FAQ: **FREE**
  - FII/DII flows, corporate news/deals/economy feeds: **FREE** (proprietary feeds)
  - `Ask Alpha AI`: **ACCOUNT-GATED / PAID**

### `/heatmap`, `/heatmap/imap`, `/heatmap/sector/banking-and-finance`
- **Layout & Hierarchy:** Single compact toolbar row: `Heatmap | IMAP table` toggle, Index menu (`Nifty 50`, `All stocks`, etc.), Sector menu, Sub-sector menu, `Size` (`Market cap | Equal`), `Colour` (`Day % | Volume | Cap tier`), plus gainers/losers/unchanged counts and timestamp.
- **Treemap Density:** Nested two-level treemap — outer sector boxes (`Private Banks · 14`, `6↑ 8↓`) containing stock rectangles sized by `sqrt(market_cap)`. Discrete stepped red/green colour shades (`< -3%`, `-3% to -2%`, `-2% to -1%`, `-1% to -0.5%`, `±0.5%`, etc.) + grey unchanged. Larger tiles show logo, symbol, `%`, and price; tiny tiles show logo/colour only.
- **Below Map:** `Top movers` (`4` up, `4` down) and `Sectors` list, followed by `At a glance` & FAQ blocks.
- **Gating:**
  - Main treemap (`Market cap`/`Equal`, `Day %`/`Volume`/`Cap tier`), Top movers, Sectors list: **FREE**
  - `All sub-sectors` filter & `IMAP table` (`Who moved the Nifty 500 today`): **ACCOUNT-GATED** (partially visible preview)

### `/screener` (`screener-desktop.png`, `screener-mobile.png`)
- **Layout & Hierarchy:** Top tab strip (`Signals`, `Levels [Pro]`, `Rotation`, `Events`), sub-board pills (`Momentum`, `Volume anomaly`, `Relative strength`, `Event signal`), filter row (`Index`, `Sector`, `Market cap`, search input), and dense sortable table (`#`, `Stock`, `Score`, `Probability`, `Change`, `Price`, `Vol. ratio`, `Volume`, `Sector`, `Market cap`).
- **Pagination:** Loads `50` rows initially with `Show 50 more · 2,440 left` button.
- **Mobile Behaviour:** Table converts into stacked dense cards (`#1 MODTHREAD [Micro]`, price + `%` top-right, 4-column metric strip `Score | Probability | Vol. ratio | Volume` below).
- **Gating:**
  - `Momentum` board, basic table & `Show 50 more`: **FREE**
  - `Volume anomaly`, `Relative strength`, `Rotation`: **FREE / ACCOUNT-GATED**
  - `Levels` tab: **PAID (`Pro`)**
  - `Event signal` / `Events`: **DISABLED / GATED**

### `/chart` (`charts-desktop.png`)
- **Layout & Hierarchy:** Compact chart header (`RELIANCE 1,283.10`, search, `Live`, `Candle`, `5m`, `Indicators`, `Overlays`, `Events`, `Ask Alpha AI`, `Compare`, `Alerts`, `Watchlist`), left drawing-tool rail, multi-pane candlestick + volume profile + MACD sub-panel, right rail (`Indices`, `Peers`, `Watchlist`, `Momentum signal`), bottom timeframe strip (`1D 1W 1M 3M 1Y MAX`).
- **Gating:**
  - Candlestick/Line/Area, basic indicators (SMA/MACD/RSI), Indices/Peers/Watchlist side rail: **FREE**
  - Auto support/resistance (`Overlays`): **ACCOUNT-GATED**
  - Pattern scanners, alerts, `Ask Alpha AI`: **PAID**

### `/ipo` & `/ipo/:slug` (`ipo-desktop.png`)
- **Layout & Hierarchy:** Status filter tabs with counts (`Current IPOs 19`, `Upcoming IPOs 3`, `Expected IPOs 215`, `Recently Listed 228`, `Check Allotment`), dense table (`Company` + `Mainboard`/`SME` pill, `Bidding dates` + relative chips `Closing today`/`Closes tomorrow`/`Opens tomorrow`, `Price band`, `Min invest`, `Issue size`, `GMP`, `Subscription` progress bar, `View` button).
- **Detail Page:** Promoters/quotas, financials, lot sizes, RHP strengths/risks, allotment registrar links, FAQ.
- **Gating:**
  - Public IPO list, dates, price band, allotment links, FAQ: **FREE**
  - `Ask Alpha AI` / `Decode with Alpha AI`: **PAID**
