// Flat 2D sets, drawn in world units (floor line y = 0, up is negative). Each set fills x -1700..1700, y -1600..1100.
// Time of day changes skies and windows here; the overall darkening and lamp glows are applied by fx.tsx.
import type {ReactNode} from 'react';
import {shade} from './Puppet';
import {noise} from './stage.ts';

export type Time = 'day' | 'dusk' | 'night';
type SetProps = {time: Time; frame: number};

const L = (c: string) => shade(c, -0.32);
const W = 1700;

// ---------- sky and ground ----------

const SKY: Record<Time, [string, string, string]> = {
  day: ['#8FCBEA', '#CDEAF6', '#F2F8F5'],
  dusk: ['#3B3366', '#C8607A', '#F6A35C'],
  night: ['#060B1E', '#121D3E', '#24335C'],
};

const Sky = ({time, id, horizon = 0}: {time: Time; id: string; horizon?: number}) => {
  const [a, b, c] = SKY[time];
  return (
    <g>
      <defs>
        <linearGradient id={id} x1={0} y1={0} x2={0} y2={1}>
          <stop offset="0" stopColor={a} /><stop offset="0.6" stopColor={b} /><stop offset="1" stopColor={c} />
        </linearGradient>
      </defs>
      <rect x={-W - 400} y={-1700} width={2 * W + 800} height={1700 + horizon} fill={`url(#${id})`} />
      {time === 'night' ? (
        <g>
          {Array.from({length: 70}, (_, i) => (
            <circle key={i} cx={noise(i * 3.1) * W} cy={-1650 + (noise(i * 7.7) + 1) * 600} r={1.5 + (noise(i) + 1) * 1.3} fill="#FFF" opacity={0.4 + (noise(i * 2.2) + 1) * 0.3} />
          ))}
          <circle cx={820} cy={-1050} r={70} fill="#F4F0DC" />
          <circle cx={845} cy={-1070} r={62} fill={a} opacity={0.0} />
          <circle cx={820} cy={-1050} r={140} fill="#F4F0DC" opacity={0.08} />
        </g>
      ) : time === 'dusk' ? (
        <circle cx={-500} cy={-200 + horizon} r={120} fill="#FFD27A" opacity={0.9} />
      ) : (
        <g>
          <circle cx={900} cy={-1150} r={80} fill="#FFF6C9" opacity={0.9} />
          {[[-900, -1150], [-200, -1300], [500, -1000]].map(([x, y], i) => <Cloud key={i} x={x} y={y} s={1 + i * 0.2} />)}
        </g>
      )}
    </g>
  );
};

const Cloud = ({x, y, s}: {x: number; y: number; s: number}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill="#FFFFFF" opacity={0.85}>
    <ellipse cx={0} cy={0} rx={110} ry={34} /><ellipse cx={-50} cy={-22} rx={60} ry={40} /><ellipse cx={30} cy={-34} rx={70} ry={50} />
  </g>
);

const Ground = ({color, y = 0, tex = true}: {color: string; y?: number; tex?: boolean}) => (
  <g>
    <rect x={-W - 400} y={y} width={2 * W + 800} height={1200} fill={color} />
    {tex ? Array.from({length: 26}, (_, i) => (
      <ellipse key={i} cx={noise(i * 5.3) * W} cy={y + 40 + (noise(i * 2.9) + 1) * 300} rx={40 + (noise(i) + 1) * 40} ry={6} fill={shade(color, -0.12)} opacity={0.5} />
    )) : null}
  </g>
);

// ---------- interior pieces ----------

const Wall = ({color, stains = false}: {color: string; stains?: boolean}) => (
  <g>
    <rect x={-W - 400} y={-1700} width={2 * W + 800} height={1700} fill={color} />
    {Array.from({length: 8}, (_, i) => (
      <rect key={i} x={-W + i * 450} y={-1700} width={220} height={1700} fill={shade(color, i % 2 ? -0.03 : 0.03)} />
    ))}
    {stains ? Array.from({length: 7}, (_, i) => (
      <ellipse key={`s${i}`} cx={noise(i * 4.1) * 1300} cy={-200 - (noise(i * 1.7) + 1) * 380} rx={50 + (noise(i) + 1) * 60} ry={30 + (noise(i * 3) + 1) * 40} fill={shade(color, -0.12)} opacity={0.45} />
    )) : null}
    {stains ? <path d="M-380,-760 l30,60 l-16,40 l40,70 M610,-420 l-26,50 l18,30" stroke={shade(color, -0.35)} strokeWidth={3} fill="none" /> : null}
  </g>
);

const Floor = ({color, boards = false}: {color: string; boards?: boolean}) => (
  <g>
    <rect x={-W - 400} y={0} width={2 * W + 800} height={1200} fill={color} />
    <rect x={-W - 400} y={-34} width={2 * W + 800} height={34} fill={shade(color, -0.18)} />
    {boards ? Array.from({length: 9}, (_, i) => <line key={i} x1={-W - 400} y1={60 + i * i * 14} x2={W + 400} y2={60 + i * i * 14} stroke={shade(color, -0.12)} strokeWidth={3} />) : null}
  </g>
);

const SKYBOX: Record<Time, string> = {day: '#BFE4F4', dusk: '#F0A06A', night: '#16244A'};

const Window = ({x, y, w, h, time, bars = true, curtain}: {x: number; y: number; w: number; h: number; time: Time; bars?: boolean; curtain?: string}) => (
  <g>
    <rect x={x - 14} y={y - 14} width={w + 28} height={h + 28} fill="#8A5A3B" stroke={L('#8A5A3B')} strokeWidth={3} rx={4} />
    <rect x={x} y={y} width={w} height={h} fill={SKYBOX[time]} />
    {time === 'night' ? <circle cx={x + w * 0.7} cy={y + h * 0.3} r={18} fill="#F2EED8" /> : null}
    {time === 'day' ? <path d={`M${x},${y + h * 0.8} Q${x + w * 0.3},${y + h * 0.55} ${x + w * 0.6},${y + h * 0.75} T${x + w},${y + h * 0.7} L${x + w},${y + h} L${x},${y + h} Z`} fill="#7DB66A" /> : null}
    {bars ? Array.from({length: Math.floor(w / 34)}, (_, i) => <rect key={i} x={x + 17 + i * 34} y={y} width={6} height={h} fill="#4A4A4A" />) : null}
    <rect x={x + w / 2 - 5} y={y} width={10} height={h} fill="#8A5A3B" />
    {curtain ? (
      <g>
        <path d={`M${x - 30},${y - 30} Q${x + w * 0.25},${y + h * 0.4} ${x - 10},${y + h + 20} L${x - 40},${y + h + 20} Z`} fill={curtain} stroke={L(curtain)} strokeWidth={2} />
        <path d={`M${x + w + 30},${y - 30} Q${x + w * 0.75},${y + h * 0.4} ${x + w + 10},${y + h + 20} L${x + w + 40},${y + h + 20} Z`} fill={curtain} stroke={L(curtain)} strokeWidth={2} />
      </g>
    ) : null}
  </g>
);

