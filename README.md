# SignalDesk

SignalDesk is a research dashboard for the **NIFTY 500**—500 listed constituents, including eligible special-series instruments such as REITs. It does not cover every security listed on NSE or BSE. The backend refreshes constituent membership at startup and falls back to the checked-in snapshot at [backend/app/nifty500_universe.csv](./backend/app/nifty500_universe.csv) if that request is unavailable.

## Market-data limits

- The backend polls the NIFTY 500 through NSE during market hours; Yahoo Finance is a delayed fallback.
- If Fyers credentials are configured, its stream covers up to 200 instruments (including indices). The rest continue through market-wide polling.
- Quote polling cadence is configurable, but it cannot make delayed provider data real-time. Daily technical history is separate and refreshes on its own cadence.
- After the market closes, the seven index tiles can use their latest Yahoo daily closes when quote providers do not return index quotes; `/health` reports `indices_with_data`, `missing_indices`, and `index_history_cached`.
- Special NIFTY 500 series such as REITs use their exchange-specific provider symbols. Newly listed instruments can have a quote before enough daily candles exist for technical indicators; the backend requires 20 candles and does not synthesize missing analytics.
- BAGMANE Prime Office REIT uses its BSE Yahoo listing for quotes and daily history because the NSE RR history currently lacks sufficient candles; the quote source badge identifies BSE.
- No public provider or hosting setup can guarantee zero bad/missing quotes or uninterrupted uptime. Check `/health` and the per-quote source/timestamp before relying on data.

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

Deploy the backend as an always-on container/service that supports persistent WebSockets, outbound HTTPS requests, and automatic restarts. The root Dockerfile and Compose service provide a container health check and `restart: unless-stopped`; they do not prevent provider outages or host suspension. Set production `CORS_ORIGINS` to the exact frontend origin, and set `VITE_API_URL` / `VITE_WS_URL` to the deployed API before building the frontend. The frontend defaults to the configured Render backend outside localhost. Configure Fyers credentials for live streaming; without them the app uses NSE and delayed Yahoo data. When the market is closed and quote providers are unavailable, the backend may show the most recent daily close from Yahoo history; this is not an intraday quote. Provider or hosting outages can still leave live quotes unavailable.