// The saved project format (videos/<slug>/project.json). Shared by the app, the server and the renderer.

export type Mood = 'idle' | 'happy' | 'think' | 'wow' | 'point';
export type HostMood = 'auto' | Mood;
export type HostSide = 'auto' | 'left' | 'right' | 'hidden';
export type Character = 'human' | 'robot';
export type ThemeName = 'midnight' | 'daylight' | 'chalkboard' | 'sunset';

export type ProjectScene = {
  id: string;
  /** A template id from src/templates/specs.ts, or 'custom' for a hand-coded scene. */
  template: string;
  /** Spoken text. `|` marks a reveal point; `{{name}}` is a named cue (custom scenes). */
  narration: string;
  props: Record<string, unknown>;
  host: {side: HostSide; mood: HostMood};
  /** Seconds of silence after the speech. */
  tail: number;
  chapter?: string;
  notes?: string;
  approved?: boolean;
  /** Custom scenes only: Manim class in videos/<slug>/math.py drawn under this scene. */
  manim?: string;
};

export type Project = {
  version: 1;
  title: string;
  voice: string;
  speed: number;
  character: Character;
  theme: ThemeName;
  captions: boolean;
  sfx: boolean;
  music: {track: string | null; volume: number};
  scenes: ProjectScene[];
};

export type Word = {text: string; start: number; end: number};

/** Timing of one scene, in frames from the start of the scene. */
export type SceneTiming = {
  /** Hash of everything that affects the voice. Stale when it no longer matches. */
  key: string;
  durationInFrames: number;
  audio: string | null;
  cues: Record<string, number>;
  words: Word[];
  mouth: number[];
  manim?: string | null;
  /** True when guessed from the text because the voice is not built yet. */
  estimated?: boolean;
};

export type Timings = Record<string, SceneTiming>;

/** Everything the video component needs. */
export type VideoProps = {
  slug: string;
  project: Project;
  timings: Timings;
  /** Output of videos/<slug>/data.py, for custom scenes. */
  data: unknown;
};