const Door = ({x, w = 220, h = 470, color = '#7B4A2E', open = false}: {x: number; w?: number; h?: number; color?: string; open?: boolean}) => (
  <g>
    <rect x={x - 12} y={-h - 12} width={w + 24} height={h + 12} fill={shade(color, -0.2)} stroke={L(color)} strokeWidth={3} />
    {open ? <rect x={x} y={-h} width={w} height={h} fill="#141018" /> : (
      <g>
        <rect x={x} y={-h} width={w / 2} height={h} fill={color} stroke={L(color)} strokeWidth={3} />
        <rect x={x + w / 2} y={-h} width={w / 2} height={h} fill={shade(color, 0.05)} stroke={L(color)} strokeWidth={3} />
        {[0, 1].map((i) => <rect key={i} x={x + 16 + (i * w) / 2} y={-h + 30} width={w / 2 - 32} height={h * 0.35} fill="none" stroke={L(color)} strokeWidth={2.5} />)}
        {[0, 1].map((i) => <rect key={`b${i}`} x={x + 16 + (i * w) / 2} y={-h * 0.5} width={w / 2 - 32} height={h * 0.4} fill="none" stroke={L(color)} strokeWidth={2.5} />)}
        <circle cx={x + w / 2 - 14} cy={-h * 0.5} r={6} fill="#D8B24A" />
      </g>
    )}
  </g>
);

const Calendar = ({x, y}: {x: number; y: number}) => (
  <g>
    <rect x={x} y={y} width={110} height={140} fill="#FBF8F0" stroke="#7A6A5A" strokeWidth={2.5} />
    <rect x={x} y={y} width={110} height={34} fill="#C8423B" />
    {Array.from({length: 20}, (_, i) => <rect key={i} x={x + 10 + (i % 5) * 19} y={y + 46 + Math.floor(i / 5) * 21} width={13} height={13} fill={i === 13 ? '#C8423B' : '#BDB3A6'} />)}
  </g>
);

const Clock = ({x, y, frame, r = 52}: {x: number; y: number; frame: number; r?: number}) => (
  <g>
    <circle cx={x} cy={y} r={r + 8} fill="#7A4E30" stroke={L('#7A4E30')} strokeWidth={3} />
    <circle cx={x} cy={y} r={r} fill="#FBF6E8" />
    {Array.from({length: 12}, (_, i) => <rect key={i} x={x - 2} y={y - r + 4} width={4} height={9} fill="#555" transform={`rotate(${i * 30} ${x} ${y})`} />)}
    <line x1={x} y1={y} x2={x} y2={y - r * 0.55} stroke="#222" strokeWidth={5} strokeLinecap="round" transform={`rotate(${120 + frame * 0.05} ${x} ${y})`} />
    <line x1={x} y1={y} x2={x} y2={y - r * 0.8} stroke="#222" strokeWidth={3} strokeLinecap="round" transform={`rotate(${frame * 0.6} ${x} ${y})`} />
    <line x1={x} y1={y} x2={x} y2={y - r * 0.85} stroke="#C8423B" strokeWidth={1.8} transform={`rotate(${Math.floor(frame / 30) * 6} ${x} ${y})`} />
  </g>
);

const Frame = ({x, y, w = 200, h = 140, color = '#6A4A2E'}: {x: number; y: number; w?: number; h?: number; color?: string}) => (
  <g>
    <rect x={x} y={y} width={w} height={h} fill={color} stroke={L(color)} strokeWidth={3} />
    <rect x={x + 12} y={y + 12} width={w - 24} height={h - 24} fill="#9CC3D9" />
    <path d={`M${x + 12},${y + h - 12} L${x + w * 0.35},${y + h * 0.45} L${x + w * 0.55},${y + h * 0.7} L${x + w * 0.72},${y + h * 0.5} L${x + w - 12},${y + h - 12} Z`} fill="#6E9C5A" />
  </g>
);

const Fan = ({x, y, frame}: {x: number; y: number; frame: number}) => (
  <g>
    <rect x={x - 4} y={-1700} width={8} height={1700 + y} fill="#555" />
    <g transform={`translate(${x} ${y}) scale(1 0.22) rotate(${frame * 22})`}>
      {[0, 120, 240].map((a) => <ellipse key={a} cx={0} cy={-120} rx={26} ry={120} fill="#7A7F86" opacity={0.85} transform={`rotate(${a})`} />)}
    </g>
    <ellipse cx={x} cy={y} rx={34} ry={16} fill="#6A6F76" stroke="#3A3E44" strokeWidth={2} />
  </g>
);

const Bulb = ({x, y}: {x: number; y: number}) => (
  <g>
    <line x1={x} y1={-1700} x2={x} y2={y - 20} stroke="#333" strokeWidth={3} />
    <circle cx={x} cy={y} r={20} fill="#FFF2B8" stroke="#BBA85A" strokeWidth={2} />
  </g>
);

const Shelf = ({x, y, w = 300}: {x: number; y: number; w?: number}) => (
  <g>
    <rect x={x} y={y} width={w} height={16} fill="#8A5A3B" stroke={L('#8A5A3B')} strokeWidth={2.5} />
    {[0, 1, 2, 3].map((i) => (
      <g key={i}>
        <rect x={x + 20 + i * 70} y={y - 70 + (i % 2) * 14} width={44} height={70 - (i % 2) * 14} rx={8} fill={['#C9A46A', '#8FB3A0', '#D98C6B', '#B7A2C9'][i]} stroke="#5A4636" strokeWidth={2} />
        <rect x={x + 26 + i * 70} y={y - 82 + (i % 2) * 14} width={32} height={14} rx={3} fill="#6A4A3A" />
      </g>
    ))}
  </g>
);

/** A low wooden bed (chouki) with a pillow and a kantha. */
const Bed = ({x, w = 620}: {x: number; w?: number}) => (
  <g>
    <rect x={x} y={-190} width={w} height={36} fill="#8C5A36" stroke={L('#8C5A36')} strokeWidth={3} />
    {[x + 20, x + w - 50].map((lx) => <rect key={lx} x={lx} y={-156} width={30} height={156} fill="#7A4C2C" stroke={L('#7A4C2C')} strokeWidth={3} />)}
    <rect x={x - 6} y={-236} width={w + 12} height={50} rx={16} fill="#E8DCC6" stroke="#9A8A72" strokeWidth={2.5} />
    <path d={`M${x + w * 0.3},${-236} L${x + w + 6},${-236} L${x + w + 6},${-186} L${x + w * 0.3},${-186} Z`} fill="#C7586A" opacity={0.9} />
    {Array.from({length: 8}, (_, i) => <line key={i} x1={x + w * 0.3 + i * (w * 0.09)} y1={-236} x2={x + w * 0.3 + i * (w * 0.09)} y2={-186} stroke="#F3D7A5" strokeWidth={3} strokeDasharray="6 6" />)}
    <rect x={x + 20} y={-276} width={150} height={50} rx={22} fill="#F6F2EA" stroke="#9A8A72" strokeWidth={2.5} />
  </g>
);

const Table = ({x, w = 360, h = 230, color = '#8C5A36'}: {x: number; w?: number; h?: number; color?: string}) => (
  <g>
    <rect x={x} y={-h} width={w} height={26} fill={color} stroke={L(color)} strokeWidth={3} />
    {[x + 16, x + w - 40].map((lx) => <rect key={lx} x={lx} y={-h + 26} width={24} height={h - 26} fill={shade(color, -0.1)} stroke={L(color)} strokeWidth={3} />)}
  </g>
);

