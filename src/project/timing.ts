// Narration parsing, voice keys and estimated timing. Pure functions (used in Node and in the browser).
import type {Project, ProjectScene, SceneTiming, Source, SourceWord, Timings, Word} from './types.ts';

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

/** The voice that says a scene: in story videos the speaking character's voice, otherwise the narrator's. */
export const voiceOf = (scene: ProjectScene, project: Project) => {
  if (project.kind !== 'story' || !scene.speaker) return project.voice;
  return project.cast?.find((c) => c.id === scene.speaker)?.voice || project.voice;
};

/** Character expression → the emotion the BanglaBox voices act (one reference clip per emotion). */
const EMOTION: Record<string, string> = {
  angry: 'angry', determined: 'angry', sad: 'sad', crying: 'sad', scared: 'fear', worried: 'fear', shocked: 'surprise',
  happy: 'happy', laugh: 'happy', love: 'happy', smirk: 'happy',
};

/**
 * How a story scene's line is said, from the speaker's face in the shot: the speaking character, or for narration
 * the cast member who shares the narrator's voice. 'neutral' when nobody matching is in the shot.
 */
export const emotionOf = (scene: ProjectScene, project: Project) => {
  if (project.kind !== 'story') return 'neutral';
  const who = scene.speaker || project.cast?.find((c) => c.voice === project.voice)?.id;
  const people = Array.isArray(scene.props?.people) ? (scene.props.people as {who?: string; expression?: string}[]) : [];
  const face = people.find((p) => p.who === who)?.expression;
  return (face && EMOTION[face]) || 'neutral';
};

/** Voices that act emotions: their audio depends on the emotion too. */
export const actsEmotion = (voiceId: string) => voiceId.startsWith('bb:') || voiceId.startsWith('f5:');

export const voiceKey = (scene: ProjectScene, project: Project) => {
  const id = voiceOf(scene, project);
  const parts = [VOICE_VERSION, scene.narration.trim(), id, project.speed, scene.tail];
  if (actsEmotion(id)) parts.push(emotionOf(scene, project));
  return hash(parts.join('\u0001'));
};

/** Frame size in pixels. Story videos can be vertical. */
export const frameSize = (project: Pick<Project, 'kind' | 'aspect'>) =>
  project.kind === 'story' && project.aspect === '9:16' ? {width: 1080, height: 1920} : {width: WIDTH, height: HEIGHT};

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

// ---------- talking videos ----------

/** A stretch of the source video, in seconds. */
export type Piece = {from: number; to: number};

/** Words spoken inside a beat's clip. */
export const wordsInClip = (source: Source | undefined, clip: {start: number; end: number} | undefined): SourceWord[] => {
  if (!source || !clip) return [];
  return source.words.filter((w) => (w.start + w.end) / 2 >= clip.start && (w.start + w.end) / 2 < clip.end);
};

/** The parts of the source a beat keeps. With `cutPauses` set, silences longer than that are removed. */
export const clipPieces = (scene: ProjectScene, source: Source | undefined, cutPauses = 0): Piece[] => {
  const clip = scene.clip;
  if (!clip || clip.end - clip.start < 0.05) return [];
  if (!cutPauses || !source) return [{from: clip.start, to: clip.end}];
  const words = wordsInClip(source, clip);
  if (!words.length) return [{from: clip.start, to: Math.min(clip.end, clip.start + cutPauses)}];
  const pad = 0.12;
  // Keep a little more room before a beat's first word: layout changes happen there, before the voice starts.
  const lead = 0.4;
  const pieces: Piece[] = [];
  let from = words[0].start - clip.start > cutPauses ? Math.max(clip.start, words[0].start - lead) : clip.start;
  for (let i = 0; i < words.length - 1; i++) {
    if (words[i + 1].start - words[i].end > cutPauses) {
      pieces.push({from, to: words[i].end + pad});
      from = words[i + 1].start - pad;
    }
  }
  const last = words[words.length - 1];
  pieces.push({from, to: clip.end - last.end > cutPauses ? Math.min(clip.end, last.end + pad * 2) : clip.end});
  return pieces.filter((x) => x.to - x.from > 0.05);
};

export const pieceFrames = (piece: Piece, fps = FPS) => Math.max(1, Math.round((piece.to - piece.from) * fps));

/** Source time (seconds) -> frame inside a beat; times inside a cut land on the cut. */
export const beatFrameOf = (pieces: Piece[], fps = FPS) => (t: number) => {
  let at = 0;
  for (const x of pieces) {
    if (t < x.from) return at;
    if (t <= x.to) return at + Math.round((t - x.from) * fps);
    at += pieceFrames(x, fps);
  }
  return at;
};

/** Frames a talking-video beat stays after its clip (`hold`, at most 10 seconds). */
export const holdFrames = (scene: ProjectScene, fps = FPS) => Math.round(Math.max(0, Math.min(10, Number(scene.hold) || 0)) * fps);

/** Timing of a talking-video beat, from the speaker's real word times. */
export const talkingTiming = (scene: ProjectScene, project: Project, fps = FPS): SceneTiming => {
  const pieces = clipPieces(scene, project.source, project.style?.cutPauses ?? 0);
  const durationInFrames = Math.max(1, pieces.reduce((n, x) => n + pieceFrames(x, fps), 0) + holdFrames(scene, fps));
  const toFrame = beatFrameOf(pieces, fps);
  const spoken = wordsInClip(project.source, scene.clip).map((w) => ({start: toFrame(w.start), end: toFrame(w.end)}));
  const {clean, cues} = parseNarration(scene.narration);
  const tokens = clean ? clean.split(' ') : [];
  // The narration is the transcript (maybe corrected); pair its words with the spoken ones by position.
  const words: Word[] = tokens.map((text, i) => {
    const j = tokens.length === spoken.length ? i : Math.min(spoken.length - 1, Math.floor((i * spoken.length) / tokens.length));
    const w = spoken[j];
    return {text, start: w?.start ?? 0, end: w?.end ?? 0};
  });
  const letterToWord: number[] = [];
  tokens.forEach((token, i) => {
    for (const c of token) if (isWordChar(c)) letterToWord.push(i);
  });
  const cueFrames: Record<string, number> = {};
  for (const cue of cues) {
    const w = words[letterToWord[cue.index] ?? tokens.length - 1];
    cueFrames[cue.name] = w ? w.start : durationInFrames - 1;
  }
  return {key: 'talking', durationInFrames, audio: null, cues: cueFrames, words, mouth: [], manim: null};
};

/** Use the built timing when it still matches the narration, otherwise estimate. */
export const resolveTimings = (project: Project, built: Timings): Timings => {
  const out: Timings = {};
  if (project.kind === 'talking') {
    for (const scene of project.scenes) out[scene.id] = talkingTiming(scene, project);
    return out;
  }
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
