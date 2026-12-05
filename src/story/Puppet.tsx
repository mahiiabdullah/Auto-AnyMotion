// A 2D cartoon person drawn in SVG from a PuppetLook. Two styles:
//   flat   - filled shapes with soft outlines, patterned clothes, a full face (Bangladeshi drama look)
//   marker - white wobbly head, thick black marker lines, thin black limbs (stickman documentary look)
// Local coordinates: feet at (0, 0), up is negative, an adult is 520 units tall. Everything follows the frame number.
import type {ReactNode} from 'react';
import type {PuppetLook} from '../project/types.ts';
import {noise} from './stage.ts';

export type Expression =
  | 'neutral' | 'happy' | 'laugh' | 'sad' | 'crying' | 'angry' | 'scared' | 'shocked' | 'thinking' | 'worried' | 'smirk' | 'sleepy'
  | 'determined' | 'love';
export type Action =
  | 'idle' | 'talk' | 'point' | 'wave' | 'hips' | 'cover' | 'hands-up' | 'cheeks' | 'pray' | 'think' | 'phone' | 'hold' | 'cross' | 'fist'
  | 'shrug' | 'hug' | 'sit' | 'lie' | 'walk' | 'walk-in' | 'walk-out' | 'run' | 'bow' | 'give' | 'salute';

type P = [number, number];

const LINE = '#2E211B';
const INK = '#141414';

/** Mix a hex color toward black (amount < 0) or white (amount > 0). */
export const shade = (hex: string, amount: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount);
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
};

// ---------- arm poses: [elbow, hand] relative to the shoulder, for the arm on the outside (+x); mirrored for the other arm ----------

const POSES: Record<string, {main: [P, P]; other: [P, P]}> = {
  rest: {main: [[9, 88], [15, 172]], other: [[9, 88], [15, 172]]},
  talk: {main: [[26, 80], [62, 34]], other: [[9, 88], [15, 172]]},
  point: {main: [[72, 26], [168, 8]], other: [[9, 88], [15, 172]]},
  wave: {main: [[62, -26], [84, -128]], other: [[9, 88], [15, 172]]},
  hips: {main: [[62, 72], [4, 134]], other: [[62, 72], [4, 134]]},
  cover: {main: [[12, 62], [-38, -62]], other: [[12, 62], [-38, -62]]},
  'hands-up': {main: [[56, -70], [74, -165]], other: [[56, -70], [74, -165]]},
  cheeks: {main: [[16, 70], [-22, -52]], other: [[16, 70], [-22, -52]]},
  pray: {main: [[16, 72], [-22, 18]], other: [[16, 72], [-22, 18]]},
  think: {main: [[22, 74], [-44, -38]], other: [[10, 82], [-52, 66]]},
  phone: {main: [[32, 58], [-6, -72]], other: [[9, 88], [15, 172]]},
  hold: {main: [[22, 82], [-18, 66]], other: [[22, 82], [-18, 66]]},
  cross: {main: [[16, 80], [-62, 58]], other: [[16, 80], [-62, 64]]},
  fist: {main: [[42, -78], [32, -178]], other: [[9, 88], [15, 172]]},
  shrug: {main: [[50, 60], [104, 22]], other: [[50, 60], [104, 22]]},
  hug: {main: [[12, 70], [-72, 22]], other: [[12, 70], [-72, 30]]},
  sit: {main: [[14, 80], [22, 150]], other: [[14, 80], [22, 150]]},
  give: {main: [[40, 52], [126, 46]], other: [[9, 88], [15, 172]]},
  salute: {main: [[74, -6], [-2, -92]], other: [[9, 88], [15, 172]]},
};

const poseFor = (action: Action) =>
  POSES[action] ?? (action === 'bow' ? POSES.rest : action === 'lie' ? POSES.rest : POSES.rest);

const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// ---------- body measurements ----------

type Build = {sw: number; hw: number; hunch: number; headScale: number; scale: number; female: boolean; old: boolean; kid: boolean};

const buildOf = (body: PuppetLook['body']): Build => ({
  man: {sw: 60, hw: 50, hunch: 0, headScale: 1, scale: 1, female: false, old: false, kid: false},
  woman: {sw: 52, hw: 56, hunch: 0, headScale: 1, scale: 0.95, female: true, old: false, kid: false},
  oldman: {sw: 58, hw: 52, hunch: 3.5, headScale: 1, scale: 0.96, female: false, old: true, kid: false},
  oldwoman: {sw: 52, hw: 58, hunch: 4.5, headScale: 1, scale: 0.9, female: true, old: true, kid: false},
  boy: {sw: 54, hw: 48, hunch: 0, headScale: 1.24, scale: 0.7, female: false, old: false, kid: true},
  girl: {sw: 50, hw: 50, hunch: 0, headScale: 1.24, scale: 0.68, female: true, old: false, kid: true},
}[body]);

const SHOULDER_Y = -362;
const HIP_Y = -214;
const NECK_Y = -386;
const HEAD_Y = -440;
const HEAD_RX = 50;
const HEAD_RY = 56;

type Sleeve = 'long' | 'short' | 'none';
const sleeveOf = (look: PuppetLook): Sleeve =>
  ({shirt: 'long', tshirt: 'short', panjabi: 'long', lungi: 'none', saree: 'short', salwar: 'long', suit: 'long', uniform: 'long', robe: 'long',
    dress: 'short', toga: 'none', vest: 'none', coat: 'long'} as const)[look.outfit];

/** Where the garment ends (y): shirts at the hip, long garments lower. */
const hemOf = (look: PuppetLook) =>
  ({shirt: HIP_Y + 8, tshirt: HIP_Y + 4, panjabi: -118, lungi: HIP_Y + 4, saree: HIP_Y - 30, salwar: -112, suit: HIP_Y + 18, uniform: HIP_Y + 6,
    robe: -8, dress: -118, toga: -14, vest: HIP_Y + 2, coat: -104} as const)[look.outfit];

/** Garments that cover the legs like a skirt (legs show only below the hem). */
const skirtOf = (look: PuppetLook): {top: number; bottom: number; color: string; flare: number} | null => {
  if (look.outfit === 'saree') return {top: HIP_Y - 24, bottom: -4, color: look.bottom, flare: 30};
  if (look.outfit === 'lungi') return {top: HIP_Y - 12, bottom: -16, color: look.bottom, flare: 10};
  return null;
};

// ---------- small drawing helpers ----------

const Limb = ({a, b, w, color, outline, marker}: {a: P; b: P; w: number; color: string; outline: string; marker: boolean}) => (
  marker ? (
    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={INK} strokeWidth={7} strokeLinecap="round" />
  ) : (
    <g>
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={outline} strokeWidth={w + 6} strokeLinecap="round" />
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={w} strokeLinecap="round" />
    </g>
  )
);

/** A circle whose edge boils slightly from frame to frame, like a marker drawing. */
const wobblyCircle = (cx: number, cy: number, rx: number, ry: number, seed: number, step: number) => {
  const n = 14;
  const pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + 0.028 * noise(seed * 31 + i * 7 + step * 13);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  // Closed Catmull-Rom spline through the points.
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return `${d} Z`;
};

