# Caveat Emptor Performance Baseline — Phase 1A

- **Date:** 2026-12-14 (local IST)
- **Measured URL:** `http://127.0.0.1:5173/#screener` (local Vite dev server wired to live FastAPI backend at `http://127.0.0.1:8000`)
- **Backend State (`/health`):** `source: "yahoo"` (delayed), `marketOpen: false`, `universeCount: 500`, `symbols_with_data: 507`, `symbols_with_analytics: 500`, `history_symbols_cached: 500`, `backtest_ready: true`
- **Browser & Throttling:** Real **Google Chrome 159.0.8154.58** (non-headless, macOS GPU compositor) driven via Chrome DevTools Protocol (CDP), `Emulation.setCPUThrottlingRate(4)` (4x CPU slowdown), `1440x900` Desktop (`dpr=1`) and `390x844` Mobile (`dpr=2.625`, `mobile: true`).
- **Scroll Stimulus:** 6-second continuous scroll from `y = 0` via `Input.synthesizeScrollGesture` (~8,400 px travel), plus a 5.5-second idle observation window and a desktop sidebar wheel check (`x = 100, y = 400`).

---

## 1. Current Workspace State (Before Phase 1B)

The current working tree has already transformed the UI into a multi-workspace terminal (`Overview`, `Sector Heatmap`, `Stock Screener`, `Stock Workbench`, `Backtest & Signals`, `Paper Portfolio`, `Data Health & Settings`) and split CSS out of `App.tsx` into `src/styles/*.css`. Four of the five earlier unverified hypotheses are already present in this workspace (`scroll-linked blur/clip` removed, `backdrop-filter: 0` in Screener, `rowFor()` memo cache, sidebar wheel pass-through). However, scrolling in `Stock Screener` still drops frames heavily and triggers 600–796 ms main-thread stalls because **all 481 stock tiles or 481 table rows mount at once without windowing**, and the **5-second `now` clock in `App.tsx`** invalidates `React.memo` on every item.

---

## 2. Measured Baseline Numbers (4x CPU Throttle)

| Scenario | Mounted Items | DOM Nodes | Doc Height (px) | Trace Avg FPS | rAF Avg FPS | Frames > 16.7ms (Trace / rAF) | Frames > 100ms (Trace / rAF) | Longest Frame (ms, Trace / rAF) | Long Tasks (>50ms) | Max Long Task (ms) | Scripting (ms / %) | Layout (ms) | Recalc Style (ms) | Painting (ms / %) | Total Main Task (ms) | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Desktop Board (`1440x900`)** | 481 `.tile-card` | 12,209 | 21,902 | **48.7** | 32.7 | 137 / 118 | 3 / 5 | 628.9 / 766.7 | **5** | **742.97** | 3,349.4 (45.9%) | 0.0 | 0.0 | 147.1 (2.0%) | 3,795.7 | 0 |
| **Desktop List (`1440x900`)** | 481 `tr.trow` | 17,661 | 34,719 | **49.7** | 41.5 | 145 / 153 | 4 / 4 | 635.5 / 633.3 | **4** | **638.12** | 2,225.3 (31.4%) | 0.0 | 0.0 | 147.1 (2.1%) | 2,608.7 | 0 |
| **Mobile Board (`390x844`)** | 481 `.tile-card` | 12,210 | 83,752 | **57.0** | 43.7 | 147 / 134 | 1 / 3 | 332.5 / 700.1 | **3** | **691.70** | 1,787.1 (25.8%) | 20.2 | 26.6 | 244.9 (3.5%) | 2,461.9 | 0 |
| **Mobile List (`390x844`)** | 481 `tr.trow` | 17,662 | 29,755 | **55.2** | 41.7 | 147 / 122 | 2 / 4 | 333.3 / 666.6 | **4** | **654.27** | 2,209.4 (31.1%) | 0.0 | 7.0 | 301.5 (4.3%) | 2,650.7 | 0 |

*(Note: In an earlier `touch` scroll run on `mobile_board`, the 4x-CPU main thread stalled at **32.1 FPS** with **9 long tasks**, **796.11 ms** max long task, **115.7 ms** style recalc, and **44.6 ms** layout before timing out compositor ack.)*

### Idle Commits, Render Audit & Wheel Check

- **Idle React Commits (`__REACT_DEVTOOLS_GLOBAL_HOOK__.onCommitFiberRoot`):** `3–4 commits` in `5.5s` (`0.55–0.73 commits/sec`) during closed-market idle; **`4–5 commits`** during 6s scroll. Each clock commit re-evaluates `App` and all 481 `Tile` / `StockTable` rows because `nowMs={now}` is passed as a changing prop, directly causing the **638–743 ms long tasks** visible in every trace.
- **Computed Style / Paint Audit (`render_audit`):**
  - `backdropFilter !== 'none'`: **0** elements in Screener (`boxShadow !== 'none'`: 3 chrome/header elements, `filter !== 'none'`: 0).
  - Visual overlays ("Paint flashing", "Layer borders" GUI toggles, and CDP `LayerTree.layerTreeDidChange` snapshots) returned `0` layer-change notifications under automated `LayerTree.enable`; painting overhead is instead quantified directly via Chrome Trace `Painting` + `RasterTask` (`147.1–301.5 ms`).
