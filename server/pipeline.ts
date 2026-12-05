// Building and rendering: data, voice, Manim clips, stills, video, captions, chapters, thumbnail.
import {execFile, spawn} from 'node:child_process';
import {copyFileSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {FPS, emotionOf, formatTime, hash, resolveTimings, stepFrames, voiceKey, voiceOf, sceneStarts} from '../src/project/timing.ts';
import type {Project, SceneTiming, Timings, VideoProps} from '../src/project/types.ts';
import {normalizeProps, templateById} from '../src/templates/specs.ts';
import type {JobContext} from './jobs.ts';
import {Canceled} from './jobs.ts';
import {PYTHON, ROOT, ensureDir, p, paths, publicPath} from './paths.ts';
import {loadSettings} from './settings.ts';
import {loadData, loadProject, loadTimings, saveTimings, writeRegistry} from './store.ts';
import {voice} from './voice.ts';
import {ensureSourceLinked} from './talking.ts';
import {emit} from './events.ts';
import {matching} from './align.ts';

const check = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new Canceled();
};

const run = (cmd: string, args: string[], options: {cwd?: string; env?: Record<string, string>; signal?: AbortSignal} = {}) =>
  new Promise<string>((resolve, reject) => {
    const child = spawn(cmd, args, {cwd: options.cwd ?? ROOT, env: {...process.env, PYTHONUTF8: '1', ...options.env}, windowsHide: true});
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    const abort = () => child.kill();
    options.signal?.addEventListener('abort', abort);
    child.on('error', reject);
    child.on('exit', (code) => {
      options.signal?.removeEventListener('abort', abort);
      if (options.signal?.aborted) reject(new Canceled());
      else if (code === 0) resolve(out);
      else reject(new Error(`${path.basename(args[0] ?? cmd)} failed:\n${(err || out).trim().split('\n').slice(-12).join('\n')}`));
    });
  });

// ---------- build: data, voice, manim ----------

const fileHash = (file: string) => (existsSync(file) ? hash(readFileSync(file, 'utf8')) : '');

export const runData = async (slug: string, signal?: AbortSignal) => {
  const script = path.join(paths.video(slug), 'data.py');
  if (!existsSync(script)) return null;
  const out = await run(PYTHON, [script], {signal});
  JSON.parse(out);
  ensureDir(paths.media(slug));
  writeFileSync(paths.data(slug), out);
  return JSON.parse(out);
};

/** Scenes whose voice is missing or out of date. */
export const staleScenes = (project: Project, timings: Timings) =>
  project.kind === 'talking' ? [] : project.scenes.filter((s) => {
    const t = timings[s.id];
    return !t || t.key !== voiceKey(s, project) || !t.audio || !existsSync(p('public', t.audio));
  });

export const voiceScenes = async (slug: string, ids: string[] | null, ctx?: Partial<JobContext>) => {
  const project = loadProject(slug);
  const timings = loadTimings(slug);
  const todo = staleScenes(project, timings).filter((s) => !ids || ids.includes(s.id));
  const audioDir = ensureDir(path.join(paths.media(slug), 'audio'));
  for (const [i, scene] of todo.entries()) {
    check(ctx?.signal);
    ctx?.progress?.(i / Math.max(1, todo.length), `Voicing scene ${project.scenes.indexOf(scene) + 1} of ${project.scenes.length}`);
    const key = voiceKey(scene, project);
    const file = path.join(audioDir, `${scene.id}-${key.slice(0, 10)}.wav`);
    const built = await voice.scene({narration: scene.narration, voice: voiceOf(scene, project), emotion: emotionOf(scene, project), speed: project.speed,
      tail: scene.tail, fps: FPS, out: file}, (line) => line.startsWith('take ') && ctx?.progress?.(i / Math.max(1, todo.length), `Voicing scene ${project.scenes.indexOf(scene) + 1} of ${project.scenes.length}: ${line}`));
    const fresh = loadTimings(slug);
    const old = fresh[scene.id];
    fresh[scene.id] = {key, audio: publicPath(file), ...built, manim: null};
    saveTimings(slug, fresh);
    if (old?.audio && old.audio !== publicPath(file)) rmSync(p('public', old.audio), {force: true});
    emit('timings', {slug, sceneId: scene.id});
  }
  ctx?.progress?.(1, todo.length ? `Voiced ${todo.length} scene${todo.length === 1 ? '' : 's'}` : 'Voice is up to date');
  return {voiced: todo.length};
};

