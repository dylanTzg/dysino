import { useEffect, useState } from "react";
import { handValue, type ClientState } from "@blackjack/shared";

// Attendre la fin du retournement pour mettre à jour les deux compteurs.
export function useDealerHand(snapshot: ClientState) {
  const count = snapshot.dealerCards.length;
  const revealing = snapshot.phase === "dealer";
  const [shown, setShown] = useState(count);
  useEffect(() => {
    if (!revealing) {
      setShown(count);
      return;
    }
    const timer = setTimeout(() => setShown(count), count === 2 ? 730 : 850);
    return () => clearTimeout(timer);
  }, [count, revealing]);
  return handValue(snapshot.dealerCards.slice(0, revealing ? Math.max(1, shown) : count));
}
