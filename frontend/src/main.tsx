import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4/standard-italic.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/ui.css";
import "./styles/components.css";
import "./styles/terminal.css";
import "./styles/motion.css";
import "./styles/caveat.css";
import "./styles/insights-suite.css";
import "./styles/mobile-native.css";
import "./styles/mobile-phases.css";
import "./styles/friendship-note.css";
import "./styles/liquid-gold.css";
import "./styles/desk-luxury.css";
import "./styles/mobile-trading-app.css";
import "./styles/tick-flash.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import App from "./App.tsx";
import { RootRoute } from "./landing/RootRoute.tsx";
import { EasterLayer } from "./components/EasterLayer.tsx";
import { PortalReveal } from "./components/PortalReveal.tsx";
import { installEasterEggs } from "./lib/easter.ts";

document.documentElement.classList.add("has-js");
installEasterEggs();

// Auto-recover once if a user's open tab requests a stale JS chunk right after a Vercel deploy.
// Falls back to a URL query flag if sessionStorage is blocked (e.g. private browsing) to avoid loops.
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  try {
    const key = "ce.preloadReloaded";
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      window.location.reload();
    }
  } catch {
    const url = new URL(window.location.href);
    if (url.searchParams.get("ce_r") !== "1") {
      url.searchParams.set("ce_r", "1");
      window.location.replace(url.toString());
    }
  }
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <EasterLayer />
      <PortalReveal />
      <Routes>
        <Route path="/" element={<RootRoute />} />
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        <Route path="*" element={<App />} />
      </Routes>
      <Analytics />
    </BrowserRouter>
  </StrictMode>
);
