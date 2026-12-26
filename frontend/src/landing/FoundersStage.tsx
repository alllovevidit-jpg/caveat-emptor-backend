import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TileGlyph } from "./TileGlyph";
import { BUILD_MATRIX, FOUNDERS, LEDGER, type Founder } from "./founders";
import { triggerFounderMode } from "../lib/easter";
import { triggerHaptic } from "../lib/haptics";
import "./founders.css";

gsap.registerPlugin(ScrollTrigger);

const RADII = [94, 94, 94];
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

function FounderCard({ f, index }: { f: Founder; index: number }) {
  const [ask, setAsk] = useState(0);
  const [explored, setExplored] = useState<number[]>([0]);
  const [burst, setBurst] = useState(false);
  const [tab, setTab] = useState<CardTab>("pillars");
  const timer = useRef(0);

  const allExplored = explored.length >= f.asks.length;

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
        }, 280);
      }
      return updated;
    });

    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBurst(false), 1000);
  };

  const onTab = (next: CardTab) => {
    if (next === tab) return;
    triggerHaptic("select");
    setTab(next);
  };

  return (
    <div className="fs-card-wrap" data-i={index}>
      <article className={`fs-card fs-card--${f.accent}`} aria-label={f.name}>
        <div className="fs-card-beam" aria-hidden="true" />

        <div className="fs-card-top fs-reveal">
          <div className="fs-meta-group">
            <span className="fs-handle">{f.handle}</span>
            <span className="fs-chapter">{f.chapter}</span>
          </div>
          <span className={`fs-pill fs-pill--${f.accent}`}>{f.pill}</span>
        </div>

        <div className="fs-portrait-row fs-reveal">
          <button
            type="button"
            className={`fs-portrait ${burst ? "is-burst" : ""} ${allExplored ? "is-unlocked" : ""}`}
            onClick={onPortrait}
            aria-label={`${f.name}. Press to cycle behind-the-scenes prompts (${explored.length} of ${f.asks.length} discovered).`}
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
                title="Click crest to reveal all founder notes"
              >
                {allExplored ? "Blueprint unlocked" : `Tap crest · ${explored.length}/${f.asks.length}`}
              </button>
            </div>
          </div>
        </div>

        <p className="fs-bio fs-reveal">{f.bio}</p>

        <div className="fs-card-tabs fs-reveal" role="tablist" aria-label={`${f.first}'s contributions`}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pillars"}
            className={`fs-tab ${tab === "pillars" ? "is-active" : ""}`}
            onClick={() => onTab("pillars")}
          >
            Core Pillars
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "shipped"}
            className={`fs-tab ${tab === "shipped" ? "is-active" : ""}`}
            onClick={() => onTab("shipped")}
          >
            Shipped Systems ({f.shipped.length})
          </button>
        </div>

        {tab === "pillars" ? (
          <ol className="fs-own" key="pillars">
            {f.ownership.map((o, i) => (
              <li key={o.title}>
                <span className="fs-num">{["I", "II", "III"][i]}</span>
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

        <div className="fs-stack fs-reveal" aria-label={`${f.name} toolkit`}>
          {f.stack.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>

        <div className="fs-ask-box fs-reveal" aria-live="polite">
          <span className="fs-ask-kicker">Ask {f.first} about</span>
          <em key={ask}>{f.asks[ask]}</em>
        </div>

        <div className="fs-links fs-reveal">
          {f.links.map((l, i) => (
            <a
              key={l.label}
              className={`fs-btn ${i === 0 ? "fs-btn-primary" : "fs-btn-ghost"}`}
              href={l.href}
              {...(l.kind === "ext" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {l.label}
            </a>
          ))}
        </div>
      </article>
    </div>
  );
}

/** The founders, as a showpiece. `bleed` removes the rounded frame (used on the welcome page). */
export default function FoundersStage({ bleed = false, chapter = "" }: { bleed?: boolean; chapter?: string }) {
  const root = useRef<HTMLElement>(null);
  const [filter, setFilter] = useState<MatrixFilter>("all");

  const visibleMatrix =
    filter === "all"
      ? BUILD_MATRIX
      : BUILD_MATRIX.filter((item) => item.owner === filter || item.owner === "both");

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el?.classList.add("fs-static");
      return;
    }
    const q = gsap.utils.selector(el);
    const cleanups: Array<() => void> = [];
    const ctx = gsap.context(() => {
      const st = (trigger: Element | string, start: string, extra: object = {}) => ({ trigger, start, ...extra });

      gsap.from(q(".fs-eyebrow, .fs-lede"), {
        y: 26,
        autoAlpha: 0,
        stagger: 0.12,
        duration: 0.85,
        ease: "power3.out",
        scrollTrigger: st(".fs-head", "top 84%"),
      });
      gsap.from(q(".fs-title .fs-mask-in"), {
        yPercent: 118,
        duration: 1.05,
        stagger: 0.1,
        ease: "power4.out",
        scrollTrigger: st(".fs-title", "top 85%"),
      });
      gsap.from(q(".fs-ledger > div"), {
        y: 26,
        autoAlpha: 0,
        stagger: 0.06,
        duration: 0.75,
        ease: "power3.out",
        scrollTrigger: st(".fs-ledger", "top 90%"),
      });
      gsap.from(q(".fs-matrix-shell"), {
        y: 30,
        autoAlpha: 0,
        duration: 0.85,
        ease: "power3.out",
        scrollTrigger: st(".fs-matrix-shell", "top 88%"),
      });

      gsap.fromTo(
        q(".fs-thread-draw"),
        { strokeDashoffset: 1 },
        {
          strokeDashoffset: 0,
          ease: "none",
          scrollTrigger: st(".fs-stage", "top 82%", { end: "top 30%", scrub: true }),
        }
      );
      gsap.from(q(".fs-badge"), {
        scale: 0.6,
        autoAlpha: 0,
        duration: 0.8,
        ease: "back.out(1.9)",
        scrollTrigger: st(".fs-stage", "top 68%"),
      });

      q(".fs-card-wrap").forEach((wrap, i) => {
        gsap.fromTo(
          wrap,
          { x: i ? 64 : -64, y: 48, autoAlpha: 0 },
          {
            x: 0,
            y: 0,
            autoAlpha: 1,
            ease: "power2.out",
            scrollTrigger: st(wrap, "top 94%", { end: "top 58%", scrub: 0.6 }),
          }
        );
        const path = wrap.querySelector(".fs-sign-path");
        if (path) {
          gsap.fromTo(
            path,
            { strokeDashoffset: 1 },
            { strokeDashoffset: 0, duration: 1.9, ease: "power2.inOut", scrollTrigger: st(wrap, "top 65%") }
          );
        }
      });

      gsap.to(q(".fs-ghost-a"), {
        yPercent: -18,
        ease: "none",
        scrollTrigger: st(el, "top bottom", { end: "bottom top", scrub: true }),
      });
      gsap.to(q(".fs-ghost-b"), {
        yPercent: 20,
        ease: "none",
        scrollTrigger: st(el, "top bottom", { end: "bottom top", scrub: true }),
      });

      gsap.from(q(".fs-note-line"), {
        yPercent: 112,
        duration: 0.95,
        stagger: 0.1,
        ease: "power4.out",
        scrollTrigger: st(".fs-note", "top 85%"),
      });
      gsap.fromTo(
        q(".fs-note .fs-sign-path"),
        { strokeDashoffset: 1 },
        { strokeDashoffset: 0, duration: 2.1, ease: "power2.inOut", scrollTrigger: st(".fs-note", "top 75%") }
      );
    }, el);

    if (window.matchMedia("(pointer: fine)").matches) {
      el.querySelectorAll<HTMLElement>(".fs-card").forEach((card) => {
        const rx = gsap.quickTo(card, "rotationX", { duration: 0.55, ease: "power3" });
        const ry = gsap.quickTo(card, "rotationY", { duration: 0.55, ease: "power3" });
        const move = (e: PointerEvent) => {
          const r = card.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height;
          ry((px - 0.5) * 6.5);
          rx(-(py - 0.5) * 5.2);
          card.style.setProperty("--mx", `${px * 100}%`);
          card.style.setProperty("--my", `${py * 100}%`);
        };
        const leave = () => {
          rx(0);
          ry(0);
        };
        card.addEventListener("pointermove", move);
        card.addEventListener("pointerleave", leave);
        cleanups.push(() => {
          card.removeEventListener("pointermove", move);
          card.removeEventListener("pointerleave", leave);
        });
      });
    }
    return () => {
      cleanups.forEach((c) => c());
      ctx.revert();
    };
  }, []);

  return (
    <section ref={root} className={`fs ${bleed ? "fs-bleed" : ""}`} id="founders" aria-labelledby="fs-title">
      <div className="fs-bg" aria-hidden="true">
        <div className="fs-grid-lines" />
        <i className="fs-aurora" />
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

      <div className="fs-stage">
        <svg className="fs-thread" viewBox="0 0 1000 130" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="fs-tg" x1="0" x2="1">
              <stop offset="0" stopColor="#2dd4ff" />
              <stop offset="0.5" stopColor="#f4d06f" />
              <stop offset="1" stopColor="#3ddc97" />
            </linearGradient>
          </defs>
          <path className="fs-thread-base" d="M 250 130 C 250 -24, 750 -24, 750 130" />
          <path className="fs-thread-draw" d="M 250 130 C 250 -24, 750 -24, 750 130" pathLength={1} />
        </svg>
        <button
          type="button"
          className="fs-badge"
          onClick={() => {
            triggerHaptic("medium");
            triggerFounderMode("V+V Founders' Seal");
          }}
          title="Unlock the Founders' Edition blueprint"
          aria-label="Open Founders' Edition blueprint easter egg"
        >
          <span className="fs-badge-mono">V<i>+</i>V</span>
          <span className="fs-badge-sub">Blueprint</span>
        </button>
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
          <div className="fs-matrix-filters" role="group" aria-label="Filter shipped systems by founder">
            {([
              ["all", "All Systems"],
              ["vidit", "Vidit · Systems"],
              ["vedant", "Vedant · Quant & QA"],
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
            Curious? Tap the <strong>V+V</strong> seal, press both crests through 5/5, or run <code>caveat()</code> in DevTools.
          </span>
        </p>
        <svg className="fs-sign fs-sign-lg" viewBox="0 0 180 50" aria-hidden="true">
          <path className="fs-sign-path" d={FOUNDERS[0].signature} pathLength={1} />
        </svg>
      </aside>
    </section>
  );
}
