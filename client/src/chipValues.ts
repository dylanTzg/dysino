// Ordre décroissant pour la constitution des piles sur le tapis.
export const chipValues = [
  { value: 500, color: "#8343cf" },
  { value: 100, color: "#364052" },
  { value: 50, color: "#e16523" },
  { value: 25, color: "#059563" },
  { value: 10, color: "#1677ce" },
  { value: 5, color: "#bc2439" },
] as const;

export const vipChips = [
  { value: 300, color: "#b83148" },
  { value: 500, color: "#8343cf" },
  { value: 800, color: "#087f70" },
  { value: 1000, color: "#285ac4" },
  { value: 1600, color: "#303044" },
  { value: 3000, color: "#c89023" },
] as const;
export const vipStack = [...vipChips].reverse();

/** La dernière pièce regroupe le reliquat pour garder une pile basse, même au tapis. */
export function breakdown(amount: number, vip = false) {
  const values = vip ? vipStack : chipValues;
  const chips: { color: string; label: string }[] = [];
  let rest = amount;
  for (const d of values) {
    while (rest >= d.value && chips.length < 7) {
      chips.push({ color: d.color, label: String(d.value) });
      rest -= d.value;
    }
  }
  if (rest > 0) {
    const color = values.find(d => d.value === rest)?.color ?? "#986516";
    chips.push({ color, label: String(rest) });
  }
  return chips;
}
