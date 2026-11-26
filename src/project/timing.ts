// Narration parsing, voice keys and estimated timing. Pure functions (used in Node and in the browser).
import type {Project, ProjectScene, SceneTiming, Timings, Word} from './types.ts';

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
/** Silence before speech starts, seconds. Must match python/voice.py. */
export const LEAD = 0.3;
/** Bump when the voice pipeline changes, so old audio is rebuilt. */
const VOICE_VERSION = 2;

const CUE = /\{\{\s*([\w-]+)\s*\}\}|\|/g;

/** Spoken text without markers, and each cue's position counted in letters and digits. */
export const parseNarration = (narration: string) => {
  const cues: {name: string; index: number}[] = [];
  let clean = '';
  let last = 0;
  let pipes = 0;
  for (const match of narration.matchAll(CUE)) {
    clean += narration.slice(last, match.index);
    last = match.index + match[0].length;
    const name = match[1] ?? `c${++pipes}`;
    cues.push({name, index: [...clean].filter(isWordChar).length});
  }
  clean += narration.slice(last);
  return {clean: clean.replace(/\s+/g, ' ').trim(), cues};
};

const isWordChar = (c: string) => /[\p{L}\p{N}]/u.test(c);

/** 64-bit FNV-1a as hex. Stable across Node and browsers. */
export const hash = (text: string) => {
  let h = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) {
    h ^= BigInt(byte);
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
};

export const voiceKey = (scene: ProjectScene, project: Project) =>
  hash([VOICE_VERSION, scene.narration.trim(), project.voice, project.speed, scene.tail].join('\u0001'));

/** Seconds a word takes to say, roughly matching Kokoro at speed 1. */
const wordSeconds = (word: string) => {
  let s = 0.12 + 0.058 * word.replace(/[^\p{L}\p{N}]/gu, '').length;
  if (/[.!?]$/.test(word)) s += 0.28;
  else if (/[,;:]$/.test(word)) s += 0.14;
  return s;
};

/** A timing guessed from the text, used until the voice is built. */
export const estimateTiming = (scene: ProjectScene, project: Project, fps = FPS): SceneTiming => {
  const {clean, cues} = parseNarration(scene.narration);
  const tokens = clean ? clean.split(' ') : [];
  const words: Word[] = [];
  let t = LEAD;
  const charStarts: number[] = [];
  for (const token of tokens) {
    const length = wordSeconds(token) / project.speed;
    const start = Math.round(t * fps);
    for (const c of token) if (isWordChar(c)) charStarts.push(start);
    words.push({text: token, start, end: Math.round((t + length * 0.8) * fps)});
    t += length;
  }
  const speechEnd = t;
  const durationInFrames = Math.max(fps, Math.ceil((speechEnd + scene.tail) * fps));
  const cueFrames: Record<string, number> = {};
  for (const cue of cues) cueFrames[cue.name] = charStarts[cue.index] ?? Math.round(speechEnd * fps);
  const mouth = Array.from({length: durationInFrames}, (_, f) => {
    const speaking = words.some((w) => f >= w.start && f <= w.end);
    return speaking ? Math.round((0.45 + 0.4 * Math.abs(Math.sin(f * 0.9))) * 100) / 100 : 0;
  });
  return {key: '', durationInFrames, audio: null, cues: cueFrames, words, mouth, manim: null, estimated: true};
};

/** Use the built timing when it still matches the narration, otherwise estimate. */
export const resolveTimings = (project: Project, built: Timings): Timings => {
  const out: Timings = {};
  for (const scene of project.scenes) {
    const timing = built[scene.id];
    out[scene.id] = timing && timing.key === voiceKey(scene, project) ? timing : estimateTiming(scene, project);
  }
  return out;
};

export const totalFrames = (project: Project, timings: Timings) =>
  Math.max(1, project.scenes.reduce((n, s) => n + (timings[s.id]?.durationInFrames ?? FPS), 0));

/** Frame where each scene starts. */
export const sceneStarts = (project: Project, timings: Timings) => {
  const starts: Record<string, number> = {};
  let at = 0;
  for (const s of project.scenes) {
    starts[s.id] = at;
    at += timings[s.id]?.durationInFrames ?? FPS;
  }
  return starts;
};

/**
 * Frames at which a scene's reveal steps happen: the cues in spoken order, then evenly
 * spaced over the rest of the scene when there are more steps than cues.
 */
export const stepFrames = (timing: Pick<SceneTiming, 'cues' | 'durationInFrames'>, count: number) => {
  const cues = Object.values(timing.cues).sort((a, b) => a - b);
  const frames = cues.slice(0, count);
  const missing = count - frames.length;
  if (missing > 0) {
    const hasCues = frames.length > 0;
    const from = hasCues ? frames[frames.length - 1] : Math.min(12, timing.durationInFrames / 4);
    const to = timing.durationInFrames * 0.75;
    for (let i = 1; i <= missing; i++) {
      const share = hasCues ? i / missing : (i - 1) / missing;
      frames.push(Math.round(from + (to - from) * share));
    }
  }
  return frames;
};

export const formatTime = (frames: number, fps = FPS) => {
  const seconds = Math.floor(frames / fps);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export const countMarkers = (narration: string) => parseNarration(narration).cues.length;
