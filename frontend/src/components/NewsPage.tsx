import { useClock } from "../hooks/useClock";
import { useMarketNews } from "../hooks/useMarketModules";
import { istTimestamp, timeAgo } from "../lib/format";
import { ExternalLink } from "./Button";
import { Badge, Card, EmptyState, PageHeader, PageShell } from "./ui";

export function NewsPage() {
  const nowMs = useClock();
  const { items, loading, unavailable, fetchedAt } = useMarketNews();

  return (
    <PageShell>
      <PageHeader
        eyebrow="MARKET HEADLINES"
        title="Indian Market"
        accent="News"
        description="Headlines from Google News. Caveat Emptor does not edit or endorse them."
        actions={
          fetchedAt > 0 ? <Badge>{`Google News RSS · ${istTimestamp(fetchedAt)} IST`}</Badge> : <Badge>Google News RSS</Badge>
        }
      />

      {loading ? (
        <Card variant="flat">
          <p className="muted small">Loading latest Indian market headlines…</p>
        </Card>
      ) : unavailable || items.length === 0 ? (
        <EmptyState
          title="Headlines unavailable in this environment"
          message="Google News RSS headlines load via the edge endpoint on the live Vercel deployment."
        />
      ) : (
        <div className="sd-news-grid">
          {items.map((item) => (
            <Card key={item.url} variant="flat" className="sd-news-card">
              <div className="sd-news-meta">
                <Badge>{item.source}</Badge>
                <span className="muted small num">{timeAgo(item.publishedAt, nowMs)}</span>
              </div>
              <ExternalLink href={item.url} className="sd-news-title">
                {item.title}
              </ExternalLink>
            </Card>
          ))}
        </div>
      )}
    </PageShell>
  );
}
