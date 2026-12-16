# Caveat Emptor Market-Data Pipeline Diagnosis (Phase D0)

**Date:** 14 Dec 2026 (`10:55 IST`, NSE market open)  
**Scope:** Read-only diagnosis of `backend/app/providers.py`, `backend/app/live_main.py`, local `curl` probes, and live Render backend status (`https://market-mind-backend-aipk.onrender.com/api/v1/market/status`). No code changes were made in this phase.

---

## 1. Code Audit Summary

- **`backend/app/providers.py`**:
  - `NseProvider` (`lines 437–562`) uses `httpx.AsyncClient(follow_redirects=True)` (HTTP/1.1 by default), warms up against `https://www.nseindia.com/` every 180s (ignoring non-200 status codes on warm-up), then calls `/api/equity-stockIndices?index=NIFTY%20500` and `/api/allIndices`.
  - Any non-200 status other than `401/403/429` (such as `404`) records a soft failure (`failure_threshold=5`, `cooldown_seconds=30.0`, `max_cooldown=300.0`).
  - `YahooProvider` (`lines 564–685`) calls `https://fc.yahoo.com` to obtain the `A3` consent cookie, then loops `query1.finance.yahoo.com` and `query2.finance.yahoo.com` on `/v1/test/getcrumb`. If `self._crumb` is empty, every `fetch()` call re-requests `fc.yahoo.com` + `getcrumb` with no crumb-request cooldown (`cooldown_seconds=25.0`, `max_cooldown=180.0` on `429`).
- **`backend/app/live_main.py`**:
  - `lifespan()` (`lines 1422–1466`) calls `hub.restore_from_store(state_store)` on startup, but Render's free tier has ephemeral disk, so fresh deploys start with an empty SQLite DB (`symbols_with_data: 0`).
  - `poll_loop()` (`lines 1049–1113`) runs `[nse, yahoo]` every `15s` during market hours and every `POLL_CLOSED_SECONDS` (up to `max(POLL_CLOSED_SECONDS, 1800s)`) when closed.

---

## 2. Live `curl` & Render Comparison

### (a) NSE Live Website (`www.nseindia.com`)

| Probe | Status | Key Headers | First 200 Bytes of Body |
| :--- | :--- | :--- | :--- |
| Local `curl` → `https://www.nseindia.com/` | `HTTP/2 403` | `server: AkamaiGHost`, `content-type: text/html`, `content-length: 368` | `<HTML><HEAD>\n<TITLE>Access Denied</TITLE>\n</HEAD><BODY>\n<H1>Access Denied</H1>...` |
| Local `curl` → `https://www.nseindia.com/market-data/live-equity-market` | `HTTP/2 200` | `server: Apache`, `content-type: text/html; charset=utf-8`, `cache-control: private, no-cache, no-store` | `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/>...` |
| Local `curl` (no `-L`) → `https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%20500` | `HTTP/2 301` | `server: AkamaiGHost`, `location: https://www.nseindia.in/api/equity-stockIndices?index=NIFTY%20500`, `set-cookie: _abck=...; bm_sz=...` | `b''` (empty redirect body) |
| Local `curl` (`-L`, after `200` warm-up on `/market-data/live-equity-market`) → `equity-stockIndices` | `HTTP/2 404` | `server: Apache` (on `www.nseindia.in`), `content-type: text/html; charset=utf-8` | `<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />...` |
| Render `/api/v1/market/status` | `NSE circuit OPEN` | `last_error: "NSE HTTP 404"` | `nse` blocked (`cooldown_remaining: 209s`) |

**Finding:** `NSE HTTP 404` occurs on **both local and Render** because `https://www.nseindia.com/api/equity-stockIndices` returns `HTTP/2 301` redirecting to `https://www.nseindia.in/api/equity-stockIndices`, which serves an HTML `404` page. Meanwhile, `https://www.nseindia.com/` itself returns `HTTP/2 403` from Akamai (`Access Denied`), whereas `/market-data/live-equity-market` returns `HTTP/2 200`.

### (b) NSE Official Archive Host (`nsearchives.nseindia.com`)

| Probe | Status | Key Headers | First 200 Bytes of Body |
| :--- | :--- | :--- | :--- |
| CM Bhavcopy (`2026-12-11`): `https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_20261211_F_0000.csv.zip` | `HTTP/2 200` | `content-type: application/zip`, `content-length: 208955`, `last-modified: Fri, 11 Dec 2026 11:03:02 GMT` | `b"PK\x03\x04...BhavCopy_NSE_CM_0_0_0_20261211_F_0000.csv..."` |
| CM Bhavcopy (`2026-12-10` & `2026-12-09`) | `HTTP/2 200` | `content-type: application/zip`, `207425` / `209553` bytes | Valid ZIP archives containing `BhavCopy_NSE_CM_0_0_0_YYYYMMDD_F_0000.csv` |
| CM Bhavcopy (`2024-12-13`, 2-year check) | `HTTP/2 200` | `content-type: application/zip`, `content-length: 169568` | Valid ZIP archive |
| Index Close (`2026-12-11`): `https://nsearchives.nseindia.com/content/indices/ind_close_all_11122026.csv` | `HTTP/2 200` | `content-type: text/csv`, `content-length: 17685`, `last-modified: Fri, 11 Dec 2026 17:50:09 GMT` | `Index Name,Index Date,Open Index Value,High Index Value,Low Index Value,Closing Index Value,Points Change,Change(%),Volume,Turnover (Rs. Cr.),P/E,P/B,Div Yield\nNifty 50,11-12-2026,25590.35,...` |

