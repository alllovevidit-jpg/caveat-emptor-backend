import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TileGlyph } from "./TileGlyph";
import { BUILD_MATRIX, FOUNDERS, LEDGER, type Founder } from "./founders";
import { triggerFounderMode } from "../lib/easter";
import { triggerHaptic } from "../lib/haptics";
import "./founders.css";

gsap.registerPlugin(ScrollTrigger);

const RADII = [78, 78, 78];
const ANGLES = [-90, 30, 150];

type MatrixFilter = "all" | "vidit" | "vedant";
type CardTab = "pillars" | "shipped";

function Words({ text }: { text: string }) {
  return text.split(" ").map((w, i) => (
    <Fragment key={i}>
      <span className="fs-mask">
        <span className="fs-mask-in">{w}</span>
      </span>{" "}
    </Fragment>
  ));
}

function MailIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="3" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

function ExtIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

/**
 * Updates CSS spotlight variables cleanly with zero layout thrash and zero 3D tilt,
 * keeping text razor-sharp and every nested button 100% responsive to clicks.
 */
function attachSpotlight(el: HTMLElement | null) {
  if (!el) return () => {};
  let raf = 0;
  let px = 0;
  let py = 0;

  const commit = () => {
    raf = 0;
    el.style.setProperty("--mx", `${px}px`);
    el.style.setProperty("--my", `${py}px`);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    px = e.clientX - rect.left;
    py = e.clientY - rect.top;
    if (!raf) raf = window.requestAnimationFrame(commit);
  };

  el.addEventListener("pointermove", onMove, { passive: true });
  return () => {
    el.removeEventListener("pointermove", onMove);
    if (raf) window.cancelAnimationFrame(raf);
  };
}

