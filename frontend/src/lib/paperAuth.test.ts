import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  exportVaultBackup,
  getActivePaperUser,
  importVaultBackup,
  loadVaultPortfolioSnapshot,
  saveVaultPortfolioSnapshot,
  signInLocalVault,
} from "./paperAuth";

describe("paper vault backups", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
        clear: () => values.clear(),
      },
      dispatchEvent: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips account and portfolio data through an exported backup", () => {
    const user = signInLocalVault({
      provider: "email",
      displayName: "Test Trader",
      email: "trader@example.test",
    });
    const portfolio = { cash: 125_000, holdings: [{ symbol: "INFY.NS", quantity: 4 }] };
    saveVaultPortfolioSnapshot(user.id, portfolio);

    const backup = exportVaultBackup(user.id);
    expect(backup).not.toBeNull();
    window.localStorage.clear();

    const result = importVaultBackup(backup!.json);

    expect(result.error).toBeUndefined();
    expect(result.user).toMatchObject({
      id: user.id,
      provider: "email",
      displayName: "Test Trader",
      email: "trader@example.test",
    });
    expect(getActivePaperUser()).toMatchObject({ id: user.id, displayName: "Test Trader" });
    expect(loadVaultPortfolioSnapshot(user.id)).toEqual(portfolio);
  });

  it("rejects malformed JSON", () => {
    expect(importVaultBackup("{")).toEqual({ error: "Backup file is not valid JSON." });
  });
});
