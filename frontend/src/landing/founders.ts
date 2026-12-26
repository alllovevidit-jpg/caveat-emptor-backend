import type { Glyph } from "./tileData";

/**
 * The founders & shipped engineering ledger, in one editable place.
 * Every fact here reflects real code and workflows shipped in this repository.
 */
export interface ShippedItem {
  label: string;
  detail: string;
  tag: string;
}

export interface Founder {
  key: string;
  initials: string;
  accent: "cyan" | "emerald";
  name: string;
  first: string;
  handle: string;
  chapter: string;
  pill: string;
  role: string;
  bio: string;
  ownership: { title: string; body: string }[];
  shipped: ShippedItem[];
  stack: string[];
  tags: string[];
  /** Behind-the-scenes prompts cycled when clicking the portrait crest. */
  asks: string[];
  easterQuote: string;
  orbit: Glyph[];
  signature: string;
  links: { label: string; href: string; kind: "mail" | "ext" }[];
}

export interface MatrixItem {
  id: string;
  owner: "vidit" | "vedant" | "both";
  ownerLabel: string;
  area: string;
  title: string;
  detail: string;
  metric: string;
}

export interface BuildChapter {
  step: string;
  title: string;
  body: string;
  owner: string;
}

export const FOUNDERS: Founder[] = [
  {
    key: "vidit",
    initials: "VP",
    accent: "cyan",
    name: "Vidit Pandey",
    first: "Vidit",
    handle: "SYS://01 · ARCHITECT",
    chapter: "I · Architecture & Systems",
    pill: "Owner",
    role: "Lead Systems Architect & Core Platform Engineer",
    bio: "Vidit designed and built the machinery beneath Caveat Emptor: the asynchronous FastAPI ingestion runtime, SQLite WAL persistence, sequence-numbered WebSocket delta sync and the monotonic quote-freshness state machine. He also engineered the Canvas 2D charting engine, the squarified sector treemap, the Smart Money institutional flow pipeline, and the mobile-native UX suite.",
    ownership: [
      {
        title: "Streaming & persistence",
        body: "Async FastAPI runtime, SQLite WAL persistence, sequence-numbered WebSocket deltas, circuit breakers and zero-blocking EOD ingestion.",
      },
      {
        title: "Data provenance & freshness",
        body: "Monotonic quote-freshness state machine (Fyers · NSE · Yahoo), IST market-clock guards and automated daily bhavcopy/institutional workflows.",
      },
      {
        title: "Canvas 2D & mobile architecture",
        body: "Custom OHLCV/MACD Canvas engine, squarified sector heatmap, stacked mobile wallet cards, gesture drawers and 556-page static SEO build.",
      },
    ],
    shipped: [
      { label: "Market Mood Index Gauge", detail: "Multi-factor regime needle combining breadth, momentum and VIX stress.", tag: "Flagship" },
      { label: "Smart Money Flow Tracker", detail: "Automated FII/DII institutional flow script, GitHub Action & desk panel.", tag: "Pipeline" },
      { label: "Plain-English Scanner", detail: "Natural-language query parser translating everyday questions into NIFTY 500 filters.", tag: "Search" },
      { label: "Mobile-Native Interface", detail: "Dedicated phone layout, stacked cards, haptics, swipe drawers & Android scroll fixes.", tag: "UX" },
    ],
    stack: ["Python · FastAPI", "React 19 · TS", "SQLite WAL", "WebSockets", "Canvas 2D", "GSAP"],
    tags: ["Systems architecture", "Async streaming & WAL", "Canvas 2D engine"],
    asks: [
      "the monotonic freshness state machine",
      "why the database runs in WAL mode",
      "how the treemap is squarified",
      "building a zero-lag mobile scroll engine",
      "how plain-English queries become filters",
    ],
    easterQuote: "We didn't want another noisy ticker wall. Every number on this desk had to prove where it came from and when it arrived.",
    orbit: ["hist", "range", "stamp"],
    signature:
      "M4 36 C 14 6, 26 6, 28 30 C 29 40, 36 40, 42 24 C 46 14, 52 18, 50 30 C 56 38, 70 8, 82 26 C 90 38, 100 14, 118 22 C 130 28, 140 34, 176 14",
    links: [
      { label: "Email Vidit", href: "mailto:alllovevidit@gmail.com", kind: "mail" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/vidit-pandey-095194309/", kind: "ext" },
      { label: "GitHub", href: "https://github.com/alllovevidit-jpg", kind: "ext" },
    ],
  },
  {
    key: "vedant",
    initials: "VT",
    accent: "emerald",
    name: "Vedant Shekhar Tripathi",
    first: "Vedant",
    handle: "QNT://02 · RISK & QA",
    chapter: "II · Analytics & Product QA",
    pill: "Co-owner",
    role: "Co-Architect · Quantitative Analytics, Risk & QA",
    bio: "Vedant co-architected the NIFTY 500 sector taxonomy, quantitative indicator verification, and the walk-forward backtesting engine — complete with Indian statutory cost modelling for STT, exchange fees, stamp duty and SEBI charges. He leads ATR-normalised position sizing, the 1-card Stock Scorecard thesis logic, WCAG 2.1 AA accessibility, and cross-viewport product QA.",
    ownership: [
      {
        title: "Taxonomy & data integrity",
        body: "GICS-aligned NIFTY 500 sector mapping, constituent verification, symbol hygiene and daily end-of-day data sanity audits.",
      },
      {
        title: "Quant & realistic cost model",
        body: "Walk-forward next-open execution, NSE/STT/GST/DP/stamp-duty friction modelling, ATR-normalised sizing and Chandelier exit math.",
      },
      {
        title: "Accessibility & quality assurance",
        body: "WCAG 2.1 AA contrast & colour-blind mode audits, keyboard-only navigation flows, cross-device QA and product clarity reviews.",
      },
    ],
    shipped: [
      { label: "1-Card Stock Scorecard", detail: "Instant trend, momentum, volatility and risk synthesis inside every stock drawer.", tag: "Quant" },
      { label: "Indian Statutory Cost Model", detail: "Realistic STT, exchange, GST, stamp duty & SEBI charges inside backtests.", tag: "Backtest" },
      { label: "ATR Risk Sizing Engine", detail: "Paper portfolio position sizer anchored to volatility instead of gut feel.", tag: "Risk" },
      { label: "WCAG AA & QA Discipline", detail: "Colour-blind palettes, keyboard-first flows and rigorous mobile viewport checks.", tag: "Quality" },
    ],
    stack: ["Walk-Forward QA", "STT / GST Model", "ATR Sizing", "NIFTY 500 Map", "WCAG 2.1 AA", "Risk Analytics"],
    tags: ["Quantitative validation", "Walk-forward risk", "WCAG AA & QA"],
    asks: [
      "walk-forward, next-open execution",
      "how Indian trading costs are modelled",
      "what ATR-normalised sizing means",
      "why backtests lie without friction",
      "designing colour-blind friendly heatmaps",
    ],
    easterQuote: "An edge that disappears after STT, stamp duty and slippage isn't an edge — it's a story. Our job is to show the receipts.",
    orbit: ["check", "gauge", "cross"],
    signature:
      "M4 30 C 16 40, 24 10, 34 22 C 40 30, 46 36, 54 20 L 60 12 C 62 28, 70 40, 84 24 C 94 12, 102 38, 118 26 C 132 16, 150 30, 176 22",
    links: [
      { label: "Email Vedant", href: "mailto:vedantshekhartripathi@gmail.com", kind: "mail" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/vedant-shekhar-tripathi-b808b4358/", kind: "ext" },
    ],
  },
];

export const LEDGER: [string, string][] = [
  ["Universe", "500 NSE equities"],
  ["SEO pages", "556 static routes"],
  ["Core engine", "FastAPI + WAL"],
  ["Interface", "React 19 + Canvas"],
  ["Cost model", "STT · GST · SEBI"],
  ["Telemetry", "Zero trackers"],
];

export const BUILD_MATRIX: MatrixItem[] = [
  {
    id: "freshness",
    owner: "vidit",
    ownerLabel: "Vidit",
    area: "Data Engine",
    title: "Monotonic quote freshness",
    detail: "Every price stamps its provider (Fyers, NSE, Yahoo) and IST timestamp so stale closes never masquerade as live.",
    metric: "Source-aware",
  },
  {
    id: "cost-model",
    owner: "vedant",
    ownerLabel: "Vedant",
    area: "Backtest",
    title: "Indian statutory cost model",
    detail: "Walk-forward next-open execution subtracting STT, exchange fees, stamp duty, GST and SEBI charges.",
    metric: "Friction-first",
  },
  {
    id: "mood",
    owner: "both",
    ownerLabel: "Both",
    area: "Flagship",
    title: "Market Mood Index Gauge",
    detail: "At-a-glance Indian market regime meter synthesizing breadth, momentum thrust and India VIX stress.",
    metric: "Live desk",
  },
  {
    id: "scorecard",
    owner: "vedant",
    ownerLabel: "Vedant",
    area: "Equity Research",
    title: "1-Card Stock Scorecard",
    detail: "Unifies SMA trend, RSI/MACD momentum, volatility and support-risk checks in a single readable drawer card.",
    metric: "Zero clutter",
  },
  {
    id: "scanner",
    owner: "vidit",
    ownerLabel: "Vidit",
    area: "Discovery",
    title: "Plain-English NIFTY 500 scanner",
    detail: "Type natural market questions instead of wrangling fragile multi-dropdown query builders.",
    metric: "Instant filter",
  },
  {
    id: "smart-money",
    owner: "both",
    ownerLabel: "Both",
    area: "Institutional",
    title: "Smart Money & FII/DII tracker",
    detail: "Automated end-of-day institutional flow pipeline paired with clean accumulation vs distribution views.",
    metric: "Automated EOD",
  },
];

export const BUILD_TIMELINE: BuildChapter[] = [
  {
    step: "01",
    title: "The frustration",
    body: "Indian retail tools either screamed in flashing neon or hid stale delayed prices behind a fake 'live' dot. We started building the opposite.",
    owner: "VP + VT",
  },
  {
    step: "02",
    title: "The engine",
    body: "Async FastAPI ingestion, SQLite WAL state, WebSocket delta sync, and a monotonic freshness machine that refuses to lie about time.",
    owner: "Vidit Pandey",
  },
  {
    step: "03",
    title: "The honesty layer",
    body: "NIFTY 500 taxonomy, walk-forward backtests with full Indian statutory costs, ATR position sizing, and WCAG 2.1 AA contrast checks.",
    owner: "Vedant Tripathi",
  },
  {
    step: "04",
    title: "Two interfaces, one standard",
    body: "A wide analytical desk for laptop sessions and a custom-engineered mobile experience — no shrunken desktop compromises, zero trackers.",
    owner: "VP + VT",
  },
];
