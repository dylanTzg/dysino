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

/** 5 places autour de la table ; l'index 0 est côté caméra (joueur local). */
export const SEAT_ANCHORS: SeatAnchor[] = [
  { position: [0, 0, 3.1] },
  { position: [-2.9, 0, 1.4] },
  { position: [-2.2, 0, -2.2] },
  { position: [2.2, 0, -2.2] },
  { position: [2.9, 0, 1.4] },
];

/** Le croupier se tient derrière la table, face aux joueurs. */
export const DEALER_POS: [number, number, number] = [0, 0, -5.05];

/** Cartes du croupier, posées devant lui sur le tapis. */
export const DEALER_CARDS_POS: [number, number, number] = [0, CARD_Y, -2.9];

/** Sabot à cartes, à portée de main du croupier. */
export const SHOE_POS: [number, number, number] = [-2.0, TABLE_Y + 0.14, -3.4];

/** Couleurs cartoon des avatars, par place. */
export const AVATAR_SHIRT_COLORS = ["#e74c3c", "#3498db", "#2ecc71", "#f1c40f", "#9b59b6"];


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

/** Rotation Y pour qu'une carte posée à (x, z) ait son haut tourné vers le centre. */
function facingCenter(x: number, z: number): number {
  return Math.atan2(x, z);
}

/** Position et orientation d'une carte dans une main en éventail devant la place. */
export function cardPosition(
  seatIndex: number,
  cardIndex: number,
  cardCount: number,
): { position: [number, number, number]; rotationY: number } {
  const anchor = SEAT_ANCHORS[seatIndex] ?? SEAT_ANCHORS[0]!;
  const [x, , z] = anchor.position;
  const len = Math.hypot(x, z) || 1;
  // Avance vers le centre de la table.
  const towardX = (-x / len) * 1.05;
  const towardZ = (-z / len) * 1.05;
  // Éventail perpendiculaire à la direction du centre.
  const spread = 0.36;
  const offset = (cardIndex - (cardCount - 1) / 2) * spread;
  const perpX = (-z / len) * 1;
  const perpZ = (x / len) * 1;
  return {
    position: [
      x + towardX + perpX * offset,
      CARD_Y + cardIndex * 0.002,
      z + towardZ + perpZ * offset,
    ],
    rotationY: facingCenter(x, z) + offset * 0.4,
  };
}

/** Emplacement du tapis de mise devant une place. */
export function betSpotPosition(seatIndex: number): [number, number, number] {
  // La mise locale reste à gauche de l'éventail et au-dessus des commandes.
  if (seatIndex === 0) return [-1.34, TABLE_Y + 0.015, 1.94];
  const anchor = SEAT_ANCHORS[seatIndex] ?? SEAT_ANCHORS[0]!;
  const [x, , z] = anchor.position;
  const len = Math.hypot(x, z) || 1;
  return [x - (x / len) * 0.29, TABLE_Y + 0.015, z - (z / len) * 0.29];
}

/**
 * Attribution des places : le joueur local occupe toujours la place 0 ;
 * les autres remplissent les places restantes dans un ordre stable.
 */
export function assignSeats(playerIds: string[], selfId: string): Map<string, number> {
  const seats = new Map<string, number>();
  const others = playerIds.filter((id) => id !== selfId).sort();
  const ordered = [selfId, ...others];
  ordered.forEach((id, index) => {
    if (index < SEAT_ANCHORS.length) seats.set(id, index);
  });
  return seats;
}

