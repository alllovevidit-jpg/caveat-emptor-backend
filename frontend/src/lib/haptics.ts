/**
 * Cross-platform subtle haptic feedback for mobile web / PWAs.
 * - Android / Chrome: navigator.vibrate()
 * - iOS 18+ Safari: silent hidden <input type="checkbox" switch /> toggle trick
 * - Safely no-ops on desktop or when prefers-reduced-motion is enabled.
 */

type HapticStyle = "light" | "select" | "medium";

let iosSwitchInput: HTMLInputElement | null = null;
let iosSwitchLabel: HTMLLabelElement | null = null;

function ensureIosSwitch() {
  if (iosSwitchInput || typeof document === "undefined") return;
  try {
    const id = "ce-haptic-switch";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    input.style.cssText =
      "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;";

    const label = document.createElement("label");
    label.htmlFor = id;
    label.setAttribute("aria-hidden", "true");
    label.style.cssText =
      "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;";

    document.body.appendChild(input);
    document.body.appendChild(label);
    iosSwitchInput = input;
    iosSwitchLabel = label;
  } catch {
    // ignore DOM errors
  }
}

export function triggerHaptic(style: HapticStyle = "light"): void {
  if (typeof window === "undefined") return;
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      const ms = style === "medium" ? 16 : style === "select" ? 8 : 6;
      navigator.vibrate(ms);
      return;
    }
    // iOS 18+ Safari native switch haptic fallback
    const ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/i.test(ua)) {
      ensureIosSwitch();
      iosSwitchLabel?.click();
    }
  } catch {
    // silent fail — haptics are strictly progressive enhancement
  }
}
