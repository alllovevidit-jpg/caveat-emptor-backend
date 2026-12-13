import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { currentIstSessionStartEpoch } from "../lib/format";
import { clearPriorSessionIntradayHistory, pushChartPoint } from "../lib/chartBus";
import { fromWire } from "../lib/freshness";
import { isRecord, parseBacktest, parseUniverse } from "../lib/quant";
import type {
  Analytics,
  AnaWire,
  Backtest,
  ConnStatus,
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
    throw new Error(
      IS_LOCAL_HOST
        ? "Could not reach the backend. Check that uvicorn is running."
        : "Could not reach the data server. Please try again shortly."
    );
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
  const [reconnectSeq, setReconnectSeq] = useState(0);
  const retry = useCallback(() => setReconnectSeq((n) => n + 1), []);
  const pending = useRef<Record<string, Quote>>({});
  const wsRef = useRef<WebSocket | null>(null);
  const customRef = useRef<string[]>(customKeys);
  const wasMarketOpenRef = useRef<boolean | null>(null);
  useLayoutEffect(() => {
    customRef.current = customKeys;
  }, [customKeys]);

  const ingestWire = useCallback((w: WireTick) => {
    const q = fromWire(w);
    pending.current[q.key] = q;
    if (!w.dc && q.ts >= currentIstSessionStartEpoch()) {
      pushChartPoint(q.key, q.ts, q.ltp);
    }
  }, []);

  const mergeAnalytics = useCallback((data: Record<string, AnaWire>) => {
    const mapped: Record<string, Analytics> = {};
    for (const [k, v] of Object.entries(data)) mapped[k] = {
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
      hist: v.hist ?? [],
    };
    setAnalytics((prev) => ({ ...prev, ...mapped }));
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
        let changed = false;
        for (const k of keys) {
          const cur = prev[k];
          const nxt = batch[k];
          if (
            !cur ||
            cur.ltp !== nxt.ltp ||
            cur.changePct !== nxt.changePct ||
            cur.ts !== nxt.ts ||
            cur.volume !== nxt.volume ||
            cur.freshnessStatus !== nxt.freshnessStatus
          ) {
            changed = true;
            break;
          }
        }
        return changed ? { ...prev, ...batch } : prev;
      });
    }, 250);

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
        const nextSource = String(m.source ?? "none");
        const nextLabel = String(m.label ?? "");
        const nextDetail = String(m.detail ?? "");
        const nextNote = String(m.note ?? "");
        const nextDelayed = Boolean(m.delayed);
        const nextFreshness = String(m.freshness ?? "unavailable") as FeedState["freshness"];
        const nextUpdatedAt = Number(m.updatedAt ?? 0);
        const nextLastQuoteAt = Number(m.lastQuoteAt ?? m.updatedAt ?? 0);
        const nextLastPollError = String(m.lastPollError ?? "");
        const nextPollFailing = Boolean(m.pollFailing);
        const nextStale = Boolean(m.stale);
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
        console.error("SignalDesk: WebSocket could not be created", WS_URL, err);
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
          if (parsed.length >= 450) setUniverse(parsed);
          else console.error(`SignalDesk: rejected incomplete backend universe (${parsed.length} symbols)`);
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

  return { quotes, analytics, universe, status, waking, feed, ingestExternal, track, retry };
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
