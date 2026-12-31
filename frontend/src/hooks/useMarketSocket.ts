import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { resolveStockMeta } from "../data/sectorMap";
import { ULTIMATE_INDIAN_MARKET_UNIVERSE } from "../data/universe";
import { currentIstSessionStartEpoch } from "../lib/format";
import { clearPriorSessionIntradayHistory, pushChartPoint } from "../lib/chartBus";
import { fromWire, shouldAcceptQuote } from "../lib/freshness";
import { isRecord, parseBacktest, parseUniverse } from "../lib/quant";
import type {
  Analytics,
  AnaWire,
  Backtest,
  ConnStatus,
  EodMeta,
  FeedState,
  LookupResult,
  MarketSessionInfo,
  NewsItem,
  Quote,
  Stock,
  WireTick,
} from "../types/market";

const ENV = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
export const API_KEY: string = ENV?.VITE_API_KEY ?? "";
export const IS_LOCAL_HOST = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const DEFAULT_API_BASE = IS_LOCAL_HOST
  ? `${window.location.protocol}//${window.location.hostname}:8000`
  : "https://market-mind-backend-aipk.onrender.com";
const DEFAULT_WS_BASE = IS_LOCAL_HOST
  ? `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.hostname}:8000/ws/market`
  : "wss://market-mind-backend-aipk.onrender.com/ws/market";
export const WS_BASE: string = ENV?.VITE_WS_URL ?? DEFAULT_WS_BASE;
export const WS_URL: string = API_KEY ? `${WS_BASE}?key=${encodeURIComponent(API_KEY)}` : WS_BASE;
export const API_BASE: string = ENV?.VITE_API_URL ?? DEFAULT_API_BASE;

export const INITIAL_FEED: FeedState = {
  source: "none",
  label: "Connecting",
  detail: "",
  note: "",
  delayed: false,
  freshness: "unavailable",
  updatedAt: 0,
  lastQuoteAt: 0,
  lastPollAttemptAt: 0,
  lastPollSuccessAt: 0,
  lastPollError: "",
  pollFailing: false,
  marketOpen: false,
  marketPhase: "CLOSED",
  session: null,
  stale: false,
  missing: [],
  receivedAt: 0,
  pollIntervalSeconds: 0,
  analyticsRefreshSeconds: 0,
  analyticsUpdatedAt: 0,
  estimatedTimestampCount: 0,
  dailyCloseCount: 0,
  universeSource: "",
  universeUpdatedAt: 0,
  universeCount: 0,
};

export async function apiGet<T>(path: string): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(`${API_BASE}${path}`, { headers: API_KEY ? { "X-API-Key": API_KEY } : {} });
  } catch {
    throw new Error("Live data server is temporarily unavailable.");
  }
  if (!resp.ok) {
    let detail = `The backend returned an error (${resp.status}).`;
    try {
      const body = (await resp.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      /* keep default */
    }
    throw new Error(detail);
  }
  return (await resp.json()) as T;
}

export async function lookupSymbol(symbol: string): Promise<LookupResult> {
  return apiGet<LookupResult>(`/api/v1/market/lookup/${encodeURIComponent(symbol)}`);
}

