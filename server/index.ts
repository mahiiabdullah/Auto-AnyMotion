// Animation Studio backend: API + the app's pages, on http://127.0.0.1:4747 only.
import {execFile} from 'node:child_process';
import {createReadStream, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {getRequestListener} from '@hono/node-server';
import {Hono} from 'hono';
import {streamSSE} from 'hono/streaming';
import {BANGLABOX_NARRATOR, DEFAULT_STYLE, F5_NARRATOR, DEFAULT_VOICE, newProject, newScene, voiceLanguage} from '../src/project/catalog.ts';
import {GENRES, genreMusic, storyOf} from '../src/story/options.ts';
import {hash} from '../src/project/timing.ts';
import type {Aspect, DesignPreset, Genre, Language, Project, StoryLook} from '../src/project/types.ts';
import {aiStatus, chooseProvider, planFromScript, planFromTopic, planTalking, pullModel, splitScript, suggestBeat, suggestScene} from './ai.ts';
import {subscribe} from './events.ts';
import {planStory, publishPack, storyIdeas, suggestStoryScene} from './story.ts';
import {activeJobs, cancelAll, cancelJob, enqueue, getJob, listJobs} from './jobs.ts';
import {PYTHON, ROOT, STATE_DIR, ensureDir, insideRoot, p, paths, publicPath} from './paths.ts';
import {checkPronunciation, getBundle, listStills, loadCheck, openInExplorer, renderStills, renderThumbnail, renderVideo, voiceScenes, runData, renderManim} from './pipeline.ts';
import {loadSettings, publicSettings, updateSettings} from './settings.ts';
import {
  assertSlug, createProject, duplicateProject, exportsOf, listHistory, listProjects, loadData, loadProject, loadTimings,
  restoreSnapshot, saveProject, snapshot, summary, trashProject, writeRegistry,
} from './store.ts';
import {actorEngine, banglaInstalled, banglaboxInstalled, cliLogin, f5Installed, indicInstalled, indicModelCached, myVoices, voice} from './voice.ts';
import {analyzeSource, beatsFromGroups, ensureSourceLinked, hasOriginal, markReveal, needsAnalysis, saveSource, simpleBeats, sourceInfo, transcribeSource} from './talking.ts';

const PREFERRED_PORT = Number(process.env.STUDIO_PORT ?? 17470);
const LOCK = path.join(STATE_DIR, 'server.json');
const app = new Hono().basePath('/api');

app.onError((error, c) => {
  const status = (error as {status?: number}).status ?? 500;
  if (status >= 500) console.error(error);
  return c.json({error: error.message}, status as 500);
});

app.get('/health', (c) => c.json({ok: true, jobs: activeJobs().length}));

app.get('/events', (c) =>
  streamSSE(c, async (stream) => {
    const off = subscribe((event, data) => {
      void stream.writeSSE({event, data: JSON.stringify(data)});
    });
    stream.onAbort(() => {
      off();
    });
    await stream.writeSSE({event: 'hello', data: '{}'});
    while (!stream.aborted) {
      await stream.sleep(15000);
      await stream.writeSSE({event: 'ping', data: '{}'});
    }
    off();
  }),
);

// ---------- library & settings ----------

const listFiles = (kind: 'images' | 'music') => {
  const dir = ensureDir(paths.library(kind));
  return readdirSync(dir)
    .filter((f) => (kind === 'images' ? /\.(png|jpe?g|webp|gif|svg)$/i : /\.(mp3|wav|ogg|m4a)$/i).test(f))
    .map((name) => ({name: name.replace(/^builtin-/, '').replace(/\.\w+$/, '').replace(/[-_]/g, ' '), path: publicPath(path.join(dir, name)),
      builtin: name.startsWith('builtin-'), size: statSync(path.join(dir, name)).size}));
};

app.get('/library', (c) => c.json({music: listFiles('music'), images: listFiles('images')}));

app.post('/library/upload', async (c) => {
  const kind = c.req.query('kind') === 'music' ? 'music' : 'images';
  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) return c.json({error: 'No file'}, 400);
  const ok = kind === 'images' ? /\.(png|jpe?g|webp|gif|svg)$/i : /\.(mp3|wav|ogg|m4a)$/i;
  if (!ok.test(file.name)) return c.json({error: 'This file type is not supported'}, 400);
  if (file.size > 80 * 1024 * 1024) return c.json({error: 'The file is larger than 80 MB'}, 400);
  const safe = file.name.replace(/[^\w.-]+/g, '-').replace(/^builtin-/, '').toLowerCase();
  const target = path.join(ensureDir(paths.library(kind)), safe);
  writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  return c.json({path: publicPath(target)});
});

