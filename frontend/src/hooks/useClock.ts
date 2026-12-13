import { useSyncExternalStore } from "react";

let currentNow = Date.now();
const listeners = new Set<() => void>();
let timer: number | null = null;

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (timer === null && typeof window !== "undefined") {
    currentNow = Date.now();
    timer = window.setInterval(() => {
      currentNow = Date.now();
      for (const listener of listeners) listener();
    }, 5000);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer !== null && typeof window !== "undefined") {
      window.clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot(): number {
  return currentNow;
}

/**
 * Isolated external 5s clock store so leaf components (FeedPill, Drawer,
 * SystemHealthView) stay up to date without re-rendering App or Screener lists.
 */
export function useClock(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