const Pattern = ({id, look}: {id: string; look: PuppetLook}) => {
  const base = look.top;
  const dark = shade(base, -0.28);
  const light = shade(base, 0.45);
  switch (look.pattern) {
    case 'check':
      return (
        <pattern id={id} width={26} height={26} patternUnits="userSpaceOnUse">
          <rect width={26} height={26} fill={base} />
          <rect width={9} height={26} fill={dark} opacity={0.45} />
          <rect width={26} height={9} fill={dark} opacity={0.45} />
          <rect x={17} width={2} height={26} fill={light} opacity={0.6} />
          <rect y={17} width={26} height={2} fill={light} opacity={0.6} />
        </pattern>
      );
    case 'dots':
      return (
        <pattern id={id} width={18} height={18} patternUnits="userSpaceOnUse">
          <rect width={18} height={18} fill={base} />
          <circle cx={5} cy={5} r={2.4} fill={look.trim} opacity={0.85} />
          <circle cx={14} cy={14} r={2.4} fill={look.trim} opacity={0.85} />
        </pattern>
      );
    case 'stripes':
      return (
        <pattern id={id} width={16} height={16} patternUnits="userSpaceOnUse">
          <rect width={16} height={16} fill={base} />
          <rect width={5} height={16} fill={dark} opacity={0.4} />
        </pattern>
      );
    case 'flowers':
      return (
        <pattern id={id} width={34} height={34} patternUnits="userSpaceOnUse">
          <rect width={34} height={34} fill={base} />
          {[[9, 9], [26, 25]].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx={0} cy={-4} rx={2.6} ry={4} fill={look.trim} opacity={0.85} transform={`rotate(${a})`} />)}
              <circle r={2} fill={light} />
            </g>
          ))}
        </pattern>
      );
    default:
      return null;
  }
};

/** Lungi checks use the lower color. */
const LowerPattern = ({id, color}: {id: string; color: string}) => (
  <pattern id={id} width={30} height={30} patternUnits="userSpaceOnUse">
    <rect width={30} height={30} fill={color} />
    <rect width={11} height={30} fill={shade(color, -0.3)} opacity={0.5} />
    <rect width={30} height={11} fill={shade(color, -0.3)} opacity={0.5} />
    <rect x={20} width={2} height={30} fill={shade(color, 0.5)} opacity={0.7} />
  </pattern>
);

// ---------- the face ----------

type FaceState = {
  lidTop: number; lidSlope: number; lowerLid: number; browRaise: number; browTilt: number; closedHappy: boolean; wide: boolean;
};

const faceState = (e: Expression): FaceState => {
  const base: FaceState = {lidTop: 0.12, lidSlope: 0, lowerLid: 0, browRaise: 0, browTilt: 0, closedHappy: false, wide: false};
  switch (e) {
    case 'happy': return {...base, lowerLid: 0.28, browRaise: 3};
    case 'laugh': return {...base, closedHappy: true, browRaise: 5};
    case 'love': return {...base, lowerLid: 0.32, lidTop: 0.25, browRaise: 2, browTilt: 6};
    case 'sad': return {...base, lidTop: 0.38, lidSlope: -0.25, browTilt: 18, browRaise: 2};
    case 'crying': return {...base, lidTop: 0.5, lidSlope: -0.25, browTilt: 22, browRaise: 3, lowerLid: 0.2};
    case 'angry': return {...base, lidTop: 0.34, lidSlope: 0.4, browTilt: -24, browRaise: -6};
    case 'scared': return {...base, lidTop: 0, wide: true, browTilt: 20, browRaise: 9};
    case 'shocked': return {...base, lidTop: 0, wide: true, browRaise: 14};
    case 'thinking': return {...base, lidTop: 0.3, browTilt: -8, browRaise: 2};
    case 'worried': return {...base, lidTop: 0.2, browTilt: 16, browRaise: 4};
    case 'smirk': return {...base, lidTop: 0.32, browTilt: -6};
    case 'sleepy': return {...base, lidTop: 1};
    case 'determined': return {...base, lidTop: 0.3, lidSlope: 0.2, browTilt: -12, browRaise: -3};
    default: return base;
  }
};

const Mouth = ({e, open, frame, marker, skin}: {e: Expression; open: number; frame: number; marker: boolean; skin: string}) => {
  const stroke = marker ? INK : '#5A2A22';
  const sw = marker ? 4.2 : 2.8;
  const inside = marker ? INK : '#5B1F1F';
  if (open > 0.06) {
    // Talking: jaw opening from the voice, and the width changes a little so it reads as different sounds.
    const wide = [1, 0.82, 1.12, 0.9][Math.floor(frame / 3) % 4];
    const rx = (8 + 4 * open) * wide * (e === 'angry' ? 1.25 : 1);
    const ry = 2.5 + 9.5 * open;
    if (e === 'happy' || e === 'laugh' || e === 'love') {
      return (
        <g>
          <path d={`M${-rx - 2},-2 Q0,-1 ${rx + 2},-2 Q${rx},${ry * 1.4} 0,${ry * 1.5} Q${-rx},${ry * 1.4} ${-rx - 2},-2 Z`} fill={inside} stroke={stroke} strokeWidth={sw * 0.8} />
          {!marker ? <path d={`M${-rx + 1},-1 L${rx - 1},-1 L${rx - 3},${Math.min(4, ry * 0.4)} L${-rx + 3},${Math.min(4, ry * 0.4)} Z`} fill="#FFF" /> : null}
        </g>
      );
    }
    return (
      <g>
        <ellipse cx={0} cy={ry * 0.35} rx={rx} ry={ry} fill={inside} stroke={stroke} strokeWidth={sw * 0.8} />
        {!marker && open > 0.35 ? <ellipse cx={0} cy={ry * 0.35 + ry * 0.55} rx={rx * 0.6} ry={ry * 0.35} fill="#C9575A" /> : null}
        {!marker && open > 0.5 ? <rect x={-rx * 0.7} y={ry * 0.35 - ry + 1} width={rx * 1.4} height={Math.min(4, ry * 0.3)} fill="#FFF" rx={1} /> : null}
      </g>
    );
  }
  const line = (d: string, w = sw) => <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
  switch (e) {
    case 'happy': case 'love': return line('M-12,-2 Q0,9 12,-2');
    case 'laugh':
      return (
        <g>
          <path d="M-15,-3 Q0,-3 15,-3 Q13,15 0,17 Q-13,15 -15,-3 Z" fill={inside} stroke={stroke} strokeWidth={sw * 0.8} />
          {!marker ? <path d="M-13,-2 L13,-2 L12,3 L-12,3 Z" fill="#FFF" /> : null}
          {!marker ? <ellipse cx={0} cy={11} rx={7} ry={4} fill="#C9575A" /> : null}
        </g>
      );
    case 'sad': return line('M-10,5 Q0,-4 10,5');
    case 'crying':
      return <path d="M-12,6 Q-6,-5 0,-3 Q6,-5 12,6 Q0,2 -12,6 Z" fill={inside} stroke={stroke} strokeWidth={sw * 0.8} strokeLinejoin="round" />;
    case 'angry': return line('M-11,3 Q0,-3 11,3', sw * 1.2);
    case 'scared': return line('M-12,1 q3,-4 6,0 t6,0 t6,0 t6,0');
    case 'shocked': return <ellipse cx={0} cy={3} rx={7} ry={10} fill={inside} stroke={stroke} strokeWidth={sw * 0.8} />;
    case 'thinking': return line('M-9,2 Q2,2 10,-3');
    case 'worried': return line('M-9,2 q4,-3 9,0 t9,0');
    case 'smirk': return line('M-9,2 Q4,3 11,-5');
    case 'sleepy': return line('M-6,1 L6,1');
    case 'determined': return line('M-10,1 L10,1', sw * 1.2);
    default: return line('M-9,0 Q0,3 9,0');
  }
  void skin;
};