app.get('/settings', (c) => c.json(publicSettings(loadSettings())));
app.put('/settings', async (c) => c.json(publicSettings(updateSettings(await c.req.json()))));

// ---------- projects ----------

app.get('/projects', (c) => c.json(listProjects()));

app.post('/projects', async (c) => {
  const body = await c.req.json<{title?: string; mode: 'blank' | 'script' | 'ai-script' | 'ai-topic' | 'talking' | 'story'; text?: string; minutes?: number;
    genre?: string; aspect?: string; storyLook?: string; series?: string; narrator?: string;
    voice?: string; character?: 'human' | 'robot'; theme?: Project['theme']; language?: Language; context?: string; tag?: string;
    accent?: string; look?: 'light' | 'dark'; cutPauses?: number; preset?: string}>();
  const s = loadSettings();
  const language: Language = ['en', 'bn', 'hi'].includes(body.language ?? '') ? body.language! : 'en';
  const title = (body.title ?? '').trim() || 'Untitled video';
  const chosenVoice = body.voice && voiceLanguage(body.voice) === language ? body.voice
    : language === 'en' ? s.defaults.voice : language === 'bn' && f5Installed() ? F5_NARRATOR : language === 'bn' && banglaboxInstalled() ? BANGLABOX_NARRATOR : DEFAULT_VOICE[language];
  const base = newProject(title, {voice: chosenVoice, character: body.character ?? s.defaults.character,
    theme: body.theme ?? s.defaults.theme});
  base.language = language;
  const text = (body.text ?? '').trim();
  if (body.mode === 'talking') {
    const style = {...DEFAULT_STYLE, tag: (body.tag ?? '').slice(0, 60), accent: /^#[0-9a-f]{6}$/i.test(body.accent ?? '') ? body.accent! : DEFAULT_STYLE.accent,
      look: body.look === 'dark' ? 'dark' as const : 'light' as const, cutPauses: Math.max(0, Math.min(2, Number(body.cutPauses) || 0)),
      preset: (['clean', 'midnight', 'neon', 'paper', 'gradient', 'blueprint'].includes(body.preset ?? '') ? body.preset : 'clean') as DesignPreset};
    return c.json({slug: createProject({...base, kind: 'talking', style, context: (body.context ?? '').slice(0, 2000), captions: true, sfx: true})});
  }
  if (body.mode === 'story') {
    // A story video: AI writes the cast, shots and publish pack from an idea, or an empty story to fill by hand.
    const genre = (GENRES.some((g) => g.id === body.genre) ? body.genre : 'drama') as Genre;
    const aspect: Aspect = body.aspect === '9:16' ? '9:16' : '16:9';
    const look: StoryLook | undefined = body.storyLook === 'marker' || body.storyLook === 'flat' ? body.storyLook : undefined;
    const storyBase = {...base, kind: 'story' as const, aspect, captions: true, sfx: true, music: {track: base.music.track ?? genreMusic(genre), volume: Math.min(base.music.volume, 0.12)}};
    if (!text) {
      return c.json({slug: createProject({...storyBase, story: {...storyOf({}), genre, look: look ?? GENRES.find((g) => g.id === genre)!.look}, cast: [],
        scenes: [newScene('st-shot', '', {})]})});
    }
    const job = enqueue({lane: 'work', type: 'ai', slug: null, title: `Writing the story “${title}”`}, async (ctx) => {
      const plan = await planStory({idea: text, genre, lang: language, minutes: Math.max(0.5, Math.min(5, body.minutes ?? 1.5)), aspect, look, series: body.series}, ctx);
      const narrator = plan.cast.find((m) => m.id === body.narrator);
      const slug = createProject({...storyBase, title: body.title?.trim() || plan.title, scenes: plan.scenes, cast: plan.cast, story: plan.story, publish: plan.publish,
        voice: narrator?.voice || storyBase.voice});
      return {slug};
    });
    return c.json({job});
  }
  if (body.mode === 'blank') return c.json({slug: createProject(base)});
  if (body.mode === 'script') {
    if (!text) return c.json({error: 'Paste a script first'}, 400);
    return c.json({slug: createProject({...base, scenes: splitScript(title, text)})});
  }
  if (!text) return c.json({error: body.mode === 'ai-topic' ? 'Describe the topic first' : 'Paste a script first'}, 400);
  const job = enqueue({lane: 'work', type: 'ai', slug: null, title: `Planning “${title}” with AI`}, async (ctx) => {
    const plan = body.mode === 'ai-topic'
      ? await planFromTopic(text, Math.max(1, Math.min(10, body.minutes ?? 3)), ctx, language)
      : await planFromScript(title, text, ctx, language);
    const slug = createProject({...base, title: body.title?.trim() || plan.title, scenes: plan.scenes});
    return {slug};
  });
  return c.json({job});
});

