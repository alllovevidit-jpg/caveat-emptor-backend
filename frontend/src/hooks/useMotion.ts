import { useEffect, useRef, useState } from "react";
import type React from "react";

export function usePersistentState<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable */
    }
  }, [key, value]);
  return [value, setValue];
}

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Smoothly interpolates numeric KPI values using requestAnimationFrame.
 * Always settles on the exact real target value and respects reduced-motion.
 */
export function useAnimatedNumber(target: number, durationMs = 520): number {
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const startVal = prevRef.current;
    if (startVal === target || prefersReducedMotion() || !Number.isFinite(target)) {
      prevRef.current = target;
      const id = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(id);
    }

    let raf = 0;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = startVal + (target - startVal) * eased;
      setDisplay(val);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = target;
        setDisplay(target);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);

  return display;
}

/**
 * Attaches a single IntersectionObserver (threshold 0.01) to `.reveal` section containers,
 * adding `.is-visible` once and unobserving immediately so tall sections never stall hidden.
 */
export function useScrollReveal(): void {
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    if (targets.length === 0) return;
    const showAll = () => {
      for (const el of targets) el.classList.add("is-visible");
    };
    if (typeof IntersectionObserver === "undefined" || prefersReducedMotion()) {
      showAll();
      return;
    }

    const viewportH = window.innerHeight || 900;
    const remaining: HTMLElement[] = [];
    for (const el of targets) {
      if (el.getBoundingClientRect().top <= viewportH + 120) {
        el.classList.add("is-visible");
      } else {
        remaining.push(el);
      }
    }
    if (remaining.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: "120px 0px" }
    );
    for (const el of remaining) io.observe(el);
    const fallbackTimer = window.setTimeout(showAll, 900);
    return () => {
      window.clearTimeout(fallbackTimer);
      io.disconnect();
    };
  }, []);
}

const FOCUSABLE_SEL =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Moves focus into an open dialog, traps Tab navigation inside it, and restores
 * focus to the previously focused element on close.
 */
export function useDialogFocus(ref: React.RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const container = ref.current;
    if (!container) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusFirst = () => {
      const first = container.querySelector<HTMLElement>(FOCUSABLE_SEL);
      if (first) first.focus();
      else container.focus();
    };
    const raf = requestAnimationFrame(focusFirst);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SEL)).filter(
        (el) => el.offsetParent !== null
      );
      if (nodes.length === 0) {
        e.preventDefault();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
      if (prev && prev.isConnected) prev.focus();
    };
  }, [ref, active]);
}
