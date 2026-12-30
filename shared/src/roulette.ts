export type CasinoGame = "blackjack" | "roulette";
export const wheel = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31,
  9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
export const spinMs = 6000;
export const stakes = [5, 10, 25, 50, 100, 500];
export const outsideBets = {
  low: "1–18",
  even: "Pair",
  red: "Rouge",
  black: "Noir",
  odd: "Impair",
  high: "19–36",
  d1: "1–12",
  d2: "13–24",
  d3: "25–36",
  c1: "Colonne 1",
  c2: "Colonne 2",
  c3: "Colonne 3",
};
export interface Wager {
  spot: string;
  amount: number;
}
export interface RoulettePlayer {
  seat: number;
  name: string;
  skin?:string;extra?:string;
  chips: number;
  refillAt: number;
  connected: boolean;
  wagers: Wager[];
  payout: number;
}
export interface RouletteSnapshot {
  phase: "betting" | "spinning" | "settlement";
  round: number;
  phaseEndsAt: number;
  result: number;
  history: number[];
  players: Record<string, RoulettePlayer>;
}

export function pocketColor(n: number) {
  return n === 0 ? "green" : wheel.indexOf(n) % 2 === 1 ? "red" : "black";
}

export function validWager(value: unknown): value is Wager {
  if (!value || typeof value !== "object") return false;
  const { spot, amount } = value as Wager;
  return (
    stakes.includes(amount) &&
    typeof spot === "string" &&
    (Object.hasOwn(outsideBets, spot) || /^(?:[0-9]|[12][0-9]|3[0-6])$/.test(spot))
  );
}

export function totalStake(wagers: readonly Wager[]) {
  return wagers.reduce((total, w) => total + w.amount, 0);
}

// Retour brut, mise incluse. Le zéro ne gagne sur aucune chance extérieure.
export function multiplier(spot: string, n: number): number {
  if (spot === String(n)) return 36;
  if (!n) return 0;
  if (spot === "d" + Math.ceil(n / 12) || spot === "c" + (((n - 1) % 3) + 1)) return 3;
  return [pocketColor(n), n % 2 ? "odd" : "even", n <= 18 ? "low" : "high"].includes(spot) ? 2 : 0;
}

export function rouletteProfit(wagers: readonly Wager[], n: number) {
  return wagers.reduce((net, w) => net + w.amount * (multiplier(w.spot, n) - 1), 0);
}



