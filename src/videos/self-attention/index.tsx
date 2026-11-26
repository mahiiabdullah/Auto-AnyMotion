import type {ReactNode} from 'react';
import {useCurrentFrame} from 'remotion';
import {
  Card, Cube, Equation, Human, Label, Network, Pop, Rounded, Sentence, Sfx, Stage3D, Tensor, Title, Toon, Ink,
  colors, useCue, useData, useEase, usePop,
  type Beam, type Mood, type Vec3,
} from '../../kit';
import type {SceneMap} from '../../kit/types';

type Data = {
  words: string[];
  query: number[];
  keys: number[][];
  values: number[][];
  weights: number[];
  percent: number[];
  output: number[];
  queries: number[][];
  attention: number[][];
  illustration: number[][];
};

const SENTENCE = ['The', 'cat', 'drank', 'the', 'milk', 'because', 'it', 'was', 'hungry'];
const CAT = 1;
const DRANK = 2;
const MILK = 4;
const IT = 6;
const HUNGRY = 8;

// A level camera, so 1 world unit is about 122 screen pixels at z = 0.
const FLAT = [{frame: 0, position: [0, 0, 14] as Vec3}];
const px = (x: number) => (x - 960) / 122.3;

const Stage = ({children}: {children: ReactNode}) => (
  <Stage3D camera={FLAT} floorY={-3.7}>{children}</Stage3D>
);

/** The host standing on the floor at horizontal world position x. */
const Host = ({x, mood, scale = 0.85}: {x: number; mood: Mood; scale?: number}) => (
  <Human position={[x, -3.35 + 1.1 * scale, 0]} scale={scale} mood={mood} turn={x < 0 ? 0.25 : -0.25} />
);

/** Picks the mood of the latest cue that has passed. */
const useMood = (initial: Mood, steps: [number, Mood][]) => {
  const frame = useCurrentFrame();
  return steps.reduce((mood, [at, next]) => (frame >= at ? next : mood), initial);
};

const Hook = () => {
  const frame = useCurrentFrame();
  const sentence = usePop('sentence', 18);
  const it = useCue('it');
  const cat = useCue('cat');
  const title = useCue('title');
  const link = useEase('cat', 22);
  const mood = useMood('happy', [[40, 'point'], [it, 'think'], [cat, 'point'], [title, 'happy']]);
  const highlight: Record<number, string> = {};
  if (frame >= it) highlight[IT] = colors.yellow;
  if (frame >= cat) highlight[CAT] = colors.pink;
  return (
    <>
      <Stage><Host x={-6.1} mood={mood} /></Stage>
      <Sentence words={SENTENCE} y={430} appear={frame >= useCue('sentence') ? sentence : 0} highlight={highlight}
        beams={[{from: IT, to: CAT, width: 14, color: colors.pink, progress: link}]} />
      <Card cue="it" top={620}>What does <b style={{color: colors.yellow}}>“it”</b> mean?</Card>
      <Title cue="title" top={750} size={112} color={colors.yellow}>Self-Attention</Title>
      <Sfx name="pop" cue="it" />
      <Sfx name="ding" cue="title" />
    </>
  );
};

const COLUMN_X = [-3.6, -0.2, 3.2];

