import type { Glyph } from "./tileData";

/**
 * The founders, in one place. Every fact here comes from the About page that
 * already shipped; only the phrasing is new. Edit freely.
 */
export interface Founder {
  key: string;
  initials: string;
  name: string;
  first: string;
  chapter: string;
  pill: string;
  role: string;
  bio: string;
  ownership: { title: string; body: string }[];
  tags: string[];
  /** Things worth asking about: they cycle when the portrait is clicked (an easter egg). */
  asks: string[];
  orbit: Glyph[];
  signature: string;
  links: { label: string; href: string; kind: "mail" | "ext" }[];
}

export const FOUNDERS: Founder[] = [
  {
    key: "vidit",
    initials: "VP",
    name: "Vidit Pandey",
    first: "Vidit",
    chapter: "I · Architecture & Systems",
    pill: "Owner",
    role: "Lead Systems Architect & Core Platform Engineer",
    bio: "Vidit designed and built the machinery beneath Caveat Emptor: the asynchronous FastAPI ingestion runtime, SQLite WAL persistence, sequence-numbered WebSocket delta sync and the monotonic quote-freshness state machine. He also wrote the HTML5 Canvas charting engine, the squarified sector treemap and the Vercel Edge deployment pipeline.",
    ownership: [
      { title: "Streaming & state", body: "Async FastAPI, SQLite WAL persistence, WebSocket sequence-sync and circuit breakers." },
      { title: "Data & freshness", body: "The NSE end-of-day bhavcopy pipeline, a monotonic freshness state machine and a Yahoo edge proxy." },
      { title: "Canvas & infrastructure", body: "A Canvas 2D OHLCV and MACD engine, the treemap renderer and Vercel CI/CD." },
    ],
    tags: ["Systems architecture", "Async streaming & WAL", "Canvas 2D engine"],
    asks: ["the freshness state machine", "why the database runs in WAL mode", "how the treemap is squarified"],
    orbit: ["hist", "range", "stamp"],
    signature: "M4 36 C 14 6, 26 6, 28 30 C 29 40, 36 40, 42 24 C 46 14, 52 18, 50 30 C 56 38, 70 8, 82 26 C 90 38, 100 14, 118 22 C 130 28, 140 34, 176 14",
    links: [
      { label: "Email Vidit", href: "mailto:alllovevidit@gmail.com", kind: "mail" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/vidit-pandey-095194309/", kind: "ext" },
      { label: "GitHub", href: "https://github.com/alllovevidit-jpg", kind: "ext" },
    ],
  },
  {
    key: "vedant",
    initials: "VT",
    name: "Vedant Shekhar Tripathi",
    first: "Vedant",
    chapter: "II · Analytics & Product QA",
    pill: "Co-owner",
    role: "Co-Architect · Quantitative Analytics, Risk & QA",
    bio: "Vedant co-architected the NIFTY 500 sector taxonomy, the quantitative indicator verification and the walk-forward backtesting engine, complete with Indian statutory cost modelling: STT, exchange fees, stamp duty and SEBI charges. He also leads ATR-normalised position sizing, WCAG 2.1 AA accessibility and cross-viewport QA.",
    ownership: [
      { title: "Taxonomy & data", body: "GICS-aligned NIFTY 500 sector mapping, constituent validation and end-of-day QA." },
      { title: "Quant & backtest", body: "Walk-forward next-open execution, the NSE and STT cost model, and ATR risk sizing." },
      { title: "Accessibility & QA", body: "WCAG 2.1 AA contrast audits, keyboard-only flows and mobile viewport QA." },
    ],
    tags: ["Quantitative validation", "Walk-forward risk", "WCAG AA & QA"],
    asks: ["walk-forward, next-open execution", "how Indian trading costs are modelled", "what ATR-normalised sizing means"],
    orbit: ["check", "gauge", "cross"],
    signature: "M4 30 C 16 40, 24 10, 34 22 C 40 30, 46 36, 54 20 L 60 12 C 62 28, 70 40, 84 24 C 94 12, 102 38, 118 26 C 132 16, 150 30, 176 22",
    links: [
      { label: "Email Vedant", href: "mailto:vedantshekhartripathi@gmail.com", kind: "mail" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/vedant-shekhar-tripathi-b808b4358/", kind: "ext" },
    ],
  },
];

export const LEDGER: [string, string][] = [
  ["Core engine", "FastAPI + WebSocket"],
  ["Universe", "500 NSE equities"],
  ["Interface", "React 19 + Canvas"],
  ["Telemetry", "Zero trackers"],
];