app.get('/projects/:slug', (c) => {
  const slug = c.req.param('slug');
  const project = loadProject(slug);
  if (project.kind === 'talking') ensureSourceLinked(slug);
  return c.json({slug, project, timings: loadTimings(slug), data: loadData(slug), summary: summary(slug), exports: exportsOf(slug),
    stills: listStills(slug), check: loadCheck(slug)});
});

app.put('/projects/:slug', async (c) => {
  const slug = c.req.param('slug');
  const {project} = await c.req.json<{project: Project}>();
  saveProject(slug, project, {quiet: true});
  return c.json({ok: true, summary: summary(slug)});
});

app.delete('/projects/:slug', (c) => {
  trashProject(c.req.param('slug'));
  writeRegistry();
  return c.json({ok: true});
});

app.post('/projects/:slug/duplicate', (c) => c.json({slug: duplicateProject(c.req.param('slug'))}));

app.get('/projects/:slug/history', (c) => {
  assertSlug(c.req.param('slug'));
  return c.json(listHistory(c.req.param('slug')));
});
app.post('/projects/:slug/history', async (c) => {
  const slug = c.req.param('slug');
  const {label} = await c.req.json<{label?: string}>().catch(() => ({label: ''}));
  return c.json({id: snapshot(slug, label?.trim() || 'Saved version')});
});
app.post('/projects/:slug/history/:id/restore', (c) => c.json({project: restoreSnapshot(c.req.param('slug'), c.req.param('id'))}));

const projectJob = (slug: string, type: string, title: string, lane: 'work' | 'render', run: Parameters<typeof enqueue>[1]) => {
  assertSlug(slug);
  const existing = activeJobs().find((j) => j.slug === slug && j.type === type);
  if (existing && type !== 'voice') return existing;
  return enqueue({lane, type, slug, title}, run);
};

app.post('/projects/:slug/voice', async (c) => {
  const slug = c.req.param('slug');
  const {sceneIds} = await c.req.json<{sceneIds?: string[]}>().catch(() => ({sceneIds: undefined}));
  const title = sceneIds?.length === 1 ? 'Voicing a scene' : 'Voicing scenes';
  return c.json({job: projectJob(slug, 'voice', title, 'work', async (ctx) => {
    await runData(slug, ctx.signal);
    const result = await voiceScenes(slug, sceneIds ?? null, ctx);
    await renderManim(slug, ctx);
    return result;
  })});
});

