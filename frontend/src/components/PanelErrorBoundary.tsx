import React from "react";

interface Props {
  title?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class PanelErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(err: Error): void {
    console.error(`Caveat Emptor panel error (${this.props.title ?? "panel"}):`, err);
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
    this.props.onRetry?.();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <section className="panel" role="alert">
        {this.props.title && <h2 className="panel-title">{this.props.title}</h2>}
        <p className="muted small" style={{ margin: "4px 0 12px" }}>
          This section couldn&apos;t load.
        </p>
        <button type="button" className="btn btn-ghost" onClick={this.handleRetry}>
          Try again
        </button>
      </section>
    );
  }
}
