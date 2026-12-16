import { lazy, Suspense } from "react";

// Lazy so GSAP and the landing CSS only download when someone visits the home page.
const Landing = lazy(() => import("./Landing.tsx"));

export function LandingRoute() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "#070b12" }} />}>
      <Landing />
    </Suspense>
  );
}