app.post('/projects/:slug/render', async (c) => {
  const slug = c.req.param('slug');
  const {quality} = await c.req.json<{quality: 'draft' | 'final'}>();
  const q = quality === 'final' ? 'final' : 'draft';
  return c.json({job: projectJob(slug, `render-${q}`, q === 'final' ? 'Final render (1080p)' : 'Draft render (540p)', 'render',
    (ctx) => renderVideo(slug, q, ctx))});
});

app.post('/projects/:slug/stills', async (c) => {
  const slug = c.req.param('slug');
  const {sceneId} = await c.req.json<{sceneId?: string}>().catch(() => ({sceneId: undefined}));
  return c.json({job: projectJob(slug, 'stills', 'Rendering check stills', 'render', (ctx) => renderStills(slug, ctx, sceneId))});
});

app.post('/projects/:slug/check', (c) => {
  const slug = c.req.param('slug');
  return c.json({job: projectJob(slug, 'check', 'Checking pronunciation', 'work', async (ctx) => {
    await voiceScenes(slug, null, {signal: ctx.signal, progress: (f, m) => ctx.progress(f * 0.3, m)});
    return checkPronunciation(slug, {signal: ctx.signal, progress: (f, m) => ctx.progress(0.3 + f * 0.7, m)});
  })});
});

app.post('/projects/:slug/thumbnail', (c) => {
  const slug = c.req.param('slug');
  return c.json({job: projectJob(slug, 'thumbnail', 'Making a thumbnail', 'render', async (ctx) => ({file: await renderThumbnail(slug, ctx.signal)}))});
});

app.post('/projects/:slug/ai/scene', async (c) => {
  const slug = c.req.param('slug');
  const {narration, instruction} = await c.req.json<{narration: string; instruction?: string}>();
  const project = loadProject(slug);
  return c.json({job: enqueue({lane: 'work', type: 'ai-scene', slug, title: 'AI is choosing visuals'},
    async (ctx) => {
      if (project.kind === 'story') return suggestStoryScene(project, narration, instruction ?? '', ctx);
      if (project.kind !== 'talking') return suggestScene(narration, instruction ?? '', ctx, project.language);
      const beat = await suggestBeat(narration, instruction ?? '', ctx, project.language);
      const tokens = narration.replace(/\|/g, ' ').split(/\s+/).filter(Boolean);
      return {layout: beat.layout, template: beat.template, props: beat.props, narration: markReveal(tokens, beat.reveal)};
    })});
});

// ---------- talking videos ----------

/** Upload the speaker's video as the raw request body (?name=talk.mp4). */
app.put('/projects/:slug/source', async (c) => {
  const slug = c.req.param('slug');
  assertSlug(slug);
  const body = c.req.raw.body;
  if (!body) return c.json({error: 'No video received'}, 400);
  await saveSource(slug, c.req.query('name') ?? 'video.mp4', body);
  return c.json({ok: true, source: sourceInfo(slug)});
});

