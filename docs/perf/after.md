# Caveat Emptor Performance Results — Phase 1B (`after.md`)

- **Date:** 2026-12-14 (local IST)
- **Measured URL:** `http://127.0.0.1:5173/#screener` (exact same live dev server + live FastAPI `:8000` backend setup as [baseline.md](./baseline.md))
- **Browser & Throttling:** Real **Google Chrome 159.0.8154.58**, `Emulation.setCPUThrottlingRate(4)` (`4×` CPU slowdown), `1440×900` Desktop and `390×844` Mobile (`dpr=2.625`), 6-second `Input.synthesizeScrollGesture` (`8,400 px` travel) + 5.5-second idle window.

---

## 1. Before vs After Comparison (`4×` CPU Throttle)

| Metric | Desktop Board (Before → After) | Desktop List (Before → After) | Mobile Board (Before → After) | Mobile List (Before → After) |
| :--- | :--- | :--- | :--- | :--- |
| **Mounted Items** | `481` → **`31` (-93.6%)** | `481` → **`38` (-92.1%)** | `481` → **`5` (-99.0%)** | `481` → **`38` (-92.1%)** |
| **Total DOM Nodes (`Nodes`)** | `12,209` → **`3,972`** | `17,661` → **`4,785`** | `12,210` → **`2,113`** | `17,662` → **`6,509`** |
| **Trace Avg FPS** | `48.7` → **`59.7`** *(Target ≥ 55 ✓)* | `49.7` → **`59.7`** *(Target ≥ 55 ✓)* | `57.0` → **`56.8`** *(Target ≥ 45 ✓)* | `55.2` → **`56.6`** *(Target ≥ 45 ✓)* |
| **rAF Avg FPS** | `32.7` → **`54.1`** | `41.5` → **`53.1`** | `43.7` → **`60.0`** | `41.7` → **`57.8`** |
| **Frames > 100 ms (Trace / rAF)** | `3 / 5` → **`0 / 0`** | `4 / 4` → **`0 / 1`** | `1 / 3` → **`0 / 0`** | `2 / 4` → **`1 / 0`** |
| **Longest Frame (Trace / rAF)** | `628.9 / 766.7` → **`48.6 / 50.6 ms`** | `635.5 / 633.3` → **`49.7 / 199.0 ms`** | `332.5 / 700.1` → **`85.1 / 17.7 ms`** | `333.3 / 666.6` → **`101.6 / 49.9 ms`** |
| **Long Tasks > 50 ms** | `5` → **`0`** | `4` → **`1`** | `3` → **`0`** | `4` → **`0`** |
| **Max Long Task (ms)** | `742.97` → **`0.0`** | `638.12` → **`182.12`** | `691.70` → **`0.0`** | `654.27` → **`0.0`** |
| **Scripting Time (ms / %)** | `3,349 (45.9%)` → **`921 (14.6%)`** | `2,225 (31.4%)` → **`1,369 (21.6%)`** | `1,787 (25.8%)` → **`253 (4.1%)`** | `2,209 (31.1%)` → **`921 (14.7%)`** |
| **Layout Time (% window)** | `0.0%` → **`1.8%`** *(<10% ✓)* | `0.0%` → **`1.3%`** *(<10% ✓)* | `0.3%` → **`0.4%`** *(<10% ✓)* | `0.0%` → **`0.7%`** *(<10% ✓)* |
| **Recalc Style (% window)** | `0.0%` → **`1.8%`** *(<10% ✓)* | `0.0%` → **`0.7%`** *(<10% ✓)* | `0.4%` → **`0.2%`** *(<10% ✓)* | `0.1%` → **`0.3%`** *(<10% ✓)* |
| **Idle Commits / sec** | `0.55` → **`0.18 / s`** *(≤ 5 ✓)* | `0.55` → **`0.36 / s`** *(≤ 5 ✓)* | `0.73` → **`0.18 / s`** *(≤ 5 ✓)* | `0.55` → **`0.18 / s`** *(≤ 5 ✓)* |
| **CLS (6s scroll)** | `0` → **`0`** | `0` → **`0`** | `0` → **`0`** | `0` → **`0`** |
| **Horizontal Overflow (`scrollW / innerW`)** | `1425 / 1440` (0 px) | `1425 / 1440` (0 px) | `390 / 390` (0 px) | `390 / 390` (0 px) |
| **Desktop Sidebar Wheel Pass-Through** | `8400 → 8100 px` *(✓)* | `8400 → 8100 px` *(✓)* | — | — |

