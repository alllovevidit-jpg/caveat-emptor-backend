/**
 * Single editable place for the hidden friendship note easter egg.
 * Match is case-insensitive and trims leading/trailing whitespace.
 * Zero tracking, zero storage, zero network requests.
 */
export const FRIENDSHIP_NOTE = {
  secretWord: "vanshi",
  name: "Vanshi",
  eyebrow: "Off the charts · Private note",
  title: "For Vanshi",
  message:
    "Turns out the best things never make it onto a balance sheet. Thank you for being a steady warmth when days run heavy and an easy laugh when they run light — hope you never forget how truly appreciated you are.",
  resultLabel: "🐾 A little note",
  resultSubtitle: "Off the charts",
  closeLabel: "Close",
} as const;
