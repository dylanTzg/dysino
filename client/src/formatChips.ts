const chips = new Intl.NumberFormat("fr-FR");

/** Même montant exact sur le tapis, dans la liste des joueurs et dans le salon. */
export function formatChips(amount: number) {
  return chips.format(amount);
}
