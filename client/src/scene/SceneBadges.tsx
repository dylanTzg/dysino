import { tr } from "../i18n";
import { formatChips } from "../formatChips";
﻿import ProjectedLabel from "./ProjectedLabel";
import { useThree } from "@react-three/fiber";

/**
 * Badges d'information flottants dans la scène 3D, projetés en DOM via
 * ProjectedLabel : totaux de main, mises et noms restent nets à toute distance
 * et se stylent avec Tailwind comme le reste de l'interface.
 */



interface HandTotalLabelProps {
  position: [number, number, number];
  total: number;
  soft: boolean;
  label?: string;
}

/** Total d'une main flottant au-dessus des cartes. Rouge si bust, doré à 21. */
export function HandTotalLabel({ position, total, soft, label }: HandTotalLabelProps) {
  const bust = total > 21;
  const blackjack = total === 21;
  return (
    <ProjectedLabel position={position} distanceFactor={12}>
      <div
        className={`dealer-total flex flex-col items-center whitespace-nowrap rounded-full border-2 bg-black/80 px-3 py-1 shadow-lg backdrop-blur-sm transition-colors duration-300 ${
          bust
            ? "border-red-500 text-red-400"
            : blackjack
              ? "border-amber-400 text-amber-300"
              : "border-neutral-400/70 text-neutral-100"
        }`}
      >
        {label && (
          <span className="text-[9px] uppercase tracking-wider text-neutral-400">{label}</span>
        )}
        <span className="text-lg font-bold leading-tight tabular-nums">
          {total}
          {soft && !blackjack && !bust && (
            <span className="ml-1 text-[10px] font-normal text-neutral-400">{tr("souple")}</span>
          )}
        </span>
      </div>
    </ProjectedLabel>
  );
}

/** Mise flottant au-dessus de la pile de jetons d'une place. */
export function BetLabel({
  position,
  amount,
}: {
  position: [number, number, number];
  amount: number;
}) {
  const scale = useThree(({ size }) => Math.min(12, size.height / 50));
  if (amount <= 0) return null;
  return (
    <ProjectedLabel position={position} distanceFactor={scale}>
      <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-500/60 bg-black/80 px-2.5 py-1 text-xs font-semibold text-amber-300 shadow-lg backdrop-blur-sm">
        <span className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-amber-300" />
        <span className="tabular-nums">{formatChips(amount)}</span>
      </div>
    </ProjectedLabel>
  );
}

/** Gains flottant au-dessus des jetons gagnés posés sur le tapis. */
export function WinLabel({
  position,
  amount,
}: {
  position: [number, number, number];
  amount: number;
}) {
  if (amount <= 0) return null;
  return (
    <ProjectedLabel position={position} distanceFactor={12}>
      <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-400/70 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300 shadow-lg backdrop-blur-sm">
        <span className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-emerald-300" />
        <span className="tabular-nums">+{formatChips(amount)}</span>
      </div>
    </ProjectedLabel>
  );
}

/** Nom flottant au-dessus d'un avatar, surligné quand c'est son tour. */
export function NameLabel({
  position,
  name,
  active,
  connected,
  color,
}: {
  position: [number, number, number];
  name: string;
  active: boolean;
  connected: boolean;
  color: string;
}) {
  return (
    <ProjectedLabel position={position} distanceFactor={12}>
      <div
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium shadow-lg backdrop-blur-sm transition-all duration-300 ${
          active
            ? "scale-110 border-amber-400 bg-amber-500/20 text-amber-200"
            : "border-neutral-600/70 bg-black/70 text-neutral-200"
        } ${connected ? "" : "opacity-50"}`}
      >
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />
        {name}
        {active && (
          <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-black"> {tr("À JOUER")} </span>
        )}
      </div>
    </ProjectedLabel>
  );
}
