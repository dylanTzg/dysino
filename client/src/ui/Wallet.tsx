import { tr } from "../i18n";
import { useState, useEffect } from "react";
import { DEFAULT_CONFIG, REFILL_AMOUNT } from "@blackjack/shared";

export function Refill({ at, chips }: { at: number; chips: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!at) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [at]);
  if (!at) return null;
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  return (
    <small className="refill" title={tr("Prochaine recharge automatique")}>
      +{Math.min(REFILL_AMOUNT, DEFAULT_CONFIG.startingChips - chips)} {tr("dans")} {Math.floor(left / 60)}:
      {String(left % 60).padStart(2, "0")}
    </small>
  );
}
