import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Skydiver } from "./Skydiver";
import { TILES } from "./tileData";
import { TileGlyph } from "./TileGlyph";
import "./landing.css";

gsap.registerPlugin(ScrollTrigger);

const REPO_URL = "https://github.com/alllovevidit-jpg/caveat-emptor";
const INDEX_NAMES = ["Nifty 50", "Bank Nifty", "Sensex", "Fin Nifty", "Midcap Select", "Nifty IT", "India VIX"];
const INDEX_SHORT = ["N50", "BNF", "SNX", "FIN", "MID", "IT", "VIX"];

const STEPS = [
  { n: "01", title: "Read the breadth.", body: "See how many of the 500 are advancing, sector by sector, before you open a single chart." },
  { n: "02", title: "Check the signal.", body: "RSI, 20/50-day SMAs, ATR and more. Rule-based, with backtest evidence next to the call." },
  { n: "03", title: "Size the risk.", body: "Test position sizing on a paper portfolio that lives in your own browser." },
];

const CARDS = [
  { tag: "Breadth", title: "See the whole market at once.", to: "/heatmap", cta: "Open the heatmap", facts: [["Universe", "NIFTY 500"], ["Views", "Sectors, heatmap"], ["Index tiles", "7"]] },
  { tag: "Signals", title: "Rules you can read.", to: "/screener", cta: "Open the screener", facts: [["Style", "Rule-based"], ["Evidence", "Backtested"], ["Min. history", "20 candles"]] },
  { tag: "Provenance", title: "Every quote shows its source.", to: "/markets", cta: "Open markets", facts: [["Providers", "Fyers · NSE · Yahoo"], ["Clock", "IST timestamp"], ["Live stream", "Up to 200 symbols"]] },
  { tag: "Portfolio", title: "Practise with paper money.", to: "/portfolio", cta: "Open portfolio", facts: [["Stored", "In your browser"], ["Sizing", "Risk budget"], ["Money moved", "None"]] },
  { tag: "Movers", title: "Know what moved, and why.", to: "/top-movers", cta: "Open top movers", facts: [["Scope", "NIFTY 500"], ["Context", "Signal + source"], ["Cost", "Free"]] },
];

const FAQ = [
  { q: "Is the data real-time?", a: "Not guaranteed. The backend polls the NIFTY 500 through NSE during market hours, Yahoo Finance is a delayed fallback, and Fyers streaming (when configured) covers up to 200 instruments. Every quote shows its provider and IST timestamp so you can judge freshness yourself." },
  { q: "Does it cover every listed stock?", a: "No. Caveat Emptor covers the 500 NIFTY 500 constituents, including eligible special-series instruments such as REITs. It does not cover every security on NSE or BSE." },
  { q: "Why does a stock show a quote but no indicators?", a: "Technical indicators need at least 20 daily candles. A newly listed instrument can have a quote before it has enough history, and Caveat Emptor does not make up the missing analytics." },
  { q: "What do I see after the market closes?", a: "When quote providers do not return index quotes, the seven index tiles can show their latest Yahoo daily closes. That is a daily close, not an intraday quote." },
  { q: "Is this investment advice?", a: "No. Caveat Emptor is a research workspace. Signals are rule-based, and the portfolio is a paper portfolio stored in your browser. Please do your own research." },
];

/* ---------- deterministic scenery so the sky is identical on every load ---------- */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const rand = rng(11);
const STARS = Array.from({ length: 64 }, () => ({ l: rand() * 100, t: rand() * 100, s: 1 + rand() * 2, o: 0.25 + rand() * 0.55 }));
const STREAKS = Array.from({ length: 52 }, (_, i) => ({ l: 2 + rand() * 96, h: 18 + rand() * 30, o: 0.3 + rand() * 0.55, k: i / 52 }));
type Cloud = { kind: "idle" | "rush" | "bank"; l: number; t: number; w: number; h: number; o: number; k: number; end?: number };
const CLOUDS: Cloud[] = [
  { kind: "idle", l: -10, t: 62, w: 60, h: 30, o: 0.5, k: 0 },
  { kind: "idle", l: 55, t: 70, w: 62, h: 32, o: 0.45, k: 0 },
  { kind: "idle", l: 20, t: 14, w: 50, h: 22, o: 0.3, k: 0 },
  { kind: "idle", l: 70, t: 22, w: 44, h: 20, o: 0.28, k: 0 },
  ...Array.from({ length: 12 }, (_, i): Cloud => ({ kind: "rush", l: -15 + rand() * 90, t: 106 + rand() * 40, w: 55 + rand() * 45, h: 26 + rand() * 20, o: 0.55 + rand() * 0.35, k: i / 12 })),
  { kind: "bank", l: -15, t: 108, w: 135, h: 95, o: 0.95, k: 0, end: -12 },
  { kind: "bank", l: -20, t: 122, w: 140, h: 95, o: 0.95, k: 0, end: -2 },
  { kind: "bank", l: -10, t: 136, w: 130, h: 95, o: 0.98, k: 0, end: 8 },
];

function Split({ text }: { text: string }): ReactNode {
  return text.split(" ").map((w, i) => (
    <span className="ld-mask" key={i}>
      <span className="ld-mask-in">{w}</span>{" "}
    </span>
  ));
}
function Words({ text, accent = false }: { text: string; accent?: boolean }): ReactNode {
  return text.split(" ").map((w, i) => (
    <span className={`ld-w ${accent ? "ld-w-accent" : ""}`} key={i}>{w}{" "}</span>
  ));
}

