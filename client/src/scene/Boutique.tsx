import { useState } from "react";
import { items, type Profile } from "@blackjack/shared";
import { tr } from "../i18n";
import { formatChips } from "../formatChips";
import { Preview } from "./Runway";
import "./boutique.css";

const groups = {
  sea: "Grand large", mist: "Brumes", velvet: "Velours", nova: "Cosmos", classic: "Classiques",
};
const wardrobe = items.filter(i => i.type !== "bar");
const groupOf = (item: typeof wardrobe[number]) => "collection" in item ? item.collection : "classic";

interface Props {
  profile: Profile;
  seat: number;
  onTrade: (action: "buy" | "equip", id: string) => void;
}

export default function Boutique({profile, seat, onTrade}: Props) {
  const [selected, select] = useState("straw");
  const item = wardrobe.find(i => i.id === selected)!;
  const collection = groupOf(item);
  const owned = profile.owned?.includes(item.id);
  const worn = profile[item.type] === item.id;
  const cash = profile.cash ?? 0;
  return <div className="atelier">
    <div className="atelier-tabs" role="group" aria-label={tr("Collections")}>
      {Object.entries(groups).map(([id, name]) =>
        <button key={id} aria-pressed={collection === id}
          onClick={() => select(wardrobe.find(i => groupOf(i) === id)!.id)}>{tr(name)}</button>)}
    </div>
    <div className="atelier-body">
      <div className="atelier-stage">
        <Preview id={item.id} seat={seat} skin={profile.skin} extra={profile.extra}/>
        <small>{tr("↔ Fais tourner le modèle")}</small>
        <h3>{tr(item.name)}</h3>
        <p>{tr(item.note)}</p>
        <button className="checkout" disabled={!owned && cash < item.cost}
          onClick={() => onTrade(owned ? "equip" : "buy",item.id)}>
          {owned ? tr(worn ? "Retirer la tenue" : "Porter") : tr("Acheter")+" · $ "+formatChips(item.cost)}
        </button>
      </div>
      <div className="atelier-list">
        {wardrobe.filter(i => groupOf(i) === collection).map(i =>
          <button key={i.id} aria-pressed={selected === i.id} onClick={() => select(i.id)}>
            <span style={{color:i.color}}>{i.type === "skin" ? "◆" : "✦"}</span>
            <span>{tr(i.name)}<small>{profile[i.type] === i.id ? tr("Porté") :
              profile.owned?.includes(i.id) ? "✓" : "$ "+formatChips(i.cost)}</small></span>
          </button>)}
      </div>
    </div>
  </div>;
}
