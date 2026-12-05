import {useMemo, type FC, type ReactNode} from 'react';
import {AbsoluteFill, Audio, OffthreadVideo, Series, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {customScenes} from '../generated/registry';
import {resolveTimings} from '../project/timing.ts';
import type {Project, ProjectScene, Timings, VideoProps} from '../project/types.ts';
import {TEMPLATE_COMPONENTS, FLAT} from '../templates/components';
import {normalizeProps, templateById} from '../templates/specs.ts';
import {stepFrames} from '../project/timing.ts';
import {useFonts} from './fonts';
import {Human} from './Human';
import {Mascot, type Mood} from './Mascot';
import {Captions, Sfx} from './overlay';
import {SceneContext, type Area, type SceneContextValue} from './scene';
import {Stage3D} from './Stage3D';
import {applyTheme, colors, fonts} from './theme';
import type {SceneInfo} from './types';
import {TalkingVideo} from '../talking/TalkingVideo';
import {StoryVideo} from '../story/StoryVideo';

const PX = 122.3;

export const Background = () => (
  <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 30%, ${colors.bgTop}, ${colors.bgBottom} 75%)`}} />
);

const Fade = ({length, children}: {length: number; children: ReactNode}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 8, length - 8, length - 1], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return <AbsoluteFill style={{opacity}}>{children}</AbsoluteFill>;
};

type HostPlan = {side: 'left' | 'right'; scale: number; x: number} | null;

/** Where the host stands for a template scene, and the free area it leaves. */
export const planScene = (spec: ProjectScene): {host: HostPlan; area: Area} => {
  const tpl = templateById(spec.template);
  const side = spec.host.side === 'auto' ? tpl.host.side : spec.host.side;
  if (side === 'hidden') return {host: null, area: {left: 90, right: 1830, width: 1740, cx: 960}};
  const scale = tpl.host.scale;
  const x = (side === 'left' ? -1 : 1) * (7.85 - 1.25 * scale - 0.25);
  const reserve = Math.round(PX * (0.45 + 2.5 * scale) + 20);
  const area = side === 'left'
    ? {left: reserve, right: 1880, width: 1880 - reserve, cx: (reserve + 1880) / 2}
    : {left: 40, right: 1920 - reserve, width: 1880 - reserve, cx: (40 + 1920 - reserve) / 2};
  return {host: {side, scale, x}, area};
};

const Host = ({plan, spec, steps, character}: {plan: NonNullable<HostPlan>; spec: ProjectScene; steps: number[]; character: string}) => {
  const frame = useCurrentFrame();
  const tpl = templateById(spec.template);
  let mood: Mood = 'idle';
  if (spec.host.mood !== 'auto') mood = spec.host.mood;
  else if (tpl.id === 'title' && frame < 60) mood = 'happy';
  else if (tpl.id === 'outro' && steps.length && frame >= steps[steps.length - 1]) mood = 'happy';
  else if (steps.some((s) => frame >= s && frame < s + 40)) mood = 'point';
  else if (tpl.host.mood === 'happy' && tpl.id !== 'title') mood = 'happy';
  const turn = plan.side === 'left' ? 0.3 : -0.3;
  return (
    <Stage3D camera={FLAT} floorY={-3.7}>
      {character === 'robot' ? (
        <Mascot position={[plan.x, -3.25 + 0.95 * plan.scale, 0]} scale={plan.scale} mood={mood} turn={turn} />
      ) : (
        <Human position={[plan.x, -3.35 + 1.1 * plan.scale, 0]} scale={plan.scale} mood={mood} turn={turn} />
      )}
    </Stage3D>
  );
};

const Missing = ({text}: {text: string}) => (
  <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center'}}>
    <div style={{font: `700 40px ${fonts.body}`, color: colors.pink, background: colors.panel, padding: '20px 40px', borderRadius: 20}}>
      {text}
    </div>
  </AbsoluteFill>
);

const SceneBody = ({spec, custom, project, steps, host}: {
  spec: ProjectScene; custom: Record<string, FC>; project: Project; steps: number[]; host: HostPlan;
}) => {
  if (spec.template === 'custom') {
    const Custom = custom[spec.id];
    return Custom ? <Custom /> : <Missing text={`No code for scene "${spec.id}"`} />;
  }
  const Template = TEMPLATE_COMPONENTS[spec.template];
  return (
    <>
      {host ? <Host plan={host} spec={spec} steps={steps} character={project.character} /> : <Stage3D camera={FLAT} floorY={-3.7}>{null}</Stage3D>}
      {Template ? <Template /> : <Missing text={`Unknown template "${spec.template}"`} />}
      {project.sfx ? steps.map((s, i) => <Sfx key={i} name="pop" cue={s} volume={0.12} />) : null}
    </>
  );
};

/** Background music that dips while the narrator speaks. */
export const Music = ({project, timings}: {project: Project; timings: Timings}) => {
  const track = project.music.track;
  const envelope = useMemo(() => {
    const mouth = project.scenes.flatMap((s) => timings[s.id]?.mouth ?? []);
    const speaking = mouth.map((_, i) => {
      for (let j = Math.max(0, i - 8); j <= Math.min(mouth.length - 1, i + 8); j++) if (mouth[j] > 0.08) return 1;
      return 0;
    });
    return speaking.map((_, i) => {
      let sum = 0;
      let n = 0;
      for (let j = Math.max(0, i - 7); j <= Math.min(speaking.length - 1, i + 7); j++) {
        sum += speaking[j];
        n++;
      }
      return sum / n;
    });
  }, [project.scenes, timings]);
  if (!track) return null;
  const total = envelope.length;
  return (
    <Audio src={staticFile(track)} loop volume={(f) => {
      const duck = 1 - 0.6 * (envelope[f] ?? 0);
      const fade = Math.min(1, f / 30, (total - f) / 60);
      return Math.max(0, project.music.volume * duck * fade);
    }} />
  );
};

const AnimatedVideo = ({slug, project, timings, data}: VideoProps) => {
  applyTheme(project.theme);
  const ready = useFonts();
  const resolved = useMemo(() => resolveTimings(project, timings ?? {}), [project, timings]);
  if (!ready) return null;
  const custom = customScenes[slug] ?? {};
  return (
    <AbsoluteFill>
      <Background />
      <Music project={project} timings={resolved} />
      <Series>
        {project.scenes.map((spec, index) => {
          const timing = resolved[spec.id];
          const info: SceneInfo = {id: spec.id, ...timing, manim: timing.manim ?? null};
          const tpl = templateById(spec.template);
          const props = normalizeProps(spec.template, spec.props);
          const steps = stepFrames(timing, tpl.steps(props));
          const {host, area} = planScene(spec);
          const value: SceneContextValue = {scene: info, data, spec, project, props, area, steps};
          return (
            <Series.Sequence key={spec.id} durationInFrames={timing.durationInFrames} name={spec.chapter || spec.id}>
              <SceneContext.Provider value={value}>
                {timing.audio ? <Audio src={staticFile(timing.audio)} /> : null}
                {index > 0 && project.sfx ? <Sfx name="whoosh" cue={0} volume={0.15} /> : null}
                <Fade length={timing.durationInFrames}>
                  {info.manim ? <OffthreadVideo src={staticFile(info.manim)} transparent muted /> : null}
                  <SceneBody spec={spec} custom={custom} project={project} steps={steps} host={host} />
                </Fade>
                {project.captions ? <Captions /> : null}
              </SceneContext.Provider>
            </Series.Sequence>
          );
        })}
      </Series>
    </AbsoluteFill>
  );
};

/** The one composition: an animated explainer, or a talking video built on a real speaker. */
export const StudioVideo = (props: VideoProps) =>
  props.project.kind === 'talking' ? <TalkingVideo {...props} />
    : props.project.kind === 'story' ? <StoryVideo {...props} />
    : <AnimatedVideo {...props} />;