function Logo() {
  return (
    <svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true">
      <defs>
        <linearGradient id="ld-l" x1="14" y1="48" x2="50" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2dd4ff" />
          <stop offset="1" stopColor="#3ddc97" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#0b1624" stroke="#a4c1dd" strokeOpacity=".25" strokeWidth="1.5" />
      <path d="M43 21 A15 15 0 1 0 43 43" fill="none" stroke="url(#ld-l)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="43" cy="21" r="4.2" fill="#3ddc97" />
    </svg>
  );
}

/* ---------- Illustrative phone screens ---------- */
function ScreenBreadth() {
  const rows: [string, number, boolean][] = [["Banks", 72, true], ["IT", 41, false], ["Auto", 64, true], ["FMCG", 33, false], ["Pharma", 58, true], ["Energy", 49, false]];
  return (
    <div className="ld-scr">
      <div className="ld-scr-h"><b>Breadth</b><i>NIFTY 500</i></div>
      <div className="ld-ring">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" className="ld-ring-bg" />
          <circle cx="50" cy="50" r="40" className="ld-ring-fg" pathLength="100" strokeDasharray="58 100" />
        </svg>
        <span>Advancing<strong>58%</strong></span>
      </div>
      {rows.map(([k, v, up]) => (
        <div className="ld-bar" key={k}>
          <em>{k}</em>
          <span><u className={up ? "up" : "dn"} style={{ width: `${v}%` }} /></span>
        </div>
      ))}
    </div>
  );
}
function ScreenSignal() {
  return (
    <div className="ld-scr">
      <div className="ld-scr-h"><b>Signal</b><i>Daily</i></div>
      <svg className="ld-spark" viewBox="0 0 200 80" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ld-sp" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2dd4ff" stopOpacity=".4" />
            <stop offset="1" stopColor="#2dd4ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 60 L20 54 L40 58 L60 40 L80 46 L100 30 L120 36 L140 22 L160 28 L180 12 L200 18 L200 80 L0 80Z" fill="url(#ld-sp)" />
        <path d="M0 60 L20 54 L40 58 L60 40 L80 46 L100 30 L120 36 L140 22 L160 28 L180 12 L200 18" fill="none" stroke="#2dd4ff" strokeWidth="2" />
      </svg>
      <div className="ld-chips"><span>RSI</span><span>SMA 20/50</span><span>ATR</span><span>MACD</span></div>
      <div className="ld-verdict"><small>Rule check</small><strong>Momentum building</strong></div>
      <div className="ld-verdict ld-muted"><small>Backtest evidence</small><strong>Shown beside the call</strong></div>
    </div>
  );
}
function ScreenRisk() {
  return (
    <div className="ld-scr">
      <div className="ld-scr-h"><b>Paper portfolio</b><i>Browser-local</i></div>
      <div className="ld-verdict"><small>Risk budget</small><strong>1% per idea</strong></div>
      <div className="ld-slider"><span style={{ width: "34%" }} /><b style={{ left: "34%" }} /></div>
      <div className="ld-kv"><span>Stop distance</span><strong>2 × ATR</strong></div>
      <div className="ld-kv"><span>Position size</span><strong>Calculated</strong></div>
      <div className="ld-kv"><span>Real money moved</span><strong>None</strong></div>
    </div>
  );
}
/** The hero phone: its rows light up as each floating tile lands in it. */
function ScreenDesk() {
  return (
    <div className="ld-scr ld-scr-desk">
      <div className="ld-scr-h"><b>Your desk</b><i className="ld-count">0/{TILES.length}</i></div>
      <div className="ld-meter"><u /></div>
      {TILES.map((t) => (
        <div className="ld-row" key={t.id}>
          <i aria-hidden="true">✓</i>
          <span>{t.row}</span>
        </div>
      ))}
    </div>
  );
}
function Phone({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`ld-phone ${className}`}>
      <div className="ld-notch" />
      <div className="ld-phone-in">{children}</div>
    </div>
  );
}

