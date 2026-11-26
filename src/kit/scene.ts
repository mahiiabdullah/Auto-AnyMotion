import {createContext, useContext, useMemo} from 'react';
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {stepFrames} from '../project/timing.ts';
import type {Project, ProjectScene} from '../project/types.ts';
import type {SceneInfo} from './types';

/** Where a template may draw, in screen pixels, after leaving room for the host. */
export type Area = {left: number; right: number; width: number; cx: number};

export type SceneContextValue = {
  scene: SceneInfo;
  data: any;
  spec?: ProjectScene;
  project?: Project;
  props?: Record<string, unknown>;
  area?: Area;
  steps?: number[];
};

export const SceneContext = createContext<SceneContextValue | null>(null);

export const useScene = () => {
  const value = useContext(SceneContext);
  if (!value) throw new Error('Scene hooks must be used inside a scene');
  return value;
};

export const useData = <T = any>() => useScene().data as T;

/** Template props, already normalized. */
export const useProps = <T = Record<string, unknown>>() => (useScene().props ?? {}) as T;

export const useArea = (): Area => useScene().area ?? {left: 80, right: 1840, width: 1760, cx: 960};

/** Frames of the template's reveal steps. */
export const useSteps = () => useScene().steps ?? [];

/** Reveal frames for any count of steps in the current scene (custom scenes). */
export const useStepFrames = (count: number) => {
  const {scene} = useScene();
  return useMemo(() => stepFrames(scene, count), [scene, count]);
};

/** Frame (inside the scene) when the narrator reaches {{name}}. A number passes through. */
export const useCue = (cue: string | number) => {
  const {scene} = useScene();
  if (typeof cue === 'number') return cue;
  const frame = scene.cues[cue];
  if (frame === undefined) {
    throw new Error(`Scene "${scene.id}" has no cue "${cue}". Available: ${Object.keys(scene.cues).join(', ')}`);
  }
  return frame;
};

/** Bouncy 0 -> 1 (overshoots slightly) starting at the cue. */
export const usePop = (cue: string | number, damping = 12) => {
  const start = useCue(cue);
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - start, fps, config: {damping, mass: 0.7}});
};

/** Smooth 0 -> 1 over `duration` frames starting at the cue. */
export const useEase = (cue: string | number, duration = 20) => {
  const start = useCue(cue);
  const frame = useCurrentFrame();
  return interpolate(frame, [start, start + duration], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
};
