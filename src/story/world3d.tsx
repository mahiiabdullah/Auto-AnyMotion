// 3D toon sets for the "marker" story look: simple shapes, flat cartoon shading and ink outlines, filmed by a camera
// that follows the same framing as the flat look. 2D characters are drawn on top with `projector`, so they stand on the floor.
import {Outlines} from '@react-three/drei';
import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import {useLayoutEffect, useMemo, type ReactNode} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {noise, type View} from './stage.ts';

/** Flat world units per meter (an adult of 520 units is 1.7 m). */
export const UNITS = 306;
const FOV = 35;

type V3 = [number, number, number];
export type Cam = {position: V3; target: V3; fov: number};

/** The 3D camera for a framed view: same height of world in frame as the flat look, plus angle and orbit. */
export const cameraFor = (view: View, angle: string, move: string, progress: number, aspect: number): Cam => {
  void aspect;
  const target: V3 = [view.cx / UNITS, -view.cy / UNITS, 0];
  const viewH = view.viewH / UNITS;
  const d = viewH / 2 / Math.tan((FOV * Math.PI) / 360);
  const lift = angle === 'low' ? -viewH * 0.32 : angle === 'high' ? viewH * 0.55 : viewH * 0.06;
  const yaw = move === 'orbit' ? (progress - 0.5) * 0.5 : 0;
  const tilt = angle === 'low' ? viewH * 0.08 : 0;
  return {position: [target[0] + Math.sin(yaw) * d, target[1] + lift, Math.cos(yaw) * d], target: [target[0], target[1] + tilt, 0], fov: FOV};
};

/** Maps a 3D point (meters) to screen pixels, and gives the scale of 1 flat world unit at that depth. */
export const projector = (cam: Cam, W: number, H: number) => {
  const pos = new THREE.Vector3(...cam.position);
  const f = new THREE.Vector3(...cam.target).sub(pos).normalize();
  const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
  const u = new THREE.Vector3().crossVectors(r, f);
  const t = Math.tan((cam.fov * Math.PI) / 360);
  return (x: number, y: number, z: number) => {
    const v = new THREE.Vector3(x, y, z).sub(pos);
    const zc = Math.max(0.05, v.dot(f));
    const xs = v.dot(r) / (zc * t * (W / H));
    const ys = v.dot(u) / (zc * t);
    return {x: ((xs + 1) / 2) * W, y: ((1 - ys) / 2) * H, scale: H / (2 * zc * t) / UNITS};
  };
};

const Rig = ({cam}: {cam: Cam}) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.fov = cam.fov;
    camera.near = 0.1;
    camera.far = 300;
    camera.position.set(...cam.position);
    camera.lookAt(...cam.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  });
  return null;
};

// ---------- toon parts ----------

let ramp: THREE.DataTexture | null = null;
const toonRamp = () => {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
};

const Mat = ({color, opacity = 1}: {color: string; opacity?: number}) => (
  <meshToonMaterial color={color} gradientMap={toonRamp()} transparent={opacity < 1} opacity={opacity} />
);
const Edge = ({w = 2.2}: {w?: number}) => <Outlines screenspace thickness={w / 1000} color="#141414" />;

type Part = {p: V3; c: string; r?: V3; o?: number; edge?: boolean};
const Box = ({p, s, c, r, o, edge = true}: Part & {s: V3}) => (
  <mesh position={p} rotation={r}><boxGeometry args={s} /><Mat color={c} opacity={o} />{edge ? <Edge /> : null}</mesh>
);
const Cyl = ({p, rt, rb, h, c, r, seg = 16, edge = true, o}: Part & {rt: number; rb: number; h: number; seg?: number}) => (
  <mesh position={p} rotation={r}><cylinderGeometry args={[rt, rb, h, seg]} /><Mat color={c} opacity={o} />{edge ? <Edge /> : null}</mesh>
);
const Ball = ({p, rad, c, s, edge = true, o}: Part & {rad: number; s?: V3}) => (
  <mesh position={p} scale={s}><sphereGeometry args={[rad, 20, 14]} /><Mat color={c} opacity={o} />{edge ? <Edge /> : null}</mesh>
);
const Plane = ({p, s, c, r = [-Math.PI / 2, 0, 0]}: {p: V3; s: [number, number]; c: string; r?: V3}) => (
  <mesh position={p} rotation={r}><planeGeometry args={s} /><Mat color={c} /></mesh>
);

