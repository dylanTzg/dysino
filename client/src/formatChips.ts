import {tr} from "./i18n";
const formats = new Map(["fr-FR","en-US"].map(locale => [locale, new Intl.NumberFormat(locale)]));

/** Même montant exact sur le tapis, dans la liste des joueurs et dans le salon. */
export function formatChips(amount: number) {
  return formats.get(tr("fr-FR"))!.format(amount);
}
