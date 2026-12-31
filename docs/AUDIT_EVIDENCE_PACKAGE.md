# Caveat Emptor — Zero-Cost Reliability & Audit Evidence Package

> Evidence companion for independent technical reviews (Astra 6.3 Revision 03+).  
> **Operating budget:** `$0 / month` (zero paid data feeds, zero paid hosting, zero redistribution fees).

## 1. Pinned Baseline & Verification Matrix
- **Wave A & B Remediation Commit:** `fb9fbc4` (`fix(audit-v3): resolve Wave A & B findings with 28 executable regression tests`)
- **Automated CI:** `.github/workflows/pr-check.yml` runs on **every push and PR to `main`** (Python 3.12 + `backend/requirements.txt` + `py_compile` + `unittest` + Node 22 + Vitest + `tsc -b` + Vite build + SEO generator + `consistency-audit.mjs`).
- **Latest Verified Local Results:**
  - Backend: `20 / 20` passed (`backend/tests/test_audit_suite.py`)
  - Frontend: `8 / 8` passed (Vitest: `freshness.test.ts`, `indianPaperCosts.test.ts`, `paperAuth.test.ts`)
  - Build: `0` TypeScript errors, `559` sitemap URLs, `130` files scanned, `backdrop-filter count = 3`

## 2. Zero-Cost Wave C Architecture

```mermaid
flowchart LR
  NSE["NSE Official Bhavcopy CSV (Free)"] --> GHA["GitHub Actions Cron (18:30 IST)"]
  GHA --> GIT["data/bhavcopy/*.csv.gz (Immutable Archive)"]
  GHA --> SB["Supabase Free Postgres (ap-south-1, RLS)"]
  UP["Upstox / NSE / Yahoo"] --> BE["Render FastAPI Single-Worker"]
  BE --> SQL["SQLite WAL + Warm Snapshot"]
  BE --> FE["Vercel Static SPA + Edge"]
  FE --> SB
```

| Audit Item | Free (`$0`) Control Implemented | Honest Scope Limit |
|---|---|---|
| **CE-015** (Multi-year / survivorship history) | `scripts/archive_nse_bhavcopy.py` + `.github/workflows/archive-bhavcopy.yml` archives official NSE CM Bhavcopy daily starting forward (`data/bhavcopy/YYYY-MM-DD.csv.gz` + optional Supabase upsert). | Does not backfill delisted constituents prior to archive start date. |
| **CE-018** (Durable storage) | Supabase free Postgres (`ap-south-1`, 500 MB) hosts `public.market_eod_candles` (PK: `symbol, exchange, timeframe, session_id`) and `public.universe_membership` with strict read-only RLS. | Render free tier filesystem remains ephemeral; SQLite serves warm cache only. |
| **CE-017** (Single-worker HA) | Documented single-node SLO: warm restart RTO `< 60s` via snapshot restore + GitHub Actions market-hours warm-up (`keep-render-warm.yml`). | True active-active multi-worker failover requires paid hosting + Redis/Kafka. |
| **CE-022** (Market-data redistribution) | Strictly positioned as a **personal / educational / non-commercial** research terminal with per-symbol source attribution (`Upstox`, `Fyers`, `NSE`, `Yahoo`, `NSE EOD`). | Commercial redistribution requires paid exchange licensing. |
| **CE-026** (CI & regression evidence) | `pr-check.yml` installs pinned `backend/requirements.txt` and runs all 28 tests on every push and PR to `main`. | Formal third-party penetration test is outside `$0` scope. |
| **CE-034** (Observability & alerts) | `daily-site-check.yml` monitors live URLs/health JSON and auto-opens a GitHub Issue on failure (`$0` alerting). | Not a 24/7 PagerDuty on-call SLA or durable percentile APM. |
| **CE-038** (Regulatory governance) | Neutral technical labels (`Technical label: ...`), non-advisory disclosures at every point of use, `computeSignal` freshness gate (`CE-027`). | Formal SEBI legal sign-off is required only if offering paid/personalized investment advice. |

## 3. Single-Node SLO / RTO Targets (Free Tier)
- **Warm restart RTO:** `< 60s` (with `StateStore` snapshot restore preserving original `analytics_updated_at`, `CE-041`).
- **Readiness gate (`/ready`):** requires `>= 80%` NIFTY 500 coverage (`READY_MIN_COVERAGE_RATIO=0.8`) and non-stale data during market hours (`CE-019`).
- **Operator security (`CE-007`):** `/api/upstox/login` fails closed (`503`) unless dedicated `OPERATOR_API_KEY` is configured on Render (never shares `MARKETMIND_API_KEY`).
