/**
 * Paper Portfolio-only Account & Local Vault Store.
 *
 * Security note:
 * - Zero passwords are ever collected or stored in browser storage.
 * - Stores only non-sensitive profile metadata (opaque vault ID, display name,
 *   provider, optional email) under `ce.paperAuth.v1`.
 * - For true cross-device cloud OAuth (Google / Apple / GitHub / Email OTP),
 *   configure VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY in Vercel/.env and
 *   connect `isCloudAuthConfigured()`.
 */

export type AuthProvider = "google" | "apple" | "github" | "microsoft" | "email";

export interface PaperUser {
  id: string;
  provider: AuthProvider;
  displayName: string;
  email?: string;
  avatarInitials: string;
  createdAt: number;
  lastLoginAt: number;
  mode: "local-vault" | "cloud";
}

interface AuthStore {
  activeUserId: string | null;
  profiles: Record<string, PaperUser>;
}

const AUTH_KEY = "ce.paperAuth.v1";
export const PAPER_AUTH_EVENT = "ce:paper-auth-change";

function notifyAuthChange(): void {
  try {
    window.dispatchEvent(new Event(PAPER_AUTH_EVENT));
  } catch {
    // ignore
  }
}

export function isCloudAuthConfigured(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return Boolean(url && key);
}

function readStore(): AuthStore {
  try {
    const raw = window.localStorage.getItem(AUTH_KEY);
    if (!raw) return { activeUserId: null, profiles: {} };
    const parsed = JSON.parse(raw) as Partial<AuthStore>;
    return {
      activeUserId: typeof parsed.activeUserId === "string" ? parsed.activeUserId : null,
      profiles: parsed.profiles && typeof parsed.profiles === "object" ? parsed.profiles : {},
    };
  } catch {
    return { activeUserId: null, profiles: {} };
  }
}

function writeStore(store: AuthStore): void {
  try {
    window.localStorage.setItem(AUTH_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CE";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function safeVaultId(provider: AuthProvider, key: string): string {
  const normalized = key.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  // Non-reversible short deterministic hash so returning users map to the same local vault slot
  let hash = 2166136261;
  const seed = `${provider}:${normalized}`;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `vault_${provider}_${(hash >>> 0).toString(36)}`;
}

export function getActivePaperUser(): PaperUser | null {
  const store = readStore();
  if (!store.activeUserId) return null;
  return store.profiles[store.activeUserId] ?? null;
}

export function listSavedPaperUsers(): PaperUser[] {
  const store = readStore();
  return Object.values(store.profiles).sort((a, b) => b.lastLoginAt - a.lastLoginAt);
}

export function signInLocalVault(params: {
  provider: AuthProvider;
  displayName?: string;
  email?: string;
}): PaperUser {
  const store = readStore();
  const rawEmail = params.email?.trim().toLowerCase() || "";
  const fallbackName =
    params.displayName?.trim() ||
    (rawEmail ? rawEmail.split("@")[0].replace(/[._-]+/g, " ") : `${params.provider.charAt(0).toUpperCase()}${params.provider.slice(1)} Trader`);

  const id = safeVaultId(params.provider, rawEmail || fallbackName);
  const now = Date.now();
  const existing = store.profiles[id];

  const user: PaperUser = {
    id,
    provider: params.provider,
    displayName: existing?.displayName || fallbackName,
    email: rawEmail || existing?.email,
    avatarInitials: makeInitials(existing?.displayName || fallbackName),
    createdAt: existing?.createdAt ?? now,
    lastLoginAt: now,
    mode: isCloudAuthConfigured() ? "cloud" : "local-vault",
  };

  store.profiles[id] = user;
  store.activeUserId = id;
  writeStore(store);
  notifyAuthChange();
  return user;
}

export function signInExistingVault(userId: string): PaperUser | null {
  const store = readStore();
  const target = store.profiles[userId];
  if (!target) return null;
  target.lastLoginAt = Date.now();
  store.activeUserId = userId;
  writeStore(store);
  notifyAuthChange();
  return target;
}

export function signOutPaperUser(): void {
  const store = readStore();
  store.activeUserId = null;
  writeStore(store);
  notifyAuthChange();
}

export function updatePaperUserName(userId: string, nextName: string): PaperUser | null {
  const cleaned = nextName.trim();
  if (!cleaned) return null;
  const store = readStore();
  const target = store.profiles[userId];
  if (!target) return null;
  target.displayName = cleaned;
  target.avatarInitials = makeInitials(cleaned);
  target.lastLoginAt = Date.now();
  writeStore(store);
  notifyAuthChange();
  return target;
}

export function getProviderLabel(provider: AuthProvider): string {
  switch (provider) {
    case "google":
      return "Google";
    case "apple":
      return "Apple";
    case "github":
      return "GitHub";
    case "microsoft":
      return "Microsoft";
    case "email":
      return "Email";
  }
}

/**
 * Per-account isolated Paper Portfolio snapshot storage (safe opaque vault IDs).
 * Keeps each user's holdings & trades separate and persistent across reloads.
 */
const PORTFOLIO_VAULT_PREFIX = "ce.paperVault.data.";

export function saveVaultPortfolioSnapshot(userId: string, snapshot: unknown): void {
  try {
    window.localStorage.setItem(`${PORTFOLIO_VAULT_PREFIX}${userId}`, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export function loadVaultPortfolioSnapshot<T = unknown>(userId: string): T | null {
  try {
    const raw = window.localStorage.getItem(`${PORTFOLIO_VAULT_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