/** Eyes, brows, nose, mouth, cheeks, tears. dx shifts features toward where the face turns. */
const Face = ({look, e, talk, frame, blink, dx, gaze, marker, seed, id}: {
  look: PuppetLook; e: Expression; talk: number; frame: number; blink: boolean; dx: number; gaze: number; marker: boolean; seed: number; id: string;
}) => {
  const st = faceState(e);
  const eyeY = HEAD_Y + 2;
  const eyeX = 19;
  const rx = st.wide ? 11.5 : 10.5;
  const ry = st.wide ? 14 : 12.5;
  const lid = blink ? 1 : st.lidTop;
  const browColor = marker ? INK : look.hairColor === '#E6E2DC' || look.hairColor === '#E9E6E0' || look.hairColor === '#D9D4CC'
    ? '#9E978F' : shade(look.hairColor, -0.1);
  const skinDark = shade(look.skin, -0.28);
  const eyes = [-1, 1].map((side) => {
    const cx = side * eyeX + dx;
    const brow = (
      <line
        x1={cx - 11} y1={eyeY - 20 - st.browRaise} x2={cx + 11} y2={eyeY - 20 - st.browRaise}
        stroke={browColor} strokeWidth={marker ? 4.5 : 5} strokeLinecap="round"
        transform={`rotate(${side * st.browTilt} ${cx} ${eyeY - 20 - st.browRaise})`}
      />
    );
    if (st.closedHappy || lid >= 0.95) {
      // Closed eyes: an arch for laughing, a line for blinking or sleeping.
      const d = st.closedHappy ? `M${cx - 9},${eyeY + 2} Q${cx},${eyeY - 8} ${cx + 9},${eyeY + 2}` : `M${cx - 9},${eyeY + 1} Q${cx},${eyeY + 4} ${cx + 9},${eyeY + 1}`;
      return <g key={side}>{brow}<path d={d} fill="none" stroke={marker ? INK : '#2B1B14'} strokeWidth={marker ? 4 : 3} strokeLinecap="round" /></g>;
    }
    if (marker) {
      const h = 6.5 * (1 - lid * 0.85);
      return (
        <g key={side}>
          {brow}
          <ellipse cx={cx + gaze * 2.5} cy={eyeY} rx={st.wide ? 6 : 5} ry={Math.max(1.4, st.wide ? 8 : h)} fill={INK} />
        </g>
      );
    }
    const clip = `${id}-eye${side}`;
    const slope = st.lidSlope * side * -1;
    const lidLine = eyeY - ry + lid * ry * 2;
    return (
      <g key={side}>
        <clipPath id={clip}><ellipse cx={cx} cy={eyeY} rx={rx} ry={ry} /></clipPath>
        <ellipse cx={cx} cy={eyeY} rx={rx} ry={ry} fill="#FFFFFF" />
        <g clipPath={`url(#${clip})`}>
          <circle cx={cx + gaze * 3.2} cy={eyeY + 1} r={st.wide ? 6.2 : 7.2} fill="#3A2418" />
          <circle cx={cx + gaze * 3.2} cy={eyeY + 1} r={st.wide ? 3 : 3.6} fill="#0E0907" />
          <circle cx={cx + gaze * 3.2 - 2.4} cy={eyeY - 2.4} r={2.1} fill="#FFFFFF" />
          {/* Upper lid (skin) slides down; its slope makes the eye read sad or angry. */}
          <path d={`M${cx - rx - 2},${eyeY - ry - 4} L${cx + rx + 2},${eyeY - ry - 4} L${cx + rx + 2},${lidLine + slope * 8} L${cx - rx - 2},${lidLine - slope * 8} Z`} fill={look.skin} />
          {lid > 0.05 ? <line x1={cx - rx - 2} y1={lidLine - slope * 8} x2={cx + rx + 2} y2={lidLine + slope * 8} stroke="#2B1B14" strokeWidth={2.2} /> : null}
          {st.lowerLid > 0 ? <ellipse cx={cx} cy={eyeY + ry * (1.9 - st.lowerLid * 1.6)} rx={rx + 3} ry={ry} fill={look.skin} /> : null}
        </g>
        <ellipse cx={cx} cy={eyeY} rx={rx} ry={ry} fill="none" stroke="#2B1B14" strokeWidth={2} />
        {/* Lashes on the outer corner for women. */}
        {(look.body === 'woman' || look.body === 'girl') ? (
          <path d={`M${cx + side * (rx - 2)},${eyeY - ry * 0.6} l${side * 5},-4`} stroke="#2B1B14" strokeWidth={2.2} strokeLinecap="round" />
        ) : null}
        {brow}
      </g>
    );
  });
  const mouthY = HEAD_Y + 33;
  const cry = e === 'crying';
  const tearPhase = (frame % 26) / 26;
  return (
    <g>
      {!marker && (e === 'happy' || e === 'laugh' || e === 'love' || look.body === 'woman' || look.body === 'girl') ? (
        [-1, 1].map((s) => <ellipse key={s} cx={s * 31 + dx} cy={HEAD_Y + 20} rx={9} ry={5.5} fill="#E86A6A" opacity={e === 'happy' || e === 'laugh' || e === 'love' ? 0.32 : 0.16} />)
      ) : null}
      {eyes}
      {!marker ? (
        <path d={`M${dx * 1.6 - 2},${HEAD_Y + 8} Q${dx * 1.6 + 5},${HEAD_Y + 17} ${dx * 1.6 - 3},${HEAD_Y + 20}`} fill="none" stroke={skinDark} strokeWidth={2.4} strokeLinecap="round" />
      ) : null}
      {!marker && look.wrinkles ? (
        <g stroke={skinDark} strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.8}>
          <path d={`M${dx - 16},${HEAD_Y - 38} Q${dx},${HEAD_Y - 42} ${dx + 16},${HEAD_Y - 38}`} />
          <path d={`M${dx - 11},${HEAD_Y - 31} Q${dx},${HEAD_Y - 34} ${dx + 11},${HEAD_Y - 31}`} />
          <path d={`M${dx - 17},${HEAD_Y + 22} q-3,7 0,13`} />
          <path d={`M${dx + 17},${HEAD_Y + 22} q3,7 0,13`} />
        </g>
      ) : null}
      {look.mustache ? (
        <path d={`M${dx - 15},${mouthY - 5} Q${dx},${mouthY - 13} ${dx + 15},${mouthY - 5} Q${dx},${mouthY - 7} ${dx - 15},${mouthY - 5} Z`}
          fill={marker ? INK : look.hairColor} stroke={marker ? INK : shade(look.hairColor, -0.3)} strokeWidth={1.2} />
      ) : null}
      <g transform={`translate(${dx} ${mouthY})`}><Mouth e={e} open={talk} frame={frame} marker={marker} skin={look.skin} /></g>
      {cry || e === 'sad' ? [-1, 1].slice(0, cry ? 2 : 1).map((s) => (
        <g key={s}>
          {cry ? <path d={`M${s * eyeX + dx},${eyeY + 10} q${s * 2},18 ${s * 1},36`} stroke="#7CC8F2" strokeWidth={5} fill="none" opacity={0.75} strokeLinecap="round" /> : null}
          <path
            d={`M${s * eyeX + dx + s * 3},${eyeY + 14 + tearPhase * 40} q-4,7 0,10 q4,-3 0,-10 Z`}
            fill="#8FD3F7" stroke="#4BA3D6" strokeWidth={1} opacity={1 - tearPhase * 0.6}
          />
        </g>
      )) : null}
      {(e === 'scared' || e === 'worried') ? (
        <path d={`M${44 + dx},${HEAD_Y - 22} q-5,9 0,13 q5,-4 0,-13 Z`} fill="#9FD8F5" stroke="#4BA3D6" strokeWidth={1.2}
          transform={`translate(0 ${(frame % 40) * 0.4})`} />
      ) : null}
      {e === 'angry' && !marker ? (
        <g stroke="#D93A3A" strokeWidth={3} strokeLinecap="round" transform={`translate(${32 + dx} ${HEAD_Y - 40})`}>
          <path d="M-6,-2 Q-2,-2 -2,-6" fill="none" /><path d="M6,-2 Q2,-2 2,-6" fill="none" />
          <path d="M-6,2 Q-2,2 -2,6" fill="none" /><path d="M6,2 Q2,2 2,6" fill="none" />
        </g>
      ) : null}
      {void seed}
    </g>
  );
};

