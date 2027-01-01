import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WalletStore, updateBalance } from "../src/game/wallet";

describe("Jetons invités", () => {
  const initial = { chips: 1000, refillAt: 0 };
  it("crédite 10 jetons par minute, même hors ligne", () => {
    const first = updateBalance(initial, -500, 1000);
    expect(first).toEqual({ chips: 500, refillAt: 61000 });
    expect(updateBalance(first, 0, 60999)).toEqual(first);
    expect(updateBalance(first, 0, 61000)).toEqual({ chips: 510, refillAt: 121000 });
    expect(updateBalance(first, 0, 181000)).toEqual({ chips: 530, refillAt: 241000 });
    expect(updateBalance(first, 0, 9000000)).toEqual(initial);
  });
  it("préserve le délai après une autre mise et ne rabote jamais les gains", () => {
    const low = updateBalance(initial, -100, 1000);
    expect(updateBalance(low, -10, 15000).refillAt).toBe(61000);
    const win = updateBalance(low, 500, 51000);
    expect(updateBalance(win, 0, 9000000)).toEqual({ chips: 1400, refillAt: 0 });
    expect(updateBalance(win, -401, 10000000).refillAt).toBe(10060000);
    expect(updateBalance({ ...low, chips: 998 }, 0, 61000)).toEqual(initial);
    expect(() => updateBalance(initial, -1001, 100)).toThrow();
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
        chips: 710,
        refillAt: stake.refillAt + 60000,
      });
      expect(other.read("2".repeat(64))).toEqual(initial);
      expect(() => other.read("invalid")).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("complète les anciens soldes une seule fois et préserve les gains", () => {
    const dir = mkdtempSync(join(tmpdir(), "dysino-upgrade-"));
    try {
      const store = new WalletStore(dir);
      for (const chips of [400, 12000]) {
        const key = String(chips).padStart(64, "0");
        writeFileSync(join(dir, key + ".json"), JSON.stringify({ chips, refillAt: 0 }));
        expect(store.enter(key).chips).toBe(Math.max(chips, 1000));
        store.change(key, -100);
        store.release(key);
        expect(store.read(key).chips).toBe(Math.max(chips, 1000) - 100);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("adapte une seule fois les recharges déjà programmées sur trois minutes", () => {
    const dir = mkdtempSync(join(tmpdir(), "dysino-refill-"));
    try {
      const store = new WalletStore(dir);
      const key = "a".repeat(64);
      writeFileSync(join(dir, key + ".json"), JSON.stringify({ walletVersion: 2, chips: 500, refillAt: 181000 }));
      expect(store.read(key, 61000)).toEqual({ chips: 510, refillAt: 121000 });
      expect(store.read(key, 61000)).toEqual({ chips: 510, refillAt: 121000 });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("transfère les jetons avec validation et persistance", () => {
    const dir = mkdtempSync(join(tmpdir(), "dysino-transfer-test-"));
    try {
      const store = new WalletStore(dir);
      const from = "1".repeat(64);
      const to = "2".repeat(64);
      const result = store.transfer(from, to, 125, 1000);
      expect(result.sender.chips).toBe(875);
      expect(result.recipient.chips).toBe(1125);
      expect(store.read(from, 1000).chips).toBe(875);
      expect(store.read(to, 1000).chips).toBe(1125);
      expect(() => store.transfer(from, to, 1000, 1000)).toThrow("Solde insuffisant");
      expect(() => store.transfer(from, from, 10, 1000)).toThrow("Choisis un autre joueur.");
      expect(() => store.transfer(from, to, 1.5, 1000)).toThrow("Montant invalide");
      store.enter(from);
      expect(() => store.transfer(from, to, 10, 1000)).toThrow("Terminez la partie en cours");
      store.release(from);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

it("crédite une main suivie après le passage à la roulette sans libérer la nouvelle table", () => {
  const dir=mkdtempSync(join(tmpdir(),"dysino-follow-"));
  try {
    const store=new WalletStore(dir), key="b".repeat(64);
    store.enter(key);
    store.change(key,-30);
    store.release(key);
    store.enter(key);
    store.change(key,-15);
    expect(store.settleAway(key,60,30)).toMatchObject({chips:1015,wins:1});
    expect(()=>store.enter(key)).toThrow();
    expect(store.change(key,5).chips).toBe(1020);
    store.release(key);
    expect(new WalletStore(dir).read(key).chips).toBe(1020);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
