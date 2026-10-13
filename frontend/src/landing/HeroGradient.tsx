import { ShaderGradient, ShaderGradientCanvas } from '@shadergradient/react';

/** Slow, dark brand gradient behind the hero (lazy chunk; see HeroScene). */
export default function HeroGradient() {
  return (
    <ShaderGradientCanvas style={{ position: 'absolute', inset: 0 }} pixelDensity={1} fov={45} pointerEvents="none">
      <ShaderGradient
        animate="on"
        type="plane"
        uSpeed={0.12}
        uStrength={2.4}
        uDensity={1.2}
        uFrequency={5.5}
        uAmplitude={1}
        color1="#0B1220"
        color2="#1E3A5F"
        color3="#047857"
        brightness={0.8}
        grain="off"
        lightType="3d"
        envPreset="city"
        reflection={0.1}
        cDistance={2.2}
        cPolarAngle={90}
        cAzimuthAngle={180}
        positionX={0}
        rotationX={0}
        rotationZ={45}
        zoomOut={false}
      />
    </ShaderGradientCanvas>
  );
}