// ---------- hair and headwear ----------

const HairBack = ({look, marker}: {look: PuppetLook; marker: boolean}) => {
  const c = marker ? INK : look.hairColor;
  const o = marker ? INK : shade(look.hairColor, -0.35);
  if (look.head === 'hijab' || look.head === 'ghomta') return null;
  if (look.hair === 'long') {
    return <path d={`M-52,${HEAD_Y - 20} Q-64,${HEAD_Y + 50} -58,${SHOULDER_Y + 22} Q-40,${SHOULDER_Y + 34} -24,${SHOULDER_Y + 18} L24,${SHOULDER_Y + 18} Q40,${SHOULDER_Y + 34} 58,${SHOULDER_Y + 22} Q64,${HEAD_Y + 50} 52,${HEAD_Y - 20} Z`}
      fill={c} stroke={o} strokeWidth={2.5} />;
  }
  if (look.hair === 'bun') return <circle cx={0} cy={HEAD_Y - 52} r={24} fill={c} stroke={o} strokeWidth={2.5} />;
  if (look.hair === 'braid') {
    return (
      <g>
        <path d={`M-48,${HEAD_Y - 10} Q-58,${HEAD_Y + 40} -50,${HEAD_Y + 50} L48,${HEAD_Y + 50} Q58,${HEAD_Y + 40} 48,${HEAD_Y - 10} Z`} fill={c} stroke={o} strokeWidth={2.5} />
        {[0, 1, 2, 3].map((i) => <ellipse key={i} cx={44 + i * 2} cy={HEAD_Y + 62 + i * 22} rx={11} ry={13} fill={c} stroke={o} strokeWidth={2} />)}
        <circle cx={51} cy={HEAD_Y + 150} r={6} fill={look.trim} />
      </g>
    );
  }
  return null;
};

const HairFront = ({look, marker}: {look: PuppetLook; marker: boolean}) => {
  if (look.head === 'hijab') return null;
  const c = marker ? INK : look.hairColor;
  const o = marker ? INK : shade(look.hairColor, -0.35);
  const sw = marker ? 3 : 2.5;
  const top = HEAD_Y - HEAD_RY;
  switch (look.hair) {
    case 'short':
      if (marker) return null;
      return <path d={`M-50,${HEAD_Y - 4} Q-56,${top - 6} 0,${top - 8} Q56,${top - 6} 50,${HEAD_Y - 4} Q46,${HEAD_Y - 30} 30,${HEAD_Y - 36} Q0,${HEAD_Y - 26} -30,${HEAD_Y - 36} Q-46,${HEAD_Y - 30} -50,${HEAD_Y - 4} Z`} fill={c} stroke={o} strokeWidth={sw} />;
    case 'side':
      if (marker) return null;
      return <path d={`M-51,${HEAD_Y - 2} Q-58,${top - 8} 4,${top - 10} Q58,${top - 4} 51,${HEAD_Y - 6} Q50,${HEAD_Y - 34} 36,${HEAD_Y - 40} Q-4,${HEAD_Y - 44} -24,${HEAD_Y - 30} Q-44,${HEAD_Y - 26} -51,${HEAD_Y - 2} Z`} fill={c} stroke={o} strokeWidth={sw} />;
    case 'spiky':
      if (marker) return null;
      return <path d={`M-50,${HEAD_Y - 6} L-56,${top - 4} L-34,${top + 2} L-28,${top - 18} L-10,${top - 2} L0,${top - 22} L12,${top - 2} L30,${top - 16} L34,${top + 4} L56,${top - 2} L50,${HEAD_Y - 6} Q30,${HEAD_Y - 34} 0,${HEAD_Y - 30} Q-30,${HEAD_Y - 34} -50,${HEAD_Y - 6} Z`} fill={c} stroke={o} strokeWidth={sw} strokeLinejoin="round" />;
    case 'curly':
      return (
        <g fill={c} stroke={o} strokeWidth={sw}>
          {[-44, -24, 0, 24, 44].map((x, i) => <circle key={x} cx={x} cy={top + 8 + Math.abs(x) * 0.35 - (i % 2) * 4} r={marker ? 14 : 18} />)}
          {!marker ? [-52, 52].map((x) => <circle key={x} cx={x} cy={HEAD_Y - 14} r={13} />) : null}
        </g>
      );
    case 'long': case 'bun': case 'braid':
      if (look.head === 'ghomta') return <path d={`M-40,${HEAD_Y - 22} Q-20,${HEAD_Y - 40} 0,${HEAD_Y - 36} Q20,${HEAD_Y - 40} 40,${HEAD_Y - 22} Q20,${HEAD_Y - 30} 0,${HEAD_Y - 30} Q-20,${HEAD_Y - 30} -40,${HEAD_Y - 22} Z`} fill={c} stroke={o} strokeWidth={2} />;
      return <path d={`M-53,${HEAD_Y + 18} Q-60,${top - 6} 0,${top - 6} Q60,${top - 6} 53,${HEAD_Y + 18} Q46,${HEAD_Y - 18} 26,${HEAD_Y - 34} Q8,${HEAD_Y - 38} 0,${HEAD_Y - 44} Q-8,${HEAD_Y - 38} -26,${HEAD_Y - 34} Q-46,${HEAD_Y - 18} -53,${HEAD_Y + 18} Z`} fill={c} stroke={o} strokeWidth={sw} />;
    case 'bald':
      if (marker) return null;
      return look.body === 'oldman' ? <g fill={c} stroke={o} strokeWidth={1.5}>{[-1, 1].map((s) => <path key={s} d={`M${s * 50},${HEAD_Y - 18} q${s * 9},12 ${s * 1},30 q${s * -6},-12 ${s * -1},-30 Z`} />)}</g> : null;
    default:
      return null;
  }
};

/** Back part of a hijab or ghomta: wraps the head and falls over the shoulders. Drawn before the head. */
const WrapBack = ({look, marker}: {look: PuppetLook; marker: boolean}) => {
  if (look.head !== 'hijab' && look.head !== 'ghomta' && look.head !== 'scarf') return null;
  const c = look.headColor;
  const o = marker ? INK : shade(c, -0.35);
  const sw = marker ? 5 : 2.6;
  if (look.head === 'hijab') {
    return <path d={`M0,${HEAD_Y - 72} Q-74,${HEAD_Y - 70} -72,${HEAD_Y + 10} Q-74,${SHOULDER_Y + 6} -84,${SHOULDER_Y + 46} Q0,${SHOULDER_Y + 78} 84,${SHOULDER_Y + 46} Q74,${SHOULDER_Y + 6} 72,${HEAD_Y + 10} Q74,${HEAD_Y - 70} 0,${HEAD_Y - 72} Z`}
      fill={c} stroke={o} strokeWidth={sw} />;
  }
  return <path d={`M0,${HEAD_Y - 70} Q-70,${HEAD_Y - 64} -66,${HEAD_Y + 6} Q-68,${SHOULDER_Y} -76,${SHOULDER_Y + 30} L-50,${SHOULDER_Y + 10} Q0,${HEAD_Y + 40} 50,${SHOULDER_Y + 10} L76,${SHOULDER_Y + 30} Q68,${SHOULDER_Y} 66,${HEAD_Y + 6} Q70,${HEAD_Y - 64} 0,${HEAD_Y - 70} Z`}
    fill={c} stroke={o} strokeWidth={sw} />;
};

