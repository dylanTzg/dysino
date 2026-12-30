import { randomInt } from "node:crypto";
import type { Rng } from "@blackjack/shared";

/**
 * RNG cryptographique pour le mélange de Fisher-Yates :
 * crypto.randomInt sur une plage de 2^32, normalisé dans [0, 1).
 */
export const cryptoRng: Rng = () => randomInt(0, 2 ** 32) / 2 ** 32;
