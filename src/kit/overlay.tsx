import katex from 'katex';
import {useEffect, useState, type CSSProperties, type ReactNode} from 'react';
import {Audio, Sequence, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {createHighlighterCore, type ThemedToken} from 'shiki/core';
import {createJavaScriptRegexEngine} from 'shiki/engine/javascript';
import {useCue, useEase, usePop, useScene} from './scene';
import {colors, fonts} from './theme';

type Place = {top?: number; left?: number; right?: number; bottom?: number};
type Cue = string | number;

/** Pops in at the cue. Position in 1920x1080 pixels; omit left and right to center. */
export const Pop = ({cue = 0, children, style, top, left, right, bottom}: Place & {
  cue?: Cue;
  children: ReactNode;
  style?: CSSProperties;
}) => {
  const t = usePop(cue);
  const centered = left === undefined && right === undefined;
  return (
    <div data-box style={{position: 'absolute', top, left: centered ? 0 : left, right: centered ? 0 : right, bottom,
      display: 'flex', justifyContent: 'center', pointerEvents: 'none', opacity: Math.min(1, t * 1.5),
      transform: `scale(${0.7 + 0.3 * t})`}}>
      <div style={style}>{children}</div>
    </div>
  );
};

export const Title = ({children, cue = 0, top = 70, color = colors.ink, size = 96}: {
  children: ReactNode;
  cue?: Cue;
  top?: number;
  color?: string;
  size?: number;
}) => (
  <Pop cue={cue} top={top} style={{font: `900 ${size}px ${fonts.body}`, color, textAlign: 'center',
    textShadow: `0 6px 0 ${colors.outline}`}}>
    {children}
  </Pop>
);

export const Card = ({children, accent = colors.blue, ...rest}: Place & {
  cue?: Cue;
  children: ReactNode;
  accent?: string;
}) => (
  <Pop {...rest} style={{background: colors.panel, border: `4px solid ${accent}`, borderRadius: 24,
    padding: '24px 40px', color: colors.ink, font: `600 44px ${fonts.body}`,
    boxShadow: `0 10px 0 ${colors.outline}`}}>
    {children}
  </Pop>
);

export const Equation = ({tex, size = 60, ...rest}: Place & {tex: string; cue?: Cue; size?: number}) => (
  <Card {...rest} accent={colors.yellow}>
    <span style={{fontSize: size}}
      dangerouslySetInnerHTML={{__html: katex.renderToString(tex, {throwOnError: true})}} />
  </Card>
);

const highlighter = createHighlighterCore({
  themes: [import('shiki/themes/tokyo-night.mjs')],
  langs: [
    import('shiki/langs/python.mjs'),
    import('shiki/langs/cpp.mjs'),
    import('shiki/langs/c.mjs'),
    import('shiki/langs/javascript.mjs'),
    import('shiki/langs/rust.mjs'),
  ],
  engine: createJavaScriptRegexEngine(),
});

// Code keeps a dark panel in every theme, because the syntax colors are made for dark.
const CODE_BG = '#141730';

/** Code panel. `steps` highlights lines (1-based) at a cue or at a frame (`at`). */
export const Code = ({code, lang = 'python', steps = [], cue = 0, size = 36, ...place}: Place & {
  code: string;
  lang?: 'python' | 'cpp' | 'c' | 'javascript' | 'rust';
  steps?: {cue?: string; at?: number; lines: number[]}[];
  cue?: Cue;
  size?: number;
}) => {
  const frame = useCurrentFrame();
  const {scene} = useScene();
  const [lines, setLines] = useState<ThemedToken[][] | null>(null);
  const [handle] = useState(() => delayRender('Highlighting code'));
  useEffect(() => {
    highlighter.then((h) => setLines(h.codeToTokensBase(code, {lang, theme: 'tokyo-night'})));
  }, [code, lang]);
  useEffect(() => {
    if (lines) continueRender(handle);
  }, [lines, handle]);

  const when = (s: (typeof steps)[number]) => {
    if (s.at !== undefined) return s.at;
    const f = s.cue === undefined ? undefined : scene.cues[s.cue];
    if (f === undefined) throw new Error(`Scene "${scene.id}" has no cue "${s.cue}"`);
    return f;
  };
  const active = steps
    .filter((s) => frame >= when(s))
    .sort((a, b) => when(a) - when(b))
    .pop();
  if (!lines) return null;
  return (
    <Pop cue={cue} {...place} style={{background: CODE_BG, border: `4px solid ${colors.purple}`,
      borderRadius: 24, padding: '28px 12px', boxShadow: `0 10px 0 ${colors.outline}`,
      font: `500 ${size}px ${fonts.mono}`}}>
      {lines.map((line, i) => {
        const on = !active || active.lines.includes(i + 1);
        return (
          <div key={i} style={{whiteSpace: 'pre', padding: '3px 28px', borderRadius: 10, opacity: on ? 1 : 0.35,
            background: active && on ? 'rgba(157, 123, 255, 0.25)' : 'transparent', minHeight: size * 1.35}}>
            {line.map((token, j) => <span key={j} style={{color: token.color}}>{token.content}</span>)}
          </div>
        );
      })}
    </Pop>
  );
};

/** Simple animated bar chart. */
export const Bars = ({values, labels, cue = 0, height = 360, ...place}: Place & {
  values: number[];
  labels: string[];
  cue?: Cue;
  height?: number;
}) => {
  const grow = useEase(cue, 30);
  const max = Math.max(...values);
  return (
    <Card cue={cue} {...place}>
      <div style={{display: 'flex', gap: 36, alignItems: 'flex-end'}}>
        {values.map((v, i) => (
          <div key={i} style={{textAlign: 'center', minWidth: 90}}>
            <div style={{fontSize: 32}}>{Math.round(v * grow * 100) / 100}</div>
            <div style={{height: (v / max) * height * grow, background: colors.blue, borderRadius: 12}} />
            <div style={{fontSize: 30, color: colors.dim}}>{labels[i]}</div>
          </div>
        ))}
      </div>
    </Card>
  );
};

/** Play a generated sound effect at a cue. */
export const Sfx = ({name, cue, volume = 0.25}: {name: 'pop' | 'whoosh' | 'ding'; cue: Cue; volume?: number}) => {
  const from = useCue(cue);
  return (
    <Sequence from={from} layout="none">
      <Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} />
    </Sequence>
  );
};

