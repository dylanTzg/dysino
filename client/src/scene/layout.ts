export { AVATAR_SHIRT_COLORS } from "@blackjack/shared";

/**
 * Géométrie de la table et placement des éléments de jeu.
 * La table est un cercle de rayon ~4.3 ; le joueur local occupe toujours
 * la place 0, côté caméra (z positif). Le croupier se tient derrière la
 * table, côté z négatif.
 */

export const TABLE_Y = 0.95; // hauteur du tapis
export const CARD_Y = TABLE_Y + 0.035;
export const TABLE_RADIUS = 4.25;

export interface SeatAnchor {
  position: [number, number, number];
}

/** 7 places autour de la table ; l'index 0 est côté caméra (joueur local). */
export const SEAT_ANCHORS: SeatAnchor[] = [
  { position: [0, 0, 3.1] },
  { position: [-2.5, 0, 2.45] },
  { position: [-3.4, 0, -.05] },
  { position: [-2.55, 0, -2.25] },
  { position: [2.55, 0, -2.25] },
  { position: [3.4, 0, -.05] },
  { position: [2.5, 0, 2.45] },
];

/** Le croupier se tient derrière la table, face aux joueurs. */
export const DEALER_POS: [number, number, number] = [0, 0, -5.05];

/** Cartes du croupier, posées devant lui sur le tapis. */
export const DEALER_CARDS_POS: [number, number, number] = [0, CARD_Y, -2.9];

/** Sabot à cartes, à portée de main du croupier. */
export const SHOE_POS: [number, number, number] = [-2.0, TABLE_Y + 0.14, -3.4];

/** Rayon auquel les avatars sont assis (à l'extérieur du bord de table). */
export const AVATAR_RADIUS = 5.1;

/** Position assise d'un avatar, tournée vers le centre de la table. */
export function avatarTransform(seatIndex: number): {
  position: [number, number, number];
  rotationY: number;
} {
  const anchor = SEAT_ANCHORS[seatIndex] ?? SEAT_ANCHORS[0]!;
  const [x, , z] = anchor.position;
  const len = Math.hypot(x, z) || 1;
  const px = (x / len) * AVATAR_RADIUS;
  const pz = (z / len) * AVATAR_RADIUS;
  return {
    position: [px, 0, pz],
    // L'avatar fait face au centre de la table.
    rotationY: Math.atan2(-px, -pz),
  };
}

// Zones du tapis vues depuis la caméra. Chaque paire reste dans sa zone,
// y compris lorsque les sept places sont occupées et que M2 est doublée.
const zones = [
  [0, 2.66],
  [-2.25, 1.15], [-2.56, -.37], [-2.08, -1.90],
  [2.08, -1.90], [2.56, -.37], [2.25, 1.15],
] as const;

export function handLayout(seat: number, index: number, count: number, cards: number) {
  const local = seat === 0;
  const split = count > 1;
  const [center, z] = zones[seat] ?? zones[0];
  const side = index === 0 ? -1 : 1;
  const x = center + (split ? side * (local ? 0.92 : 0.57) : 0);
  const scale = local ? (split ? 1.08 : 1.2) : split ? 0.65 : 0.81;
  const span = local ? (split ? 0.89 : 1.56) : split ? 0.57 : 1.04;
  const gap = Math.min(0.35 * scale, span / Math.max(1, cards - 1));
  // Avant la distribution, le panneau des mises recouvre le bord proche.
  const bet: [number, number, number] = local && !split && cards === 0
    ? [0, TABLE_Y + 0.02, 1.15]
    : local
    ? [split ? side * 2.14 : -1.56, TABLE_Y + 0.02, z]
    : [x, TABLE_Y + 0.02, z + (split ? 0.56 : 0.63)];
  const badge: [number, number, number] = [x, CARD_Y + 0.08, z - scale * 0.48 - (local ? 0.31 : 0.21)];
  return {
    x,
    z,
    scale,
    bet,
    badge,
    card(i: number) {
      const offset = (i - (cards - 1) / 2) * gap;
      const position: [number, number, number] = [
        x + offset,
        CARD_Y + i * 0.003,
        z + offset * offset * 0.13,
      ];
      return { position, rotationY: -offset * 0.22 };
    },
  };
}

/**
 * Attribution des places de caméra : le joueur local occupe la place 0.
 * Le portrait et la couleur utilisent séparément la place serveur du joueur.
 */
export function assignSeats(playerIds: string[], selfId: string): Map<string, number> {
  const seats = new Map<string, number>();
  const others = playerIds.filter((id) => id !== selfId).sort();
  const ordered = playerIds.includes(selfId)?[selfId,...others]:others;
  ordered.forEach((id, index) => {
    if (index < SEAT_ANCHORS.length) seats.set(id, index);
  });
  return seats;
}

/** Aligne les piles sur le tapis, à l'écart de la deuxième main et du bord. */
export function sharedBetLayout(seat: number, split: boolean, piles: number, cards: number) {
  const [x, y, z] = handLayout(seat, 0, split ? 2 : 1, cards).bet;
  const local = seat === 0;
  const gaps = Math.max(1, piles - 1);
  // Devant une main séparée, laisser une marge à la pile de M2.
  const spacing = local
    ? Math.min(.61, (2.94 + x) / gaps)
    : Math.min(.46,(split?1.01:1.75)/gaps);
  const scale = Math.min(local ? 1 : .86, spacing / .55);
  const width = gaps * spacing;
  // La mise locale est à gauche des cartes. Les autres sont devant leur main.
  const left = local && (cards || split) ? x - width : Math.max(-3.64, x - width / 2);
  return { left, y, z, spacing, scale, width };
}
