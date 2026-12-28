import { Fragment, useId, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Skydiver } from "./Skydiver";
import { CatDialogue } from "./CatDialogue";
import { MobileHeroStage } from "./MobileHeroStage";
import { MobileWelcomeExperience } from "./MobileWelcomeExperience";
import { MobileWelcomeFinale } from "./MobileWelcomeFinale";
import { TILES, type Glyph } from "./tileData";
import { TileGlyph } from "./TileGlyph";
import { CAPS, CHAPTERS, CTA, DECK, FAQ, FOOT, HERO, INDICES, PROOF, STATEMENT, STEPS } from "./copy";
import "./landing.css";
import "./welcome-luxury.css";

gsap.registerPlugin(ScrollTrigger);

const INDEX_NAMES = ["Nifty 50", "Bank Nifty", "Sensex", "Fin Nifty", "Midcap Select", "Nifty IT", "India VIX"];
const INDEX_SHORT = ["N50", "BNF", "SNX", "FIN", "MID", "IT", "VIX"];
const DRIFT: Glyph[] = ["gauge", "cross", "ring", "hist"];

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
    <Fragment key={i}>
      <span className="ld-mask"><span className="ld-mask-in">{w}</span></span>{" "}
    </Fragment>
  ));
}
function Words({ text, accent = false }: { text: string; accent?: boolean }): ReactNode {
  return text.split(" ").map((w, i) => (
    <span className={`ld-w ${accent ? "ld-w-accent" : ""}`} key={i}>{w}{" "}</span>
  ));
}

