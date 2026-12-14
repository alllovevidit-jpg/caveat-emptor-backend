import type { ReactNode } from "react";
import { Sparkline as BaseSparkline } from "../StockCards";
import type { Direction } from "../../lib/format";

export function Badge({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`ui-badge ${className}`.trim()}>{children}</span>;
}

export function StatusPill({
  tone = "neutral",
  children,
}: {
  tone?: "up" | "down" | "warn" | "neutral";
  children: ReactNode;
}) {
  const cls =
    tone === "up" ? "ui-pill-up" : tone === "down" ? "ui-pill-down" : tone === "warn" ? "ui-pill-warn" : "";
  return <span className={`ui-pill ${cls}`.trim()}>{children}</span>;
}

export function Tooltip({ text, children }: { text: string; children: ReactNode }) {
  return <span title={text}>{children}</span>;
}

export function Popover({ open, className = "", children }: { open: boolean; className?: string; children: ReactNode }) {
  if (!open) return null;
  return <div className={`ui-card ui-card-raised ${className}`.trim()}>{children}</div>;
}

export function Sparkline({ hist, dir }: { hist?: [number, number][]; dir: Direction }) {
  return <BaseSparkline hist={hist} dir={dir} />;
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="ui-card ui-card-flat" role="status">
      <strong style={{ display: "block", marginBottom: 4 }}>{title}</strong>
      <p className="muted small" style={{ margin: "0 0 10px" }}>
        {message}
      </p>
      {action}
    </div>
  );
}

export function Skeleton({ width = 120, height = 16 }: { width?: number | string; height?: number }) {
  return <span className="shimmer" style={{ width, height }} aria-hidden="true" />;
}

export function ErrorCard({
  title = "Could not load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="ui-card ui-card-flat" role="alert">
      <strong className="txt-down" style={{ display: "block", marginBottom: 4 }}>
        ⊗ {title}
      </strong>
      <p className="muted small" style={{ margin: "0 0 10px" }}>
        {message}
      </p>
      {onRetry && (
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="ui-toast" role="status" aria-live="polite">
      {message}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  ariaLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={ariaLabel} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  ariaLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="scrim" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={ariaLabel} onClick={(e) => e.stopPropagation()}>
        {children}
      </aside>
    </div>
  );
}
