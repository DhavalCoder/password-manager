import LiquidGlass from 'liquid-glass-react';

/** The film's closing CTA as a liquid-glass pill (Chromium desktop only; see ScrollFilm). */
export default function GlassCta() {
  return (
    <div className="relative h-12 w-[15rem]">
      <LiquidGlass
        displacementScale={48}
        blurAmount={0.08}
        saturation={140}
        aberrationIntensity={1.5}
        elasticity={0.12}
        cornerRadius={999}
        padding="12px 26px"
        style={{ position: 'absolute', top: '50%', left: '50%' }}
      >
        <a href="/signup" className="flex items-center gap-2 whitespace-nowrap text-[15px] font-semibold text-white no-underline">Create free vault <span aria-hidden="true">→</span></a>
      </LiquidGlass>
    </div>
  );
}
