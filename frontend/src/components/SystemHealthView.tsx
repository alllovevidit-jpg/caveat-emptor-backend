import { useCallback, useEffect, useState } from "react";
import { useClock } from "../hooks/useClock";
import { apiGet } from "../hooks/useMarketSocket";
import { fmtNum, istTimestamp } from "../lib/format";
import type { ConnStatus, FeedState, ThemeMode } from "../types/market";
import { AboutSection, type NavTarget } from "./AboutSection";
import { DataHealthPanel } from "./InsightsSection";
import { PanelErrorBoundary } from "./PanelErrorBoundary";

interface DiagnosticsPayload {
  active_provider?: string;
  freshness_state?: string;
  circuit_breakers?: Record<string, { state: string; fail_streak: number; cooldown_remaining: number; last_error: string }>;
  quotes?: {
    total: number;
    by_freshness?: Record<string, number>;
    stale_count: number;
    min_age_ms: number;
    max_age_ms: number;
    avg_age_ms: number;
  };
  websocket?: {
    connected_clients: number;
    seq: number;
    reconnects: number;
    disconnects: number;
  };
  jobs?: Record<string, { status?: string; running?: boolean; restarts?: number; is_stuck?: boolean }>;
}

export function SystemHealthView({
  feed,
  status,
  priced,
  total,
  withHistory,
  missing,
  stale,
  theme,
  onSetTheme,
  colorBlind,
  onToggleColorBlind,
  onOpenHelp,
  onNavigate,
}: {
  feed: FeedState;
  status: ConnStatus;
  priced: number;
  total: number;
  withHistory: number;
  missing: string[];
  stale: boolean;
  theme: ThemeMode;
  onSetTheme: (t: ThemeMode) => void;
  colorBlind: boolean;
  onToggleColorBlind: () => void;
  onOpenHelp: () => void;
  onNavigate?: (target: NavTarget) => void;
}) {
  const nowMs = useClock();
  const [diag, setDiag] = useState<DiagnosticsPayload | null>(null);
  const [diagErr, setDiagErr] = useState("");
  const [diagLoading, setDiagLoading] = useState(false);

  const loadDiagnostics = useCallback(async () => {
    setDiagLoading(true);
    setDiagErr("");
    try {
      const payload = await apiGet<DiagnosticsPayload>("/diagnostics");
      setDiag(payload);
    } catch (e) {
      setDiagErr(e instanceof Error ? e.message : "Diagnostics unavailable.");
    } finally {
      setDiagLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadDiagnostics();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadDiagnostics]);

  return (
    <div className="sys-wrap">
      <header className="ov-header">
        <div className="ov-header-left">
          <span className="section-eyebrow">SYSTEM · DATA HEALTH &amp; SETTINGS</span>
          <h1 className="ov-title">Provenance, diagnostics and <em>preferences.</em></h1>
        </div>
      </header>

      <div className="sys-top-grid">
        <DataHealthPanel
          feed={feed}
          nowMs={nowMs}
          status={status}
          priced={priced}
          total={total}
          withHistory={withHistory}
          missing={missing}
          stale={stale}
        />

        <div className="sys-stack">
          <section className="panel" aria-label="Terminal display preferences">
            <h2 className="panel-title">Terminal Settings</h2>
            <div className="settings-list">
              <div className="setting-row">
                <div>
                  <strong>Appearance Theme</strong>
                  <p className="muted small">Switch between obsidian dark and paper light terminal surfaces.</p>
                </div>
                <div className="seg seg-small" role="group" aria-label="Theme mode">
                  <button
                    type="button"
                    className={theme === "dark" ? "seg-on" : ""}
                    aria-pressed={theme === "dark"}
                    onClick={() => onSetTheme("dark")}
                  >
                    Dark
                  </button>
                  <button
                    type="button"
                    className={theme === "light" ? "seg-on" : ""}
                    aria-pressed={theme === "light"}
                    onClick={() => onSetTheme("light")}
                  >
                    Light
                  </button>
                </div>
              </div>

              <div className="setting-row">
                <div>
                  <strong>Colour-blind Safe Palette</strong>
                  <p className="muted small">Swap up/down indicators to high-contrast blue and orange with glyphs.</p>
                </div>
                <button
                  type="button"
                  className={`btn btn-ghost ${colorBlind ? "btn-cb-on" : ""}`}
                  aria-pressed={colorBlind}
                  onClick={onToggleColorBlind}
                >
                  {colorBlind ? "Enabled" : "Disabled"}
                </button>
              </div>

              <div className="setting-row">
                <div>
                  <strong>Keyboard Navigation Reference</strong>
                  <p className="muted small">Global search (/ or ⌘K), table arrow keys, and chart crosshair controls.</p>
                </div>
                <button type="button" className="btn btn-ghost" onClick={onOpenHelp}>
                  View Shortcuts (?)
                </button>
              </div>
            </div>
          </section>

          <section className="panel" aria-label="Backend circuit breakers and worker health">
            <div className="ov-panel-head">
              <h2 className="panel-title" style={{ margin: 0 }}>
                Provider Circuit Breakers &amp; Workers
              </h2>
              <button type="button" className="btn btn-ghost" onClick={() => void loadDiagnostics()} disabled={diagLoading}>
                {diagLoading ? "Refreshing…" : "Refresh"}
              </button>
            </div>
            {diagErr && <p className="muted small">{diagErr}</p>}
            {diag && (
              <ul className="health">
                {diag.circuit_breakers &&
                  Object.entries(diag.circuit_breakers).map(([name, cb]) => (
                    <li key={name}>
                      <span>{name.toUpperCase()} circuit</span>
                      <b className={cb.state === "CLOSED" ? "hl-ok" : cb.state === "HALF_OPEN" ? "hl-warn" : "hl-bad"}>
                        {cb.state}
                        {cb.cooldown_remaining > 0 ? ` (${cb.cooldown_remaining}s)` : ""}
                      </b>
                    </li>
                  ))}
                {diag.quotes && (
                  <>
                    <li>
                      <span>Stale quotes</span>
                      <b className={(diag.quotes.stale_count ?? 0) > 0 ? "hl-warn" : "hl-ok"}>
                        {fmtNum(diag.quotes.stale_count ?? 0)} / {fmtNum(diag.quotes.total ?? 0)}
                      </b>
                    </li>
                    <li>
                      <span>Avg quote age</span>
                      <b>{(diag.quotes.avg_age_ms ?? 0) > 0 ? `${fmtNum((diag.quotes.avg_age_ms ?? 0) / 1000, 1)}s` : "—"}</b>
                    </li>
                  </>
                )}
                {diag.websocket && (
                  <li>
                    <span>WS clients / seq</span>
                    <b>
                      {fmtNum(diag.websocket.connected_clients ?? 0)} active · seq #{fmtNum(diag.websocket.seq ?? 0)}
                    </b>
                  </li>
                )}
                {diag.jobs && typeof diag.jobs === "object" && (
                  <li>
                    <span>Background workers</span>
                    <b className={Object.values(diag.jobs).some((j) => j?.is_stuck) ? "hl-bad" : "hl-ok"}>
                      {Object.values(diag.jobs).filter((j) => j?.running).length} running ·{" "}
                      {Object.values(diag.jobs).filter((j) => j?.is_stuck).length} stuck
                    </b>
                  </li>
                )}
              </ul>
            )}
          </section>
        </div>
      </div>

      <PanelErrorBoundary title="About Caveat Emptor">
        <AboutSection
          lastRefreshIst={feed.receivedAt > 0 ? istTimestamp(feed.receivedAt) : null}
          onNavigate={onNavigate}
        />
      </PanelErrorBoundary>
    </div>
  );
}
