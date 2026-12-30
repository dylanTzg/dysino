import * as THREE from "three";
import { handValue, type ClientPlayer } from "@blackjack/shared";
import Card3D from "./Card3D";
import BetChips from "./Chips";
import { BetLabel, HandTotalLabel, WinLabel } from "./SceneBadges";
import { SEAT_ANCHORS, betSpotPosition, cardPosition } from "./layout";

interface Props {
  player: ClientPlayer;
  seatIndex: number;
  isSelf: boolean;
}

/**
 * La place d'un joueur sur le tapis : cercle de mise, pile de jetons et
 * éventail de cartes. L'avatar assis et l'anneau d'activité sont rendus
 * par PlayerAvatar, à l'extérieur du bord de table.
 */
export default function PlayerSeat({ player, seatIndex, isSelf }: Props) {
  const betSpot = betSpotPosition(seatIndex);
  const hand = handValue(player.cards);
  const cardsAnchor =
    player.cards.length > 0 ? cardPosition(seatIndex, 0, player.cards.length).position : null;

  // Gains de la manche (mise principale + paris annexes) : posés sur le tapis
  // à côté de la mise quand le règlement est fait (payout > 0 uniquement à
  // ce moment-là, remis à zéro à la manche suivante).
  const winnings = player.payout + player.sidePayout;
  const anchor = SEAT_ANCHORS[seatIndex] ?? SEAT_ANCHORS[0]!;
  const anchorLen = Math.hypot(anchor.position[0], anchor.position[2]) || 1;
  const winPos: [number, number, number] = [
    betSpot[0] + (anchor.position[0] / anchorLen) * 0.55,
    betSpot[1] + 0.01,
    betSpot[2] + (anchor.position[2] / anchorLen) * 0.55,
  ];

  return (
    <group>
      {/* Cercle de mise */}
      <mesh position={betSpot} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.26, 0.3, 32]} />
        <meshStandardMaterial
          color="#8a7a4a"
          roughness={0.4}
          metalness={0.7}
          side={THREE.DoubleSide}
        />
      </mesh>

      <BetChips amount={player.bet} position={[betSpot[0], betSpot[1] + 0.01, betSpot[2]]} />

      {/* Cartes de la main */}
      {player.cards.map((card, index) => {
        const { position, rotationY } = cardPosition(seatIndex, index, player.cards.length);
        return (
          <Card3D
            key={`${index}-${card.rank}${card.suit}`}
            card={card}
            faceUp
            position={position}
            rotationY={rotationY}
            dealDelay={index * 0.12}
            scale={isSelf ? 1.2 : 1}
          />
        );
      })}

      {/* Total de la main flottant au-dessus des cartes */}
      {cardsAnchor && (
        <HandTotalLabel
          position={[cardsAnchor[0], cardsAnchor[1] + 0.55, cardsAnchor[2]]}
          total={hand.total}
          soft={hand.soft}
        />
      )}

      {/* Mise flottante au-dessus de la pile de jetons */}
      {player.cards.length === 0 && (
        <BetLabel position={[betSpot[0], betSpot[1] + 0.42, betSpot[2]]} amount={player.bet} />
      )}

      {/* Jetons gagnés posés sur le tapis, avec leur total flottant */}
      {winnings > 0 && (
        <>
          <BetChips amount={winnings} position={winPos} />
          <WinLabel position={[winPos[0], winPos[1] + 0.42, winPos[2]]} amount={winnings} />
        </>
      )}
    </group>
  );
}