/** A few words at a time, with the current word highlighted. */
export const Captions = () => {
  const frame = useCurrentFrame();
  const {scene} = useScene();
  const groups: (typeof scene.words)[] = [];
  let group: typeof scene.words = [];
  for (const word of scene.words) {
    group.push(word);
    const length = group.reduce((n, w) => n + w.text.length + 1, 0);
    if (length > 34 || /[.!?;:।]$/.test(word.text)) {
      groups.push(group);
      group = [];
    }
  }
  if (group.length) groups.push(group);
  const current = groups.filter((g) => frame >= g[0].start - 3).pop();
  if (!current || frame > current[current.length - 1].end + 15) return null;
  return (
    <div style={{position: 'absolute', bottom: 42, width: '100%', display: 'flex', justifyContent: 'center'}}>
      <div data-box="captions" style={{background: 'rgba(7, 8, 21, 0.82)', borderRadius: 18, padding: '12px 30px',
        font: `900 44px ${fonts.body}`, whiteSpace: 'pre'}}>
        {current.map((w, i) => {
          const until = current[i + 1]?.start ?? w.end + 15;
          return (
            <span key={i} style={{color: frame >= w.start && frame < until ? '#FFD166' : '#F4F7FF'}}>
              {w.text}{i < current.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </div>
    </div>
  );
};
