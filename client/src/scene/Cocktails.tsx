import { items } from "@blackjack/shared";
export const drinks = items.filter((i) => i.type === "bar");
export function Glass({ id }: { id: string }) {
  const item = drinks.find((i) => i.id === id) ?? drinks[0]!;
  const coupe = ["berry", "moon", "heart"].includes(id);
  const top = coupe ? 0.148 : 0.095,
    base = coupe ? 0.031 : 0.076;
  return (
    <group>
      <mesh position-y={coupe ? 0.048 : 0}>
        <cylinderGeometry args={[top, base, coupe ? 0.143 : 0.228, 20]} />
        <meshStandardMaterial color={item.color} emissive={item.color} emissiveIntensity={0.56} />
      </mesh>
      {coupe && (
        <>
          <mesh position-y={-0.082}>
            <cylinderGeometry args={[0.014, 0.016, 0.147, 8]} />
            <meshStandardMaterial color="#ffebae" />
          </mesh>
          <mesh position-y={-0.151}>
            <cylinderGeometry args={[0.078, 0.078, 0.016, 16]} />
            <meshStandardMaterial color="#ffc771" />
          </mesh>
        </>
      )}
      <mesh position-y={0.118} rotation-x={Math.PI / 2}>
        <torusGeometry args={[top, 0.007, 6, 24]} />
        <meshBasicMaterial color="#ffedcd" />
      </mesh>
      <mesh position={[0.043, 0.166, 0]} rotation-z={-0.3}>
        <cylinderGeometry args={[0.009, 0.009, 0.202, 8]} />
        <meshBasicMaterial color="#fff4e0" />
      </mesh>
      {coupe ? (
        <mesh position={[-0.088, 0.141, 0]}>
          <sphereGeometry args={[0.041, 12, 8]} />
          <meshStandardMaterial color="#ef1650" />
        </mesh>
      ) : (
        <>
          <mesh position={[-0.075, 0.128, 0]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.059, 0.059, 0.022, 12]} />
            <meshBasicMaterial color={id === "mint" ? "#caff75" : "#ffcf60"} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.036, 0.113, 0.031]} rotation-z={s * 0.47}>
              <boxGeometry args={[0.061, 0.06, 0.058]} />
              <meshStandardMaterial color="white" transparent opacity={0.78} />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}
