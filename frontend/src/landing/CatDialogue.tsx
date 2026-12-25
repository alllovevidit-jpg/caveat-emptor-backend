import { useEffect, useState } from "react";
import { triggerHaptic } from "../lib/haptics";

const QUIPS = [
  "Can’t predict Nifty. Brought receipts.",
  "WhatsApp tips aren’t indicators.",
  "Try checking RSI before buying the top.",
  "Zero buy calls. Zero paid courses.",
  "Bespoke coat. 500 stocks. Standards.",
  "Paper losses only hurt your ego.",
  "Red candles? Relax. Breathe.",
  "No hype. Just math and provenance.",
];

export function CatDialogue() {
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * QUIPS.length));
  const [typed, setTyped] = useState(QUIPS[idx]);
  const [popKey, setPopKey] = useState(0);

  // Subtle live typewriter reveal whenever the line changes
  useEffect(() => {
    const full = QUIPS[idx];
    let i = 0;
    setTyped("");
    const timer = window.setInterval(() => {
      i += 1;
      setTyped(full.slice(0, i));
      if (i >= full.length) window.clearInterval(timer);
    }, 24);
    return () => window.clearInterval(timer);
  }, [idx, popKey]);

  const nextRandom = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    triggerHaptic("select");
    let pick = idx;
    while (pick === idx && QUIPS.length > 1) {
      pick = Math.floor(Math.random() * QUIPS.length);
    }
    setIdx(pick);
    setPopKey((k) => k + 1);
  };

  return (
    <button
      key={popKey}
      type="button"
      className="ld-cat-say"
      onClick={nextRandom}
      aria-label={`Cat says: ${QUIPS[idx]}. Tap for a random line.`}
      title="Tap for a random quip"
    >
      <span className="ld-cat-say-text">
        {typed}
        <i className="ld-cat-caret" aria-hidden="true" />
      </span>
      <span className="ld-cat-say-hint" aria-hidden="true">↻</span>
    </button>
  );
}
