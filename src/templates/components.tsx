// The look of each scene template. Props arrive normalized (see specs.ts).
import katex from 'katex';
import type {CSSProperties, FC, ReactNode} from 'react';
import {Easing, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {Cube, Network, Tensor} from '../kit/blocks';
import {Code, Sfx} from '../kit/overlay';
import {useArea, useEase, usePop, useProps, useScene, useSteps} from '../kit/scene';
import {Stage3D, type CameraKey, type Vec3} from '../kit/Stage3D';
import {ACCENTS, colors, fonts} from '../kit/theme';
import {Label} from '../kit/toon';
import {Sentence} from '../kit/words';
import {bitResult, fmt, matrixResult, softmax, toBits, BINARY_OPS, type BitOp, type Matrix, type MatrixOp} from './math';
import {parseLines} from './specs';

/** A level camera: 1 world unit = 122.3 px at depth 0. */
export const FLAT: CameraKey[] = [{frame: 0, position: [0, 0, 14]}];
const PX = 122.3;
export const toWorldX = (px: number) => (px - 960) / PX;
export const toWorldY = (px: number) => (540 - px) / PX;

const panel = (accent: string, extra: CSSProperties = {}): CSSProperties => ({
  background: colors.panel, border: `4px solid ${accent}`, borderRadius: 24, boxShadow: `0 10px 0 ${colors.outline}`,
  color: colors.ink, boxSizing: 'border-box', ...extra,
});

/** Font size that fits `text` in `width` px within `lines` lines. */
const fit = (text: string, width: number, max: number, lines = 1, k = 0.55) =>
  Math.round(Math.max(22, Math.min(max, (width * lines) / Math.max(1, text.length * k))));

/** Pops in at frame `at`. In normal layout flow (not absolute). */
const Reveal = ({at, children, style}: {at: number; children: ReactNode; style?: CSSProperties}) => {
  const t = usePop(at);
  return (
    <div data-box style={{opacity: Math.min(1, Math.max(0, t * 1.5)), transform: `translateY(${(1 - t) * 30}px) scale(${0.86 + 0.14 * t})`,
      ...style}}>
      {children}
    </div>
  );
};

/** A column inside the free area of the screen. */
const Column = ({top = 0, bottom = 150, gap = 24, justify = 'center', children}: {
  top?: number; bottom?: number; gap?: number; justify?: CSSProperties['justifyContent']; children: ReactNode;
}) => {
  const area = useArea();
  return (
    <div style={{position: 'absolute', left: area.left, width: area.width, top, bottom, display: 'flex',
      flexDirection: 'column', alignItems: 'center', justifyContent: justify, gap}}>
      {children}
    </div>
  );
};

const Heading = ({text, at = 3}: {text: string; at?: number}) => {
  const area = useArea();
  if (!text) return null;
  return (
    <div style={{position: 'absolute', left: area.left, width: area.width, top: 46, display: 'flex', justifyContent: 'center'}}>
      <Reveal at={at}>
        <div style={{font: `900 ${fit(text, area.width - 60, 70)}px ${fonts.body}`, color: colors.ink, textAlign: 'center',
          textShadow: `0 5px 0 ${colors.outline}`, lineHeight: 1.1}}>
          {text}
        </div>
      </Reveal>
    </div>
  );
};

const Badge = ({n, color}: {n: number | string; color: string}) => (
  <span style={{flex: 'none', width: 58, height: 58, borderRadius: '50%', background: color, color: colors.outline,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', font: `900 32px ${fonts.body}`}}>
    {n}
  </span>
);

const nonEmpty = (items: string[]) => items.filter((s) => s.trim());

// ---------- Basics ----------

const Floaters = () => {
  const frame = useCurrentFrame();
  const area = useArea();
  const cx = toWorldX(area.cx);
  const spots: [number, number, number, string][] = [
    [-5.2, 2.6, 0.7, colors.pink], [4.8, 2.9, 0.55, colors.yellow], [5.4, -1.9, 0.8, colors.blue],
    [-4.6, -2.2, 0.5, colors.green], [0.6, 3.3, 0.4, colors.purple],
  ];
  return (
    <Stage3D camera={FLAT} floor={false}>
      {spots.map(([x, y, s, c], i) => {
        const appear = interpolate(frame, [4 + i * 4, 22 + i * 4], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        return (
          <group key={i} rotation={[frame / (70 + i * 9), frame / (55 + i * 7), 0]}
            position={[cx + x * (area.width / 1760), y + Math.sin(frame / 20 + i) * 0.15, -2]}>
            <Cube size={s} scale={appear} color={c} />
          </group>
        );
      })}
    </Stage3D>
  );
};

const TitleT = () => {
  const p = useProps<{title: string; subtitle: string}>();
  const area = useArea();
  const [sub] = useSteps();
  return (
    <>
      <Floaters />
      <Column gap={34}>
        <Reveal at={2}>
          <div style={{font: `900 ${fit(p.title, area.width - 120, 132, 2, 0.6)}px ${fonts.body}`, color: colors.ink,
            textAlign: 'center', lineHeight: 1.05, textShadow: `0 8px 0 ${colors.outline}`, maxWidth: area.width - 80}}>
            {p.title}
          </div>
        </Reveal>
        {p.subtitle ? (
          <Reveal at={sub}>
            <div style={panel(colors.yellow, {padding: '18px 40px', font: `700 ${fit(p.subtitle, area.width - 200, 50)}px ${fonts.body}`})}>
              {p.subtitle}
            </div>
          </Reveal>
        ) : null}
      </Column>
    </>
  );
};

const TalkT = () => {
  const p = useProps<{text: string; note: string}>();
  const area = useArea();
  const [message, note] = useSteps();
  const width = Math.min(area.width - 60, 1050);
  return (
    <Column gap={30}>
      <Reveal at={message}>
        <div style={{position: 'relative'}}>
          <div style={{position: 'absolute', left: -22, top: '50%', width: 44, height: 44, marginTop: -22,
            background: colors.panel, borderLeft: `4px solid ${colors.yellow}`, borderBottom: `4px solid ${colors.yellow}`,
            transform: 'rotate(45deg)'}} />
          <div style={panel(colors.yellow, {width, padding: '40px 54px', textAlign: 'center', lineHeight: 1.25,
            font: `800 ${fit(p.text, width - 110, 64, 3, 0.52)}px ${fonts.body}`})}>
            {p.text}
          </div>
        </div>
      </Reveal>
      {p.note && note !== undefined ? (
        <Reveal at={note}>
          <div style={{font: `700 36px ${fonts.body}`, color: colors.dim, textAlign: 'center', maxWidth: width}}>{p.note}</div>
        </Reveal>
      ) : null}
    </Column>
  );
};

/** Numbered cards, one per step. Earlier cards dim a little when a new one arrives. */
const ItemList = ({items, steps, top = 170, numbered = true}: {items: string[]; steps: number[]; top?: number; numbered?: boolean}) => {
  const frame = useCurrentFrame();
  const area = useArea();
  const accents = ACCENTS();
  const n = items.length;
  const font = n > 4 ? 40 : n > 3 ? 46 : 52;
  const width = Math.min(area.width - 80, 1200);
  const latest = steps.filter((s) => frame >= s).length - 1;
  return (
    <Column top={top} gap={n > 4 ? 18 : 30}>
      {items.map((item, i) => (
        <Reveal key={i} at={steps[i] ?? 0} style={{width}}>
          <div style={panel(accents[i % accents.length], {display: 'flex', alignItems: 'center', gap: 26, padding: n > 4 ? '14px 28px' : '22px 32px',
            font: `700 ${fit(item, width - 140, font, 2, 0.5)}px ${fonts.body}`, lineHeight: 1.2,
            opacity: i < latest ? 0.72 : 1})}>
            {numbered ? <Badge n={i + 1} color={accents[i % accents.length]} /> : null}
            <span>{item}</span>
          </div>
        </Reveal>
      ))}
    </Column>
  );
};

const BulletsT = () => {
  const p = useProps<{title: string; items: string[]}>();
  const steps = useSteps();
  return (
    <>
      <Heading text={p.title} />
      <ItemList items={nonEmpty(p.items)} steps={steps} />
    </>
  );
};

const FlowT = () => {
  const p = useProps<{title: string; items: string[]}>();
  const steps = useSteps();
  const area = useArea();
  const items = nonEmpty(p.items);
  const accents = ACCENTS();
  const arrow = 74;
  const w = Math.min(390, (area.width - 60 - (items.length - 1) * arrow) / Math.max(1, items.length));
  return (
    <>
      <Heading text={p.title} />
      <Column top={150}>
        <div style={{display: 'flex', alignItems: 'center'}}>
          {items.map((item, i) => (
            <div key={i} style={{display: 'flex', alignItems: 'center'}}>
              {i > 0 ? (
                <Reveal at={steps[i] ?? 0}>
                  <svg width={arrow} height={60} viewBox="0 0 74 60">
                    <path d="M8 30 H54 M40 14 L58 30 L40 46" stroke={colors.dim} strokeWidth={8} fill="none"
                      strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Reveal>
              ) : null}
              <Reveal at={steps[i] ?? 0}>
                <div style={panel(accents[i % accents.length], {width: w, minHeight: 300, padding: '30px 20px', display: 'flex',
                  flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, textAlign: 'center',
                  font: `800 ${fit(item, w - 40, 48, 3, 0.55)}px ${fonts.body}`, lineHeight: 1.15})}>
                  <Badge n={i + 1} color={accents[i % accents.length]} />
                  {item}
                </div>
              </Reveal>
            </div>
          ))}
        </div>
      </Column>
    </>
  );
};

const CompareT = () => {
  const p = useProps<{title: string; leftTitle: string; leftItems: string[]; rightTitle: string; rightItems: string[]}>();
  const [left, right] = useSteps();
  const area = useArea();
  const w = (area.width - 190) / 2;
  const side = (title: string, items: string[], accent: string, at: number) => (
    <Reveal at={at}>
      <div style={panel(accent, {width: w, minHeight: 560, padding: '36px 40px'})}>
        <div style={{font: `900 ${fit(title, w - 70, 68)}px ${fonts.body}`, color: accent, textAlign: 'center', marginBottom: 26}}>
          {title}
        </div>
        {nonEmpty(items).map((item, i) => (
          <div key={i} style={{display: 'flex', gap: 18, font: `700 ${fit(item, w - 110, 46, 2, 0.5)}px ${fonts.body}`,
            margin: '20px 0', lineHeight: 1.2}}>
            <span style={{color: accent}}>●</span>
            <span>{item}</span>
          </div>
        ))}
      </div>
    </Reveal>
  );
  return (
    <>
      <Heading text={p.title} />
      <Column top={150}>
        <div style={{display: 'flex', alignItems: 'center', gap: 22}}>
          {side(p.leftTitle, p.leftItems, colors.blue, left)}
          <Reveal at={right}>
            <div style={{width: 102, height: 102, borderRadius: '50%', background: colors.yellow, color: colors.outline,
              display: 'flex', alignItems: 'center', justifyContent: 'center', font: `900 40px ${fonts.body}`,
              boxShadow: `0 8px 0 ${colors.outline}`}}>VS</div>
          </Reveal>
          {side(p.rightTitle, p.rightItems, colors.pink, right)}
        </div>
      </Column>
    </>
  );
};

const ImageT = () => {
  const p = useProps<{src: string; caption: string}>();
  const [caption] = useSteps();
  const area = useArea();
  const frame = useCurrentFrame();
  const {scene} = useScene();
  const zoom = 1 + 0.06 * (frame / Math.max(1, scene.durationInFrames));
  return (
    <Column gap={30}>
      <Reveal at={2}>
        <div style={panel(colors.blue, {padding: 14, overflow: 'hidden', maxWidth: area.width - 100})}>
          {p.src ? (
            <div style={{overflow: 'hidden', borderRadius: 14}}>
              <Img src={staticFile(p.src)} style={{display: 'block', maxWidth: area.width - 140, maxHeight: p.caption ? 600 : 720,
                objectFit: 'contain', transform: `scale(${zoom})`}} />
            </div>
          ) : (
            <div style={{width: 900, height: 500, display: 'flex', alignItems: 'center', justifyContent: 'center',
              font: `700 40px ${fonts.body}`, color: colors.dim}}>Choose an image in the scene settings</div>
          )}
        </div>
      </Reveal>
      {p.caption && caption !== undefined ? (
        <Reveal at={caption}>
          <div style={panel(colors.yellow, {padding: '14px 34px', font: `700 ${fit(p.caption, area.width - 200, 42)}px ${fonts.body}`})}>
            {p.caption}
          </div>
        </Reveal>
      ) : null}
    </Column>
  );
};

const OutroT = () => {
  const p = useProps<{title: string; items: string[]; thanks: string}>();
  const steps = useSteps();
  const area = useArea();
  const items = nonEmpty(p.items);
  const thanks = steps[steps.length - 1];
  return (
    <>
      <Heading text={p.title} />
      <ItemList items={items} steps={steps} top={150} />
      {p.thanks ? (
        <div style={{position: 'absolute', left: area.left, width: area.width, top: 800, display: 'flex', justifyContent: 'center'}}>
          <Reveal at={thanks}>
            <div style={{font: `900 ${fit(p.thanks, area.width - 100, 76)}px ${fonts.body}`, color: colors.yellow,
              textShadow: `0 6px 0 ${colors.outline}`}}>{p.thanks}</div>
          </Reveal>
        </div>
      ) : null}
      {thanks !== undefined ? <Sfx name="ding" cue={thanks} volume={0.2} /> : null}
    </>
  );
};

// ---------- Code & Math ----------

const CodeT = () => {
  const p = useProps<{title: string; lang: 'python'; code: string; highlights: string[]}>();
  const steps = useSteps();
  const area = useArea();
  const lines = p.code.split('\n');
  const longest = Math.max(10, ...lines.map((l) => l.replace(/\t/g, '    ').length));
  const top = p.title ? 170 : 90;
  const size = Math.round(Math.max(20, Math.min(54, (area.width - 140) / (longest * 0.62), (900 - top) / (lines.length * 1.55))));
  return (
    <>
      <Heading text={p.title} />
      <Code code={p.code || ' '} lang={p.lang} size={size} cue={4} top={top} left={area.left} right={1920 - area.right}
        steps={nonEmpty(p.highlights).map((h, i) => ({at: steps[i] ?? 0, lines: parseLines(h)}))} />
    </>
  );
};

const Tex = ({tex, size}: {tex: string; size: number}) => {
  let html: string;
  try {
    html = katex.renderToString(tex || '\\;', {throwOnError: true});
  } catch (error) {
    return <span style={{color: colors.pink, font: `700 28px ${fonts.mono}`}}>LaTeX error: {(error as Error).message.slice(0, 80)}</span>;
  }
  return <span style={{fontSize: size}} dangerouslySetInnerHTML={{__html: html}} />;
};

const EquationT = () => {
  const p = useProps<{title: string; lines: {tex: string; note: string}[]}>();
  const steps = useSteps();
  const area = useArea();
  const rows = p.lines.filter((l) => l.tex.trim());
  const size = rows.length > 3 ? 50 : rows.length > 2 ? 58 : 68;
  const accents = ACCENTS();
  return (
    <>
      <Heading text={p.title} />
      <Column top={150} gap={36}>
        {rows.map((row, i) => (
          <Reveal key={i} at={steps[i] ?? 0}>
            <div style={{display: 'flex', alignItems: 'center', gap: 30, maxWidth: area.width - 60}}>
              <div style={panel(accents[(i + 2) % accents.length], {padding: '18px 40px', whiteSpace: 'nowrap'})}>
                <Tex tex={row.tex} size={size} />
              </div>
              {row.note ? <div style={{font: `700 40px ${fonts.body}`, color: colors.dim, maxWidth: 460}}>{row.note}</div> : null}
            </div>
          </Reveal>
        ))}
      </Column>
    </>
  );
};

const ChartT = () => {
  const p = useProps<{title: string; unit: string; bars: {label: string; value: number}[]; highlightMax: boolean}>();
  const [grow, mark] = useSteps();
  const area = useArea();
  const frame = useCurrentFrame();
  const g = useEase(grow ?? 0, 32);
  const bars = p.bars.filter((b) => b.label.trim() || b.value);
  const max = Math.max(1e-9, ...bars.map((b) => Math.abs(b.value)));
  const best = bars.reduce((bi, b, i) => (b.value > bars[bi].value ? i : bi), 0);
  const marked = p.highlightMax && mark !== undefined && frame >= mark;
  const w = Math.min(150, (area.width - 220) / Math.max(1, bars.length) - 34);
  const pulse = marked ? 1 + 0.06 * Math.max(0, 1 - (frame - mark) / 12) : 1;
  return (
    <>
      <Heading text={p.title} />
      <Column top={150}>
        <Reveal at={2}>
          <div style={panel(colors.blue, {padding: '36px 50px 24px'})}>
            <div style={{display: 'flex', alignItems: 'flex-end', gap: 34, height: 470, borderBottom: `4px solid ${colors.dim}`}}>
              {bars.map((bar, i) => {
                const on = marked && i === best;
                return (
                  <div key={i} style={{width: w, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
                    transform: on ? `scale(${pulse})` : undefined, transformOrigin: 'bottom'}}>
                    <div style={{font: `800 ${on ? 38 : 32}px ${fonts.body}`, color: on ? colors.yellow : colors.ink, whiteSpace: 'nowrap'}}>
                      {fmt(Math.round(bar.value * g * 100) / 100)}{p.unit ? ` ${p.unit}` : ''}
                    </div>
                    <div style={{width: '100%', height: Math.max(4, (Math.abs(bar.value) / max) * 380 * g), borderRadius: '14px 14px 4px 4px',
                      background: on ? colors.yellow : ACCENTS()[i % 5], boxShadow: `0 6px 0 ${colors.outline}`}} />
                  </div>
                );
              })}
            </div>
            <div style={{display: 'flex', gap: 34, marginTop: 14}}>
              {bars.map((bar, i) => (
                <div key={i} style={{width: w, textAlign: 'center', font: `700 ${fit(bar.label, w, 30)}px ${fonts.body}`, color: colors.dim}}>
                  {bar.label}
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </Column>
    </>
  );
};

const BitsT = () => {
  const p = useProps<{value: number; width: string; op: BitOp; operand: number}>();
  const steps = useSteps();
  const area = useArea();
  const frame = useCurrentFrame();
  const width = Number(p.width);
  const op = p.op;
  const binary = op === 'and' || op === 'or' || op === 'xor';
  const shift = op === 'shl' || op === 'shr';
  const mask = (1 << width) - 1;
  const a = p.value & mask;
  const b = p.operand & mask;
  const r = bitResult(op, p.value, p.operand, width);
  const [s0, s1, s2] = steps;
  const appearA = usePop(s0 ?? 0);
  const appearB = usePop(s1 ?? 1e9);
  const move = useEase(s2 ?? 1e9, 30);
  const areaWorld = area.width / PX;
  const spacing = Math.min(1.3, (areaWorld - 3.6) / width);
  const size = spacing * 0.86;
  const cx = toWorldX(area.cx) + 1.0;
  const xAt = (i: number) => cx + (i - (width - 1) / 2) * spacing;
  const rows = op === 'show' ? {a: 0.4, b: 0, r: 0} : binary ? {a: 2.0, b: 0.5, r: -1.3} : {a: 1.3, b: 0, r: -0.9};
  const bitsA = toBits(a, width);
  const bitsB = toBits(b, width);
  const bitsR = toBits(r, width);
  const symbol = {show: '', shl: '<<', shr: '>>', and: '&', or: '|', xor: '^', not: '~'}[op];
  const labelX = xAt(0) - spacing * 0.6 - 1.4;
  const n = Math.min(p.operand, width);
  /** Where result bit i comes from in row A (shifts and NOT), or null if it is new. */
  const source = (i: number) => (op === 'shl' ? (i + n < width ? i + n : null) : op === 'shr' ? (i - n >= 0 ? i - n : null) : op === 'not' ? i : null);
  return (
    <>
      <Stage3D camera={FLAT} floor={false}>
        <group scale={appearA}>
          {bitsA.map((bit, i) => (
            <Cube key={i} size={size} position={[xAt(i), rows.a, 0]} label={String(bit)} color={bit ? colors.pink : colors.off} />
          ))}
          <Label text={String(a)} position={[labelX, rows.a, 0]} size={0.6} color={colors.ink} />
        </group>
        {op !== 'show' && frame >= (s1 ?? 1e9) ? (
          <group scale={appearB}>
            {binary ? bitsB.map((bit, i) => (
              <Cube key={i} size={size} position={[xAt(i), rows.b, 0]} label={String(bit)} color={bit ? colors.blue : colors.off} />
            )) : null}
            <Label text={binary ? `${symbol} ${b}` : shift ? `${symbol} ${n}` : symbol} size={0.62} color={colors.yellow}
              position={binary ? [labelX, rows.b, 0] : [xAt(width - 1) + spacing + 0.9, rows.a, 0]} />
          </group>
        ) : null}
        {op !== 'show' && frame >= (s2 ?? 1e9) ? (
          <group>
            {bitsR.map((bit, i) => {
              const from = source(i);
              const t = from === null ? 1 : move;
              const start: Vec3 = from === null ? [xAt(i), rows.r, 0] : [xAt(from), rows.a, 0];
              const local = interpolate(frame, [(s2 ?? 0) + i * 1.5, (s2 ?? 0) + 12 + i * 1.5], [0, 1],
                {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.6))});
              return (
                <Cube key={i} size={size} scale={from === null ? local : 1}
                  position={[start[0] + (xAt(i) - start[0]) * t, start[1] + (rows.r - start[1]) * t + Math.sin(Math.PI * t) * 0.6, 0]}
                  label={String(bit)} color={bit ? colors.green : colors.off} labelColor={bit ? colors.outline : undefined} />
              );
            })}
            <Label text={`= ${r}`} position={[labelX, rows.r, 0]} size={0.62} color={colors.green} />
          </group>
        ) : null}
        {bitsA.map((_, i) => (
          <Label key={`p${i}`} text={String(2 ** (width - 1 - i))} size={Math.min(0.34, spacing * 0.3)} color={colors.dim}
            position={[xAt(i), rows.a + size / 2 + 0.32, 0]} />
        ))}
      </Stage3D>
    </>
  );
};

// ---------- AI & ML ----------

const normalize = (m: Matrix) => {
  const flat = m.flat();
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  return m.map((row) => row.map((v) => (hi === lo ? 0.5 : (v - lo) / (hi - lo))));
};

const MatrixT = () => {
  const p = useProps<{title: string; a: Matrix; op: MatrixOp; b: Matrix}>();
  const steps = useSteps();
  const area = useArea();
  const frame = useCurrentFrame();
  const binary = BINARY_OPS.includes(p.op);
  const {result, error} = matrixResult(p.op, p.a, p.b);
  const parts: {kind: 'm'; m: Matrix; name: string; at: number}[] = [];
  const syms: string[] = [];
  const [s0, s1, s2] = steps;
  if (p.a.length) parts.push({kind: 'm', m: p.a, name: 'A', at: s0 ?? 0});
  if (binary && p.b.length) {
    parts.push({kind: 'm', m: p.b, name: 'B', at: s1 ?? 0});
    syms.push({multiply: '×', add: '+', subtract: '−'}[p.op as 'add']);
  }
  const resultName = {none: '', multiply: 'A × B', add: 'A + B', subtract: 'A − B', transpose: 'Aᵀ', softmax: 'softmax(A)', relu: 'ReLU(A)'}[p.op];
  if (result) {
    parts.push({kind: 'm', m: result, name: resultName, at: (binary ? s2 : s1) ?? 0});
    syms.push(binary ? '=' : '→');
  }
  const cols = parts.reduce((n, part) => n + part.m[0].length, 0);
  const maxRows = Math.max(1, ...parts.map((part) => part.m.length));
  const avail = area.width / PX - 0.6;
  const symW = 1.3;
  const cell = Math.min(1.05, (avail - syms.length * symW) / (cols * 1.08 + parts.length * 0.3), 5.0 / (maxRows * 1.08));
  const widths = parts.map((part) => part.m[0].length * cell * 1.08);
  const total = widths.reduce((a, b) => a + b, 0) + syms.length * symW;
  let x = toWorldX(area.cx) - total / 2;
  const y = toWorldY(p.title ? 575 : 520);
  const placed = parts.map((part, i) => {
    const center = x + widths[i] / 2;
    x += widths[i] + (i < syms.length ? symW : 0);
    return {...part, center, symX: center + widths[i] / 2 + symW / 2};
  });
  const allInts = (m: Matrix) => m.flat().every((v) => Number.isInteger(v));
  return (
    <>
      <Heading text={p.title} />
      <Stage3D camera={FLAT} floor={false}>
        {placed.map((part, i) => {
          const progress = interpolate(frame, [part.at, part.at + 26], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const labels = part.m.map((row) => row.map((v) => (allInts(part.m) ? String(v) : v.toFixed(2))));
          return progress > 0 ? (
            <group key={i}>
              <Tensor position={[part.center, y, 0]} cell={cell} progress={progress} values={normalize(part.m)} labels={labels} />
              <Label text={part.name} position={[part.center, y - (part.m.length * cell * 1.08) / 2 - 0.45, 0]}
                size={0.42} color={colors.dim} />
              {i < syms.length && frame >= (placed[i + 1]?.at ?? 1e9) ? (
                <Label text={syms[i]} position={[part.symX, y, 0]} size={0.9} color={colors.yellow} />
              ) : null}
            </group>
          ) : null;
        })}
      </Stage3D>
      {error ? (
        <div style={{position: 'absolute', left: area.left, width: area.width, top: 800, display: 'flex', justifyContent: 'center'}}>
          <div style={panel(colors.pink, {padding: '14px 30px', font: `700 34px ${fonts.body}`})}>{error}</div>
        </div>
      ) : null}
    </>
  );
};

const NetworkT = () => {
  const p = useProps<{title: string; layers: number[]; inputLabel: string; outputLabel: string}>();
  const [s0, s1] = useSteps();
  const area = useArea();
  const appear = usePop(s0 ?? 0);
  const signal = useEase(s1 ?? 1e9, 70);
  const layers = (p.layers.length ? p.layers : [3, 4, 2]).slice(0, 7).map((n) => Math.max(1, Math.min(9, Math.round(n))));
  const gapX = 2.6;
  const gapY = 1.0;
  const w = (layers.length - 1) * gapX + 1;
  const h = (Math.max(...layers) - 1) * gapY + 1;
  const scale = Math.min(1, (area.width / PX - 1.5) / w, 5.0 / h);
  const cx = toWorldX(area.cx);
  const cy = toWorldY(p.title ? 520 : 480);
  const edgeX = ((layers.length - 1) / 2) * gapX * scale;
  const bottom = cy - ((Math.max(...layers) - 1) / 2) * gapY * scale - 0.75;
  return (
    <>
      <Heading text={p.title} />
      <Stage3D camera={FLAT} floor={false}>
        <group position={[cx, cy, 0]} scale={scale * appear}>
          <Network layers={layers} gapX={gapX} gapY={gapY} signal={signal} />
        </group>
        {appear > 0.5 && p.inputLabel ? <Label text={p.inputLabel} position={[cx - edgeX, bottom, 0]} size={0.42} color={colors.blue} /> : null}
        {appear > 0.5 && p.outputLabel ? <Label text={p.outputLabel} position={[cx + edgeX, bottom, 0]} size={0.42} color={colors.yellow} /> : null}
      </Stage3D>
    </>
  );
};

const AttentionT = () => {
  const p = useProps<{sentence: string; focus: string; scores: number[]; showPercent: boolean}>();
  const [s0, s1] = useSteps();
  const area = useArea();
  const draw = useEase(s0 ?? 0, 30);
  const showLabels = useEase(s1 ?? 1e9, 15);
  const words = p.sentence.split(/\s+/).filter(Boolean).slice(0, 14);
  const clean = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const found = words.findIndex((w) => clean(w) === clean(p.focus));
  const focus = found >= 0 ? found : Math.max(0, words.length - 1);
  const scores = words.map((_, i) => p.scores[i] ?? 0);
  const weights = softmax(scores);
  const top = weights.reduce((bi, w, i) => (w > weights[bi] ? i : bi), 0);
  const chars = words.reduce((n, w) => n + w.length, 0);
  const size = Math.max(26, Math.min(56, (area.width - 60) / (0.6 * chars + 1.04 * words.length)));
  return (
    <>
      <Heading text={`Where does “${words[focus] ?? ''}” look?`} />
      <Sentence words={words} y={590} size={size} centerX={area.cx} appear={usePop(2)}
        highlight={{[focus]: colors.yellow, ...(top !== focus ? {[top]: colors.pink} : {})}}
        beams={words.map((_, to) => ({from: focus, to, progress: draw, width: 2 + 26 * weights[to],
          color: to === top ? colors.pink : colors.yellow, opacity: 0.35 + 0.6 * Math.min(1, weights[to] * 3)}))}
        labels={p.showPercent ? weights.map((w) => `${Math.round(w * 100)}%`) : undefined} labelOpacity={showLabels} />
    </>
  );
};

export const TEMPLATE_COMPONENTS: Record<string, FC> = {
  title: TitleT,
  talk: TalkT,
  bullets: BulletsT,
  flow: FlowT,
  compare: CompareT,
  image: ImageT,
  outro: OutroT,
  code: CodeT,
  equation: EquationT,
  chart: ChartT,
  bits: BitsT,
  matrix: MatrixT,
  network: NetworkT,
  attention: AttentionT,
};
