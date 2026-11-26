import {interpolate, useCurrentFrame} from 'remotion';
import {useScene} from './scene';
import type {Vec3} from './Stage3D';
import {colors} from './theme';
import {Ink, Rounded, Toon} from './toon';

export type Mood = 'idle' | 'happy' | 'think' | 'wow' | 'point';

// Arm angles [left, right] in radians, 0 = hanging down.
const ARMS: Record<Mood, [number, number]> = {
  idle: [-0.25, 0.25],
  happy: [-0.35, 2.5],
  think: [-0.25, 2.0],
  wow: [-2.3, 2.3],
  point: [-0.25, 1.55],
};

/** "Bit", the channel robot. Bobs, blinks, and talks with the narration. */
export const Mascot = ({position = [0, 0, 0], scale = 1, mood = 'idle', turn = 0}: {
  position?: Vec3;
  scale?: number;
  mood?: Mood;
  turn?: number;
}) => {
  const frame = useCurrentFrame();
  const {scene} = useScene();
  const talk = scene.mouth[frame] ?? 0;
  const bob = Math.sin(frame / 12) * 0.08;
  const blink = frame % 105 > 100 ? 0.12 : 1;
  const wave = mood === 'happy' ? Math.sin(frame / 4) * 0.25 : 0;
  const enter = interpolate(frame, [0, 12], [0.6, 1], {extrapolateRight: 'clamp'});
  const eyeHeight = mood === 'wow' ? 1.35 : mood === 'happy' ? 0.65 : 1;

  const arm = (side: -1 | 1, angle: number) => (
    <group position={[side * 0.72, 0.62, 0]} rotation={[0, 0, angle]}>
      <mesh position={[0, -0.38, 0]}>
        <capsuleGeometry args={[0.14, 0.5, 6, 16]} />
        <Toon color={colors.blue} />
        <Ink />
      </mesh>
      <mesh position={[0, -0.8, 0]}>
        <sphereGeometry args={[0.2, 20, 20]} />
        <Toon color={colors.ink} />
        <Ink />
      </mesh>
    </group>
  );

  return (
    <group position={[position[0], position[1] + bob * scale, position[2]]} scale={scale * enter} rotation={[0, turn, 0]}>
      <mesh position={[0, 0.2, 0]}>
        <Rounded args={[1.25, 1.15, 0.9]} radius={0.35} />
        <Toon color={colors.blue} />
        <Ink />
      </mesh>
      <mesh position={[0, 0.25, 0.49]}>
        <circleGeometry args={[0.2, 32]} />
        <meshBasicMaterial color={colors.yellow} />
      </mesh>
      {arm(-1, ARMS[mood][0])}
      {arm(1, ARMS[mood][1] + wave)}
      {[-0.32, 0.32].map((x) => (
        <mesh key={x} position={[x, -0.55, 0]}>
          <capsuleGeometry args={[0.18, 0.22, 6, 16]} />
          <Toon color={colors.purple} />
          <Ink />
        </mesh>
      ))}
      <group position={[0, 1.55, 0]} rotation={[0, 0, mood === 'think' ? 0.14 : Math.sin(frame / 23) * 0.04]}>
        <mesh>
          <Rounded args={[1.9, 1.35, 1.1]} radius={0.45} />
          <Toon color={colors.ink} />
          <Ink />
        </mesh>
        <mesh position={[0, 0, 0.55]}>
          <Rounded args={[1.5, 0.95, 0.1]} radius={0.045} />
          <meshBasicMaterial color={colors.outline} />
        </mesh>
        {[-0.34, 0.34].map((x) => (
          <mesh key={x} position={[x, 0.12, 0.62]} scale={[1, eyeHeight * blink, 1]}>
            <circleGeometry args={[0.15, 32]} />
            <meshBasicMaterial color={colors.green} />
          </mesh>
        ))}
        <mesh position={[0, -0.24, 0.62]} scale={[1 - talk * 0.35, 0.18 + talk * 0.9, 1]}>
          <circleGeometry args={[0.13, 32]} />
          <meshBasicMaterial color={colors.green} />
        </mesh>
        <mesh position={[0, 0.9, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.45, 12]} />
          <Toon color={colors.dim} />
        </mesh>
        <mesh position={[0, 1.2, 0]} scale={1 + talk * 0.25}>
          <sphereGeometry args={[0.17, 20, 20]} />
          <Toon color={colors.pink} />
          <Ink />
        </mesh>
      </group>
    </group>
  );
};
