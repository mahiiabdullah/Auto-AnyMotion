// A story video: shots and graphics in sequence, per-scene voices, ambience that runs across shots,
// sound effects on reveals, story captions, grain and vignette. Works at 1920x1080 and 1080x1920.
import {useMemo, type FC, type ReactNode} from 'react';
import {AbsoluteFill, Audio, Sequence, Series, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {useFonts} from '../kit/fonts';
import {SceneContext, useScene, type SceneContextValue} from '../kit/scene';
import {applyTheme} from '../kit/theme';
import type {SceneInfo} from '../kit/types';
import {Music} from '../kit/Video';
import {resolveTimings, stepFrames} from '../project/timing.ts';
import type {ProjectScene, VideoProps} from '../project/types.ts';
import {normalizeProps, templateById} from '../templates/specs.ts';
import {Beats, beatEffects, beatFrames, type Beat} from './beats';
import {StoryBoard, boardEffects, type BoardItem} from './board';
import {Grain, Vignette} from './fx';
import {StoryChart, StoryCompare, StoryEnd, StoryHeadline, StoryMap, StoryObject, StoryPhone, StoryQuote, StoryStat, StoryTimeline, StoryTitle} from './graphics';
import {storyOf} from './options.ts';
import {StoryShot} from './Shot';
import {StoryCaptions, STORY_FONT} from './ui';

export const STORY_COMPONENTS: Record<string, FC> = {
  'st-shot': StoryShot, 'st-phone': StoryPhone, 'st-object': StoryObject, 'st-headline': StoryHeadline, 'st-title': StoryTitle,
  'st-end': StoryEnd, 'st-map': StoryMap, 'st-chart': StoryChart, 'st-timeline': StoryTimeline, 'st-quote': StoryQuote,
  'st-stat': StoryStat, 'st-compare': StoryCompare, 'st-board': StoryBoard,
};

/** Ambience files in public/sfx/story/ (made by scripts/sfx.py). */
export const AMBIENCE_FILES = ['rain', 'night', 'wind', 'city', 'birds', 'crowd', 'war', 'sea', 'room', 'drone', 'heartbeat', 'clock'];
export const EFFECT_FILES = ['ring', 'notify', 'stamp', 'riser', 'impact', 'paper', 'typing', 'thunder'];

type Fx = {name: string; at: number; volume: number; loop?: boolean};

const PAPER = new Set(['letter', 'document', 'scroll', 'newspaper', 'book', 'envelope', 'calendar', 'receipt', 'ticket']);

/** Sound effects for one scene, from its template, props and reveal frames. */
export const sceneEffects = (template: string, p: Record<string, any>, steps: number[], duration: number, genre: string): Fx[] => {
  const out: Fx[] = [];
  const stampAt = (i: number) => { if (steps[i] !== undefined) out.push({name: 'stamp', at: steps[i], volume: 0.5}); };
  switch (template) {
    case 'st-shot':
      if (p.stamp) stampAt(p.bubble ? 1 : 0);
      if (p.weather === 'storm') for (let f = 0; f < duration; f += 120) out.push({name: 'thunder', at: f, volume: 0.45});
      if (p.move === 'punch' && steps[0] !== undefined) out.push({name: 'impact', at: steps[0], volume: 0.35});
      break;
    case 'st-phone': {
      if (p.screen === 'call-in') out.push({name: 'ring', at: 0, volume: 0.35, loop: true});
      const listed = ['chat', 'call-log', 'social', 'gallery'].includes(p.screen) ? (p.lines?.length ?? 0) : 0;
      if (p.screen === 'chat' || p.screen === 'social') for (let i = 0; i < listed; i++) if (steps[i] !== undefined) out.push({name: 'notify', at: steps[i], volume: 0.4});
      if (p.screen === 'notice' || p.screen === 'payment') out.push({name: 'notify', at: 4, volume: 0.45});
      if (p.note) stampAt(listed);
      break;
    }
    case 'st-object':
      if (PAPER.has(p.object)) out.push({name: 'paper', at: 2, volume: 0.45});
      if (p.note) stampAt(p.lines?.length ?? 0);
      break;
    case 'st-headline':
      out.push({name: 'impact', at: 3, volume: genre === 'horror' ? 0.5 : 0.3});
      break;
    case 'st-title':
      out.push({name: 'riser', at: 0, volume: 0.25});
      if (steps[0] !== undefined) out.push({name: 'impact', at: steps[0], volume: 0.4});
      break;
    case 'st-end':
      if (p.question && steps[p.lines?.length ?? 0] !== undefined) out.push({name: 'notify', at: steps[p.lines?.length ?? 0], volume: 0.35});
      break;
    case 'st-stat':
      if (steps[0] !== undefined) out.push({name: 'riser', at: Math.max(0, steps[0] - 10), volume: 0.25}, {name: 'impact', at: steps[0] + 40, volume: 0.35});
      break;
    case 'st-compare':
      steps.slice(0, 2).forEach((s) => out.push({name: 'impact', at: s, volume: 0.3}));
      break;
    case 'st-chart': case 'st-timeline': case 'st-map':
      steps.forEach((s) => out.push({name: 'pop', at: s, volume: 0.18}));
      break;
    case 'st-quote':
      out.push({name: 'typing', at: 4, volume: 0.15});
      break;
  }
  return out;
};

const effectSrc = (name: string) => (name === 'pop' || name === 'whoosh' || name === 'ding' ? `sfx/${name}.wav` : `sfx/story/${name}.wav`);

/** Ambience for a scene: its own setting, or a default from the template and genre. */
const ambienceOf = (spec: ProjectScene, p: Record<string, any>, genre: string) => {
  if (p.sound && p.sound !== 'none') return p.sound as string;
  if (spec.template === 'st-shot') {
    if (p.weather === 'rain' || p.weather === 'storm') return 'rain';
    if (p.set === 'battlefield') return 'war';
    if (p.set === 'harbor') return 'sea';
    if (p.time === 'night' && ['village-home', 'bamboo-path', 'field', 'graveyard', 'hills'].includes(p.set)) return 'night';
  }
  if (genre === 'horror' && spec.template !== 'st-end') return 'drone';
  return 'none';
};

/** Cut in: horror and mystery fade from black; other stories cut with a small camera settle. */
const Cut = ({length, soft, children}: {length: number; soft: boolean; children: ReactNode}) => {
  const frame = useCurrentFrame();
  if (soft) {
    const opacity = interpolate(frame, [0, 8, length - 6, length - 1], [0, 1, 1, 0.2], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    return <AbsoluteFill style={{opacity, background: '#000'}}>{children}</AbsoluteFill>;
  }
  const settle = interpolate(frame, [0, 7], [1.025, 1], {extrapolateRight: 'clamp'});
  return <AbsoluteFill style={{transform: `scale(${settle})`}}>{children}</AbsoluteFill>;
};

const Missing = ({text}: {text: string}) => (
  <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', background: '#222'}}>
    <div style={{font: `700 40px ${STORY_FONT}`, color: '#FF8A8A'}}>{text}</div>
  </AbsoluteFill>
);

const Captions = ({keywords, style, accent}: {keywords: string[]; style: 'box' | 'plain'; accent: string}) => {
  const {scene} = useScene();
  return scene.words.length ? <StoryCaptions words={scene.words} keywords={keywords} style={style} accent={accent} /> : null;
};

const FilmGrain = () => <Grain frame={useCurrentFrame()} opacity={0.07} />;

/** The video's last frames fade to black, so it ends instead of stopping. */
const EndFade = () => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const opacity = interpolate(frame, [durationInFrames - 20, durationInFrames - 1], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return opacity > 0 ? <AbsoluteFill style={{background: '#000', opacity}} /> : null;
};

export const StoryVideo = ({project, timings, data}: VideoProps) => {
  applyTheme(project.theme);
  const ready = useFonts();
  const {width, height} = useVideoConfig();
  const resolved = useMemo(() => resolveTimings(project, timings ?? {}), [project, timings]);
  const story = storyOf(project);
  const soft = story.genre === 'horror' || story.genre === 'mystery';

  // Everything per scene, computed once.
  const scenes = useMemo(() => {
    let start = 0;
    return project.scenes.map((spec) => {
      const timing = resolved[spec.id];
      const tpl = templateById(spec.template);
      const props = normalizeProps(spec.template, spec.props) as Record<string, any>;
      const steps = stepFrames(timing, tpl.steps(props));
      const beats = (Array.isArray(props.beats) ? props.beats : []) as Beat[];
      const beatFx = [...beatEffects(beats, beatFrames(beats, timing.words, timing.durationInFrames)),
        ...(spec.template === 'st-board' && Array.isArray(props.items) ? boardEffects(props.items as BoardItem[], timing.words, timing.durationInFrames) : [])];
      const item = {spec, timing, props, steps, start, beats, ambience: ambienceOf(spec, props, story.genre),
        effects: project.sfx === false ? [] : [...sceneEffects(spec.template, props, steps, timing.durationInFrames, story.genre), ...beatFx] as Fx[]};
      start += timing.durationInFrames;
      return item;
    });
  }, [project, resolved, story.genre]);

  // Consecutive scenes with the same ambience share one loop, so it does not restart at every cut.
  const runs = useMemo(() => {
    const out: {name: string; from: number; length: number}[] = [];
    for (const s of scenes) {
      const last = out[out.length - 1];
      if (last && last.name === s.ambience && last.from + last.length === s.start) last.length += s.timing.durationInFrames;
      else out.push({name: s.ambience, from: s.start, length: s.timing.durationInFrames});
    }
    return out.filter((r) => r.name !== 'none');
  }, [scenes]);

  if (!ready) return null;
  const area = {left: 60, right: width - 60, width: width - 120, cx: width / 2};
  const captions = story.captions !== 'off' && project.captions !== false;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <Music project={project} timings={resolved} />
      {runs.map((r, i) => (
        <Sequence key={`amb${i}`} from={r.from} durationInFrames={r.length} layout="none">
          <Audio src={staticFile(`sfx/story/${r.name}.wav`)} loop volume={(f) => 0.16 * Math.min(1, f / 12, (r.length - f) / 12)} />
        </Sequence>
      ))}
      <Series>
        {scenes.map(({spec, timing, props, steps, effects, beats}) => {
          const info: SceneInfo = {id: spec.id, ...timing, manim: timing.manim ?? null};
          const value: SceneContextValue = {scene: info, data, spec, project, props, area, steps};
          const Template = STORY_COMPONENTS[spec.template];
          const keywords = Array.isArray(props.keywords) ? props.keywords.map(String) : [];
          return (
            <Series.Sequence key={spec.id} durationInFrames={timing.durationInFrames} name={spec.chapter || spec.id}>
              <SceneContext.Provider value={value}>
                {timing.audio ? <Audio src={staticFile(timing.audio)} /> : null}
                {effects.map((e, i) => (
                  <Sequence key={i} from={Math.max(0, Math.round(e.at))} layout="none" durationInFrames={e.loop ? timing.durationInFrames : undefined}>
                    <Audio src={staticFile(effectSrc(e.name))} volume={e.volume} loop={e.loop} />
                  </Sequence>
                ))}
                <Cut length={timing.durationInFrames} soft={soft}>
                  {Template ? <Template /> : <Missing text={`Not a story scene: "${spec.template}"`} />}
                </Cut>
                <Beats beats={beats} words={timing.words} duration={timing.durationInFrames} />
                {story.grain ? <FilmGrain /> : null}
                <Vignette strength={soft ? 0.5 : 0.28} />
                {captions ? <Captions keywords={keywords} style={story.captions === 'plain' ? 'plain' : 'box'} accent={story.accent} /> : null}
              </SceneContext.Provider>
            </Series.Sequence>
          );
        })}
      </Series>
      <EndFade />
    </AbsoluteFill>
  );
};
