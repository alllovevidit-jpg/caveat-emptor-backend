import { useState } from "react";

const QUIPS = [
  "Relax, I can’t predict Nifty either. I just brought the receipts.",
  "Your uncle’s WhatsApp tip isn’t a technical indicator.",
  "Buying high, selling low? Cute hobby. Check RSI first.",
  "Zero buy calls. Zero paid courses. Just uncomfortably honest data.",
  "Yes, I wear a bespoke coat to track 500 stocks. Standards.",
  "Paper-trading losses don’t hurt your wallet. Just your ego.",
];

export function CatDialogue() {
  const [idx, setIdx] = useState(0);

  const next = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setIdx((i) => (i + 1) % QUIPS.length);
  };

  return (
    <button
      type="button"
      className="ld-cat-say"
      onClick={next}
      aria-label={`Cat says: ${QUIPS[idx]}. Tap for another line.`}
      title="Tap for another quote"
    >
      <span className="ld-cat-say-text">&ldquo;{QUIPS[idx]}&rdquo;</span>
      <span className="ld-cat-say-hint">
        {idx + 1}/{QUIPS.length} · tap
      </span>
    </button>
  );
}