export const renderManim = async (slug: string, ctx?: Partial<JobContext>) => {
  const project = loadProject(slug);
  const math = path.join(paths.video(slug), 'math.py');
  const scenes = project.scenes.filter((s) => s.manim);
  if (!scenes.length || !existsSync(math)) return;
  const codeKey = hash(fileHash(math) + fileHash(paths.data(slug)) + fileHash(p('python', 'manim_kit.py')));
  for (const scene of scenes) {
    check(ctx?.signal);
    const timings = loadTimings(slug);
    const t = timings[scene.id] as SceneTiming & {manimKey?: string};
    if (!t || t.key !== voiceKey(scene, project)) continue;
    const key = hash(codeKey + t.key).slice(0, 10);
    if (t.manimKey === key && t.manim && existsSync(p('public', t.manim))) continue;
    ctx?.progress?.(0.5, `Drawing math for scene ${project.scenes.indexOf(scene) + 1}`);
    const media = p('out', slug, 'manim');
    rmSync(media, {recursive: true, force: true});
    await run(PYTHON, ['-m', 'manim', 'render', '--format', 'webm', '-t', '--fps', String(FPS), '-r', '1920,1080',
      '--disable_caching', '-v', 'WARNING', '--media_dir', media, '-o', scene.id, math, scene.manim!], {
      signal: ctx?.signal,
      env: {PYTHONPATH: p('python'), STUDIO_SCENE: scene.id, STUDIO_TIMINGS: paths.timings(slug), STUDIO_DATA: paths.data(slug)},
    });
    const found = readdirSync(media, {recursive: true}).map(String).find((f) => path.basename(f) === `${scene.id}.webm` && !f.includes('partial'));
    if (!found) throw new Error(`Manim made no clip for scene ${scene.id}`);
    const dir = ensureDir(path.join(paths.media(slug), 'manim'));
    const dest = path.join(dir, `${scene.id}-${key}.webm`);
    copyFileSync(path.join(media, found), dest);
    const fresh = loadTimings(slug);
    if (t.manim && t.manim !== publicPath(dest)) rmSync(p('public', t.manim), {force: true});
    fresh[scene.id] = {...fresh[scene.id], manim: publicPath(dest), manimKey: key} as SceneTiming;
    saveTimings(slug, fresh);
  }
};

/** Everything a render needs: data, voice and math clips, all up to date. */
export const prepare = async (slug: string, ctx?: Partial<JobContext>) => {
  ctx?.progress?.(0, 'Checking data');
  if (loadProject(slug).kind === 'talking') ensureSourceLinked(slug);
  await runData(slug, ctx?.signal);
  await voiceScenes(slug, null, {
    signal: ctx?.signal,
    progress: (f, m) => ctx?.progress?.(0.05 + f * 0.8, m),
  });
  await renderManim(slug, {signal: ctx?.signal, progress: (_f, m) => ctx?.progress?.(0.9, m)});
  ctx?.progress?.(1, 'Ready');
};

export const videoProps = (slug: string): VideoProps => {
  const project = loadProject(slug);
  return {slug, project, timings: resolveTimings(project, loadTimings(slug)), data: loadData(slug)};
};

// ---------- Remotion ----------

let bundled: {url: string; stamp: string} | null = null;
let bundling: Promise<string> | null = null;

const sourceStamp = () => {
  let latest = 0;
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else latest = Math.max(latest, statSync(full).mtimeMs);
    }
  };
  walk(p('src'));
  return String(latest);
};

/**
 * The bundle holds a copy of public/ taken when it was built. Copy in files made since
 * (new voices, Manim clips, uploads), so a render never misses them.
 */
const syncPublic = (bundleDir: string) => {
  const walk = (rel: string) => {
    const src = p('public', rel);
    for (const entry of readdirSync(src, {withFileTypes: true})) {
      const childRel = path.join(rel, entry.name);
      if (entry.isDirectory()) {
        if (rel === '' && entry.name === 'cache') continue;
        walk(childRel);
        continue;
      }
      const from = p('public', childRel);
      const to = path.join(bundleDir, 'public', childRel);
      const a = statSync(from);
      const b = existsSync(to) ? statSync(to) : null;
      if (!b || b.size !== a.size || b.mtimeMs < a.mtimeMs) {
        ensureDir(path.dirname(to));
        copyFileSync(from, to);
      }
    }
  };
  walk('');
};

