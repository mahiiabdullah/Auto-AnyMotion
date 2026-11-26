import {useMemo} from 'react';
import {interpolate, useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import type {Mood} from './Mascot';
import {useScene} from './scene';
import type {Vec3} from './Stage3D';
import {colors} from './theme';
import {Ink, Rounded, Toon} from './toon';

const SKIN = '#F2B48C';
const HAIR = '#4A2E22';
const HOODIE = '#2F80ED';
const TROUSERS = '#3D4270';

const UP = new THREE.Vector3(0, 1, 0);

/** A rounded limb segment between two points. */
const Limb = ({from, to, radius, color}: {from: Vec3; to: Vec3; radius: number; color: string}) => {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const direction = b.clone().sub(a);
  const length = direction.length();
  const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize());
  const middle = a.add(b).multiplyScalar(0.5);
  return (
    <mesh position={middle} quaternion={quaternion}>
      <capsuleGeometry args={[radius, length, 6, 16]} />
      <Toon color={color} />
      <Ink />
    </mesh>
  );
};

// Right arm: [elbow, hand]. The left arm uses the mirrored x.
type Arm = [Vec3, Vec3];
const REST: Arm = [[0.82, 0.22, 0], [0.9, -0.28, 0.08]];
const ARMS: Record<Mood, [Arm, Arm]> = {
  idle: [REST, REST],
  happy: [REST, [[1.12, 0.75, 0.1], [1.2, 1.45, 0.2]]],
  think: [[[0.55, 0.22, 0.35], [-0.2, 0.42, 0.62]], [[0.75, 0.2, 0.4], [0.17, 0.93, 0.7]]],
  wow: [[[1.05, 0.65, 0.15], [1.22, 1.25, 0.3]], [[1.05, 0.65, 0.15], [1.22, 1.25, 0.3]]],
  point: [REST, [[1.05, 0.62, 0.15], [1.6, 0.88, 0.25]]],
};

const mirror = ([x, y, z]: Vec3): Vec3 => [-x, y, z];