const Chair = ({x, color = '#7A4C2C'}: {x: number; color?: string}) => (
  <g>
    <rect x={x} y={-300} width={20} height={300} fill={color} stroke={L(color)} strokeWidth={2.5} />
    <rect x={x} y={-150} width={130} height={20} fill={color} stroke={L(color)} strokeWidth={2.5} />
    <rect x={x + 110} y={-130} width={20} height={130} fill={color} stroke={L(color)} strokeWidth={2.5} />
    {[0, 1].map((i) => <rect key={i} x={x} y={-290 + i * 60} width={20} height={20} fill={shade(color, 0.1)} />)}
  </g>
);

const Sofa = ({x, w = 560, color = '#3F4C7A'}: {x: number; w?: number; color?: string}) => (
  <g>
    <rect x={x} y={-300} width={w} height={150} rx={30} fill={shade(color, -0.08)} stroke={L(color)} strokeWidth={3} />
    <rect x={x - 20} y={-180} width={w + 40} height={110} rx={24} fill={color} stroke={L(color)} strokeWidth={3} />
    {[x - 40, x + w - 10].map((ax) => <rect key={ax} x={ax} y={-230} width={50} height={160} rx={22} fill={shade(color, 0.08)} stroke={L(color)} strokeWidth={3} />)}
    {[x + 30, x + w - 50].map((lx) => <rect key={lx} x={lx} y={-70} width={20} height={70} fill="#3A2A1E" />)}
  </g>
);

const Lamp = ({x}: {x: number}) => (
  <g>
    <rect x={x - 4} y={-520} width={8} height={520} fill="#3A3A3A" />
    <path d={`M${x - 60},-520 L${x + 60},-520 L${x + 36},-610 L${x - 36},-610 Z`} fill="#F2D48A" stroke="#9A7A3A" strokeWidth={2.5} />
    <ellipse cx={x} cy={-4} rx={60} ry={10} fill="#3A3A3A" />
  </g>
);

// ---------- exterior pieces ----------

const Tree = ({x, s = 1, color = '#4E8A3E'}: {x: number; s?: number; color?: string}) => (
  <g transform={`translate(${x} 0) scale(${s})`}>
    <path d="M-22,0 L-14,-320 L14,-320 L22,0 Z" fill="#6E4A2E" stroke={L('#6E4A2E')} strokeWidth={3} />
    {[[-90, -380, 120], [80, -400, 130], [0, -500, 150], [-40, -320, 90], [60, -300, 90]].map(([cx, cy, r], i) => (
      <circle key={i} cx={cx} cy={cy} r={r} fill={i % 2 ? shade(color, 0.08) : color} stroke={L(color)} strokeWidth={3} />
    ))}
  </g>
);

const Palm = ({x, s = 1, frame = 0}: {x: number; s?: number; frame?: number}) => (
  <g transform={`translate(${x} 0) scale(${s})`}>
    <path d="M-14,0 Q10,-300 30,-560 L44,-556 Q26,-300 14,0 Z" fill="#8A6A44" stroke={L('#8A6A44')} strokeWidth={3} />
    <g transform={`translate(37 -560) rotate(${Math.sin(frame / 40) * 3})`}>
      {[-150, -110, -70, -30, 10, 50, 100, 150].map((a) => (
        <path key={a} d="M0,0 Q90,-40 200,30 Q100,-10 0,0 Z" fill="#3F7F3A" stroke={L('#3F7F3A')} strokeWidth={2.5} transform={`rotate(${a})`} />
      ))}
    </g>
  </g>
);

const Banana = ({x, s = 1, frame = 0}: {x: number; s?: number; frame?: number}) => (
  <g transform={`translate(${x} 0) scale(${s})`}>
    <rect x={-14} y={-300} width={28} height={300} fill="#8BA35A" stroke={L('#8BA35A')} strokeWidth={3} />
    <g transform={`translate(0 -300) rotate(${Math.sin(frame / 35) * 2})`}>
      {[-150, -110, -60, -20, 30].map((a, i) => (
        <path key={a} d="M0,0 Q120,-70 260,-10 Q130,10 0,0 Z" fill={i % 2 ? '#5FA048' : '#6DB052'} stroke={L('#5FA048')} strokeWidth={2.5} transform={`rotate(${a})`} />
      ))}
    </g>
  </g>
);

const Bamboo = ({x, n = 6, h = 1200, frame = 0, color = '#7FA34A'}: {x: number; n?: number; h?: number; frame?: number; color?: string}) => (
  <g>
    {Array.from({length: n}, (_, i) => {
      const bx = x + i * 46 + noise(i + x) * 12;
      const lean = Math.sin(frame / 50 + i) * 6 + noise(i * 3 + x) * 14;
      return (
        <g key={i} transform={`rotate(${lean * 0.3} ${bx} 0)`}>
          <rect x={bx} y={-h} width={18} height={h} fill={i % 2 ? color : shade(color, -0.1)} stroke={L(color)} strokeWidth={2} />
          {Array.from({length: Math.floor(h / 110)}, (_, k) => <rect key={k} x={bx - 2} y={-k * 110 - 60} width={22} height={6} fill={shade(color, -0.25)} />)}
          <path d={`M${bx + 9},${-h + 40} q70,-40 120,10 q-60,-12 -120,-10 Z`} fill={shade(color, -0.05)} />
        </g>
      );
    })}
  </g>
);

/** A village house: mud or brick wall, tin roof, a door and a barred window. */
const VillageHouse = ({x, w = 900, wall = '#D8C2A0', roof = '#8E9AA6', time}: {x: number; w?: number; wall?: string; roof?: string; time: Time}) => (
  <g>
    <rect x={x} y={-480} width={w} height={480} fill={wall} stroke={L(wall)} strokeWidth={3} />
    {Array.from({length: 10}, (_, i) => <ellipse key={i} cx={x + 60 + (i * w) / 10} cy={-120 - (i % 3) * 110} rx={34} ry={18} fill={shade(wall, -0.07)} />)}
    <path d={`M${x - 70},-470 L${x + w / 2},-700 L${x + w + 70},-470 L${x + w + 70},-440 L${x - 70},-440 Z`} fill={roof} stroke={L(roof)} strokeWidth={3} />
    {Array.from({length: Math.floor(w / 40)}, (_, i) => (
      <line key={i} x1={x - 60 + i * 40} y1={-445} x2={x + w / 2 + (x - 60 + i * 40 - x - w / 2) * 0.05} y2={-690} stroke={shade(roof, -0.15)} strokeWidth={2} opacity={0.6} />
    ))}
    <rect x={x - 20} y={-30} width={w + 40} height={30} fill={shade(wall, -0.2)} />
    <Door x={x + w * 0.58} w={190} h={330} color="#6B6F72" />
    <Window x={x + w * 0.12} y={-330} w={180} h={150} time={time} />
  </g>
);

const Building = ({x, w, h, color, time}: {x: number; w: number; h: number; color: string; time: Time}) => (
  <g>
    <rect x={x} y={-h} width={w} height={h} fill={color} stroke={L(color)} strokeWidth={3} />
    {Array.from({length: Math.floor((h - 60) / 90)}, (_, r) => Array.from({length: Math.floor((w - 30) / 70)}, (_, c) => (
      <rect key={`${r}-${c}`} x={x + 24 + c * 70} y={-h + 40 + r * 90} width={40} height={52}
        fill={time === 'night' ? (noise(r * 7 + c + x) > 0.1 ? '#FFD98A' : '#2A3550') : time === 'dusk' ? '#F2B880' : '#AFCFE0'} stroke={L(color)} strokeWidth={2} />
    )))}
  </g>
);

