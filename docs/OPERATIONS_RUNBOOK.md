# Caveat Emptor — Operations Runbook ($0 Indie Stack)

> Practical founder runbook covering incident triage, backups, monitoring, compliance boundaries, and annual maintenance (`CE-017`, `CE-022`, `CE-032`, `CE-034`, `CE-038`).

## 1. Architecture Summary
- **Frontend:** React + TypeScript + Vite on **Vercel** (CDN-cached static pages + edge caching).
- **Backend:** FastAPI single ingestion worker on **Render** (`https://market-mind-backend-aipk.onrender.com`).
- **Database (optional cloud Paper Portfolio):** **Supabase** (`ap-south-1` Mumbai) with RLS on all `paper_*` tables.
- **Automated Ops:** 8 GitHub Actions workflows under `.github/workflows/` + `.github/dependabot.yml`.

## 2. Health vs Readiness Endpoints
- **`GET /health`** — Process liveness (returns `200` even if upstream feeds are degraded; `503` if unhealthy).
- **`GET /ready`** — Strict data readiness (returns `503` during open market hours when quotes are stale or failing).

## 3. Common Incidents & 2-Minute Fixes
| Symptom | Root Cause | Action |
| --- | --- | --- |
| Stale quotes during market hours | Upstream provider cooldown or expired token | Check `/health` `providers`, refresh `UPSTOX_ACCESS_TOKEN` in Render → Environment. |
| Slow first load (15–30s) | Render free-tier sleep outside market hours | Expected outside `09:00–15:45 IST`; `keep-render-warm.yml` keeps it warm Mon–Fri. |
| Paper Portfolio cloud login fails | Supabase free-tier 7-day pause | Unpause in Supabase Dashboard (`keep-supabase-warm.yml` pings every 3 days to prevent this). |
| Bad frontend deploy | Regression on `main` | Vercel Dashboard → Deployments → **Promote / Instant Rollback** to previous green build, then `git revert <sha>`. |
| Local Vault cleared by user | Browser storage wiped | User can restore via **Account Column → Restore Vault Backup (`.json`)**. |

## 4. Verification & Load Check Commands
```bash
# Backend audit regression suite (10 zero-network tests)
.venv/bin/python3 -m unittest backend/tests/test_audit_suite.py -v

# Frontend build + SEO + backdrop-filter audit
npm --prefix frontend run build && node scripts/consistency-audit.mjs

# Lightweight concurrency benchmark (50 requests, 10 parallel)
node scripts/load-test-lite.mjs https://caveat-emptor-nse.vercel.app/desk 50 10
```

## 5. Free Compliance & Data Boundaries (`CE-022`, `CE-038`)
- Keep the public site **free, educational, and non-advisory** (`Strong / Positive / Neutral / Weak` technical labels — never guaranteed returns or tips).
- Display **explicit source & IST timestamp** on every quote; never label EOD/delayed data as live.
- If monetizing live quotes later, switch to **BYOK** (each user brings their own broker key) or obtain written exchange licensing + fixed-fee legal review.

## 6. Annual Checklist (Every December)
1. Update `OFFICIAL_CM_HOLIDAYS` in `backend/app/market_calendar.py` once NSE publishes the next year's circular.
2. Renew custom domain (30 days before expiry) and confirm `SPF` / `DMARC` TXT records stay intact.
3. Rotate any long-lived tokens and review Dependabot PRs.
