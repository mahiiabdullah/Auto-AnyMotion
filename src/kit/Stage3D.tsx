import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import {useLayoutEffect, type ReactNode} from 'react';
import {Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {colors} from './theme';

export type Vec3 = [number, number, number];
export type CameraKey = {frame: number; position: Vec3; target?: Vec3};

const CameraRig = ({keys}: {keys: CameraKey[]}) => {
  const frame = useCurrentFrame();
  const camera = useThree((s) => s.camera);
  const at = (pick: (k: CameraKey) => number) =>
    keys.length === 1
      ? pick(keys[0])
      : interpolate(frame, keys.map((k) => k.frame), keys.map(pick), {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.inOut(Easing.cubic),
        });
  const position: Vec3 = [at((k) => k.position[0]), at((k) => k.position[1]), at((k) => k.position[2])];
  const target: Vec3 = [at((k) => k.target?.[0] ?? 0), at((k) => k.target?.[1] ?? 0), at((k) => k.target?.[2] ?? 0)];
  useLayoutEffect(() => {
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
  });
  return null;
};

const DEFAULT_CAMERA: CameraKey[] = [{frame: 0, position: [0, 1.5, 14]}];

/** Transparent 3D layer with cartoon lighting and a keyframed camera. */
export const Stage3D = ({children, camera = DEFAULT_CAMERA, floor = true, floorY = -3}: {
  children: ReactNode;
  camera?: CameraKey[];
  floor?: boolean;
  floorY?: number;
}) => {
  const {width, height} = useVideoConfig();
  return (
    <ThreeCanvas width={width} height={height} flat camera={{fov: 35, position: camera[0].position}}
      style={{position: 'absolute', inset: 0}}>
      <CameraRig keys={camera} />
      <ambientLight intensity={1.5} />
      <directionalLight position={[4, 8, 6]} intensity={1.9} />
      {floor ? <gridHelper args={[60, 40, colors.floor, colors.floor]} position={[0, floorY, 0]} /> : null}
      {children}
    </ThreeCanvas>
  );
};