const Headwear = ({look, marker}: {look: PuppetLook; marker: boolean}) => {
  const c = look.headColor;
  const o = marker ? INK : shade(c, -0.4);
  const sw = marker ? 5 : 2.6;
  const top = HEAD_Y - HEAD_RY;
  switch (look.head) {
    case 'hijab':
      // The band framing the face.
      return <path d={`M-49,${HEAD_Y + 34} Q-62,${HEAD_Y - 66} 0,${HEAD_Y - 66} Q62,${HEAD_Y - 66} 49,${HEAD_Y + 34} Q44,${HEAD_Y + 52} 30,${HEAD_Y + 60} Q42,${HEAD_Y + 30} 42,${HEAD_Y - 4} Q40,${HEAD_Y - 52} 0,${HEAD_Y - 54} Q-40,${HEAD_Y - 52} -42,${HEAD_Y - 4} Q-42,${HEAD_Y + 30} -30,${HEAD_Y + 60} Q-44,${HEAD_Y + 52} -49,${HEAD_Y + 34} Z`}
        fill={c} stroke={o} strokeWidth={sw} />;
    case 'ghomta': case 'scarf':
      return <path d={`M-52,${HEAD_Y + 6} Q-60,${HEAD_Y - 70} 0,${HEAD_Y - 70} Q60,${HEAD_Y - 70} 52,${HEAD_Y + 6} Q46,${HEAD_Y - 40} 0,${HEAD_Y - 46} Q-46,${HEAD_Y - 40} -52,${HEAD_Y + 6} Z`}
        fill={c} stroke={o} strokeWidth={sw} />;
    case 'tupi':
      return (
        <g>
          <path d={`M-44,${top + 14} Q-44,${top - 16} 0,${top - 18} Q44,${top - 16} 44,${top + 14} Q0,${top + 6} -44,${top + 14} Z`} fill={c} stroke={o} strokeWidth={sw} />
          {!marker ? [-30, -15, 0, 15, 30].map((x) => <circle key={x} cx={x} cy={top + 2} r={2.2} fill={shade(c, -0.2)} />) : null}
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d={`M-50,${top + 22} Q-52,${top - 14} 0,${top - 16} Q52,${top - 14} 50,${top + 22} Z`} fill={c} stroke={o} strokeWidth={sw} />
          <path d={`M-48,${top + 20} Q0,${top + 8} 62,${top + 22} Q66,${top + 32} 30,${top + 30} Q0,${top + 26} -48,${top + 28} Z`} fill={shade(c, -0.12)} stroke={o} strokeWidth={sw} />
        </g>
      );
    case 'turban':
      return (
        <g>
          <path d={`M-56,${top + 22} Q-62,${top - 30} 0,${top - 34} Q62,${top - 30} 56,${top + 22} Q0,${top + 10} -56,${top + 22} Z`} fill={c} stroke={o} strokeWidth={sw} />
          <path d={`M-50,${top + 4} Q0,${top - 18} 50,${top + 4} M-54,${top - 10} Q0,${top - 30} 40,${top - 18}`} fill="none" stroke={o} strokeWidth={marker ? 4 : 2} />
        </g>
      );
    case 'helmet':
      return (
        <g>
          <path d={`M-58,${top + 26} Q-60,${top - 26} 0,${top - 28} Q60,${top - 26} 58,${top + 26} Z`} fill={c} stroke={o} strokeWidth={sw} />
          <path d={`M-64,${top + 26} L64,${top + 26} L60,${top + 34} L-60,${top + 34} Z`} fill={shade(c, -0.15)} stroke={o} strokeWidth={sw} />
          {!marker ? <path d={`M-46,${top + 34} Q-44,${HEAD_Y + 30} -30,${HEAD_Y + 44}`} fill="none" stroke="#3B2F22" strokeWidth={3} /> : null}
        </g>
      );
    case 'crown':
      return (
        <g>
          <path d={`M-42,${top + 10} L-46,${top - 34} L-24,${top - 12} L0,${top - 42} L24,${top - 12} L46,${top - 34} L42,${top + 10} Z`} fill={c} stroke={o} strokeWidth={sw} strokeLinejoin="round" />
          {[-24, 0, 24].map((x, i) => <circle key={x} cx={x} cy={top - 2} r={5} fill={['#D6334B', '#2F7FD0', '#D6334B'][i]} stroke={o} strokeWidth={1.5} />)}
        </g>
      );
    case 'tophat':
      return (
        <g>
          <rect x={-36} y={top - 74} width={72} height={86} rx={4} fill={c} stroke={o} strokeWidth={sw} />
          <rect x={-36} y={top - 6} width={72} height={12} fill={look.trim} />
          <ellipse cx={0} cy={top + 12} rx={64} ry={10} fill={c} stroke={o} strokeWidth={sw} />
        </g>
      );
    case 'beret':
      return <ellipse cx={-8} cy={top + 2} rx={58} ry={18} fill={c} stroke={o} strokeWidth={sw} transform={`rotate(-10 -8 ${top + 2})`} />;
    case 'laurel':
      return (
        <g fill={c} stroke={o} strokeWidth={1.5}>
          {[-1, 1].map((s) => [0, 1, 2, 3, 4].map((i) => (
            <ellipse key={`${s}${i}`} cx={s * (48 - i * 9)} cy={top + 30 - i * 11} rx={6} ry={12} transform={`rotate(${s * (30 + i * 14)} ${s * (48 - i * 9)} ${top + 30 - i * 11})`} />
          )))}
        </g>
      );
    default:
      return null;
  }
};

const Beard = ({look, marker}: {look: PuppetLook; marker: boolean}) => {
  if (look.beard === 'none') return null;
  const c = marker ? INK : look.hairColor;
  const o = marker ? INK : shade(look.hairColor, -0.3);
  if (look.beard === 'stubble') {
    return <path d={`M-46,${HEAD_Y + 6} Q-44,${HEAD_Y + 56} 0,${HEAD_Y + 58} Q44,${HEAD_Y + 56} 46,${HEAD_Y + 6} Q30,${HEAD_Y + 40} 0,${HEAD_Y + 42} Q-30,${HEAD_Y + 40} -46,${HEAD_Y + 6} Z`} fill={c} opacity={0.28} />;
  }
  const long = look.beard === 'long';
  return (
    <path d={`M-48,${HEAD_Y + 4} Q-50,${HEAD_Y + (long ? 90 : 62)} 0,${HEAD_Y + (long ? 112 : 70)} Q50,${HEAD_Y + (long ? 90 : 62)} 48,${HEAD_Y + 4} Q40,${HEAD_Y + 30} 22,${HEAD_Y + 44} Q10,${HEAD_Y + 30} 0,${HEAD_Y + 30} Q-10,${HEAD_Y + 30} -22,${HEAD_Y + 44} Q-40,${HEAD_Y + 30} -48,${HEAD_Y + 4} Z`}
      fill={c} stroke={o} strokeWidth={marker ? 4 : 2} opacity={marker ? 1 : 0.96} />
  );
};

// ---------- clothes ----------

