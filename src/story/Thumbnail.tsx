// The story thumbnail: the most dramatic shot's set, its main character big and expressive, and 2-5 bold words.
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {useFonts} from '../kit/fonts';
import type {VideoProps} from '../project/types.ts';
import {normalizeProps} from '../templates/specs.ts';
import {fixLook, storyOf} from './options.ts';
import {Puppet, type Expression} from './Puppet';
import {FlatSet, type Time} from './sets';
import {frameShot} from './stage.ts';
import {castFor} from './Shot';
import {STORY_FONT} from './ui';

const STRONG: Expression[] = ['shocked', 'crying', 'scared', 'angry', 'laugh', 'sad', 'worried'];

/** The shot and character that make the strongest thumbnail. */
export const thumbPick = (project: VideoProps['project']) => {
  const shots = project.scenes.filter((s) => s.template === 'st-shot').map((s) => ({s, p: normalizeProps('st-shot', s.props) as any}));
  let best: {set: string; time: Time; who: string; expression: Expression; other: string} | null = null;
  let score = -1;
  for (const {p} of shots) {
    for (const row of p.people ?? []) {
      const k = STRONG.indexOf(row.expression);
      const value = k < 0 ? 0 : STRONG.length - k;
      if (value > score) {
        score = value;
        const other = (p.people ?? []).find((r: any) => r.who && r.who !== row.who)?.who ?? '';
        best = {set: p.set, time: p.time === 'night' ? 'night' : 'day', who: row.who, expression: k < 0 ? 'shocked' : row.expression, other};
      }
    }
  }
  return best ?? {set: 'room', time: 'day' as Time, who: project.cast?.[0]?.id ?? '', expression: 'shocked' as Expression, other: project.cast?.[1]?.id ?? ''};
};

export const StoryThumbnail = ({project}: VideoProps) => {
  const ready = useFonts();
  const {width, height} = useVideoConfig();
  if (!ready) return null;
  const story = storyOf(project);
  const vertical = height > width;
  const pick = thumbPick(project);
  const hero = castFor(project.cast, pick.who, 0);
  const other = pick.other ? castFor(project.cast, pick.other, 1) : null;
  const style = story.look === 'marker' ? 'marker' : 'flat';
  const text = (project.publish?.thumbText || project.title || '').trim();
  const words = text.split(/\s+/).filter(Boolean);
  const size = vertical ? (words.length > 5 ? 120 : 150) : words.length > 4 ? 92 : 112;
  const view = frameShot('wide', [], undefined, width / height);
  const s = height / view.viewH;
  const heroLook = fixLook(hero.look);
  // The hero's head fills about half the frame height.
  // Head (about 112 units tall) fills ~42% of a wide frame, ~28% of a vertical one.
  const headScale = (height * (vertical ? 0.28 : 0.42)) / 112;
  const heroY = height * (vertical ? 0.56 : 0.48) + 440 * headScale;
  const otherY = height * (vertical ? 0.66 : 0.55) + 440 * headScale * 0.6;
  return (
    <AbsoluteFill style={{background: '#111', overflow: 'hidden'}}>
      <AbsoluteFill style={{filter: 'blur(4px) saturate(1.15)', transform: 'scale(1.06)'}}>
        <svg width={width} height={height}>
          <g transform={`translate(${width / 2 - view.cx * s} ${height / 2 - view.cy * s}) scale(${s})`}><FlatSet set={pick.set} time={pick.time} frame={20} /></g>
        </svg>
      </AbsoluteFill>
      <AbsoluteFill style={{background: vertical ? 'linear-gradient(180deg, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0.1) 45%, rgba(0,0,0,0.3) 100%)'
        : 'linear-gradient(90deg, rgba(0,0,0,0.05) 30%, rgba(0,0,0,0.7) 75%)'}} />
      <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
        {other ? (
          <g transform={`translate(${vertical ? width * 0.8 : width * 0.06} ${otherY}) scale(${headScale * 0.6})`} opacity={0.95}>
            <Puppet look={fixLook(other.look)} style={style} expression="worried" action="idle" talk={0} facing={vertical ? -0.6 : 0.6} frame={20} seed={4} id="th2" />
          </g>
        ) : null}
        <g transform={`translate(${vertical ? width * 0.4 : width * 0.24} ${heroY}) scale(${headScale})`}>
          <Puppet look={heroLook} style={style} expression={pick.expression} action={pick.expression === 'crying' ? 'idle' : pick.expression === 'shocked' ? 'cheeks' : 'idle'}
            talk={pick.expression === 'shocked' || pick.expression === 'scared' ? 0.7 : 0} facing={vertical ? 0 : 0.35} frame={20} seed={2} id="th1" />
        </g>
      </svg>
      <div style={{position: 'absolute', ...(vertical ? {left: 50, right: 50, top: 140, textAlign: 'center'} : {right: 50, top: 0, bottom: 0, width: width * 0.5,
        display: 'flex', flexDirection: 'column', justifyContent: 'center'}),
        font: `800 ${size}px ${STORY_FONT}`, lineHeight: 1.08, color: '#FFF'}}>
        <div>
          {words.map((w, i) => (
            <span key={i} style={{color: i >= words.length - Math.max(1, Math.floor(words.length / 3)) ? story.accent : '#FFF',
              WebkitTextStroke: `${Math.round(size * 0.09)}px #000`, paintOrder: 'stroke fill', textShadow: '0 8px 24px rgba(0,0,0,0.6)', marginRight: '0.22em', display: 'inline-block'}}>{w}</span>
          ))}
        </div>
        {story.series ? (
          <div style={{marginTop: 24, display: 'inline-block', alignSelf: vertical ? 'center' : 'flex-start', background: story.accent, color: '#111', padding: '6px 20px 8px',
            borderRadius: 10, font: `800 ${size * 0.34}px ${STORY_FONT}`}}>{story.series}</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
