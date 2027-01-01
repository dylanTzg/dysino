import type { Room } from "colyseus";
import { expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WalletStore } from "../src/game/wallet";
import { atelier, items } from "@blackjack/shared";
import { installEmotes } from "../src/rooms/emotes";

it("conserve les achats des quatre collections et les deux emplacements équipés", () => {
  const dir = mkdtempSync(join(tmpdir(), "dysino-atelier-"));
  try {
    const store = new WalletStore(dir);
    const key = "c".repeat(64);
    expect(new Set(items.map(item => item.id)).size).toBe(items.length);
    expect(atelier).toHaveLength(20);
    expect(() => store.transact(key, "shop", "buy", "dragon")).toThrow();
    const total = atelier.reduce((sum, item) => sum + item.cost, 0);
    store.arcade(key, total);
    store.transact(key, "atm", "withdraw", total);
    for (const item of atelier) {
      const profile = store.transact(key, "shop", "buy", item.id);
      expect(profile[item.type]).toBe(item.id);
    }
    store.transact(key, "shop", "equip", "tide");
    store.transact(key, "shop", "equip", "katana");
    expect(new WalletStore(dir).read(key)).toMatchObject({
      skin: "tide", extra: "katana", cash: 0, owned: atelier.map(item => item.id),
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("filtre les gestes inconnus et limite les répétitions par joueur", () => {
  const room = { onMessage: vi.fn(), broadcast: vi.fn() };
  installEmotes(room as unknown as Room);
  const handle = room.onMessage.mock.calls[0]![1];
  const alice = { sessionId: "a" };
  const bob = { sessionId: "b" };
  handle(alice, "inconnu");
  handle(alice, "wave");
  handle(alice, "wave");
  handle(bob, "wave");
  expect(room.broadcast.mock.calls).toEqual([
    ["emote", { sender: "a", id: "wave" }],
    ["emote", { sender: "b", id: "wave" }],
  ]);
});

it("conserve la tenue équipée et débite chaque verre une seule fois", () => {
  const dir = mkdtempSync(join(tmpdir(), "dysino-bar-"));
  try {
    const store = new WalletStore(dir);
    const key = "a".repeat(64);
    store.transact(key, "atm", "withdraw", 500);
    store.transact(key, "shop", "buy", "goldtn");
    expect(() => store.transact(key, "shop", "buy", "goldtn")).toThrow("Déjà acheté");
    store.transact(key, "bar", "buy", "mint");
    store.transact(key, "sofa", "drink", "mint");
    expect(() => store.transact(key, "sofa", "drink", "mint")).toThrow("Verre vide");
    expect(new WalletStore(dir).read(key)).toMatchObject({
      chips: 500,
      cash: 250,
      skin: "goldtn",
      owned: ["goldtn"],
      drinks: { mint: 0 },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("déduit les pourboires autorisés sans toucher aux espèces ni aux mises", () => {
  const dir = mkdtempSync(join(tmpdir(), "dysino-cabaret-"));
  try {
    const store = new WalletStore(dir);
    const key = "b".repeat(64);
    store.transact(key, "atm", "withdraw", 975);
    expect(() => store.transact(key, "bar", "tip", 5)).toThrow();
    for (const value of [-5, 0, 1, "5", 50])
      expect(() => store.transact(key, "club", "tip", value)).toThrow();
    expect(store.transact(key, "club", "tip", 20)).toMatchObject({ chips: 5, cash: 975 });
    store.enter(key);
    expect(() => store.transact(key, "club", "tip", 5)).toThrow();
    store.release(key);
    store.transact(key, "club", "tip", 5);
    expect(new WalletStore(dir).read(key)).toMatchObject({ chips: 0, cash: 975 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