const Fence = ({x1, x2, y = 0, color = '#8A6A4A', bars = 26}: {x1: number; x2: number; y?: number; color?: string; bars?: number}) => (
  <g>
    {Array.from({length: bars}, (_, i) => {
      const x = x1 + ((x2 - x1) * i) / (bars - 1);
      return <rect key={i} x={x} y={y - 150 - (i % 2) * 14} width={14} height={150 + (i % 2) * 14} fill={color} stroke={L(color)} strokeWidth={2} />;
    })}
    <rect x={x1} y={y - 110} width={x2 - x1 + 14} height={12} fill={shade(color, -0.1)} />
    <rect x={x1} y={y - 50} width={x2 - x1 + 14} height={12} fill={shade(color, -0.1)} />
  </g>
);

const Flag = ({x, h = 700, colors, frame}: {x: number; h?: number; colors: string[]; frame: number}) => (
  <g>
    <rect x={x - 6} y={-h} width={12} height={h} fill="#8C8C8C" stroke="#555" strokeWidth={2} />
    {colors.map((c, i) => (
      <path key={i} d={`M${x + 6},${-h + 10 + i * 50} q60,${Math.sin(frame / 8 + i) * 12} 120,0 t120,0 l0,50 q-60,${Math.sin(frame / 8 + i + 1) * 12} -120,0 t-120,0 Z`} fill={c} />
    ))}
  </g>
);

// ---------- the sets ----------

const villageHome = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time} id="sky-vh" />
    <Bamboo x={-1650} n={8} h={1100} frame={frame} />
    <Tree x={1250} s={1.3} />
    <Banana x={-900} s={1.1} frame={frame} />
    <VillageHouse x={-520} w={1000} time={time} />
    <Banana x={720} s={0.9} frame={frame} />
    <line x1={480} y1={-380} x2={1100} y2={-420} stroke="#5A4A3A" strokeWidth={3} />
    {['#C24A4A', '#E8B23A', '#3A7AC2'].map((c, i) => <rect key={c} x={560 + i * 150} y={-392 - i * 10} width={90} height={110} fill={c} stroke={L(c)} strokeWidth={2} />)}
    <Ground color="#B79C74" />
  </g>
);

const room = ({time, frame}: SetProps) => (
  <g>
    <Wall color="#CBB79A" stains />
    <Window x={-700} y={-660} w={260} h={230} time={time} curtain="#B85C5C" />
    <Calendar x={-170} y={-720} />
    <Clock x={250} y={-700} frame={frame} />
    <Shelf x={420} y={-460} />
    <Door x={1000} />
    <Bulb x={-120} y={-960} />
    <Floor color="#A6876A" />
    <Bed x={-1400} />
  </g>
);

const kitchen = ({time}: SetProps) => (
  <g>
    <Wall color="#D6C3A3" stains />
    <Window x={-260} y={-700} w={240} h={200} time={time} />
    <Shelf x={-900} y={-560} w={320} />
    <Shelf x={300} y={-600} w={320} />
    <Floor color="#9E7E60" />
    {/* Clay stove (chula) with a pot. */}
    <path d="M-1000,0 L-980,-140 Q-850,-200 -720,-140 L-700,0 Z" fill="#B0703E" stroke={L('#B0703E')} strokeWidth={3} />
    <ellipse cx={-850} cy={-80} rx={46} ry={34} fill="#2A1A10" />
    <ellipse cx={-850} cy={-230} rx={110} ry={80} fill="#5A5A5A" stroke="#333" strokeWidth={3} />
    <rect x={420} y={-260} width={560} height={260} fill="#7B5236" stroke={L('#7B5236')} strokeWidth={3} />
    {[0, 1, 2].map((i) => <circle key={i} cx={520 + i * 150} cy={-300} r={46} fill={['#C9A46A', '#B5B5B5', '#D27A4E'][i]} stroke="#5A4636" strokeWidth={2.5} />)}
  </g>
);

const livingRoom = ({time, frame}: SetProps) => (
  <g>
    <Wall color="#B9C4CF" />
    <Frame x={-160} y={-800} w={320} h={210} />
    <Window x={700} y={-760} w={300} h={260} time={time} bars={false} curtain="#E6D3A8" />
    <Lamp x={-900} />
    <Fan x={-100} y={-1060} frame={frame} />
    <Floor color="#8C7A6A" boards />
    <Sofa x={-560} w={620} />
    <rect x={-250} y={-150} width={300} height={24} rx={6} fill="#C9A46A" stroke={L('#C9A46A')} strokeWidth={3} />
    <rect x={-230} y={-126} width={20} height={126} fill="#7A5A3A" /><rect x={10} y={-126} width={20} height={126} fill="#7A5A3A" />
  </g>
);

const office = ({time}: SetProps) => (
  <g>
    <Wall color="#DCE2E6" />
    <rect x={-1700} y={-1050} width={3400} height={560} fill={SKYBOX[time]} />
    <Building x={-1500} w={420} h={1000} color="#9AA7B4" time={time} />
    <Building x={-950} w={360} h={800} color="#B3BDC7" time={time} />
    <Building x={500} w={480} h={1000} color="#8E9BAA" time={time} />
    <rect x={-1700} y={-500} width={3400} height={500} fill="#DCE2E6" />
    {Array.from({length: 7}, (_, i) => <rect key={i} x={-1700 + i * 500} y={-1050} width={30} height={560} fill="#C6CDD3" />)}
    <rect x={-1700} y={-1080} width={3400} height={40} fill="#C6CDD3" />
    <Frame x={-120} y={-460} w={240} h={150} color="#333" />
    <Floor color="#9AA2AA" />
    <rect x={-700} y={-280} width={1100} height={36} fill="#E8E6E2" stroke="#9A9A9A" strokeWidth={3} />
    <rect x={-690} y={-244} width={1080} height={244} fill="#D6D3CD" stroke="#9A9A9A" strokeWidth={3} />
    <rect x={-560} y={-520} width={300} height={200} rx={8} fill="#2A2E36" stroke="#111" strokeWidth={3} />
    <rect x={-545} y={-505} width={270} height={170} fill="#5C7FA8" />
    <rect x={-420} y={-320} width={40} height={40} fill="#2A2E36" />
  </g>
);

