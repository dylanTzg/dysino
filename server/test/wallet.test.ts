import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WalletStore, updateBalance } from "../src/game/wallet";

describe("Jetons invités", () => {
  const initial = { chips: 600, refillAt: 0 };
  it("crédite 20 toutes les trois minutes, même hors ligne", () => {
    const first = updateBalance(initial, -500, 1000);
    expect(first).toEqual({ chips: 100, refillAt: 181000 });
    expect(updateBalance(first, 0, 180999)).toEqual(first);
    expect(updateBalance(first, 0, 181000)).toEqual({ chips: 120, refillAt: 361000 });
    expect(updateBalance(first, 0, 541000)).toEqual({ chips: 160, refillAt: 721000 });
    expect(updateBalance(first, 0, 9000000)).toEqual(initial);
  });
  it("préserve le délai après une autre mise et ne rabote jamais les gains", () => {
    const low = updateBalance(initial, -100, 1000);
    expect(updateBalance(low, -10, 15000).refillAt).toBe(181000);
    const win = updateBalance(low, 500, 110000);
    expect(updateBalance(win, 0, 9000000)).toEqual({ chips: 1000, refillAt: 0 });
    expect(updateBalance(win, -401, 10000000).refillAt).toBe(10180000);
    expect(updateBalance({ ...low, chips: 598 }, 0, 181000)).toEqual(initial);
    expect(() => updateBalance(initial, -601, 100)).toThrow();
  });
  it("garde un solde unique en changeant de table et après redémarrage", () => {
    const dir = mkdtempSync(join(tmpdir(), "dysino-test-"));
    try {
      const store = new WalletStore(dir);
      const key = "1".repeat(64);
      expect(store.enter(key)).toEqual(initial);
      expect(() => store.enter(key)).toThrow();
      const stake = store.change(key, -300);
      store.release(key);
      const other = new WalletStore(dir);
      expect(other.enter(key)).toEqual(stake);
      expect(other.change(key, 0, stake.refillAt)).toEqual({
        chips: 320,
        refillAt: stake.refillAt + 180000,
      });
      expect(other.read("2".repeat(64))).toEqual(initial);
      expect(() => other.read("invalid")).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