/** The upper garment: torso shape with collar and details. */
const Torso = ({look, b, fill, marker, breathe}: {look: PuppetLook; b: Build; fill: string; marker: boolean; breathe: number}) => {
  const o = marker ? INK : LINE;
  const sw = marker ? 5 : 3;
  const sw2 = b.sw + breathe;
  const hem = hemOf(look);
  const hw = look.outfit === 'robe' || look.outfit === 'toga' ? b.hw + 34 : look.outfit === 'dress' ? b.hw + 30 : hem > -150 ? b.hw : b.hw + 10;
  const top = SHOULDER_Y - 8;
  const body = `M${-sw2 + 12},${top} Q0,${top - 6} ${sw2 - 12},${top} Q${sw2 + 6},${top + 2} ${sw2 + 4},${SHOULDER_Y + 26} L${hw + 2},${hem} Q0,${hem + 6} ${-hw - 2},${hem} L${-sw2 - 4},${SHOULDER_Y + 26} Q${-sw2 - 6},${top + 2} ${-sw2 + 12},${top} Z`;
  const details: ReactNode[] = [];
  const dark = shade(look.top, -0.22);
  switch (look.outfit) {
    case 'shirt':
      details.push(<path key="c" d={`M-16,${top - 2} L0,${top + 22} L16,${top - 2} L10,${top - 6} L0,${top + 8} L-10,${top - 6} Z`} fill={shade(look.top, 0.15)} stroke={o} strokeWidth={sw * 0.7} />);
      details.push(<line key="p" x1={0} y1={top + 22} x2={0} y2={hem - 4} stroke={o} strokeWidth={sw * 0.5} opacity={0.6} />);
      if (!marker) details.push(...[0, 1, 2].map((i) => <circle key={`b${i}`} cx={0} cy={top + 40 + i * 34} r={2.6} fill={shade(look.top, 0.5)} />));
      break;
    case 'panjabi':
      details.push(<path key="c" d={`M-14,${top - 3} L14,${top - 3} L14,${top + 4} L-14,${top + 4} Z`} fill={shade(look.top, -0.06)} stroke={o} strokeWidth={sw * 0.6} />);
      details.push(<path key="p" d={`M0,${top + 4} L0,${top + 74}`} stroke={o} strokeWidth={sw * 0.6} />);
      if (!marker) details.push(...[0, 1, 2].map((i) => <circle key={`b${i}`} cx={4} cy={top + 18 + i * 20} r={2.6} fill={look.trim} />));
      break;
    case 'tshirt': case 'dress':
      details.push(<path key="c" d={`M-18,${top - 2} Q0,${top + 16} 18,${top - 2}`} fill="none" stroke={o} strokeWidth={sw * 0.8} />);
      if (look.outfit === 'dress') details.push(<path key="w" d={`M${-b.hw},${HIP_Y - 20} Q0,${HIP_Y - 12} ${b.hw},${HIP_Y - 20}`} fill="none" stroke={look.trim} strokeWidth={6} />);
      break;
    case 'vest':
      details.push(<path key="c" d={`M-20,${top - 2} Q0,${top + 30} 20,${top - 2}`} fill={look.skin} stroke={o} strokeWidth={sw * 0.8} />);
      break;
    case 'suit':
      details.push(<path key="s" d={`M-22,${top - 2} L0,${top + 70} L22,${top - 2} Z`} fill="#F4F4F2" stroke={o} strokeWidth={sw * 0.6} />);
      details.push(<path key="t" d={`M-6,${top + 4} L6,${top + 4} L8,${top + 60} L0,${top + 74} L-8,${top + 60} Z`} fill={look.trim} stroke={o} strokeWidth={sw * 0.5} />);
      details.push(<path key="l" d={`M-24,${top - 2} L-8,${top + 74} M24,${top - 2} L8,${top + 74}`} stroke={o} strokeWidth={sw * 0.8} fill="none" />);
      break;
    case 'uniform':
      details.push(<path key="c" d={`M-16,${top - 2} L0,${top + 18} L16,${top - 2}`} fill="none" stroke={o} strokeWidth={sw * 0.7} />);
      details.push(...[-1, 1].map((s) => <rect key={`k${s}`} x={s * 32 - 14} y={top + 34} width={28} height={24} rx={3} fill={dark} stroke={o} strokeWidth={sw * 0.5} />));
      details.push(<rect key="belt" x={-b.hw - 2} y={HIP_Y - 18} width={b.hw * 2 + 4} height={14} fill={look.trim} stroke={o} strokeWidth={sw * 0.5} />);
      break;
    case 'robe':
      details.push(<rect key="band" x={-9} y={top + 4} width={18} height={hem - top - 8} fill={look.trim} stroke={o} strokeWidth={sw * 0.4} />);
      details.push(<path key="hem" d={`M${-hw},${hem - 14} Q0,${hem - 8} ${hw},${hem - 14}`} fill="none" stroke={look.trim} strokeWidth={10} />);
      break;
    case 'toga':
      details.push(<path key="sash" d={`M${-sw2 + 6},${top + 2} L${b.hw + 10},${HIP_Y + 10} L${b.hw + 24},${HIP_Y - 10} L${-sw2 + 24},${top - 4} Z`} fill={look.trim} stroke={o} strokeWidth={sw * 0.5} />);
      details.push(<path key="f" d={`M-20,${HIP_Y + 40} Q-10,${hem - 60} -26,${hem - 10} M14,${HIP_Y + 30} Q24,${hem - 60} 10,${hem - 10}`} fill="none" stroke={o} strokeWidth={sw * 0.5} opacity={0.6} />);
      break;
    case 'coat':
      details.push(<path key="in" d={`M-14,${top} L0,${top + 30} L14,${top} L12,${hem} L-12,${hem} Z`} fill={look.trim} stroke={o} strokeWidth={sw * 0.5} />);
      details.push(<path key="l" d={`M-22,${top - 2} L-10,${top + 50} M22,${top - 2} L10,${top + 50}`} stroke={o} strokeWidth={sw * 0.7} />);
      details.push(<rect key="pk" x={b.hw - 30} y={HIP_Y - 10} width={24} height={22} rx={3} fill="none" stroke={o} strokeWidth={sw * 0.5} />);
      break;
    case 'salwar':
      // Side slits of the kameez and a trim at the hem.
      details.push(<path key="hem" d={`M${-hw},${hem - 8} Q0,${hem - 2} ${hw},${hem - 8}`} fill="none" stroke={look.trim} strokeWidth={6} opacity={0.9} />);
      details.push(<path key="neck" d={`M-16,${top - 2} Q0,${top + 22} 16,${top - 2}`} fill="none" stroke={o} strokeWidth={sw * 0.7} />);
      break;
    default:
      break;
  }
  return (
    <g>
      <path d={body} fill={fill} stroke={o} strokeWidth={sw} strokeLinejoin="round" />
      {details}
    </g>
  );
};

/** Saree drape (skirt and pallu) or lungi tube, over the legs. */
const Skirt = ({look, marker, lowerFill}: {look: PuppetLook; marker: boolean; lowerFill: string}) => {
  const s = skirtOf(look);
  if (!s) return null;
  const o = marker ? INK : LINE;
  const sw = marker ? 5 : 3;
  const halfTop = look.outfit === 'saree' ? 58 : 54;
  const halfBot = halfTop + s.flare;
  return (
    <g>
      <path d={`M${-halfTop},${s.top} Q0,${s.top - 6} ${halfTop},${s.top} L${halfBot},${s.bottom} Q0,${s.bottom + 8} ${-halfBot},${s.bottom} Z`} fill={lowerFill} stroke={o} strokeWidth={sw} strokeLinejoin="round" />
      {look.outfit === 'saree' ? (
        <g>
          <path d={`M${-halfBot + 2},${s.bottom - 12} Q0,${s.bottom - 4} ${halfBot - 2},${s.bottom - 12}`} fill="none" stroke={look.trim} strokeWidth={12} />
          {!marker ? [-14, 0, 14].map((x) => <line key={x} x1={x + 12} y1={s.top + 30} x2={x + 16} y2={s.bottom - 18} stroke={shade(look.bottom, -0.2)} strokeWidth={2} />) : null}
        </g>
      ) : (
        <path d={`M${-halfTop + 6},${s.top + 14} L${halfTop - 6},${s.top + 8}`} stroke={o} strokeWidth={sw * 0.6} />
      )}
    </g>
  );
};

