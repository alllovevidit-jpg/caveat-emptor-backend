import { useEffect, useRef, useState } from "react";
import { TileGlyph } from "../landing/TileGlyph";
import type { Glyph } from "../landing/tileData";
import { BUILD_TIMELINE, FOUNDERS } from "../landing/founders";
import { FOUNDERS_LINE } from "../lib/easter";
import { OwnerCrest } from "./BrandPrimitives";
import { triggerHaptic } from "../lib/haptics";
import "./easter-layer.css";

const GLYPHS: Glyph[] = ["up", "mix", "down", "gauge", "cross", "range", "ring", "hist", "stamp", "check"];
interface Drop {
  id: number;
  left: number;
  delay: number;
  dur: number;
  size: number;
  glyph: Glyph;
  spin: number;
}

type BlueprintTab = "story" | "notes" | "triggers";

const TRIGGERS = [
  { key: "V+V Seal", desc: "Tap the golden V+V badge between both founder cards on the Team section." },
  { key: "Crest 5/5", desc: "Click either VP or VT portrait crest through all 5 behind-the-scenes prompts." },
  { key: "5× Brand Mark", desc: "Click the Caveat Emptor logo five times quickly from anywhere on the site." },
  { key: "Konami / caveat()", desc: "Type ↑ ↑ ↓ ↓ ← → ← → B A, or run caveat() inside the browser DevTools console." },
];

/**
 * Listens for `cx:founder-mode` and opens the Founders' Edition Blueprint Overlay
 * with celebratory tile rain, build story chapters, personal founder notes, and triggers.
 */
export function EasterLayer() {
  const [drops, setDrops] = useState<Drop[]>([]);
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("V+V Seal");
  const [tab, setTab] = useState<BlueprintTab>("story");
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const dismiss = () => {
    setOpen(false);
    setDrops([]);
    const prev = lastFocusRef.current;
    lastFocusRef.current = null;
    if (prev && typeof prev.focus === "function") {
      window.setTimeout(() => prev.focus(), 0);
    }
  };

  useEffect(() => {
    let t1 = 0;
    const onFounder = (e: Event) => {
      const detail = (e as CustomEvent<{ source?: string }>).detail;
      const src = detail?.source || "V+V Seal";
      if (document.activeElement instanceof HTMLElement) {
        lastFocusRef.current = document.activeElement;
      }
      setSource(src);
      setTab("story");
      setOpen(true);
      triggerHaptic("medium");

      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (!reduce) {
        const seed = Date.now();
        setDrops(
          Array.from({ length: 24 }, (_, i) => ({
            id: seed + i,
            left: 2 + ((i * 37) % 96),
            delay: (i % 8) * 0.14,
            dur: 2.4 + ((i * 7) % 10) / 5,
            size: 40 + ((i * 13) % 30),
            glyph: GLYPHS[i % GLYPHS.length],
            spin: (i % 2 ? 1 : -1) * (10 + (i % 5) * 6),
          }))
        );
        window.clearTimeout(t1);
        t1 = window.setTimeout(() => setDrops([]), 6200);
      }
      window.setTimeout(() => closeBtnRef.current?.focus(), 40);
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
    };
  }, []);

  if (!drops.length && !open) return null;

  return (
    <div className="cx-easter" aria-live="polite">
      {drops.map((d) => (
        <span
          key={d.id}
          className="cx-rain"
          style={{
            left: `${d.left}%`,
            width: d.size,
            height: d.size * 1.05,
            animationDelay: `${d.delay}s`,
            animationDuration: `${d.dur}s`,
            ["--spin" as string]: `${d.spin}deg`,
          }}
        >
          <TileGlyph kind={d.glyph} />
        </span>
      ))}

      {open && (
        <div
          className="ce-bp-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ce-bp-title"
          onClick={dismiss}
        >
          <div className="ce-bp-card" onClick={(e) => e.stopPropagation()}>
            <div className="ce-bp-beam" aria-hidden="true" />

            <header className="ce-bp-head">
              <div className="ce-bp-head-left">
                <div className="ce-bp-crests" aria-hidden="true">
                  <OwnerCrest initials="VP" variant="primary" />
                  <OwnerCrest initials="VT" variant="secondary" />
                </div>
                <div>
                  <span className="ce-bp-kicker">Founders&apos; Edition · Unlocked</span>
                  <h2 id="ce-bp-title" className="ce-bp-title">
                    {FOUNDERS_LINE}
                  </h2>
                </div>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                className="ce-bp-close"
                onClick={dismiss}
                aria-label="Close Founders' Blueprint"
              >
                ✕
              </button>
            </header>

            <div className="ce-bp-meta">
              <span className="ce-bp-source">Unlocked via: <strong>{source}</strong></span>
              <span className="ce-bp-motto">Every quote. Its source. Its time.</span>
            </div>

            <div className="ce-bp-tabs" role="tablist" aria-label="Blueprint sections">
              <span
                className="ce-bp-thumb"
                style={{
                  transform: `translateX(${tab === "story" ? 0 : tab === "notes" ? 100 : 200}%)`,
                }}
                aria-hidden="true"
              />
              {([
                ["story", "Build Story"],
                ["notes", "Founder Notes"],
                ["triggers", "Hidden Triggers"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={`ce-bp-tab ${tab === key ? "is-active" : ""}`}
                  onClick={() => {
                    triggerHaptic("select");
                    setTab(key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="ce-bp-body">
              {tab === "story" && (
                <ol className="ce-bp-timeline">
                  {BUILD_TIMELINE.map((c) => (
                    <li key={c.step} className="ce-bp-chapter">
                      <span className="ce-bp-step">{c.step}</span>
                      <div>
                        <div className="ce-bp-chapter-head">
                          <b>{c.title}</b>
                          <small>{c.owner}</small>
                        </div>
                        <p>{c.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}

              {tab === "notes" && (
                <div className="ce-bp-notes">
                  {FOUNDERS.map((f) => (
                    <blockquote key={f.key} className={`ce-bp-quote ce-bp-quote--${f.accent}`}>
                      <p>&ldquo;{f.easterQuote}&rdquo;</p>
                      <footer>
                        <strong>{f.name}</strong>
                        <span>{f.pill} · {f.handle}</span>
                      </footer>
                    </blockquote>
                  ))}
                </div>
              )}

              {tab === "triggers" && (
                <div className="ce-bp-triggers">
                  {TRIGGERS.map((t) => (
                    <div key={t.key} className="ce-bp-trigger-row">
                      <code>{t.key}</code>
                      <span>{t.desc}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <footer className="ce-bp-foot">
              <span>Zero trackers · Zero storage · Crafted independently in India</span>
              <button type="button" className="ce-bp-done" onClick={dismiss}>
                Back to the desk
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