function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(0);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const q = gsap.utils.selector(el);
    const all = (sel: string) => q(sel) as HTMLElement[];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      el.classList.add("ld-reduce");
      return;
    }

    /* ---- Smooth scrolling, driven by GSAP's ticker so pins and scrubs stay in sync ---- */
    const lenis = new Lenis({ duration: 1.2, easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    let mm: gsap.MatchMedia | undefined;
    const ctx = gsap.context(() => {
      /* ---- Loader, then intro ---- */
      let seen = false;
      try { seen = sessionStorage.getItem("sd.welcome.seen") === "1"; } catch { /* storage blocked */ }
      const counter = { v: 0 };

      const intro = gsap.timeline({ paused: true });
      intro
        .from(all(".ld-tick-row"), { yPercent: 120, autoAlpha: 0, duration: 0.8, stagger: 0.08, ease: "power3.out" })
        .from(all(".ld-copy > *"), { y: 40, autoAlpha: 0, duration: 0.9, stagger: 0.09, ease: "power3.out" }, "-=0.5")
        .from(all(".ld-word span"), { yPercent: 70, autoAlpha: 0, duration: 1.3, ease: "power4.out" }, "-=0.9")
        .from(all(".ld-actor-pop"), { scale: 0.82, autoAlpha: 0, duration: 1.5, ease: "power3.out" }, "-=1.1")
        .from(all(".ld-tile-pop"), { scale: 0.2, autoAlpha: 0, rotate: -18, duration: 0.9, stagger: { each: 0.07, from: "center" }, ease: "back.out(1.6)" }, "-=1")
        .from(all(".ld-scroll-cue"), { autoAlpha: 0, y: 14, duration: 0.6 }, "-=0.3");

      lenis.stop();
      document.body.style.overflow = "hidden";
      const start = () => {
        document.body.style.overflow = "";
        lenis.start();
        ScrollTrigger.refresh();
      };
      if (seen) {
        gsap.set(all(".ld-load"), { display: "none" });
        start();
        intro.play();
      } else {
        gsap.timeline({
          onComplete: () => {
            try { sessionStorage.setItem("sd.welcome.seen", "1"); } catch { /* storage blocked */ }
            start();
          },
        })
          .to(counter, {
            v: 100,
            duration: 1.4,
            ease: "power2.inOut",
            onUpdate: () => {
              const n = all(".ld-load-n")[0];
              if (n) n.textContent = `${Math.round(counter.v)}%`;
            },
          })
          .to(all(".ld-load"), { yPercent: -100, duration: 0.9, ease: "power4.inOut" })
          .add(() => { intro.play(); }, "-=0.35");
      }

      /* ---- Header hides on scroll down, returns on scroll up ---- */
      const hdr = all(".ld-header")[0];
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: (self) => {
          gsap.to(hdr, { yPercent: self.direction === 1 && self.scroll() > 160 ? -110 : 0, duration: 0.35, ease: "power2.out", overwrite: true });
        },
      });

      /* ---- Idle life: tiles bob, the figure floats, limbs sway, clouds drift ---- */
      all(".ld-tile-in").forEach((t) => {
        gsap.to(t, { y: "random(-16,16)", x: "random(-7,7)", rotation: "random(-4,4)", duration: "random(2.4,4.2)", ease: "sine.inOut", yoyo: true, repeat: -1, delay: "random(0,2)" });
      });
      gsap.to(all(".ld-actor-in"), { y: -14, rotation: 1.4, duration: 3.2, ease: "sine.inOut", yoyo: true, repeat: -1 });
      gsap.to(all(".sk-sway-armL"), { rotation: 6, svgOrigin: "110 132", duration: 2.1, ease: "sine.inOut", yoyo: true, repeat: -1 });
      gsap.to(all(".sk-sway-armR"), { rotation: -6, svgOrigin: "190 132", duration: 2.4, ease: "sine.inOut", yoyo: true, repeat: -1 });
      gsap.to(all(".sk-sway-legL"), { rotation: 3, svgOrigin: "128 240", duration: 2.6, ease: "sine.inOut", yoyo: true, repeat: -1 });
      gsap.to(all(".sk-sway-legR"), { rotation: -3, svgOrigin: "172 240", duration: 2.9, ease: "sine.inOut", yoyo: true, repeat: -1 });
      all(".ld-cloud").forEach((c) => {
        gsap.to(c, { x: "random(-30,30)", duration: "random(7,12)", ease: "sine.inOut", yoyo: true, repeat: -1 });
      });
      gsap.to(all(".ld-star"), { opacity: "random(0.15,0.9)", duration: "random(1.2,3.2)", ease: "sine.inOut", yoyo: true, repeat: -1, stagger: { each: 0.05, from: "random" } });

      /* ---- Ticker rows: opposite directions, faster while scrolling ---- */
      const tweens = all(".ld-tick-track").map((r, i) =>
        gsap.fromTo(r, { xPercent: i % 2 ? -50 : 0 }, { xPercent: i % 2 ? 0 : -50, duration: 38, ease: "none", repeat: -1 })
      );
      ScrollTrigger.create({
        onUpdate: (self) => {
          const boost = 1 + Math.min(Math.abs(self.getVelocity()) / 500, 5);
          tweens.forEach((t) => gsap.to(t, { timeScale: boost, duration: 0.25, overwrite: true }));
          gsap.to(tweens, { timeScale: 1, duration: 1, delay: 0.25, overwrite: "auto" });
        },
      });

      mm = gsap.matchMedia();

      /* =====================================================================
         THE HERO SEQUENCE (scroll-scrubbed, pinned)
         0  tiles float around the skydiver
         1  they drift back; the phone rises
         2  each tile flies into the phone and lights a row on its screen
         3  the skydiver dives: the pose changes, the sky rushes past
         4  the clouds close in and the page continues
         ===================================================================== */
      const hero = all(".ld-hero")[0];
      const actor = all(".ld-actor")[0];
      const phone = all(".ld-hphone")[0];
      const tiles = all(".ld-tile");
      const rows = all(".ld-row");
      gsap.set(rows, { opacity: 0.2, x: 12 });
      gsap.set(rows.map((r) => r.querySelector("i")), { scale: 0 });
      const arrival = TILES.map((_, i) => 3 + i * 0.26 + 0.7);

      const buildHero = (desktop: boolean) => {
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: hero, start: "top top", end: "+=580%", pin: true, scrub: 0.9, anticipatePin: 1, invalidateOnRefresh: true },
        });
        const cx = (e: HTMLElement) => e.offsetLeft + e.offsetWidth / 2;
        const cy = (e: HTMLElement) => e.offsetTop + e.offsetHeight / 2;
        const aX = () => cx(actor);
        const aY = () => cy(actor);

        // 1 · float back
        tl.to(all(".ld-copy"), { autoAlpha: 0, y: -70, duration: 0.9, ease: "power2.in" }, 0)
          .to(all(".ld-ticks"), { yPercent: -140, autoAlpha: 0, duration: 1.3, ease: "power2.in" }, 0)
          .to(all(".ld-scroll-cue"), { autoAlpha: 0, duration: 0.4 }, 0)
          .to(tiles, {
            scale: 0.6,
            autoAlpha: 0.75,
            rotate: (i: number) => (i % 2 ? 7 : -7),
            x: (_i: number, t: HTMLElement) => (cx(t) - aX()) * 0.3,
            y: (_i: number, t: HTMLElement) => (cy(t) - aY()) * 0.3,
            duration: 1.8,
            ease: "power2.inOut",
          }, 0.1)
          .to(actor, { scale: 1.06, duration: 2 }, 0)
          .fromTo(all(".ld-cap-2"), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: "power2.out" }, 1.1);

        // 2 · phone rises, tiles fly in
        tl.fromTo(phone, { y: () => window.innerHeight * 0.95, rotate: -9, scale: 0.88 }, { y: 0, rotate: -3, scale: 1, duration: 1.7, ease: "power3.out" }, 1.9)
          .to(actor, desktop
            ? { x: () => window.innerWidth * 0.05, y: () => -window.innerHeight * 0.02, scale: 0.92, duration: 2, ease: "power2.inOut" }
            : { y: () => -window.innerHeight * 0.57, scale: 0.42, duration: 2, ease: "power2.inOut" }, 2.2);
        tiles.forEach((t, i) => {
          const s = 3 + i * 0.26;
          tl.to(t, {
            x: () => cx(phone) - cx(t),
            y: () => cy(phone) - cy(t) - window.innerHeight * 0.02,
            scale: 0.18,
            rotate: 0,
            duration: 0.9,
            ease: "power3.in",
          }, s);
          tl.to(t, { autoAlpha: 1, duration: 0.18, ease: "power2.out" }, s)
            .to(t, { autoAlpha: 0, duration: 0.22, ease: "power1.in" }, s + 0.68);
          tl.to(rows[i], { opacity: 1, x: 0, duration: 0.3, ease: "power2.out" }, s + 0.62)
            .to(rows[i].querySelector("i"), { scale: 1, duration: 0.3, ease: "back.out(2)" }, s + 0.68);
        });
        tl.eventCallback("onUpdate", () => {
          const t = tl.time();
          const n = arrival.filter((a) => t >= a).length;
          const c = all(".ld-count")[0];
          if (c) c.textContent = `${n}/${TILES.length}`;
          gsap.set(all(".ld-meter u"), { scaleX: n / TILES.length });
        });
        tl.to(all(".ld-cap-2"), { autoAlpha: 0, y: -30, duration: 0.6, ease: "power2.in" }, 6.2);

        // 3 · the dive
        tl.to(phone, { y: () => -window.innerHeight * 0.3, scale: 0.55, rotate: 14, autoAlpha: 0, duration: 1.4, ease: "power2.in" }, 6.7)
          .to(all(".sk-armL"), { rotation: -48, svgOrigin: "110 132", duration: 1.2, ease: "power2.inOut" }, 7)
          .to(all(".sk-armR"), { rotation: 48, svgOrigin: "190 132", duration: 1.2, ease: "power2.inOut" }, 7)
          .to(all(".sk-legL"), { rotation: -8, svgOrigin: "128 240", duration: 1.2, ease: "power2.inOut" }, 7)
          .to(all(".sk-legR"), { rotation: 8, svgOrigin: "172 240", duration: 1.2, ease: "power2.inOut" }, 7)
          .to(actor, desktop
            ? { rotate: 180, x: 0, scale: 1.28, duration: 1.8, ease: "power3.inOut" }
            : { rotate: 180, y: () => -window.innerHeight * 0.03, scale: 0.8, duration: 1.8, ease: "power3.inOut" }, 7)
          .to(all(".ld-word"), { yPercent: -70, autoAlpha: 0, duration: 1.8, ease: "power2.in" }, 6.9)
          .to(all(".ld-haze"), { opacity: 1, duration: 3 }, 7.2)
          .to(all(".ld-vig"), { opacity: 0.45, duration: 2 }, 7.2)
          .to(all(".ld-sky-base"), { filter: "hue-rotate(-12deg) brightness(1.25)", duration: 3 }, 7.2)
          .fromTo(all(".ld-cap-3"), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: "power2.out" }, 7.8);

        all(".ld-cloud").forEach((c) => {
          const kind = c.dataset.kind;
          const top = Number(c.dataset.t);
          const h = Number(c.dataset.h);
          const k = Number(c.dataset.k || 0);
          if (kind === "bank") {
            const end = Number(c.dataset.end);
            const idx = all(".ld-cloud-bank").indexOf(c);
            tl.to(c, { y: () => -((top - end) / 100) * window.innerHeight, duration: 1.7, ease: "power2.out" }, 9.7 + idx * 0.3);
          } else if (kind === "rush") {
            tl.to(c, { y: () => -((top + h) / 100 + 0.15) * window.innerHeight, duration: 2.7, ease: "none" }, 7 + k * 2.7);
          } else {
            tl.to(c, { y: () => -((top + h) / 100 + 0.15) * window.innerHeight, duration: 4, ease: "power1.in" }, 6.9);
          }
        });
        all(".ld-streak").forEach((s) => {
          const k = Number(s.dataset.k || 0);
          tl.fromTo(s, { y: 0, scaleY: 1.2, autoAlpha: 0 }, { y: () => -window.innerHeight * 1.7, scaleY: 3.8, autoAlpha: Number(s.dataset.o || 0.5), duration: 1.9, ease: "none" }, 7.2 + k * 3.4);
        });
        tl.to(actor, { y: "+=" + Math.round(window.innerHeight * 0.1), scale: desktop ? 1.05 : 0.7, duration: 3, ease: "power1.inOut" }, 8.8);

        // 4 · clouds close in, hand over to the page
        tl.to(actor, { autoAlpha: 0, duration: 1, ease: "power2.in" }, 11.2)
          .to(all(".ld-cap-3"), { autoAlpha: 0, y: -30, duration: 0.7, ease: "power2.in" }, 11.1)
          .fromTo(all(".ld-flash"), { clipPath: "circle(0% at 50% 55%)", opacity: 1 }, { clipPath: "circle(150% at 50% 55%)", duration: 1.5, ease: "power2.in" }, 11.2)
          .fromTo(all(".ld-welcome"), { autoAlpha: 0, y: 36, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.9, ease: "power3.out" }, 12.2)
          .to({}, { duration: 0.3 }, 13.4);
      };
      mm.add("(min-width: 900px)", () => buildHero(true));
      mm.add("(max-width: 899px)", () => buildHero(false));

      /* ---- Pointer parallax on the figure and tiles; magnetic buttons ---- */
      mm.add("(pointer: fine)", () => {
        const pops = all(".ld-tile-pop");
        const sets = pops.map((p, i) => ({ x: gsap.quickTo(p, "x", { duration: 0.9, ease: "power3" }), y: gsap.quickTo(p, "y", { duration: 0.9, ease: "power3" }), d: TILES[i].d }));
        const ap = all(".ld-actor-pop")[0];
        const ax = gsap.quickTo(ap, "x", { duration: 1, ease: "power3" });
        const ay = gsap.quickTo(ap, "y", { duration: 1, ease: "power3" });
        const move = (e: PointerEvent) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          sets.forEach((s) => { s.x(nx * -46 * s.d); s.y(ny * -34 * s.d); });
          ax(nx * 22);
          ay(ny * 14);
        };
        window.addEventListener("pointermove", move);

        const cleanups: Array<() => void> = [];
        all(".ld-btn").forEach((b) => {
          const mx = gsap.quickTo(b, "x", { duration: 0.5, ease: "power3" });
          const my = gsap.quickTo(b, "y", { duration: 0.5, ease: "power3" });
          const onMove = (e: PointerEvent) => {
            const r = b.getBoundingClientRect();
            mx((e.clientX - (r.left + r.width / 2)) * 0.28);
            my((e.clientY - (r.top + r.height / 2)) * 0.4);
          };
          const onLeave = () => { mx(0); my(0); };
          b.addEventListener("pointermove", onMove);
          b.addEventListener("pointerleave", onLeave);
          cleanups.push(() => { b.removeEventListener("pointermove", onMove); b.removeEventListener("pointerleave", onLeave); });
        });
        return () => {
          window.removeEventListener("pointermove", move);
          cleanups.forEach((c) => c());
        };
      });

      /* ---- Pinned three-step sequence ---- */
      const steps = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        scrollTrigger: { trigger: ".ld-steps", start: "top top", end: "+=340%", pin: true, scrub: 0.7, anticipatePin: 1 },
      });
      gsap.set(all(".ld-step-copy:not(:first-child)"), { autoAlpha: 0, y: 50 });
      gsap.set(all(".ld-scr-wrap:not(:first-child)"), { autoAlpha: 0, scale: 0.94 });
      steps
        .to(all(".ld-step-copy")[0], { autoAlpha: 0, y: -50 }, 1)
        .to(all(".ld-scr-wrap")[0], { autoAlpha: 0, scale: 1.04 }, 1)
        .to(all(".ld-step-copy")[1], { autoAlpha: 1, y: 0 }, 1.1)
        .to(all(".ld-scr-wrap")[1], { autoAlpha: 1, scale: 1 }, 1.1)
        .to(all(".ld-step-copy")[1], { autoAlpha: 0, y: -50 }, 2.2)
        .to(all(".ld-scr-wrap")[1], { autoAlpha: 0, scale: 1.04 }, 2.2)
        .to(all(".ld-step-copy")[2], { autoAlpha: 1, y: 0 }, 2.3)
        .to(all(".ld-scr-wrap")[2], { autoAlpha: 1, scale: 1 }, 2.3)
        .to(all(".ld-steps-phone"), { rotationY: -16, rotate: -4, duration: 1.6 }, 0)
        .to(all(".ld-steps-phone"), { rotationY: 14, rotate: 3, duration: 1.7 }, 1.6)
        .to(all(".ld-steps-glow"), { scale: 1.5, opacity: 0.9, duration: 3.3, ease: "none" }, 0)
        .to(all(".ld-progress i"), { scaleX: 1, duration: 3.3, ease: "none" }, 0)
        .to(all(".ld-dots b:nth-child(1)"), { opacity: 0.3 }, 1)
        .to(all(".ld-dots b:nth-child(2)"), { opacity: 1 }, 1.1)
        .to(all(".ld-dots b:nth-child(2)"), { opacity: 0.3 }, 2.2)
        .to(all(".ld-dots b:nth-child(3)"), { opacity: 1 }, 2.3)
        .to({}, { duration: 0.3 });

      /* ---- Statement ---- */
      gsap.fromTo(all(".ld-statement .ld-w"), { opacity: 0.12, y: 14 }, {
        opacity: 1, y: 0, stagger: 0.12, ease: "none",
        scrollTrigger: { trigger: ".ld-statement", start: "top 72%", end: "bottom 58%", scrub: true },
      });

      /* ---- Horizontal cards (desktop): scroll-linked tilt per card + velocity skew ---- */
      mm.add("(min-width: 900px)", () => {
        const track = all(".ld-track")[0];
        const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 120);
        const h = gsap.to(track, {
          x: () => -dist(),
          ease: "none",
          scrollTrigger: { trigger: ".ld-cards", start: "top top", end: () => `+=${dist()}`, pin: true, scrub: 0.7, invalidateOnRefresh: true, anticipatePin: 1 },
        });
        gsap.to(all(".ld-cards-bar i"), { scaleX: 1, ease: "none", scrollTrigger: { trigger: ".ld-cards", start: "top top", end: () => `+=${dist()}`, scrub: true, invalidateOnRefresh: true } });
        all(".ld-card").forEach((card) => {
          gsap.fromTo(card, { rotateY: 22, scale: 0.9, opacity: 0.45 }, {
            rotateY: 0, scale: 1, opacity: 1, ease: "none",
            scrollTrigger: { trigger: card, containerAnimation: h, start: "left 98%", end: "left 58%", scrub: true },
          });
          gsap.fromTo(card.querySelector(".ld-card-glow"), { xPercent: -30 }, {
            xPercent: 30, ease: "none",
            scrollTrigger: { trigger: card, containerAnimation: h, start: "left 100%", end: "right 0%", scrub: true },
          });
        });
        const skew = gsap.quickTo(track, "skewX", { duration: 0.5, ease: "power3" });
        const st = ScrollTrigger.create({
          trigger: ".ld-cards", start: "top top", end: () => `+=${dist()}`,
          onUpdate: (self) => { skew(gsap.utils.clamp(-5, 5, self.getVelocity() / -450)); },
          onLeave: () => skew(0), onLeaveBack: () => skew(0),
        });
        return () => st.kill();
      });

      /* ---- Counters ---- */
      all("[data-count]").forEach((n) => {
        const target = Number(n.dataset.count);
        const o = { v: 0 };
        gsap.to(o, { v: target, duration: 1.8, ease: "power2.out", scrollTrigger: { trigger: n, start: "top 85%", once: true }, onUpdate: () => { n.textContent = String(Math.round(o.v)); } });
      });
      gsap.from(all(".ld-num"), { y: 60, autoAlpha: 0, stagger: 0.15, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: ".ld-nums", start: "top 80%" } });

      /* ---- Squircles pop in, then float ---- */
      gsap.from(all(".ld-squircle"), { scale: 0.3, rotate: -14, autoAlpha: 0, stagger: 0.09, duration: 0.8, ease: "back.out(1.7)", scrollTrigger: { trigger: ".ld-legends", start: "top 75%" } });
      all(".ld-squircle").forEach((s) => gsap.to(s, { y: "random(-7,7)", rotation: "random(-4,4)", duration: "random(2,3.4)", ease: "sine.inOut", yoyo: true, repeat: -1 }));
      gsap.from(all(".ld-legend-note"), { y: 30, autoAlpha: 0, duration: 0.8, scrollTrigger: { trigger: ".ld-legend-note", start: "top 90%" } });

      /* ---- Masked headline reveals + generic reveals ---- */
      all(".ld-split").forEach((h) => {
        gsap.from(h.querySelectorAll(".ld-mask-in"), { yPercent: 118, duration: 1, stagger: 0.06, ease: "power4.out", scrollTrigger: { trigger: h, start: "top 86%" } });
      });
      all(".ld-reveal").forEach((r) => {
        gsap.from(r, { y: 50, autoAlpha: 0, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: r, start: "top 90%" } });
      });

      /* ---- Closing CTA: phones fan out, tiles rain up ---- */
      gsap.fromTo(all(".ld-fan .ld-phone"), { y: 160, rotate: 0, x: 0, autoAlpha: 0.2 }, {
        y: (i: number) => Math.abs(i - 2) * 26, rotate: (i: number) => (i - 2) * 7, x: (i: number) => (i - 2) * 6, autoAlpha: 1, ease: "none", stagger: 0.03,
        scrollTrigger: { trigger: ".ld-cta", start: "top 80%", end: "center 55%", scrub: true },
      });
      all(".ld-rise").forEach((r, i) => {
        gsap.fromTo(r, { y: 120, autoAlpha: 0 }, { y: -160 - i * 30, autoAlpha: 1, ease: "none", scrollTrigger: { trigger: ".ld-cta", start: "top 90%", end: "bottom 30%", scrub: 0.8 } });
      });

      /* ---- Footer wordmark ---- */
      gsap.from(all(".ld-foot-word"), { yPercent: 40, autoAlpha: 0, ease: "none", scrollTrigger: { trigger: ".ld-footer", start: "top 90%", end: "bottom bottom", scrub: true } });
    }, el);

    return () => {
      mm?.revert();
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
      document.body.style.overflow = "";
    };
  }, []);

  const go = (id: string) => {
    setMenu(false);
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { duration: 1.6 });
    else target.scrollIntoView({ behavior: "auto" });
  };

  const tickerRow = (offset: number) => (
    <div className="ld-tick-row" aria-hidden={offset === 1 ? "true" : undefined}>
      <div className="ld-tick-track">
        {[0, 1].map((rep) => (
          <div className="ld-tick-set" key={rep}>
            {[...INDEX_NAMES.slice(offset), ...INDEX_NAMES.slice(0, offset)].map((n) => (
              <span className="ld-tick" key={n + rep}><i /> {n}</span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="ld" ref={root}>
      <a className="ld-skip" href="#ld-main">Skip to main content</a>

      <div className="ld-load" role="status" aria-label="Loading">
        <span className="ld-load-brand"><Logo /> Caveat Emptor</span>
        <span className="ld-load-n">0%</span>
      </div>

      <header className="ld-header">
        <Link to="/" className="ld-brand" aria-label="Caveat Emptor home"><Logo /><span>Caveat Emptor</span></Link>
        <nav className={`ld-nav ${menu ? "is-open" : ""}`} aria-label="Primary">
          <button onClick={() => go("how")}>How it works</button>
          <button onClick={() => go("inside")}>Inside the desk</button>
          <button onClick={() => go("indices")}>Indices</button>
          <button onClick={() => go("faq")}>FAQ</button>
        </nav>
        <div className="ld-head-r">
          <small>Visuals are illustrative only</small>
          <Link className="ld-btn ld-btn-sm" to="/desk">Open the desk</Link>
          <button className="ld-burger" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{menu ? "Close" : "Menu"}</button>
        </div>
      </header>

      <main id="ld-main">
        {/* ---------------- Hero: tiles → phone → dive ---------------- */}
        <section className="ld-hero" id="top">
          <div className="ld-sky" aria-hidden="true">
            <div className="ld-sky-base" />
            <div className="ld-haze" />
            <div className="ld-stars">
              {STARS.map((s, i) => (
                <i className="ld-star" key={i} style={{ left: `${s.l}%`, top: `${s.t}%`, width: s.s, height: s.s, opacity: s.o }} />
              ))}
            </div>
            {CLOUDS.map((c, i) => (
              <div className={`ld-cloud ld-cloud-${c.kind}`} key={i} data-kind={c.kind} data-t={c.t} data-h={c.h} data-k={c.k} data-end={c.end ?? ""} style={{ left: `${c.l}%`, top: `${c.t}%`, width: `${c.w}vw`, height: `${c.h}vh`, opacity: c.o }} />
            ))}
            <div className="ld-streaks">
              {STREAKS.map((s, i) => (
                <i className="ld-streak" key={i} data-k={s.k} data-o={s.o} style={{ left: `${s.l}%`, height: `${s.h}vh` }} />
              ))}
            </div>
            <div className="ld-vig" />
          </div>

          <div className="ld-ticks">{tickerRow(0)}{tickerRow(3)}</div>
          <div className="ld-word" aria-hidden="true"><span>Caveat Emptor</span></div>

          <div className="ld-copy">
            <span className="ld-chip">Caveat emptor: let the buyer beware.</span>
            <h1>Every NIFTY 500 quote. Its source. Its timestamp.</h1>
            <p>Caveat Emptor is a research desk for Indian retail investors: market breadth, rule-based signals and paper portfolio risk, with nothing hidden.</p>
            <div className="ld-cta-row">
              <Link className="ld-btn" to="/desk">Open Caveat Emptor</Link>
              <small>Visuals are illustrative only</small>
            </div>
          </div>

          <div className="ld-cap ld-cap-2">
            <span className="ld-eyebrow">One screen</span>
            <h2>Every tool lands on your desk.</h2>
            <p>Breadth, signals, provenance and paper risk, collected in one place.</p>
          </div>
          <div className="ld-cap ld-cap-3">
            <span className="ld-eyebrow">Now</span>
            <h2>Dive in.</h2>
            <Link className="ld-btn" to="/desk">Open the desk</Link>
          </div>

          <div className="ld-actor">
            <div className="ld-actor-pop">
              <div className="ld-actor-in"><Skydiver className="ld-skydiver" /></div>
            </div>
          </div>

          <div className="ld-tiles">
            {TILES.map((t) => (
              <div
                className="ld-tile"
                key={t.id}
                style={{ "--tx": t.x, "--ty": t.y, "--tw": t.w, "--mx": t.mx, "--my": t.my, "--mw": t.mw, "--d": t.d } as CSSProperties}
              >
                <div className="ld-tile-pop">
                  <div className="ld-tile-in">
                    <b>{t.label}</b>
                    <div className="ld-glyph"><TileGlyph kind={t.glyph} /></div>
                    <small>{t.sub}</small>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="ld-hphone"><Phone><ScreenDesk /></Phone></div>
          <div className="ld-scroll-cue" aria-hidden="true"><span>Scroll</span><i /></div>
          <div className="ld-flash" aria-hidden="true" />
          <div className="ld-welcome" aria-hidden="true"><span>Welcome to the</span><strong>desk.</strong></div>
        </section>

        {/* ---------------- Pinned steps ---------------- */}
        <section className="ld-steps" id="how">
          <div className="ld-steps-glow" aria-hidden="true" />
          <div className="ld-steps-in">
            <div className="ld-steps-l">
              <p className="ld-eyebrow">This is where it gets clear.</p>
              <div className="ld-step-stack">
                {STEPS.map((s) => (
                  <div className="ld-step-copy" key={s.n}>
                    <span className="ld-step-n">Step {s.n}</span>
                    <h2>{s.title}</h2>
                    <p>{s.body}</p>
                  </div>
                ))}
              </div>
              <div className="ld-progress" aria-hidden="true"><i /></div>
              <div className="ld-dots" aria-hidden="true"><b /><b /><b /></div>
              <Link className="ld-btn" to="/desk">Start with the overview</Link>
            </div>
            <div className="ld-steps-r">
              <div className="ld-steps-phone">
                <Phone>
                  <div className="ld-scr-wrap"><ScreenBreadth /></div>
                  <div className="ld-scr-wrap"><ScreenSignal /></div>
                  <div className="ld-scr-wrap"><ScreenRisk /></div>
                </Phone>
              </div>
              <small className="ld-illus">Illustrative only</small>
            </div>
          </div>
        </section>

        {/* ---------------- Statement ---------------- */}
        <section className="ld-statement">
          <h2><Words text="Most dashboards show you a price." /></h2>
          <h2><Words text="Caveat Emptor shows where it came from, and when." accent /></h2>
          <p className="ld-fine">*Source and timestamp are shown on every quote. Delayed data is labelled as delayed.</p>
        </section>

        {/* ---------------- Horizontal cards ---------------- */}
        <section className="ld-cards" id="inside">
          <div className="ld-cards-head">
            <p className="ld-eyebrow">Inside the desk</p>
            <h2 className="ld-split"><Split text="Everything a research session needs, in one place." /></h2>
          </div>
          <div className="ld-track">
            {CARDS.map((c, i) => (
              <article className="ld-card" key={c.tag}>
                <div className="ld-card-glow" aria-hidden="true" />
                <div className="ld-card-top"><span className="ld-pill">{c.tag}</span><span className="ld-idx">0{i + 1}</span></div>
                <h3>{c.title}</h3>
                <dl>
                  {c.facts.map(([k, v]) => (
                    <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                  ))}
                </dl>
                <Link className="ld-btn ld-btn-ghost" to={c.to}>{c.cta}</Link>
              </article>
            ))}
          </div>
          <div className="ld-cards-bar" aria-hidden="true"><i /></div>
        </section>

        {/* ---------------- Numbers ---------------- */}
        <section className="ld-nums">
          <div className="ld-num"><small>Constituents covered</small><strong data-count="500">0</strong></div>
          <div className="ld-num"><small>Index tiles</small><strong data-count="7">0</strong></div>
          <div className="ld-num"><small>Quote providers</small><strong data-count="3">0</strong></div>
          <p className="ld-fine ld-nums-note">Figures describe the current NIFTY 500 setup in the project README.</p>
        </section>

        {/* ---------------- Index legends ---------------- */}
        <section className="ld-legends" id="indices">
          <p className="ld-eyebrow">Indices on the desk</p>
          <ul>
            {INDEX_NAMES.map((n, i) => (
              <li key={n}>
                <span className="ld-squircle" aria-hidden="true">{INDEX_SHORT[i]}</span>
                <h3>{n}{i < INDEX_NAMES.length - 1 ? "," : ""}</h3>
              </li>
            ))}
          </ul>
          <h4 className="ld-legend-note">We want every Indian retail investor to see the market as it is, with the receipts attached.</h4>
          <Link className="ld-btn ld-btn-ghost" to="/markets">Explore the markets</Link>
        </section>

        {/* ---------------- FAQ ---------------- */}
        <section className="ld-faq" id="faq">
          <div className="ld-faq-head">
            <h2 className="ld-split"><Split text="Most asked questions." /></h2>
            <small className="ld-reveal">Showing {FAQ.length} questions</small>
          </div>
          <div className="ld-faq-list">
            {FAQ.map((f, i) => (
              <div className={`ld-qa ld-reveal ${open === i ? "is-open" : ""}`} key={f.q}>
                <button aria-expanded={open === i} aria-controls={`ld-a-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
                  <span>{f.q}</span><i aria-hidden="true" />
                </button>
                <div className="ld-a" id={`ld-a-${i}`} role="region"><p>{f.a}</p></div>
              </div>
            ))}
          </div>
          <Link className="ld-btn ld-btn-ghost" to="/research">View the research notes</Link>
        </section>

        {/* ---------------- Closing CTA ---------------- */}
        <section className="ld-cta">
          <div className="ld-rises" aria-hidden="true">
            {TILES.slice(0, 6).map((t, i) => (
              <div className="ld-rise" key={t.id} style={{ left: `${8 + i * 16}%` }}>
                <div className="ld-tile-in"><b>{t.label}</b><div className="ld-glyph"><TileGlyph kind={t.glyph} /></div><small>{t.sub}</small></div>
              </div>
            ))}
          </div>
          <h2 className="ld-split"><Split text="Open the whole NIFTY 500 with a tap." /></h2>
          <Link className="ld-btn ld-reveal" to="/desk">Open Caveat Emptor</Link>
          <div className="ld-fan" aria-hidden="true">
            <Phone><ScreenBreadth /></Phone>
            <Phone><ScreenSignal /></Phone>
            <Phone><ScreenRisk /></Phone>
            <Phone><ScreenSignal /></Phone>
            <Phone><ScreenBreadth /></Phone>
          </div>
        </section>
      </main>

      {/* ---------------- Footer ---------------- */}
      <footer className="ld-footer">
        <div className="ld-foot-cols">
          <div>
            <h5>Desk</h5>
            <Link to="/desk">Overview</Link><Link to="/markets">Markets</Link><Link to="/heatmap">Heatmap</Link><Link to="/screener">Screener</Link>
          </div>
          <div>
            <h5>Tools</h5>
            <Link to="/top-movers">Top movers</Link><Link to="/portfolio">Portfolio</Link><Link to="/research">Research</Link><Link to="/data-health">Data health</Link>
          </div>
          <div>
            <h5>Project</h5>
            <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          </div>
        </div>
        <p className="ld-fine ld-disclaimer">
          Caveat Emptor is a research workspace, not investment advice. Signals are rule-based and market data can be delayed or unavailable; check each quote&rsquo;s source and timestamp before relying on it. Visuals on this page are illustrative only.
        </p>
        <p className="ld-fine">Built by Vidit Pandey and Vedant Shekhar Tripathi.</p>
        <div className="ld-foot-word" aria-hidden="true">Caveat Emptor</div>
      </footer>
    </div>
  );
}

export default Landing;