export function useMarketSocket(customKeys: string[]) {
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [analytics, setAnalytics] = useState<Record<string, Analytics>>({});
  const [universe, setUniverse] = useState<Stock[]>([]);
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const [waking, setWaking] = useState<boolean>(!IS_LOCAL_HOST);
  const [feed, setFeed] = useState<FeedState>(INITIAL_FEED);
  const [eodMeta, setEodMeta] = useState<EodMeta | null>(null);
  const [reconnectSeq, setReconnectSeq] = useState(0);
  const retry = useCallback(() => setReconnectSeq((n) => n + 1), []);
  const pending = useRef<Record<string, Quote>>({});
  const wsRef = useRef<WebSocket | null>(null);
  const customRef = useRef<string[]>(customKeys);
  const wasMarketOpenRef = useRef<boolean | null>(null);
  const eodMetaRef = useRef<EodMeta | null>(null);
  useLayoutEffect(() => {
    customRef.current = customKeys;
  }, [customKeys]);

  const loadSymbolEodHistory = useCallback(async (symbolKey: string): Promise<boolean> => {
    const ticker = symbolKey.replace(/\.(NS|BO)$/i, "").toUpperCase();
    try {
      let ohlcHist: [number, number, number, number, number, number][] = [];
      let hist: [number, number][] = [];
      const resp = await fetch(`/data/history/${encodeURIComponent(ticker)}.json`);
      if (resp.ok) {
        const payload = (await resp.json()) as { rows?: [string, number, number, number, number, number][] };
        if (Array.isArray(payload?.rows) && payload.rows.length > 0) {
          for (const r of payload.rows) {
            if (!Array.isArray(r) || r.length < 6) continue;
            // 15:30 IST = 10:00 UTC
            const epoch = Math.floor(Date.parse(`${r[0]}T10:00:00Z`) / 1000);
            if (!Number.isFinite(epoch) || !(r[4] > 0)) continue;
            ohlcHist.push([epoch, Number(r[1]), Number(r[2]), Number(r[3]), Number(r[4]), Number(r[5] ?? 0)]);
            hist.push([epoch, Number(r[4])]);
          }
        }
      }
      if (hist.length === 0) {
        const proxyResp = await fetch(`/api/history?symbol=${encodeURIComponent(ticker)}`);
        if (proxyResp.ok && (proxyResp.headers.get("content-type") || "").includes("application/json")) {
          const proxyJson = (await proxyResp.json()) as { bars?: [number, number, number, number, number, number][] };
          if (Array.isArray(proxyJson?.bars) && proxyJson.bars.length > 0) {
            ohlcHist = proxyJson.bars;
            hist = proxyJson.bars.map((b) => [b[0], b[4]]);
          }
        }
      }
      if (hist.length === 0) return false;
      const tailVols = ohlcHist.slice(-20).map((b) => b[5]).filter((v) => v > 0);
      const computedAvgVol20 = tailVols.length > 0 ? tailVols.reduce((s, v) => s + v, 0) / tailVols.length : null;
      setAnalytics((prev) => {
        const cur = prev[symbolKey];
        return {
          ...prev,
          [symbolKey]: {
            rsi: cur?.rsi ?? null,
            sma20: cur?.sma20 ?? null,
            sma50: cur?.sma50 ?? null,
            atr: cur?.atr ?? null,
            beta: cur?.beta ?? null,
            hi52: cur?.hi52 ?? null,
            lo52: cur?.lo52 ?? null,
            ret30: cur?.ret30 ?? null,
            macdHist: cur?.macdHist ?? null,
            pctB: cur?.pctB ?? null,
            vol: cur?.vol ?? null,
            ret6: cur?.ret6 ?? null,
            chandelier: cur?.chandelier ?? null,
            avgVol20: cur?.avgVol20 ?? computedAvgVol20,
            hist: cur?.hist && cur.hist.length >= hist.length ? cur.hist : hist,
            ohlcHist,
          },
        };
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  // Phase D3: Fetch static EOD meta + snapshot BEFORE / alongside WebSocket so board/list/heatmap render immediately
  useEffect(() => {
    let alive = true;
    const loadStatic = async () => {
      try {
        const [metaRes, snapRes] = await Promise.all([
          fetch("/data/meta.json"),
          fetch("/data/snapshot.json"),
        ]);
        if (!alive) return;
        let parsedMeta: EodMeta | null = null;
        if (metaRes.ok) {
          const m = (await metaRes.json()) as Partial<EodMeta>;
          if (m && typeof m.asOf === "string") {
            parsedMeta = {
              asOf: m.asOf,
              asOfTimeIst: typeof m.asOfTimeIst === "string" ? m.asOfTimeIst : "15:30 IST",
              source: typeof m.source === "string" ? m.source : "NSE end-of-day files",
              generatedAt: typeof m.generatedAt === "string" ? m.generatedAt : "",
            };
            eodMetaRef.current = parsedMeta;
            setEodMeta(parsedMeta);
          }
        }
        if (snapRes.ok) {
          const snap = (await snapRes.json()) as {
            symbols?: Record<
              string,
              {
                ts?: number;
                open?: number;
                high?: number;
                low?: number;
                close?: number;
                prevClose?: number;
                change?: number;
                changePct?: number;
                volume?: number;
                h52?: number;
                l52?: number;
                sma20?: number | null;
                sma50?: number | null;
                rsi14?: number | null;
                atr14?: number | null;
                avgVol20?: number | null;
              }
            >;
          };
          const symMap = snap?.symbols;
          if (symMap && isRecord(symMap)) {
            const indexKeys = new Set(["NIFTY50", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCPNIFTY", "NIFTYIT", "INDIAVIX", "NIFTY500"]);
            const eodQuotes: Record<string, Quote> = {};
            const eodAnalytics: Record<string, Partial<Analytics>> = {};
            let maxTs = 0;
            for (const [sym, entry] of Object.entries(symMap)) {
              if (!entry || typeof entry.close !== "number" || entry.close <= 0) continue;
              const key = indexKeys.has(sym) || sym.includes(".") ? sym : `${sym}.NS`;
              const ts = Number(entry.ts ?? 0);
              if (ts > maxTs) maxTs = ts;
              const prevClose = Number(entry.prevClose ?? entry.close);
              eodQuotes[key] = {
                key,
                ltp: entry.close,
                prevClose,
                change: Number(entry.change ?? entry.close - prevClose),
                changePct: Number(entry.changePct ?? 0),
                open: Number(entry.open ?? prevClose),
                high: Number(entry.high ?? entry.close),
                low: Number(entry.low ?? entry.close),
                volume: Number(entry.volume ?? 0),
                ts,
                y52h: entry.h52,
                y52l: entry.l52,
                source: "nse_eod",
                exchange: "NSE",
                timestampEstimated: false,
                dailyClose: true,
                freshnessStatus: "MARKET_CLOSED",
                exchangeTimestamp: ts || null,
              };
              eodAnalytics[key] = {
                rsi: entry.rsi14 ?? null,
                sma20: entry.sma20 ?? null,
                sma50: entry.sma50 ?? null,
                atr: entry.atr14 ?? null,
                hi52: entry.h52 ?? null,
                lo52: entry.l52 ?? null,
                avgVol20: entry.avgVol20 ?? null,
              };
            }
            setQuotes((prev) => {
              const merged = { ...eodQuotes };
              for (const [k, q] of Object.entries(prev)) {
                if (q && q.source !== "nse_eod") merged[k] = q;
              }
              return merged;
            });
            setAnalytics((prev) => {
              const next = { ...prev };
              for (const [k, a] of Object.entries(eodAnalytics)) {
                const cur = next[k];
                next[k] = {
                  rsi: cur?.rsi ?? a.rsi ?? null,
                  sma20: cur?.sma20 ?? a.sma20 ?? null,
                  sma50: cur?.sma50 ?? a.sma50 ?? null,
                  atr: cur?.atr ?? a.atr ?? null,
                  beta: cur?.beta ?? null,
                  hi52: cur?.hi52 ?? a.hi52 ?? null,
                  lo52: cur?.lo52 ?? a.lo52 ?? null,
                  ret30: cur?.ret30 ?? null,
                  macdHist: cur?.macdHist ?? null,
                  pctB: cur?.pctB ?? null,
                  vol: cur?.vol ?? null,
                  ret6: cur?.ret6 ?? null,
                  chandelier: cur?.chandelier ?? null,
                  avgVol20: cur?.avgVol20 ?? a.avgVol20 ?? null,
                  hist: cur?.hist ?? [],
                  ohlcHist: cur?.ohlcHist,
                };
              }
              return next;
            });
            setFeed((prev) => ({
              ...prev,
              eodMeta: parsedMeta ?? prev.eodMeta,
              source: prev.source === "none" ? "nse_eod" : prev.source,
              label: prev.source === "none" || prev.label === "Connecting" ? "NSE end-of-day" : prev.label,
              freshness: prev.source === "none" ? "closed" : prev.freshness,
              updatedAt: prev.updatedAt || maxTs,
              lastQuoteAt: prev.lastQuoteAt || maxTs,
              receivedAt: prev.receivedAt || Date.now(),
            }));

            // Populate 500-stock universe from static snapshot when backend WebSocket is offline
            const bySym = new Map(ULTIMATE_INDIAN_MARKET_UNIVERSE.map((s) => [s.symbol, s]));
            const eodUniverse: Stock[] = [];
            for (const [sym, entry] of Object.entries(symMap)) {
              if (!entry || typeof entry.close !== "number" || entry.close <= 0 || indexKeys.has(sym)) continue;
              const key = sym.includes(".") ? sym : `${sym}.NS`;
              const known = bySym.get(key);
              const meta = resolveStockMeta(key, known?.name ?? sym, known?.sector);
              eodUniverse.push({
                symbol: key,
                name: meta.name,
                sector: meta.sector,
                subSector: meta.subSector,
                latest_close: entry.close,
                pct_change: Number(entry.changePct ?? 0),
                trajectory_outlook: known?.trajectory_outlook ?? "Neutral",
                sentiment_score: known?.sentiment_score ?? 50,
              });
            }
            if (eodUniverse.length >= 450) {
              setUniverse((prev) => (prev.length >= 450 ? prev : eodUniverse));
            }
            // Seed all available NSE & BSE index histories immediately for Overview & Markets
            for (const idxKey of ["NIFTY50", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCPNIFTY", "NIFTYIT", "INDIAVIX"]) {
              void loadSymbolEodHistory(idxKey);
            }
          }
        }
      } catch {
        /* static EOD optional fallback */
      }
    };
    void loadStatic();

    // Overlay today's delayed intraday quotes from /api/quotes when live backend providers are blocked
    const fetchEdgeQuotes = async () => {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 8000);
      try {
        const resp = await fetch("/api/quotes", { signal: ctrl.signal });
        if (!resp.ok) return;
        const payload = (await resp.json()) as {
          count?: number;
          updatedAt?: number;
          quotes?: Record<string, Quote>;
        };
        if (!alive || !payload?.quotes || !payload.count) return;
        setQuotes((prev) => {
          const next = { ...prev };
          const sessionStart = currentIstSessionStartEpoch();
          for (const [k, q] of Object.entries(payload.quotes!)) {
            const cur = prev[k];
            // CE-001: single canonical quote reducer shared across all ingestion paths
            if (!shouldAcceptQuote(cur, q)) continue;
            // CE-009: only retain previous volume if it belongs to the same IST session
            const sameSession = Boolean(cur && cur.ts >= sessionStart && q.ts >= sessionStart);
            const prevVol = sameSession ? (cur?.volume ?? 0) : 0;
            next[k] = q.volume > 0 ? q : { ...q, volume: prevVol };
          }
          return next;
        });
        const ts = Number(payload.updatedAt ?? 0);
        setFeed((prev) => {
          if (prev.source === "fyers" || prev.source === "upstox" || prev.source === "nse") return prev;
          return {
            ...prev,
            source: "yahoo",
            label: "Yahoo · delayed",
            detail: "Delayed intraday quotes via Yahoo Finance (overlaying EOD snapshot)",
            note: "",
            delayed: true,
            stale: false,
            freshness: "delayed",
            updatedAt: ts || prev.updatedAt,
            lastQuoteAt: ts || prev.lastQuoteAt,
            receivedAt: Date.now(),
          };
        });
      } catch {
        /* /api/quotes optional on local vite dev */
      } finally {
        window.clearTimeout(timer);
      }
    };
    void fetchEdgeQuotes();
    const edgeTimer = window.setInterval(() => {
      void fetchEdgeQuotes();
    }, 60_000);

    return () => {
      alive = false;
      window.clearInterval(edgeTimer);
    };
  }, [loadSymbolEodHistory]);

  const ingestWire = useCallback((w: WireTick) => {
    const q = fromWire(w);
    const cur = pending.current[q.key];
    // CE-001: enforce canonical ordering inside pending buffer and gate chart pushes on acceptance
    if (!shouldAcceptQuote(cur, q)) return;
    pending.current[q.key] = q;
    if (!w.dc && q.ts >= currentIstSessionStartEpoch()) {
      pushChartPoint(q.key, q.ts, q.ltp);
    }
  }, []);

  const mergeAnalytics = useCallback((data: Record<string, AnaWire>) => {
    setAnalytics((prev) => {
      const mapped: Record<string, Analytics> = { ...prev };
      for (const [k, v] of Object.entries(data)) {
        const cur = prev[k];
        mapped[k] = {
          rsi: v.r,
          sma20: v.s20,
          sma50: v.s50,
          atr: v.atr,
          beta: v.b,
          hi52: v.h,
          lo52: v.l,
          ret30: v.r30,
          macdHist: v.mh ?? null,
          pctB: v.pb ?? null,
          vol: v.v ?? null,
          ret6: v.r6 ?? null,
          chandelier: v.ch ?? null,
          avgVol20: cur?.avgVol20 ?? null,
          hist: v.hist?.length ? v.hist : cur?.hist ?? [],
          ohlcHist: cur?.ohlcHist,
        };
      }
      return mapped;
    });
  }, []);

  const ingestExternal = useCallback(
    (result: LookupResult) => {
      ingestWire(result.tick);
      if (result.analytics) mergeAnalytics({ [result.key]: result.analytics });
    },
    [ingestWire, mergeAnalytics]
  );

  const track = useCallback((keys: string[]) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ action: "track", symbols: keys }));
  }, []);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let closedByUs = false;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let marketOpenTimer: ReturnType<typeof setTimeout> | undefined;
    let lastInboundAt = Date.now();
    let healthWakeInFlight = false;

    const flushTimer = setInterval(() => {
      const batch = pending.current;
      const keys = Object.keys(batch);
      if (keys.length === 0) return;
      pending.current = {};
      setQuotes((prev) => {
        let next: Record<string, Quote> | null = null;
        for (const k of keys) {
          const cur = prev[k];
          const nxt = batch[k];
          // CE-001: merge symbol-by-symbol through the shared reducer; never overwrite unchanged/newer symbols
          if (!shouldAcceptQuote(cur, nxt)) continue;
          if (
            !cur ||
            cur.ltp !== nxt.ltp ||
            cur.changePct !== nxt.changePct ||
            cur.ts !== nxt.ts ||
            cur.volume !== nxt.volume ||
            cur.freshnessStatus !== nxt.freshnessStatus ||
            cur.source !== nxt.source ||
            cur.exchangeTimestamp !== nxt.exchangeTimestamp ||
            cur.timestampEstimated !== nxt.timestampEstimated
          ) {
            if (!next) next = { ...prev };
            next[k] = nxt;
          }
        }
        return next ?? prev;
      });
    }, 80);

    const wakeBackend = () => {
      if (healthWakeInFlight || closedByUs) return;
      healthWakeInFlight = true;
      setWaking(true);
      fetch(`${API_BASE}/health`, { headers: API_KEY ? { "X-API-Key": API_KEY } : {} })
        .catch(() => undefined)
        .finally(() => {
          healthWakeInFlight = false;
        });
    };

    const scheduleMarketOpenWake = (session: MarketSessionInfo | null) => {
      if (marketOpenTimer) clearTimeout(marketOpenTimer);
      if (!session || session.isOpen || session.secondsUntilOpen == null) return;
      const waitMs = Math.min(6 * 3600 * 1000, Math.max(1000, session.secondsUntilOpen * 1000 + 1500));
      marketOpenTimer = setTimeout(() => {
        if (closedByUs) return;
        wakeBackend();
        const cur = wsRef.current;
        if (!cur || cur.readyState !== WebSocket.OPEN) {
          attempt = 0;
          if (retryTimer) clearTimeout(retryTimer);
          connect();
        } else {
          cur.send(JSON.stringify({ action: "ping" }));
        }
      }, waitMs);
    };

    const applyStatus = (m: Record<string, unknown>) => {
      const marketOpen = Boolean(m.marketOpen);
      if (wasMarketOpenRef.current === false && marketOpen) {
        clearPriorSessionIntradayHistory();
      }
      wasMarketOpenRef.current = marketOpen;
      const rawSession = isRecord(m.session) ? m.session : null;
      const session: MarketSessionInfo | null = rawSession
        ? {
            isOpen: Boolean(rawSession.isOpen),
            phase: String(rawSession.phase ?? "CLOSED"),
            isTradingDay: Boolean(rawSession.isTradingDay),
            sessionDate: String(rawSession.sessionDate ?? ""),
            holidayName: rawSession.holidayName ? String(rawSession.holidayName) : null,
            specialSession: rawSession.specialSession ? String(rawSession.specialSession) : null,
            nextOpenEpoch: rawSession.nextOpenEpoch == null ? null : Number(rawSession.nextOpenEpoch),
            secondsUntilOpen: rawSession.secondsUntilOpen == null ? null : Number(rawSession.secondsUntilOpen),
            secondsUntilClose: rawSession.secondsUntilClose == null ? null : Number(rawSession.secondsUntilClose),
          }
        : null;
      scheduleMarketOpenWake(session);

      setFeed((prev) => {
        const rawSource = String(m.source ?? "none");
        if (rawSource === "none" && prev.source === "yahoo") {
          return prev;
        }
        const hasEodFallback = Boolean(eodMetaRef.current || prev.eodMeta || prev.source === "nse_eod" || prev.source === "eod");
        const useEodFallback = rawSource === "none" && hasEodFallback;
        const nextSource = useEodFallback ? "nse_eod" : rawSource;
        const nextLabel = useEodFallback ? "NSE end-of-day" : String(m.label ?? "");
        const nextDetail = useEodFallback ? "Market closed · Showing latest NSE end-of-day close." : String(m.detail ?? "");
        const nextNote = useEodFallback ? "Market closed · Showing latest NSE end-of-day close." : String(m.note ?? "");
        const nextDelayed = useEodFallback ? false : Boolean(m.delayed);
        const nextFreshness = (useEodFallback ? "closed" : String(m.freshness ?? "unavailable")) as FeedState["freshness"];
        const nextUpdatedAt = useEodFallback ? prev.updatedAt || Number(m.updatedAt ?? 0) : Number(m.updatedAt ?? 0);
        const nextLastQuoteAt = useEodFallback ? prev.lastQuoteAt || Number(m.lastQuoteAt ?? m.updatedAt ?? 0) : Number(m.lastQuoteAt ?? m.updatedAt ?? 0);
        const nextLastPollError = useEodFallback ? "" : String(m.lastPollError ?? "");
        const nextPollFailing = useEodFallback ? false : Boolean(m.pollFailing);
        const nextStale = useEodFallback ? false : Boolean(m.stale);
        const nextMissing = Array.isArray(m.missing) ? (m.missing as unknown[]).map(String) : [];
        const nextAnaUpdatedAt = Number(m.analyticsUpdatedAt ?? 0);
        const nextUniCount = Number(m.universeCount ?? 0);

        if (
          prev.source === nextSource &&
          prev.label === nextLabel &&
          prev.detail === nextDetail &&
          prev.note === nextNote &&
          prev.delayed === nextDelayed &&
          prev.freshness === nextFreshness &&
          prev.updatedAt === nextUpdatedAt &&
          prev.lastQuoteAt === nextLastQuoteAt &&
          prev.lastPollError === nextLastPollError &&
          prev.pollFailing === nextPollFailing &&
          prev.marketOpen === marketOpen &&
          prev.marketPhase === String(m.marketPhase ?? (marketOpen ? "OPEN" : "CLOSED")) &&
          prev.stale === nextStale &&
          prev.missing.length === nextMissing.length &&
          prev.analyticsUpdatedAt === nextAnaUpdatedAt &&
          prev.universeCount === nextUniCount
        ) {
          return prev;
        }
        return {
          source: nextSource,
          label: nextLabel,
          detail: nextDetail,
          note: nextNote,
          delayed: nextDelayed,
          freshness: nextFreshness,
          updatedAt: nextUpdatedAt,
          lastQuoteAt: nextLastQuoteAt,
          lastPollAttemptAt: Number(m.lastPollAttemptAt ?? 0),
          lastPollSuccessAt: Number(m.lastPollSuccessAt ?? 0),
          lastPollError: nextLastPollError,
          pollFailing: nextPollFailing,
          marketOpen,
          marketPhase: String(m.marketPhase ?? (marketOpen ? "OPEN" : "CLOSED")),
          session,
          stale: nextStale,
          missing: nextMissing,
          receivedAt: Date.now(),
          pollIntervalSeconds: Number(m.pollIntervalSeconds ?? 0),
          analyticsRefreshSeconds: Number(m.analyticsRefreshSeconds ?? 0),
          analyticsUpdatedAt: nextAnaUpdatedAt,
          estimatedTimestampCount: Number(m.estimatedTimestampCount ?? 0),
          dailyCloseCount: Number(m.dailyCloseCount ?? 0),
          universeSource: String(m.universeSource ?? ""),
          universeUpdatedAt: Number(m.universeUpdatedAt ?? 0),
          universeCount: nextUniCount,
          eodMeta: eodMetaRef.current ?? prev.eodMeta,
        };
      });
    };

    const scheduleRetry = () => {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, Math.min(15000, 1000 * 2 ** attempt++));
    };

    const connect = () => {
      if (closedByUs) return;
      if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
        return;
      }
      setStatus("connecting");
      if (attempt === 1) wakeBackend();
      try {
        ws = new WebSocket(WS_URL);
      } catch (err) {
        console.error("Caveat Emptor: WebSocket could not be created", WS_URL, err);
        setStatus("offline");
        scheduleRetry();
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        lastInboundAt = Date.now();
        setWaking(false);
        setStatus("live");
        if (customRef.current.length > 0) {
          ws?.send(JSON.stringify({ action: "track", symbols: customRef.current }));
        }
      };

      ws.onmessage = (ev: MessageEvent<string>) => {
        lastInboundAt = Date.now();
        let msg: { type: string; data?: unknown } & Record<string, unknown>;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.type === "pong") return;
        if (msg.type === "ping") {
          try {
            ws?.send(JSON.stringify({ action: "pong" }));
          } catch {
            /* ignore */
          }
          return;
        }
        if (msg.type === "hello" || msg.type === "status") applyStatus(msg);
        else if (msg.type === "universe") {
          const parsed = parseUniverse(msg.data);
          if (parsed.length >= 450) {
            setUniverse(
              parsed.map((st) => {
                const meta = resolveStockMeta(st.symbol, st.name, st.sector);
                return { ...st, name: meta.name, sector: meta.sector, subSector: meta.subSector };
              }),
            );
          }
          else console.error(`Caveat Emptor: rejected incomplete backend universe (${parsed.length} symbols)`);
        } else if (msg.type === "snapshot" && isRecord(msg.data)) {
          for (const w of Object.values(msg.data)) {
            if (isRecord(w) && typeof w.s === "string" && typeof w.ltp === "number") {
              ingestWire(w as unknown as WireTick);
            }
          }
        } else if (msg.type === "ticks" && Array.isArray(msg.data)) {
          for (const w of msg.data) {
            if (isRecord(w) && typeof w.s === "string" && typeof w.ltp === "number") {
              ingestWire(w as unknown as WireTick);
            }
          }
        } else if (msg.type === "analytics" && isRecord(msg.data)) {
          mergeAnalytics(msg.data as Record<string, AnaWire>);
        }
      };

      ws.onerror = () => ws?.close();

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (closedByUs) return;
        setStatus("offline");
        if (attempt >= 4) setWaking(false);
        scheduleRetry();
      };
    };

    const heartbeatTimer = setInterval(() => {
      const cur = wsRef.current;
      if (!cur || cur.readyState !== WebSocket.OPEN) return;
      if (Date.now() - lastInboundAt > 24000) {
        cur.close();
        return;
      }
      try {
        cur.send(JSON.stringify({ action: "ping" }));
      } catch {
        cur.close();
      }
    }, 15000);

    const ensureConnected = () => {
      if (closedByUs) return;
      const cur = wsRef.current;
      if (!cur || cur.readyState === WebSocket.CLOSED || cur.readyState === WebSocket.CLOSING) {
        attempt = 0;
        if (retryTimer) clearTimeout(retryTimer);
        connect();
      } else if (cur.readyState === WebSocket.OPEN) {
        if (Date.now() - lastInboundAt > 20000) {
          cur.close();
        } else {
          try {
            cur.send(JSON.stringify({ action: "ping" }));
          } catch {
            cur.close();
          }
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") ensureConnected();
    };
    window.addEventListener("online", ensureConnected);
    document.addEventListener("visibilitychange", onVisibility);

    connect();
    return () => {
      closedByUs = true;
      window.removeEventListener("online", ensureConnected);
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(flushTimer);
      clearInterval(heartbeatTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (marketOpenTimer) clearTimeout(marketOpenTimer);
      ws?.close();
    };
  }, [ingestWire, mergeAnalytics, reconnectSeq]);

  return { quotes, analytics, universe, status, waking, feed, eodMeta, ingestExternal, track, retry, loadSymbolEodHistory };
}

