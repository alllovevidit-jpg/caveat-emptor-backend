/**
 * The tiles that float around the skydiver, then fly into the phone.
 * Each one is a real Caveat Emptor feature (no invented prices or returns).
 *  x/y/w: desktop layout around the figure, in "u" units (1u = min(1vw, 1.55vh))
 *  m*:    phone layout, in vw
 *  d:     depth, 1 = front. Used for pointer parallax and shading.
 */
export interface Tile {
  id: string;
  label: string;
  sub: string;
  glyph: Glyph;
  x: number;
  y: number;
  w: number;
  mx: number;
  my: number;
  mw: number;
  d: number;
  row: string;
}
export type Glyph = "up" | "mix" | "down" | "gauge" | "cross" | "range" | "ring" | "hist" | "stamp" | "check";

export const TILES: Tile[] = [
  { id: "n50", label: "NIFTY 50", sub: "Index tile", glyph: "up", x: -24, y: -28, w: 14, mx: -30, my: -20, mw: 19, d: 1, row: "NIFTY 50 tile" },
  { id: "bnf", label: "BANK NIFTY", sub: "Index tile", glyph: "mix", x: 25, y: -30, w: 14, mx: 29, my: -20, mw: 18, d: 0.8, row: "Bank Nifty tile" },
  { id: "rsi", label: "RSI 14", sub: "Momentum", glyph: "gauge", x: -34, y: -3, w: 12.5, mx: -33, my: 2, mw: 16, d: 0.7, row: "RSI signal" },
  { id: "sma", label: "SMA 20/50", sub: "Trend", glyph: "cross", x: 35, y: -3, w: 14.5, mx: 32, my: 2, mw: 17, d: 1, row: "SMA 20/50 trend" },
  { id: "snx", label: "SENSEX", sub: "Index tile", glyph: "down", x: -22, y: 25, w: 13, mx: -28, my: 24, mw: 17, d: 0.9, row: "Sensex tile" },
  { id: "brd", label: "BREADTH", sub: "500 stocks", glyph: "ring", x: 26, y: 27, w: 13.5, mx: 28, my: 24, mw: 17, d: 0.75, row: "Market breadth" },
  { id: "atr", label: "ATR", sub: "Volatility", glyph: "range", x: -9, y: -42, w: 11, mx: -14, my: -39, mw: 15, d: 0.6, row: "ATR risk range" },
  { id: "src", label: "NSE · IST", sub: "Source + time", glyph: "stamp", x: 14, y: -43, w: 11.5, mx: 13, my: -39, mw: 16, d: 0.85, row: "Source and timestamp" },
  { id: "mcd", label: "MACD", sub: "Momentum", glyph: "hist", x: -38, y: 22, w: 12, mx: -12, my: 38, mw: 14, d: 0.6, row: "MACD momentum" },
  { id: "bkt", label: "BACKTEST", sub: "Evidence", glyph: "check", x: 42, y: 21, w: 12, mx: 12, my: 38, mw: 14, d: 0.65, row: "Backtest evidence" },
];