const hospital = ({time, frame}: SetProps) => (
  <g>
    <Wall color="#CFE3DF" />
    <rect x={-1700} y={-520} width={3400} height={520} fill="#B5D2CC" />
    <Window x={-200} y={-820} w={320} h={240} time={time} bars={false} />
    {/* Curtain on a rail. */}
    <rect x={-1700} y={-1050} width={3400} height={10} fill="#999" />
    <path d={`M${700},-1040 ${Array.from({length: 8}, (_, i) => `Q${730 + i * 60},${-500} ${760 + i * 60},-1040`).join(' ')} L${1240},0 L700,0 Z`} fill="#A9C6E3" opacity={0.92} />
    <Floor color="#D9D6CF" boards />
    {/* Bed and drip stand. */}
    <rect x={-1250} y={-260} width={760} height={50} rx={10} fill="#F2F2F2" stroke="#888" strokeWidth={3} />
    <rect x={-1250} y={-210} width={760} height={24} fill="#9AA" />
    {[-1240, -540].map((x) => <rect key={x} x={x} y={-186} width={20} height={186} fill="#888" />)}
    <rect x={-1290} y={-420} width={30} height={420} fill="#888" />
    <rect x={-400} y={-900} width={8} height={900} fill="#AAA" />
    <rect x={-440} y={-900} width={90} height={130} rx={14} fill="#E8F4FA" stroke="#88A" strokeWidth={2} opacity={0.9} />
    <rect x={180} y={-700} width={220} height={150} rx={10} fill="#1E2A30" stroke="#111" strokeWidth={3} />
    <path d={`M190,-625 ${Array.from({length: 10}, (_, i) => `L${200 + i * 20},${-625 + ((i + Math.floor(frame / 3)) % 5 === 0 ? -40 : 0)}`).join(' ')}`} stroke="#5BE08A" strokeWidth={3} fill="none" />
  </g>
);

const street = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time} id="sky-st" />
    <Building x={-1700} w={520} h={1100} color="#C8A48A" time={time} />
    <Building x={-1140} w={430} h={820} color="#9FB0C0" time={time} />
    <Building x={-670} w={600} h={980} color="#D2C39A" time={time} />
    <Building x={-30} w={480} h={760} color="#B98E8E" time={time} />
    <Building x={490} w={560} h={1040} color="#A7B89C" time={time} />
    <Building x={1090} w={560} h={880} color="#C6B4D2" time={time} />
    {[-1400, -400, 700].map((x, i) => (
      <g key={x}>
        <rect x={x} y={-300} width={420} height={70} fill={['#C0392B', '#2E86C1', '#27AE60'][i]} stroke="#222" strokeWidth={2} />
        <rect x={x + 30} y={-282} width={360} height={34} fill="#FFF" opacity={0.85} />
      </g>
    ))}
    {Array.from({length: 4}, (_, i) => <line key={i} x1={-1700} y1={-760 + i * 20} x2={1700} y2={-700 + i * 30} stroke="#222" strokeWidth={2} opacity={0.6} />)}
    <Ground color="#7E7E84" tex={false} />
    <rect x={-1700} y={0} width={3400} height={40} fill="#A8A8AE" />
    {Array.from({length: 8}, (_, i) => <rect key={i} x={-1700 + ((i * 520 + frame * 0) % 3600)} y={300} width={200} height={16} fill="#E8E2C8" />)}
  </g>
);

const shop = ({time}: SetProps) => (
  <g>
    <Wall color="#E0C9A0" />
    {[-1300, -500, 300].map((x) => (
      <g key={x}>
        <rect x={x} y={-920} width={700} height={18} fill="#7A4E30" />
        {Array.from({length: 7}, (_, i) => (
          <rect key={i} x={x + 20 + i * 96} y={-1050 + (i % 3) * 12} width={70} height={130 - (i % 3) * 12} rx={10} fill={['#E57A44', '#4A9C6A', '#D8B33A', '#5A86C2', '#C24A6A', '#8A6AC2', '#6AB0B0'][i]} stroke="#3A2A1E" strokeWidth={2} />
        ))}
        <rect x={x} y={-640} width={700} height={18} fill="#7A4E30" />
        {Array.from({length: 9}, (_, i) => <rect key={i} x={x + 20 + i * 74} y={-740} width={56} height={100} rx={4} fill={['#F2E2B8', '#E2B8B8', '#B8D2E2'][i % 3]} stroke="#3A2A1E" strokeWidth={2} />)}
      </g>
    ))}
    <rect x={-1100} y={-1300} width={2200} height={130} fill="#C0392B" stroke="#6A1A12" strokeWidth={3} />
    <rect x={-1060} y={-1275} width={2120} height={80} fill="none" stroke="#F4D03F" strokeWidth={3} />
    <Floor color="#8E7258" />
    <rect x={-900} y={-300} width={1500} height={300} fill="#7B5236" stroke={L('#7B5236')} strokeWidth={3} />
    <rect x={-920} y={-320} width={1540} height={30} fill="#9A6B45" />
    {Array.from({length: 4}, (_, i) => <path key={i} d={`M${-800 + i * 380},-320 q60,-80 120,0 Z`} fill={['#E8D06A', '#E07A3A', '#D8D8D8', '#7AB06A'][i]} stroke="#5A4636" strokeWidth={2} />)}
    {void time}
  </g>
);

const classroom = ({time}: SetProps) => (
  <g>
    <Wall color="#E6D9B8" />
    <rect x={-700} y={-920} width={1400} height={520} fill="#2E4A3A" stroke="#6A4A2E" strokeWidth={18} />
    <path d="M-560,-800 L-300,-800 M-560,-720 L-180,-720 M-560,-640 L-360,-640" stroke="#E8E8E0" strokeWidth={6} strokeLinecap="round" opacity={0.85} />
    <Window x={950} y={-850} w={300} h={260} time={time} />
    <Clock x={-1050} y={-800} frame={0} />
    <Floor color="#A07A58" boards />
    {[-1300, -500, 300, 1100].map((x) => (
      <g key={x}>
        <rect x={x} y={-150} width={360} height={24} fill="#8C5A36" stroke={L('#8C5A36')} strokeWidth={3} />
        <rect x={x + 10} y={-126} width={20} height={126} fill="#6E4A2E" /><rect x={x + 330} y={-126} width={20} height={126} fill="#6E4A2E" />
      </g>
    ))}
  </g>
);

const graveyard = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time === 'day' ? 'dusk' : time} id="sky-gy" />
    <Bamboo x={-1700} n={14} h={1400} frame={frame} color="#4F6A3A" />
    <Bamboo x={700} n={14} h={1350} frame={frame + 30} color="#4A6436" />
    <Tree x={-300} s={1.6} color="#2F4A2E" />
    <Ground color="#4A4030" />
    {/* Graves: earth mounds with bamboo fences and name boards. */}
    {[-900, 150, 1000].map((x, i) => (
      <g key={x}>
        <ellipse cx={x} cy={-10} rx={230} ry={60} fill="#5E4A34" stroke={L('#5E4A34')} strokeWidth={3} />
        <Fence x1={x - 260} x2={x + 240} color="#9A8458" bars={14} />
        <rect x={x - 70} y={-240} width={140} height={90} fill="#D8D0C0" stroke="#6A6A6A" strokeWidth={2} />
        <rect x={x - 6} y={-150} width={12} height={110} fill="#6A5A40" />
        {i === 1 ? <path d={`M${x - 40},-210 L${x + 40},-210 M${x - 30},-185 L${x + 30},-185`} stroke="#555" strokeWidth={4} /> : null}
      </g>
    ))}
  </g>
);

const bambooPath = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time} id="sky-bp" />
    <Bamboo x={-1700} n={18} h={1500} frame={frame} />
    <Bamboo x={500} n={18} h={1500} frame={frame + 20} color="#6E9440" />
    <Ground color="#8C7452" />
    <path d="M-500,0 Q-200,300 -600,1100 L600,1100 Q300,300 500,0 Z" fill="#A68B62" />
  </g>
);

