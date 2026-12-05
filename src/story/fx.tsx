// Screen-space looks for story shots: time-of-day tint, color mood, weather, lights, grain and vignette.
// Everything is a pure function of the frame, so renders repeat exactly.
import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {noise} from './stage.ts';

/** CSS filter for a color mood, applied to the drawn stage (not to captions). */
export const gradeFilter = (grade: string, frame: number) => {
  switch (grade) {
    case 'warm': return 'sepia(0.18) saturate(1.12) brightness(1.02)';
    case 'cold': return 'saturate(0.85) hue-rotate(-8deg) brightness(0.98)';
    case 'flashback': return 'sepia(0.78) saturate(0.9) contrast(0.92) brightness(1.04)';
    case 'horror': return `saturate(0.55) contrast(1.12) brightness(${0.9 + (noise(Math.floor(frame / 2)) > 0.85 ? 0.08 : 0)})`;
    case 'dream': return 'saturate(0.85) brightness(1.1) contrast(0.9)';
    case 'mono': return 'grayscale(1) contrast(1.12)';
    default: return 'none';
  }
};

const Layer = ({style, children}: {style?: CSSProperties; children?: ReactNode}) => <AbsoluteFill style={{pointerEvents: 'none', ...style}}>{children}</AbsoluteFill>;

/** Darkens for dusk and night (multiplied over the stage), plus mood tints. */
/** Night tints by set: the hills keep a green, moonlit look (like hill-tract night scenes); everything else turns blue. */
const NIGHT: Record<string, [string, string]> = {hills: ['#B4D2C6', '#8FB4A6']};

export const TimeTint = ({time, grade, lit, set = ''}: {time: string; grade: string; lit: boolean; set?: string}) => (
  <>
    {time === 'night' ? <Layer style={{background: (NIGHT[set] ?? ['#6B76A8', '#3E4A86'])[lit ? 0 : 1], mixBlendMode: 'multiply'}} /> : null}
    {time === 'dusk' ? <Layer style={{background: '#FFD2A8', mixBlendMode: 'multiply'}} /> : null}
    {grade === 'cold' ? <Layer style={{background: '#CFE0F5', mixBlendMode: 'multiply'}} /> : null}
    {grade === 'horror' ? <Layer style={{background: '#B8D0BE', mixBlendMode: 'multiply'}} /> : null}
    {grade === 'warm' ? <Layer style={{background: '#FFE3C2', mixBlendMode: 'multiply'}} /> : null}
    {grade === 'dream' ? <Layer style={{background: 'radial-gradient(ellipse at center, transparent 45%, rgba(255,255,255,0.55) 100%)'}} /> : null}
  </>
);

export const Vignette = ({strength = 0.45}: {strength?: number}) => (
  <Layer style={{background: `radial-gradient(ellipse at center, transparent 52%, rgba(0,0,0,${strength}) 100%)`}} />
);