const Tree = ({x, z, s = 1, c = '#4E8A3E'}: {x: number; z: number; s?: number; c?: string}) => (
  <group position={[x, 0, z]} scale={s}>
    <Cyl p={[0, 1, 0]} rt={0.12} rb={0.18} h={2} c="#6E4A2E" />
    <Ball p={[0, 2.4, 0]} rad={0.9} c={c} />
    <Ball p={[-0.6, 2, 0.2]} rad={0.6} c={c} />
    <Ball p={[0.6, 2.1, -0.1]} rad={0.65} c={c} />
  </group>
);

const Palm = ({x, z, s = 1, frame}: {x: number; z: number; s?: number; frame: number}) => (
  <group position={[x, 0, z]} scale={s}>
    {[0, 1, 2, 3, 4].map((i) => <Cyl key={i} p={[i * 0.06, 0.4 + i * 0.75, 0]} rt={0.11} rb={0.14} h={0.8} c="#8A6A44" r={[0, 0, -0.06]} />)}
    <group position={[0.3, 4, 0]} rotation={[0, 0, Math.sin(frame / 40) * 0.05]}>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <mesh key={i} rotation={[0, (i / 7) * Math.PI * 2, -0.5]} position={[0, 0, 0]}>
          <boxGeometry args={[1.8, 0.05, 0.35]} />
          <Mat color="#3F8A3A" />
          <Edge w={1.6} />
        </mesh>
      ))}
    </group>
  </group>
);

const House = ({x, z, w = 4, d = 3, h = 2.4, wall = '#D8C2A0', roof = '#8E9AA6', ry = 0}: {x: number; z: number; w?: number; d?: number; h?: number; wall?: string; roof?: string; ry?: number}) => (
  <group position={[x, 0, z]} rotation={[0, ry, 0]}>
    <Box p={[0, h / 2, 0]} s={[w, h, d]} c={wall} />
    <mesh position={[0, h + 0.55, 0]} rotation={[0, Math.PI / 4, 0]} scale={[w * 0.78, 1, d * 0.78]}>
      <coneGeometry args={[1, 1.1, 4]} /><Mat color={roof} /><Edge />
    </mesh>
    <Box p={[w * 0.15, 0.85, d / 2 + 0.02]} s={[0.8, 1.7, 0.05]} c="#6B6F72" />
    <Box p={[-w * 0.25, 1.3, d / 2 + 0.02]} s={[0.8, 0.6, 0.05]} c="#2E3A4A" />
  </group>
);

const Building = ({x, z, w, h, d = 4, c, lit}: {x: number; z: number; w: number; h: number; d?: number; c: string; lit: boolean}) => (
  <group position={[x, 0, z]}>
    <Box p={[0, h / 2, 0]} s={[w, h, d]} c={c} />
    {Array.from({length: Math.max(1, Math.floor(h / 1.6))}, (_, i) => (
      <Box key={i} p={[0, 1.2 + i * 1.6, d / 2 + 0.03]} s={[w * 0.8, 0.55, 0.05]} c={lit && i % 2 === 0 ? '#FFD98A' : '#5C7590'} edge={false} />
    ))}
  </group>
);

const Bamboo = ({x, z, n = 8, frame}: {x: number; z: number; n?: number; frame: number}) => (
  <group position={[x, 0, z]}>
    {Array.from({length: n}, (_, i) => (
      <Cyl key={i} p={[noise(i * 3 + x) * 1.2, 3.5, noise(i * 7 + z) * 1.2]} rt={0.06} rb={0.08} h={7} c={i % 2 ? '#7FA34A' : '#6E9440'}
        r={[0, 0, noise(i + x) * 0.08 + Math.sin(frame / 50 + i) * 0.02]} seg={8} />
    ))}
  </group>
);

const Sandbags = ({x, z, n = 6}: {x: number; z: number; n?: number}) => (
  <group position={[x, 0, z]}>
    {Array.from({length: n * 2}, (_, i) => <Ball key={i} p={[(i % n) * 0.62 - (n * 0.62) / 2 + (i >= n ? 0.3 : 0), i >= n ? 0.42 : 0.18, 0]} rad={0.32} s={[1, 0.55, 0.7]} c="#A89068" />)}
  </group>
);