const field = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time} id="sky-fd" horizon={-260} />
    <path d="M-2100,-260 Q-1200,-330 -500,-280 T900,-300 T2100,-270 L2100,-200 L-2100,-200 Z" fill="#5D8C4A" />
    {[-1500, -1100, 400, 1300].map((x, i) => <Tree key={x} x={x} s={0.45 + (i % 2) * 0.1} color="#4A7A3A" />)}
    <g transform="translate(0 -230)">{[-1400, 900].map((x) => <Palm key={x} x={x} s={0.5} frame={frame} />)}</g>
    {/* River with ripples and a boat. */}
    <rect x={-2100} y={-240} width={4200} height={140} fill="#6FA8C8" />
    {Array.from({length: 14}, (_, i) => <path key={i} d={`M${-1600 + i * 240 + ((frame * 1.5) % 240)},${-190 + (i % 3) * 30} q20,-6 40,0`} stroke="#DDEEF6" strokeWidth={3} fill="none" />)}
    <g transform={`translate(${-600 + frame * 0.8} -175)`}>
      <path d="M-120,0 Q0,50 120,0 L100,-20 L-100,-20 Z" fill="#6A4A2E" stroke={L('#6A4A2E')} strokeWidth={3} />
      <path d="M-40,-20 Q0,-80 40,-20 Z" fill="#C9A46A" stroke="#6A4A2E" strokeWidth={2} />
    </g>
    <Ground color="#87B45A" y={-100} tex={false} />
    {Array.from({length: 40}, (_, i) => (
      <path key={i} d={`M${-1700 + (i % 20) * 175},${-60 + Math.floor(i / 20) * 420} q-10,-60 0,-120 M${-1690 + (i % 20) * 175},${-60 + Math.floor(i / 20) * 420} q20,-60 30,-110`} stroke="#5D9A3A" strokeWidth={6} fill="none" transform={`rotate(${Math.sin(frame / 25 + i) * 2} ${-1700 + (i % 20) * 175} ${Math.floor(i / 20) * 420})`} />
    ))}
  </g>
);

const mosqueView = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time === 'day' ? 'dusk' : time} id="sky-mq" />
    <g fill={time === 'night' ? '#1A2238' : '#3E3A52'}>
      <path d="M-2000,0 L-2000,-260 Q-1500,-360 -1000,-280 Q-500,-380 0,-300 Q600,-380 1100,-290 Q1600,-360 2000,-270 L2000,0 Z" />
      {[-1300, -700, 1000, 1500].map((x) => <circle key={x} cx={x} cy={-330} r={130} />)}
    </g>
    <g transform="translate(150 0)">
      <rect x={-260} y={-460} width={520} height={460} fill="#EDEAE2" stroke="#9A9488" strokeWidth={3} />
      <path d="M-180,-460 Q-180,-700 0,-760 Q180,-700 180,-460 Z" fill="#E8E4DA" stroke="#9A9488" strokeWidth={3} />
      <rect x={-6} y={-840} width={12} height={90} fill="#C9A64A" />
      <circle cx={0} cy={-850} r={14} fill="#C9A64A" />
      {[-380, 380].map((x) => (
        <g key={x}>
          <rect x={x - 30} y={-900} width={60} height={900} fill="#EDEAE2" stroke="#9A9488" strokeWidth={3} />
          <path d={`M${x - 36},-900 L${x},-990 L${x + 36},-900 Z`} fill="#4E8A5E" stroke="#2E5A3E" strokeWidth={3} />
          <rect x={x - 44} y={-640} width={88} height={20} fill="#D8D2C2" />
        </g>
      ))}
      {[-160, -60, 40, 140].map((x) => <path key={x} d={`M${x},0 L${x},-180 Q${x + 30},-240 ${x + 60},-180 L${x + 60},0 Z`} fill={time === 'night' ? '#FFD98A' : '#7A8A9A'} stroke="#9A9488" strokeWidth={2} />)}
    </g>
    {[-1500, 1300].map((x) => <Palm key={x} x={x} s={1.1} frame={frame} />)}
    <Ground color="#5A7A48" />
  </g>
);

const abroad = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time} id="sky-ab" />
    <Building x={-1650} w={500} h={1300} color="#C7CFD6" time={time} />
    <Building x={900} w={600} h={1450} color="#AEBAC6" time={time} />
    {/* A crane. */}
    <g stroke="#E0A23A" strokeWidth={10} fill="none">
      <path d="M-500,0 L-500,-1300 M-560,0 L-560,-1300" />
      {Array.from({length: 13}, (_, i) => <path key={i} d={`M-560,${-i * 100} L-500,${-i * 100 - 100}`} />)}
      <path d="M-700,-1300 L400,-1300" />
      <path d={`M${200 + Math.sin(frame / 60) * 20},-1300 L${200 + Math.sin(frame / 60) * 20},-700`} strokeWidth={4} stroke="#555" />
    </g>
    {[-1200, -200, 500].map((x, i) => <Palm key={x} x={x} s={0.9 + i * 0.1} frame={frame} />)}
    <Ground color="#E3C994" />
    {Array.from({length: 12}, (_, i) => <path key={i} d={`M${-1600 + i * 290},${40 + (i % 3) * 90} q80,-30 160,0`} stroke="#CBAE78" strokeWidth={5} fill="none" />)}
  </g>
);

const dorm = ({time}: SetProps) => (
  <g>
    <Wall color="#7E8FA6" />
    <Window x={-160} y={-860} w={260} h={200} time={time} />
    <Floor color="#5E6A7A" />
    {[-1500, 700].map((x) => (
      <g key={x}>
        {[0, -420].map((y) => (
          <g key={y}>
            <rect x={x} y={y - 160} width={620} height={34} fill="#8E9AAA" stroke="#3A4250" strokeWidth={3} />
            <rect x={x + 10} y={y - 200} width={600} height={40} rx={12} fill="#D6DCE4" stroke="#6A7280" strokeWidth={2} />
          </g>
        ))}
        {[x, x + 600].map((px) => <rect key={px} x={px} y={-720} width={20} height={720} fill="#5A6270" />)}
      </g>
    ))}
  </g>
);

const palace = ({frame}: SetProps) => (
  <g>
    <Wall color="#C9A77C" />
    <rect x={-1700} y={-1700} width={3400} height={300} fill="#8A3A3A" />
    {[-1450, -850, 850, 1450].map((x) => (
      <g key={x}>
        <rect x={x - 70} y={-1400} width={140} height={1400} fill="#E8DCC2" stroke="#9A8A6A" strokeWidth={3} />
        {Array.from({length: 4}, (_, i) => <line key={i} x1={x - 40 + i * 27} y1={-1360} x2={x - 40 + i * 27} y2={-40} stroke="#CDBF9F" strokeWidth={4} />)}
        <rect x={x - 90} y={-1420} width={180} height={50} fill="#D8C9A6" stroke="#9A8A6A" strokeWidth={3} />
      </g>
    ))}
    {[-560, 560].map((x) => (
      <path key={x} d={`M${x - 120},-1300 L${x + 120},-1300 L${x + 120},${-700 + Math.sin(frame / 30) * 6} L${x},-640 L${x - 120},${-700 + Math.sin(frame / 30 + 1) * 6} Z`} fill="#7B2335" stroke="#4A1420" strokeWidth={3} />
    ))}
    {[-560, 560].map((x) => <circle key={`c${x}`} cx={x} cy={-1000} r={50} fill="#E8B730" />)}
    <Floor color="#8A6A4A" />
    <rect x={-400} y={-60} width={800} height={60} fill="#7B2335" />
    {/* Throne. */}
    <path d="M-150,-120 L-170,-640 Q0,-760 170,-640 L150,-120 Z" fill="#B8862E" stroke="#6A4A12" strokeWidth={4} />
    <rect x={-190} y={-260} width={380} height={140} rx={16} fill="#9A2A3A" stroke="#4A1420" strokeWidth={4} />
  </g>
);

