import NumberFlow from "@number-flow/react";
import { useTickFlash } from "../hooks/useTickFlash";
import { fmtDirPct, fmtINR } from "../lib/format";

const INR_FORMAT = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
} as const;

const PCT_FORMAT = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "always",
} as const;

const TIMING = {
  transformTiming: { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  spinTiming: { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  opacityTiming: { duration: 240, easing: "ease-out" },
} as const;

/**
 * Institutional minimal live price display inspired by barvian/number-flow.
 * - Uses NumberFlow rolling digits on hero/card/tape prices (`roll={true}`).
 * - Uses lightweight compositor-only directional tint flash on every uptick/downtick.
 * - Rock-steady tabular-nums prevent horizontal jitter during rapid live updates.
 */
export function LivePrice({
  value,
  className = "",
  prefix = "",
  roll = false,
}: {
  value: number | null | undefined;
  className?: string;
  prefix?: string;
  roll?: boolean;
}) {
  const flash = useTickFlash(value);
  if (value == null || !Number.isFinite(value) || value <= 0) {
    return <span className={`num muted ${className}`}>—</span>;
  }
  return (
    <span className={`ce-live-price num ${flash} ${className}`}>
      {roll ? (
        <NumberFlow
          value={value}
          locales="en-IN"
          prefix={prefix}
          format={INR_FORMAT}
          trend={0}
          willChange={false}
          respectMotionPreference={false}
          {...TIMING}
        />
      ) : (
        <>
          {prefix}
          {fmtINR(value)}
        </>
      )}
    </span>
  );
}

/**
 * Synchronized live directional percentage display (+1.24% / −0.83%).
 */
export function LivePct({
  value,
  className = "",
  roll = false,
}: {
  value: number | null | undefined;
  className?: string;
  roll?: boolean;
}) {
  const flash = useTickFlash(value);
  if (value == null || !Number.isFinite(value)) {
    return <span className={`num muted ${className}`}>—</span>;
  }
  return (
    <span className={`ce-live-price num ${flash} ${className}`}>
      {roll ? (
        <NumberFlow
          value={value}
          locales="en-US"
          suffix="%"
          format={PCT_FORMAT}
          trend={0}
          willChange={false}
          respectMotionPreference={false}
          {...TIMING}
        />
      ) : (
        fmtDirPct(value)
      )}
    </span>
  );
}
