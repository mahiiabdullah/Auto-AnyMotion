import {Line} from '@react-three/drei';
import {interpolateColors} from 'remotion';
import type {Vec3} from './Stage3D';
import {colors} from './theme';
import {Ink, Label, Rounded, Toon, fitLabel} from './toon';

/** One bit or memory cell. */
export const Cube = ({position = [0, 0, 0], label, color = colors.off, size = 1.1, scale = 1, labelColor}: {
  position?: Vec3;
  label?: string;
  color?: string;
  size?: number;
  scale?: number;
  labelColor?: string;
}) => (
  <group position={position} scale={scale}>
    <mesh>
      <Rounded args={[size, size, size]} radius={size * 0.14} />
      <Toon color={color} />
      <Ink />
    </mesh>
    {label !== undefined ? (
      <Label text={label} position={[0, 0, size / 2 + 0.02]} size={fitLabel(label, size)} color={labelColor ?? colors.ink} />
    ) : null}
  </group>
);

/** A matrix of values (0..1 sets color and depth). `progress` reveals cells one by one. */
export const Tensor = ({values, position = [0, 0, 0], cell = 0.9, progress = 1, format = (v: number) => v.toFixed(2), labels}: {
  values: number[][];
  /** Text per cell, when it should differ from `format(value)`. */
  labels?: string[][];
  position?: Vec3;
  cell?: number;
  progress?: number;
  format?: (v: number) => string;
}) => {
  const rows = values.length;
  const cols = values[0].length;
  return (
    <group position={position}>
      {values.flatMap((row, r) =>
        row.map((v, c) => {
          const appear = Math.min(1, Math.max(0, progress * rows * cols - (r * cols + c)));
          const depth = cell * (0.25 + v * 0.7);
          return appear > 0 ? (
            <group key={`${r}-${c}`} scale={appear}
              position={[(c - (cols - 1) / 2) * cell * 1.08, ((rows - 1) / 2 - r) * cell * 1.08, 0]}>
              <mesh>
                <Rounded args={[cell, cell, depth]} radius={cell * 0.08} />
                <Toon color={interpolateColors(v, [0, 0.5, 1], [colors.off, colors.purple, colors.pink])} />
                <Ink width={0.025} />
              </mesh>
              <Label text={labels?.[r]?.[c] ?? format(v)} position={[0, 0, depth / 2 + 0.02]}
                size={fitLabel(labels?.[r]?.[c] ?? format(v), cell, 0.55)} />
            </group>
          ) : null;
        }),
      )}
    </group>
  );
};

/** Fully connected network. `signal` (0..1) sends a pulse from input to output. */
export const Network = ({layers, position = [0, 0, 0], gapX = 3, gapY = 1.1, signal = 0}: {
  layers: number[];
  position?: Vec3;
  gapX?: number;
  gapY?: number;
  signal?: number;
}) => {
  const point = (l: number, i: number): Vec3 => [
    (l - (layers.length - 1) / 2) * gapX,
    ((layers[l] - 1) / 2 - i) * gapY,
    0,
  ];
  const front = signal * (layers.length - 1);
  return (
    <group position={position}>
      {layers.slice(0, -1).flatMap((n, l) =>
        Array.from({length: n}, (_, i) =>
          Array.from({length: layers[l + 1]}, (_, j) => {
            const a = point(l, i);
            const b = point(l + 1, j);
            const t = front - l;
            return (
              <group key={`${l}-${i}-${j}`}>
                <Line points={[a, b]} color={colors.dim} lineWidth={1.5} transparent opacity={0.45} />
                {t > 0 && t < 1 ? (
                  <mesh position={[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0]}>
                    <sphereGeometry args={[0.08, 12, 12]} />
                    <meshBasicMaterial color={colors.yellow} />
                  </mesh>
                ) : null}
              </group>
            );
          }),
        ),
      )}
      {layers.flatMap((n, l) =>
        Array.from({length: n}, (_, i) => (
          <mesh key={`${l}-${i}`} position={point(l, i)}>
            <sphereGeometry args={[0.34, 24, 24]} />
            <Toon color={signal > 0 && front >= l ? colors.yellow : colors.blue} />
            <Ink />
          </mesh>
        )),
      )}
    </group>
  );
};
