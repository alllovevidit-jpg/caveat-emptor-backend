import React from "react";

interface Props {
  title?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  isChunkError: boolean;
}

function looksLikeChunkError(err: Error | null | undefined): boolean {
  const msg = String(err?.message || err || "");
  return /ChunkLoadError|dynamically imported module|Importing a module script failed|Loading chunk/i.test(msg);
}

const RELOAD_KEY = "caveatemptor.chunk_reload_once";

export class PanelErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(err: Error): State {
    return { hasError: true, isChunkError: looksLikeChunkError(err) };
  }

  componentDidCatch(err: Error): void {
    console.error(`Caveat Emptor panel error (${this.props.title ?? "panel"}):`, err);
    // If a new deployment replaced a lazy JS chunk, auto-reload once to fetch the fresh bundle
    if (looksLikeChunkError(err) && typeof window !== "undefined") {
      try {
        if (!sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, "1");
          window.location.reload();
        }
      } catch {
        // Ignore storage errors and fall back to manual Retry button
      }
    }
  }

  private handleRetry = () => {
    if (this.state.isChunkError && typeof window !== "undefined") {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
    this.props.onRetry?.();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <section className="panel" role="alert">
        {this.props.title && <h2 className="panel-title">{this.props.title}</h2>}
        <p className="muted small" style={{ margin: "4px 0 12px" }}>
          {this.state.isChunkError
            ? "A newer version of Caveat Emptor was just deployed. Tap reload to open the updated view."
            : "This section couldn't load."}
        </p>
        <button type="button" className="btn btn-ghost" onClick={this.handleRetry}>
          {this.state.isChunkError ? "Reload page" : "Try again"}
        </button>
      </section>
    );
  }
}
