import type { Point } from "./hall";
export const modes = {
  party: ["🏆", "Dysino Party", "Cinq manches, un podium. Gagne des points à chaque épreuve."],
  bomb: ["💣", "Patate chaude", "Touche un rival pour passer la bombe avant le boum !"],
  chairs: ["🪑", "Chaises musicales", "Danse hors du cercle. Au STOP, fonce sur une chaise libre !"],
  bird: [
    "🐔",
    "Poulet en cavale",
    "Attrape Coco puis garde-le 30 s cumulées. Le contact permet de le voler.",
  ],
  lava: [
    "🌋",
    "Le sol est en lave",
    "Saute sur un meuble avant la montée. Les meubles rouges vont couler !",
  ],
  fight: [
    "🥊",
    "Baston sur le toit",
    "Éjecte tes amis ! F pour saisir puis lancer, E pour pousser, saut pour te libérer.",
  ],
  race: [
    "🚽",
    "Grand Prix WC",
    "Passe les drapeaux dans l’ordre. Deux tours, du turbo et des peaux de banane.",
  ],
  sun: [
    "🗿",
    "Un, deux, trois…",
    "Avance vers la ligne verte. Relâche tout au feu orange ou le gant te renvoie !",
  ],
  bar: [
    "🍹",
    "Service panique",
    "Ensemble, prends les fruits demandés et livre-les au comptoir. Évite les flaques.",
  ],
  spy: ["🕵️", "L’imposteur", "Un mot commun, un intrus. Donne un indice puis vote pour le démasquer."],
  court: ["⚖️", "Le tribunal", "Accusation absurde, plaidoiries improvisées et verdict collectif."],
} as const;
export type Mode = keyof typeof modes;
export type Game = Exclude<Mode, "party">;
export const series: Game[] = ["bomb", "chairs", "bird", "lava", "fight"];
export const colors = ["#54efcd", "#ff88bf", "#ffd16a", "#99b9ff", "#d89bff", "#ff9961", "#83e5ff"];
export const partyCapacity=colors.length;
export const gates = [
  { x: 4, z: 3 },
  { x: 4, z: -3 },
  { x: -4, z: -3 },
  { x: -4, z: 3 },
];
export const spills = [
  { x: 2, z: 0 },
  { x: -2, z: 0 },
  { x: 0.5, z: 1.55 },
];
export const peels = [
  { x: 0, z: 3 },
  { x: 4, z: 0 },
  { x: -1, z: -3 },
  { x: -4, z: 1 },
];
export const fruits = ["🍓", "🥝", "🍋"];
export const stationsBar = [
  { x: -4, z: 2 },
  { x: 0, z: 3 },
  { x: 4, z: 2 },
  { x: 0, z: -3 },
];
export const stools = Array.from({ length: 6 }, (_, i) => ({
  x: 3.36 * Math.cos((i * Math.PI) / 3),
  z: 2.72 * Math.sin((i * Math.PI) / 3),
})).concat({ x: 0, z: 0 });
export function seats(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    x: n === 1 ? 0 : 1.55 * Math.cos((i * 2 * Math.PI) / n),
    z: n === 1 ? 0 : 1.55 * Math.sin((i * 2 * Math.PI) / n),
  }));
}
export type Runner = Point & {
  id: string;
  name: string;
  seat: number;
  skin: string;
  extra: string;
  bot: boolean;
  vx: number;
  vz: number;
  y: number;
  vy: number;
  out: boolean;
  score: number;
  points: number;
  stun: number;
  cool: number;
  carry: number;
  heldBy: string;
  hold: number;
  award: number;
  line: string;
};
export type PartyState = {
  phase: "lobby" | "ready" | "finish" | "play" | "vote" | "break" | "done";
  mode: Mode;
  game: Game;
  players: Runner[];
  remaining: number;
  elapsed: number;
  round: number;
  carrier: string;
  bird: Point;
  signal: string;
  countdown?: number;
  label: string;
  radius: number;
  objects: number[];
  order: number;
  served: number;
  role?: string;
  voted?: boolean;
  goal: number;
};
export const symbols = ["🍌", "🧻", "🐔", "🤡", "🚽", "👑"];
export const triples = [10, 15, 20, 20, 25, 30];
export const slotStakes = [5, 10, 25];
export type Spin = { reels: number[]; stake: number; paid: number };
export function slotMultiplier([a, b, c]: number[]) {
  return a === b && b === c ? triples[a] : a === b || b === c || a === c ? 1 : 0;
}
