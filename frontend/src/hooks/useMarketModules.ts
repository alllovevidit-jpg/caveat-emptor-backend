import { useEffect, useState } from "react";

export interface CommodityQuote {
  key: string;
  label: string;
  unit: string;
  ltp: number;
  change: number;
  changePct: number;
  ts: number;
}

export interface MarketNewsItem {
  title: string;
  source: string;
  publishedAt: number;
  url: string;
}

export interface FnoSymbolSummary {
  callOi: number;
  putOi: number;
  callOiChange?: number;
  putOiChange?: number;
  pcr: number | null;
  topCallStrikes?: Array<{ strike: number; oi: number }>;
  topPutStrikes?: Array<{ strike: number; oi: number }>;
}

export interface FnoSummary {
  asOf?: string;
  source?: string;
  symbols?: Record<string, FnoSymbolSummary>;
}

const COMMODITY_META: Array<{ key: string; label: string; unit: string }> = [
  { key: "GC=F", label: "Gold", unit: "USD/oz" },
  { key: "SI=F", label: "Silver", unit: "USD/oz" },
  { key: "CL=F", label: "WTI Crude", unit: "USD/bbl" },
  { key: "BZ=F", label: "Brent Crude", unit: "USD/bbl" },
  { key: "NG=F", label: "Natural Gas", unit: "USD/MMBtu" },
  { key: "HG=F", label: "Copper", unit: "USD/lb" },
  { key: "INR=X", label: "USD / INR", unit: "₹ per $" },
];

export function useCommodities() {
  const [items, setItems] = useState<CommodityQuote[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number>(0);

  useEffect(() => {
    let alive = true;
    const fetchJson = async (url: string, timeoutMs = 6000) => {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) return null;
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json")) return null;
        return (await res.json()) as {
          updatedAt?: number;
          quotes?: Record<string, { ltp: number; change: number; changePct: number; ts: number }>;
        };
      } catch {
        return null;
      } finally {
        window.clearTimeout(timer);
      }
    };

    const buildList = (quotesMap: Record<string, { ltp: number; change: number; changePct: number; ts: number }>) => {
      const parsed: CommodityQuote[] = [];
      for (const meta of COMMODITY_META) {
        const q = quotesMap[meta.key];
        if (q && typeof q.ltp === "number" && q.ltp > 0) {
          parsed.push({
            key: meta.key,
            label: meta.label,
            unit: meta.unit,
            ltp: q.ltp,
            change: q.change ?? 0,
            changePct: q.changePct ?? 0,
            ts: q.ts ?? 0,
          });
        }
      }
      return parsed;
    };

    let staticQuotes: Record<string, { ltp: number; change: number; changePct: number; ts: number }> = {};

    // Render static commodities immediately (~10ms), then overlay live edge quotes asynchronously.
    fetchJson("/data/commodities.json", 4000)
      .then((staticData) => {
        if (!alive) return;
        if (staticData?.quotes) {
          staticQuotes = staticData.quotes;
          const parsed = buildList(staticQuotes);
          if (parsed.length > 0) {
            setItems(parsed);
            setUpdatedAt(staticData.updatedAt ?? 0);
            setUnavailable(false);
            setLoading(false);
          }
        }
      })
      .finally(() => {
        fetchJson("/api/quotes?group=commodities", 6000)
          .then((liveData) => {
            if (!alive) return;
            const merged = { ...staticQuotes, ...(liveData?.quotes ?? {}) };
            const parsed = buildList(merged);
            setItems(parsed);
            setUpdatedAt((prev) => liveData?.updatedAt ?? prev);
            setUnavailable(parsed.length === 0);
          })
          .finally(() => {
            if (alive) setLoading(false);
          });
      });

    return () => {
      alive = false;
    };
  }, []);

  return { items, loading, unavailable, updatedAt };
}

export function useMarketNews() {
  const [items, setItems] = useState<MarketNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<number>(0);

  useEffect(() => {
    let alive = true;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 6000);
    fetch("/api/news", { signal: ctrl.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("unavailable");
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json")) throw new Error("non-json");
        return res.json() as Promise<{ fetchedAt?: number; items?: MarketNewsItem[] }>;
      })
      .then((data) => {
        if (!alive) return;
        const list = Array.isArray(data?.items) ? data.items : [];
        setItems(list);
        setFetchedAt(data?.fetchedAt ?? 0);
        setUnavailable(list.length === 0);
      })
      .catch(() => {
        if (alive) setUnavailable(true);
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, []);

  return { items, loading, unavailable, fetchedAt };
}

export function useFnoOi() {
  const [data, setData] = useState<FnoSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/data/fno.json")
      .then(async (res) => {
        if (!res.ok) throw new Error("unavailable");
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json")) throw new Error("non-json");
        return res.json() as Promise<FnoSummary>;
      })
      .then((json) => {
        if (!alive) return;
        const syms = json?.symbols;
        if (!syms || Object.keys(syms).length === 0) {
          setUnavailable(true);
        } else {
          setData(json);
          setUnavailable(false);
        }
      })
      .catch(() => {
        if (alive) setUnavailable(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { data, loading, unavailable };
}

export interface FiiDiiRow {
  category: string;
  date: string | null;
  buyValue: number | null;
  sellValue: number | null;
  netValue: number | null;
}

export interface LargeDealRow {
  type: "BULK" | "BLOCK";
  symbol: string;
  client: string;
  side: string;
  qty: number | null;
  price: number | null;
  date: string | null;
}

export interface InstitutionalSnapshot {
  available: boolean;
  stale?: boolean;
  asOf?: string | null;
  updatedAt?: string | null;
  source?: string;
  fiiDii: FiiDiiRow[];
  largeDeals: LargeDealRow[];
}

export function useInstitutionalFlow() {
  const [data, setData] = useState<InstitutionalSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetch("/data/institutional.json")
      .then(async (res) => {
        if (!res.ok) throw new Error("unavailable");
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json")) throw new Error("non-json");
        return res.json() as Promise<InstitutionalSnapshot>;
      })
      .then((json) => {
        if (alive) setData(json);
      })
      .catch(() => {
        if (alive) setData(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { data, loading };
}
