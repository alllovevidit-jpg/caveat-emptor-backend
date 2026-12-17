import { useEffect, useState } from "react";
import { TileGlyph } from "../landing/TileGlyph";
import type { Glyph } from "../landing/tileData";
import { FOUNDERS_LINE } from "../lib/easter";

const GLYPHS: Glyph[] = ["up", "mix", "down", "gauge", "cross", "range", "ring", "hist", "stamp", "check"];
interface Drop { id: number; left: number; delay: number; dur: number; size: number; glyph: Glyph; spin: number }

/** Listens for the founder-mode event and rains feature tiles for a few seconds. */
export function EasterLayer() {
  const [drops, setDrops] = useState<Drop[]>([]);
  const [toast, setToast] = useState(false);

  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const onFounder = () => {
      const seed = Date.now();
      setDrops(Array.from({ length: 26 }, (_, i) => ({
        id: seed + i,
        left: 2 + ((i * 37) % 96),
        delay: (i % 9) * 0.18,
        dur: 2.6 + ((i * 7) % 10) / 5,
        size: 46 + ((i * 13) % 36),
        glyph: GLYPHS[i % GLYPHS.length],
        spin: ((i % 2 ? 1 : -1) * (10 + (i % 5) * 6)),
      })));
      setToast(true);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      t1 = window.setTimeout(() => setDrops([]), 6200);
      t2 = window.setTimeout(() => setToast(false), 5200);
    };
    window.addEventListener("cx:founder-mode", onFounder);
    return () => {
      window.removeEventListener("cx:founder-mode", onFounder);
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
        <div className="cx-toast" role="status">
          <span className="cx-toast-mark">V<i>+</i>V</span>
          <span>
            <b>Founder mode</b>
            <small>Built by {FOUNDERS_LINE}.</small>
          </span>
        </div>
      )}
    </div>
  );
}
