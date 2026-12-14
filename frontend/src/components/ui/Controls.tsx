import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export type UIButtonVariant = "primary" | "secondary" | "ghost" | "tonal" | "danger" | "icon" | "glass";
export type UIButtonSize = "sm" | "md" | "lg";

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: UIButtonVariant;
  size?: UIButtonSize;
  children: ReactNode;
}) {
  const sizeCls = size === "sm" ? "ui-btn-sm" : size === "lg" ? "ui-btn-lg" : "";
  return (
    <button type="button" className={`ui-btn ui-btn-${variant} ${sizeCls} ${className}`.trim()} {...rest}>
      {children}
    </button>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ value: T; label: string; disabled?: boolean; title?: string }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="ui-seg" role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className="ui-seg-btn"
          aria-pressed={value === opt.value}
          disabled={opt.disabled}
          title={opt.title}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: Array<{ id: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="ui-tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          className="ui-tab"
          onClick={() => onChange(it.id)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Select({
  label,
  children,
  className = "",
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; children: ReactNode }) {
  return (
    <label className={`ui-field ${className}`.trim()}>
      {label && <span className="ui-field-lbl">{label}</span>}
      <select className="ui-select" {...rest}>
        {children}
      </select>
    </label>
  );
}

export function Input({
  label,
  className = "",
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className={`ui-field ${className}`.trim()}>
      {label && <span className="ui-field-lbl">{label}</span>}
      <input className="ui-input" {...rest} />
    </label>
  );
}

export function NumberInput({
  label,
  unit,
  className = "",
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label?: string; unit?: string }) {
  return (
    <label className={`ui-field ${className}`.trim()}>
      {label && <span className="ui-field-lbl">{label}</span>}
      <input type="number" className="ui-input num" {...rest} />
      {unit && <span className="ui-field-lbl">{unit}</span>}
    </label>
  );
}

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`ui-btn ui-btn-sm ${checked ? "ui-btn-tonal" : "ui-btn-ghost"}`}
      onClick={() => onChange(!checked)}
    >
      {label}
    </button>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="ui-field" style={{ cursor: "pointer" }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