const Vectors = () => {
  const {words, illustration} = useData<Data>();
  const frame = useCurrentFrame();
  const grow = useEase('vector', 45);
  const plain = useCue('plain');
  const what = useCue('what');
  const mood = useMood('point', [[plain, 'think'], [what, 'wow']]);
  const vague = frame >= plain;
  return (
    <>
      <Stage>
        {COLUMN_X.map((x, c) => (
          <group key={x}>
            {illustration[c].map((v, r) => {
              const appear = Math.min(1, Math.max(0, grow * 6 - r - c * 0.5));
              const unknown = vague && c === 2;
              const wobble = unknown ? Math.sin(frame / 5 + r) * 0.07 : 0;
              return appear > 0 ? (
                <Cube key={r} size={0.75} scale={appear} position={[x + wobble, 1.65 - r * 0.84, 0]}
                  label={unknown ? '?' : v.toFixed(1)}
                  color={unknown ? colors.dim : [colors.pink, colors.blue, colors.yellow][c]}
                  labelColor={c === 2 && !unknown ? colors.outline : undefined} />
              ) : null;
            })}
            {grow > 0.95 ? <Label text="⋮" position={[x, -1.65, 0]} size={0.7} color={colors.dim} /> : null}
          </group>
        ))}
        <Host x={6.3} mood={mood} />
      </Stage>
      {words.map((w, c) => (
        <Card key={w} cue={10 + c * 8} top={150} left={960 + COLUMN_X[c] * 122.3 - 90}
          accent={vague && c === 2 ? colors.yellow : colors.blue}>
          <div style={{width: 92, textAlign: 'center'}}>{w}</div>
        </Card>
      ))}
      <Card cue="vector" top={30} left={60} accent={colors.purple}>word → vector</Card>
      <Card cue="plain" top={790} accent={colors.yellow}>
        “I stand for something…”
        {frame >= what ? <b style={{color: colors.pink}}> but what?</b> : null}
      </Card>
      <Sfx name="pop" cue="vector" />
      <Sfx name="pop" cue="what" />
    </>
  );
};

const Idea = () => {
  const frame = useCurrentFrame();
  const look = useEase('look', 30);
  const more = useEase('more', 25);
  const blend = useCue('blend');
  const three = useCue('three');
  const mood = useMood('idle', [[useCue('look'), 'point'], [blend, 'happy'], [three, 'point']]);
  const focus = frame >= three;
  const strength: Record<number, number> = {[CAT]: 22, [MILK]: 7, [IT]: 9};
  const beams: Beam[] = SENTENCE.map((_, to) => ({
    from: IT,
    to,
    progress: look,
    width: 5 + ((strength[to] ?? 3) - 5) * more,
    color: to === CAT ? colors.pink : colors.yellow,
    opacity: focus && !(to in strength) ? 0.08 : 0.85,
  }));
  return (
    <>
      <Stage><Host x={-6.6} mood={mood} scale={0.66} /></Stage>
      <Title cue={8} top={60} size={72}>Every word looks around</Title>
      <Sentence words={SENTENCE} y={540} highlight={{[IT]: colors.yellow}} beams={beams}
        dim={focus ? SENTENCE.map((_, i) => i).filter((i) => !(i in strength)) : []} />
      <Card cue="look" top={700} accent={colors.yellow}>“How relevant are you to me?”</Card>
      <Card cue="more" top={820} accent={colors.pink}>thicker line = takes more information</Card>
      <Sfx name="whoosh" cue="look" />
      <Sfx name="pop" cue="three" />
    </>
  );
};

const ROLES = [
  {cue: 'query', name: 'Query', color: colors.yellow, meaning: 'What am I looking for?', library: 'Your search'},
  {cue: 'key', name: 'Key', color: colors.blue, meaning: 'What can I match on?', library: "A book's label"},
  {cue: 'value', name: 'Value', color: colors.pink, meaning: 'What will I share?', library: 'Its pages'},
] as const;
const ROLE_X = [-4.1, 0, 4.1];

const BOOKS = Array.from({length: 11}, (_, i) => ({
  x: (i - 5) * 0.52,
  height: 1.35 + ((i * 7) % 4) * 0.14,
  color: [colors.purple, colors.green, colors.blue, colors.dim][i % 4],
}));