**Finding:** `nsearchives.nseindia.com` serves official UDiFF CM bhavcopy ZIPs (`BhavCopy_NSE_CM_0_0_0_YYYYMMDD_F_0000.csv.zip`) and index close CSVs (`ind_close_all_DDMMYYYY.csv`) reliably with `HTTP/2 200` and no Akamai cookie dance.

### (c) Yahoo Finance (`fc.yahoo.com`, `getcrumb`, `v8/finance/chart`)

| Probe | Status | Key Headers | First 200 Bytes of Body |
| :--- | :--- | :--- | :--- |
| Local `curl` → `https://fc.yahoo.com` | `HTTP/2 404` | `server: ATS`, `set-cookie: A3=...; Domain=.yahoo.com` | `<!DOCTYPE html>\n<html lang="en-us">...` |
| Local `curl` → `https://query1.finance.yahoo.com/v1/test/getcrumb` | `HTTP/2 200` | `server: ATS`, `content-type: text/plain;charset=utf-8`, `content-length: 11` | `cjtoWqT/y4K` |
| Local `curl` → `https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=5d&interval=1d` | `HTTP/2 200` | `server: ATS`, `content-type: application/json;charset=utf-8`, `content-length: 1692` | `{"chart":{"result":[{"meta":{"currency":"INR","symbol":"RELIANCE.NS",...` |
| Render `/api/v1/market/status` | `Yahoo circuit OPEN` | `last_error: "Yahoo crumb request failed on all quote hosts (query2.finance.yahoo.com: HTTP 429)"` | `yahoo` blocked (`cooldown_remaining: 94s`) |

**Finding:** Yahoo succeeds from the local residential/office IP, but Render's shared cloud IP is rate-limited (`HTTP 429`) on `/v1/test/getcrumb`. Because `YahooProvider` has no crumb-request rate limit and resets cooldown after 25–180s, Render keeps hitting `getcrumb` and remains trapped in `429`.

### (d) Secondary Bug Observed on Render

Render's `/api/v1/market/status` `note` field also reported:  
`500 other symbol(s) will be retried in 5 minutes (last error: ZYDUSWELL.NS: too many values to unpack (expected 4, got 5)).`  
This indicates a tuple-unpacking mismatch in `HistoryFetcher` (`backend/app/analytics.py`) when loading or caching candles.

---

## 3. Conclusions & Architecture Implications

1. **Cloud IP & Edge Redirects Make Live Scraping Best-Effort Only:**
   - NSE's `www.nseindia.com` redirects `/api/equity-stockIndices` (`301`) to `www.nseindia.in`, returning `404` both locally and on Render, while `/` returns `403`.
   - Yahoo blocks Render's shared cloud IP (`429`) on `getcrumb`, even though `getcrumb` and `v8/finance/chart` succeed locally.
2. **Reliable Foundation (`nsearchives.nseindia.com`):**
   - Official NSE end-of-day archive files (`BhavCopy_NSE_CM_0_0_0_YYYYMMDD_F_0000.csv.zip` and `ind_close_all_DDMMYYYY.csv`) return `HTTP/2 200` cleanly and contain full OHLC, previous close, and volume for all equities and indices.
3. **Recommended Path (Phases D1–D4):**
   - **D1:** Harden `NseProvider` (HTTP/2, `/market-data/live-equity-market` warm-up, treat `403/404` as blocked with 1/2/5/15m backoff + jitter) and `YahooProvider` (cache crumb/cookie, 10m crumb cooldown, honor `Retry-After`, max 1/hour when market closed), persist snapshot to disk + support static snapshot hydration, and add `GET /api/v1/health/data`.
   - **D2:** Build `scripts/fetch_eod.py` + `.github/workflows/eod.yml` to generate static `frontend/public/data/{meta.json,snapshot.json,history/<SYMBOL>.json}` from `nsearchives.nseindia.com`.
   - **D3–D4:** Load static EOD `meta.json` + `snapshot.json` + `history/<SYMBOL>.json` first in the frontend, overlay live WebSocket ticks when healthy, and display honest freshness (`"End of day · 11 Dec 2026, 15:30 IST"` vs `"Live"`).
