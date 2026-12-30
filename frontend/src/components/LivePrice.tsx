import { useTickFlash } from "../hooks/useTickFlash";
import { fmtINR } from "../lib/format";

/**
 * Reusable Alphave-style flashing live price readout.
 * Flashes emerald on uptick and crimson on downtick with rock-steady tabular digits.
 */
export function LivePrice({
  value,
  className = "",
  prefix = "",
}: {
  value: number | null | undefined;
  className?: string;
  prefix?: string;
}) {
  const flash = useTickFlash(value);
  if (value == null || !Number.isFinite(value) || value <= 0) {
    return <span className={`num muted ${className}`}>—</span>;
  }
  return (
    <span className={`ce-live-price num ${flash} ${className}`}>
      {prefix}
      {fmtINR(value)}
    </span>
  );
}
