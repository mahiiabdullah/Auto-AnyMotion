// Talking videos: store the speaker's video, transcribe it, and split it into beats.
import {copyFileSync, createWriteStream, existsSync, linkSync, readdirSync, rmSync, statSync} from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
import {pipeline as pump} from 'node:stream/promises';
import {newScene} from '../src/project/catalog.ts';
import type {Layout, Project, ProjectScene, Source, SourceWord} from '../src/project/types.ts';
import {matching} from './align.ts';
import type {JobContext} from './jobs.ts';
import {Canceled} from './jobs.ts';
import {ensureDir, paths, publicPath} from './paths.ts';
import {loadSettings} from './settings.ts';
import {loadProject, saveProject} from './store.ts';
import {voice} from './voice.ts';

export const VIDEO_TYPES = /\.(mp4|mov|m4v|webm|mkv)$/i;

const findOriginal = (slug: string) => {
  const dir = path.join(paths.video(slug), 'media');
  if (!existsSync(dir)) return null;
  const name = readdirSync(dir).find((f) => /^source\./.test(f) && VIDEO_TYPES.test(f));
  return name ? path.join(dir, name) : null;
};

/** The renderer reads from public/. Link the original there (no copy on the same drive). */
export const ensureSourceLinked = (slug: string) => {
  const original = findOriginal(slug);
  if (!original) return null;
  const ext = path.extname(original).toLowerCase();
  const target = paths.sourcePublic(slug, ext);
  if (existsSync(target) && statSync(target).size === statSync(original).size) return target;
  ensureDir(path.dirname(target));
  rmSync(target, {force: true});
  try {
    linkSync(original, target);
  } catch {
    copyFileSync(original, target);
  }
  return target;
};

/** Save an uploaded video as the project's source. */
export const saveSource = async (slug: string, fileName: string, body: ReadableStream<Uint8Array>) => {
  const ext = path.extname(fileName).toLowerCase();
  if (!VIDEO_TYPES.test(ext)) throw new Error('Use an MP4, MOV, M4V, WEBM or MKV video');
  const dir = ensureDir(path.join(paths.video(slug), 'media'));
  for (const old of readdirSync(dir)) if (/^source\./.test(old)) rmSync(path.join(dir, old), {force: true});
  rmSync(path.join(paths.media(slug)), {recursive: true, force: true});
  const target = paths.sourceOriginal(slug, ext);
  await pump(Readable.fromWeb(body as any), createWriteStream(target));
  ensureSourceLinked(slug);
  return target;
};

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Fix the transcript's spelling with the speaker's own script: keep the spoken timing, use the script's words. */
export const correctWithScript = (words: SourceWord[], script: string): SourceWord[] => {
  const scriptWords = script.split(/\s+/).filter(Boolean);
  if (!scriptWords.length || !words.length) return words;
  const raw = matching(words.map((w) => norm(w.text)), scriptWords.map(norm));
  // Neighbouring differences (extra heard words next to unheard script words) are one misheard phrase.
  const ops: typeof raw = [];
  for (const op of raw) {
    const last = ops[ops.length - 1];
    if (op.type !== 'equal' && last && last.type !== 'equal') {
      last.a1 = op.a1;
      last.b1 = op.b1;
      last.type = last.a1 > last.a0 && last.b1 > last.b0 ? 'replace' : last.a1 > last.a0 ? 'delete' : 'insert';
    } else ops.push({...op});
  }
  // A single matching word between two differences ("you you Thanks" vs "Thanks for watching") belongs to them.
  for (let i = 1; i < ops.length - 1; i++) {
    const [prev, mid, next] = [ops[i - 1], ops[i], ops[i + 1]];
    if (mid.type === 'equal' && mid.a1 - mid.a0 === 1 && prev.type !== 'equal' && next.type !== 'equal') {
      ops.splice(i - 1, 3, {type: 'replace', a0: prev.a0, a1: next.a1, b0: prev.b0, b1: next.b1});
      i--;
    }
  }
  const out: SourceWord[] = [];
  for (const op of ops) {
    if (op.type === 'equal') {
      for (let k = 0; k < op.a1 - op.a0; k++) out.push({...words[op.a0 + k], text: scriptWords[op.b0 + k]});
    } else if (op.type === 'replace') {
      const span = words.slice(op.a0, op.a1);
      const fix = scriptWords.slice(op.b0, op.b1);
      // Only trust small differences (misheard words); long ones mean the speaker went off script.
      if (fix.length <= span.length * 2 + 2) {
        const start = span[0].start;
        const end = span[span.length - 1].end;
        fix.forEach((text, k) => out.push({text, start: start + ((end - start) * k) / fix.length, end: start + ((end - start) * (k + 1)) / fix.length}));
      } else out.push(...span);
    } else if (op.type === 'delete') out.push(...words.slice(op.a0, op.a1));
  }
  return out;
};

