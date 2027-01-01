import { describe, expect, it } from "vitest";
import { buildShoe, cardKey, type Card, type Rank, type Suit } from "../src/cards";
import { DEFAULT_CONFIG, type GameConfig } from "../src/config";
import { BlackjackEngine, shuffleInPlace, type Rng } from "../src/engine";

const c = (rank: Rank, suit: Suit = "spades"): Card => ({ rank, suit });

/** RNG déterministe (LCG) pour des tests reproductibles. */
function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const testConfig: GameConfig = { ...DEFAULT_CONFIG, reshuffleThreshold: 0 };

/**
 * Empile le sabot pour que draw() (pop en fin de tableau) distribue
 * les cartes dans l'ordre de distribution réel de la manche.
 * Pour 1 joueur : [carte1 joueur, visible croupier, carte2 joueur, cachée croupier, ...]
 */
function stackedShoe(cardsInDealOrder: Card[]): Card[] {
  return [...cardsInDealOrder].reverse();
}

function makeEngine(
  players: { id: string; chips?: number }[],
  dealOrder: Card[],
  config: GameConfig = testConfig,
): BlackjackEngine {
  return new BlackjackEngine(
    config,
    players.map((p) => ({ id: p.id, name: p.id, chips: p.chips ?? 1000 })),
    seededRng(42),
    { shoe: stackedShoe(dealOrder) },
  );
}

describe("BlackjackEngine - règlements", () => {
  it("paie un blackjack 3:2", () => {
    // Joueur : A + K (blackjack). Croupier : 10 + 8 = 18.
    const engine = makeEngine([{ id: "p1" }], [c("A"), c("10", "hearts"), c("K"), c("8", "clubs")]);
    engine.startRound(new Map([["p1", 100]]));

    expect(engine.phase).toBe("dealer"); // blackjack joueur : servi d'office
    expect(engine.dealerHoleHidden).toBe(false);
    expect(engine.dealerStep()).toBe("done"); // 18 : le croupier reste

    const p = engine.players[0]!;
    expect(p.result).toBe("blackjack");
    expect(p.payout).toBe(150); // 3:2 sur 100
    expect(p.chips).toBe(1150);
  });

  it("rembourse une égalité (push)", () => {
    // Joueur : 10 + 8 = 18. Croupier : 9 + 9 = 18.
    const engine = makeEngine([{ id: "p1" }], [c("10"), c("9", "hearts"), c("8"), c("9", "clubs")]);
    engine.startRound(new Map([["p1", 100]]));
    expect(engine.phase).toBe("playing");

    engine.stand("p1");
    expect(engine.phase).toBe("dealer");
    expect(engine.dealerStep()).toBe("done");

    const p = engine.players[0]!;
    expect(p.result).toBe("push");
    expect(p.payout).toBe(0);
    expect(p.chips).toBe(1000); // mise remboursée
  });

  it("paie une victoire simple 1:1", () => {
    // Joueur : 10 + 9 = 19. Croupier : 10 + 7 = 17.
    const engine = makeEngine([{ id: "p1" }], [c("10"), c("10", "hearts"), c("9"), c("7", "clubs")]);
    engine.startRound(new Map([["p1", 100]]));
    engine.stand("p1");
    engine.dealerStep();

    const p = engine.players[0]!;
    expect(p.result).toBe("win");
    expect(p.payout).toBe(100);
    expect(p.chips).toBe(1100);
  });

  it("fait perdre la mise en cas de dépassement", () => {
    // Joueur : 10 + 6 = 16, tire un K -> 26. Croupier : 10 + 7 = 17.
    const engine = makeEngine(
      [{ id: "p1" }],
      [c("10"), c("10", "hearts"), c("6"), c("7", "clubs"), c("K", "diamonds")],
    );
    engine.startRound(new Map([["p1", 100]]));
    engine.hit("p1");

    const p = engine.players[0]!;
    expect(p.stood).toBe(true); // servi automatiquement
    expect(engine.phase).toBe("dealer");
    engine.dealerStep();

    expect(p.result).toBe("bust");
    expect(p.payout).toBe(-100);
    expect(p.chips).toBe(900);
  });

  it("double la mise, tire une seule carte puis sert", () => {
    // Joueur : 5 + 6 = 11, double et tire un 10 -> 21. Croupier : 10 + 7 = 17.
    const engine = makeEngine(
      [{ id: "p1" }],
      [c("5"), c("10", "hearts"), c("6"), c("7", "clubs"), c("10", "diamonds")],
    );
    engine.startRound(new Map([["p1", 100]]));
    engine.double("p1");

    const p = engine.players[0]!;
    expect(p.bet).toBe(200);
    expect(p.doubled).toBe(true);
    expect(p.cards).toHaveLength(3);
    expect(p.stood).toBe(true);
    expect(engine.phase).toBe("dealer");

    engine.dealerStep(); // 17 : reste
    expect(p.result).toBe("win");
    expect(p.payout).toBe(200);
    expect(p.chips).toBe(1200); // 1000 - 100 (mise) - 100 (double) + 400
  });

  it("refuse de doubler sans solde suffisant", () => {
    const engine = makeEngine(
      [{ id: "p1", chips: 150 }],
      [c("5"), c("10", "hearts"), c("6"), c("7", "clubs"), c("10", "diamonds")],
    );
    engine.startRound(new Map([["p1", 100]])); // il reste 50 jetons
    expect(() => engine.double("p1")).toThrow();
  });

  it("refuse de doubler après une troisième carte", () => {
    const engine = makeEngine(
      [{ id: "p1" }],
      [c("5"), c("10", "hearts"), c("6"), c("7", "clubs"), c("2", "diamonds"), c("3", "spades")],
    );
    engine.startRound(new Map([["p1", 100]]));
    engine.hit("p1"); // 5 + 6 + 2 = 13, toujours en jeu
    expect(() => engine.double("p1")).toThrow();
  });

  it("refuse une action hors tour ou hors phase", () => {
    // 2 joueurs. Distribution : p1a, p2a, visible, p1b, p2b, cachée.
    const engine = makeEngine(
      [{ id: "p1" }, { id: "p2" }],
      [c("10"), c("9", "hearts"), c("10", "diamonds"), c("6"), c("7", "clubs"), c("7", "spades")],
    );
    engine.startRound(
      new Map([
        ["p1", 100],
        ["p2", 100],
      ]),
    );
    expect(engine.activePlayerId).toBe("p1");
    expect(() => engine.hit("p2")).toThrow();

    engine.stand("p1");
    expect(engine.activePlayerId).toBe("p2");
    expect(() => engine.stand("p1")).toThrow();

    engine.stand("p2");
    expect(engine.phase).toBe("dealer");
    expect(() => engine.hit("p2")).toThrow();
  });
});

