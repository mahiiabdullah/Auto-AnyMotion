import {createContext, useContext, type RefObject} from 'react';
import type {PlayerRef} from '@remotion/player';
import type {Project, Timings} from '../../../src/project/types';

export type EditorCtx = {
  project: Project;
  timings: Timings;
  starts: Record<string, number>;
  total: number;
  player: RefObject<PlayerRef | null>;
  frame: number;
  playing: boolean;
  seek: (frame: number) => void;
  /** Jump to a scene, just after its fade-in. */
  showScene: (id: string) => void;
  toggle: () => void;
  /** Play from `from`; stop at `to` if given. */
  playFrom: (from: number, to?: number) => void;
  /** Index of the scene under the playhead. */
  current: number;
  loopScene: boolean;
  setLoopScene: (on: boolean) => void;
};

export const Ctx = createContext<EditorCtx | null>(null);
export const useCtx = () => {
  const value = useContext(Ctx);
  if (!value) throw new Error('Editor context missing');
  return value;
};