- **Desktop Sidebar Wheel Trap Check (`x=100, y=400`, `deltaY=-300`):** Page scrolled cleanly (`8400 px -> 8100 px`, `page_moved: true`).
- **Mobile Layout Defects Observed in Screenshots (`390x844`):**
  1. Top bar `.t-search-trigger` lacks `min-width: 0` shrinkage inside `.t-cmd-left`, overflowing behind `.t-cmd-actions` (`Portfolio`, `?`, theme buttons).
  2. Sticky mobile chrome / dock surfaces have semi-transparent fill causing scrolled stock text to show faintly behind the fixed bar.

---

## 3. Root Causes Identified

1. **No windowing / virtualization:** Mounting all 481 `.tile-card` (`8,546` DOM elements, `83,752 px` tall on mobile) or 481 `tr.trow` (`11,544` DOM elements) creates massive initial/re-render trees.
2. **`nowMs={now}` prop cascades every 5s (and `1s` if accelerated) through all 481 memoized items:** Every `setNow` forces React to reconcile 481 tiles/rows, consuming **1.8–3.3 seconds** of scripting over a 6-second scroll (**547–767 ms** single-frame stalls).
3. **Unisolated WS/state updates & inline objects:** `Tile` uses per-card inline `cardToneStyle` (`linear-gradient(color-mix(...))` recreated every render), and WS tick flushes update quotes globally without viewport prioritization.
4. **Sticky scroll progress & header resize observers:** Verify no scroll-frame CSS variable writes or `getBoundingClientRect` scroll listeners remain, and keep opaque surfaces on `.t-header` / `.t-mobile-dock`.
5. **Target Gaps:**
   - Desktop Trace FPS (`48.7 / 49.7`) misses the **>= 55 FPS** target.
   - Desktop & Mobile Long Tasks (`3–5` per 6s scroll, max **742.97 ms**) miss the **0 long tasks > 50 ms** and **no frame > 100 ms** targets.

---

## 4. Phase 1B Plan (Step-by-Step, Re-Measured After Each Change)

1. **Isolate the live clock (`now`):** Remove `now` / `nowMs` from `App.tsx`, `Tile`, `StockTable`, `OverviewWorkspace`, and `StockDrawer` top-level props; replace with a tiny self-contained `<FeedClock>` component or `useSyncExternalStore` external minute/5s store used ONLY inside `TerminalFeedPill` and drawer freshness badges. Static quote timestamps (`15:29 IST`) do not depend on `now`.
2. **Stabilize `Tile` & `StockTable` memoization:** Memoize `StockTableRow` individually with `React.memo`, remove inline `cardToneStyle` object creation from `Tile` (use CSS `[data-pct-band]` or precomputed static class/no gradient allocation), and stabilize callbacks.
3. **Viewport Windowing (Zero Scrollbar Jump):**
   - **Board view (`Cards`):** Group headers always render; wrap each sector `.grid` body in an `IntersectionObserver` (`rootMargin: "1200px 0px"`) windowing container with deterministic height reservation (`grid rows × fixed tile height + gap`) so only sectors near the viewport mount `.tile-card` nodes.
   - **List view (`Table`):** Use `@tanstack/react-virtual` (explicitly allowed by spec) OR windowed sector blocks with measured row height (`52 px` desktop / compact mobile) so DOM stays ~20–40 visible rows instead of 481 rows (`17,662` nodes). Test and keep whichever gives zero CLS / zero scrollbar jump and lowest scripting/frame time.
4. **Prioritize off-screen WebSocket tick flushes:** Track visible/subscribed symbols (`visibleSymbolsRef` / viewport window) and throttle off-screen quote commits cleanly while keeping the flush interval >= 250 ms (`useMarketSocket.ts`).
5. **Cut per-tile paint cost & eliminate mobile header/dock overlap:** Cap tile surfaces to <= 2 opaque layers (`color-mix` gradient removed or simplified; opacity-only price ping), make `.t-header` and `.t-mobile-dock` solid opaque `--bg-elevated` / `--chrome-bg-solid` (zero `backdrop-filter` or translucent bleed-through in scroll paths), and fix `.t-search-trigger` flex overlap at `390 px`.
6. **Verify targets & write `docs/perf/after.md`:** Re-run the exact 4-scenario 4x-CPU Chrome CDP trace suite and verify `>= 55 FPS` desktop, `>= 45 FPS` mobile, `0` long tasks `> 50 ms`, no frame `> 100 ms`, `<= 5` idle React commits/sec, `CLS < 0.1`, and `0` horizontal overflow at `320 px`/`390 px`.
