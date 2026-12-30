import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as THREE from "three";

interface Props {
  position: [number, number, number];
  children: ReactNode;
  distanceFactor?: number;
  layer?: number;
}

// L'étiquette vit dans son propre conteneur, hors du rendu WebGL.
export default function ProjectedLabel({ position, children, distanceFactor = 12, layer = 20 }: Props) {
  const anchor = useRef<THREE.Group>(null);
  const label = useRef<{ element: HTMLDivElement; root: Root } | null>(null);
  const point = useRef(new THREE.Vector3());
  const parent = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = document.createElement("div");
    element.style.cssText = `position:absolute;top:0;left:0;pointer-events:none;z-index:${layer};width:max-content`;
    const root = createRoot(element);
    label.current = { root, element };
    return () => {
      label.current = null;
      element.remove();
      // React doit terminer la mise à jour de la scène avant le démontage du DOM.
      queueMicrotask(() => root.unmount());
    };
  }, [layer]);
  useLayoutEffect(() => {
    label.current?.root.render(children);
  }, [children, layer]);
  useFrame(({ camera, gl, size }) => {
    if (!anchor.current || !label.current) return;
    const { element } = label.current;
    parent.current = gl.domElement.parentElement;
    if (parent.current && element.parentElement !== parent.current) parent.current.append(element);
    const v = anchor.current.getWorldPosition(point.current);
    const scale = THREE.MathUtils.clamp(distanceFactor / camera.position.distanceTo(v), 0.7, 1.35);
    v.project(camera);
    element.style.visibility = Math.abs(v.z) > 1 ? "hidden" : "visible";
    element.style.transform = `translate3d(${((1 + v.x) * size.width) / 2}px,${((1 - v.y) * size.height) / 2}px,0) translate(-50%,-50%) scale(${scale})`;
  });
  return <group ref={anchor} position={position} />;
}
