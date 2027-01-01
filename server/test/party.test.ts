import { it, expect, vi } from "vitest";
import {
  modes,
  series,
  slotMultiplier,
  symbols,
  triples,
  type Mode,
  type Visitor,
} from "@blackjack/shared";
import { Party, collide } from "../src/game/party";
import { WalletStore } from "../src/game/wallet";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

function setup(mode: Mode, n = 3, pay = vi.fn(() => true)) {
  const room = new Party(pay);
  for (let i = 0; i < n; i++)
    room.join({ id: String(i), seat: i, name: "Jo" + i, skin: "", extra: "" } as Visitor);
  room.command("0", { type: "mode", mode });
  room.command("0", { type: "start" });
  for (let i = 0; i < 91; i++) room.tick();
  return room;
}
it.each(Object.keys(modes) as Mode[])("termine %s sans bloquer même sans commandes", (mode) => {
  const pay = vi.fn(() => true),
    r = setup(mode, 3, pay);
  expect(r.s.phase).toBe("play");
  const seen = new Set<string>();
  for (let i = 0; i < 12000 && r.s.phase !== "done"; i++) {
    seen.add(r.s.game);
    r.tick();
  }
  expect(r.s.phase).toBe("done");
  expect(Array.from(seen)).toEqual(mode === "party" ? series : [mode]);
  for (const p of r.s.players) expect(Number.isFinite(p.x + p.z + p.y + p.score + p.points)).toBe(true);
  expect(pay).toHaveBeenCalledTimes(mode === "party" ? 3 : 0);
});
it("sépare les joueurs et conserve la quantité de mouvement horizontale", () => {
  const [a, b] = setup("fight").s.players;
  Object.assign(a, { x: 0, z: 0, vx: 5 });
  Object.assign(b, { x: 0.72, z: 0, vx: -2 });
  collide(a, b);
  expect(a.vx + b.vx).toBeCloseTo(3);
  expect(b.vx).toBeGreaterThan(a.vx);
  expect(b.x - a.x).toBeCloseTo(0.96);
});
it("transmet la bombe au contact et empêche un renvoi instantané", () => {
  const r = setup("bomb"),
    [a, b] = r.s.players;
  r.s.carrier = a.id;
  Object.assign(a, { x: 0, z: 0 });
  Object.assign(b, { x: 0.96, z: 0 });
  r.tick();
  expect(r.s.carrier).toBe(b.id);
  r.tick();
  expect(r.s.carrier).toBe(b.id);
});
it("borne les entrées, amortit la course et applique la gravité", () => {
  const r = setup("bird"),
    p = r.s.players[0];
  r.command("0", { type: "input", x: 1000, z: 0 });
  r.tick();
  expect(p.vx).toBe(0);
  r.command("0", { type: "input", x: -1, z: 0, jump: true });
  r.tick();
  expect(p.y).toBeGreaterThan(0);
  expect(p.vx).toBeLessThan(0);
  r.command("0", { type: "input", x: 0, z: 0 });
  for (let i = 0; i < 50; i++) r.tick();
  expect(p.y).toBe(0);
  expect(Math.abs(p.vx)).toBeLessThan(0.01);
});
it("garde les rôles privés et comptabilise un seul vote par personne", () => {
  const r = setup("spy");
  const spy = r.s.players.find((p) => r.view(p.id).role === "Imposteur")!;
  expect(r.s.players.filter((p) => r.view(p.id).role === "Imposteur")).toHaveLength(1);
  expect(JSON.stringify(r.view(spy.id))).not.toContain(
    r.view(r.s.players.find((p) => p !== spy)!.id).role,
  );
  for (const p of r.s.players) r.command(p.id, { type: "line", text: "Indice" });
  r.tick();
  expect(r.s.phase).toBe("vote");
  for (const p of r.s.players) {
    r.command(p.id, { type: "vote", value: p === spy ? r.s.players.find((q) => q !== p)!.id : spy.id });
    r.command(p.id, { type: "vote", value: "0" });
  }
  r.tick();
  expect(r.s.label).toContain("Démasqué");
});
it("ne verse rien en solo, ni après abandon", () => {
  for (const n of [1, 3]) {
    const pay = vi.fn(() => true),
      r = setup("party", n, pay);
    if (n === 3) r.leave("0");
    for (let i = 0; i < 12000; i++) r.tick();
    expect(r.s.phase).toBe("done");
    expect(pay).not.toHaveBeenCalled();
  }
});
it("respecte la grille de paiement pour tous les tirages", () => {
  for (const a of symbols.keys())
    for (const b of symbols.keys())
      for (const c of symbols.keys()) {
        const distinct = new Set([a, b, c]).size;
        expect(slotMultiplier([a, b, c])).toBe(distinct === 3 ? 0 : distinct === 2 ? 1 : triples[a]);
      }
});
it("règle un tirage en une opération et contrôle la mise", () => {
  const dir = mkdtempSync(join(tmpdir(), "dysino-slots-"));
  try {
    const w = new WalletStore(dir),
      k = "c".repeat(64);
    for (const n of [-1, 0, 1.5, 50, "10"]) expect(() => w.spin(k, n)).toThrow();
    const { result } = w.spin(k, 10);
    expect(w.read(k).chips).toBe(990 + result.paid);
    w.transact(k, "atm", "withdraw", 990 + result.paid);
    expect(() => w.spin(k, 5)).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("autorise seulement l’hôte à lancer, refuse les intrus pendant une manche", () => {
  const r = new Party();
  for (let i = 0; i < 2; i++) r.join({ id: String(i), seat: i } as Visitor);
  r.command("1", { type: "start" });
  expect(r.s.phase).toBe("lobby");
  r.command("0", { type: "mode", mode: "court" });
  r.command("0", { type: "start" });
  expect(r.s.phase).toBe("lobby");
  r.leave("0");
  r.command("1", { type: "mode", mode: "bomb" });
  r.command("1", { type: "start" });
  expect(r.s.phase).toBe("ready");
  expect(r.join({ id: "3" } as Visitor)).toBe(false);
});
it("valide les étapes du circuit dans l’ordre", () => {
  const r = setup("race"),
    p = r.s.players[0];
  Object.assign(p, { x: 4, z: -3 });
  r.tick();
  expect(p.score).toBe(0);
  Object.assign(p, { x: 4, z: 3 });
  r.tick();
  r.tick();
  expect(p.score).toBe(1);
  Object.assign(p, { x: 4, z: -3 });
  r.tick();
  expect(p.score).toBe(2);
});
it("réussit une commande seulement au bon comptoir avec le bon fruit", () => {
  const r = setup("bar", 1),
    p = r.s.players[0];
  r.s.order = 0;
  const serve = (x: number, z: number) => {
    Object.assign(p, { x, z, cool: 0, stun: 0 });
    r.command(p.id, { type: "input", x: 0, z: 0, action: true });
    r.tick();
  };
  serve(4, 2);
  serve(0, -3);
  expect(r.s.served).toBe(0);
  serve(-4, 2);
  serve(0, -3);
  expect(r.s.served).toBe(1);
});
it("éjecte un joueur qui bouge au rouge", () => {
  const r = setup("sun"),
    p = r.s.players[0];
  r.s.signal = "Rouge";
  r.command(p.id, { type: "input", x: 0, z: -1 });
  r.tick();
  expect(p.stun).toBeGreaterThan(0);
  expect(p.vz).toBeGreaterThan(0);
});

it("attribue bien les trois rôles au tribunal, quelle que soit la place de l’accusé", () => {
  for (const seed of [0, 0.5, 0.95]) {
    const random = vi.spyOn(Math, "random").mockReturnValue(seed);
    try {
      const r = setup("court");
      expect(r.s.players.map((p) => r.view(p.id).role).sort()).toEqual([
        "Accusé",
        "Défense",
        "Procureur",
      ]);
    } finally {
      random.mockRestore();
    }
  }
});

it.each(["throw", "escape", "leave", "expire"])("libère la prise après %s", (end) => {
  const r = setup("fight"),
    [a, b, c] = r.s.players;
  Object.assign(a, { x: 0, z: 0 });
  Object.assign(b, { x: 1, z: 0 });
  Object.assign(c, { x: -3, z: 0 });
  r.command(a.id, { type: "input", grab: true, x: 0, z: 0 });
  r.tick();
  expect(b.heldBy).toBe(a.id);
  expect(a.carry).toBe(b.seat);
  expect(b.y).toBeGreaterThan(1.7);
  for (let i = 0; i < 13; i++) r.tick();
  if (end === "leave") r.leave(a.id);
  else if (end === "escape") r.command(b.id, { type: "input", jump: true, x: 0, z: -1 });
  else if (end === "throw") r.command(a.id, { type: "input", grab: true, x: 1, z: 0 });
  else for (let i = 0; i < 42; i++) r.tick();
  r.tick();
  expect(b.heldBy).toBe("");
  expect(a.carry).toBe(-1);
  if (end === "throw") expect(b.vx).toBeGreaterThan(8);
});

it("attribue sept places distinctes même avec des numéros de salon éloignés", () => {
  const room = new Party();
  for(let i=0;i<8;i++)
    expect(room.join({id:String(i),seat:21+i*7} as Visitor)).toBe(i<7);
  expect(new Set(room.s.players.map(p=>p.seat)).size).toBe(7);
});
it("conserve la direction tenue au décompte sans déclencher de saut anticipé", () => {
  const room = new Party();
  for(let i=0;i<3;i++) room.join({id:String(i),seat:i} as Visitor);
  room.command("0",{type:"mode",mode:"bird"});
  room.command("0",{type:"start"});
  room.command("0",{type:"input",x:-1,z:0,jump:true});
  for(let i=0;i<92;i++)room.tick();
  expect(room.s.players[0].vx).toBeLessThan(0);
  expect(room.s.players[0].y).toBe(0);
});
it("continue le service seul et ne pénalise pas une action loin des comptoirs", () => {
  const r=setup("bar",2);
  r.leave("1");
  expect(r.s.phase).toBe("play");
  expect(r.s.goal).toBe(6);
  Object.assign(r.s.players[0],{x:0,z:0});
  r.command("0",{type:"input",x:0,z:0,action:true});
  r.tick();
  expect(r.s.players[0].cool).toBe(0);
});
it("supprime la glissade résiduelle au feu rouge", () => {
  const r=setup("sun");
  r.s.signal="Rouge";
  const p=r.s.players[0];
  p.vz=-2;
  const z=p.z;
  r.tick();
  expect(p.z).toBe(z);
  expect(p.stun).toBe(0);
});
it("accepte un saut juste avant de toucher le sol", () => {
  const r=setup("bird"), p=r.s.players[0];
  Object.assign(p,{y:.01,vy:-2});
  r.command("0",{type:"input",x:0,z:0,jump:true});
  r.tick();
  r.tick();
  expect(p.vy).toBeGreaterThan(0);
});

it("protège une chaise prise et ignore un départ de spectateur", () => {
  const r=setup("chairs"), p=r.s.players[0];
  r.s.signal="STOP";
  Object.assign(p,{x:1.55,z:0});
  r.tick();
  expect(p.carry).toBe(0);
  r.leave("absent");
  r.command(p.id,{type:"input",x:1,z:0,jump:true});
  r.tick();
  expect(p).toMatchObject({carry:0,x:1.55,y:0.3});
  expect(r.s.objects[0]).toBe(p.seat);
});
it("une poussée libère la personne portée", () => {
  const r=setup("fight"), [a,b,c]=r.s.players;
  Object.assign(a,{x:0,z:0});
  Object.assign(b,{x:1,z:0});
  Object.assign(c,{x:-1.3,z:0});
  r.command(a.id,{type:"input",x:0,z:0,grab:true});
  r.tick();
  expect(b.heldBy).toBe(a.id);
  r.command(c.id,{type:"input",x:0,z:0,action:true});
  r.tick();
  expect(b.heldBy).toBe("");
  expect(a.carry).toBe(-1);
});