const battlefield = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time === 'day' ? 'dusk' : time} id="sky-bf" />
    {Array.from({length: 6}, (_, i) => (
      <ellipse key={i} cx={-1500 + i * 600 + Math.sin(frame / 40 + i) * 30} cy={-500 - (i % 2) * 200 - frame * 0.3} rx={300} ry={170} fill="#5A5048" opacity={0.35} />
    ))}
    <path d="M-2000,-200 Q-1000,-320 0,-240 T2000,-260 L2000,0 L-2000,0 Z" fill="#4A4436" />
    {[-1300, -300, 900].map((x) => (
      <g key={x} transform={`translate(${x} -220)`}>
        <rect x={-6} y={-260} width={12} height={260} fill="#2A2420" transform="rotate(-8)" />
        <path d="M0,-240 L-60,-300 M0,-200 L50,-250" stroke="#2A2420" strokeWidth={8} />
      </g>
    ))}
    <Ground color="#6A5A44" />
    {/* Trench line with sandbags and barbed wire. */}
    {Array.from({length: 22}, (_, i) => <ellipse key={i} cx={-1700 + i * 160} cy={-30 - (i % 2) * 34} rx={90} ry={34} fill="#A89068" stroke="#5A4A30" strokeWidth={3} />)}
    <path d={`M-1700,-160 ${Array.from({length: 34}, (_, i) => `q50,${i % 2 ? -40 : 40} 100,0`).join(' ')}`} stroke="#3A3A3A" strokeWidth={4} fill="none" />
    {Array.from({length: 18}, (_, i) => <rect key={i} x={-1700 + i * 200} y={-200} width={8} height={100} fill="#3A3A3A" />)}
  </g>
);

const parliament = ({frame}: SetProps) => (
  <g>
    <Wall color="#1F3A5A" />
    <path d="M-1700,-1700 L1700,-1700 L1700,-500 Q0,-760 -1700,-500 Z" fill="#244668" />
    {Array.from({length: 9}, (_, i) => <rect key={i} x={-1600 + i * 400} y={-1500} width={30} height={1000} fill="#2E5A82" />)}
    <Flag x={-900} colors={['#006A4E', '#006A4E', '#006A4E']} frame={frame} />
    <circle cx={-750} cy={-615} r={36} fill="#F42A41" />
    <Flag x={900} colors={['#2F5DA8', '#F2F2F2', '#C8323B']} frame={frame + 20} />
    <Floor color="#3A2E2A" />
    {/* Podium with microphones. */}
    <path d="M-260,0 L-220,-420 L220,-420 L260,0 Z" fill="#6A4A2E" stroke="#3A2A1E" strokeWidth={4} />
    <rect x={-240} y={-440} width={480} height={30} fill="#8A6A4A" stroke="#3A2A1E" strokeWidth={3} />
    <circle cx={0} cy={-260} r={60} fill="#C9A64A" stroke="#6A5A2A" strokeWidth={3} />
    {[-50, 50].map((x) => <g key={x}><line x1={x} y1={-440} x2={x * 0.6} y2={-560} stroke="#222" strokeWidth={6} /><ellipse cx={x * 0.6} cy={-575} rx={14} ry={22} fill="#333" /></g>)}
  </g>
);

const market = ({frame}: SetProps) => (
  <g>
    <Wall color="#151C2C" />
    {[-1500, -500, 500].map((x, i) => (
      <g key={x}>
        <rect x={x} y={-1300} width={900} height={520} fill="#0B1220" stroke="#2A3550" strokeWidth={6} />
        <path d={`M${x + 30},${-900} ${Array.from({length: 16}, (_, k) => `L${x + 30 + k * 55},${-1000 - Math.sin(k * 0.8 + i + frame / 20) * 80 - (i === 1 ? -k * 8 : k * 10)}`).join(' ')}`}
          stroke={i === 1 ? '#E5484D' : '#3DD68C'} strokeWidth={6} fill="none" />
      </g>
    ))}
    <rect x={-1700} y={-720} width={3400} height={70} fill="#0B1220" />
    {Array.from({length: 12}, (_, i) => (
      <text key={i} x={-1700 + ((i * 320 - frame * 4) % 3600 + 3600) % 3600} y={-672} fill={i % 3 ? '#3DD68C' : '#E5484D'} fontSize={40} fontFamily="monospace" fontWeight={700}>
        {['DSE', 'GOLD', 'OIL', 'USD', 'BDT', 'S&P'][i % 6]} {i % 3 ? '▲' : '▼'}{(1 + (i * 37) % 9).toFixed(1)}%
      </text>
    ))}
    <Floor color="#2A2E38" />
    <rect x={-900} y={-260} width={1800} height={260} fill="#3A4250" stroke="#1A1E26" strokeWidth={4} />
  </g>
);

const study = ({time, frame}: SetProps) => (
  <g>
    <Wall color="#5A4636" />
    {[-1600, 600].map((x) => (
      <g key={x}>
        <rect x={x} y={-1300} width={1000} height={1300} fill="#3E2E22" stroke="#2A1E14" strokeWidth={4} />
        {Array.from({length: 6}, (_, r) => (
          <g key={r}>
            <rect x={x} y={-1300 + r * 210 + 190} width={1000} height={20} fill="#6A4A30" />
            {Array.from({length: 18}, (_, k) => (
              <rect key={k} x={x + 14 + k * 54} y={-1300 + r * 210 + 190 - 140 + ((k * 7 + r) % 4) * 10} width={44} height={140 - ((k * 7 + r) % 4) * 10}
                fill={['#8A3A3A', '#3A5A8A', '#6A7A3A', '#8A6A3A', '#5A3A6A'][(k + r) % 5]} stroke="#2A1E14" strokeWidth={2} />
            ))}
          </g>
        ))}
      </g>
    ))}
    <Window x={-300} y={-1000} w={400} h={360} time={time} bars={false} />
    <Floor color="#4A382A" boards />
    <Table x={-420} w={840} h={260} color="#6A4A30" />
    <rect x={-60} y={-340} width={24} height={80} fill="#F2EAD0" />
    <path d={`M-48,-340 q${Math.sin(frame / 4) * 6},-26 0,-44 q${-Math.sin(frame / 4) * 6},18 0,44 Z`} fill="#FFC24A" />
    <rect x={160} y={-300} width={200} height={40} fill="#8A3A3A" stroke="#3A1A1A" strokeWidth={2} />
  </g>
);

