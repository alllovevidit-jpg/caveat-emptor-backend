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
  "Your cousin’s multibagger is down 40%.",
  "I read bhavcopies so you don’t have to.",
  "Stop-loss is cheaper than therapy.",
  "Markets close at 3:30. Overthinking doesn’t.",
  "Yes, I judge FOMO entries silently.",
  "Drawing 14 lines on a chart won’t save it.",
  "Patience pays. Panic pays your broker.",
  "Green today, humble tomorrow.",
  "No Telegram group. Just actual data.",
  "Don’t average down on pure vibes.",
  "Even I wouldn’t trust a 'sure shot' tip.",
  "Risk management: the boring superpower.",
  "Bought the dip? Which one — there are seven.",
  "I’m a cat, not a SEBI advisor.",
  "Volume doesn’t lie. Headlines sometimes do.",
  "Long-term investor since 10 minutes ago?",
  "Respect the trend. Or pay the tuition fee.",
  "Checking your portfolio every minute won’t help.",
  "Hope is not a trading strategy.",
  "Taxes, STT, brokerage — I counted those too.",
  "Big money leaves footprints. Watch the volume.",
  "Your watchlist is longer than my tail.",
  "Calm mind, sharp stops, clean data.",
  "Still waiting for that 'guaranteed' rally?",
  "Smart money waits. Impatient money donates.",
  "Coffee’s hot. Nifty’s moody. Let’s check.",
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
