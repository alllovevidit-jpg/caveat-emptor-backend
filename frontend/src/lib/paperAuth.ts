/**
 * Paper Portfolio-only Account & Vault Store (Local Vault + Supabase Cloud Auth).
 *
 * Security note:
 * - Zero passwords are ever collected or stored in browser storage.
 * - Local Vault stores only non-sensitive profile metadata (opaque vault ID, display name,
 *   provider, optional email) under `ce.paperAuth.v1`.
 * - When `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`)
 *   are set, real cross-device Supabase OAuth / Magic Link and Postgres RLS sync are enabled.
 */

import type { Provider, User } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseConfigured } from "./supabaseClient";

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
  return isSupabaseConfigured;
}

function mapSupabaseProvider(user: User): AuthProvider {
  const raw = String(user.app_metadata?.provider || "email").toLowerCase();
  if (raw === "google") return "google";
  if (raw === "apple") return "apple";
  if (raw === "github") return "github";
  if (raw === "azure" || raw === "microsoft") return "microsoft";
  return "email";
}

function mapSupabaseUser(user: User): PaperUser {
  const provider = mapSupabaseProvider(user);
  const metaName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : "";
  const displayName =
    metaName.trim() ||
    (user.email ? user.email.split("@")[0].replace(/[._-]+/g, " ") : "Cloud Trader");
  const now = Date.now();
  return {
    id: user.id,
    provider,
    displayName,
    email: user.email ?? undefined,
    avatarInitials: makeInitials(displayName),
    createdAt: user.created_at ? Date.parse(user.created_at) : now,
    lastLoginAt: now,
    mode: "cloud",
  };
}

/**
 * Start a real Supabase OAuth flow (Google / Apple / GitHub / Microsoft).
 * Redirects back to `/portfolio/`.
 */
/**
 * Check Supabase's public `/auth/v1/settings` endpoint before redirecting
 * so disabled OAuth providers never send the user to a raw JSON 400 error page.
 */
export async function isCloudProviderEnabled(
  provider: Exclude<AuthProvider, "email">,
): Promise<boolean> {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    "";
  if (!url || !key) return false;
  const sbProvider = provider === "microsoft" ? "azure" : provider;
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3500);
    const resp = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      signal: ctrl.signal,
    });
    window.clearTimeout(timer);
    if (!resp.ok) return false;
    const data = (await resp.json()) as { external?: Record<string, boolean> };
    return Boolean(data?.external?.[sbProvider]);
  } catch {
    return false;
  }
}

export async function signInWithCloudOAuth(
  provider: Exclude<AuthProvider, "email">,
): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: "Cloud auth is not configured yet." };
  const enabled = await isCloudProviderEnabled(provider);
  if (!enabled) {
    return { error: "OAuth provider is not enabled in Supabase yet." };
  }
  const sbProvider: Provider = provider === "microsoft" ? "azure" : provider;
  const redirectTo = `${window.location.origin}/portfolio/`;
  const { error } = await sb.auth.signInWithOAuth({
    provider: sbProvider,
    options: { redirectTo },
  });
  return { error: error ? error.message : null };
}

/**
 * Send a passwordless Supabase Magic Link to the user's email.
 */
export async function signInWithCloudMagicLink(
  email: string,
): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: "Cloud auth is not configured yet." };
  const redirectTo = `${window.location.origin}/portfolio/`;
  const { error } = await sb.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: redirectTo },
  });
  return { error: error ? error.message : null };
}

/**
 * Hydrate active Supabase session into the Paper Portfolio store and ensure
 * a `paper_accounts` row exists for the user (RLS-protected).
 */
export async function syncCloudSession(): Promise<PaperUser | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;

  const user = mapSupabaseUser(data.user);
  const store = readStore();
  store.profiles[user.id] = user;
  store.activeUserId = user.id;
  writeStore(store);

  await sb.from("paper_accounts").upsert(
    {
      user_id: user.id,
      display_name: user.displayName,
      provider: user.provider,
    },
    { onConflict: "user_id", ignoreDuplicates: true },
  );

  notifyAuthChange();
  return user;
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
  const active = store.activeUserId ? store.profiles[store.activeUserId] : null;
  store.activeUserId = null;
  writeStore(store);
  if (active?.mode === "cloud") {
    const sb = getSupabaseClient();
    sb?.auth.signOut().catch(() => {});
  }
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

export interface VaultBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  user: PaperUser;
  portfolioSnapshot: unknown;
}

const MAX_BACKUP_BYTES = 1_000_000;
const ALLOWED_PROVIDERS: ReadonlySet<string> = new Set(["google", "apple", "github", "microsoft", "email"]);

export function exportVaultBackup(userId: string): { filename: string; json: string } | null {
  const store = readStore();
  const user = store.profiles[userId];
  if (!user) return null;
  const payload: VaultBackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    user,
    portfolioSnapshot: loadVaultPortfolioSnapshot(userId),
  };
  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    filename: `caveat-emptor-vault-${user.provider}-${dateStamp}.json`,
    json: JSON.stringify(payload, null, 2),
  };
}

export function importVaultBackup(rawJson: string): { user?: PaperUser; error?: string } {
  if (!rawJson || rawJson.length > MAX_BACKUP_BYTES) {
    return { error: "Backup file is empty or exceeds 1 MB." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { error: "Backup file is not valid JSON." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { error: "Invalid backup structure." };
  }
  const rec = parsed as Partial<VaultBackupPayload>;
  if (rec.schemaVersion !== 1 || !rec.user || typeof rec.user !== "object") {
    return { error: "Unsupported backup schema version." };
  }
  const u = rec.user as Partial<PaperUser>;
  if (
    typeof u.id !== "string" ||
    !/^[a-zA-Z0-9_-]{4,80}$/.test(u.id) ||
    typeof u.displayName !== "string" ||
    !ALLOWED_PROVIDERS.has(String(u.provider))
  ) {
    return { error: "Backup account metadata is invalid." };
  }
  const safeUser: PaperUser = {
    id: u.id,
    provider: u.provider as AuthProvider,
    displayName: u.displayName.trim().slice(0, 64) || "Trader",
    email: typeof u.email === "string" ? u.email.trim().slice(0, 120) : undefined,
    avatarInitials: makeInitials(u.displayName),
    createdAt: typeof u.createdAt === "number" && Number.isFinite(u.createdAt) ? u.createdAt : Date.now(),
    lastLoginAt: Date.now(),
    mode: isCloudAuthConfigured() && u.mode === "cloud" ? "cloud" : "local-vault",
  };
  const store = readStore();
  store.profiles[safeUser.id] = safeUser;
  store.activeUserId = safeUser.id;
  writeStore(store);
  if (rec.portfolioSnapshot !== null && rec.portfolioSnapshot !== undefined) {
    saveVaultPortfolioSnapshot(safeUser.id, rec.portfolioSnapshot);
  }
  notifyAuthChange();
  return { user: safeUser };
}