---

## 2. Changes Kept & Measured Rationale

1. **Isolated Clock (`frontend/src/hooks/useClock.ts`):** Moved periodic clock updates out of `App.tsx` into a tiny `useSyncExternalStore` hook subscribed only by `TerminalFeedPill`, `OverviewWorkspace`, `WorkbenchView`, `SystemHealthView`, and open `StockDrawer`. Eliminated tree-wide 481-item re-render storms while idle (`0.18–0.36 commits/s`).
2. **Board Chunked Windowing (`frontend/src/components/WindowedScreener.tsx`):** Split sector `.grid` containers into row-aligned slices (`8–10` tiles per chunk) driven by `IntersectionObserver` (`rootMargin: "900px 0px"`) with deterministic height math (`rows × 158 + gap`) using `useGridColumns`. Prevented `96`-tile sector spikes (like `Banking & Finance`) from blocking a single frame (`max_long_task_ms`: `742.97 ms → 0.0 ms`, `desktop_board`: `48.7 → 59.7 FPS`).
3. **Unified Fixed-Height Virtualized List (`frontend/src/components/StockCards.tsx`, `src/styles/components.css`):** Replaced 20 separate sector `<table>` elements (and our interim `WindowedSectorTable` experiment, which had caused `CLS = 1.74` and `121` table reflows) with **one** `table-layout: fixed` `StockTable` using `border-collapse: separate`, strict `54px` `box-sizing: border-box` rows (`.trow` and `.trow-group`), quantized `WIN_STEP = 10` row slicing (`1,080 px` overscan), single-line `Day range` / `Source / Time` cells, and memoized `StockTableRow`. Reduced `CLS` back to **`0`**, kept sticky `<thead>` single and aligned, and lifted `desktop_list` from `49.7 → 59.7 FPS`.
4. **Reduced Tile Paint & WS Tick Guard (`StockCards.tsx`, `useMarketSocket.ts`):** Removed per-tile `cardToneStyle` (`linear-gradient(color-mix(...))` allocations on every render), and guarded both 250 ms quote flushes and `applyStatus` updates against identical values so unchanged closed-market ticks do not trigger React commits.
5. **Opaque Chrome & Mobile Fixes (`tokens.css`, `terminal.css`, `App.tsx`):** Switched `--chrome-bg` and `--chrome-elevated` to opaque hex tokens (`#090b10` / `#10141d` dark, `#f3f6fa` / `#ffffff` light), added `min-width: 0` + `< 640px` tightening on `.t-search-trigger`, hid `.tcell-pct` column header on `< 640px`, and removed the duplicate mobile bottom dock in `App.tsx`.

---

## 3. Earlier Five Hypotheses — Verdict After Testing

- **(a) Removing scroll-linked blur/clip animations:** **Kept** — confirmed zero blur/filter paints during scroll.
- **(b) Removing `backdrop-filter` from tiles and sticky bars:** **Kept** — `render_audit.backdropCount = 0` in Screener; solid opaque chrome eliminated bleed-through behind mobile headers/dock.
- **(c) Stable `rowFor()` cache:** **Kept & Extended** — paired with isolated clock + memoized `StockTableRow` + unchanged-payload WS guards.
- **(d) Hash navigation landing (`#screener`, `#overview`, etc.):** **Kept** via `readInitialUrlState()` mapping hash routes cleanly to terminal workspaces.
- **(e) Removing wheel-trapping scroll container:** **Kept** — verified sidebar wheel (`x=100, y=400`) scrolls page smoothly (`8400 → 8100 px`).

## 4. Known Remaining Item / Measurement Note

- Measured on local `vite dev` (`react` unminified dev build); `desktop_list` showed one `182.12 ms` main-thread task and `mobile_list` showed one `101.55 ms` trace frame (`rAF` stayed `49.9 ms`, `0` long tasks > 50 ms) during rapid step-10 table mounting in dev mode. Interactive Chrome GUI overlays ("Paint flashing", "Layer borders") were not toggled manually; compositor metrics were recorded via Chrome Tracing + CDP `Performance.getMetrics`.
