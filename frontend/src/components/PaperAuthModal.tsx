import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  getProviderLabel,
  isCloudAuthConfigured,
  listSavedPaperUsers,
  signInExistingVault,
  signInLocalVault,
  signInWithCloudMagicLink,
  signInWithCloudOAuth,
  type AuthProvider,
  type PaperUser,
} from "../lib/paperAuth";
import { triggerHaptic } from "../lib/haptics";
import "./paper-auth.css";

interface PaperAuthModalProps {
  onSuccess: (user: PaperUser) => void;
  onClose: () => void;
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.65Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.11A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.6H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.4l3.99-3.11Z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l3.99 3.11c.95-2.85 3.6-4.96 6.72-4.96Z" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09ZM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25Z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a10.98 10.98 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.43-2.69 5.4-5.25 5.69.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.55A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="9" height="9" fill="#f25022" />
      <rect x="13" y="2" width="9" height="9" fill="#7fba00" />
      <rect x="2" y="13" width="9" height="9" fill="#00a4ef" />
      <rect x="13" y="13" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

const PROVIDER_META: Record<AuthProvider, { placeholder: string; hint: string; label: string }> = {
  google: { label: "Google ID", placeholder: "you@gmail.com", hint: "Type your Google email address." },
  apple: { label: "Apple ID", placeholder: "you@icloud.com", hint: "Type your Apple ID email address." },
  github: { label: "GitHub", placeholder: "username or you@email.com", hint: "Type your GitHub username or email." },
  microsoft: { label: "Microsoft", placeholder: "you@outlook.com", hint: "Type your Outlook or Microsoft email." },
  email: { label: "Email", placeholder: "you@example.com", hint: "Type any valid email address." },
};

/**
 * Split-Vault Paper Portfolio Login (Desktop 2-col card · Mobile native bottom sheet).
 * Zero passwords stored. Remembers your selected provider & address across reloads.
 */
export function PaperAuthModal({ onSuccess, onClose }: PaperAuthModalProps) {
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [selected, setSelected] = useState<AuthProvider | null>(null);
  const [address, setAddress] = useState("");
  const [quickEmail, setQuickEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [err, setErr] = useState("");
  const [cloudNotice, setCloudNotice] = useState("");
  const [cloudBusy, setCloudBusy] = useState(false);
  const [unlockedName, setUnlockedName] = useState<string | null>(null);
  const saved = listSavedPaperUsers();
  const cloudReady = isCloudAuthConfigured();

  const handleCloudOAuth = async (provider: Exclude<AuthProvider, "email">) => {
    setErr("");
    setCloudNotice("");
    setCloudBusy(true);
    const res = await signInWithCloudOAuth(provider);
    setCloudBusy(false);
    if (res.error) {
      // Fallback to local vault form if the OAuth provider isn't enabled in Supabase yet
      setSelected(provider);
      setErr(`${getProviderLabel(provider)} OAuth isn't active yet (${res.error}). You can enter your ID below for Local Vault.`);
    }
  };

  const handleCloudMagicLink = async () => {
    const cleaned = (selected === "email" ? address : quickEmail).trim().toLowerCase();
    if (!cleaned || !cleaned.includes("@") || !cleaned.includes(".")) {
      setErr("Enter a valid email address for a magic link.");
      return;
    }
    setErr("");
    setCloudNotice("");
    setCloudBusy(true);
    const res = await signInWithCloudMagicLink(cleaned);
    setCloudBusy(false);
    if (res.error) {
      setErr(res.error);
    } else {
      setCloudNotice(`Magic link sent to ${cleaned}. Open it to sync your cloud vault.`);
    }
  };

  const finishWithSuccess = (user: PaperUser) => {
    setUnlockedName(user.displayName);
    window.setTimeout(() => {
      onSuccess(user);
    }, 480);
  };

  const pickProvider = (provider: AuthProvider) => {
    triggerHaptic("select");
    // Launch real authenticated OAuth pages for Google, GitHub, and Microsoft when Supabase is configured.
    // Apple stays on the existing Local Vault flow (no paid Apple Developer account required).
    if (cloudReady && (provider === "google" || provider === "github" || provider === "microsoft")) {
      void handleCloudOAuth(provider);
      return;
    }
    setSelected(provider);
    setAddress("");
    setDisplayName("");
    setErr("");
  };

  const handleSubmitAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const cleaned = address.trim();
    if (!cleaned) {
      setErr(PROVIDER_META[selected].hint);
      return;
    }
    if (selected !== "github" && (!cleaned.includes("@") || !cleaned.includes("."))) {
      setErr(`Please enter a valid ${getProviderLabel(selected)} email address.`);
      return;
    }
    setErr("");
    triggerHaptic("medium");
    const isEmail = cleaned.includes("@");
    finishWithSuccess(
      signInLocalVault({
        provider: selected,
        email: isEmail ? cleaned : undefined,
        displayName: displayName.trim() || (isEmail ? cleaned.split("@")[0].replace(/[._-]+/g, " ") : cleaned),
      }),
    );
  };

  const handleQuickEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes("@") || !cleaned.includes(".")) {
      setErr("Enter a valid email address.");
      return;
    }
    setErr("");
    triggerHaptic("medium");
    finishWithSuccess(signInLocalVault({ provider: "email", email: cleaned }));
  };

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const handleResume = (userId: string) => {
    triggerHaptic("select");
    const resumed = signInExistingVault(userId);
    if (resumed) finishWithSuccess(resumed);
  };

  return createPortal(
    <div className="pa-backdrop" role="dialog" aria-modal="true" aria-labelledby="pa-title" onClick={onClose}>
      <div className="pa-card" onClick={(e) => e.stopPropagation()}>
        <div className="pa-beam" aria-hidden="true" />
        <button type="button" className="pa-close" onClick={onClose} aria-label="Close sign-in">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        {/* Left Atmospheric Brand Panel with floating Vault Preview Card (Desktop) */}
        <aside className="pa-brand" aria-label="Caveat Emptor Paper Vault">
          <div className="pa-brand-grid" aria-hidden="true" />
          <div className="pa-brand-aura" aria-hidden="true" />
          <div className="pa-grab" aria-hidden="true"><span /></div>
          <div className="pa-brand-top">
            <div className="pa-crest" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2 4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div className="pa-brand-name">
              <strong>Caveat Emptor</strong>
              <span>Paper Portfolio Vault</span>
            </div>
          </div>

          <div className="pa-brand-mid">
            <h3 className="pa-hero-title">
              Your paper desk,
              <span>safely vaulted.</span>
            </h3>

            {/* Mercury/Linear-style floating miniature vault preview card */}
            <div className="pa-preview" aria-hidden="true">
              <div className="pa-preview-top">
                <span>SIMULATED EQUITY</span>
                <span className="pa-preview-badge">CNC · ₹0</span>
              </div>
              <div className="pa-preview-val">₹10,00,000</div>
              <svg className="pa-preview-spark" viewBox="0 0 240 44" fill="none">
                <defs>
                  <linearGradient id="pa-sp-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#26a69a" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#26a69a" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M0 36 L28 32 L54 34 L82 24 L112 26 L142 15 L172 18 L206 8 L240 11 L240 44 L0 44 Z" fill="url(#pa-sp-grad)" />
                <path d="M0 36 L28 32 L54 34 L82 24 L112 26 L142 15 L172 18 L206 8 L240 11" stroke="#2dd4bf" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div className="pa-preview-foot">
                <span>STT / GST receipt</span>
                <span>STCG · LTCG meter</span>
              </div>
            </div>
          </div>

          <div className="pa-brand-foot">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            Rest of site stays zero-login
          </div>
        </aside>

        {/* Right Clean Sign-In Panel */}
        <section className="pa-panel">
          {unlockedName ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 12, padding: "40px 12px" }}>
              <div className="pa-crest" style={{ width: 58, height: 58, borderRadius: "50%", color: "#2dd4bf", borderColor: "rgba(45,212,191,0.55)" }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 5 5L20 7" />
                </svg>
              </div>
              <span className="pa-kicker" style={{ color: "#2dd4bf" }}>Vault Unlocked</span>
              <h2 className="pa-title">Welcome, {unlockedName}</h2>
              <p className="pa-sub">Opening your private paper desk…</p>
            </div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, padding: 3, borderRadius: 12, background: "#04070e", border: "1px solid rgba(255,255,255,0.09)" }} role="tablist" aria-label="Account mode">
                {(["signin", "signup"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={authMode === m}
                    onClick={() => { setAuthMode(m); setErr(""); }}
                    style={{
                      height: 32,
                      borderRadius: 9,
                      border: 0,
                      cursor: "pointer",
                      fontSize: 12,
                      fontWeight: 700,
                      background: authMode === m ? "linear-gradient(135deg,#f3d9a4,#e5c158)" : "transparent",
                      color: authMode === m ? "#09101a" : "#8fa3b8",
                    }}
                  >
                    {m === "signin" ? "Sign In" : "Create Vault"}
                  </button>
                ))}
              </div>
              <header className="pa-head">
                <span className="pa-kicker">
                  {selected ? `${getProviderLabel(selected)} · ${authMode === "signup" ? "New Vault" : "Sign-In"}` : authMode === "signup" ? "New Trader Account" : "Welcome back"}
                </span>
                <h2 id="pa-title" className="pa-title">
                  {selected ? `Enter your ${PROVIDER_META[selected].label}` : authMode === "signup" ? "Create your paper vault" : "Sign in to your vault"}
                </h2>
                <p className="pa-sub">
                  {selected
                    ? `${PROVIDER_META[selected].hint} You’ll stay signed in automatically.`
                    : authMode === "signup"
                      ? "Pick an ID to claim your free ₹10,00,000 simulated vault."
                      : "Choose your preferred ID to keep your holdings and journal saved."}
                </p>
              </header>

          {!selected ? (
            <>
              {saved.length > 0 && (
                <div className="pa-saved">
                  <span className="pa-saved-lbl">Saved on this device</span>
                  {saved.slice(0, 2).map((u) => (
                    <button key={u.id} type="button" className="pa-saved-btn" onClick={() => handleResume(u.id)}>
                      <span className="pa-saved-id">
                        <span className="pa-avatar" aria-hidden="true">{u.avatarInitials}</span>
                        <span>
                          <b>{u.displayName}</b>
                          <small>{getProviderLabel(u.provider)}{u.email ? ` · ${u.email}` : ""}</small>
                        </span>
                      </span>
                      <span className="pa-kicker">Open →</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="pa-providers">
                <button type="button" className="pa-btn pa-btn-google" onClick={() => pickProvider("google")}>
                  <GoogleIcon />
                  <span>Continue with Google</span>
                </button>
                <button type="button" className="pa-btn pa-btn-apple" onClick={() => pickProvider("apple")}>
                  <AppleIcon />
                  <span>Continue with Apple</span>
                </button>
                <div className="pa-providers-row">
                  <button type="button" className="pa-btn pa-btn-sub" onClick={() => pickProvider("github")}>
                    <GitHubIcon />
                    <span>GitHub</span>
                  </button>
                  <button type="button" className="pa-btn pa-btn-sub" onClick={() => pickProvider("microsoft")}>
                    <MicrosoftIcon />
                    <span>Microsoft</span>
                  </button>
                </div>
              </div>

              <div className="pa-divider">or with email</div>

              <form className="pa-inline-form" onSubmit={handleQuickEmail}>
                <input
                  className="pa-input"
                  type="email"
                  value={quickEmail}
                  onChange={(e) => {
                    setQuickEmail(e.target.value);
                    if (err) setErr("");
                  }}
                  placeholder="you@example.com"
                  autoComplete="email"
                  aria-label="Email address"
                />
                <button type="submit" className="pa-btn pa-btn-gold">
                  Continue
                </button>
              </form>
              {err && <p className="pa-err">{err}</p>}
              {cloudNotice && <p className="pa-trust" style={{ color: "#2dd4bf" }}>{cloudNotice}</p>}
              {cloudReady && (
                <div className="pa-foot-links" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="pa-guest-link"
                    disabled={cloudBusy}
                    onClick={handleCloudMagicLink}
                  >
                    {cloudBusy ? "Sending…" : "Send cloud magic link (cross-device sync)"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <form className="pa-form" onSubmit={handleSubmitAddress}>
              <input
                className="pa-input"
                type={selected === "github" ? "text" : "email"}
                autoFocus
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (err) setErr("");
                }}
                placeholder={PROVIDER_META[selected].placeholder}
                autoComplete="email"
                aria-label={PROVIDER_META[selected].label}
              />
              <input
                className="pa-input"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display name (optional)"
                aria-label="Display name"
              />
              {err && <p className="pa-err">{err}</p>}
              <button type="submit" className="pa-btn pa-btn-gold" style={{ width: "100%" }}>
                Enter Vault &amp; stay signed in
              </button>
              {cloudReady && selected !== "email" && (
                <button
                  type="button"
                  className="pa-btn pa-btn-sub"
                  style={{ width: "100%" }}
                  disabled={cloudBusy}
                  onClick={() => handleCloudOAuth(selected)}
                >
                  {cloudBusy ? "Connecting…" : `Use ${getProviderLabel(selected)} Cloud OAuth`}
                </button>
              )}
              <div className="pa-foot-links">
                <button
                  type="button"
                  className="pa-guest-link"
                  onClick={() => {
                    setSelected(null);
                    setErr("");
                  }}
                >
                  ← Choose another provider
                </button>
              </div>
            </form>
          )}

          <p className="pa-trust">
            {cloudReady
              ? "Cloud OAuth ready · zero passwords stored."
              : "Local Vault active · zero passwords stored on device."}
          </p>

          <div className="pa-foot-links">
            <button type="button" className="pa-guest-link" onClick={onClose}>
              Continue in Guest Mode
            </button>
          </div>
            </>
          )}
        </section>
      </div>
    </div>,
    document.body,
  );
}
