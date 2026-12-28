# Caveat Emptor — Engineering & AI Agent Guidelines

> Distilled, repo-native rules adapted from `andrej-karpathy-skills`, `superpowers`, `impeccable`, `claude-seo`, and `i-have-adhd`.

## 1. Core Engineering Discipline (Karpathy Rules)
- **Think before coding:** Read the target files first; surface real assumptions or ambiguities instead of guessing silently.
- **Simplicity first:** Write the cleanest, minimal working code. Reuse existing helpers (`treemap.ts`, `chartIndicators.ts`, `indianPaperCosts.ts`, `paperAuth.ts`).
- **Surgical changes:** Touch only files required for the request. Leave unrelated files (e.g., `docs/qa/report.md`, `.DS_Store`, `.env`) untouched.
- **Goal-driven verification:** Never claim done until checks actually pass.

## 2. Caveat Emptor Product & UI Invariants
- **Desktop + mobile parity always:** Every UI/feature change must look intentional at both `1440×900` desktop and `390–430px` mobile.
- **Dark-only obsidian-gold aesthetic:** No light-mode toggles. Keep `backdrop-filter` count `<= 3` across the codebase.
- **No horizontal scroll traps:** Use `overflow-x: clip` (never `overflow-x: hidden` on `html`/`body`/`#root`). Always set `min-width: 0` on flex/grid containers holding charts, toolbars, or tables.
- **Charts & Heatmap:** Charts run **TradingView `lightweight-charts` v5** (always pass full history array; zoom viewport instead of slicing bars). Heatmap runs Bruls–Huizing–van Wijk `squarify()` with `fitTile()` dynamic medallions.
- **Zero fabricated financial data:** Always stamp real provider source (`Fyers`, `Upstox`, `NSE`, `Yahoo`, or `STATIC_EOD`) and IST timestamp. Never claim a provider is live/configured when it isn't.
- **Brand & trust anchors to preserve:** `AM` monogram on `Skydiver.tsx`, `vanshi` friendship note, and Google Search Console verification meta tag in `frontend/index.html`.
- **Never commit or print `.env` secrets.**

## 3. SEO & Canonical Consistency
- Every top-level sitemap URL uses a **trailing slash** (`/markets/`, `/top-movers/`, `/heatmap/`, `/screener/`, `/charts/`, `/portfolio/`, `/evidence/`, `/news/`, `/about/`, `/team/`, `/privacy/`).
- Keep internal links in `frontend/index.html`, `frontend/public/llms.txt`, and `frontend/scripts/generate-seo.mjs` aligned to trailing-slash canonicals.
- Always emit self-canonical static HTML pages via `appRoutePages()` and `trustPages()`.

## 4. Required Verification Before Finishing Frontend Changes
```bash
npm --prefix frontend run build && node scripts/consistency-audit.mjs
```
- Confirm `0` TypeScript errors, clean Vite build, SEO generation succeeded, and `ALL CONSISTENCY CHECKS PASSED` with `backdrop-filter count <= 3`.
- For visual/mobile layout fixes, verify with headless screenshots when practical before reporting done.

## 5. Communication Style
- Lead with the exact outcome or next action.
- Keep responses concise, numbered, and matter-of-fact — no filler or repeated summaries.
