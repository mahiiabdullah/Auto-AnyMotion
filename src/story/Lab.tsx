// A gallery of every preset character, expression and action, for checking the drawings (composition "story-lab").
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {PRESETS} from './options.ts';
import {Puppet, type Action, type Expression} from './Puppet';

const EXPR: Expression[] = ['neutral', 'happy', 'laugh', 'sad', 'crying', 'angry', 'scared', 'shocked', 'thinking', 'worried', 'smirk', 'sleepy', 'determined', 'love'];
const ACT: Action[] = ['idle', 'talk', 'point', 'wave', 'hips', 'cover', 'hands-up', 'cheeks', 'pray', 'think', 'phone', 'hold', 'cross', 'fist', 'shrug', 'hug', 'sit', 'give'];

export const StoryLab = ({page = 0}: {page?: number}) => {
  const frame = useCurrentFrame();
  const style = page === 1 || page === 4 ? 'marker' : 'flat';
  if (page === 2 || page === 4) {
    // Expressions on one face (close), then actions on one body.
    return (
      <AbsoluteFill style={{background: '#EDE6DA'}}>
        <svg width={1920} height={1080} viewBox="0 0 1920 1080">
          {EXPR.map((e, i) => (
            <g key={e} transform={`translate(${110 + (i % 7) * 270} ${(i < 7 ? 330 : 700) + 760}) scale(1.6)`}>
              <Puppet id={`e${i}`} look={PRESETS[i % 2 ? 4 : 6].look} style={style} expression={e} action="idle" talk={0} facing={0} frame={frame + 20} seed={i} />
            </g>
          ))}
          {EXPR.map((e, i) => <text key={e} x={110 + (i % 7) * 270} y={i < 7 ? 40 : 410} textAnchor="middle" fontSize={26} fontFamily="sans-serif">{e}</text>)}
        </svg>
      </AbsoluteFill>
    );
  }
  if (page === 3) {
    return (
      <AbsoluteFill style={{background: '#E4ECEF'}}>
        <svg width={1920} height={1080} viewBox="0 0 1920 1080">
          {ACT.map((a, i) => (
            <g key={a} transform={`translate(${100 + (i % 9) * 215} ${i < 9 ? 500 : 1040}) scale(0.82)`}>
              <Puppet id={`a${i}`} look={PRESETS[(i * 3) % PRESETS.length].look} style="flat" expression="neutral" action={a} talk={a === 'talk' ? 0.6 : 0} facing={0} frame={frame + 20} seed={i} />
              <text x={0} y={30} textAnchor="middle" fontSize={30} fontFamily="sans-serif">{a}</text>
            </g>
          ))}
        </svg>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{background: style === 'marker' ? '#BFD9C4' : '#EDE6DA'}}>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        {PRESETS.map((p, i) => (
          <g key={p.id} transform={`translate(${110 + (i % 9) * 212} ${i < 9 ? 500 : 1050}) scale(0.85)`}>
            <Puppet id={`p${i}`} look={p.look} style={style} expression={i % 3 === 0 ? 'happy' : 'neutral'} action={i % 4 === 1 ? 'talk' : 'idle'} talk={i % 4 === 1 ? 0.5 : 0} facing={i % 5 === 2 ? 1 : 0} frame={frame + 20} seed={i} />
          </g>
        ))}
      </svg>
    </AbsoluteFill>
  );
};