/** Transcribe the uploaded video (if needed) and plan its beats, with AI or simply. */
app.post('/projects/:slug/talking/build', async (c) => {
  const slug = c.req.param('slug');
  const {script, useAi, retranscribe} = await c.req.json<{script?: string; useAi?: boolean; retranscribe?: boolean}>().catch(() => ({} as never));
  if (!hasOriginal(slug)) return c.json({error: 'Upload a video first'}, 400);
  return c.json({job: projectJob(slug, 'talking', 'Preparing the talking video', 'work', async (ctx) => {
    let project = loadProject(slug);
    if (!project.source?.words.length || retranscribe) {
      project = await transcribeSource(slug, {script}, {signal: ctx.signal, progress: (f, m) => ctx.progress(f * 0.7, m)});
    }
    if (!project.source?.words.length) throw new Error('No speech was found in this video');
    if (retranscribe || needsAnalysis(project)) {  // face track, clean voice, exact pauses (before planning: beats use them)
      await analyzeSource(slug, {signal: ctx.signal, progress: (f, m) => ctx.progress(0.7 + f * 0.05, m)});
      project = loadProject(slug);
    }
    let note = '';
    if (useAi !== false && await chooseProvider()) {
      try {
        const groups = await planTalking(project, {signal: ctx.signal, progress: (f, m) => ctx.progress(0.7 + f * 0.28, m)});
        project.scenes = beatsFromGroups(project, groups);
      } catch (error) {
        if (ctx.signal.aborted) throw error;
        note = `AI planning failed (${(error as Error).message}); made simple beats instead.`;
        project.scenes = simpleBeats(project);
      }
    } else project.scenes = simpleBeats(project);
    saveProject(slug, project);
    return {beats: project.scenes.length, note};
  })});
});

/** Re-plan an existing talking video with AI (the current version is saved first). */
app.post('/projects/:slug/talking/plan', async (c) => {
  const slug = c.req.param('slug');
  return c.json({job: projectJob(slug, 'talking-plan', 'AI is planning the edit', 'work', async (ctx) => {
    const project = loadProject(slug);
    if (!project.source?.segments.length) throw new Error('Transcribe the video first');
    snapshot(slug, 'Before AI re-plan', project);
    project.scenes = beatsFromGroups(project, await planTalking(project, ctx));
    saveProject(slug, project);
    return {beats: project.scenes.length};
  })});
});

app.get('/voice/status', (c) => {
  const s = loadSettings();
  return c.json({indicInstalled: indicInstalled(), indicModelCached: indicModelCached(), hasHfToken: Boolean(s.voice.hfToken) || cliLogin(), banglaInstalled: banglaInstalled(), banglaboxInstalled: banglaboxInstalled(), f5Installed: f5Installed(), actors: actorEngine()});
});

app.get('/voice/mine', (c) => c.json(actorEngine() ? myVoices() : []));

app.post('/projects/:slug/open', async (c) => {
  const slug = c.req.param('slug');
  assertSlug(slug);
  const {what, file} = await c.req.json<{what: 'out' | 'video' | 'code' | 'file'; file?: string}>();
  const target = what === 'out' ? ensureDir(paths.out(slug)) : what === 'code' ? paths.code(slug)
    : what === 'file' && file ? path.join(paths.out(slug), path.basename(file)) : paths.video(slug);
  if (!insideRoot(target) || !existsSync(target)) return c.json({error: 'Not found'}, 404);
  openInExplorer(target);
  return c.json({ok: true});
});

// ---------- voice preview, jobs, AI ----------

app.post('/voice/preview', async (c) => {
  const {voice: id, text, speed} = await c.req.json<{voice: string; text: string; speed?: number}>();
  if (!/^[a-z]{2}_[a-z]+$/.test(id) && !/^(indic|bd):(bn|hi):[A-Za-z]+$/.test(id) && !/^piper:bn:\d{1,2}$/.test(id) && !/^(bb|f5):bn:([mf]\d{1,2}|my-[a-z0-9-]+)$/.test(id)) return c.json({error: 'Unknown voice'}, 400);
  const lang = voiceLanguage(id);
  const sample = (text || (lang === 'bn' ? 'নমস্কার! আমি এই ভিডিওর ধারাভাষ্যকার।' : lang === 'hi' ? 'नमस्ते! मैं इस वीडियो का सूत्रधार हूँ।'
    : 'Hi! I will be your narrator for this video.')).slice(0, 400);
  const name = `${hash(`${id}|${speed ?? 1}|${sample}`)}.wav`;
  const file = path.join(ensureDir(p('public', 'cache', 'voices')), name);
  if (!existsSync(file)) await voice.preview({text: sample, voice: id, speed: speed ?? 1, out: file});
  return c.json({url: `/${publicPath(file)}`});
});

