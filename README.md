# Caveat Emptor

**Live site:** [https://caveat-emptor-nse.vercel.app/](https://caveat-emptor-nse.vercel.app/)  
Quick links: [Markets](https://caveat-emptor-nse.vercel.app/markets) · [Top Movers](https://caveat-emptor-nse.vercel.app/top-movers) · [Heatmap](https://caveat-emptor-nse.vercel.app/heatmap) · [Screener](https://caveat-emptor-nse.vercel.app/screener) · [Evidence & Backtest](https://caveat-emptor-nse.vercel.app/evidence) · [Paper Portfolio](https://caveat-emptor-nse.vercel.app/portfolio) · [Research Guides](https://caveat-emptor-nse.vercel.app/guides/) · [All NIFTY 500 Stocks](https://caveat-emptor-nse.vercel.app/stocks/)

Caveat Emptor is a research dashboard for the **NIFTY 500**—500 listed constituents, including eligible special-series instruments such as REITs. It does not cover every security listed on NSE or BSE. The backend refreshes constituent membership at startup and falls back to the checked-in snapshot at [backend/app/nifty500_universe.csv](./backend/app/nifty500_universe.csv) if that request is unavailable.

## Market-data pipeline & limits

- **Trading calendar & market hours**: `backend/app/market_calendar.py` models NSE Capital Market hours (`09:00–09:15` pre-open, `09:15–15:30` IST cash session), weekends, official NSE 2026 CM holidays, and special sessions (e.g., Muhurat Trading). When NSE is reachable, `/api/holiday-master?type=trading` and `/api/marketStatus` sync holidays and live special sessions; offline overrides are supported via `NSE_EXTRA_HOLIDAYS` and `NSE_SPECIAL_SESSIONS`.
- **Sources & known delays**:
  - **Fyers API v3 (optional)**: True tick-by-tick WebSocket stream for up to 200 instruments (7 indices + 193 priority equities). Tokens expire daily.
  - **NSE website JSON**: Near real-time bulk polling for the NIFTY 500 and indices during market hours. NSE often blocks cloud/datacenter IP ranges (such as Render); on `401/403/429`, `NseProvider` enters exponential cooldown (30s–300s) instead of hammering NSE.
  - **Yahoo Finance (fallback)**: Provider-delayed (~15 min) batched quote fallback (`query1`/`query2`) and daily candle history (`ANALYTICS_REFRESH_SECONDS`, default `10800`s / 3h). Polling faster cannot remove provider delay.
- **Polling intervals & closed-market behaviour**:
  - `POLL_OPEN_SECONDS` (default `6`s) when NSE/Fyers is primary during open hours, or `POLL_YAHOO_FALLBACK_SECONDS` (default `15`s) when NSE is in cooldown and Yahoo is serving fallback quotes.
  - `POLL_CLOSED_SECONDS` (default `300`s) outside market hours; `poll_loop` wakes promptly when `09:15 IST` arrives and retains the last available trading session's quotes with their actual exchange timestamp.
  - Symbols actively receiving fresh Fyers ticks (<45s) are excluded from redundant polling cycles.
- **Freshness & failure semantics**: Every quote carries its source (`fyers` / `nse` / `yahoo`) and IST timestamp (`te: true` if provider omitted a valid timestamp; `dc: true` for daily-close candle fallback). If a refresh fails or returns prior-session timestamps during market hours, the backend retains the last valid quotes but explicitly marks them **stale** across `/health`, `/api/v1/market/status`, `/ws/market`, and the UI.
- **Worker reliability & Render cold starts**: All background loops (`poll`, `flush`, `status`, `extras`, `index_history`, `analytics`, `backtest`, `calendar`) run under `run_supervised` with automatic crash restarts and heartbeat tracking, plus a file lock (`POLLER_LOCK_PATH`) to prevent duplicate polling processes. Universe refresh runs asynchronously after startup so Render cold starts bind immediately; the frontend wakes `/health` and reconnects `/ws/market` automatically on market open, tab focus, or network recovery.
- **Special NIFTY 500 series**: REITs and special series use exchange-specific provider symbols. Newly listed instruments require at least 20 daily candles for technical indicators; BAGMANE Prime Office REIT uses `BAGMANE.BO` for history/quotes because NSE RR history currently lacks sufficient candles.
- **No warranty**: No public provider or free hosting setup guarantees zero bad/missing quotes or uninterrupted uptime. Inspect `/health` or `/api/v1/market/status` and per-quote timestamps before relying on any data.

## Routes

- `/` is the animated welcome page (`frontend/src/landing/`, GSAP, lazy-loaded).
- `/desk` is the dashboard overview. Every other dashboard route (`/markets`, `/heatmap`, `/screener`, ...) is unchanged.
- Old dashboard deep links that carry a hash, such as `/#heatmap`, still open the dashboard.
- To use your own photo on the welcome page, see `frontend/src/landing/Person.tsx`.

## Local development

Run the API from `backend/`:

```sh
pip install -r requirements.txt
uvicorn app.live_main:app --host 127.0.0.1 --port 8000
```

In another terminal, run the frontend:

```sh
npm --prefix frontend install
npm --prefix frontend run dev
```

The app is served at `http://127.0.0.1:5173/`; API health is at `http://127.0.0.1:8000/health`.

## Production

Deploy the backend as a single-worker always-on container/service (`uvicorn app.live_main:app --host 0.0.0.0 --port 8000` — do not use `--workers > 1` since `MarketHub` state is in-memory) that supports persistent WebSockets, outbound HTTPS requests, and automatic restarts. The root Dockerfile and Compose service provide a container health check and `restart: unless-stopped`; they do not prevent provider outages or host suspension. Set production `CORS_ORIGINS` to the exact frontend origin, and set `VITE_API_URL`, `VITE_WS_URL`, and `VITE_SITE_URL` (for canonical URL, `robots.txt` sitemap link, and `sitemap.xml`) before building the frontend. The frontend defaults to the configured Render backend outside localhost. Configure Fyers credentials for live streaming; without them the app uses NSE and delayed Yahoo data. When the market is closed and quote providers are unavailable, the backend may show the most recent daily close from Yahoo history; this is not an intraday quote. Provider or hosting outages can still leave live quotes unavailable.