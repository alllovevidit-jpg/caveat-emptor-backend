import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

/** After the welcome page's iris opens, the desk reveals itself as the iris closes behind you. */
export function PortalReveal() {
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);

  useEffect(() => {
    let flagged = false;
    try { flagged = sessionStorage.getItem("cx.portal") === "1"; } catch { /* storage blocked */ }
    if (!flagged || pathname !== "/desk") return;
    const on = window.setTimeout(() => setShow(true), 0);
    const off = window.setTimeout(() => {
      setShow(false);
      try { sessionStorage.removeItem("cx.portal"); } catch { /* storage blocked */ }
    }, 1100);
    return () => { window.clearTimeout(on); window.clearTimeout(off); };
  }, [pathname]);

  return show ? <div className="cx-portal-reveal" aria-hidden="true" /> : null;
}
