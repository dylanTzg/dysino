export const AVATAR_SHIRT_COLORS = ["#e74c3c", "#3498db", "#2ecc71", "#f1c40f", "#9b59b6", "#f98435", "#28d4cd"] as const;

/** Couleur publique dérivée de la place serveur, identique sur tous les clients. */
export function avatarColor(seat: number): string {
  const count = AVATAR_SHIRT_COLORS.length;
  const index = ((Math.trunc(seat) % count) + count) % count;
  return AVATAR_SHIRT_COLORS[index]!;
}