const Smoke = ({frame}: {frame: number}) => (
  <group>
    {Array.from({length: 8}, (_, i) => {
      const t = (frame * 0.01 + i * 0.13) % 1;
      return <Ball key={i} p={[-6 + i * 1.8 + Math.sin(i + frame / 50), 1 + t * 6, -8 - (i % 3) * 3]} rad={0.8 + t * 1.6} c="#6A625A" o={0.45 * (1 - t)} edge={false} />;
    })}
  </group>
);

const Flag3D = ({x, z, colors, frame}: {x: number; z: number; colors: string[]; frame: number}) => (
  <group position={[x, 0, z]}>
    <Cyl p={[0, 2, 0]} rt={0.04} rb={0.05} h={4} c="#999" />
    {colors.map((c, i) => (
      <Box key={i} p={[0.65, 3.6 - i * 0.28, 0]} s={[1.2, 0.28, 0.02]} c={c} r={[0, Math.sin(frame / 10 + i) * 0.15, 0]} edge={false} />
    ))}
  </group>
);

/** Room box: floor, back wall and two side walls, with a window in the back wall. */
const Interior = ({wall, floor, window = true, sky}: {wall: string; floor: string; window?: boolean; sky: string}) => (
  <group>
    <Plane p={[0, 0, -2]} s={[16, 12]} c={floor} />
    <Plane p={[0, 3, -4.5]} s={[16, 6]} c={wall} r={[0, 0, 0]} />
    <Plane p={[-6.5, 3, 0]} s={[12, 6]} c={wall} r={[0, Math.PI / 2.6, 0]} />
    <Plane p={[6.5, 3, 0]} s={[12, 6]} c={wall} r={[0, -Math.PI / 2.6, 0]} />
    <Box p={[0, 0.08, -4.45]} s={[16, 0.16, 0.1]} c="#5A4636" edge={false} />
    {window ? <group><Box p={[-2.6, 2.4, -4.44]} s={[1.6, 1.3, 0.06]} c="#7A5A3A" /><Box p={[-2.6, 2.4, -4.4]} s={[1.4, 1.1, 0.04]} c={sky} edge={false} /></group> : null}
  </group>
);

const SKIES: Record<string, [string, string]> = {day: ['#8FCBEA', '#EAF4F2'], dusk: ['#4A3A6E', '#F6A35C'], night: ['#060B1E', '#24335C']};