/** Film grain: a noise texture whose seed changes every other frame. */
export const Grain = ({frame, opacity = 0.09}: {frame: number; opacity?: number}) => {
  const {width, height} = useVideoConfig();
  const seed = Math.floor(frame / 2) % 50;
  return (
    <Layer style={{opacity, mixBlendMode: 'overlay'}}>
      <svg width={width} height={height}>
        <filter id={`grain-${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency={0.9} numOctaves={2} seed={seed} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width={width} height={height} filter={`url(#grain-${seed})`} />
      </svg>
    </Layer>
  );
};

/** Falling rain streaks. heavy = storm. */
export const Rain = ({frame, heavy = false}: {frame: number; heavy?: boolean}) => {
  const {width, height} = useVideoConfig();
  const n = heavy ? 260 : 150;
  const len = heavy ? 60 : 44;
  const speed = heavy ? 52 : 40;
  const slant = heavy ? 0.28 : 0.16;
  return (
    <Layer>
      <svg width={width} height={height}>
        {Array.from({length: n}, (_, i) => {
          const y0 = ((noise(i * 1.7) + 1) / 2) * (height + 200);
          const y = ((y0 + frame * speed * (0.8 + ((noise(i * 3.3) + 1) / 2) * 0.4)) % (height + 200)) - 100;
          const x = ((noise(i * 5.1) + 1) / 2) * (width + 300) - 150 + y * slant;
          return <line key={i} x1={x} y1={y} x2={x - len * slant} y2={y - len} stroke="#DCE8F5" strokeWidth={i % 3 ? 2 : 3} opacity={0.35 + (i % 4) * 0.08} />;
        })}
      </svg>
    </Layer>
  );
};

/** Lightning: a white flash and a bolt on a few deterministic frames. */
export const Lightning = ({frame}: {frame: number}) => {
  const {width, height} = useVideoConfig();
  const cycle = frame % 120;
  const flash = cycle < 3 ? [0.75, 0.2, 0.55][cycle] : cycle === 7 ? 0.25 : 0;
  if (!flash) return null;
  const x0 = width * (0.2 + ((noise(Math.floor(frame / 120)) + 1) / 2) * 0.6);
  let d = `M${x0},0`;
  let x = x0;
  for (let y = 60; y < height * 0.55; y += 60) {
    x += noise(y + frame) * 50;
    d += ` L${x},${y}`;
  }
  return (
    <Layer>
      <AbsoluteFill style={{background: '#EEF3FF', opacity: flash * 0.7, mixBlendMode: 'screen'}} />
      <svg width={width} height={height}><path d={d} stroke="#FFFFFF" strokeWidth={6} fill="none" opacity={flash} /></svg>
    </Layer>
  );
};

/** Slow drifting fog banks near the ground. */
export const Fog = ({frame}: {frame: number}) => {
  const {width, height} = useVideoConfig();
  return (
    <Layer>
      {Array.from({length: 6}, (_, i) => {
        const x = ((i * 0.27 + frame * 0.0009 * (1 + i * 0.2)) % 1.4) - 0.2;
        return (
          <div key={i} style={{
            position: 'absolute', left: x * width - width * 0.3, top: height * (0.45 + (i % 3) * 0.12), width: width * 0.8, height: height * 0.4,
            background: 'radial-gradient(ellipse at center, rgba(220,228,236,0.34) 0%, rgba(220,228,236,0) 70%)',
          }} />
        );
      })}
    </Layer>
  );
};

/** Dust or smoke: a brown haze and floating specks. */
export const Dust = ({frame}: {frame: number}) => {
  const {width, height} = useVideoConfig();
  return (
    <Layer>
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(140,110,80,0.25), rgba(120,90,60,0.1))'}} />
      <svg width={width} height={height}>
        {Array.from({length: 70}, (_, i) => {
          const x = (((noise(i * 2.3) + 1) / 2) * width + frame * (1 + (i % 3))) % width;
          const y = ((noise(i * 4.1) + 1) / 2) * height + Math.sin(frame / 20 + i) * 20;
          return <circle key={i} cx={x} cy={y} r={2 + (i % 3)} fill="#E8D8B8" opacity={0.5} />;
        })}
      </svg>
    </Layer>
  );
};

/** Light sources. The stage behind is assumed dark (night). */
export const Light = ({kind, frame}: {kind: string; frame: number}) => {
  const {width, height} = useVideoConfig();
  const flicker = 0.9 + noise(Math.floor(frame / 2)) * 0.08;
  if (kind === 'flashlight') {
    // Darkness everywhere except a soft beam from the lower left that ends in a pool of light on the subject.
    const ox = width * 0.08;
    const oy = height * 0.95;
    const tx = width * (0.5 + Math.sin(frame / 45) * 0.03);
    const ty = height * (0.45 + Math.sin(frame / 61) * 0.02);
    const aim = Math.atan2(ty - oy, tx - ox);
    const spread = 0.3;
    const far = Math.hypot(width, height) * 1.2;
    const p1 = [ox + Math.cos(aim - spread) * far, oy + Math.sin(aim - spread) * far];
    const p2 = [ox + Math.cos(aim + spread) * far, oy + Math.sin(aim + spread) * far];
    const cone = `${ox},${oy} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}`;
    const pool = Math.max(width, height) * 0.36;
    const soft = Math.min(width, height) * 0.05;
    return (
      <Layer>
        <svg width={width} height={height}>
          <defs>
            <filter id="beamsoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation={soft} /></filter>
            <radialGradient id="pool" cx={tx} cy={ty} r={pool} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#000" /><stop offset="0.55" stopColor="#000" /><stop offset="1" stopColor="#000" stopOpacity={0} />
            </radialGradient>
            <mask id="cone">
              <rect width={width} height={height} fill="#FFF" />
              <polygon points={cone} fill="#555" filter="url(#beamsoft)" />
              <circle cx={tx} cy={ty} r={pool} fill="url(#pool)" />
            </mask>
          </defs>
          <rect width={width} height={height} fill="#03050C" opacity={0.8} mask="url(#cone)" />
        </svg>
        {/* The lit pool: brighten what the torch falls on. */}
        <svg width={width} height={height} style={{position: 'absolute', inset: 0, mixBlendMode: 'screen'}}>
          <defs>
            <radialGradient id="beamlit" cx={tx} cy={ty} r={pool * 1.1} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#FFF1C4" stopOpacity={0.32} /><stop offset="0.6" stopColor="#FFE8A8" stopOpacity={0.14} /><stop offset="1" stopColor="#FFE8A8" stopOpacity={0} />
            </radialGradient>
          </defs>
          <circle cx={tx} cy={ty} r={pool * 1.1} fill="url(#beamlit)" opacity={flicker} />
        </svg>
      </Layer>
    );
  }
  const glow = (x: number, y: number, r: number, color: string, k: number) => (
    <Layer style={{background: `radial-gradient(circle at ${x}px ${y}px, ${color} 0%, transparent ${r}px)`, mixBlendMode: 'screen', opacity: k}} />
  );
  switch (kind) {
    case 'lamp': return glow(width * 0.5, height * 0.08, Math.max(width, height) * 0.6, 'rgba(255,220,150,0.55)', flicker);
    case 'candle': return <>{glow(width * 0.5, height * 0.75, Math.max(width, height) * 0.55, 'rgba(255,170,80,0.6)', flicker)}<Vignette strength={0.6} /></>;
    case 'fire': return glow(width * 0.5, height * 1.05, Math.max(width, height) * 0.9, `rgba(255,120,40,${0.45 + noise(frame) * 0.1})`, flicker);
    case 'tv': return glow(width * 0.5, height * 0.55, Math.max(width, height) * 0.5, `rgba(120,170,255,${0.4 + noise(Math.floor(frame / 3)) * 0.12})`, 1);
    case 'lightning': return <Lightning frame={frame} />;
    default: return null;
  }
};
