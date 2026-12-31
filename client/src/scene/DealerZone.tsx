import type { Card } from "@blackjack/shared";
import Card3D from "./Card3D";
import { DEALER_CARDS_POS, SHOE_POS } from "./layout";

interface Props {
  cards: Card[];
  hidden: boolean;
}

/**
 * Zone du croupier : le sabot à cartes en verre simple (translucide) et les
 * cartes du croupier. Le serveur n'envoie la carte cachée qu'à sa révélation :
 * elle apparaît donc ici avec son animation de distribution + retournement.
 */
export default function DealerZone({ cards, hidden }: Props) {
  const dealt = hidden && cards.length === 1 ? [...cards, null] : cards;
  return (
    <group>
      {/* Sabot à cartes en verre simple (translucide, sans passe de
          transmission coûteuse). */}
      <group position={SHOE_POS}>
        <mesh castShadow>
          <boxGeometry args={[0.62, 0.22, 0.42]} />
          <meshPhysicalMaterial
            color="#cfd8e3"
            roughness={0.08}
            metalness={0}
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
        {/* Paquet de cartes dans le sabot */}
        <mesh position={[0, 0.02, 0]} rotation={[0, 0.08, 0]} castShadow>
          <boxGeometry args={[0.5, 0.16, 0.34]} />
          <meshStandardMaterial color="#7a1f2b" roughness={0.5} />
        </mesh>
      </group>

      {/* Cartes du croupier (carte cachée incluse uniquement après révélation) */}
      {dealt.map((card, index) => (
        <Card3D
          key={index}
          card={card}
          faceUp={card !== null}
          position={[
            DEALER_CARDS_POS[0] + (index - (dealt.length - 1) / 2) * Math.min(0.42, 2.45 / Math.max(1, dealt.length - 1)),
            DEALER_CARDS_POS[1] + index * 0.002,
            DEALER_CARDS_POS[2],
          ]}
          rotationY={0}
          dealDelay={index < 2 ? index * 0.18 : 0}
        />
      ))}
    </group>
  );
}
