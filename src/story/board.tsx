// Tactical map board: a dark terrain drawn in code (no photos needed) with a date card, borders, roads drawing
// themselves, dashed advance arrows, hatched zones, pins, an encircling ring, crosses, camps and a helicopter.
// Every item appears when its word of the narration is spoken. Places are on a 0..100 grid across and down.
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {useScene} from '../kit/scene';
import {beatFrames} from './beats';
import {noise} from './stage.ts';
import {STORY_FONT} from './ui';

export type BoardItem = {at: string; kind: string; label: string; points: string};

const GOLD = '#F5C542';
const RED = '#FF4D5E';
const MINT = '#6EE7B7';

const TERRAIN: Record<string, {base: [string, string]; blot: string; line: string}> = {
  jungle: {base: ['#081A13', '#143528'], blot: '#1F4A37', line: '#2F6A50'},
  plains: {base: ['#2A3A22', '#475A35'], blot: '#5C7040', line: '#7A8E55'},
  desert: {base: ['#4A3A24', '#7A6240'], blot: '#8C7350', line: '#A88E66'},
  sea: {base: ['#0B2234', '#14405C'], blot: '#1D5476', line: '#2F7098'},
};

/** "x,y x,y ..." on the 0..100 grid → points; a third number on the first pair is a size (ring radius, zone radius). */
export const parsePoints = (text: string) =>
  String(text ?? '').trim().split(/\s+/).map((pair) => pair.split(',').map(Number)).filter((n) => n.length >= 2 && n.every(Number.isFinite))
    .map(([x, y, r]) => ({x: Math.max(-10, Math.min(110, x)), y: Math.max(-10, Math.min(110, y)), r}));

/** Sound for each item as it appears. */
export const boardEffects = (items: BoardItem[], words: {text: string; start: number; end: number}[], duration: number) => {
  const frames = beatFrames(items.map((i) => ({at: i.at, kind: i.kind, text: i.label, x: 0, y: 0})), words, duration);
  return items.map((it, i) => ({name: it.kind === 'x' ? 'impact' : it.kind === 'advance' || it.kind === 'road' ? 'whoosh' : 'pop', at: frames[i],
    volume: it.kind === 'x' ? 0.2 : 0.16}));
};

const Terrain = ({kind, w, h}: {kind: string; w: number; h: number}) => {
  const t = TERRAIN[kind] ?? TERRAIN.jungle;
  return (
    <g>
      <defs>
        <radialGradient id="bd-base" cx="0.5" cy="0.45" r="0.8"><stop offset="0" stopColor={t.base[1]} /><stop offset="1" stopColor={t.base[0]} /></radialGradient>
      </defs>
      <rect x={-w} y={-h} width={w * 3} height={h * 3} fill="url(#bd-base)" />
      {Array.from({length: 70}, (_, i) => (
        <ellipse key={i} cx={(noise(i * 3.7) * 0.5 + 0.5) * w * 1.2 - w * 0.1} cy={(noise(i * 5.1) * 0.5 + 0.5) * h * 1.2 - h * 0.1}
          rx={w * (0.04 + 0.06 * (noise(i * 1.9) + 1))} ry={h * (0.02 + 0.03 * (noise(i * 2.6) + 1))} fill={t.blot}
          opacity={0.16 + 0.12 * (noise(i * 4.4) + 1) / 2} transform={`rotate(${noise(i * 7.3) * 60} ${(noise(i * 3.7) * 0.5 + 0.5) * w} ${(noise(i * 5.1) * 0.5 + 0.5) * h})`} />
      ))}
      {/* Canopy: many small crowns, darker and lighter, so it reads as forest seen from above. */}
      {Array.from({length: 520}, (_, i) => {
        const x = (noise(i * 1.31 + 0.2) * 0.5 + 0.5) * w * 1.1 - w * 0.05;
        const y = (noise(i * 2.17 + 0.7) * 0.5 + 0.5) * h * 1.1 - h * 0.05;
        const light = noise(i * 0.91) > 0.2;
        return <circle key={`c${i}`} cx={x} cy={y} r={w * (0.008 + 0.012 * (noise(i * 3.3) + 1) / 2)} fill={light ? t.line : '#000'} opacity={light ? 0.12 : 0.18} />;
      })}
      {/* Ridges and streams: wavy contour lines. */}
      {Array.from({length: 26}, (_, i) => {
        const y0 = (i / 26) * h * 1.1;
        const d = Array.from({length: 14}, (_, k) => `${k === 0 ? 'M' : 'L'}${(k / 13) * w * 1.1 - w * 0.05},${y0 + noise(i * 2.1 + k * 0.7) * h * 0.05}`).join(' ');
        return <path key={i} d={d} fill="none" stroke={t.line} strokeWidth={i % 5 === 0 ? 2.2 : 1.1} opacity={i % 5 === 0 ? 0.35 : 0.18} />;
      })}
      {Array.from({length: 4}, (_, i) => {
        const x0 = (0.15 + 0.23 * i) * w;
        const d = Array.from({length: 12}, (_, k) => `${k === 0 ? 'M' : 'L'}${x0 + noise(i * 9.1 + k * 0.6) * w * 0.07},${(k / 11) * h}`).join(' ');
        return <path key={`r${i}`} d={d} fill="none" stroke="#8FD0E0" strokeWidth={2} opacity={0.22} />;
      })}
    </g>
  );
};