/** Sentences rebuilt from the (corrected) words, keeping the transcriber's sentence breaks. */
const sentencesOf = (words: SourceWord[], segments: Source['segments']) =>
  segments.map((seg) => {
    const inside = words.filter((w) => w.start >= seg.start - 0.05 && w.start < seg.end + 0.05);
    return {start: seg.start, end: seg.end, text: inside.length ? inside.map((w) => w.text).join(' ') : seg.text};
  });

/** Beat boundaries: the start of each group of sentences; the first beat starts at 0. */
export const beatsFromGroups = (project: Project, groups: {from: number; to: number; layout: Layout; template: string; props: Record<string, unknown>; reveal?: string[]; chapter?: string}[]): ProjectScene[] => {
  const source = project.source!;
  const segs = source.segments;
  const scenes: ProjectScene[] = [];
  groups.forEach((g, i) => {
    const start = i === 0 ? 0 : Math.max(0, segs[g.from].start - 0.12);
    const next = groups[i + 1];
    const end = next ? Math.max(start + 0.5, segs[next.from].start - 0.12) : source.duration;
    const spoken = source.words.filter((w) => (w.start + w.end) / 2 >= start && (w.start + w.end) / 2 < end);
    const scene = newScene(g.template, markReveal(spoken.map((w) => w.text), g.reveal ?? []), g.props);
    scene.clip = {start: Math.round(start * 1000) / 1000, end: Math.round(end * 1000) / 1000};
    scene.layout = g.layout;
    scene.tail = 0;
    if (g.chapter) scene.chapter = g.chapter;
    scenes.push(scene);
  });
  return scenes;
};

/** Put a "|" before the first occurrence (in order) of each reveal phrase. */
export const markReveal = (tokens: string[], phrases: string[]) => {
  const marks = new Set<number>();
  let from = 0;
  for (const phrase of phrases) {
    const want = String(phrase).split(/\s+/).map(norm).filter(Boolean);
    if (!want.length) continue;
    for (let i = from; i <= tokens.length - want.length; i++) {
      if (want.every((w, k) => norm(tokens[i + k]).startsWith(w) || w.startsWith(norm(tokens[i + k])) && norm(tokens[i + k]).length > 1)) {
        if (i > 0) marks.add(i);
        from = i + 1;
        break;
      }
    }
  }
  return tokens.map((t, i) => (marks.has(i) ? `| ${t}` : t)).join(' ');
};

/** Without AI: beats of about 8 to 14 seconds, all full screen with a headline on the first. */
export const simpleBeats = (project: Project) => {
  const segs = project.source!.segments;
  const groups: Parameters<typeof beatsFromGroups>[1] = [];
  let from = 0;
  for (let i = 0; i < segs.length; i++) {
    const long = segs[i].end - segs[from].start;
    if (long >= 8 || i === segs.length - 1) {
      groups.push({from, to: i, layout: 'full', template: groups.length ? 'tv-none' : 'tv-headline',
        props: groups.length ? {} : {kicker: '', title: project.title, subtitle: ''}});
      from = i + 1;
    }
  }
  if (!groups.length) groups.push({from: 0, to: 0, layout: 'full', template: 'tv-headline', props: {title: project.title}});
  return beatsFromGroups(project, groups);
};

/** Probe, transcribe and (optionally) correct the speaker's video; store it in the project. */
export const transcribeSource = async (slug: string, options: {script?: string}, ctx: Partial<JobContext>) => {
  const original = findOriginal(slug);
  if (!original) throw new Error('No video uploaded for this project');
  ensureSourceLinked(slug);
  ctx.progress?.(0.02, 'Checking the video');
  const info = await voice.probe(original);
  if (!info.audio) throw new Error('This video has no sound to transcribe');
  if (info.duration > 15 * 60) throw new Error('Use a video of 15 minutes or less');
  const project = loadProject(slug);
  const language = project.language ?? 'en';
  const model = loadSettings().voice.speechModel;
  ctx.progress?.(0.05, `Listening with Whisper ${model} (the first time downloads the model)…`);
  const result = await voice.transcribe(original, {model, language, prompt: (options.script ?? '').slice(0, 600)}, (done, total) =>
    ctx.progress?.(0.05 + 0.85 * Math.min(1, done / Math.max(1, total)), `Transcribing: ${Math.round(done)} of ${Math.round(total)} seconds`));
  if (ctx.signal?.aborted) throw new Canceled();
  let words: SourceWord[] = result.words.map(({text, start, end}) => ({text, start, end}));
  if (options.script?.trim()) words = correctWithScript(words, options.script);
  const ext = path.extname(original).toLowerCase();
  const source: Source = {
    file: publicPath(paths.sourcePublic(slug, ext)),
    name: path.basename(original),
    duration: info.duration,
    width: info.width,
    height: info.height,
    words,
    segments: sentencesOf(words, result.segments),
  };
  const fresh = loadProject(slug);
  fresh.source = source;
  saveProject(slug, fresh);
  ctx.progress?.(0.95, `Heard ${words.length} words`);
  return fresh;
};

export const sourceInfo = (slug: string) => {
  const original = findOriginal(slug);
  return original ? {name: path.basename(original), size: statSync(original).size} : null;
};

export const hasOriginal = (slug: string) => Boolean(findOriginal(slug));