app.get('/jobs', (c) => c.json(listJobs()));
app.get('/jobs/:id', (c) => c.json(getJob(c.req.param('id'))));
app.post('/jobs/:id/cancel', (c) => c.json({ok: cancelJob(c.req.param('id'))}));

app.get('/ai/status', async (c) => c.json(await aiStatus()));
app.post('/story/ideas', async (c) => {
  const body = await c.req.json<{genre?: string; topic?: string; language?: Language}>();
  const genre = (GENRES.some((g) => g.id === body.genre) ? body.genre : 'drama') as Genre;
  const language: Language = ['en', 'bn', 'hi'].includes(body.language ?? '') ? body.language! : 'en';
  return c.json({job: enqueue({lane: 'work', type: 'ai', slug: null, title: 'Thinking of story ideas'},
    async (ctx) => ({ideas: await storyIdeas(genre, (body.topic ?? '').slice(0, 500), language, ctx)}))});
});
app.post('/projects/:slug/ai/publish', (c) => {
  const slug = c.req.param('slug');
  return c.json({job: enqueue({lane: 'work', type: 'ai', slug, title: 'Writing titles and description'}, async (ctx) => {
    const project = loadProject(slug);
    const publish = await publishPack(project, ctx);
    saveProject(slug, {...loadProject(slug), publish});
    return {publish};
  })});
});
app.post('/ai/pull', async (c) => {
  const {model} = await c.req.json<{model: string}>();
  if (!/^[\w.:/-]+$/.test(model)) return c.json({error: 'Bad model name'}, 400);
  return c.json({job: enqueue({lane: 'work', type: 'pull', slug: null, title: `Downloading ${model}`}, (ctx) => pullModel(model, ctx))});
});

// ---------- serving ----------

const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.srt': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.wav': 'audio/wav',
  '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.mkv': 'video/x-matroska', '.mp3': 'audio/mpeg',
};

/** Serve a file from `dir` with Range support (seeking in video and audio). */
const serveFile = (req: http.IncomingMessage, res: http.ServerResponse, prefix: string, dir: string) => {
  const rel = decodeURIComponent(new URL(req.url!, 'http://x').pathname.slice(prefix.length));
  const file = path.join(dir, rel);
  if (!insideRoot(file) || !file.startsWith(dir) || !existsSync(file) || !statSync(file).isFile()) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  const size = statSync(file).size;
  const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  const download = new URL(req.url!, 'http://x').searchParams.has('download');
  const headers: Record<string, string | number> = {'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-cache'};
  if (download) headers['content-disposition'] = `attachment; filename="${path.basename(file)}"`;
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : size - Number(range[2]);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, {...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1});
    createReadStream(file, {start, end}).pipe(res);
  } else {
    res.writeHead(200, {...headers, 'content-length': size});
    createReadStream(file).pipe(res);
  }
};

/** Only this computer may use the app (also blocks DNS-rebinding tricks). */
const allowed = (req: http.IncomingMessage) => {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '');
  if (!['127.0.0.1', 'localhost'].includes(host)) return false;
  const origin = req.headers.origin;
  return !origin || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
};

/** If the app is already running, reuse it instead of starting a second copy. */
const existing = async () => {
  try {
    const {port} = JSON.parse(readFileSync(LOCK, 'utf8'));
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, {signal: AbortSignal.timeout(1500)});
    return res.ok ? port as number : null;
  } catch {
    return null;
  }
};

/** Listen on the first free port from PREFERRED_PORT (Windows reserves changing port ranges). */
const listen = (server: http.Server) => new Promise<number>((resolve, reject) => {
  let port = PREFERRED_PORT;
  const attempt = () => {
    server.once('error', (error: NodeJS.ErrnoException) => {
      if ((error.code === 'EACCES' || error.code === 'EADDRINUSE') && port < PREFERRED_PORT + 40) {
        port += 1;
        attempt();
      } else reject(error);
    });
    server.listen(port, '127.0.0.1', () => resolve(port));
  };
  attempt();
});