const Pill = ({x, y, text, color = MINT, size, opacity = 1}: {x: number; y: number; text: string; color?: string; size: number; opacity?: number}) => (
  <foreignObject x={x - 600} y={y - size} width={1200} height={size * 2.2} style={{overflow: 'visible', opacity}}>
    <div style={{display: 'flex', justifyContent: 'center'}}>
      <div style={{font: `700 ${size}px ${STORY_FONT}`, color: color === RED ? RED : '#F1FFF8', background: color === RED ? 'rgba(40,6,10,0.85)' : 'rgba(8,24,18,0.86)',
        border: `2px solid ${color}`, borderRadius: 999, padding: `${size * 0.12}px ${size * 0.6}px ${size * 0.22}px`, whiteSpace: 'nowrap',
        boxShadow: `0 0 ${size * 0.5}px ${color}55`}}>{text}</div>
    </div>
  </foreignObject>
);

/** A smooth path through points (Catmull-Rom as cubic Béziers). */
const smooth = (pts: {x: number; y: number}[]) => {
  if (pts.length < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    d += ` C${p1.x + (p2.x - p0.x) / 6},${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6},${p2.y - (p3.y - p1.y) / 6} ${p2.x},${p2.y}`;
  }
  return d;
};

const pathLength = (pts: {x: number; y: number}[]) => pts.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0) * 1.15;

