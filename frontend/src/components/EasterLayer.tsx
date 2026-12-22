import { useEffect, useState } from "react";
import { TileGlyph } from "../landing/TileGlyph";
import type { Glyph } from "../landing/tileData";
import { FOUNDERS_LINE } from "../lib/easter";
import { OwnerCrest } from "./BrandPrimitives";

const GLYPHS: Glyph[] = ["up", "mix", "down", "gauge", "cross", "range", "ring", "hist", "stamp", "check"];
interface Drop { id: number; left: number; delay: number; dur: number; size: number; glyph: Glyph; spin: number }

/** Listens for the founder-mode event and displays an interactive Founders' Edition seal & tile rain. */
export function EasterLayer() {
  const [drops, setDrops] = useState<Drop[]>([]);
  const [toast, setToast] = useState(false);

  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const dismiss = () => {
      setToast(false);
      setDrops([]);
    };
    const onFounder = () => {
      const seed = Date.now();
      setDrops(Array.from({ length: 28 }, (_, i) => ({
        id: seed + i,
        left: 2 + ((i * 37) % 96),
        delay: (i % 9) * 0.16,
        dur: 2.5 + ((i * 7) % 10) / 5,
        size: 44 + ((i * 13) % 34),
        glyph: GLYPHS[i % GLYPHS.length],
        spin: ((i % 2 ? 1 : -1) * (10 + (i % 5) * 6)),
      })));
      setToast(true);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      t1 = window.setTimeout(() => setDrops([]), 6500);
      t2 = window.setTimeout(() => setToast(false), 8500);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("cx:founder-mode", onFounder);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("cx:founder-mode", onFounder);
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (!drops.length && !toast) return null;
  return (
    <div className="cx-easter" aria-live="polite">
      {drops.map((d) => (
        <span
          key={d.id}
          className="cx-rain"
          style={{ left: `${d.left}%`, width: d.size, height: d.size * 1.05, animationDelay: `${d.delay}s`, animationDuration: `${d.dur}s`, ["--spin" as string]: `${d.spin}deg` }}
        >
          <TileGlyph kind={d.glyph} />
        </span>
      ))}
      {toast && (
        <div className="cx-toast cx-founder-card" role="status">
          <div className="cx-founder-crests" aria-hidden="true">
            <OwnerCrest initials="VP" variant="primary" />
            <OwnerCrest initials="VT" variant="secondary" />
          </div>
          <div className="cx-founder-copy">
            <span className="cx-founder-kicker">FOUNDERS&apos; EDITION · CAVEAT EMPTOR</span>
            <b>Built by {FOUNDERS_LINE}</b>
            <small>Every quote. Its source. Its time.</small>
          </div>
          <button
            type="button"
            className="cx-founder-close"
            onClick={() => {
              setToast(false);
              setDrops([]);
            }}
            aria-label="Dismiss founders seal"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
