import { useReducedMotion } from 'motion/react';

const ORBIT_PATH = 'M 598 320 A 278 94 0 1 1 42 320 A 278 94 0 1 1 598 320';

const CRYSTAL_OUTLINE = 'M 320 104 L 270 190 L 238 312 L 278 432 L 320 532 L 362 432 L 402 312 L 370 190 Z';
const CRYSTAL_FACETS = [
  'M 320 104 L 320 196 L 320 334 L 320 438 L 320 532',
  'M 270 190 L 320 196 L 370 190',
  'M 270 190 L 320 334',
  'M 370 190 L 320 334',
  'M 238 312 L 320 334',
  'M 402 312 L 320 334',
  'M 238 312 L 320 438',
  'M 402 312 L 320 438',
  'M 278 432 L 320 438 L 362 432',
];

export function HeroWireframeOrb() {
  const reduced = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="hero-wireframe-orb-stage pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
    >
      <svg
        viewBox="0 0 640 640"
        fill="none"
        aria-hidden="true"
        className="hero-wireframe-orb block shrink-0"
      >
        <g transform="rotate(-22 320 320)">
          <ellipse cx="320" cy="320" rx="278" ry="94" stroke="#F28316" strokeWidth="1.6" opacity="0.85" />
          <circle cx={reduced ? 598 : 0} cy={reduced ? 320 : 0} r="5.5" fill="#F28316">
            {!reduced && (
              <animateMotion dur="32s" repeatCount="indefinite" path={ORBIT_PATH} />
            )}
          </circle>
        </g>

        <g stroke="#F28316" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {!reduced && (
            <animateTransform
              attributeName="transform"
              type="translate"
              values="0 0; 0 -7; 0 0"
              keyTimes="0; 0.5; 1"
              dur="11s"
              repeatCount="indefinite"
              calcMode="spline"
              keySplines="0.45 0 0.55 1; 0.45 0 0.55 1"
            />
          )}
          <path d={CRYSTAL_OUTLINE} />
          {CRYSTAL_FACETS.map((d) => (
            <path key={d} d={d} opacity="0.78" />
          ))}
        </g>
      </svg>
    </div>
  );
}