const DateCard = ({text, frame, fps, w, h, u}: {text: string; frame: number; fps: number; w: number; h: number; u: number}) => {
  const [month, day, weekday] = text.split('|').map((s) => s.trim());
  const k = spring({frame, fps, config: {damping: 14, mass: 0.6}});
  const dock = interpolate(frame, [26, 44], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const scale = (1 - 0.55 * dock) * (0.7 + 0.3 * k);
  const cw = 250 * u;
  const x = interpolate(dock, [0, 1], [w / 2, 40 * u + (cw * 0.45) / 2]);
  const y = interpolate(dock, [0, 1], [h * 0.36, 60 * u + (cw * 0.45) / 2 * 1.1]);
  return (
    <div style={{position: 'absolute', left: x, top: y, width: cw, transform: `translate(-50%, -50%) scale(${scale})`, opacity: Math.min(1, k * 2),
      borderRadius: 16 * u, overflow: 'hidden', boxShadow: '0 12px 30px rgba(0,0,0,0.55)', textAlign: 'center', background: '#14171A'}}>
      <div style={{background: GOLD, color: '#1B1405', font: `800 ${34 * u}px ${STORY_FONT}`, padding: `${6 * u}px 0 ${8 * u}px`}}>{month}</div>
      <div style={{color: '#FFFFFF', font: `900 ${110 * u}px ${STORY_FONT}`, lineHeight: 1.1, padding: `${8 * u}px 0 0`}}>{day}</div>
      {weekday ? <div style={{color: '#C9D1CC', font: `600 ${28 * u}px ${STORY_FONT}`, paddingBottom: 14 * u}}>{weekday}</div> : null}
    </div>
  );
};

const Heli = ({x, y, frame, s}: {x: number; y: number; frame: number; s: number}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-30,10 L-90,140 L90,140 L30,10 Z" fill="#BFF5E0" opacity={0.14 + 0.04 * Math.sin(frame / 6)} />
    <ellipse cx={0} cy={0} rx={44} ry={20} fill="#2B3530" stroke="#0E1410" strokeWidth={3} />
    <path d="M40,-4 L110,-10 L110,0 L40,8 Z" fill="#2B3530" stroke="#0E1410" strokeWidth={3} />
    <rect x={-8} y={-30} width={16} height={12} fill="#2B3530" />
    <ellipse cx={0} cy={-30} rx={100 * Math.abs(Math.cos(frame / 1.3))} ry={5} fill="#0E1410" opacity={0.7} />
    <ellipse cx={-14} cy={-4} rx={14} ry={9} fill="#9BD7E8" opacity={0.7} />
  </g>
);

export const StoryBoard = () => {
  const frame = useCurrentFrame();
  const {width: W, height: H, fps} = useVideoConfig();
  const {props, scene} = useScene();
  const p = (props ?? {}) as Record<string, any>;
  const u = H > W ? W / 1080 : H / 1080;
  const items = (Array.isArray(p.items) ? p.items : []) as BoardItem[];
  const frames = beatFrames(items.map((i) => ({at: i.at, kind: i.kind, text: i.label, x: 0, y: 0})), scene.words, scene.durationInFrames);
  // Leave the caption band free: the board uses the top 68% (vertical) or 84% (wide) of the frame.
  const mapH = H * (H > W ? 0.68 : 0.84);
  const P = (pt: {x: number; y: number}) => ({x: (pt.x / 100) * W, y: (pt.y / 100) * mapH});
  const zoom = Math.max(1, Number(p.zoom) || 1);
  const [fx, fy] = String(p.focus || '50,50').split(',').map(Number);
  const z = interpolate(frame, [0, Math.max(30, scene.durationInFrames * 0.5)], [1, zoom], {extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)})
    * interpolate(frame, [0, scene.durationInFrames], [1, 1.04]);
  const cx = ((Number.isFinite(fx) ? fx : 50) / 100) * W;
  const cy = ((Number.isFinite(fy) ? fy : 50) / 100) * mapH;
  const camera = `translate(${W / 2} ${mapH / 2}) scale(${z}) translate(${-(W / 2 + (cx - W / 2) * (1 - 1 / z))} ${-(mapH / 2 + (cy - mapH / 2) * (1 - 1 / z))})`;
  const size = 30 * u / Math.sqrt(z);
  const since = (i: number) => frame - frames[i];
  // Labels already placed this frame (in item order, so earlier labels never move): a new one steps down until it is clear.
  const taken: {x: number; y: number; w: number; h: number}[] = [];
  const freeSpot = (x: number, y: number, text: string) => {
    const w = [...text].length * size * 0.56 + size * 1.4;
    const h = size * 1.7;
    let yy = Math.min(Math.max(y, h), mapH - h * 1.2);
    for (let tries = 0; tries < 8 && taken.some((r) => Math.abs(r.x - x) < (r.w + w) / 2 && Math.abs(r.y - yy) < (r.h + h) / 2); tries++) yy += h * 1.05;
    taken.push({x, y: yy, w, h});
    return {x, y: yy};
  };
  const grow = (i: number, len = 24) => interpolate(since(i), [0, len], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});

  return (
    <div style={{position: 'absolute', inset: 0, background: '#081510'}}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
        <defs>
          <pattern id="bd-hatch" width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={14} stroke="#CFFFEA" strokeWidth={2} opacity={0.35} />
          </pattern>
          <marker id="bd-arrow" markerWidth={8} markerHeight={8} refX={5} refY={4} orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L8,4 L0,8 Z" fill={GOLD} />
          </marker>
          <linearGradient id="bd-fade" x1={0} y1={0} x2={0} y2={1}><stop offset="0.75" stopColor="#000" stopOpacity={0} /><stop offset="1" stopColor="#000" stopOpacity={0.85} /></linearGradient>
        </defs>
        <g transform={camera}>
          <Terrain kind={String(p.terrain)} w={W} h={mapH} />
          {items.map((it, i) => {
            if (frame < frames[i]) return null;
            const pts = parsePoints(it.points).map((q) => ({...P(q), r: q.r}));
            if (!pts.length) return null;
            const t = since(i);
            const k = spring({frame: t, fps, config: {damping: 13, mass: 0.6}});
            const end = pts[pts.length - 1];
            const label = it.label ? (at: {x: number; y: number}, color?: string, dy = -size * 1.4) => {
              const spot = freeSpot(at.x, at.y + dy, it.label);
              return <Pill x={spot.x} y={spot.y} text={it.label} size={size} color={color} opacity={Math.min(1, t / 8)} />;
            } : () => null;
            switch (it.kind) {
              case 'border': case 'border2': {
                const len = pathLength(pts);
                const dashed = it.kind === 'border2';
                return <g key={i} opacity={dashed ? Math.min(1, t / 12) : 1}>
                  <path d={smooth(pts)} fill="none" stroke="#E8F2EC" strokeWidth={3.5 / z} strokeLinecap="round" opacity={0.85}
                    strokeDasharray={dashed ? `${10 / z} ${8 / z}` : len} strokeDashoffset={dashed ? 0 : len * (1 - grow(i, 30))} />
                  {label({x: pts[0].x + size * 2.2, y: pts[0].y + size * 2.4}, MINT, 0)}
                </g>;
              }
              case 'road': {
                const len = pathLength(pts);
                return <g key={i}>
                  <path d={smooth(pts)} fill="none" stroke={GOLD} strokeWidth={14 / z} strokeLinecap="round" opacity={0.25} style={{filter: `blur(${6 / z}px)`}}
                    strokeDasharray={len} strokeDashoffset={len * (1 - grow(i, 32))} />
                  <path d={smooth(pts)} fill="none" stroke={GOLD} strokeWidth={6 / z} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - grow(i, 32))} />
                  {label(pts[0], GOLD)}
                </g>;
              }
              case 'advance': {
                // Marching dashes, revealed from the start along the path by a mask; the arrowhead lands at the end.
                const len = pathLength(pts);
                const g = grow(i, 26);
                const d = smooth(pts);
                const prev = pts[pts.length - 2] ?? {x: end.x - 1, y: end.y};
                return <g key={i}>
                  <mask id={`bd-m${i}`} maskUnits="userSpaceOnUse" x={-W} y={-H} width={W * 3} height={H * 3}>
                    <path d={d} fill="none" stroke="#FFFFFF" strokeWidth={16 / z} strokeDasharray={len} strokeDashoffset={len * (1 - g)} />
                  </mask>
                  <path d={d} fill="none" stroke={GOLD} strokeWidth={5 / z} strokeDasharray={`${16 / z} ${10 / z}`} strokeLinecap="round"
                    strokeDashoffset={-frame * 1.2} mask={`url(#bd-m${i})`} />
                  {g > 0.98 ? <path d={`M${end.x - (end.x - prev.x) * 0.01},${end.y - (end.y - prev.y) * 0.01} L${end.x},${end.y}`} stroke={GOLD} strokeWidth={5 / z} markerEnd="url(#bd-arrow)" /> : null}
                  {label(pts[0], GOLD)}
                </g>;
              }
              case 'zone': {
                const shape = pts.length >= 3 ? smooth([...pts, pts[0], pts[1]]) : (() => {
                  const c = pts[0];
                  const r = ((c.r ?? 14) / 100) * W;
                  return Array.from({length: 13}, (_, j) => {
                    const a = (j / 12) * Math.PI * 2;
                    const rr = r * (0.85 + 0.15 * noise(j * 1.7 + i));
                    return `${j ? 'L' : 'M'}${c.x + Math.cos(a) * rr},${c.y + Math.sin(a) * rr * 0.9}`;
                  }).join(' ') + ' Z';
                })();
                const cx2 = pts.reduce((n, q) => n + q.x, 0) / pts.length;
                const cy2 = Math.min(...pts.map((q) => q.y)) - (pts.length < 3 ? ((pts[0].r ?? 14) / 100) * W * 0.9 : 0);
                return <g key={i} opacity={Math.min(1, t / 10)}>
                  <path d={shape} fill="url(#bd-hatch)" stroke="#CFFFEA" strokeWidth={2.5 / z} strokeDasharray={`${10 / z} ${7 / z}`} transform={`translate(${cx2} ${(cy2 + pts[0].y) / 2}) scale(${0.7 + 0.3 * k}) translate(${-cx2} ${-(cy2 + pts[0].y) / 2})`} />
                  <path d={shape} fill={MINT} opacity={0.08} />
                  {label({x: cx2, y: cy2}, MINT, -size * 0.4)}
                </g>;
              }
              case 'pin':
                return <g key={i}>
                  {pts.map((q, j) => <g key={j} transform={`translate(${q.x} ${q.y}) scale(${k / z})`}>
                    <circle r={26 + (t % 40)} fill="none" stroke={RED} strokeWidth={2} opacity={Math.max(0, 1 - (t % 40) / 40)} />
                    <path d="M0,0 C-10,-16 -20,-24 -20,-36 C-20,-48 -11,-56 0,-56 C11,-56 20,-48 20,-36 C20,-24 10,-16 0,0 Z" fill={RED} stroke="#2A0A0E" strokeWidth={3} />
                    <circle cy={-37} r={7} fill="#FFFFFF" />
                  </g>)}
                  {label(pts[0], RED, -size * 2.6)}
                </g>;
              case 'ring': {
                const c = pts[0];
                const r = ((c.r ?? 20) / 100) * W;
                const rr = r * interpolate(t, [0, 40], [1.45, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
                return <g key={i}>
                  <circle cx={c.x} cy={c.y} r={rr} fill="none" stroke={GOLD} strokeWidth={4 / z} strokeDasharray={`${18 / z} ${12 / z}`} strokeDashoffset={frame * 0.8} opacity={Math.min(1, t / 8)} />
                  {label({x: c.x, y: c.y + rr}, GOLD, size * 0.2)}
                </g>;
              }
              case 'x':
                return <g key={i}>
                  {pts.map((q, j) => {
                    const a = interpolate(t - j * 5, [0, 7], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
                    const s = 16 / Math.sqrt(z);
                    return a > 0 ? <g key={j} stroke={RED} strokeWidth={6 / z} strokeLinecap="round" style={{filter: `drop-shadow(0 0 6px ${RED})`}}>
                      <line x1={q.x - s} y1={q.y - s} x2={q.x - s + 2 * s * a} y2={q.y - s + 2 * s * a} />
                      {a > 0.5 ? <line x1={q.x + s} y1={q.y - s} x2={q.x + s - 2 * s * (a - 0.5) * 2} y2={q.y - s + 2 * s * (a - 0.5) * 2} /> : null}
                    </g> : null;
                  })}
                  {label(pts[0], RED)}
                </g>;
              case 'mark': case 'camp': case 'block':
                return <g key={i}>
                  {pts.map((q, j) => {
                    const kk = t - j * 4 < 0 ? 0 : spring({frame: t - j * 4, fps, config: {damping: 12, mass: 0.5}});
                    return <g key={j} transform={`translate(${q.x} ${q.y}) scale(${kk / Math.sqrt(z)})`}>
                      {it.kind === 'mark' ? <path d="M0,-16 L15,11 L-15,11 Z" fill="none" stroke={GOLD} strokeWidth={4} strokeLinejoin="round" />
                        : it.kind === 'camp' ? <g><path d="M-22,14 L0,-20 L22,14 Z" fill="#2D3A33" stroke="#C9D1CC" strokeWidth={3} /><path d="M0,-20 L-6,14 L6,14 Z" fill="#111" /></g>
                          : <rect x={-6} y={-26} width={12} height={52} rx={5} fill={GOLD} style={{filter: `drop-shadow(0 0 6px ${GOLD})`}} />}
                    </g>;
                  })}
                  {label(pts[0], it.kind === 'block' ? GOLD : MINT)}
                </g>;
              case 'heli':
                return <g key={i}>
                  <Heli x={pts[0].x + interpolate(t, [0, 60], [W * 0.15, 0], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)})} y={pts[0].y} frame={frame} s={k * 0.9 * u / Math.sqrt(z)} />
                  {label(pts[0], MINT, size * 4.6)}
                </g>;
              case 'label':
                return <g key={i}>{label(pts[0], MINT, 0)}</g>;
              default:
                return null;
            }
          })}
        </g>
        <rect x={0} y={0} width={W} height={H} fill="url(#bd-fade)" />
        <rect x={0} y={mapH} width={W} height={H - mapH} fill="#060F0B" opacity={0.9} />
      </svg>
      {p.date ? <DateCard text={String(p.date)} frame={frame} fps={fps} w={W} h={mapH} u={u} /> : null}
    </div>
  );
};
