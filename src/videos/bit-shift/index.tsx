import {useCurrentFrame} from 'remotion';
import {
  Card, Code, Cube, Label, Mascot, Sfx, Stage3D, Title, colors, useCue, useData, useEase, usePop,
} from '../../kit';
import type {SceneMap} from '../../kit/types';

type Data = {
  steps: {value: number; bits: number[]}[];
  overflow: {input: number; ideal: number; result: number; before: number[]; after: number[]};
};

const SPACING = 1.35;
const x = (i: number) => (i - 3.5) * SPACING;

const Intro = () => {
  const op = usePop('op');
  return (
    <>
      <Stage3D camera={[{frame: 0, position: [0, 1, 12]}, {frame: 150, position: [1.5, 1.5, 14]}]}>
        <Mascot position={[-3.2, -1.7, 0]} scale={1.2} mood="happy" turn={0.3} />
        {[1, 0, 1].map((b, i) => (
          <Cube key={i} position={[1.4 + i * 1.5, -1, 0]} label={String(b)} color={b ? colors.pink : colors.off}
            scale={op} />
        ))}
      </Stage3D>
      <Title cue="title">Bit Shifting</Title>
      <Card cue="op" top={230} accent={colors.yellow}>The left shift: <b>&lt;&lt;</b></Card>
      <Sfx name="pop" cue="op" />
    </>
  );
};

/** Eight bits sliding left. `progress` counts shifts: 0, 1, 2 (fractions are mid-slide). */
const BitRow = ({steps, progress, appear}: {steps: Data['steps']; progress: number; appear: number}) => {
  const done = Math.floor(progress + 1e-6);
  const t = Math.max(0, progress - done);
  const {bits} = steps[done];
  return (
    <group scale={appear}>
      {bits.map((b, i) => {
        const leaving = i === 0 && t > 0;
        return (
          <Cube key={i} label={String(b)} color={b ? colors.pink : colors.off} scale={leaving ? 1 - t : 1}
            position={[x(i) - t * SPACING, Math.sin(Math.PI * t) * 0.5, 0]} />
        );
      })}
      {t > 0 ? (
        <Cube position={[x(8) - t * SPACING, 0, 0]} label="0" color={colors.green} labelColor={colors.outline}
          scale={t} />
      ) : null}
      {bits.map((_, i) => (
        <Label key={i} text={String(2 ** (7 - i))} position={[x(i), -1.2, 0]} size={0.45} color={colors.dim} />
      ))}
    </group>
  );
};

const Shift = () => {
  const {steps} = useData<Data>();
  const appear = usePop('bits');
  const progress = useEase('first', 28) + useEase('second', 28);
  const count = Math.round(progress);
  const first = useCue('first');
  const frame = useCurrentFrame();
  return (
    <>
      <Stage3D camera={[{frame: 0, position: [0, 2.5, 18]}, {frame: first, position: [0, 1.2, 17]}]}>
        <BitRow steps={steps} progress={progress} appear={appear} />
        <Mascot position={[-5.6, -2.7, 1]} scale={0.65} mood={frame < first ? 'point' : 'wow'} turn={0.35} />
      </Stage3D>
      <Title cue="bits" size={150} color={colors.yellow}>{steps[count].value}</Title>
      <Card cue="first" top={270}>{count === 0 ? '5' : `5 << ${count}`}</Card>
      <Sfx name="whoosh" cue="first" />
      <Sfx name="whoosh" cue="second" />
    </>
  );
};

const Rule = () => null; // drawn entirely by Manim (videos/bit-shift/math.py)

const Overflow = () => {
  const {overflow} = useData<Data>();
  const appear = usePop('big');
  const fall = useEase('lost', 30);
  const shifted = fall > 0.99;
  const slide = shifted ? 0 : fall;
  return (
    <>
      <Stage3D floorY={-4.5} camera={[{frame: 0, position: [0, 1, 18]}]}>
        <group position={[0, -1.4, 0]} scale={appear}>
          {(shifted ? overflow.after : overflow.before).map((b, i) => {
            const falling = i === 0 && !shifted;
            const marked = falling && fall > 0;
            return (
              <Cube key={i} label={String(b)} color={marked ? colors.yellow : b ? colors.pink : colors.off}
                labelColor={marked ? colors.outline : undefined}
                position={[x(i) - slide * SPACING, falling ? -slide * slide * 2 : 0, falling ? slide * 2 : 0]} />
            );
          })}
        </group>
        <Mascot position={[6.6, -3, 0]} scale={0.65} mood={fall > 0 ? 'wow' : 'think'} turn={-0.4} />
      </Stage3D>
      <Code cue="code" top={70} left={110} code={`x = ${overflow.input}\ny = (x << 1) & 0xFF   # keep 8 bits\nprint(y)`}
        steps={[{cue: 'big', lines: [1]}, {cue: 'lost', lines: [2, 3]}]} />
      <Card cue="big" top={90} right={110} accent={colors.pink}>
        Expected: {overflow.ideal}<br />
        <span style={{color: colors.yellow, opacity: fall}}>Got: {overflow.result}</span>
      </Card>
      <Sfx name="ding" cue="lost" />
    </>
  );
};

export const scenes: SceneMap = {intro: Intro, shift: Shift, rule: Rule, overflow: Overflow};
