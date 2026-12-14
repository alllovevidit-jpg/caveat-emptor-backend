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
    const fetchJson = async (url: string) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json")) return null;
        return (await res.json()) as {
          updatedAt?: number;
          quotes?: Record<string, { ltp: number; change: number; changePct: number; ts: number }>;
        };
      } catch {
        return null;
      }
    };

    Promise.all([fetchJson("/data/commodities.json"), fetchJson("/api/quotes/?group=commodities")])
      .then(([staticData, liveData]) => {
        if (!alive) return;
        const merged = { ...(staticData?.quotes ?? {}), ...(liveData?.quotes ?? {}) };
        const parsed: CommodityQuote[] = [];
        for (const meta of COMMODITY_META) {
          const q = merged[meta.key];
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
        setItems(parsed);
        setUpdatedAt(liveData?.updatedAt ?? staticData?.updatedAt ?? 0);
        setUnavailable(parsed.length === 0);
      })
      .finally(() => {
        if (alive) setLoading(false);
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
    fetch("/api/news/")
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
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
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