/** The Remotion bundle, rebuilt only when files in src/ changed. */
export const getBundle = async (onProgress?: (f: number) => void) => {
  writeRegistry();
  const stamp = sourceStamp();
  if (bundled && bundled.stamp === stamp) {
    syncPublic(bundled.url);
    return bundled.url;
  }
  if (bundling) return bundling;
  bundling = (async () => {
    const {bundle} = await import('@remotion/bundler');
    const url = await bundle({entryPoint: p('src', 'index.ts'), publicDir: p('public'), onProgress: (n) => onProgress?.(n / 100)});
    bundled = {url, stamp};
    return url;
  })().finally(() => {
    bundling = null;
  });
  return bundling;
};

const chromium = () => ({gl: 'angle' as const});

const selectStudio = async (serveUrl: string, inputProps: VideoProps) => {
  const {selectComposition} = await import('@remotion/renderer');
  return selectComposition({serveUrl, id: 'studio', inputProps, chromiumOptions: chromium(), logLevel: 'error'});
};

const cancelOn = async (signal?: AbortSignal) => {
  const {makeCancelSignal} = await import('@remotion/renderer');
  const {cancelSignal, cancel} = makeCancelSignal();
  signal?.addEventListener('abort', () => cancel());
  return cancelSignal;
};

export const renderVideo = async (slug: string, quality: 'draft' | 'final', ctx: JobContext) => {
  await prepare(slug, {signal: ctx.signal, progress: (f, m) => ctx.progress(f * 0.15, m)});
  check(ctx.signal);
  ctx.progress(0.15, 'Preparing the renderer');
  const serveUrl = await getBundle((f) => ctx.progress(0.15 + f * 0.05, 'Preparing the renderer'));
  const props = videoProps(slug);
  const composition = await selectStudio(serveUrl, props);
  const {renderMedia} = await import('@remotion/renderer');
  const settings = loadSettings();
  const out = ensureDir(paths.out(slug));
  const name = quality === 'draft' ? `${slug}-draft.mp4` : `${slug}.mp4`;
  const tmp = path.join(out, `.${name}.part.mp4`);
  const began = Date.now();
  await renderMedia({
    serveUrl, composition, inputProps: props, codec: 'h264', outputLocation: tmp, chromiumOptions: chromium(),
    concurrency: settings.render.concurrency, scale: quality === 'draft' ? 0.5 : 1,
    crf: quality === 'draft' ? 28 : settings.render.crf, imageFormat: 'jpeg', jpegQuality: quality === 'draft' ? 75 : 95,
    cancelSignal: await cancelOn(ctx.signal), logLevel: 'error',
    onProgress: ({progress, renderedFrames}) => {
      const elapsed = (Date.now() - began) / 1000;
      const eta = progress > 0.03 ? Math.round((elapsed / progress) * (1 - progress)) : null;
      ctx.progress(0.2 + progress * 0.78,
        `Rendering frame ${renderedFrames} of ${composition.durationInFrames}${eta !== null ? ` · about ${formatEta(eta)} left` : ''}`);
    },
  });
  const final = path.join(out, name);
  rmSync(final, {force: true});
  copyFileSync(tmp, final);
  rmSync(tmp, {force: true});
  writeExtras(slug);
  if (quality === 'final') await renderThumbnail(slug, ctx.signal).catch(() => {});
  const seconds = Math.round((Date.now() - began) / 1000);
  ctx.progress(1, `Done in ${formatEta(seconds)}`);
  emit('projects', {});
  return {file: name, url: `/out/${slug}/${name}`, seconds};
};

