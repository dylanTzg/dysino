import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as THREE from "three";

interface Props {
  position: [number, number, number];
  children: ReactNode;
  distanceFactor?: number;
  layer?: number;
  fit?: boolean;
  local?:boolean;
}

// L'étiquette vit dans son propre conteneur, hors du rendu WebGL.
export default function ProjectedLabel({ position, children, distanceFactor = 12, layer = 20, fit=false, local=false }: Props) {
  const anchor = useRef<THREE.Group>(null);
  const label = useRef<{ element: HTMLDivElement; root: Root } | null>(null);
  const point = useRef(new THREE.Vector3());
  const parent = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = document.createElement("div");
    // Rendu au niveau du body avec un z-index supérieur au HUD (z-40) :
    // les étiquettes 3D (score du croupier, noms, mises) restent visibles
    // par-dessus les bandeaux d'animation (duel-fx) qui sinon les masqueraient.
    element.style.cssText = `position:fixed;top:0;left:0;pointer-events:none;z-index:${layer + 50};width:max-content`;
    if(local)element.style.position="absolute";
    element.dataset.projected = "";
    const root = createRoot(element);
    label.current = { root, element };
    return () => {
      label.current = null;
      element.remove();
      // React doit terminer la mise à jour de la scène avant le démontage du DOM.
      queueMicrotask(() => root.unmount());
    };
  }, [layer,local]);
  useLayoutEffect(() => {
    label.current?.root.render(children);
  }, [children, layer,local]);
  useFrame(({ camera, gl, size }) => {
    if (!anchor.current || !label.current) return;
    const { element } = label.current;
    parent.current = local ? gl.domElement.parentElement : document.body;
    if (parent.current && element.parentElement !== parent.current) parent.current.append(element);
    const v = anchor.current.getWorldPosition(point.current);
    const scale = THREE.MathUtils.clamp(distanceFactor / camera.position.distanceTo(v), 0.7, 1.35);
    v.project(camera);
    const x=(1+v.x)*size.width/2;
    const inset=fit?element.offsetWidth*scale/2+5:0;
    element.style.visibility = Math.abs(v.z) > 1 || (fit&&(x<inset||x>size.width-inset)) ? "hidden" : "visible";
    element.style.transform = `translate3d(${x}px,${((1 - v.y) * size.height) / 2}px,0) translate(-50%,-50%) scale(${scale})`;
  });
  return <group ref={anchor} position={position} />;
}
