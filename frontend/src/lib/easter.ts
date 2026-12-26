/**
 * Small, harmless surprises for the curious. Nothing here collects or sends data.
 *  - a signed greeting in the browser console, and `caveat()` to open the Founders' Blueprint
 *  - the Konami code (up up down down left right left right B A) anywhere on the site
 *  - 5 clicks on the brand logo anywhere on the site
 *  - clicking either founder's crest through all 5 prompts
 *  - the tab title changes while you are away, and returns when you do
 */
export const FOUNDERS_LINE = "Vidit Pandey & Vedant Shekhar Tripathi";

const KONAMI = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
];

declare global {
  interface Window {
    caveat?: () => string;
  }
}

export function triggerFounderMode(source = "V+V Seal") {
  window.dispatchEvent(new CustomEvent("cx:founder-mode", { detail: { source } }));
}

export function installEasterEggs() {
  if (typeof window === "undefined") return;

  // 1. Console greeting + caveat()
  try {
    console.log(
      "%c◐ Caveat Emptor%c\nYou opened the console, so you read the fine print. We like that.\nBuilt by " +
        FOUNDERS_LINE +
        ".\nType %ccaveat()%c, or try ↑ ↑ ↓ ↓ ← → ← → B A anywhere on the page.",
      "font: 700 20px Sora, system-ui, sans-serif; color: #2dd4ff",
      "font: 13px system-ui, sans-serif; color: #94a7ba; line-height: 1.7",
      "font: 700 13px ui-monospace, monospace; color: #3ddc97",
      "font: 13px system-ui, sans-serif; color: #94a7ba"
    );
  } catch {
    /* console unavailable */
  }
  window.caveat = () => {
    triggerFounderMode("Console caveat()");
    return [
      "",
      "   ╭──────────────────────────────────────╮",
      "   │   C  A V E A T   E M P T O R         │",
      "   │                                      │",
      "   │   V  Vidit Pandey                    │",
      "   │   V  Vedant Shekhar Tripathi         │",
      "   │                                      │",
      "   │   Every quote. Its source. Its time. │",
      "   ╰──────────────────────────────────────╯",
      "",
    ].join("\n");
  };

  // 2. Konami code
  let idx = 0;
  window.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === KONAMI[idx]) {
      idx += 1;
      if (idx === KONAMI.length) {
        idx = 0;
        triggerFounderMode("Konami Code");
      }
    } else {
      idx = k === KONAMI[0] ? 1 : 0;
    }
  });

  // 3. 5-click on the brand mark anywhere on the site
  let brandClicks = 0;
  let brandTimer = 0;
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    if (!target?.closest(".brand, .ld-brand")) return;
    brandClicks += 1;
    window.clearTimeout(brandTimer);
    brandTimer = window.setTimeout(() => {
      brandClicks = 0;
    }, 1600);
    if (brandClicks >= 5) {
      brandClicks = 0;
      triggerFounderMode("5× Logo Click");
    }
  });

  // 4. The desk waits for you
  let original = "";
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      original = document.title;
      document.title = "◐ Your desk is waiting";
    } else if (original) {
      document.title = original;
      original = "";
    }
  });
}
