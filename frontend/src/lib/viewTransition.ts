/**
 * Progressive View Transitions API helper for smooth spatial route & state morphs.
 * Automatically falls back to instant synchronous execution on unsupported browsers
 * or when prefers-reduced-motion is enabled.
 */
export function runViewTransition(update: () => void): void {
  if (typeof document === "undefined") {
    update();
    return;
  }
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (!prefersReduced && typeof doc.startViewTransition === "function") {
    try {
      doc.startViewTransition(update);
      return;
    } catch {
      // fall through cleanly
    }
  }
  update();
}
