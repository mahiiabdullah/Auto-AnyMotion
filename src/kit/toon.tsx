import {Outlines} from '@react-three/drei';
import {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {colors, fonts} from './theme';

let ramp: THREE.DataTexture | null = null;
const toonRamp = () => {
  if (!ramp) {
    const steps = new Uint8Array([110, 175, 255]);
    ramp = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
};

/** Flat cartoon shading. Put inside a <mesh>. */
export const Toon = ({color, opacity = 1}: {color: string; opacity?: number}) => (
  <meshToonMaterial color={color} gradientMap={toonRamp()} transparent={opacity < 1} opacity={opacity} />
);

/** Dark cartoon outline. Put inside a <mesh>. */
export const Ink = ({width = 0.035}: {width?: number}) => <Outlines screenspace thickness={width} color={colors.outline} />;

/** Geometry for a box with smooth rounded edges. Put inside a <mesh>. */
export const Rounded = ({args, radius}: {args: [number, number, number]; radius: number}) => {
  const [w, h, d] = args;
  const geometry = useMemo(() => new RoundedBoxGeometry(w, h, d, 5, radius), [w, h, d, radius]);
  return <primitive object={geometry} attach="geometry" />;
};

/** Largest label height (as a share of `box`) that keeps `text` inside a block. */
export const fitLabel = (text: string, box: number, max = 0.62) => box * Math.min(max, 0.86 / (text.length * 0.43 + 0.22));

/** Text as a flat plane in 3D (drawn locally, no network fonts). */
export const Label = ({text, position = [0, 0, 0], size = 0.6, color = colors.ink}: {
  text: string;
  position?: [number, number, number];
  size?: number;
  color?: string;
}) => {
  const {texture, aspect} = useMemo(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const font = `800 128px ${fonts.mono}`;
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(text).width) + 40;
    canvas.height = 180;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, canvas.width / 2, 96);
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    result.anisotropy = 8;
    return {texture: result, aspect: canvas.width / canvas.height};
  }, [text, color]);
  return (
    <mesh position={position}>
      <planeGeometry args={[size * aspect, size]} />
      <meshBasicMaterial key={texture.uuid} map={texture} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
};