/** The saree's pallu across the chest, or a salwar's orna around the neck. Drawn over the torso. */
const Drape = ({look, b, marker}: {look: PuppetLook; b: Build; marker: boolean}) => {
  const o = marker ? INK : LINE;
  const sw = marker ? 5 : 2.6;
  if (look.outfit === 'saree') {
    return (
      <g>
        <path d={`M${b.sw - 4},${SHOULDER_Y - 10} L${b.sw + 14},${SHOULDER_Y + 6} L${-b.hw + 8},${HIP_Y + 2} L${-b.hw - 10},${HIP_Y - 26} Z`} fill={look.bottom} stroke={o} strokeWidth={sw} strokeLinejoin="round" />
        <path d={`M${b.sw + 14},${SHOULDER_Y + 6} L${-b.hw + 8},${HIP_Y + 2}`} stroke={look.trim} strokeWidth={10} />
        <path d={`M${b.sw + 6},${SHOULDER_Y - 6} L${b.sw + 22},${SHOULDER_Y + 90} L${b.sw + 6},${SHOULDER_Y + 92} Z`} fill={look.bottom} stroke={o} strokeWidth={sw * 0.8} />
      </g>
    );
  }
  if (look.outfit === 'salwar') {
    return (
      <g>
        <path d={`M${-b.sw + 4},${SHOULDER_Y - 6} Q0,${SHOULDER_Y + 62} ${b.sw - 4},${SHOULDER_Y - 6} L${b.sw + 10},${SHOULDER_Y + 4} Q0,${SHOULDER_Y + 86} ${-b.sw - 10},${SHOULDER_Y + 4} Z`}
          fill={look.trim} stroke={o} strokeWidth={sw} strokeLinejoin="round" />
        {[-1, 1].map((s) => <path key={s} d={`M${s * (b.sw + 6)},${SHOULDER_Y + 2} L${s * (b.sw + 16)},${SHOULDER_Y + 150} L${s * (b.sw - 2)},${SHOULDER_Y + 152} L${s * (b.sw - 6)},${SHOULDER_Y + 10} Z`}
          fill={look.trim} stroke={o} strokeWidth={sw * 0.9} strokeLinejoin="round" />)}
      </g>
    );
  }
  return null;
};

// ---------- the whole character ----------

export type PuppetProps = {
  look: PuppetLook;
  style: 'flat' | 'marker';
  expression: Expression;
  action: Action;
  /** Mouth opening from the voice this frame (0 when silent). */
  talk: number;
  /** -1 turned left, 0 front, 1 turned right. */
  facing: number;
  /** Frame inside the scene. */
  frame: number;
  /** Keeps characters' blinks and gestures out of step with each other. */
  seed: number;
  /** Phase of the walk cycle when walking (frames); null when standing. */
  walking?: number | null;
  id: string;
};

