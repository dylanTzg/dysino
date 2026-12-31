import { formatChips } from "../formatChips";
﻿import { useState, useEffect } from "react";
import { DEFAULT_CONFIG, REFILL_AMOUNT, REFILL_MS } from "@blackjack/shared";
import { fetchBalance } from "../net/client";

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
    <small className="refill" title="Prochaine recharge automatique">
      +{Math.min(REFILL_AMOUNT, DEFAULT_CONFIG.startingChips - chips)} dans {Math.floor(left / 60)}:
      {String(left % 60).padStart(2, "0")}
    </small>
  );
}

export function LobbyWallet() {
  const [wallet, setWallet] = useState<Awaited<ReturnType<typeof fetchBalance>>>();
  useEffect(() => {
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const next = await fetchBalance();
        if (!active) return;
        setWallet(next);
        timer = window.setTimeout(
          refresh,
          next.refillAt ? Math.min(30000, Math.max(1000, next.refillAt - Date.now() + 100)) : 30000,
        );
      } catch {
        if (active) timer = window.setTimeout(refresh, 10000);
      }
    }
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className="lobby-wallet">
      <strong>{wallet ? formatChips(wallet.chips) + " jetons" : "Solde invité"}</strong>
      {wallet?.refillAt ? (
        <Refill at={wallet.refillAt} chips={wallet.chips + (wallet.cash ?? 0)} />
      ) : (
        <span>
          +{REFILL_AMOUNT} {REFILL_MS === 60000 ? "par minute" : `toutes les ${REFILL_MS / 60000} min`} jusqu’à {formatChips(DEFAULT_CONFIG.startingChips)}
        </span>
      )}
    </div>
  );
}
