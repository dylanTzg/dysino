import { useEffect, useMemo, useRef, Suspense } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { AnimationMixer, Box3, SkinnedMesh, Vector3, type Group } from "three";
import katana from "../atelier/katana.glb?url";
import monk from "../atelier/monk.glb?url";
import dragon from "../atelier/dragon.glb?url";
import anchor from "../atelier/anchor.glb?url";
import chest from "../atelier/chest.glb?url";

const props = {
  katana: { url: katana, size: 1.84, position: [.08, .35, -.41], rotation: [0, 0, 2.35] },
  anchor: { url: anchor, size: 1.22, position: [0, .3, -.42], rotation: [Math.PI/2, 0, 0] },
  chest: { url: chest, size: 1.05, position: [0, .14, -.5], rotation: [0, Math.PI, 0] },
  monk: { url: monk, size: .82, position: [-.74, .91, -.32], rotation: [0, .23, 0] },
  dragon: { url: dragon, size: .88, position: [.76, .93, -.26], rotation: [0, -.38, 0] },
} as const;
type Id = keyof typeof props;

function Model({id, reduced}: {id: Id; reduced: boolean}) {
  const {url, size, position, rotation} = props[id];
  const {scene, animations} = useGLTF(url);
  const pivot = useRef<Group>(null);
  const {model, scale, mixer, offset} = useMemo(() => {
    const model = clone(scene);
    // Le dragon a une armature en centimètres. Mettre les os dans le même
    // repère que le maillage avant de mesurer le volume du compagnon.
    model.updateMatrixWorld(true);
    model.traverse(part => {
      if (part instanceof SkinnedMesh) {
        part.computeBoundingBox();
        part.computeBoundingSphere();
      }
    });
    const bounds = new Box3().setFromObject(model);
    const extent = bounds.getSize(new Vector3());
    const scale = size / Math.max(extent.x, extent.y, extent.z);
    const offset = bounds.getCenter(new Vector3()).negate();
    return {model, scale, offset, mixer: new AnimationMixer(model)};
  }, [scene, size]);
  useEffect(() => {
    const flight = animations.find(a => a.name.endsWith("Flying_Idle"));
    if (!reduced && flight) mixer.clipAction(flight).play();
    return () => { mixer.stopAllAction(); mixer.uncacheRoot(model); };
  }, [model, mixer, animations, reduced]);
  useFrame(({clock}, dt) => {
    if (reduced || !pivot.current || (id !== "dragon" && id !== "monk")) return;
    pivot.current.position.y = position[1] + .065 * Math.sin(clock.elapsedTime * 2.4);
    mixer.update(dt);
  });
  return <group ref={pivot} position={[...position]} rotation={[...rotation]} scale={scale} dispose={null}>
    <group rotation-y={id==="katana"?Math.PI/2:0}><group position={offset}><primitive object={model}/></group></group>
  </group>;
}

export default function Collectible({id, reduced}: {id?: string; reduced: boolean}) {
  if (!id || !Object.hasOwn(props,id)) return null;
  return <Suspense fallback={null}><Model id={id as Id} reduced={reduced}/></Suspense>;
}