/** One character, feet at (0, 0). The caller scales and places it. */
export const Puppet = ({look, style, expression, action, talk, facing, frame, seed, walking = null, id}: PuppetProps) => {
  const marker = style === 'marker';
  const b = buildOf(look.body);
  const t = frame + seed * 37;
  // Blink about every 3 to 5 seconds, 4 frames long.
  const period = 100 + Math.floor((noise(seed) + 1) * 30);
  const blink = expression !== 'sleepy' && (t % period) < 4;
  const breathe = Math.sin(t / 22) * 1.2;
  const sway = Math.sin(t / 47) * 0.6;
  const sob = expression === 'crying' ? Math.abs(Math.sin(t / 5)) * 4 : 0;
  const laughBob = expression === 'laugh' ? Math.abs(Math.sin(t / 3.5)) * 5 : 0;
  const shiver = expression === 'scared' ? Math.sin(t * 1.9) * 1.6 : 0;
  const dx = facing * 7;
  const gaze = facing !== 0 ? facing : Math.round(Math.sin(t / 90));
  const boil = marker ? Math.floor(frame / 3) : 0;

  // Arms: the arm on the side the character faces does the main gesture.
  const pose = poseFor(action);
  const intro = Math.min(1, frame / 8);
  const mainSide = facing < 0 ? -1 : 1;
  const sitting = action === 'sit';
  const bodyDrop = sitting ? 110 : 0;
  const stride = walking !== null ? Math.sin(walking / (action === 'run' ? 2.4 : 3.6)) : 0;
  const arm = (side: number): [P, P] => {
    const isMain = side === mainSide;
    const target = isMain ? pose.main : pose.other;
    let elbow = lerp(POSES.rest.main[0], target[0], intro);
    let hand = lerp(POSES.rest.main[1], target[1], intro);
    if (action === 'talk' && isMain) {
      const g = talk > 0.08 ? Math.sin(t / 5) : Math.sin(t / 14) * 0.3;
      hand = [hand[0] + g * 8, hand[1] + g * 12];
    }
    if (action === 'wave' && isMain) hand = [hand[0] + Math.sin(t / 3) * 26, hand[1]];
    if (walking !== null) {
      const swing = stride * side * (action === 'run' ? 46 : 30);
      elbow = [elbow[0], elbow[1]];
      hand = [hand[0] + swing * 0.3, hand[1] - Math.abs(swing) * 0.15];
    }
    const sx = side * b.sw;
    const sy = SHOULDER_Y + 8;
    return [[sx + side * elbow[0], sy + elbow[1]], [sx + side * hand[0], sy + hand[1]]];
  };
  const sleeve = sleeveOf(look);
  const patId = `${id}-pat`;
  const lowId = `${id}-low`;
  const topFill = look.pattern !== 'none' && !marker ? `url(#${patId})` : look.top;
  const lowerFill = look.outfit === 'lungi' && !marker ? `url(#${lowId})` : look.outfit === 'saree' ? look.bottom : look.bottom;
  const skirt = skirtOf(look);
  const hem = hemOf(look);
  const longTop = hem > -180;
  const legColor = look.outfit === 'dress' ? look.skin : look.bottom;
  const shoe = look.outfit === 'suit' || look.outfit === 'uniform' ? '#1F1B1A' : '#5A3B2A';

  const legs = [-1, 1].map((side) => {
    const hipX = side * 22;
    const swing = stride * side * (action === 'run' ? 34 : 22);
    const foot: P = [side * 22 + swing, -6];
    if (sitting) {
      // Seen from the front: thighs come toward us, so the knees sit just below the seat, spread apart,
      // and the shins drop to the floor in front of the clothes.
      const knee: P = [side * 50, -96];
      if (skirt) {
        // Saree or lungi: the cloth falls from the knees nearly to the floor; only the feet show.
        return (
          <g key={side}>
            {side < 0 ? <path d="M-64,-124 L64,-124 Q90,-60 84,-22 L-84,-22 Q-90,-60 -64,-124 Z" fill={lowerFill} stroke={marker ? INK : LINE} strokeWidth={marker ? 5 : 3} strokeLinejoin="round" /> : null}
            {marker ? <line x1={side * 40} y1={-4} x2={side * 58} y2={-4} stroke={INK} strokeWidth={7} strokeLinecap="round" /> :
              <ellipse cx={side * 44} cy={-10} rx={22} ry={9} fill={look.skin} stroke={LINE} strokeWidth={2} />}
          </g>
        );
      }
      return (
        <g key={side}>
          {!marker ? <ellipse cx={knee[0]} cy={knee[1]} rx={26} ry={22} fill={skirt || longTop ? lowerFill : legColor} stroke={LINE} strokeWidth={2.6} /> : null}
          <Limb a={knee} b={[side * 56, -12]} w={30} color={skirt ? look.skin : legColor} outline={LINE} marker={marker} />
          {marker ? <line x1={side * 56} y1={-4} x2={side * 72} y2={-4} stroke={INK} strokeWidth={7} strokeLinecap="round" /> :
            <ellipse cx={side * 60} cy={-6} rx={22} ry={9} fill={shoe} stroke={LINE} strokeWidth={2} />}
        </g>
      );
    }
    const from: P = skirt ? [hipX * 0.8, skirt.bottom - 20] : longTop ? [hipX, hem - 10] : [hipX, HIP_Y];
    return (
      <g key={side}>
        <Limb a={from} b={[foot[0], foot[1] - 8]} w={look.outfit === 'salwar' ? 30 : 32} color={skirt ? look.skin : legColor} outline={LINE} marker={marker} />
        {marker ? <line x1={foot[0]} y1={-4} x2={foot[0] + side * 14 + facing * 8} y2={-4} stroke={INK} strokeWidth={7} strokeLinecap="round" /> :
          <ellipse cx={foot[0] + facing * 6} cy={-6} rx={22} ry={9} fill={shoe} stroke={LINE} strokeWidth={2} />}
      </g>
    );
  });

  const arms = [-1, 1].map((side) => {
    const [elbow, hand] = arm(side);
    const sh: P = [side * (b.sw - 6), SHOULDER_Y + 10];
    const isMain = side === mainSide;
    return (
      <g key={side}>
        {marker ? (
          <polyline points={`${sh} ${elbow} ${hand}`} fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <polyline points={`${sh} ${elbow} ${hand}`} stroke={LINE} strokeWidth={sleeve === 'long' ? 32 : 28} />
            <polyline points={`${sh} ${elbow} ${hand}`} stroke={sleeve === 'long' ? look.top : look.skin} strokeWidth={sleeve === 'long' ? 26 : 22} />
            {sleeve === 'short' ? (
              <g>
                <line x1={sh[0]} y1={sh[1]} x2={sh[0] + (elbow[0] - sh[0]) * 0.55} y2={sh[1] + (elbow[1] - sh[1]) * 0.55} stroke={LINE} strokeWidth={32} strokeLinecap="butt" />
                <line x1={sh[0]} y1={sh[1]} x2={sh[0] + (elbow[0] - sh[0]) * 0.52} y2={sh[1] + (elbow[1] - sh[1]) * 0.52} stroke={look.top} strokeWidth={28} strokeLinecap="round" />
              </g>
            ) : null}
          </g>
        )}
        {sleeve === 'long' && !marker && action !== 'cover' ? <circle cx={hand[0]} cy={hand[1]} r={12} fill={shade(look.top, -0.1)} stroke={LINE} strokeWidth={2.5} /> : null}
        {action === 'cover' ? (
          // Palms over the face, fingers up: reads as crying into the hands.
          <g transform={`translate(${hand[0] + side * 4} ${hand[1] + 6}) rotate(${side * -12})`}>
            <ellipse rx={marker ? 20 : 25} ry={marker ? 26 : 31} fill={marker ? '#FFFFFF' : look.skin} stroke={marker ? INK : LINE} strokeWidth={marker ? 4.5 : 2.6} />
            {[-10, 0, 10].map((fx) => <line key={fx} x1={fx} y1={-26} x2={fx} y2={-8} stroke={marker ? INK : shade(look.skin, -0.3)} strokeWidth={2} strokeLinecap="round" />)}
          </g>
        ) : (
          <circle cx={hand[0]} cy={hand[1]} r={marker ? 7 : action === 'fist' && isMain ? 14 : 12} fill={marker ? INK : look.skin} stroke={marker ? INK : LINE} strokeWidth={marker ? 0 : 2.4} />
        )}
        {action === 'phone' && isMain ? (
          <rect x={hand[0] - 9} y={hand[1] - 30} width={18} height={36} rx={4} fill="#1E2230" stroke={marker ? INK : '#0E1018'} strokeWidth={2} />
        ) : null}
        {(action === 'hold' && side === 1) || (action === 'give' && isMain) ? (
          <rect x={hand[0] - (action === 'hold' ? 52 : 6)} y={hand[1] - 34} width={action === 'hold' ? 60 : 44} height={40} rx={4} fill="#F3EEDF" stroke={marker ? INK : LINE} strokeWidth={2.5}
            transform={`rotate(${action === 'hold' ? -4 : 8} ${hand[0]} ${hand[1]})`} />
        ) : null}
      </g>
    );
  });

  // Head tilt for actions and expressions.
  const headTilt = action === 'bow' ? 14 : action === 'think' ? -6 * mainSide : expression === 'sad' || expression === 'crying' ? 5 : expression === 'thinking' ? -4 : 0;
  const headDrop = action === 'bow' ? 18 : 0;
  const headScale = b.headScale;
  
  const markerHead = marker ? wobblyCircle(0, HEAD_Y, HEAD_RX + 4, HEAD_RY, seed, boil) : '';
  const head = (
    <g transform={`translate(0 ${headDrop + laughBob * 0.6}) rotate(${headTilt + sway * 0.6} 0 ${NECK_Y}) translate(0 ${NECK_Y}) scale(${headScale}) translate(0 ${-NECK_Y})`}>
      <WrapBack look={look} marker={marker} />
      <HairBack look={look} marker={marker} />
      {!marker && look.head !== 'hijab' ? [-1, 1].map((s) => (
        <ellipse key={s} cx={s * (HEAD_RX - 1)} cy={HEAD_Y + 6} rx={9} ry={13} fill={look.skin} stroke={LINE} strokeWidth={2.4} />
      )) : null}
      {marker ? (
        <path d={markerHead} fill="#FFFFFF" stroke={INK} strokeWidth={5.5} />
      ) : (
        <ellipse cx={0} cy={HEAD_Y} rx={HEAD_RX} ry={HEAD_RY} fill={look.skin} stroke={LINE} strokeWidth={3} />
      )}
      <Beard look={look} marker={marker} />
      <HairFront look={look} marker={marker} />
      <Face look={look} e={expression} talk={talk} frame={frame} blink={blink} dx={dx} gaze={gaze} marker={marker} seed={seed} id={id} />
      {look.glasses ? (
        <g fill={marker ? 'none' : 'rgba(220,235,255,0.18)'} stroke={marker ? INK : '#3A2A22'} strokeWidth={marker ? 3.5 : 2.6}>
          {[-1, 1].map((s) => <circle key={s} cx={s * 19 + dx} cy={HEAD_Y + 2} r={15} />)}
          <path d={`M${-4 + dx},${HEAD_Y} Q${dx},${HEAD_Y - 4} ${4 + dx},${HEAD_Y}`} fill="none" />
        </g>
      ) : null}
      <Headwear look={look} marker={marker} />
    </g>
  );

  const body = (
    <g>
      {/* Soft shadow on the floor. */}
      <ellipse cx={0} cy={-2} rx={sitting ? 90 : 78} ry={14} fill="#000" opacity={0.16} />
      {sitting ? null : legs}
      {sitting ? null : <Skirt look={look} marker={marker} lowerFill={lowerFill} />}
      <g transform={`translate(${shiver} ${bodyDrop + sob * 0.3 + laughBob * 0.4}) rotate(${b.hunch + sway} 0 ${HIP_Y})`}>
        {!marker ? <rect x={-12} y={NECK_Y - 8} width={24} height={36} fill={look.skin} stroke={LINE} strokeWidth={2.5} /> : <line x1={0} y1={NECK_Y - 6} x2={0} y2={SHOULDER_Y} stroke={INK} strokeWidth={7} />}
        <Torso look={look} b={b} fill={topFill} marker={marker} breathe={breathe} />
        <Drape look={look} b={b} marker={marker} />
        {head}
        {arms}
      </g>
      {sitting ? legs : null}
    </g>
  );

  const lying = action === 'lie';
  return (
    <g transform={lying ? `translate(260 -40) rotate(-90 0 0)` : undefined}>
      <defs>
        {look.pattern !== 'none' && !marker ? <Pattern id={patId} look={look} /> : null}
        {look.outfit === 'lungi' && !marker ? <LowerPattern id={lowId} color={look.bottom} /> : null}
      </defs>
      {body}
    </g>
  );
};