function Logo() {
  const uid = useId().replace(/:/g, "");
  const bgId = `ld-bg-${uid}`;
  const platId = `ld-plat-${uid}`;
  const lId = `ld-l-${uid}`;
  return (
    <svg viewBox="0 0 64 64" width="32" height="32" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#121c2c" />
          <stop offset="1" stopColor="#070b12" />
        </linearGradient>
        <linearGradient id={platId} x1="14" y1="14" x2="42" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#f4f5f7" />
          <stop offset="1" stopColor="#94a3b8" />
        </linearGradient>
        <linearGradient id={lId} x1="28" y1="46" x2="50" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2dd4ff" />
          <stop offset="1" stopColor="#e3c567" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="14" fill={`url(#${bgId})`} stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
      {/* Architectural C-caliper + ascending precision bars */}
      <path d="M36 17 H22 L15 24 V40 L22 47 H36" fill="none" stroke={`url(#${platId})`} strokeWidth="4" strokeLinecap="square" strokeLinejoin="miter" />
      <path d="M32 32 H49 M37 23 H49 M37 41 H49" fill="none" stroke={`url(#${lId})`} strokeWidth="4" strokeLinecap="square" />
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
      <div className="ld-kv"><span>Advancing</span><strong>290 stocks ↑</strong></div>
      <div className="ld-verdict ld-scr-foot"><small>Participation</small><strong>Healthy broad market</strong></div>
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
      <div className="ld-kv"><span>Signal engine</span><strong>Rule-based</strong></div>
      <div className="ld-verdict ld-scr-foot"><small>Min. history</small><strong>20 daily candles</strong></div>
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
      <div className="ld-kv"><span>Max portfolio heat</span><strong>3.0% cap</strong></div>
      <div className="ld-verdict ld-scr-foot"><small>Saved locally</small><strong>Zero login · Zero tracking</strong></div>
    </div>
  );
}
function ScreenMood() {
  return (
    <div className="ld-scr">
      <div className="ld-scr-h"><b>Market Mood</b><i>Live</i></div>
      <div className="ld-mini-gauge">
        <svg viewBox="0 0 140 82" aria-hidden="true">
          <defs>
            <linearGradient id="ld-mg" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ff5d5d" />
              <stop offset="50%" stopColor="#ffb84d" />
              <stop offset="100%" stopColor="#3ddc97" />
            </linearGradient>
          </defs>
          <path d="M16 70 A54 54 0 0 1 124 70" fill="none" stroke="rgba(164,193,221,0.16)" strokeWidth="10" strokeLinecap="round" />
          <path d="M16 70 A54 54 0 0 1 124 70" fill="none" stroke="url(#ld-mg)" strokeWidth="8" strokeLinecap="round" />
          <line x1="70" y1="70" x2="96" y2="30" stroke="#f4f5f7" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="70" cy="70" r="4.5" fill="#0c121c" stroke="#f4f5f7" strokeWidth="2" />
        </svg>
        <strong>67<small>/100</small></strong>
        <span className="ld-mg-pill">Greed</span>
      </div>
      <div className="ld-kv"><span>Breadth A/D</span><strong>62% ↑</strong></div>
      <div className="ld-kv"><span>Above SMA 50</span><strong>58%</strong></div>
      <div className="ld-kv"><span>India VIX</span><strong>Calm</strong></div>
      <div className="ld-kv"><span>Momentum avg</span><strong>67 / 100</strong></div>
      <div className="ld-verdict ld-scr-foot"><small>Formula</small><strong>4-pillar transparent index</strong></div>
    </div>
  );
}
function ScreenScorecard() {
  const pillars: [string, number, string][] = [["Momentum", 82, "up"], ["Trend", 76, "up"], ["52W & RS", 74, "up"], ["Risk Stab.", 68, "up"]];
  return (
    <div className="ld-scr">
      <div className="ld-scr-h"><b>Scorecard</b><i>Grade A</i></div>
      <div className="ld-ring">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" className="ld-ring-bg" />
          <circle cx="50" cy="50" r="40" className="ld-ring-fg" pathLength="100" strokeDasharray="78 100" />
        </svg>
        <span>Setup<strong>78</strong></span>
      </div>
      {pillars.map(([k, v, cls]) => (
        <div className="ld-bar" key={k}>
          <em>{k}</em>
          <span><u className={cls} style={{ width: `${v}%` }} /></span>
        </div>
      ))}
      <div className="ld-verdict" style={{ padding: "7px 10px" }}>
        <small>Est. 1D 95% VaR</small>
        <strong>−1.85% · Moderate Risk</strong>
      </div>
      <div className="ld-kv"><span>Verdict</span><strong>Strong Setup</strong></div>
      <div className="ld-verdict ld-scr-foot"><small>Coverage</small><strong>All NIFTY 500 stocks</strong></div>
    </div>
  );
}
function ScreenSmartMoney() {
  return (
    <div className="ld-scr">
      <div className="ld-scr-h"><b>Smart Money</b><i>Flow</i></div>
      <div className="ld-verdict"><small>Accumulation</small><strong>2.6× vol · near high</strong></div>
      <div className="ld-bar"><em>Banks</em><span><u className="up" style={{ width: "74%" }} /></span></div>
      <div className="ld-bar"><em>Auto</em><span><u className="up" style={{ width: "61%" }} /></span></div>
      <div className="ld-bar"><em>IT</em><span><u className="dn" style={{ width: "38%" }} /></span></div>
      <div className="ld-kv"><span>FII / DII</span><strong>NSE EOD</strong></div>
      <div className="ld-kv"><span>OI / PCR</span><strong>1.14</strong></div>
      <div className="ld-kv"><span>Accumulation</span><strong>High vol</strong></div>
      <div className="ld-verdict ld-scr-foot"><small>Data status</small><strong>Signed &amp; timestamped</strong></div>
    </div>
  );
}
/** The hero phone: its rows light up as each floating tile lands in it. */
function ScreenDesk() {
  return (
    <div className="ld-scr ld-scr-desk">
      <div className="ld-scr-h"><b>Your desk</b><i className="ld-count">0/{TILES.length}</i></div>
      <div className="ld-meter"><u /></div>
      <div className="ld-verdict" style={{ padding: "6px 10px" }}>
        <small>NIFTY 500 · NSE EOD + Live</small>
        <strong>500 equities · 0 trackers</strong>
      </div>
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
      <div className="ld-notch"><span className="ld-notch-dot" aria-hidden="true" /></div>
      <div className="ld-phone-in">
        <div className="ld-statusbar" aria-hidden="true">
          <span>9:41</span>
          <span className="ld-sb-right">
            <i className="ld-sb-sig" />
            <i className="ld-sb-bat" />
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}

function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const reduceRef = useRef(false);
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(0);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const q = gsap.utils.selector(el);
    const all = (sel: string) => q(sel) as HTMLElement[];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    reduceRef.current = reduce;
    if (reduce) {
      el.classList.add("ld-reduce");
      return;
    }

    const isDesktopFine = window.matchMedia("(min-width: 900px) and (pointer: fine)").matches;

    /* ---- Smooth scrolling only on desktop fine-pointer; mobile uses native 120Hz touch scroll ---- */
    const lenis = isDesktopFine
      ? new Lenis({ lerp: 0.11, wheelMultiplier: 0.92, smoothWheel: true })
      : null;
    lenisRef.current = lenis;
    const tick = (time: number) => lenis?.raf(time * 1000);
    if (lenis) {
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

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
        .from(all(".ld-scroll-cue, .ld-skip-intro"), { autoAlpha: 0, y: 14, duration: 0.7, stagger: 0.1 }, "-=0.3");

      lenis?.stop();
      if (lenis) document.body.style.overflow = "hidden";
      const start = () => {
        document.body.style.overflow = "";
        lenis?.start();
        ScrollTrigger.refresh();
      };
      if (seen || !isDesktopFine) {
        gsap.set(all(".ld-load"), { display: "none" });
        start();
        intro.play();
      } else {
        let finished = false;
        const finishLoad = () => {
          if (finished) return;
          finished = true;
          gsap.set(all(".ld-load"), { yPercent: -100, display: "none" });
          try { sessionStorage.setItem("sd.welcome.seen", "1"); } catch { /* storage blocked */ }
          start();
        };
        const safetyTimer = window.setTimeout(() => {
          finishLoad();
          intro.play();
        }, 900);
        gsap.timeline({
          onComplete: () => {
            window.clearTimeout(safetyTimer);
            finishLoad();
          },
        })
          .to(counter, {
            v: 100,
            duration: 0.25,
            ease: "power2.out",
            onUpdate: () => {
              const n = all(".ld-load-n")[0];
              if (n) n.textContent = `${Math.round(counter.v)}%`;
            },
          })
          .to(all(".ld-load"), { yPercent: -100, duration: 0.32, ease: "power4.inOut" })
          .add(() => { intro.play(); }, "-=0.25");
      }

      /* ---- Header hides on scroll down, returns on scroll up; velocity drives ticker depth ---- */
      const hdr = all(".ld-header")[0];
      const bar = all(".ld-pbar i")[0];
      const tickRows = all(".ld-tick-row");
      const heroWord = all(".ld-word span")[0];
      const skewQ = tickRows.map((row) => gsap.quickTo(row, "skewX", { duration: 0.45, ease: "power3.out" }));
      let hdrHidden = false;
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: (self) => {
          const hide = self.direction === 1 && self.scroll() > 160;
          if (hide !== hdrHidden) {
            hdrHidden = hide;
            gsap.to(hdr, { yPercent: hide ? -110 : 0, duration: 0.34, ease: "power3.out", overwrite: true });
          }
          if (bar) bar.style.transform = `scaleX(${self.progress})`;
          if (isDesktopFine) {
            const v = self.getVelocity();
            const skew = Math.max(-7, Math.min(7, v / 280));
            skewQ.forEach((fn, idx) => fn(idx % 2 === 0 ? skew : -skew));
            if (heroWord && self.scroll() < window.innerHeight * 1.1) {
              const p = Math.min(1, self.scroll() / window.innerHeight);
              heroWord.style.transform = `translate3d(0, ${(p * -38).toFixed(1)}px, 0) scale(${(1 + p * 0.08).toFixed(3)})`;
            }
          }
        },
      });

      /* ---- Chapter rail: cached offsets to avoid per-frame layout thrashing ---- */
      const railBtns = all(".ld-rail button");
      const rail = all(".ld-rail")[0];
      const how = document.getElementById("how");
      gsap.set(rail, { autoAlpha: 0 });
      let activeId = "";
      let railShown = false;
      let chapterTops: Array<{ id: string; top: number }> = [];
      let howTop = Infinity;
      const measureChapters = () => {
        const sy = window.scrollY;
        chapterTops = CHAPTERS.map((c) => {
          const t = document.getElementById(c.id);
          return { id: c.id, top: t ? t.getBoundingClientRect().top + sy : Infinity };
        });
        howTop = how ? how.getBoundingClientRect().top + sy : Infinity;
      };
      const syncRail = () => {
        const sy = window.scrollY;
        const threshold = sy + window.innerHeight * 0.5;
        let cur = CHAPTERS[0].id;
        for (let i = 0; i < chapterTops.length; i++) {
          if (chapterTops[i].top <= threshold) cur = chapterTops[i].id;
        }
        if (cur !== activeId) {
          activeId = cur;
          railBtns.forEach((b) => { b.dataset.active = b.dataset.id === cur ? "1" : "0"; });
        }
        const show = sy + window.innerHeight * 0.85 >= howTop;
        if (show !== railShown) {
          railShown = show;
          gsap.to(rail, { autoAlpha: show ? 1 : 0, duration: 0.4, overwrite: "auto" });
        }
      };
      measureChapters();
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: syncRail,
        onRefresh: () => { measureChapters(); syncRail(); },
      });

      /* ---- Idle life (desktop only so mobile touch scroll stays 60fps & battery-friendly) ---- */
      if (isDesktopFine) {
        all(".ld-tile-in").forEach((t) => {
          gsap.to(t, { y: "random(-16,16)", x: "random(-7,7)", rotation: "random(-4,4)", duration: "random(2.4,4.2)", ease: "sine.inOut", yoyo: true, repeat: -1, delay: "random(0,2)" });
        });
        gsap.to(all(".ld-actor-in"), { y: -14, rotation: 1.4, duration: 3.2, ease: "sine.inOut", yoyo: true, repeat: -1 });
        all(".ld-cloud").forEach((c) => {
          gsap.to(c, { x: "random(-30,30)", duration: "random(7,12)", ease: "sine.inOut", yoyo: true, repeat: -1 });
        });
        gsap.to(all(".ld-star"), { opacity: "random(0.15,0.9)", duration: "random(1.2,3.2)", ease: "sine.inOut", yoyo: true, repeat: -1, stagger: { each: 0.05, from: "random" } });
      }

      /* ---- Ticker rows: opposite directions, faster while scrolling (throttled) ---- */
      const tweens = all(".ld-tick-track").map((r, i) =>
        gsap.fromTo(r, { xPercent: i % 2 ? -50 : 0 }, { xPercent: i % 2 ? 0 : -50, duration: 38, ease: "none", repeat: -1 })
      );
      let lastBoost = 1;
      let resetTimer: gsap.core.Tween | null = null;
      ScrollTrigger.create({
        onUpdate: (self) => {
          const boost = 1 + Math.min(Math.abs(self.getVelocity()) / 600, 4);
          if (Math.abs(boost - lastBoost) > 0.35) {
            lastBoost = boost;
            tweens.forEach((t) => t.timeScale(boost));
          }
          resetTimer?.kill();
          resetTimer = gsap.delayedCall(0.2, () => {
            lastBoost = 1;
            tweens.forEach((t) => gsap.to(t, { timeScale: 1, duration: 0.8, overwrite: "auto" }));
          });
        },
      });

      mm = gsap.matchMedia();

      /* =====================================================================
         I · ARRIVAL: the hero sequence (scroll-scrubbed, pinned)
         tiles float -> drift back (far ones further) -> the phone rises ->
         each tile flies into it -> the skydiver dives -> clouds close in ->
         an iris opens onto the desk
         ===================================================================== */
      const hero = all(".ld-hero")[0];
      const actor = all(".ld-actor")[0];
      const phone = all(".ld-hphone")[0];
      const tiles = all(".ld-tile");
      const rows = all(".ld-row");
      gsap.set(rows, { opacity: 0.68, x: 4 });
      gsap.set(rows.map((r) => r.querySelector("i")), { scale: 0.45 });
      const arrival = TILES.map((_, i) => 3 + i * 0.26 + 0.7);

      const buildHero = (desktop: boolean) => {
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: hero, start: "top top", end: desktop ? "+=440%" : "+=320%", pin: true, scrub: desktop ? 0.35 : 0.45, anticipatePin: 1, invalidateOnRefresh: desktop },
        });
        const cx = (e: HTMLElement) => e.offsetLeft + e.offsetWidth / 2;
        const cy = (e: HTMLElement) => e.offsetTop + e.offsetHeight / 2;
        const aX = () => cx(actor);
        const aY = () => cy(actor);

        tl.to(all(".ld-copy"), { autoAlpha: 0, y: -70, duration: 0.9, ease: "power2.in" }, 0)
          .to(all(".ld-ticks"), { yPercent: -140, autoAlpha: 0, duration: 1.3, ease: "power2.in" }, 0)
          .to(all(".ld-scroll-cue"), { autoAlpha: 0, duration: 0.4 }, 0)
          .to(tiles, {
            scale: (i: number) => 0.5 + TILES[i].d * 0.14,
            autoAlpha: (i: number) => 0.45 + TILES[i].d * 0.3,
            rotate: (i: number) => (i % 2 ? 7 : -7),
            x: (i: number, t: HTMLElement) => (cx(t) - aX()) * (0.2 + (1 - TILES[i].d) * 0.6),
            y: (i: number, t: HTMLElement) => (cy(t) - aY()) * (0.2 + (1 - TILES[i].d) * 0.6),
            duration: 1.8,
            ease: "power2.inOut",
          }, 0.1)
          .to(actor, { scale: 1.06, duration: 2 }, 0)
          .fromTo(all(".ld-cap-2"), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: "power2.out" }, 1.1);

        tl.fromTo(phone, { y: () => window.innerHeight * 0.95, rotate: -9, scale: 0.88 }, { y: 0, rotate: desktop ? -3 : 0, scale: 1, duration: 1.7, ease: "power3.out" }, 1.9)
          .to(actor, desktop
            ? { x: () => window.innerWidth * 0.05, y: () => -window.innerHeight * 0.02, scale: 0.92, duration: 2, ease: "power2.inOut" }
            : { y: () => -window.innerHeight * 0.56, scale: 0.42, autoAlpha: 0.92, duration: 2, ease: "power2.inOut" }, 2.2);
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
        let lastN = -1;
        const countEl = all(".ld-count")[0];
        const meterEl = all(".ld-meter u")[0] as HTMLElement | undefined;
        tl.eventCallback("onUpdate", () => {
          const t = tl.time();
          const n = arrival.filter((a) => t >= a).length;
          if (n !== lastN) {
            lastN = n;
            if (countEl) countEl.textContent = `${n}/${TILES.length}`;
            if (meterEl) meterEl.style.transform = `scaleX(${n / TILES.length})`;
          }
        });
        tl.to(all(".ld-cap-2"), { autoAlpha: 0, y: -30, duration: 0.6, ease: "power2.in" }, 6.2);

        tl.to(phone, { y: () => -window.innerHeight * 0.3, scale: 0.55, rotate: 14, autoAlpha: 0, duration: 1.4, ease: "power2.in" }, 6.7)
          .to(actor, desktop
            ? { rotate: -6, x: 0, y: () => window.innerHeight * 0.04, scale: 1.24, duration: 1.6, ease: "power2.inOut" }
            : { rotate: -5, y: () => -window.innerHeight * 0.12, scale: 0.92, duration: 1.6, ease: "power2.inOut" }, 7)
          .to(actor, { rotate: 4, duration: 1.6, ease: "sine.inOut" }, 8.7)
          .to(all(".ld-word"), { yPercent: -70, autoAlpha: 0, duration: 1.8, ease: "power2.in" }, 6.9)
          .to(all(".ld-haze"), { opacity: 1, duration: 3 }, 7.2)
          .to(all(".ld-vig"), { opacity: 0.45, duration: 2 }, 7.2)
          .fromTo(all(".ld-cap-3"), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: "power2.out" }, 7.8);

        all(".ld-cloud").forEach((c) => {
          const kind = c.dataset.kind;
          const top = Number(c.dataset.t);
          const h = Number(c.dataset.h);
          const k = Number(c.dataset.k || 0);
          if (!desktop && kind === "rush" && k > 0.45) return;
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
        all(".ld-streak").forEach((s, idx) => {
          if (!desktop && idx >= 18) return;
          const k = Number(s.dataset.k || 0);
          tl.fromTo(s, { y: 0, scaleY: 1.2, autoAlpha: 0 }, { y: () => -window.innerHeight * 1.7, scaleY: 3.8, autoAlpha: Number(s.dataset.o || 0.5), duration: 1.9, ease: "none" }, 7.2 + k * 3.4);
        });
        tl.to(actor, { y: "+=" + Math.round(window.innerHeight * 0.1), scale: desktop ? 1.05 : 0.78, duration: 3, ease: "power1.inOut" }, 8.8);

        tl.to(actor, { autoAlpha: 0, duration: 1, ease: "power2.in" }, 11.2)
          .to(all(".ld-cap-3"), { autoAlpha: 0, y: -30, duration: 0.7, ease: "power2.in" }, 11.1);
        if (desktop) {
          tl.fromTo(all(".ld-flash"), { clipPath: "circle(0% at 50% 55%)", opacity: 1 }, { clipPath: "circle(150% at 50% 55%)", duration: 1.5, ease: "power2.in" }, 11.2);
        } else {
          tl.fromTo(all(".ld-flash"), { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 1.2, ease: "power2.out" }, 11.2);
        }
        tl.fromTo(all(".ld-welcome"), { autoAlpha: 0, y: 36, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.9, ease: "power3.out" }, 12.2)
          .to({}, { duration: 0.3 }, 13.4);
      };
      mm.add("(min-width: 900px)", () => buildHero(true));
      // Mobile (< 900px): Apple-grade iOS sheet-over-card scroll transition + live kinetic cascade (zero dead scroll, zero overlaps).
      mm.add("(max-width: 899px)", () => {
        // 1. Hero card recedes smoothly in depth as user swipes up into "How it reads"
        const mobHeroTl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.25 },
        });
        mobHeroTl
          .to(actor, { y: -56, scale: 0.82, rotate: -6 }, 0)
          .to(all(".ld-copy"), { y: -30, autoAlpha: 0.2 }, 0)
          .to(all(".ld-mob-seam-beam"), { scaleX: 1, opacity: 1 }, 0.15)
          .to(hero, { scale: 0.94, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }, 0.2);

        // 2. "How it reads" sheet rises over the receding hero with luminous entrance
        const howEl = all(".ld-steps")[0];
        if (howEl) {
          gsap.fromTo(
            howEl,
            { y: 52, scale: 0.97 },
            {
              y: 0,
              scale: 1,
              ease: "none",
              scrollTrigger: { trigger: howEl, start: "top 96%", end: "top 40%", scrub: 0.28 },
            },
          );
        }

        // 3. Phone showcase inside #how rotates smoothly into upright focus on scroll
        const stepPhone = all(".ld-steps-r .ld-phone")[0];
        if (stepPhone) {
          gsap.fromTo(
            stepPhone,
            { y: 56, rotate: -7, scale: 0.9, autoAlpha: 0.65 },
            {
              y: 0,
              rotate: 0,
              scale: 1,
              autoAlpha: 1,
              ease: "none",
              scrollTrigger: { trigger: stepPhone, start: "top 95%", end: "top 42%", scrub: 0.3 },
            },
          );
        }

        // 4. Sticky stacked wallet cards stay crisp & readable — gentle depth dim only after next card climbs halfway over
        const stackCards = all(".ld-scard");
        stackCards.forEach((card, i) => {
          if (i < stackCards.length - 1) {
            gsap.to(card, {
              scale: 0.95 - (stackCards.length - 2 - i) * 0.012,
              filter: "brightness(0.84)",
              ease: "none",
              scrollTrigger: {
                trigger: stackCards[i + 1],
                start: "top 58%",
                end: "top 18%",
                scrub: 0.25,
              },
            });
          }
        });
      });

      /* ---- Pointer: depth parallax, magnetic buttons, centered spotlight + precision cursor ring ---- */
      mm.add("(pointer: fine)", () => {
        const pops = all(".ld-tile-pop");
        const sets = pops.map((p, i) => ({ x: gsap.quickTo(p, "x", { duration: 0.75, ease: "power3" }), y: gsap.quickTo(p, "y", { duration: 0.75, ease: "power3" }), d: TILES[i].d }));
        const ap = all(".ld-actor-pop")[0];
        const ax = gsap.quickTo(ap, "x", { duration: 0.85, ease: "power3" });
        const ay = gsap.quickTo(ap, "y", { duration: 0.85, ease: "power3" });
        const glow = all(".ld-glow")[0];
        const ring = all(".ld-cursor-ring")[0];
        if (glow) gsap.set(glow, { xPercent: -50, yPercent: -50 });
        if (ring) gsap.set(ring, { xPercent: -50, yPercent: -50 });
        const gx = glow ? gsap.quickTo(glow, "x", { duration: 0.42, ease: "power3.out" }) : null;
        const gy = glow ? gsap.quickTo(glow, "y", { duration: 0.42, ease: "power3.out" }) : null;
        const rx = ring ? gsap.quickTo(ring, "x", { duration: 0.14, ease: "power3.out" }) : null;
        const ry = ring ? gsap.quickTo(ring, "y", { duration: 0.14, ease: "power3.out" }) : null;
        let glowShown = false;
        const move = (e: PointerEvent) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          sets.forEach((s) => { s.x(nx * -38 * s.d); s.y(ny * -28 * s.d); });
          ax(nx * 20);
          ay(ny * 12);
          gx?.(e.clientX);
          gy?.(e.clientY);
          rx?.(e.clientX);
          ry?.(e.clientY);
          if (!glowShown) {
            glowShown = true;
            if (glow) gsap.to(glow, { opacity: 0.85, duration: 0.4, overwrite: "auto" });
            if (ring) gsap.to(ring, { opacity: 1, duration: 0.25, overwrite: "auto" });
          }
        };
        const leave = () => {
          glowShown = false;
          if (glow) gsap.to(glow, { opacity: 0, duration: 0.4, overwrite: "auto" });
          if (ring) gsap.to(ring, { opacity: 0, duration: 0.25, overwrite: "auto" });
        };
        window.addEventListener("pointermove", move, { passive: true });
        document.addEventListener("pointerleave", leave);

        const cleanups: Array<() => void> = [];
        const onDown = () => { if (ring) ring.classList.add("is-press"); };
        const onUp = () => { if (ring) ring.classList.remove("is-press"); };
        window.addEventListener("pointerdown", onDown, { passive: true });
        window.addEventListener("pointerup", onUp, { passive: true });
        cleanups.push(() => {
          window.removeEventListener("pointerdown", onDown);
          window.removeEventListener("pointerup", onUp);
        });

        all(".ld-btn, .ld-btn-walkthrough").forEach((b) => {
          const mx = gsap.quickTo(b, "x", { duration: 0.32, ease: "power3.out" });
          const my = gsap.quickTo(b, "y", { duration: 0.32, ease: "power3.out" });
          const onMove = (e: PointerEvent) => {
            const r = b.getBoundingClientRect();
            mx((e.clientX - (r.left + r.width / 2)) * 0.28);
            my((e.clientY - (r.top + r.height / 2)) * 0.36);
          };
          const onEnter = () => { if (ring) ring.classList.add("is-hover"); };
          const onLeave = () => {
            mx(0);
            my(0);
            if (ring) ring.classList.remove("is-hover");
          };
          b.addEventListener("pointermove", onMove);
          b.addEventListener("pointerenter", onEnter);
          b.addEventListener("pointerleave", onLeave);
          cleanups.push(() => {
            b.removeEventListener("pointermove", onMove);
            b.removeEventListener("pointerenter", onEnter);
            b.removeEventListener("pointerleave", onLeave);
          });
        });

        // True 3D perspective tilt + live specular spotlight tracking on cards & tiles
        all(".ld-tile-in, .ld-hero-pillars > div, .ld-dcard, .ld-num").forEach((card) => {
          gsap.set(card, { transformPerspective: 760, transformStyle: "preserve-3d" });
          const rX = gsap.quickTo(card, "rotationX", { duration: 0.3, ease: "power3.out" });
          const rY = gsap.quickTo(card, "rotationY", { duration: 0.3, ease: "power3.out" });
          const sc = gsap.quickTo(card, "scale", { duration: 0.3, ease: "power3.out" });
          const maxTilt = card.classList.contains("ld-tile-in") ? 14 : 9;
          const onEnter = () => {
            if (ring) ring.classList.add("is-hover");
            sc(card.classList.contains("ld-tile-in") ? 1.07 : 1.03);
          };
          const onMoveCard = (e: PointerEvent) => {
            const r = card.getBoundingClientRect();
            const px = (e.clientX - r.left) / Math.max(1, r.width);
            const py = (e.clientY - r.top) / Math.max(1, r.height);
            card.style.setProperty("--sx", `${(px * 100).toFixed(1)}%`);
            card.style.setProperty("--sy", `${(py * 100).toFixed(1)}%`);
            rY((px - 0.5) * maxTilt * 2);
            rX((0.5 - py) * maxTilt * 2);
          };
          const onLeave = () => {
            rX(0);
            rY(0);
            sc(1);
            if (ring) ring.classList.remove("is-hover");
          };
          card.addEventListener("pointerenter", onEnter);
          card.addEventListener("pointermove", onMoveCard as EventListener, { passive: true });
          card.addEventListener("pointerleave", onLeave);
          cleanups.push(() => {
            card.removeEventListener("pointerenter", onEnter);
            card.removeEventListener("pointermove", onMoveCard as EventListener);
            card.removeEventListener("pointerleave", onLeave);
          });
        });

        all(".ld-nav button, .ld-qa button, .ld-skip-intro").forEach((elItem) => {
          const onEnter = () => { if (ring) ring.classList.add("is-hover"); };
          const onLeave = () => { if (ring) ring.classList.remove("is-hover"); };
          elItem.addEventListener("pointerenter", onEnter);
          elItem.addEventListener("pointerleave", onLeave);
          cleanups.push(() => {
            elItem.removeEventListener("pointerenter", onEnter);
            elItem.removeEventListener("pointerleave", onLeave);
          });
        });
        return () => {
          window.removeEventListener("pointermove", move);
          document.removeEventListener("pointerleave", leave);
          cleanups.forEach((c) => c());
        };
      });

      /* =====================================================================
         II · CLARITY: three steps on a swaying phone (desktop pinned only)
         ===================================================================== */
      mm.add("(min-width: 900px) and (pointer: fine)", () => {
        const steps = gsap.timeline({
          defaults: { ease: "power2.inOut" },
          scrollTrigger: { trigger: ".ld-steps", start: "top top", end: "+=280%", pin: true, scrub: 0.3, anticipatePin: 1 },
        });
        gsap.set(all(".ld-step-copy:not(:first-child)"), { autoAlpha: 0, y: 50 });
        gsap.set(all(".ld-scr-wrap:not(.ld-scr-first)"), { autoAlpha: 0, scale: 0.94 });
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
        all(".ld-drift").forEach((d, i) => {
          gsap.fromTo(d, { y: 120 + i * 30, autoAlpha: 0 }, { y: -140 - i * 50, autoAlpha: 1, ease: "none", scrollTrigger: { trigger: ".ld-steps", start: "top top", end: "+=280%", scrub: 0.6 } });
        });
      });

      /* ---- Statement: words light up as you read ---- */
      gsap.fromTo(all(".ld-statement .ld-w"), { opacity: 0.12, y: 14 }, {
        opacity: 1, y: 0, stagger: 0.12, ease: "none",
        scrollTrigger: { trigger: ".ld-statement", start: "top 72%", end: "bottom 58%", scrub: 0.35 },
      });

      /* =====================================================================
         III · CRAFT: a deck of cards that stack, each one laid over the last
         ===================================================================== */
      mm.add("(min-width: 900px)", () => {
        const cards = all(".ld-dcard");
        const n = cards.length;
        const label = all(".ld-deck-count b")[0];
        gsap.set(cards.slice(1), { yPercent: 118, rotate: 3.5 });
        gsap.set(cards.slice(1).map((c) => c.querySelector(".ld-dcard-glyph")), { scale: 0.7, autoAlpha: 0, rotate: -10 });
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: ".ld-deck", start: "top top", end: `+=${n * 85}%`, pin: true, scrub: 0.4, anticipatePin: 1 },
        });
        cards.forEach((c, i) => {
          if (!i) return;
          tl.to(c, { yPercent: 0, rotate: 0, duration: 1, ease: "power2.out" }, i - 1)
            .to(cards[i - 1], { scale: 0.93, yPercent: -5, duration: 1, ease: "power2.out" }, i - 1)
            .to(cards[i - 1].querySelector(".ld-dcard-shade"), { opacity: 0.55, duration: 1, ease: "power2.out" }, i - 1)
            .to(c.querySelector(".ld-dcard-glyph"), { scale: 1, autoAlpha: 1, rotate: 0, duration: 0.7, ease: "back.out(1.6)" }, i - 0.45);
        });
        tl.eventCallback("onUpdate", () => {
          const idx = Math.min(n - 1, Math.round(tl.time()));
          if (label) label.textContent = String(idx + 1).padStart(2, "0");
        });
        tl.to({}, { duration: 0.35 }, n - 1);
      });

      /* ---- IV · PROOF: counters ---- */
      all("[data-count]").forEach((node) => {
        const target = Number(node.dataset.count);
        const o = { v: 0 };
        gsap.to(o, { v: target, duration: 1.8, ease: "power2.out", scrollTrigger: { trigger: node, start: "top 85%", once: true }, onUpdate: () => { node.textContent = String(Math.round(o.v)); } });
      });
      gsap.from(all(".ld-num"), { y: 74, scale: 0.94, autoAlpha: 0, stagger: 0.14, duration: 0.95, ease: "power4.out", scrollTrigger: { trigger: ".ld-nums", start: "top 82%" } });
      gsap.from(all(".ld-squircle"), { scale: 0.3, rotate: -14, autoAlpha: 0, stagger: 0.09, duration: 0.8, ease: "back.out(1.7)", scrollTrigger: { trigger: ".ld-legends", start: "top 75%" } });
      all(".ld-squircle").forEach((sq) => gsap.to(sq, { y: "random(-7,7)", rotation: "random(-4,4)", duration: "random(2,3.4)", ease: "sine.inOut", yoyo: true, repeat: -1 }));
      gsap.from(all(".ld-legend-note"), { y: 34, autoAlpha: 0, duration: 0.85, ease: "power3.out", scrollTrigger: { trigger: ".ld-legend-note", start: "top 90%" } });

      /* ---- Masked headline reveals + cinematic depth reveals ---- */
      all(".ld-split").forEach((h) => {
        gsap.from(h.querySelectorAll(".ld-mask-in"), { yPercent: 118, skewY: 3, duration: 1.05, stagger: 0.065, ease: "power4.out", scrollTrigger: { trigger: h, start: "top 86%" } });
      });
      all(".ld-reveal").forEach((r) => {
        gsap.from(r, { y: 64, scale: 0.96, autoAlpha: 0, duration: 0.95, ease: "power4.out", scrollTrigger: { trigger: r, start: "top 88%" } });
      });

      /* ---- VII · BEGIN: phones fan out, tiles rise ---- */
      gsap.fromTo(all(".ld-fan .ld-phone"), { y: 160, rotate: 0, x: 0, autoAlpha: 0.2 }, {
        y: (i: number) => Math.abs(i - 2) * 26, rotate: (i: number) => (i - 2) * 7, x: (i: number) => (i - 2) * 6, autoAlpha: 1, ease: "none", stagger: 0.03,
        scrollTrigger: { trigger: ".ld-cta", start: "top 80%", end: "center 55%", scrub: 0.35 },
      });
      all(".ld-rise").forEach((r, i) => {
        gsap.fromTo(r, { y: 120, autoAlpha: 0 }, { y: -160 - i * 30, autoAlpha: 1, ease: "none", scrollTrigger: { trigger: ".ld-cta", start: "top 90%", end: "bottom 30%", scrub: 0.45 } });
      });

      /* ---- Footer: wordmark rises, then the end credits ---- */
      gsap.from(all(".ld-foot-word"), { yPercent: 40, autoAlpha: 0, ease: "none", scrollTrigger: { trigger: ".ld-footer", start: "top 90%", end: "bottom bottom", scrub: 0.35 } });
      gsap.from(all(".ld-credits > *"), { y: 22, autoAlpha: 0, stagger: 0.25, duration: 1, ease: "power3.out", scrollTrigger: { trigger: ".ld-credits", start: "top 96%" } });
    }, el);

    const prefetchDesk = () => {
      void import("../components/OverviewWorkspace");
      void fetch("/data/meta.json").catch(() => undefined);
      void fetch("/data/snapshot.json").catch(() => undefined);
    };
    const idleWin = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
    const idleId = typeof idleWin.requestIdleCallback === "function"
      ? idleWin.requestIdleCallback(prefetchDesk, { timeout: 1500 })
      : window.setTimeout(prefetchDesk, 800);

    return () => {
      if (typeof idleWin.requestIdleCallback === "function" && typeof (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback === "function") {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
      } else {
        window.clearTimeout(idleId);
      }
      mm?.revert();
      ctx.revert();
      if (lenis) {
        gsap.ticker.remove(tick);
        lenis.destroy();
      }
      lenisRef.current = null;
      document.body.style.overflow = "";
    };
  }, []);

  const go = (id: string) => {
    setMenu(false);
    const target = id === "top" ? 0 : document.getElementById(id);
    if (target === null) return;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { duration: 1.8 });
    else if (target === 0) window.scrollTo(0, 0);
    else (target as HTMLElement).scrollIntoView({ behavior: "auto" });
  };

  /** Enter the desk: an iris opens from the click, then the dashboard reveals itself from the other side. */
  const enter = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const portal = portalRef.current;
    if (!portal || reduceRef.current) return;
    e.preventDefault();
    const x = e.clientX || window.innerWidth / 2;
    const y = e.clientY || window.innerHeight / 2;
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    lenisRef.current?.stop();
    gsap.fromTo(portal, { clipPath: `circle(0px at ${x}px ${y}px)`, autoAlpha: 1 }, {
      clipPath: `circle(${Math.ceil(r)}px at ${x}px ${y}px)`,
      duration: 0.32,
      ease: "power2.in",
      onComplete: () => {
        try { sessionStorage.setItem("cx.portal", "1"); } catch { /* storage blocked */ }
        window.scrollTo(0, 0);
        navigate("/desk");
      },
    });
  };

  const skipIntro = () => go("how");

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
      <div className="ld-pbar" aria-hidden="true"><i /></div>
      <div className="ld-glow" aria-hidden="true" />
      <div className="ld-cursor-ring" aria-hidden="true" />
      <div className="ld-portal" ref={portalRef} aria-hidden="true" />

      <div className="ld-load" role="status" aria-label="Loading">
        <span className="ld-load-brand"><Logo /> Caveat Emptor</span>
        <span className="ld-load-n">0%</span>
      </div>

      <nav className="ld-rail" aria-label="Chapters">
        {CHAPTERS.map((c, i) => (
          <button key={c.id} data-id={c.id} data-active={i === 0 ? "1" : "0"} onClick={() => go(c.id)} aria-label={`${c.n}. ${c.label}`}>
            <span>{c.label}</span><i>{c.n}</i>
          </button>
        ))}
      </nav>

      <header className="ld-header">
        <Link to="/" className="ld-brand" aria-label="Caveat Emptor home"><Logo /><span>Caveat Emptor</span></Link>
        <nav className={`ld-nav ${menu ? "is-open" : ""}`} aria-label="Primary">
          <button onClick={() => go("how")}>How it reads</button>
          <button onClick={() => go("inside")}>Craft</button>
          <button onClick={() => go("proof")}>Proof</button>
          <button onClick={() => go("faq")}>Questions</button>
        </nav>
        <div className="ld-head-r">
          <small>{HERO.note}</small>
          <button className="ld-burger" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{menu ? "Close" : "Menu"}</button>
        </div>
      </header>

      <main id="ld-main">
        {/* Mobile-only Cinematic Orbital Hero Stage (desktop keeps exact #top hero below) */}
        <MobileHeroStage onEnter={enter} />

        {/* ---------------- I · Arrival ---------------- */}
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

          {/* Mobile-only live ticker marquee & luminous horizon seam beam */}
          <div className="ld-mob-marquee" aria-hidden="true">
            <div className="ld-mob-marquee-track">
              <span>NIFTY 500 <b>•</b> Market Mood <b>•</b> Stock Scorecard <b>•</b> Plain-English Scan <b>•</b> Smart Money <b>•</b> Paper Risk <b>•</b>&nbsp;</span>
              <span>NIFTY 500 <b>•</b> Market Mood <b>•</b> Stock Scorecard <b>•</b> Plain-English Scan <b>•</b> Smart Money <b>•</b> Paper Risk <b>•</b>&nbsp;</span>
            </div>
          </div>
          <div className="ld-mob-seam-beam" aria-hidden="true" />

          <div className="ld-copy">
            <span className="ld-chip">{HERO.chip}</span>
            <h1>{HERO.title[0]} <span className="ld-serif">{HERO.title[1]}</span></h1>
            <p>{HERO.sub}</p>
            <div className="ld-cta-row">
              <Link className="ld-btn" to="/desk" onClick={enter}>{HERO.cta}</Link>
              <button type="button" className="ld-btn-walkthrough" onClick={() => go("how")}>
                <span className="ld-wk-dot" aria-hidden="true" />
                <span>Take the walkthrough</span>
                <span className="ld-wk-arrow" aria-hidden="true">↓</span>
              </button>
            </div>
            <div className="ld-hero-pillars" aria-label="Core capabilities">
              <div>
                <strong className="num">500</strong>
                <span>NIFTY Equities</span>
                <small>Live breadth &amp; heatmap</small>
              </div>
              <div>
                <strong className="num">1Y</strong>
                <span>OHLCV + Signals</span>
                <small>RSI, SMA, ATR &amp; MACD</small>
              </div>
              <div>
                <strong className="num">0</strong>
                <span>Trackers · Free</span>
                <small>Browser-local paper risk</small>
              </div>
            </div>
          </div>

          <div className="ld-cap ld-cap-2">
            <span className="ld-eyebrow">{CAPS.two.eyebrow}</span>
            <h2>{CAPS.two.title[0]} <span className="ld-serif">{CAPS.two.title[1]}</span></h2>
            <p>{CAPS.two.body}</p>
          </div>
          <div className="ld-cap ld-cap-3">
            <span className="ld-eyebrow">{CAPS.three.eyebrow}</span>
            <h2><span className="ld-serif">{CAPS.three.title}</span></h2>
          </div>

          <div className="ld-actor">
            <CatDialogue />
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
                  <div className="ld-tile-in" data-depth={t.d < 0.7 ? "far" : "near"}>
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
          <button className="ld-skip-intro" onClick={skipIntro}>Skip intro <i aria-hidden="true">↓</i></button>
          <div className="ld-flash" aria-hidden="true" />
          <div className="ld-welcome" aria-hidden="true"><span>{CAPS.welcome[0]}</span><strong>{CAPS.welcome[1]}</strong></div>
        </section>

        {/* Mobile-only Interactive Playground (Mood Simulator + 1-Tap Scanner) */}
        <MobileWelcomeExperience />

        {/* Mobile-only Cinematic Finale (replaces monotonous lower sections & mini-phone fan) */}
        <MobileWelcomeFinale onEnter={enter} />

        {/* ---------------- II · Clarity ---------------- */}
        <section className="ld-steps" id="how">
          <div className="ld-steps-glow" aria-hidden="true" />
          <div className="ld-drifts" aria-hidden="true">
            {DRIFT.map((g, i) => (
              <span className="ld-drift" key={g} style={{ left: `${[58, 90, 66, 84][i]}%`, top: `${[62, 22, 20, 70][i]}%` }}><TileGlyph kind={g} /></span>
            ))}
          </div>
          <div className="ld-steps-in">
            <div className="ld-steps-l">
              <p className="ld-eyebrow">{STEPS.eyebrow}</p>
              <div className="ld-step-stack">
                {STEPS.items.map((s) => (
                  <div className="ld-step-copy" key={s.n}>
                    <span className="ld-step-n">Step {s.n}</span>
                    <h2>{s.title}</h2>
                    <p>{s.body}</p>
                  </div>
                ))}
              </div>
              <div className="ld-progress" aria-hidden="true"><i /></div>
              <div className="ld-dots" aria-hidden="true"><b /><b /><b /></div>
            </div>
            <div className="ld-steps-r">
              <div className="ld-steps-phone">
                <Phone>
                  <div className="ld-scr-wrap ld-scr-first"><ScreenBreadth /></div>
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
          <h2><Words text={STATEMENT.a} /></h2>
          <h2><Words text="Caveat Emptor shows you" /><Words text="where it came from, and when." accent /></h2>
          <p className="ld-fine">{STATEMENT.note}</p>
        </section>

        {/* ---------------- III · Craft: the deck ---------------- */}
        <section className="ld-deck" id="inside">
          <div className="ld-deck-in">
            <div className="ld-deck-head">
              <div>
                <p className="ld-eyebrow">{DECK.eyebrow}</p>
                <h2 className="ld-split"><Split text={DECK.title[0]} /> <span className="ld-serif"><Split text={DECK.title[1]} /></span></h2>
              </div>
              <p className="ld-deck-count" aria-hidden="true"><b>01</b> / {String(DECK.cards.length).padStart(2, "0")}</p>
            </div>
            <div className="ld-deck-stack">
              {DECK.cards.map((c, i) => (
                <article className="ld-dcard" key={c.tag} style={{ zIndex: i + 1 }}>
                  <span className="ld-dcard-shade" aria-hidden="true" />
                  <div className="ld-dcard-vis">
                    <span className="ld-dcard-ring" aria-hidden="true" />
                    <span className="ld-dcard-glyph"><TileGlyph kind={c.glyph as Glyph} /></span>
                    <span className="ld-dcard-idx">0{i + 1}</span>
                  </div>
                  <div className="ld-dcard-body">
                    <span className="ld-pill">{c.tag}</span>
                    <h3>{c.title}</h3>
                    <p>{c.blurb}</p>
                    <dl>
                      {c.facts.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
                    </dl>
                    <Link className="ld-btn ld-btn-ghost" to={c.to}>{c.cta}</Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- IV · Proof ---------------- */}
        <section className="ld-nums" id="proof">
          <p className="ld-eyebrow ld-nums-eyebrow">{PROOF.eyebrow}</p>
          {PROOF.items.map(([label, n]) => (
            <div className="ld-num" key={label}><small>{label}</small><strong data-count={n}>0</strong></div>
          ))}
          <p className="ld-fine ld-nums-note">{PROOF.note}</p>
        </section>

        <section className="ld-legends" id="indices">
          <p className="ld-eyebrow">{INDICES.eyebrow}</p>
          <ul>
            {INDEX_NAMES.map((n, i) => (
              <li key={n}>
                <span className="ld-squircle" aria-hidden="true">{INDEX_SHORT[i]}</span>
                <h3>{n}{i < INDEX_NAMES.length - 1 ? "," : ""}</h3>
              </li>
            ))}
          </ul>
          <h4 className="ld-legend-note">{INDICES.note}</h4>
          <Link className="ld-btn ld-btn-ghost" to="/markets">{INDICES.cta}</Link>
        </section>

        {/* ---------------- V · Questions ---------------- */}
        <section className="ld-faq" id="faq">
          <div className="ld-faq-head">
            <h2 className="ld-split"><Split text={FAQ.title} /></h2>
            <small className="ld-reveal">{FAQ.items.length} questions, answered without spin.</small>
          </div>
          <div className="ld-faq-list">
            {FAQ.items.map((f, i) => (
              <div className={`ld-qa ld-reveal ${open === i ? "is-open" : ""}`} key={f.q}>
                <button aria-expanded={open === i} aria-controls={`ld-a-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
                  <span>{f.q}</span><i aria-hidden="true" />
                </button>
                <div className="ld-a" id={`ld-a-${i}`} role="region"><p>{f.a}</p></div>
              </div>
            ))}
          </div>
          <Link className="ld-btn ld-btn-ghost" to="/research">{FAQ.cta}</Link>
        </section>

        {/* ---------------- VII · Begin ---------------- */}
        <section className="ld-cta" id="begin">
          <div className="ld-rises" aria-hidden="true">
            {TILES.slice(0, 6).map((t, i) => (
              <div className="ld-rise" key={t.id} style={{ left: `${8 + i * 16}%` }}>
                <div className="ld-tile-in"><b>{t.label}</b><div className="ld-glyph"><TileGlyph kind={t.glyph} /></div><small>{t.sub}</small></div>
              </div>
            ))}
          </div>
          <span className="ld-cta-eyebrow">NIFTY 500 · Free · Zero Trackers</span>
          <h2 className="ld-split"><Split text={CTA.title[0]} /> <span className="ld-serif"><Split text={CTA.title[1]} /></span></h2>
          <p className="ld-cta-sub ld-reveal">
            Market Mood, 1-Card Stock Scorecards, Plain-English Scans &amp; Smart Money Flow — built on one calm, fast surface.
          </p>
          <div className="ld-cta-actions ld-reveal">
            <Link className="ld-btn" to="/desk" onClick={enter}>{CTA.cta}</Link>
            <a className="ld-btn-walkthrough" href="/pro/">
              <span className="ld-wk-dot" aria-hidden="true" />
              <span>Claim Founding Access (₹0)</span>
            </a>
          </div>
          <div className="ld-fan" aria-hidden="true">
            <Phone><ScreenMood /></Phone>
            <Phone><ScreenSignal /></Phone>
            <Phone className="ld-fan-center"><ScreenScorecard /></Phone>
            <Phone><ScreenBreadth /></Phone>
            <Phone><ScreenSmartMoney /></Phone>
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
            <Link to="/top-movers">Top movers</Link><Link to="/portfolio">Portfolio</Link><a href="/tools/">Calculators</a><a href="/lists/">Market lists</a><a href="/recaps/">Daily recaps</a><a href="/guides/">Guides</a>
          </div>
          <div>
            <h5>Project</h5>
            <Link to="/about#team">The founders</Link>
            <a href="/pro/">Founding access</a>
            <a href="/tools/embed/">Embed badge</a>
            <Link to="/privacy">Privacy &amp; Terms</Link>
          </div>
        </div>
        <p className="ld-fine ld-disclaimer">{FOOT.disclaimer}</p>
        <p className="ld-fine">{FOOT.built}</p>
        <div className="ld-credits">
          <p>{FOOT.credits[0]}</p>
          <p className="ld-serif">{FOOT.credits[1]}</p>
          <small>{FOOT.sign}</small>
        </div>
        <div className="ld-foot-word" aria-hidden="true">Caveat Emptor</div>
      </footer>
    </div>
  );
}

export default Landing;