describe("BlackjackEngine - croupier", () => {
  it("reste sur tout 17, y compris un 17 souple", () => {
    // Croupier : A + 6 = 17 souple. Joueur : 10 + 9 = 19.
    const engine = makeEngine(
      [{ id: "p1" }],
      [c("10"), c("A", "hearts"), c("9"), c("6", "clubs"), c("5", "diamonds")],
    );
    engine.startRound(new Map([["p1", 100]]));
    engine.stand("p1");

    expect(engine.dealerStep()).toBe("done");
    expect(engine.dealerCards).toHaveLength(2); // aucun tirage
    expect(engine.players[0]!.result).toBe("win"); // 19 > 17
  });

  it("tire sur 17 souple si la configuration l'exige", () => {
    const config: GameConfig = { ...testConfig, dealerStandsOnSoft17: false };
    const engine = makeEngine(
      [{ id: "p1" }],
      [c("10"), c("A", "hearts"), c("9"), c("6", "clubs"), c("5", "diamonds")],
      config,
    );
    engine.startRound(new Map([["p1", 100]]));
    engine.stand("p1");

    expect(engine.dealerStep()).toBe("hit"); // 17 souple -> tire le 5 (A+6+5 = 12)
    expect(engine.dealerCards).toHaveLength(3);
  });

  it("tire jusqu'à 16 inclus", () => {
    // Croupier : 10 + 6 = 16, tire un 5 -> 21. Joueur : 10 + 9 = 19.
    const engine = makeEngine(
      [{ id: "p1" }],
      [c("10"), c("10", "hearts"), c("9"), c("6", "clubs"), c("5", "diamonds")],
    );
    engine.startRound(new Map([["p1", 100]]));
    engine.stand("p1");

    expect(engine.dealerStep()).toBe("hit");
    expect(engine.dealerCards).toHaveLength(3);
    expect(engine.dealerStep()).toBe("done"); // 21 : reste
    expect(engine.players[0]!.result).toBe("lose"); // 19 < 21
  });

  it("fait gagner tous les joueurs restants quand il dépasse", () => {
    // Croupier : 10 + 6 = 16, tire un K -> 26. Joueur : 10 + 8 = 18.
    const engine = makeEngine(
      [{ id: "p1" }],
      [c("10"), c("10", "hearts"), c("8"), c("6", "clubs"), c("K", "diamonds")],
    );
    engine.startRound(new Map([["p1", 100]]));
    engine.stand("p1");
    engine.dealerStep(); // tire K -> 26
    engine.dealerStep(); // dépassement -> settle

    const p = engine.players[0]!;
    expect(p.result).toBe("win");
    expect(p.payout).toBe(100);
  });
});

