import { useLocation } from "react-router-dom";
import App from "../App.tsx";
import { LandingRoute } from "./LandingRoute.tsx";

/**
 * "/" is the welcome page. Old dashboard deep links of the form "/#heatmap" or
 * "/#research" carry a hash, so they keep opening the dashboard exactly as before.
 */
export function RootRoute() {
  const { hash } = useLocation();
  return hash ? <App /> : <LandingRoute />;
}