const ancient = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time} id="sky-an" />
    <g transform="translate(-900 -160)">
      <path d="M-450,0 L-450,-80 L0,-260 L450,-80 L450,0 Z" fill="#E6DCC4" stroke="#9A8E74" strokeWidth={3} />
      {Array.from({length: 8}, (_, i) => <rect key={i} x={-420 + i * 118} y={0} width={54} height={160} fill="#EFE7D3" stroke="#9A8E74" strokeWidth={2} />)}
    </g>
    {[200, 650, 1100, 1550].map((x, i) => (
      <g key={x}>
        <rect x={x - 50} y={-900 + (i % 2) * 140} width={100} height={900 - (i % 2) * 140} fill="#EFE7D3" stroke="#9A8E74" strokeWidth={3} />
        {i % 2 ? <path d={`M${x - 50},-760 l30,-40 l40,30 l30,-20`} stroke="#9A8E74" strokeWidth={3} fill="none" /> : <rect x={x - 70} y={-920} width={140} height={30} fill="#E0D6BE" stroke="#9A8E74" strokeWidth={3} />}
      </g>
    ))}
    <Palm x={-1550} s={0.9} frame={frame} />
    <Ground color="#D8C49A" />
  </g>
);

const harbor = ({time, frame}: SetProps) => (
  <g>
    <Sky time={time} id="sky-hb" horizon={-300} />
    <rect x={-2100} y={-300} width={4200} height={420} fill="#3E7FA8" />
    {Array.from({length: 20}, (_, i) => <path key={i} d={`M${-1700 + i * 190 + ((frame * 2) % 190)},${-260 + (i % 4) * 40} q25,-8 50,0`} stroke="#CFE6F2" strokeWidth={3} fill="none" />)}
    <g transform={`translate(${300} ${-250 + Math.sin(frame / 20) * 6})`}>
      <path d="M-500,0 L500,0 L420,120 L-440,120 Z" fill="#5A3A2A" stroke="#2A1A10" strokeWidth={4} />
      {[-250, 50, 300].map((x, i) => (
        <g key={x}>
          <rect x={x} y={-560 + i * 60} width={14} height={560 - i * 60} fill="#4A3020" />
          <path d={`M${x + 14},${-540 + i * 60} Q${x + 200},${-400 + i * 60} ${x + 14},${-160}`} fill="#F2ECDC" stroke="#9A8E74" strokeWidth={3} />
        </g>
      ))}
    </g>
    <Ground color="#8A7058" y={120} />
    {Array.from({length: 10}, (_, i) => <rect key={i} x={-1700 + i * 360} y={60} width={30} height={160} fill="#5A4030" />)}
    <rect x={-1700} y={100} width={3400} height={40} fill="#7A5A40" />
  </g>
);

/** Hill tracts: layered ridges fading into fog, flat-topped trees on the near ridge, a road along the floor. */
const HILL_TONES: Record<Time, string[]> = {
  night: ['#16392F', '#1D4A3B', '#255A47', '#163A2E', '#0E271F'],
  dusk: ['#5B4A6E', '#4C4566', '#3E4A5C', '#2F3D46', '#202B30'],
  day: ['#9CC4B4', '#7EAE95', '#5F9877', '#477E5C', '#33654A'],
};

const ridge = (y: number, amp: number, seed: number) => {
  const pts = Array.from({length: 18}, (_, i) => {
    const x = -2100 + i * 250;
    return `${x},${(y - amp * (0.55 + 0.45 * noise(seed + i * 1.7))).toFixed(0)}`;
  });
  return `M-2100,200 L${pts.join(' L')} L2150,200 Z`;
};

const FlatTree = ({x, y, s = 1, color}: {x: number; y: number; s?: number; color: string}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={color}>
    <rect x={-6} y={-150} width={12} height={150} />
    <path d="M-6,-110 L-50,-150 M6,-120 L46,-160" stroke={color} strokeWidth={8} />
    <ellipse cx={0} cy={-170} rx={120} ry={34} /><ellipse cx={-40} cy={-190} rx={70} ry={24} /><ellipse cx={45} cy={-186} rx={66} ry={22} />
  </g>
);

const hills = ({time, frame}: SetProps) => {
  const tones = HILL_TONES[time];
  const fog = time === 'day' ? '#E6F0EC' : time === 'dusk' ? '#B9A9C9' : '#8FB8A8';
  return (
    <g>
      <Sky time={time} id="sky-hl" horizon={-200} />
      {time === 'night' ? <rect x={-W - 400} y={-1700} width={2 * W + 800} height={1500} fill="#0C2A20" opacity={0.55} /> : null}
      {[[-780, 330, 3], [-560, 300, 11], [-380, 260, 23], [-210, 190, 37]].map(([y, amp, seed], i) => (
        <g key={i}>
          <path d={ridge(y, amp, seed)} fill={tones[i]} />
          {/* A fog band in front of each far ridge, drifting slowly. */}
          {i < 3 ? <ellipse cx={-400 + i * 500 + Math.sin(frame / 90 + i) * 120} cy={y + 40} rx={1500} ry={90} fill={fog} opacity={0.16} /> : null}
        </g>
      ))}
      {Array.from({length: 11}, (_, i) => (
        <FlatTree key={i} x={-1650 + i * 330 + noise(i * 4.1) * 90} y={-150 - (noise(i * 2.3) + 1) * 50} s={0.55 + (noise(i * 1.3) + 1) * 0.22} color={tones[4]} />
      ))}
      <rect x={-W - 400} y={-120} width={2 * W + 800} height={1300} fill={tones[3]} />
      {/* Road with a dashed centre line. */}
      <rect x={-W - 400} y={-40} width={2 * W + 800} height={110} fill={time === 'day' ? '#55595C' : '#24282A'} />
      <rect x={-W - 400} y={-44} width={2 * W + 800} height={6} fill={time === 'day' ? '#8A8E90' : '#3C4244'} />
      {Array.from({length: 22}, (_, i) => <rect key={i} x={-1800 + i * 170} y={12} width={90} height={8} rx={3} fill="#D9D2B0" opacity={0.75} />)}
      <ellipse cx={Math.sin(frame / 70) * 200} cy={-110} rx={2200} ry={70} fill={fog} opacity={0.12} />
    </g>
  );
};

const plain = ({time}: SetProps) => (
  <g>
    <rect x={-W - 400} y={-1700} width={2 * W + 800} height={1700} fill={time === 'night' ? '#1E2A44' : time === 'dusk' ? '#E9B48A' : '#E8E2D4'} />
    <Ground color={time === 'night' ? '#2A3550' : '#CFC6B2'} tex={false} />
  </g>
);

export const SETS_2D: Record<string, (p: SetProps) => ReactNode> = {
  'village-home': villageHome, room, kitchen, 'living-room': livingRoom, office, hospital, street, shop, classroom, graveyard,
  'bamboo-path': bambooPath, field, 'mosque-view': mosqueView, abroad, dorm, palace, battlefield, parliament, market, study, ancient, harbor, hills, plain,
};

/** Sets that are outdoors: weather shows over the whole frame there. */
export const OUTDOOR = new Set(['village-home', 'street', 'graveyard', 'bamboo-path', 'field', 'mosque-view', 'abroad', 'battlefield', 'ancient', 'harbor', 'hills']);

export const FlatSet = ({set, time, frame}: {set: string; time: Time; frame: number}) => {
  const draw = SETS_2D[set] ?? plain;
  return <g>{draw({time, frame})}</g>;
};