describe("BlackjackEngine - vérification du blackjack du croupier", () => {
  it("termine la manche immédiatement si as visible + blackjack", () => {
    // Croupier : A visible + K cachée. Joueur : 10 + 9.
    const engine = makeEngine([{ id: "p1" }], [c("10"), c("A", "hearts"), c("9"), c("K", "clubs")]);
    engine.startRound(new Map([["p1", 100]]));

    expect(engine.phase).toBe("settlement");
    expect(engine.dealerHoleHidden).toBe(false);
    const p = engine.players[0]!;
    expect(p.result).toBe("dealer_blackjack");
    expect(p.payout).toBe(-100);
    expect(p.chips).toBe(900);
  });

  it("termine aussi la manche si 10 visible + blackjack", () => {
    const engine = makeEngine([{ id: "p1" }], [c("10"), c("10", "hearts"), c("9"), c("A", "clubs")]);
    engine.startRound(new Map([["p1", 100]]));
    expect(engine.phase).toBe("settlement");
    expect(engine.players[0]!.result).toBe("dealer_blackjack");
  });

  it("égalité quand le joueur a aussi blackjack", () => {
    // Joueur : A + K. Croupier : A visible + K cachée.
    const engine = makeEngine([{ id: "p1" }], [c("A"), c("A", "hearts"), c("K"), c("K", "clubs")]);
    engine.startRound(new Map([["p1", 100]]));

    expect(engine.phase).toBe("settlement");
    const p = engine.players[0]!;
    expect(p.result).toBe("push");
    expect(p.chips).toBe(1000);
  });

  it("laisse jouer les joueurs si le croupier n'a pas blackjack", () => {
    // As visible mais cachée = 6 : pas de blackjack.
    const engine = makeEngine([{ id: "p1" }], [c("10"), c("A", "hearts"), c("9"), c("6", "clubs")]);
    engine.startRound(new Map([["p1", 100]]));
    expect(engine.phase).toBe("playing");
    expect(engine.dealerHoleHidden).toBe(true);
  });
});

describe("BlackjackEngine - mises et sabot", () => {
  it("un joueur sans mise passe la manche", () => {
    const engine = makeEngine(
      [{ id: "p1" }, { id: "p2" }],
      [c("10"), c("9", "hearts"), c("8"), c("7", "clubs"), c("5", "diamonds")],
    );
    engine.startRound(new Map([["p1", 100]]));

    const p2 = engine.players.find((p) => p.id === "p2")!;
    expect(p2.sittingOut).toBe(true);
    expect(p2.cards).toHaveLength(0);
    expect(p2.bet).toBe(0);
    expect(engine.activePlayerId).toBe("p1");

    engine.stand("p1");
    engine.dealerStep(); // croupier 9+7=16 -> tire le 5 -> 21
    engine.dealerStep(); // 21 -> reste et règle la manche
    expect(p2.result).toBe("sitting_out");
    expect(p2.chips).toBe(1000); // inchangé
  });

  it("remélange le sabot quand il reste moins de 25 % des cartes", () => {
    const smallShoe = buildShoe(1).slice(0, 50); // 50 cartes < 104 (25 % de 416)
    const engine = new BlackjackEngine(
      DEFAULT_CONFIG, // seuil 0.25 -> 104 cartes
      [{ id: "p1", name: "p1", chips: 1000 }],
      seededRng(7),
      { shoe: smallShoe },
    );
    engine.startRound(new Map([["p1", 100]]));
    // Sabot reconstruit (416) puis 4 cartes distribuées.
    expect(engine.shoe.length).toBe(412);
  });

  it("distribue aux sept joueurs et au croupier puis conserve le sabot",()=>{
    const players=Array.from({length:7},(_,i)=>({id:String(i),name:String(i),chips:1000}));
    expect(()=>new BlackjackEngine(DEFAULT_CONFIG,[...players,{id:"8",name:"8",chips:1000}],seededRng(7))).toThrow("Table complète");
    const engine=new BlackjackEngine(DEFAULT_CONFIG,players,seededRng(7));
    const bets=new Map(players.map(p=>[p.id,10]));
    engine.startRound(bets);
    expect(engine.players.every(p=>p.cards.length===2)).toBe(true);
    expect(engine.dealerCards).toHaveLength(2);
    expect(engine.shoe).toHaveLength(400);
    while(engine.phase==="playing")engine.stand(engine.activePlayerId!);
    while(engine.phase==="dealer")engine.dealerStep();
    const left=engine.shoe.length;
    const next=new BlackjackEngine(DEFAULT_CONFIG,players,seededRng(1),{shoe:engine.shoe});
    next.startRound(bets);
    expect(next.shoe).toHaveLength(left-16);
  });

  it("ne remélange pas au-dessus du seuil", () => {
    const bigShoe = buildShoe(6); // 312 cartes
    const engine = new BlackjackEngine(
      DEFAULT_CONFIG,
      [{ id: "p1", name: "p1", chips: 1000 }],
      seededRng(7),
      { shoe: bigShoe },
    );
    engine.startRound(new Map([["p1", 100]]));
    expect(engine.shoe.length).toBe(308); // 312 - 4, pas de reconstruction
  });
});

describe("shuffleInPlace", () => {
  it("produit une permutation (mêmes cartes)", () => {
    const shoe = buildShoe(2);
    const before = shoe.map(cardKey).sort();
    shuffleInPlace(shoe, seededRng(123));
    expect(shoe.map(cardKey).sort()).toEqual(before);
  });

  it("est déterministe pour un même seed", () => {
    const a = buildShoe(1);
    const b = buildShoe(1);
    shuffleInPlace(a, seededRng(99));
    shuffleInPlace(b, seededRng(99));
    expect(a.map(cardKey)).toEqual(b.map(cardKey));
  });
});