/** Built-in music and story sounds are generated, not shipped: make any that are missing (after an update, say) in the background. */
const makeBuiltinSounds = () => {
  const jobs: [string, string][] = [['scripts/music.py', p('public', 'library', 'music', 'builtin-pulse-documentary.wav')],
    ['scripts/sfx.py', p('public', 'sfx', 'story', 'thunder.wav')]];
  for (const [script, marker] of jobs) {
    if (existsSync(marker) || !existsSync(PYTHON)) continue;
    execFile(PYTHON, [p(script)], {cwd: ROOT}, (err) => console.log(err ? `Could not make ${script}: ${err.message}` : `Made the sounds from ${script}`));
  }
};

const main = async () => {
  const running = await existing();
  if (running) {
    console.log(`STUDIO_READY http://127.0.0.1:${running} (already running)`);
    return;
  }
  writeRegistry();
  ensureDir(p('public', 'library', 'images'));
  ensureDir(p('public', 'library', 'music'));
  makeBuiltinSounds();
  const api = getRequestListener(app.fetch);
  let vite: Awaited<ReturnType<typeof import('vite').createServer>> | null = null;
  const server = http.createServer((req, res) => {
    if (!allowed(req)) {
      res.statusCode = 403;
      return res.end('Forbidden');
    }
    const url = req.url ?? '/';
    if (url.startsWith('/api/')) return void api(req, res);
    if (url.startsWith('/out/')) return serveFile(req, res, '/out/', p('out'));
    // Files the app makes while running (voices, recordings, previews): Vite only knows public files from startup.
    if (url.startsWith('/videos/')) return serveFile(req, res, '/videos/', p('public', 'videos'));
    if (url.startsWith('/cache/')) return serveFile(req, res, '/cache/', p('public', 'cache'));
    if (!vite) {
      res.statusCode = 503;
      return res.end('Starting…');
    }
    vite.middlewares(req, res, () => {
      res.statusCode = 404;
      res.end('Not found');
    });
  });
  const {createServer} = await import('vite');
  vite = await createServer({
    configFile: false,
    root: p('app'),
    publicDir: p('public'),
    appType: 'spa',
    logLevel: 'warn',
    clearScreen: false,
    cacheDir: p('node_modules', '.vite-app'),
    oxc: {jsx: {runtime: 'automatic', importSource: 'react'}},
    server: {middlewareMode: true, hmr: {server}, fs: {allow: [ROOT]}, watch: {ignored: ['**/out/**', '**/.studio/**', '**/videos/**', '**/public/videos/**', '**/.venv/**']}},
    resolve: {dedupe: ['react', 'react-dom', 'three', 'remotion']},
    optimizeDeps: {
      entries: [p('app', 'index.html')],
      include: ['react', 'react-dom', 'react-dom/client', 'remotion', '@remotion/player', '@remotion/three', 'three', '@react-three/fiber',
        '@react-three/drei', 'katex', 'zustand', '@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities', 'lucide-react'],
    },
  });
  const port = await listen(server);
  ensureDir(STATE_DIR);
  writeFileSync(LOCK, JSON.stringify({pid: process.pid, port}));
  console.log(`STUDIO_READY http://127.0.0.1:${port}`);
  // Warm up slow parts in the background so the first use is quick.
  setTimeout(() => {
    voice.warm().catch(() => {});
    getBundle().catch((e) => console.error('Bundle failed:', e.message));
  }, 1500);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    cancelAll();
    voice.stop();
    rmSync(LOCK, {force: true});
    setTimeout(() => process.exit(0), 2500).unref();
    await vite?.close().catch(() => {});
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('disconnect', shutdown);
  process.stdin.on('end', () => {
    if (process.env.STUDIO_PARENT) void shutdown();
  });
};

void main();