const formatEta = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`);

/** Frames worth checking: just after each reveal step, and near each scene's end. */
export const checkFrames = (props: VideoProps) => {
  const starts = sceneStarts(props.project, props.timings);
  return props.project.scenes.flatMap((scene, index) => {
    const t = props.timings[scene.id];
    const steps = scene.template === 'custom'
      ? Object.values(t.cues)
      : stepFrames(t, templateById(scene.template).steps(normalizeProps(scene.template, scene.props)));
    const local = [...new Set([...steps.map((f) => Math.min(f + 22, t.durationInFrames - 1)), Math.max(0, t.durationInFrames - 10)])]
      .sort((a, b) => a - b);
    return local.map((f) => ({sceneId: scene.id, index, frame: starts[scene.id] + f, local: f}));
  });
};

export const renderStills = async (slug: string, ctx: JobContext, sceneId?: string) => {
  ctx.progress(0, 'Preparing the renderer');
  const serveUrl = await getBundle((f) => ctx.progress(f * 0.2, 'Preparing the renderer'));
  const props = videoProps(slug);
  const composition = await selectStudio(serveUrl, props);
  const {renderStill, openBrowser} = await import('@remotion/renderer');
  const dir = ensureDir(path.join(paths.out(slug), 'stills'));
  const shots = checkFrames(props).filter((s) => !sceneId || s.sceneId === sceneId);
  if (!sceneId) for (const f of readdirSync(dir)) rmSync(path.join(dir, f), {force: true});
  else for (const f of readdirSync(dir).filter((f) => f.includes(`-${sceneId}-`))) rmSync(path.join(dir, f), {force: true});
  const browser = await openBrowser('chrome', {chromiumOptions: chromium(), logLevel: 'error'});
  const files: {sceneId: string; frame: number; url: string}[] = [];
  try {
    for (const [i, shot] of shots.entries()) {
      check(ctx.signal);
      ctx.progress(0.2 + (0.8 * i) / shots.length, `Still ${i + 1} of ${shots.length}`);
      const name = `${String(shot.index + 1).padStart(2, '0')}-${shot.sceneId}-${String(shot.local).padStart(4, '0')}.jpg`;
      await renderStill({serveUrl, composition, inputProps: props, frame: shot.frame, output: path.join(dir, name), imageFormat: 'jpeg',
        jpegQuality: 85, scale: 0.5, chromiumOptions: chromium(), puppeteerInstance: browser, logLevel: 'error'});
      files.push({sceneId: shot.sceneId, frame: shot.local, url: `/out/${slug}/stills/${name}?v=${Date.now()}`});
    }
  } finally {
    await browser.close({silent: true});
  }
  return {stills: files};
};

export const listStills = (slug: string) => {
  const dir = path.join(paths.out(slug), 'stills');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /\.(jpg|png)$/.test(f)).sort().map((name) => {
    const [, sceneId, frame] = name.replace(/\.\w+$/, '').match(/^\d+-(.+)-(\d+)$/) ?? [];
    return {sceneId, frame: Number(frame), url: `/out/${slug}/stills/${name}?v=${Math.round(statSync(path.join(dir, name)).mtimeMs)}`};
  });
};

export const renderThumbnail = async (slug: string, signal?: AbortSignal) => {
  check(signal);
  const serveUrl = await getBundle();
  const props = videoProps(slug);
  if (props.project.kind === 'story') {
    // Story videos get a designed thumbnail: the main character big, with bold words.
    const {renderStill, selectComposition} = await import('@remotion/renderer');
    const composition = await selectComposition({serveUrl, id: 'story-thumb', inputProps: props, chromiumOptions: chromium(), logLevel: 'error'});
    const output = path.join(ensureDir(paths.out(slug)), 'thumbnail.jpg');
    await renderStill({serveUrl, composition, inputProps: props, frame: 0, output, imageFormat: 'jpeg', jpegQuality: 92, chromiumOptions: chromium(), logLevel: 'error'});
    emit('projects', {});
    return output;
  }
  const composition = await selectStudio(serveUrl, props);
  const first = props.project.scenes[0];
  if (!first) return null;
  const t = props.timings[first.id];
  const steps = first.template === 'custom' ? Object.values(t.cues) : stepFrames(t, templateById(first.template).steps(normalizeProps(first.template, first.props)));
  const frame = Math.min(t.durationInFrames - 12, Math.max(45, ...steps.map((s) => s + 30)));
  const {renderStill} = await import('@remotion/renderer');
  const output = path.join(ensureDir(paths.out(slug)), 'thumbnail.jpg');
  await renderStill({serveUrl, composition, inputProps: props, frame, output, imageFormat: 'jpeg', jpegQuality: 90, scale: 2 / 3,
    chromiumOptions: chromium(), logLevel: 'error'});
  emit('projects', {});
  return output;
};

// ---------- captions, chapters ----------

const srtTime = (frames: number) => {
  const ms = Math.round((frames / FPS) * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};

export const writeExtras = (slug: string) => {
  const {project, timings} = videoProps(slug);
  const starts = sceneStarts(project, timings);
  const cues: string[] = [];
  let n = 1;
  for (const scene of project.scenes) {
    const words = timings[scene.id].words;
    let group: typeof words = [];
    const flush = () => {
      if (!group.length) return;
      const from = starts[scene.id] + group[0].start;
      const to = starts[scene.id] + group[group.length - 1].end + 2;
      cues.push(`${n++}\n${srtTime(from)} --> ${srtTime(to)}\n${group.map((w) => w.text).join(' ')}\n`);
      group = [];
    };
    for (const word of words) {
      group.push(word);
      if (group.map((w) => w.text).join(' ').length > 38 || /[.!?]$/.test(word.text)) flush();
    }
    flush();
  }
  const out = ensureDir(paths.out(slug));
  writeFileSync(path.join(out, `${slug}.srt`), cues.join('\n'));
  const chapters = project.scenes
    .map((s, i) => ({at: starts[s.id], name: s.chapter?.trim() || (i === 0 ? 'Intro' : '')}))
    .filter((c) => c.name);
  if (chapters.length && chapters[0].at !== 0) chapters.unshift({at: 0, name: 'Intro'});
  const lines = [project.title, '', 'Chapters:', ...chapters.map((c) => `${formatTime(c.at)} ${c.name}`), ''];
  writeFileSync(path.join(out, 'chapters.txt'), lines.join('\n'));
  const pub = project.publish;
  if (project.kind === 'story' && pub) {
    const text = [
      'Title ideas:', ...pub.titles.map((t, i) => `${i + 1}. ${t}`), '',
      'Description:', pub.description, '',
      pub.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' '), '',
      `Thumbnail text: ${pub.thumbText}`, '',
    ].join('\n');
    writeFileSync(path.join(out, 'publish.txt'), text);
  }
};

// ---------- pronunciation check ----------

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Transcribe each voiced scene and list words the voice probably said wrong. */
export const checkPronunciation = async (slug: string, ctx: JobContext) => {
  const project = loadProject(slug);
  const timings = loadTimings(slug);
  const results: {sceneId: string; issues: {expected: string; heard: string; frame: number}[]}[] = [];
  const voiced = project.scenes.filter((s) => timings[s.id]?.key === voiceKey(s, project) && timings[s.id].audio);
  for (const [i, scene] of voiced.entries()) {
    check(ctx.signal);
    ctx.progress(i / voiced.length, `Listening to scene ${project.scenes.indexOf(scene) + 1}${i === 0 ? ' (first run loads the speech model)' : ''}`);
    const t = timings[scene.id];
    // English uses the small English model; Bengali and Hindi need a multilingual one.
    const lang = project.language ?? 'en';
    const {words: heard} = await voice.transcribe(p('public', t.audio!), lang === 'en' ? {} : {model: loadSettings().voice.speechModel, language: lang});
    const expected = t.words.map((w) => ({text: w.text, key: norm(w.text), frame: w.start})).filter((w) => w.key);
    const got = heard.map((w) => norm(w.text)).filter(Boolean);
    const issues: {expected: string; heard: string; frame: number}[] = [];
    // Align expected words with heard words; report replaced or dropped words.
    for (const op of matching(expected.map((w) => w.key), got)) {
      if (op.type === 'equal') continue;
      const span = expected.slice(op.a0, op.a1);
      if (!span.length) continue;
      const said = got.slice(op.b0, op.b1).join(' ');
      if (span.length === 1 && soundsAlike(span[0].key, said.replace(/ /g, ''))) continue;
      issues.push({expected: span.map((w) => w.text).join(' '), heard: said || '(missing)', frame: span[0].frame});
    }
    results.push({sceneId: scene.id, issues});
  }
  const report = {checked: new Date().toISOString(), scenes: results};
  writeFileSync(path.join(ensureDir(paths.out(slug)), 'check.json'), JSON.stringify(report, null, 1));
  ctx.progress(1, `${results.reduce((n, r) => n + r.issues.length, 0)} possible problems`);
  return report;
};

/** Numbers and spellings Whisper writes differently ("2" vs "two") should not count as mistakes. */
const soundsAlike = (a: string, b: string) => {
  if (a === b) return true;
  if (/\d/.test(a) || /\d/.test(b)) return true;
  if (Math.abs(a.length - b.length) > 2) return false;
  let diff = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) diff++;
  return diff <= 1 && a.length > 4;
};

export const loadCheck = (slug: string) => {
  const file = path.join(paths.out(slug), 'check.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
};

export const openInExplorer = (target: string) => {
  if (process.platform === 'win32') execFile('explorer.exe', existsSync(target) && statSync(target).isFile() ? [`/select,${target}`] : [target]);
  else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [path.dirname(target)]);
};
