/**
 * Every word on the welcome page lives here, so the voice can be tuned in one place.
 * Facts (numbers, providers, limits) match the README; only the phrasing is editorial.
 */
export const HERO = {
  chip: "Caveat emptor. Let the buyer see.",
  title: ["The market,", "with its receipts."],
  sub: "Caveat Emptor is a research desk for the thinking Indian investor. NIFTY 500 breadth, rule-based signals and paper risk, composed with provenance on every number.",
  cta: "Enter the desk",
  note: "Visuals are illustrative only",
};

export const CAPS = {
  two: { eyebrow: "The desk", title: ["Everything you reach for,", "already within reach."], body: "Breadth, signals, provenance and paper risk, gathered on a single calm surface." },
  three: { eyebrow: "Now", title: "Step inside.", cta: "Enter the desk" },
  welcome: ["Welcome to the", "desk."],
};

export const CHAPTERS = [
  { id: "top", n: "I", label: "Arrival" },
  { id: "how", n: "II", label: "Clarity" },
  { id: "inside", n: "III", label: "Craft" },
  { id: "proof", n: "IV", label: "Proof" },
  { id: "founders", n: "V", label: "Founders" },
  { id: "faq", n: "VI", label: "Questions" },
  { id: "begin", n: "VII", label: "Begin" },
];

export const STEPS = {
  eyebrow: "How it reads",
  items: [
    { n: "01", title: "Begin with the whole market.", body: "See how many of the 500 are advancing, sector by sector, before a single chart claims your attention." },
    { n: "02", title: "Weigh the signal.", body: "RSI, 20/50-day moving averages, ATR and more. Every call is rule-based, with its backtest laid beside it." },
    { n: "03", title: "Measure the risk.", body: "Size a position on a paper portfolio that never leaves your browser. Nothing real is ever at stake." },
  ],
  cta: "Begin with the overview",
};

export const STATEMENT = {
  a: "Most dashboards hand you a price.",
  b: "Caveat Emptor shows you where it came from, and when.",
  note: "*Every quote carries its source and its timestamp. Delayed data is labelled as delayed.",
};

export const DECK = {
  eyebrow: "Craft",
  title: ["Five instruments.", "One discipline."],
  cards: [
    { tag: "Breadth", title: "The whole market, in a single glance.", blurb: "Advancers and decliners, sector by sector, across all 500 constituents.", to: "/heatmap", cta: "Open the heatmap", glyph: "ring", facts: [["Universe", "NIFTY 500"], ["Views", "Sectors, heatmap"], ["Index tiles", "7"]] },
    { tag: "Signals", title: "Rules you can read, and test.", blurb: "RSI, moving averages and ATR, with the evidence beside every call.", to: "/screener", cta: "Open the screener", glyph: "gauge", facts: [["Style", "Rule-based"], ["Evidence", "Backtested"], ["Min. history", "20 candles"]] },
    { tag: "Provenance", title: "Every quote, signed and dated.", blurb: "Provider and IST timestamp on every price, so freshness is never a guess.", to: "/markets", cta: "Open markets", glyph: "stamp", facts: [["Providers", "Fyers · NSE · Yahoo"], ["Clock", "IST timestamp"], ["Live stream", "Up to 200 symbols"]] },
    { tag: "Portfolio", title: "Practise with paper. Risk nothing.", blurb: "Position sizing against a risk budget, stored only in your browser.", to: "/portfolio", cta: "Open portfolio", glyph: "check", facts: [["Stored", "In your browser"], ["Sizing", "Risk budget"], ["Money moved", "None"]] },
    { tag: "Movers", title: "What moved, and the reason why.", blurb: "The day's largest moves, each with its signal and its source.", to: "/top-movers", cta: "Open top movers", glyph: "hist", facts: [["Scope", "NIFTY 500"], ["Context", "Signal + source"], ["Cost", "Free"]] },
  ],
};

export const PROOF = {
  eyebrow: "In numbers",
  items: [["Constituents covered", 500], ["Index tiles", 7], ["Quote providers", 3]] as [string, number][],
  note: "Figures describe the current NIFTY 500 setup in the project README.",
};

export const INDICES = {
  eyebrow: "On the desk",
  note: "For every investor who would rather see the market as it is, with the receipts attached.",
  cta: "Explore the markets",
};

export const FAQ = {
  title: "Questions, answered plainly.",
  cta: "Read the research notes",
  items: [
    { q: "How current is the data?", a: "Honestly, not always live. The backend polls the NIFTY 500 through NSE during market hours, Yahoo Finance serves as a delayed fallback, and Fyers streaming, where configured, covers up to 200 instruments. Every quote names its provider and IST timestamp, so you can judge freshness for yourself." },
    { q: "Does it cover every listed stock?", a: "No, and it says so. Caveat Emptor covers the 500 NIFTY 500 constituents, including eligible special-series instruments such as REITs, rather than every security on NSE or BSE." },
    { q: "Why might a stock show a price but no indicators?", a: "Technical indicators need at least 20 daily candles. A newly listed instrument can have a quote before it has enough history, and Caveat Emptor will not invent analytics to fill the gap." },
    { q: "What do I see after the market closes?", a: "When quote providers return no index quotes, the seven index tiles can show their latest Yahoo daily closes. That is a daily close, not an intraday quote." },
    { q: "Is this investment advice?", a: "No. Caveat Emptor is a research workspace. Signals are rule-based, and the portfolio is a paper portfolio stored in your browser. Please do your own research." },
  ],
};

export const CTA = { title: ["Your desk", "is ready."], cta: "Enter Caveat Emptor" };

export const FOOT = {
  disclaimer: "Caveat Emptor is a research workspace, not investment advice. Signals are rule-based, and market data can be delayed or unavailable. Check each quote's source and timestamp before relying on it. Visuals on this page are illustrative only.",
  built: "Built by Vidit Pandey and Vedant Shekhar Tripathi.",
  credits: ["You read all the way to the end.", "That is the reader we built this for."],
  sign: "Vidit & Vedant",
};
