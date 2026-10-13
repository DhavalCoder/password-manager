import { LiquidMetal } from '@paper-design/shaders-react';

// Solid shield silhouette (Lucide "shield" path) used as the metal's mask.
const SHIELD = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="512" height="512"><path fill="#000" d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>',
);

export default function LiquidMarkCanvas() {
  return (
    <LiquidMetal
      image={SHIELD}
      colorBack="#00000000"
      colorTint="#8B5CF6"
      repetition={2.2}
      softness={0.15}
      shiftRed={0.25}
      shiftBlue={0.25}
      distortion={0.08}
      contour={0.4}
      angle={70}
      speed={0.6}
      scale={0.9}
      fit="contain"
      style={{ width: '100%', height: '100%' }}
    />
  );
}
