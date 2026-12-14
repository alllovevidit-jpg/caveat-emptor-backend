import type { ReactNode } from "react";

export function PageShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`ui-shell ${className}`.trim()}>{children}</div>;
}

export function PageHeader({
  eyebrow,
  title,
  accent,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  accent?: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="ui-page-head">
      <div>
        {eyebrow && <span className="ui-eyebrow">{eyebrow}</span>}
        <h1 className="ui-page-title">
          {title}
          {accent ? (
            <>
              {" "}
              <em>{accent}</em>
            </>
          ) : null}
        </h1>
        {description && <p className="ui-page-desc">{description}</p>}
      </div>
      {actions && <div className="ui-page-actions">{actions}</div>}
    </header>
  );
}

export function SectionHeader({
  title,
  description,
  asOf,
  source,
  action,
}: {
  title: string;
  description?: string;
  asOf?: string;
  source?: string;
  action?: ReactNode;
}) {
  return (
    <div className="ui-sec-head">
      <div>
        <h2 className="ui-sec-title">{title}</h2>
        {description && <p className="ui-sec-desc">{description}</p>}
      </div>
      <div className="ui-sec-meta num">
        {asOf && <span>{asOf}</span>}
        {source && <span className="ui-badge">{source}</span>}
        {action}
      </div>
    </div>
  );
}

export function Card({
  variant = "flat",
  className = "",
  children,
  onClick,
  ariaLabel,
}: {
  variant?: "flat" | "raised" | "interactive";
  className?: string;
  children: ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  if (variant === "interactive" || onClick) {
    return (
      <button
        type="button"
        className={`ui-card ui-card-interactive ${className}`.trim()}
        onClick={onClick}
        aria-label={ariaLabel}
      >
        {children}
      </button>
    );
  }
  return (
    <div className={`ui-card ${variant === "raised" ? "ui-card-raised" : "ui-card-flat"} ${className}`.trim()}>
      {children}
    </div>
  );
}

export function Toolbar({ children, className = "", ariaLabel }: { children: ReactNode; className?: string; ariaLabel?: string }) {
  return (
    <div className={`ui-toolbar ${className}`.trim()} role="region" aria-label={ariaLabel}>
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "up" | "down" | "flat";
}) {
  return (
    <div className="ui-stat">
      <span className="ui-stat-lbl">{label}</span>
      <strong className={`ui-stat-val ${tone === "up" ? "txt-up" : tone === "down" ? "txt-down" : ""}`}>{value}</strong>
      {sub && <span className="muted small num">{sub}</span>}
    </div>
  );
}
