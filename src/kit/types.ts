import type {FC} from 'react';
import type {Word} from '../project/types.ts';

/** Timing of the scene being drawn, in frames from its start. */
export type SceneInfo = {
  id: string;
  durationInFrames: number;
  audio: string | null;
  manim: string | null;
  cues: Record<string, number>;
  words: Word[];
  mouth: number[];
};

/** A hand-coded video's scenes, keyed by scene id. */
export type SceneMap = Record<string, FC>;
