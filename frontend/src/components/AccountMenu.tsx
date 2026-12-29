import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  PAPER_AUTH_EVENT,
  exportVaultBackup,
  getActivePaperUser,
  getProviderLabel,
  importVaultBackup,
  isCloudAuthConfigured,
  listSavedPaperUsers,
  signInExistingVault,
  signOutPaperUser,
  syncCloudSession,
  updatePaperUserName,
  type PaperUser,
} from "../lib/paperAuth";
import { PaperAuthModal } from "./PaperAuthModal";
import { triggerHaptic } from "../lib/haptics";
import "./account-menu.css";

interface AccountMenuProps {
  holdingsCount: number;
  onOpenPortfolio: () => void;
}

/**
 * Full-height right-edge Account Column (Desktop) / Native Bottom Sheet (Mobile).
 * Triggered by the brushed-gold User ID pill beside Portfolio in TerminalNav.
 */
export function AccountMenu({ holdingsCount, onOpenPortfolio }: AccountMenuProps) {
  const [user, setUser] = useState<PaperUser | null>(() => getActivePaperUser());
  const [open, setOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");

  useEffect(() => {
    const sync = () => setUser(getActivePaperUser());
    window.addEventListener(PAPER_AUTH_EVENT, sync);
    window.addEventListener("storage", sync);
    if (isCloudAuthConfigured()) {
      syncCloudSession().then((cloudUser) => {
        if (cloudUser) setUser(cloudUser);
      }).catch(() => {});
    }
    return () => {
      window.removeEventListener(PAPER_AUTH_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  const savedUsers = listSavedPaperUsers();
  const shortHandle =
    user.email?.split("@")[0] ||
    user.displayName.split(" ")[0] ||
    user.id.replace("vault_", "").slice(0, 8);
  const memberSince = new Date(user.createdAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const handleCopy = () => {
    navigator.clipboard?.writeText(user.id).catch(() => {});
    triggerHaptic("light");
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = updatePaperUserName(user.id, draftName);
    if (updated) {
      setUser(updated);
      triggerHaptic("medium");
    }
    setEditingName(false);
  };

  const handleExportBackup = () => {
    const out = exportVaultBackup(user.id);
    if (!out) return;
    const blob = new Blob([out.json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = out.filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    triggerHaptic("light");
    setBackupMsg("Backup downloaded ✓");
    window.setTimeout(() => setBackupMsg(null), 2200);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    file.text().then((raw) => {
      const res = importVaultBackup(raw);
      if (res.error) {
        setBackupMsg(res.error);
      } else if (res.user) {
        setUser(res.user);
        setBackupMsg(`Restored ${res.user.displayName} ✓`);
      }
      window.setTimeout(() => setBackupMsg(null), 2800);
    }).catch(() => {
      setBackupMsg("Could not read backup file.");
    });
  };

  return (
    <div className="am-wrap">
      <button
        type="button"
        className="am-chip"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Account ${user.displayName} (${user.id})`}
        onClick={() => {
          triggerHaptic("select");
          setEditingName(false);
          setOpen(true);
        }}
      >
        <span className="am-avatar" aria-hidden="true">{user.avatarInitials}</span>
        <span className="am-id-label">{shortHandle}</span>
        <span className="am-chip-caret" aria-hidden="true">▾</span>
      </button>

      {open &&
        createPortal(
          <>
            <div className="am-backdrop" onClick={() => setOpen(false)} />
            <aside className="am-drawer" role="dialog" aria-modal="true" aria-label="User Account Column">
              <div className="am-grab" aria-hidden="true"><span /></div>

              {/* Luxury Profile Hero */}
              <header className="am-hero">
                <div className="am-hero-top">
                  <span className="am-kicker">
                    <i className="am-status-dot" aria-hidden="true" />
                    {user.mode === "cloud" ? "Cloud Sync Active" : "Local Vault Active"}
                  </span>
                  <button type="button" className="am-close" onClick={() => setOpen(false)} aria-label="Close account column">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="am-head">
                  <span className="am-avatar-lg" aria-hidden="true">{user.avatarInitials}</span>
                  <div className="am-head-txt">
                    {!editingName ? (
                      <div className="am-name-row">
                        <b>{user.displayName}</b>
                        <button
                          type="button"
                          className="am-edit-link"
                          onClick={() => {
                            setDraftName(user.displayName);
                            setEditingName(true);
                          }}
                        >
                          Edit
                        </button>
                      </div>
                    ) : (
                      <form className="am-edit-row" onSubmit={handleSaveName}>
                        <input
                          type="text"
                          value={draftName}
                          autoFocus
                          onChange={(e) => setDraftName(e.target.value)}
                          aria-label="Display name"
                        />
                        <button type="submit" className="am-edit-save">Save</button>
                      </form>
                    )}
                    <small>{user.email || `${getProviderLabel(user.provider)} trader`}</small>
                    <span className="am-prov-badge">{getProviderLabel(user.provider)}</span>
                  </div>
                </div>
              </header>

              {/* Scrollable Vault Details */}
              <div className="am-body">
                <div>
                  <span className="am-section-lbl">Private Vault ID</span>
                  <div className="am-vault-card">
                    <code title={user.id}>{user.id}</code>
                    <button type="button" className="am-copy-btn" onClick={handleCopy}>
                      {copied ? "Copied ✓" : "Copy ID"}
                    </button>
                  </div>
                </div>

                <div>
                  <span className="am-section-lbl">Account Overview</span>
                  <div className="am-stats">
                    <div className="am-stat">
                      <span>Open Positions</span>
                      <strong>{holdingsCount}</strong>
                    </div>
                    <div className="am-stat">
                      <span>Virtual Wallet</span>
                      <strong>₹10,00,000</strong>
                    </div>
                    <div className="am-stat">
                      <span>Saved Vaults</span>
                      <strong>{savedUsers.length}</strong>
                    </div>
                    <div className="am-stat">
                      <span>Member Since</span>
                      <strong>{memberSince}</strong>
                    </div>
                  </div>
                </div>

                {savedUsers.length > 0 && (
                  <div>
                    <span className="am-section-lbl">Saved Accounts on Device</span>
                    <div className="am-switch-list">
                      {savedUsers.map((u) => {
                        const active = u.id === user.id;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            className={`am-switch-row${active ? " is-active" : ""}`}
                            onClick={() => {
                              if (active) return;
                              triggerHaptic("select");
                              const next = signInExistingVault(u.id);
                              if (next) setUser(next);
                            }}
                          >
                            <span className="am-switch-id">
                              <span className="am-avatar" aria-hidden="true">{u.avatarInitials}</span>
                              <span>
                                <b>{u.displayName}</b>
                                <small>{getProviderLabel(u.provider)}{u.email ? ` · ${u.email}` : ""}</small>
                              </span>
                            </span>
                            {active && <span className="am-active-tag">Active</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Pinned Action Bar */}
              <footer className="am-foot">
                <button
                  type="button"
                  className="am-act is-primary"
                  onClick={() => {
                    setOpen(false);
                    onOpenPortfolio();
                  }}
                >
                  <span>Open Paper Portfolio</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  className="am-act"
                  onClick={() => {
                    setOpen(false);
                    setAuthOpen(true);
                  }}
                >
                  <span>Add or Switch Account</span>
                  <span aria-hidden="true">+</span>
                </button>
                <button
                  type="button"
                  className="am-act"
                  onClick={handleExportBackup}
                >
                  <span>Export Vault Backup</span>
                  <span aria-hidden="true">↓</span>
                </button>
                <label className="am-act" style={{ cursor: "pointer" }}>
                  <span>Restore Vault Backup</span>
                  <span aria-hidden="true">↑</span>
                  <input type="file" accept="application/json,.json" hidden onChange={handleImportBackup} />
                </label>
                {backupMsg && (
                  <small style={{ textAlign: "center", color: "#2dd4bf", fontSize: 11 }}>{backupMsg}</small>
                )}
                <button
                  type="button"
                  className="am-act is-danger"
                  onClick={() => {
                    setOpen(false);
                    signOutPaperUser();
                  }}
                >
                  <span>Sign Out</span>
                  <span aria-hidden="true">↗</span>
                </button>
              </footer>
            </aside>
          </>,
          document.body,
        )}

      {authOpen && (
        <PaperAuthModal
          onSuccess={() => setAuthOpen(false)}
          onClose={() => setAuthOpen(false)}
        />
      )}
    </div>
  );
}
