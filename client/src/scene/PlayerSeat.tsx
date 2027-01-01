import { tr } from "../i18n";
import { useThree } from "@react-three/fiber";
import { avatarColor, handValue, type ClientPlayer } from "@blackjack/shared";
import { formatChips } from "../formatChips";
import Card3D from "./Card3D";
import BetChips from "./Chips";
import { BetLabel, WinLabel } from "./SceneBadges";
import ProjectedLabel from "./ProjectedLabel";
import { handLayout, sharedBetLayout, TABLE_Y } from "./layout";


interface Props {
  vip: boolean;
  player: ClientPlayer;
  seatIndex: number;
  selfId: string;
  followers: ClientPlayer[];
  isActive: boolean;
}

function SharedBets({ player, followers, seatIndex, selfId, vip }: Props) {
  const hand = player.hands[0]!;
  const piles = [
    { owner: player, amount: hand.bet },
    ...followers.map(owner => ({ owner, amount: owner.follow!.amount })),
  ];
  const layout = sharedBetLayout(seatIndex, player.hands.length > 1, piles.length, hand.cards.length);
  // Même ordre de gauche à droite pour les repères et les piles.
  if (seatIndex === 0) piles.reverse();
  const compact = useThree(({size}) => size.width < 740 || size.height < 550);
  return (
    <group position={[layout.left, layout.y, layout.z]}>
      {piles.map(({ owner, amount }, i) => (
        <group key={owner.id} position-x={i * layout.spacing} scale={layout.scale}>
          <mesh rotation-x={-Math.PI / 2}>
            <circleGeometry args={[.252, 48]} />
            <meshBasicMaterial color="#071514" transparent opacity={.55} depthWrite={false} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position-y={.002}>
            <ringGeometry args={[.215, .25, 48]} />
            <meshBasicMaterial color={avatarColor(owner.seat)} toneMapped={false} />
          </mesh>
          {owner.id === selfId && (
            <mesh rotation-x={-Math.PI / 2} position-y={.003}>
              <ringGeometry args={[.253, .268, 48]} />
              <meshBasicMaterial color="#ffe69d" toneMapped={false} />
            </mesh>
          )}
          <BetChips vip={vip} amount={amount} position={[0, .01, 0]} />
        </group>
      ))}
      <ProjectedLabel position={[layout.width / 2, .57, 0]} distanceFactor={10} layer={19}>
        <div className="shared-stakes" data-compact={!!hand.cards.length || compact || piles.length > 2} data-crowded={compact && piles.length > 2}>
          {piles.map(({ owner, amount }) => (
            <span key={owner.id} data-self={owner.id === selfId} data-owner={owner.id === player.id}
              title={owner.name + " · " + formatChips(amount) + tr(" jetons")}>
              <i style={{ backgroundColor: avatarColor(owner.seat) }} />
              <b>{owner.id === selfId ? tr("Vous") : owner.name}</b>
              <em>{amount ? formatChips(amount) : "…"}</em>
            </span>
          ))}
        </div>
      </ProjectedLabel>
    </group>
  );
}

export default function PlayerSeat(props: Props) {
  const { player, seatIndex, selfId, isActive, followers } = props;
  const isSelf = player.id === selfId;
  const count = player.hands.length;
  const split = count > 1;
  const winnings = player.payout + player.sidePayout + (player.follow?.payout ?? 0);
  const badgeScale = useThree(({size}) => Math.min(11, size.height / 54));
  const compact = useThree(({ size }) => size.width < 740 || size.height < 550);
  return (
    <group>
      {player.hands.map((hand, index) => {
        const layout = handLayout(seatIndex, index, count, hand.cards.length);
        const { total, soft } = handValue(hand.cards);
        const active = isActive && player.activeHand === index;
        const paid = !!hand.result && hand.result !== "sitting_out";
        const color = active
          ? "#ffdb76"
          : paid
            ? hand.payout > 0
              ? "#70edb0"
              : hand.payout < 0
                ? "#ff918a"
                : "#ddd"
            : total > 21
              ? "#ff918a"
              : total === 21
                ? "#ffdc7f"
                : "#fff7e7";
        const amount = paid ? (hand.payout > 0 ? "+" : "") + formatChips(hand.payout) : "◉ " + formatChips(hand.bet);
        const shared = index === 0 && followers.length > 0;
        const radius = isSelf ? 0.29 : 0.21;
        return (
          <group key={index}>
            {shared ? <SharedBets {...props} /> : (
              <>
                <mesh position={layout.bet} rotation-x={-Math.PI / 2}>
                  <ringGeometry args={[radius - 0.025, radius, 36]} />
                  <meshBasicMaterial color={active ? "#ffe17d" : "#bc9a58"} />
                </mesh>
                <group position={layout.bet} scale={isSelf ? 1 : 0.74}>
                  <BetChips vip={props.vip} amount={hand.bet} position={[0, 0.01, 0]} />
                </group>
              </>
            )}
            {active && (
              <mesh
                position={[layout.x, TABLE_Y + 0.018, layout.z]}
                rotation-x={-Math.PI / 2}
                scale={[1.45, 1, 1]}
              >
                <ringGeometry args={[layout.scale * 0.51, layout.scale * 0.54, 64]} />
                <meshBasicMaterial color="#ffda59" transparent opacity={0.88} depthWrite={false} />
              </mesh>
            )}
            {hand.cards.map((card, i) => (
              <Card3D
                key={i + "-" + card.rank + card.suit}
                card={card}
                faceUp
                {...layout.card(i)}
                dealDelay={index * 0.06 + Math.min(i, 2) * 0.12}
                scale={layout.scale}
              />
            ))}
            {!hand.cards.length ? (
              !shared && <BetLabel
                position={[layout.bet[0], layout.bet[1] + 0.5, layout.bet[2]]}
                amount={hand.bet}
              />
            ) : (
              <ProjectedLabel
                position={layout.badge}
                distanceFactor={isSelf ? badgeScale : 8}
                layer={isSelf ? 21 : 18}
              >
                <div
                  className="hand-readout"
                  data-active={active}
                  data-small={!isSelf && compact}
                  style={{ color }}
                >
                  <div>
                    {split && <span>M{index + 1}</span>}
                    <b>{total}</b>
                    {soft && total < 21 && isSelf && <sup> A</sup>}
                  </div>
                  {(!shared || paid) && (!compact || isSelf || !split) && <small>{amount}</small>}
                </div>
              </ProjectedLabel>
            )}
          </group>
        );
      })}
      {isSelf && !split && winnings > 0 && (
        <group position={[1.56, TABLE_Y + 0.03, 2.03]}>
          <BetChips vip={props.vip} amount={winnings} position={[0, 0, 0]} />
          <WinLabel amount={winnings} position={[0, 0.58, 0]} />
        </group>
      )}
    </group>
  );
}