/** The cartoon host. Blinks, talks with the narration, and gestures by `mood`. */
export const Human = ({position = [0, 0, 0], scale = 1, mood = 'idle', turn = 0}: {
  position?: Vec3;
  scale?: number;
  mood?: Mood;
  turn?: number;
}) => {
  const frame = useCurrentFrame();
  const {scene} = useScene();
  const talk = scene.mouth[frame] ?? 0;
  const breathe = Math.sin(frame / 16) * 0.025;
  const blink = frame % 112 > 107 ? 0.12 : 1;
  const wave = mood === 'happy' ? Math.sin(frame / 4) * 0.22 : 0;
  const enter = interpolate(frame, [0, 12], [0.85, 1], {extrapolateRight: 'clamp'});
  const open = talk > 0.12;
  const brow = mood === 'wow' ? 0.09 : 0;
  const smile = useMemo(() => new THREE.TorusGeometry(0.17, 0.028, 8, 24, Math.PI * 0.7), []);

  const [leftArm, rightArm] = ARMS[mood];
  const arm = (side: -1 | 1, [elbow, hand]: Arm) => {
    const flip = (v: Vec3) => (side === 1 ? v : mirror(v));
    const shoulder = flip([0.52, 0.72, 0]);
    const e = flip(elbow);
    const h = flip(side === 1 ? [hand[0] + wave, hand[1], hand[2]] : hand);
    return (
      <group>
        <Limb from={shoulder} to={e} radius={0.17} color={HOODIE} />
        <Limb from={e} to={h} radius={0.14} color={HOODIE} />
        <mesh position={h}>
          <sphereGeometry args={[0.17, 20, 20]} />
          <Toon color={SKIN} />
          <Ink />
        </mesh>
      </group>
    );
  };

  return (
    <group position={position} scale={scale * enter} rotation={[0, turn, 0]}>
      {[-0.27, 0.27].map((x) => (
        <group key={x}>
          <Limb from={[x, -0.05, 0]} to={[x * 1.15, -0.78, 0]} radius={0.2} color={TROUSERS} />
          <mesh position={[x * 1.2, -0.98, 0.1]}>
            <Rounded args={[0.46, 0.24, 0.66]} radius={0.11} />
            <Toon color={colors.ink} />
            <Ink />
          </mesh>
        </group>
      ))}

      <group position={[0, breathe, 0]}>
        {/* Hoodie */}
        <mesh position={[0, 0.42, 0]}>
          <Rounded args={[1.12, 1.08, 0.68]} radius={0.31} />
          <Toon color={HOODIE} />
          <Ink />
        </mesh>
        <mesh position={[0, 0.94, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.27, 0.1, 12, 32]} />
          <Toon color={HOODIE} />
          <Ink width={0.025} />
        </mesh>
        <mesh position={[0, 0.2, 0.345]}>
          <Rounded args={[0.62, 0.3, 0.04]} radius={0.019} />
          <Toon color="#2467C4" />
        </mesh>
        {[-0.1, 0.1].map((x) => (
          <Limb key={x} from={[x, 0.82, 0.39]} to={[x * 1.2, 0.52, 0.4]} radius={0.018} color={colors.ink} />
        ))}
        {arm(-1, leftArm)}
        {arm(1, rightArm)}

        {/* Head */}
        <group position={[0, 1.68, 0]} rotation={[0, 0, mood === 'think' ? 0.1 : Math.sin(frame / 29) * 0.025]}>
          <mesh scale={[1, 1.06, 0.96]}>
            <sphereGeometry args={[0.7, 40, 40]} />
            <Toon color={SKIN} />
            <Ink />
          </mesh>
          {[-0.7, 0.7].map((x) => (
            <mesh key={x} position={[x, -0.04, 0]} scale={[0.6, 1, 0.6]}>
              <sphereGeometry args={[0.15, 20, 20]} />
              <Toon color={SKIN} />
              <Ink />
            </mesh>
          ))}
          {/* Hair: a cap tilted back, plus a swept fringe */}
          <mesh position={[0, 0.06, -0.04]} rotation={[-0.42, 0, 0]} scale={[1.05, 1.1, 1.05]}>
            <sphereGeometry args={[0.71, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.43]} />
            <Toon color={HAIR} />
            <Ink />
          </mesh>
          {[[-0.3, 0.6, 0.45, 0.24], [0.02, 0.68, 0.45, 0.27], [0.32, 0.62, 0.4, 0.22]].map(([x, y, z, r]) => (
            <mesh key={x} position={[x, y, z]} scale={[1.2, 0.72, 0.9]}>
              <sphereGeometry args={[r, 24, 24]} />
              <Toon color={HAIR} />
              <Ink width={0.02} />
            </mesh>
          ))}

          {[-0.25, 0.25].map((x) => (
            <group key={x}>
              <mesh position={[x, 0.04, 0.665]} scale={[1, (mood === 'wow' ? 1.3 : 1) * blink, 0.5]}>
                <sphereGeometry args={[0.075, 20, 20]} />
                <meshBasicMaterial color="#14162B" />
              </mesh>
              <mesh position={[x, 0.04, 0.74]}>
                <torusGeometry args={[0.19, 0.022, 10, 32]} />
                <meshBasicMaterial color="#14162B" />
              </mesh>
              <mesh position={[x, 0.3 + brow, 0.66]} rotation={[0, 0, Math.PI / 2 + (x > 0 ? -0.12 : 0.12)]}>
                <capsuleGeometry args={[0.03, 0.2, 4, 10]} />
                <meshBasicMaterial color={HAIR} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.06, 0.75]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.018, 0.1, 4, 8]} />
            <meshBasicMaterial color="#14162B" />
          </mesh>
          <mesh position={[0, -0.14, 0.69]} scale={[0.9, 1, 0.8]}>
            <sphereGeometry args={[0.085, 20, 20]} />
            <Toon color="#E8A078" />
          </mesh>

          {open ? (
            <mesh position={[0, -0.38, 0.62]} scale={[1.15 - talk * 0.3, 0.3 + talk * 0.75, 0.4]}>
              <sphereGeometry args={[0.13, 24, 24]} />
              <meshBasicMaterial color="#5A1F28" />
            </mesh>
          ) : (
            <mesh geometry={smile} position={[0, -0.24, 0.65]} rotation={[0.2, 0, Math.PI * 1.15]}>
              <meshBasicMaterial color="#5A1F28" />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
};
