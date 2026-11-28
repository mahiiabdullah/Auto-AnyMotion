// Narration helpers for the editor: words, reveal markers and voice freshness.
import {estimateTiming, resolveTimings, voiceKey} from '../../src/project/timing';
import type {Project, ProjectScene, SceneTiming, Timings} from '../../src/project/types';

export type Token = {text: string; marker: boolean; start: number; end: number};

const MARKER = /\{\{\s*[\w-]+\s*\}\}|\|/g;

/** Split narration into words and markers, with their positions in the text. */
export const tokenize = (narration: string): Token[] => {
  const tokens: Token[] = [];
  const re = new RegExp(`${MARKER.source}|[^\\s|{]+(?:\\{(?!\\{)[^\\s|]*)*`, 'g');
  for (const m of narration.matchAll(re)) {
    tokens.push({text: m[0], marker: /^(\||\{\{)/.test(m[0]), start: m.index, end: m.index + m[0].length});
  }
  return tokens;
};

export const wordsOf = (narration: string) => tokenize(narration).filter((t) => !t.marker);

/** Indexes of words that have a marker right before them. */
export const markedWords = (narration: string) => {
  const marked = new Set<number>();
  let word = 0;
  let pending = false;
  for (const t of tokenize(narration)) {
    if (t.marker) pending = true;
    else {
      if (pending) marked.add(word);
      pending = false;
      word++;
    }
  }
  return marked;
};

/** Add or remove a reveal marker before word `index`. */
export const toggleMarker = (narration: string, index: number) => {
  const tokens = tokenize(narration);
  let word = -1;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].marker) continue;
    word++;
    if (word !== index) continue;
    const prev = tokens[i - 1];
    if (prev?.marker) {
      const before = narration.slice(0, prev.start).replace(/[ \t]+$/, '');
      const after = narration.slice(prev.end).replace(/^[ \t]+/, '');
      return before && after ? `${before} ${after}` : before + after;
    }
    const at = tokens[i].start;
    return `${narration.slice(0, at)}| ${narration.slice(at)}`;
  }
  return narration;
};

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Start/end frames for each narration word, from the voice when available. */
export const wordTimes = (scene: ProjectScene, project: Project, timing: SceneTiming) => {
  const words = wordsOf(scene.narration);
  const spoken = timing.words;
  const guess = estimateTiming(scene, project).words;
  if (spoken.length === words.length) return spoken.map((w) => ({start: w.start, end: w.end}));
  // Different word splits: match by text in order, fall back to the estimate.
  const scale = timing.durationInFrames / Math.max(1, estimateTiming(scene, project).durationInFrames);
  let j = 0;
  return words.map((w, i) => {
    const target = norm(w.text);
    for (let k = j; k < Math.min(spoken.length, j + 4); k++) {
      if (norm(spoken[k].text).startsWith(target) || target.startsWith(norm(spoken[k].text))) {
        j = k + 1;
        return {start: spoken[k].start, end: spoken[k].end};
      }
    }
    const g = guess[i] ?? {start: 0, end: 0};
    return {start: Math.round(g.start * scale), end: Math.round(g.end * scale)};
  });
};

/** True when a scene's voice must be made again. Talking videos use the speaker's own voice, so never. */
export const isStale = (scene: ProjectScene, project: Project, built: Timings) =>
  project.kind !== 'talking' && built[scene.id]?.key !== voiceKey(scene, project);

export const staleIds = (project: Project, built: Timings) => project.scenes.filter((s) => isStale(s, project, built)).map((s) => s.id);

export const resolved = resolveTimings;
