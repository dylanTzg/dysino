import {
  Bloom,
  BrightnessContrast,
  EffectComposer,
  HueSaturation,
  Noise,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";

/**
 * Chaîne de post-traitement allégée :
 * - Bloom : halo des néons, guirlandes et luminaire (seuil HDR haut pour
 *   ne pas faire baver les surfaces claires) ;
 * - étalonnage cartoon : saturation, contraste, ToneMapping AGX ;
 * - Noise : grain de film léger ;
 * - Vignette : assombrissement des bords.
 * Le Canvas est en mode `flat` : le tone mapping n'est appliqué qu'ici.
 * (SSAO retiré : coûteux et peu visible sur ce style cartoon.)
 */
export default function Effects({ degraded }: { degraded: boolean }) {
  return (
    <EffectComposer multisampling={degraded ? 0 : 4}>
      <Bloom
        intensity={0.55}
        luminanceThreshold={0.95}
        luminanceSmoothing={0.3}
        mipmapBlur
        radius={0.7}
      />
      <HueSaturation hue={0} saturation={0.06} />
      <BrightnessContrast brightness={0} contrast={0.10} />
      <Noise opacity={0.03} blendFunction={BlendFunction.OVERLAY} premultiply />
      <Vignette offset={0.2} darkness={0.45} />
      <ToneMapping mode={ToneMappingMode.AGX} />
    </EffectComposer>
  );
}