export function useBacktest(): { data: Backtest | null; error: string } {
  const [data, setData] = useState<Backtest | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const raw = await apiGet<unknown>("/api/v1/backtest");
        if (!alive) return;
        const bt = parseBacktest(raw);
        if (!bt) {
          setData(null);
          setError("Evidence is temporarily unavailable.");
          timer = setTimeout(load, 45 * 1000);
          return;
        }
        setData(bt);
        setError("");
        timer = setTimeout(load, 30 * 60 * 1000);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Evidence is temporarily unavailable.");
        timer = setTimeout(load, 45 * 1000);
      }
    };
    void load();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, []);
  return { data, error };
}

export function useNews(symbol: string, name: string): { items: NewsItem[]; loading: boolean; error: string } {
  const requestKey = `${symbol}\0${name}`;
  const [state, setState] = useState<{
    key: string;
    items: NewsItem[];
    loading: boolean;
    error: string;
  } | null>(null);
  useEffect(() => {
    let alive = true;
    apiGet<unknown>(`/api/v1/market/news/${encodeURIComponent(symbol)}?name=${encodeURIComponent(name)}`)
      .then((r) => {
        if (!alive) return;
        const items = isRecord(r) && Array.isArray(r.items) ? (r.items as NewsItem[]).filter((n) => isRecord(n) && typeof n.url === "string" && typeof n.title === "string") : [];
        const err = isRecord(r) && typeof r.error === "string" ? r.error : "";
        setState({ key: requestKey, items, loading: false, error: items.length === 0 ? err : "" });
      })
      .catch((e: unknown) =>
        alive &&
        setState({
          key: requestKey,
          items: [],
          loading: false,
          error: e instanceof Error ? e.message : "News unavailable.",
        })
      );
    return () => {
      alive = false;
    };
  }, [requestKey, symbol, name]);
  return state?.key === requestKey ? state : { items: [], loading: true, error: "" };
}