/** One 3D set. Unknown names fall back to a plain floor. */
const SetPieces = ({set, time, frame}: {set: string; time: string; frame: number}) => {
  const lit = time === 'night';
  const winSky = time === 'night' ? '#1A2850' : time === 'dusk' ? '#F0A06A' : '#BFE4F4';
  switch (set) {
    case 'village-home':
      return (
        <group>
          <Plane p={[0, 0, -10]} s={[80, 40]} c="#B79C74" />
          <House x={0} z={-6} w={6} d={3.5} h={2.6} />
          <Tree x={-6} z={-8} s={1.2} /><Tree x={7} z={-9} s={1.4} />
          <Palm x={4.5} z={-4} frame={frame} s={0.8} />
          <Bamboo x={-8} z={-5} frame={frame} />
          <Cyl p={[2.5, 1, -2.5]} rt={0.05} rb={0.05} h={2} c="#5A4A3A" />
          {['#C24A4A', '#E8B23A'].map((c, i) => <Box key={c} p={[3.3 + i * 0.8, 1.6, -2.5]} s={[0.6, 0.7, 0.02]} c={c} />)}
        </group>
      );
    case 'room': case 'kitchen': case 'living-room': case 'classroom': case 'dorm': case 'shop':
      return (
        <group>
          <Interior wall={{room: '#CBB79A', kitchen: '#D6C3A3', 'living-room': '#B9C4CF', classroom: '#E6D9B8', dorm: '#7E8FA6', shop: '#E0C9A0'}[set]!} floor="#A6876A" sky={winSky} />
          {set === 'room' ? <group><Box p={[-3.6, 0.45, -3]} s={[2.4, 0.3, 1.6]} c="#8C5A36" /><Box p={[-3.6, 0.7, -3]} s={[2.5, 0.2, 1.7]} c="#E8DCC6" /><Box p={[2.4, 2.6, -4.4]} s={[0.5, 0.7, 0.05]} c="#FBF8F0" /></group> : null}
          {set === 'kitchen' ? <group><Box p={[2.6, 0.5, -3.8]} s={[3, 1, 0.9]} c="#7B5236" /><Ball p={[2, 1.25, -3.8]} rad={0.28} c="#C9A46A" /><Ball p={[3, 1.25, -3.8]} rad={0.3} c="#B5B5B5" /></group> : null}
          {set === 'living-room' ? <group><Box p={[0, 0.45, -3.4]} s={[3.2, 0.7, 1]} c="#3F4C7A" /><Box p={[0, 1, -3.85]} s={[3.2, 0.9, 0.3]} c="#36416A" /><Box p={[0, 2.8, -4.42]} s={[1.6, 1, 0.05]} c="#6A4A2E" /></group> : null}
          {set === 'classroom' ? <group><Box p={[0, 2.4, -4.42]} s={[5, 1.8, 0.06]} c="#2E4A3A" />{[-3, 0, 3].map((x) => <Box key={x} p={[x, 0.4, -1.5]} s={[1.8, 0.1, 0.7]} c="#8C5A36" />)}</group> : null}
          {set === 'dorm' ? <group>{[-3.4, 3.4].map((x) => [0.6, 2].map((y) => <Box key={`${x}${y}`} p={[x, y, -3.3]} s={[2.2, 0.25, 1.2]} c="#8E9AAA" />))}</group> : null}
          {set === 'shop' ? <group><Box p={[0, 0.55, -2.6]} s={[5, 1.1, 0.9]} c="#7B5236" />{[-1.5, 0, 1.5].map((x, i) => <Ball key={x} p={[x, 1.25, -2.6]} rad={0.25} c={['#E8D06A', '#E07A3A', '#7AB06A'][i]} />)}<Box p={[0, 3.5, -4.4]} s={[6, 0.6, 0.06]} c="#C0392B" /></group> : null}
          {lit ? <pointLight position={[0, 3.5, -1]} intensity={6} distance={10} color="#FFD9A0" /> : null}
        </group>
      );
    case 'office': case 'hospital': case 'market': case 'study': case 'parliament': case 'palace':
      return (
        <group>
          <Interior wall={{office: '#DCE2E6', hospital: '#CFE3DF', market: '#151C2C', study: '#5A4636', parliament: '#1F3A5A', palace: '#C9A77C'}[set]!}
            floor={{office: '#9AA2AA', hospital: '#D9D6CF', market: '#2A2E38', study: '#4A382A', parliament: '#3A2E2A', palace: '#8A6A4A'}[set]!}
            window={set === 'office' || set === 'hospital' || set === 'study'} sky={winSky} />
          {set === 'office' ? <group><Box p={[-1.5, 0.75, -3]} s={[3, 0.1, 1.2]} c="#E8E6E2" /><Box p={[-1.8, 1.3, -3.3]} s={[0.9, 0.6, 0.06]} c="#2A2E36" /></group> : null}
          {set === 'hospital' ? <group><Box p={[-3, 0.6, -2.8]} s={[2.4, 0.2, 1.1]} c="#F2F2F2" /><Cyl p={[-1.5, 1, -3.2]} rt={0.03} rb={0.03} h={2} c="#AAA" /></group> : null}
          {set === 'market' ? <group>{[-3.5, 0, 3.5].map((x, i) => <Box key={x} p={[x, 2.8, -4.4]} s={[3, 1.6, 0.06]} c={i === 1 ? '#3A0E14' : '#0B2A1A'} />)}<Box p={[0, 0.5, -2.6]} s={[7, 1, 0.8]} c="#3A4250" /></group> : null}
          {set === 'study' ? <group>{[-4, 4].map((x) => <Box key={x} p={[x, 2.2, -4]} s={[3, 4.4, 0.6]} c="#3E2E22" />)}<Box p={[0, 0.8, -2.4]} s={[2.6, 0.1, 1]} c="#6A4A30" /><Cyl p={[0.6, 1, -2.4]} rt={0.05} rb={0.05} h={0.3} c="#F2EAD0" /></group> : null}
          {set === 'parliament' ? <group><Box p={[0, 0.7, -2]} s={[1.4, 1.4, 0.8]} c="#6A4A2E" /><Flag3D x={-3} z={-3.6} colors={['#006A4E', '#006A4E', '#006A4E']} frame={frame} /><Flag3D x={3} z={-3.6} colors={['#2F5DA8', '#F2F2F2', '#C8323B']} frame={frame} /></group> : null}
          {set === 'palace' ? <group>{[-4.5, -2.5, 2.5, 4.5].map((x) => <Cyl key={x} p={[x, 3, -3.5]} rt={0.35} rb={0.4} h={6} c="#E8DCC2" />)}<Box p={[0, 0.02, -1]} s={[2, 0.04, 8]} c="#7B2335" edge={false} /><Box p={[0, 1.1, -3.9]} s={[1.2, 2.2, 0.5]} c="#B8862E" /></group> : null}
          {lit ? <pointLight position={[0, 3.5, -1]} intensity={5} distance={10} color="#FFE0B0" /> : null}
        </group>
      );
    case 'street':
      return (
        <group>
          <Plane p={[0, 0, -10]} s={[80, 40]} c="#7E7E84" />
          <Plane p={[0, 0.01, -1]} s={[80, 1.2]} c="#A8A8AE" />
          {[-9, -5, -1, 3, 7, 11].map((x, i) => <Building key={x} x={x} z={-9 - (i % 2) * 2} w={3.6} h={6 + (i % 3) * 2.5} c={['#C8A48A', '#9FB0C0', '#D2C39A', '#B98E8E', '#A7B89C', '#C6B4D2'][i]} lit={lit} />)}
          {[-6, 0, 6].map((x) => <group key={x}><Cyl p={[x, 1.8, -3]} rt={0.05} rb={0.06} h={3.6} c="#444" /><Ball p={[x, 3.7, -3]} rad={0.18} c="#FFE9A8" edge={false} /></group>)}
        </group>
      );
    case 'graveyard': case 'bamboo-path':
      return (
        <group>
          <Plane p={[0, 0, -10]} s={[80, 40]} c={set === 'graveyard' ? '#4A4030' : '#8C7452'} />
          <Bamboo x={-6} z={-6} n={14} frame={frame} /><Bamboo x={6} z={-7} n={14} frame={frame} /><Bamboo x={0} z={-12} n={18} frame={frame} />
          {set === 'graveyard' ? [-3, 0.5, 3.5].map((x) => <Ball key={x} p={[x, 0, -3.5]} rad={0.9} s={[1.3, 0.35, 0.7]} c="#5E4A34" />) : null}
        </group>
      );
    case 'field': case 'mosque-view': case 'abroad': case 'ancient': case 'battlefield': case 'harbor': case 'hills':
      return (
        <group>
          <Plane p={[0, 0, -10]} s={[90, 50]} c={{field: '#87B45A', 'mosque-view': '#5A7A48', abroad: '#E3C994', ancient: '#D8C49A', battlefield: '#6A5A44', harbor: '#8A7058', hills: '#2F5A44'}[set]!} />
          {set === 'field' ? <group>
            {Array.from({length: 10}, (_, i) => <Box key={i} p={[0, 0.15, -2 - i * 0.9]} s={[30, 0.3, 0.25]} c="#5D9A3A" edge={false} />)}
            <Plane p={[0, 0.02, -14]} s={[90, 3]} c="#6FA8C8" />
            <Tree x={-8} z={-18} s={1.2} /><Tree x={9} z={-17} s={1.4} />
          </group> : null}
          {set === 'mosque-view' ? <group>
            <Box p={[0, 1.6, -14]} s={[5, 3.2, 3]} c="#EDEAE2" /><Ball p={[0, 3.4, -14]} rad={1.5} c="#E8E4DA" />
            {[-3, 3].map((x) => <group key={x}><Cyl p={[x, 3.5, -14]} rt={0.25} rb={0.3} h={7} c="#EDEAE2" /><mesh position={[x, 7.4, -14]}><coneGeometry args={[0.35, 0.9, 12]} /><Mat color="#4E8A5E" /><Edge /></mesh></group>)}
            <Palm x={-7} z={-8} frame={frame} /><Palm x={7} z={-9} frame={frame} />
          </group> : null}
          {set === 'abroad' ? <group>
            <Building x={-8} z={-14} w={5} h={14} c="#C7CFD6" lit={lit} /><Building x={8} z={-16} w={6} h={16} c="#AEBAC6" lit={lit} />
            <Box p={[-2, 6, -12]} s={[0.4, 12, 0.4]} c="#E0A23A" /><Box p={[0.5, 12, -12]} s={[6, 0.35, 0.35]} c="#E0A23A" />
            <Palm x={-4} z={-6} frame={frame} /><Palm x={5} z={-7} frame={frame} />
          </group> : null}
          {set === 'ancient' ? <group>
            {[-6, -3.5, 3.5, 6].map((x, i) => <Cyl key={x} p={[x, 2.5 - (i % 2) * 0.6, -6]} rt={0.4} rb={0.45} h={5 - (i % 2) * 1.2} c="#EFE7D3" />)}
            <Box p={[0, 1.6, -15]} s={[9, 3.2, 4]} c="#E6DCC4" />
            <mesh position={[0, 3.9, -15]} rotation={[0, Math.PI / 4, 0]} scale={[6.5, 1, 3]}><coneGeometry args={[1, 1.4, 4]} /><Mat color="#E6DCC4" /><Edge /></mesh>
          </group> : null}
          {set === 'battlefield' ? <group>
            <Sandbags x={-3} z={-2.5} /><Sandbags x={3.5} z={-3} />
            {[-6, -1, 4, 8].map((x) => <Ball key={x} p={[x, 0, -7 - (x % 3)]} rad={1} s={[1.6, 0.12, 1]} c="#3A322A" edge={false} />)}
            <group position={[6, 0, -9]}><Box p={[0, 0.6, 0]} s={[3, 1, 1.8]} c="#56633E" /><Box p={[0, 1.35, 0]} s={[1.5, 0.6, 1.2]} c="#4E5A38" /><Cyl p={[1.6, 1.4, 0]} rt={0.1} rb={0.1} h={2.2} c="#4E5A38" r={[0, 0, Math.PI / 2]} /></group>
            <Smoke frame={frame} />
          </group> : null}
          {set === 'harbor' ? <group>
            <Plane p={[0, 0.03, -14]} s={[90, 16]} c="#3E7FA8" />
            <group position={[2, 0.4 + Math.sin(frame / 20) * 0.05, -12]}>
              <Box p={[0, 0.5, 0]} s={[7, 1, 2]} c="#5A3A2A" />
              {[-2, 0.5, 2.5].map((x, i) => <group key={x}><Cyl p={[x, 3, 0]} rt={0.06} rb={0.08} h={5 - i * 0.5} c="#4A3020" /><Box p={[x + 0.6, 3.2, 0]} s={[1.2, 2.6 - i * 0.3, 0.04]} c="#F2ECDC" /></group>)}
            </group>
          </group> : null}
        </group>
      );
    default:
      return <Plane p={[0, 0, -10]} s={[80, 40]} c="#CFC6B2" />;
  }
};

/** The 3D set with sky, lights and the camera for this frame. */
export const World3D = ({set, time, view, angle, move, progress}: {set: string; time: string; view: View; angle: string; move: string; progress: number}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cam = useMemo(() => cameraFor(view, angle, move, progress, width / height), [view, angle, move, progress, width, height]);
  const [top, bottom] = SKIES[time] ?? SKIES.day;
  const pieces: ReactNode = <SetPieces set={set} time={time} frame={frame} />;
  return (
    <AbsoluteFill style={{background: `linear-gradient(180deg, ${top}, ${bottom})`}}>
      <ThreeCanvas width={width} height={height} flat camera={{fov: FOV, position: cam.position}} style={{position: 'absolute', inset: 0}}>
        <Rig cam={cam} />
        <ambientLight intensity={1.45} />
        <directionalLight position={[5, 9, 6]} intensity={1.7} />
        {pieces}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
