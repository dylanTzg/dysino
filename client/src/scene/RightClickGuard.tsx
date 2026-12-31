import { useEffect } from "react";
import { useThree } from "@react-three/fiber";

/** Bloque le bouton droit avant les contrôles Three et le gestionnaire R3F. */
export default function RightClickGuard() {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const element = gl.domElement;
    const onContextMenu = (event: MouseEvent) => {
      if (event.target !== element) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const onPointer = (event: PointerEvent) => {
      if (event.target !== element) return;
      if (event.button !== 2 && (event.buttons & 2) === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("contextmenu", onContextMenu, true);
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("pointermove", onPointer, true);
    window.addEventListener("pointerup", onPointer, true);
    return () => {
      window.removeEventListener("contextmenu", onContextMenu, true);
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("pointermove", onPointer, true);
      window.removeEventListener("pointerup", onPointer, true);
    };
  }, [gl]);

  return null;
}