const Library = ({shelf, pull, open}: {shelf: number; pull: number; open: number}) => (
  <group position={[0, -1.9, 0]} scale={shelf}>
    <mesh position={[0, -0.12, 0]}>
      <Rounded args={[6.4, 0.22, 1]} radius={0.08} />
      <Toon color="#8A5A3B" />
      <Ink />
    </mesh>
    {BOOKS.map((b, i) => {
      const chosen = i === 5;
      if (chosen && open > 0.5) return null;
      return (
        <group key={i} position={[b.x, b.height / 2 + (chosen ? pull * 0.35 : 0), chosen ? pull * 0.9 : 0]}>
          <mesh>
            <Rounded args={[0.44, b.height, 0.75]} radius={0.07} />
            <Toon color={chosen ? colors.yellow : b.color} />
            <Ink />
          </mesh>
          {chosen && pull > 0.5 ? (
            <mesh position={[0, 0.25, 0.39]}>
              <planeGeometry args={[0.32, 0.4]} />
              <meshBasicMaterial color={colors.blue} />
            </mesh>
          ) : null}
        </group>
      );
    })}
    {open > 0.5 ? (
      <group position={[0, 1.15, 1.2]} scale={(open - 0.5) * 2}>
        {[-1, 1].map((side) => (
          <group key={side} rotation={[0, -side * 0.22, 0]}>
            <mesh position={[side * 0.65, 0, 0]}>
              <Rounded args={[1.25, 1.5, 0.12]} radius={0.05} />
              <Toon color={colors.ink} />
              <Ink />
            </mesh>
            {[0.45, 0.2, -0.05, -0.3, -0.55].map((y) => (
              <mesh key={y} position={[side * 0.65, y, 0.08]}>
                <planeGeometry args={[0.9, 0.08]} />
                <meshBasicMaterial color={colors.pink} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    ) : null}
  </group>
);

const Qkv = () => {
  const frame = useCurrentFrame();
  const search = useCue('search');
  const learned = useCue('learned');
  const shelf = usePop(search - 8, 16);
  const pull = useEase('label', 18);
  const open = useEase('inside', 24);
  const signal = useEase(learned + 15, 55);
  const label = useCue('label');
  const inside = useCue('inside');
  const libraryAt = [search, label, inside];
  const mood = useMood('point', [[search, 'think'], [label, 'point'], [inside, 'wow'], [learned, 'happy']]);
  const inLibrary = frame >= search - 8 && frame < learned;
  return (
    <>
      <Stage>
        {ROLES.map((role, i) => (
          <QkvColumn key={role.name} x={ROLE_X[i]} cue={role.cue} color={role.color} hidden={frame >= search - 8} />
        ))}
        {inLibrary ? <Library shelf={shelf} pull={pull} open={open} /> : null}
        {frame >= learned ? (
          <Network position={[0, -0.55, 0]} layers={[3, 4, 3]} gapX={2.4} gapY={0.8} signal={signal} />
        ) : null}
        <Host x={6.45} mood={mood} scale={0.75} />
      </Stage>
      {ROLES.map((role, i) => (
        <Card key={role.name} cue={role.cue} top={90} left={960 + ROLE_X[i] * 122.3 - 235} accent={role.color}>
          <div style={{width: 380, textAlign: 'center', minHeight: 170}}>
            <div style={{font: '900 60px Nunito, sans-serif', color: role.color}}>{role.name}</div>
            <div style={{fontSize: 33}}>{role.meaning}</div>
            <div style={{fontSize: 33, color: colors.green, marginTop: 10,
              opacity: frame >= libraryAt[i] ? 1 : 0}}>📚 {role.library}</div>
          </div>
        </Card>
      ))}
      <Card cue="learned" top={800} accent={colors.green}>All three are learned during training</Card>
      <Sfx name="pop" cue="query" />
      <Sfx name="pop" cue="key" />
      <Sfx name="pop" cue="value" />
      <Sfx name="whoosh" cue={search - 8} />
    </>
  );
};

const QkvColumn = ({x, cue, color, hidden}: {x: number; cue: string; color: string; hidden: boolean}) => {
  const appear = usePop(cue);
  return hidden ? null : (
    <group position={[x, -0.9, 0]} scale={appear}>
      <Cube position={[0, 0.55, 0]} color={color} size={0.95} />
      <Cube position={[0, -0.55, 0]} color={color} size={0.95} />
    </group>
  );
};

// Drawn by Manim (videos/self-attention/math.py); the host reacts in front of it.
const Score = () => {
  const mood = useMood('idle', [[useCue('query'), 'point'], [useCue('dot'), 'think'], [useCue('better'), 'happy']]);
  const left = useCue('better');
  return (
    <>
      <Stage3D camera={FLAT} floor={false}><Host x={6.5} mood={mood} scale={0.75} /></Stage3D>
      <Sfx name="pop" cue="cat" />
      <Sfx name="pop" cue="milk" />
      <Sfx name="pop" cue="it" />
      <Sfx name="ding" cue={left} />
    </>
  );
};

const Softmax = () => {
  const mood = useMood('idle', [[useCue('scale'), 'point'], [useCue('softmax'), 'think'], [useCue('cat'), 'wow'],
    [useCue('milk'), 'point']]);
  return (
    <>
      <Stage3D camera={FLAT} floor={false}><Host x={6.5} mood={mood} scale={0.75} /></Stage3D>
      <Sfx name="pop" cue="cat" />
      <Sfx name="pop" cue="milk" />
      <Sfx name="pop" cue="it" />
    </>
  );
};

const ROW_Y = [1.45, 0.2, -1.05];

const Mix = () => {
  const {words, values, percent, output} = useData<Data>();
  const frame = useCurrentFrame();
  const weights = useEase('values', 20);
  const flow = useEase('add', 30);
  const animal = useCue('animal');
  const drink = useCue('drink');
  const carries = useCue('carries');
  const rows = useEase(20, 30);
  const mood = useMood('point', [[useCue('values'), 'think'], [animal, 'wow'], [carries, 'happy']]);
  return (
    <>
      <Stage>
        {ROW_Y.map((y, r) => {
          const appear = Math.min(1, Math.max(0, rows * 3 - r));
          return (
            <group key={y}>
              {values[r].map((v, c) => (
                <Cube key={c} size={1} scale={appear} position={[-1.5 + c * 1.4, y, 0]} label={v.toFixed(1)}
                  color={c === 0 ? colors.pink : colors.blue} />
              ))}
              {/* a copy of each value travels into the result */}
              {flow > 0 && flow < 1 ? [0, 1].map((c) => {
                const from = -1.5 + c * 1.4;
                const to = 3.0 + c * 1.6;
                return (
                  <Cube key={`m${c}`} size={0.5} position={[from + (to - from) * flow, y + (0.2 - y) * flow, 1]}
                    color={c === 0 ? colors.pink : colors.blue} />
                );
              }) : null}
            </group>
          );
        })}
        {flow >= 0.99 ? output.map((v, c) => {
          const shown = frame >= (c === 0 ? animal : drink);
          return (
            <Cube key={c} size={1.25} position={[3.0 + c * 1.6, 0.2, 0]} label={shown ? v.toFixed(2) : '?'}
              color={shown ? colors.green : colors.off} labelColor={shown ? colors.outline : undefined} />
          );
        }) : null}
        <Host x={-6.95} mood={mood} scale={0.66} />
      </Stage>
      {['animal', 'drink'].map((name, c) => (
        <Card key={name} cue={12} top={175} left={960 + (-1.5 + c * 1.4) * 122.3 - 82}
          accent={c === 0 ? colors.pink : colors.blue}>
          <div style={{width: 84, textAlign: 'center', fontSize: 27}}>{name}</div>
        </Card>
      ))}
      {words.map((w, r) => (
        <div key={w}>
          <Card cue={20 + r * 8} top={540 - ROW_Y[r] * 122.3 - 52} left={235}>
            <div style={{width: 100, textAlign: 'center'}}>{w}</div>
          </Card>
          {weights > 0 ? (
            <Card cue="values" top={540 - ROW_Y[r] * 122.3 - 52} left={465} accent={colors.yellow}>
              <div style={{width: 135, textAlign: 'center', whiteSpace: 'nowrap', color: colors.yellow}}>{percent[r]}% ×</div>
            </Card>
          ) : null}
        </div>
      ))}
      <Card cue="add" top={210} left={1260} accent={colors.green}>new vector for “it”</Card>
      <Card cue="animal" top={620} left={1243}>
        <div style={{width: 85, textAlign: 'center', fontSize: 30}}>animal</div>
      </Card>
      <Card cue="drink" top={620} left={1439}>
        <div style={{width: 85, textAlign: 'center', fontSize: 30}}>drink</div>
      </Card>
      <Title cue="carries" top={770} size={72} color={colors.green}>“it” now means mostly: the cat</Title>
      <Sfx name="whoosh" cue="add" />
      <Sfx name="ding" cue="carries" />
    </>
  );
};

const Formula = () => {
  const {queries, keys, values, attention} = useData<Data>();
  const frame = useCurrentFrame();
  const qk = useCue('qk');
  const root = useCue('root');
  const soft = useCue('soft');
  const v = useCue('v');
  const all = useCue('all');
  const stage = [qk, root, soft, v, all].filter((at) => frame >= at).length;
  const paint = (on: boolean, tex: string) => `{\\color{${on ? colors.yellow : colors.ink}} ${tex}}`;
  const everything = stage === 5 || stage === 0;
  const tex = [
    '\\mathrm{Attention}(Q,K,V) = ',
    paint(stage === 3, '\\mathrm{softmax}'),
    '\\!\\left(\\frac{',
    paint(stage === 1, 'QK^{\\top}'),
    '}{',
    paint(stage === 2, '\\sqrt{d_k}'),
    '}\\right)',
    paint(stage === 4, 'V'),
  ].join('');
  const qIn = useEase(qk, 25);
  const vIn = useEase(v, 20);
  const wIn = useEase(all, 35);
  const sOut = useEase(soft, 20);
  const mood = useMood('point', [[qk, 'idle'], [soft, 'think'], [all, 'wow']]);
  const half = (x: number) => x / 2;
  const whole = (x: number) => String(Math.round(x * 2));
  return (
    <>
      <Stage>
        {qIn > 0 ? <Tensor position={[-4, -0.55, 0]} cell={0.85} progress={qIn} values={queries.map((r) => r.map(half))}
          format={whole} /> : null}
        {qIn > 0 ? <Tensor position={[-1.55, -0.55, 0]} cell={0.85} progress={qIn} values={keys.map((r) => r.map(half))}
          format={whole} /> : null}
        {vIn > 0 ? <Tensor position={[0.9, -0.55, 0]} cell={0.85} progress={vIn} values={values}
          format={(x) => x.toFixed(1)} /> : null}
        {wIn > 0 ? <Tensor position={[4.6, -0.55, 0]} cell={0.92} progress={wIn} values={attention} /> : null}
        {wIn > 0 ? ['cat', 'milk', 'it'].map((w, r) => (
          <Label key={w} text={w} position={[2.5, -0.55 + (1 - r) * 0.99, 0]} size={0.38} color={colors.dim} />
        )) : null}
        <Host x={-6.7} mood={mood} scale={0.72} />
      </Stage>
      <Equation cue="formula" top={90} size={everything ? 60 : 62} tex={tex} />
      {[['Q', -4, qk], ['K', -1.55, qk], ['V', 0.9, v], ['all weights', 4.6, all]].map(([name, x, at]) => (
        <Card key={name as string} cue={at as number} top={806} left={960 + (x as number) * 122.3 - 150}>
          <div style={{width: name === 'all weights' ? 212 : 80, marginInline: name === 'all weights' ? 0 : 41, whiteSpace: 'nowrap', textAlign: 'center', fontSize: 30}}>{name}</div>
        </Card>
      ))}
      {sOut > 0 && frame < v ? <Card cue="soft" top={340} left={1290} accent={colors.green}>scores → weights</Card> : null}
      <Card cue="all" top={297} left={1330} accent={colors.green}>every word, at once</Card>
      <Sfx name="pop" cue="qk" />
      <Sfx name="pop" cue="v" />
      <Sfx name="ding" cue="all" />
    </>
  );
};

const Heads = () => {
  const many = useCue('many');
  const grammar = useEase('grammar', 22);
  const refer = useEase('refer', 22);
  const later = useCue('refer') + 55;
  const third = useEase(later, 30);
  const itself = useCue('itself');
  const mood = useMood('idle', [[many, 'point'], [useCue('refer'), 'happy'], [itself, 'think']]);
  const beams: Beam[] = [
    {from: HUNGRY, to: CAT, width: 7, color: colors.green, progress: third, opacity: 0.55},
    {from: DRANK, to: CAT, width: 12, color: colors.blue, progress: grammar},
    {from: DRANK, to: MILK, width: 12, color: colors.blue, progress: grammar},
    {from: IT, to: CAT, width: 14, color: colors.pink, progress: refer},
  ];
  const heads = [
    {name: 'Head 1', note: 'grammar?', at: 'grammar', color: colors.blue},
    {name: 'Head 2', note: 'what “it” refers to?', at: 'refer', color: colors.pink},
    {name: 'Head 3', note: 'something else', at: later, color: colors.green},
  ];
  return (
    <>
      <Stage><Host x={-6.7} mood={mood} scale={0.66} /></Stage>
      <Title cue="many" top={22} size={72}>Multiple attention heads</Title>
      {heads.map((head, i) => (
        <Card key={head.name} cue={head.at} top={715} left={330 + i * 470}
          accent={head.color}>
          <div style={{width: 340, textAlign: 'center'}}>
            <b style={{color: head.color}}>{head.name}</b>
            <div style={{fontSize: 30}}>{head.note}</div>
          </div>
        </Card>
      ))}
      <Sentence words={SENTENCE} y={580} beams={beams} />
      <Card cue="itself" top={134} accent={colors.yellow}>
        <span style={{fontSize: 32}}>An illustration: real heads learn their own roles</span>
      </Card>
      <Sfx name="whoosh" cue="grammar" />
      <Sfx name="whoosh" cue="refer" />
    </>
  );
};

const POINTS = [
  {cue: 'one', color: colors.yellow, text: '1.  Queries + keys decide who matters'},
  {cue: 'two', color: colors.blue, text: '2.  Softmax turns scores into weights'},
  {cue: 'three', color: colors.pink, text: '3.  Values carry the information'},
];

const Recap = () => {
  const ai = useCue('ai');
  const signal = useEase('ai', 50);
  const mood = useMood('point', [[ai, 'happy']]);
  const frame = useCurrentFrame();
  return (
    <>
      <Stage>
        {frame >= ai ? (
          <group position={[-2.4, -2.05, 0]} scale={0.62}>
            <Network layers={[3, 4, 4, 3]} gapX={2.6} gapY={0.9} signal={signal} />
          </group>
        ) : null}
        <Host x={4.9} mood={mood} scale={1.15} />
      </Stage>
      <Title cue={5} top={45} size={76}>Recap</Title>
      {POINTS.map((point, i) => (
        <Card key={point.cue} cue={point.cue} top={190 + i * 135} left={180} accent={point.color}>
          <div style={{width: 880}}>{point.text}</div>
        </Card>
      ))}
      <Pop cue="ai" top={580} left={px(0) + 330} style={{font: '900 48px Nunito, sans-serif', color: colors.green}}>
        Stacked layers → language models
      </Pop>
      <Sfx name="pop" cue="one" />
      <Sfx name="pop" cue="two" />
      <Sfx name="pop" cue="three" />
      <Sfx name="ding" cue="ai" />
    </>
  );
};

export const scenes: SceneMap = {
  hook: Hook,
  vectors: Vectors,
  idea: Idea,
  qkv: Qkv,
  score: Score,
  softmax: Softmax,
  mix: Mix,
  formula: Formula,
  heads: Heads,
  recap: Recap,
};