function FounderCard({ f, index }: { f: Founder; index: number }) {
  const [ask, setAsk] = useState(0);
  const [explored, setExplored] = useState<number[]>([0]);
  const [burst, setBurst] = useState(false);
  const [tab, setTab] = useState<CardTab>("pillars");
  const cardRef = useRef<HTMLElement>(null);
  const timer = useRef(0);

  const allExplored = explored.length >= f.asks.length;

  const onCardPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  const onPortrait = () => {
    const next = (ask + 1) % f.asks.length;
    setAsk(next);
    setBurst(true);
    triggerHaptic(explored.includes(next) ? "light" : "medium");

    setExplored((prev) => {
      if (prev.includes(next)) return prev;
      const updated = [...prev, next];
      if (updated.length === f.asks.length) {
        window.setTimeout(() => {
          triggerFounderMode(`${f.first}'s Crest (${updated.length}/${f.asks.length})`);
        }, 260);
      }
      return updated;
    });

    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBurst(false), 760);
  };

  const onTab = (next: CardTab) => {
    if (next === tab) return;
    triggerHaptic("select");
    setTab(next);
  };

  return (
    <div className="fs-card-wrap" data-i={index}>
      <article
        ref={cardRef}
        className={`fs-card fs-card--${f.accent}`}
        aria-label={f.name}
        onPointerMove={onCardPointerMove}
      >
        {/* Decorative pointer-events-none lighting layers */}
        <span className="fs-card-spot" aria-hidden="true" />
        <span className="fs-card-border" aria-hidden="true" />

        <div className="fs-card-inner">
          <div className="fs-card-top">
            <div className="fs-meta-group">
              <span className="fs-handle">{f.handle}</span>
              <span className="fs-chapter">{f.chapter}</span>
            </div>
            <span className={`fs-pill fs-pill--${f.accent}`}>{f.pill}</span>
          </div>

          <div className="fs-portrait-row">
            <button
              type="button"
              className={`fs-portrait ${burst ? "is-burst" : ""} ${allExplored ? "is-unlocked" : ""}`}
              onClick={onPortrait}
              aria-label={`${f.name}. Click to cycle behind-the-scenes prompts (${explored.length} of ${f.asks.length} discovered).`}
            >
              <span className="fs-aura" aria-hidden="true" />
              <span className="fs-ring-dashed" aria-hidden="true" />
              <span className="fs-disc" aria-hidden="true">
                <span className="fs-mono">{f.initials}</span>
              </span>
              <span className="fs-orbit" aria-hidden="true">
                {f.orbit.map((g, i) => (
                  <span
                    className="fs-orb"
                    key={g}
                    style={{ "--a": `${ANGLES[i]}deg`, "--r": `${RADII[i]}px` } as CSSProperties}
                  >
                    <span className="fs-orb-a">
                      <span className="fs-orb-b">
                        <span className="fs-orb-tile">
                          <TileGlyph kind={g} />
                        </span>
                      </span>
                    </span>
                  </span>
                ))}
              </span>
            </button>

            <div className="fs-id">
              <h3 className="fs-name">{f.name}</h3>
              <p className="fs-role">{f.role}</p>
              <div className="fs-sign-row">
                <svg className="fs-sign" viewBox="0 0 180 50" aria-hidden="true">
                  <path className="fs-sign-path" d={f.signature} pathLength={1} />
                </svg>
                <button
                  type="button"
                  className={`fs-crest-hint ${allExplored ? "is-done" : ""}`}
                  onClick={onPortrait}
                >
                  <span className="fs-crest-dot" aria-hidden="true" />
                  {allExplored ? "Archive unlocked" : `Tap crest · ${explored.length}/${f.asks.length}`}
                </button>
              </div>
            </div>
          </div>

          <p className="fs-bio">{f.bio}</p>

          {/* Sliding segmented control */}
          <div className="fs-seg" role="tablist" aria-label={`${f.first}'s contributions`}>
            <span
              className="fs-seg-thumb"
              style={{ transform: tab === "pillars" ? "translateX(0%)" : "translateX(100%)" }}
              aria-hidden="true"
            />
            <button
              type="button"
              role="tab"
              aria-selected={tab === "pillars"}
              className={`fs-seg-btn ${tab === "pillars" ? "is-active" : ""}`}
              onClick={() => onTab("pillars")}
            >
              Core Pillars
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "shipped"}
              className={`fs-seg-btn ${tab === "shipped" ? "is-active" : ""}`}
              onClick={() => onTab("shipped")}
            >
              Shipped Systems ({f.shipped.length})
            </button>
          </div>

          <div className="fs-panel-body">
            {tab === "pillars" ? (
              <ol className="fs-own" key="pillars">
                {f.ownership.map((o, i) => (
                  <li key={o.title}>
                    <span className="fs-num">{["01", "02", "03"][i]}</span>
                    <span>
                      <b>{o.title}</b>
                      <small>{o.body}</small>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="fs-shipped" key="shipped">
                {f.shipped.map((s) => (
                  <div className="fs-shipped-item" key={s.label}>
                    <div className="fs-shipped-head">
                      <b>{s.label}</b>
                      <span>{s.tag}</span>
                    </div>
                    <small>{s.detail}</small>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="fs-stack" aria-label={`${f.name} toolkit`}>
            {f.stack.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>

          <div className="fs-ask-box" aria-live="polite">
            <div className="fs-ask-top">
              <span className="fs-ask-kicker">Ask {f.first} about</span>
              <span className="fs-ask-idx">{String(ask + 1).padStart(2, "0")} / {String(f.asks.length).padStart(2, "0")}</span>
            </div>
            <em key={ask}>{f.asks[ask]}</em>
          </div>

          <div className="fs-links">
            {f.links.map((l, i) => (
              <a
                key={l.label}
                className={`fs-btn ${i === 0 ? "fs-btn-primary" : "fs-btn-ghost"}`}
                href={l.href}
                {...(l.kind === "ext" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                {l.kind === "mail" ? <MailIcon /> : <ExtIcon />}
                <span>{l.label}</span>
              </a>
            ))}
          </div>
        </div>
      </article>
    </div>
  );
}

/** The founders, engineered as a crisp, responsive Neo-Dark Bento showcase. */
export default function FoundersStage({ bleed = false, chapter = "" }: { bleed?: boolean; chapter?: string }) {
  const root = useRef<HTMLElement>(null);
  const [filter, setFilter] = useState<MatrixFilter>("all");

  const visibleMatrix =
    filter === "all"
      ? BUILD_MATRIX
      : BUILD_MATRIX.filter((item) => item.owner === filter || item.owner === "both");

  const filterIndex = filter === "all" ? 0 : filter === "vidit" ? 1 : 2;

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;

    const matrixCleanups: Array<() => void> = [];
    el.querySelectorAll<HTMLElement>(".fs-matrix-card").forEach((c) => {
      matrixCleanups.push(attachSpotlight(c));
    });

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.add("fs-static");
      return () => matrixCleanups.forEach((fn) => fn());
    }

    const q = gsap.utils.selector(el);
    const ctx = gsap.context(() => {
      const st = (trigger: Element | string, start: string, extra: object = {}) => ({ trigger, start, ...extra });

      gsap.from(q(".fs-eyebrow, .fs-lede"), {
        y: 22,
        autoAlpha: 0,
        stagger: 0.1,
        duration: 0.75,
        ease: "power3.out",
        clearProps: "transform",
        scrollTrigger: st(".fs-head", "top 86%"),
      });
      gsap.from(q(".fs-title .fs-mask-in"), {
        yPercent: 112,
        duration: 0.95,
        stagger: 0.08,
        ease: "power4.out",
        clearProps: "transform",
        scrollTrigger: st(".fs-title", "top 86%"),
      });
      gsap.from(q(".fs-ledger > div"), {
        y: 18,
        autoAlpha: 0,
        stagger: 0.05,
        duration: 0.65,
        ease: "power3.out",
        clearProps: "transform",
        scrollTrigger: st(".fs-ledger", "top 92%"),
      });
      gsap.from(q(".fs-bridge"), {
        y: 16,
        autoAlpha: 0,
        duration: 0.7,
        ease: "power3.out",
        clearProps: "transform",
        scrollTrigger: st(".fs-bridge", "top 90%"),
      });

      q(".fs-card-wrap").forEach((wrap, i) => {
        gsap.from(wrap, {
          y: 32,
          autoAlpha: 0,
          duration: 0.8,
          delay: i * 0.08,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: st(wrap, "top 90%"),
        });
        const path = wrap.querySelector(".fs-sign-path");
        if (path) {
          gsap.fromTo(
            path,
            { strokeDashoffset: 1 },
            { strokeDashoffset: 0, duration: 1.8, ease: "power2.inOut", scrollTrigger: st(wrap, "top 78%") }
          );
        }
      });

      gsap.from(q(".fs-note-line"), {
        yPercent: 110,
        duration: 0.9,
        stagger: 0.1,
        ease: "power4.out",
        clearProps: "transform",
        scrollTrigger: st(".fs-note", "top 88%"),
      });
      gsap.fromTo(
        q(".fs-note .fs-sign-path"),
        { strokeDashoffset: 1 },
        { strokeDashoffset: 0, duration: 2, ease: "power2.inOut", scrollTrigger: st(".fs-note", "top 80%") }
      );
    }, el);

    return () => {
      matrixCleanups.forEach((fn) => fn());
      ctx.revert();
    };
  }, [filter]);

  return (
    <section ref={root} className={`fs ${bleed ? "fs-bleed" : ""}`} id="founders" aria-labelledby="fs-title">
      <div className="fs-bg" aria-hidden="true">
        <div className="fs-grid-lines" />
        <i className="fs-ambient-glow" />
        <span className="fs-ghost fs-ghost-a">V</span>
        <span className="fs-ghost fs-ghost-b">V</span>
      </div>

      <header className="fs-head">
        <span className="fs-eyebrow">
          <span className="fs-eyebrow-dot" aria-hidden="true" />
          {chapter ? `${chapter} · ` : ""}Engineering &amp; Product Desk
        </span>
        <h2 id="fs-title" className="fs-title">
          <span className="fs-line">
            <Words text="Two minds." />
          </span>
          <span className="fs-line fs-serif">
            <Words text="One desk." />
          </span>
        </h2>
        <p className="fs-lede">
          An independent team of two building an honest, source-verified research workspace for India&apos;s NIFTY 500 — from async market pipelines to statutory cost-modelled backtests.
        </p>
      </header>

      <div className="fs-ledger" aria-label="Core engineering ledger">
        {LEDGER.map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>

      {/* Integrated architectural bridge replacing the floating sticker pill */}
      <div className="fs-bridge" aria-label="Founders' Blueprint archive trigger">
        <div className="fs-bridge-rail fs-bridge-rail--l" aria-hidden="true">
          <span className="fs-bridge-node fs-bridge-node--cyan" />
          <span className="fs-bridge-line" />
        </div>
        <button
          type="button"
          className="fs-blueprint-btn"
          onClick={() => {
            triggerHaptic("medium");
            triggerFounderMode("Founders' Archive");
          }}
          aria-label="Open Founders' Edition Blueprint archive"
        >
          <span className="fs-bp-emblem" aria-hidden="true">
            <span className="fs-bp-v">V</span>
            <span className="fs-bp-sep">/</span>
            <span className="fs-bp-v">V</span>
          </span>
          <span className="fs-bp-copy">
            <strong>Founders&apos; Archive</strong>
            <small>Build log · notes · triggers</small>
          </span>
          <span className="fs-bp-arrow" aria-hidden="true">
            <ArrowIcon />
          </span>
        </button>
        <div className="fs-bridge-rail fs-bridge-rail--r" aria-hidden="true">
          <span className="fs-bridge-line" />
          <span className="fs-bridge-node fs-bridge-node--emerald" />
        </div>
      </div>

      <div className="fs-stage">
        {FOUNDERS.map((f, i) => (
          <FounderCard key={f.key} f={f} index={i} />
        ))}
      </div>

      <div className="fs-matrix-shell" aria-label="Shipped systems contribution matrix">
        <div className="fs-matrix-head">
          <div>
            <span className="fs-matrix-kicker">Contribution Ledger · Verified in Repo</span>
            <h3 className="fs-matrix-title">What we actually shipped</h3>
          </div>
          <div className="fs-filter-seg" role="group" aria-label="Filter shipped systems by founder">
            <span
              className="fs-filter-thumb"
              style={{ transform: `translateX(${filterIndex * 100}%)` }}
              aria-hidden="true"
            />
            {([
              ["all", "All Systems"],
              ["vidit", "Vidit"],
              ["vedant", "Vedant"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`fs-filter-btn ${filter === key ? "is-active" : ""}`}
                onClick={() => {
                  triggerHaptic("select");
                  setFilter(key);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="fs-matrix-grid">
          {visibleMatrix.map((item) => (
            <div key={item.id} className={`fs-matrix-card fs-matrix-card--${item.owner}`}>
              <span className="fs-mcard-spot" aria-hidden="true" />
              <div className="fs-matrix-top">
                <span className="fs-matrix-area">{item.area}</span>
                <span className={`fs-matrix-owner fs-matrix-owner--${item.owner}`}>{item.ownerLabel}</span>
              </div>
              <h4>{item.title}</h4>
              <p>{item.detail}</p>
              <span className="fs-matrix-metric">{item.metric}</span>
            </div>
          ))}
        </div>
      </div>

      <aside className="fs-note" aria-label="Note from the founders">
        <p className="fs-note-text">
          <span className="fs-note-mask">
            <span className="fs-note-line">Built with conviction,</span>
          </span>{" "}
          <span className="fs-note-mask">
            <span className="fs-note-line fs-serif">receipts and craft.</span>
          </span>
        </p>
        <p className="fs-note-by">
          Engineered from scratch by <strong>Vidit Pandey</strong> &amp; <strong>Vedant Shekhar Tripathi</strong>.
          <br />
          <span className="fs-note-easter">
            Curious? Open <strong>Founders&apos; Archive</strong>, press both crests to 5/5, or run <code>caveat()</code> in DevTools.
          </span>
        </p>
        <svg className="fs-sign fs-sign-lg" viewBox="0 0 180 50" aria-hidden="true">
          <path className="fs-sign-path" d={FOUNDERS[0].signature} pathLength={1} />
        </svg>
      </aside>
    </section>
  );
}
