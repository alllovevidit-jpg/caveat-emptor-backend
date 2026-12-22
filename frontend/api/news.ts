// Vercel Serverless Function: Google News RSS headlines for Indian equities and indices.
// Returns headline, source, timestamp, and outbound link only (no summaries). Edge-cached 10 minutes.

interface NewsEntry {
  title: string;
  source: string;
  publishedAt: number;
  url: string;
}

function decodeXml(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseRssItems(xml: string, limit = 18): NewsEntry[] {
  const items: NewsEntry[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
  for (const m of itemMatches) {
    const block = m[1];
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
    const rawLink = block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? "";
    const rawPub = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? "";
    const rawSrc = block.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] ?? "";

    let title = decodeXml(rawTitle);
    let source = decodeXml(rawSrc);
    if (!source && title.includes(" - ")) {
      const idx = title.lastIndexOf(" - ");
      source = title.slice(idx + 3).trim();
      title = title.slice(0, idx).trim();
    }
    const url = decodeXml(rawLink);
    const parsedTs = rawPub ? Math.floor(Date.parse(rawPub) / 1000) : 0;
    const publishedAt = Number.isFinite(parsedTs) && parsedTs > 0 ? parsedTs : Math.floor(Date.now() / 1000);
    if (title && /^https?:\/\//i.test(url)) {
      items.push({ title, source: source || "Google News", publishedAt, url });
    }
    if (items.length >= limit) break;
  }
  return items;
}

export default async function handler(
  req: { method?: string },
  res: {
    setHeader: (name: string, value: string) => void;
    status: (code: number) => { json: (body: unknown) => void };
  },
) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");

  if (req.method && req.method !== "GET" && req.method !== "HEAD") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  const rssUrl =
    "https://news.google.com/rss/search?q=NSE+OR+Nifty+OR+Sensex+India+stock+market&hl=en-IN&gl=IN&ceid=IN:en";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const resp = await fetch(rssUrl, {
      signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CaveatEmptor/1.0)" },
    });
    if (!resp.ok) {
      res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=300");
      res.status(200).json({ source: "Google News RSS", fetchedAt: Math.floor(Date.now() / 1000), items: [] });
      return;
    }
    const xml = await resp.text();
    const items = parseRssItems(xml, 18);
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=900");
    res.status(200).json({
      source: "Google News RSS",
      fetchedAt: Math.floor(Date.now() / 1000),
      items,
    });
  } catch {
    res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=300");
    res.status(200).json({ source: "Google News RSS", fetchedAt: Math.floor(Date.now() / 1000), items: [] });
  } finally {
    clearTimeout(timer);
  }
}
