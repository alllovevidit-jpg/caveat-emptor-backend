import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TileGlyph } from "./TileGlyph";
import { FOUNDERS, LEDGER, type Founder } from "./founders";
import { triggerFounderMode } from "../lib/easter";
import "./founders.css";

gsap.registerPlugin(ScrollTrigger);

const RADII = [96, 96, 96];
const ANGLES = [-90, 30, 150];

function Words({ text }: { text: string }) {
  return text.split(" ").map((w, i) => (
    <Fragment key={i}>
      <span className="fs-mask"><span className="fs-mask-in">{w}</span></span>{" "}
    </Fragment>
  ));
}

function FounderCard({ f, index }: { f: Founder; index: number }) {
  const [ask, setAsk] = useState(0);
  const [burst, setBurst] = useState(false);
  const timer = useRef(0);

  const onPortrait = () => {
    setAsk((a) => (a + 1) % f.asks.length);
    setBurst(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBurst(false), 1100);
  };

  return (
    <div className="fs-card-wrap" data-i={index}>
      <article className="fs-card" aria-label={f.name}>
        <div className="fs-card-top fs-reveal">
          <span className="fs-chapter">{f.chapter}</span>
          <span className="fs-pill">{f.pill}</span>
        </div>

        <button type="button" className={`fs-portrait fs-reveal ${burst ? "is-burst" : ""}`} onClick={onPortrait} aria-label={`${f.name}. Press to send the orbit spinning.`}>
          <span className="fs-aura" aria-hidden="true" />
          <span className="fs-disc" aria-hidden="true"><span className="fs-mono">{f.initials}</span></span>
          <span className="fs-orbit" aria-hidden="true">
            {f.orbit.map((g, i) => (
              <span className="fs-orb" key={g} style={{ "--a": `${ANGLES[i]}deg`, "--r": `${RADII[i]}px` } as CSSProperties}>
                <span className="fs-orb-a"><span className="fs-orb-b"><span className="fs-orb-tile"><TileGlyph kind={g} /></span></span></span>
              </span>
            ))}
          </span>
        </button>

        <div className="fs-id fs-reveal">
          <h3 className="fs-name">{f.name}</h3>
          <p className="fs-role">{f.role}</p>
          <svg className="fs-sign" viewBox="0 0 180 50" aria-hidden="true">
            <path className="fs-sign-path" d={f.signature} pathLength={1} />
          </svg>
        </div>

        <p className="fs-bio fs-reveal">{f.bio}</p>

        <ol className="fs-own">
          {f.ownership.map((o, i) => (
            <li key={o.title} className="fs-reveal">
              <span className="fs-num">{["I", "II", "III"][i]}</span>
              <span><b>{o.title}</b><small>{o.body}</small></span>
            </li>
          ))}
        </ol>

        <div className="fs-tags fs-reveal" aria-label={`${f.name} areas`}>
          {f.tags.map((t) => <span key={t}>{t}</span>)}
        </div>

        <p className="fs-ask fs-reveal" aria-live="polite">Ask {f.first} about <em key={ask}>{f.asks[ask]}</em></p>

        <div className="fs-links fs-reveal">
          {f.links.map((l, i) => (
            <a key={l.label} className={`fs-btn ${i === 0 ? "fs-btn-primary" : "fs-btn-ghost"}`} href={l.href} {...(l.kind === "ext" ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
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

      gsap.from(q(".fs-eyebrow, .fs-lede"), { y: 26, autoAlpha: 0, stagger: 0.12, duration: 0.9, ease: "power3.out", scrollTrigger: st(".fs-head", "top 82%") });
      gsap.from(q(".fs-title .fs-mask-in"), { yPercent: 118, duration: 1.15, stagger: 0.1, ease: "power4.out", scrollTrigger: st(".fs-title", "top 84%") });
      gsap.from(q(".fs-ledger > div"), { y: 34, autoAlpha: 0, stagger: 0.08, duration: 0.9, ease: "power3.out", scrollTrigger: st(".fs-ledger", "top 90%") });

      // the thread between the two cards draws itself as you arrive
      gsap.fromTo(q(".fs-thread-draw"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: "none", scrollTrigger: st(".fs-stage", "top 82%", { end: "top 30%", scrub: true }) });
      gsap.from(q(".fs-badge"), { scale: 0, rotate: -40, autoAlpha: 0, duration: 0.9, ease: "back.out(2.2)", scrollTrigger: st(".fs-stage", "top 58%") });

      q(".fs-card-wrap").forEach((wrap, i) => {
        gsap.fromTo(wrap, { x: i ? 120 : -120, y: 70, rotateY: i ? -18 : 18, autoAlpha: 0 }, {
          x: 0, y: 0, rotateY: 0, autoAlpha: 1, ease: "power2.out",
          scrollTrigger: st(wrap, "top 94%", { end: "top 50%", scrub: 0.8 }),
        });
        gsap.from(wrap.querySelectorAll(".fs-reveal"), { y: 28, autoAlpha: 0, stagger: 0.08, duration: 0.85, ease: "power3.out", scrollTrigger: st(wrap, "top 66%") });
        const path = wrap.querySelector(".fs-sign-path");
        if (path) gsap.fromTo(path, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2, ease: "power2.inOut", scrollTrigger: st(wrap, "top 60%") });
        gsap.to(wrap.querySelector(".fs-aura"), { rotate: i ? -60 : 60, ease: "none", scrollTrigger: st(wrap, "top bottom", { end: "bottom top", scrub: true }) });
      });

      // the stagger between the cards: one drifts slower than the other
      gsap.to(q(".fs-card-wrap")[1], { y: -42, ease: "none", scrollTrigger: st(".fs-stage", "top bottom", { end: "bottom top", scrub: 0.6 }) });
      gsap.to(q(".fs-ghost-a"), { yPercent: -22, ease: "none", scrollTrigger: st(el, "top bottom", { end: "bottom top", scrub: true }) });
      gsap.to(q(".fs-ghost-b"), { yPercent: 26, ease: "none", scrollTrigger: st(el, "top bottom", { end: "bottom top", scrub: true }) });

      gsap.from(q(".fs-note-line"), { yPercent: 115, duration: 1.1, stagger: 0.12, ease: "power4.out", scrollTrigger: st(".fs-note", "top 82%") });
      gsap.fromTo(q(".fs-note .fs-sign-path"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2.2, ease: "power2.inOut", scrollTrigger: st(".fs-note", "top 70%") });
    }, el);

    // pointer: tilt + spotlight on each card (fine pointers only)
    if (window.matchMedia("(pointer: fine)").matches) {
      el.querySelectorAll<HTMLElement>(".fs-card").forEach((card) => {
        const rx = gsap.quickTo(card, "rotationX", { duration: 0.6, ease: "power3" });
        const ry = gsap.quickTo(card, "rotationY", { duration: 0.6, ease: "power3" });
        const move = (e: PointerEvent) => {
          const r = card.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height;
          ry((px - 0.5) * 9);
          rx(-(py - 0.5) * 7);
          card.style.setProperty("--mx", `${px * 100}%`);
          card.style.setProperty("--my", `${py * 100}%`);
        };
        const leave = () => { rx(0); ry(0); };
        card.addEventListener("pointermove", move);
        card.addEventListener("pointerleave", leave);
        cleanups.push(() => { card.removeEventListener("pointermove", move); card.removeEventListener("pointerleave", leave); });
      });
    }
    return () => { cleanups.forEach((c) => c()); ctx.revert(); };
  }, []);

  return (
    <section ref={root} className={`fs ${bleed ? "fs-bleed" : ""}`} id="founders" aria-labelledby="fs-title">
      <div className="fs-bg" aria-hidden="true">
        <i className="fs-aurora" />
        <span className="fs-ghost fs-ghost-a">V</span>
        <span className="fs-ghost fs-ghost-b">V</span>
      </div>

      <header className="fs-head">
        <span className="fs-eyebrow">{chapter ? `${chapter} · ` : ""}The founders</span>
        <h2 id="fs-title" className="fs-title">
          <span className="fs-line"><Words text="Two minds." /></span>
          <span className="fs-line fs-serif"><Words text="One desk." /></span>
        </h2>
        <p className="fs-lede">An independent team of two, responsible for the data engine, the research interface and the product direction behind Caveat Emptor.</p>
      </header>

      <div className="fs-ledger" aria-label="Core engineering stack">
        {LEDGER.map(([k, v]) => (<div key={k}><span>{k}</span><strong>{v}</strong></div>))}
      </div>

      <div className="fs-stage">
        <svg className="fs-thread" viewBox="0 0 1000 130" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="fs-tg" x1="0" x2="1">
              <stop offset="0" stopColor="#2dd4ff" />
              <stop offset="0.5" stopColor="#7c5cff" />
              <stop offset="1" stopColor="#3ddc97" />
            </linearGradient>
          </defs>
          <path className="fs-thread-base" d="M 250 130 C 250 -24, 750 -24, 750 130" />
          <path className="fs-thread-draw" d="M 250 130 C 250 -24, 750 -24, 750 130" pathLength={1} />
        </svg>
        <button type="button" className="fs-badge" onClick={triggerFounderMode} title="Two founders, one desk. You found us." aria-label="Founder mode: two founders, one desk">
          V<i>+</i>V
        </button>
        {FOUNDERS.map((f, i) => (<FounderCard key={f.key} f={f} index={i} />))}
      </div>

      <aside className="fs-note" aria-label="Note from the founders">
        <p className="fs-note-text">
          <span className="fs-note-mask"><span className="fs-note-line">Crafted with conviction,</span></span>{" "}
          <span className="fs-note-mask"><span className="fs-note-line fs-serif">precision and care.</span></span>
        </p>
        <p className="fs-note-by">By the founders of Caveat Emptor, <strong>Vidit Pandey</strong> &amp; <strong>Vedant Shekhar Tripathi</strong>.</p>
        <svg className="fs-sign fs-sign-lg" viewBox="0 0 180 50" aria-hidden="true">
          <path className="fs-sign-path" d={FOUNDERS[0].signature} pathLength={1} />
        </svg>
      </aside>
    </section>
  );
}
