// Projects on disk: load, save, version history, create, duplicate, delete.
import {cpSync, existsSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {newProject, newScene, upgradeProject} from '../src/project/catalog.ts';
import {resolveTimings, totalFrames, voiceKey, FPS} from '../src/project/timing.ts';
import type {Project, Timings} from '../src/project/types.ts';
import {emit} from './events.ts';
import {ensureDir, isSlug, p, paths} from './paths.ts';

const readJson = <T>(file: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
};

/** Write through a temp file, so a crash never leaves half a file. */
export const writeJsonAtomic = (file: string, value: unknown) => {
  ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  renameSync(tmp, file);
};

export const assertSlug = (slug: string) => {
  if (!isSlug(slug) || !existsSync(paths.video(slug))) throw Object.assign(new Error(`No video "${slug}"`), {status: 404});
};

/** Old hand-coded videos used script.json. Convert once to project.json. */
const migrate = (slug: string) => {
  const old = path.join(paths.video(slug), 'script.json');
  if (existsSync(paths.project(slug)) || !existsSync(old)) return;
  const script = readJson<any>(old, {scenes: []});
  const project: Project = {
    ...newProject(script.title ?? slug),
    voice: script.voice ?? 'af_heart',
    speed: script.speed ?? 1,
    captions: script.captions ?? true,
    scenes: script.scenes.map((s: any) => ({
      id: s.id,
      template: 'custom',
      narration: s.narration,
      props: {},
      host: {side: 'auto', mood: 'auto'},
      tail: s.tail ?? 0.6,
      chapter: s.id.charAt(0).toUpperCase() + s.id.slice(1),
      ...(s.manim ? {manim: s.manim} : {}),
    })),
  };
  writeJsonAtomic(paths.project(slug), project);
  renameSync(old, path.join(paths.video(slug), 'script.old.json'));
};

export const listSlugs = () => {
  const dir = p('videos');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, {withFileTypes: true})
    .filter((d) => d.isDirectory() && isSlug(d.name))
    .map((d) => {
      migrate(d.name);
      return d.name;
    })
    .filter((slug) => existsSync(paths.project(slug)));
};

export const loadProject = (slug: string): Project => {
  assertSlug(slug);
  migrate(slug);
  return upgradeProject(readJson(paths.project(slug), {}));
};

export const loadTimings = (slug: string): Timings => readJson(paths.timings(slug), {});
export const saveTimings = (slug: string, timings: Timings) => writeJsonAtomic(paths.timings(slug), timings);
export const loadData = (slug: string): unknown => readJson(paths.data(slug), null);
export const isCustom = (project: Project) => project.scenes.some((s) => s.template === 'custom');

// ---------- history ----------

type Snapshot = {savedAt: string; label: string; project: Project};

const MAX_SNAPSHOTS = 150;
const AUTO_SNAPSHOT_MS = 3 * 60 * 1000;

export const listHistory = (slug: string) => {
  const dir = paths.history(slug);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse()
    .map((file) => {
      const snap = readJson<Snapshot | null>(path.join(dir, file), null);
      return snap ? {id: file.replace(/\.json$/, ''), savedAt: snap.savedAt, label: snap.label, scenes: snap.project.scenes.length} : null;
    })
    .filter(Boolean);
};

export const snapshot = (slug: string, label: string, project = loadProject(slug)) => {
  const dir = ensureDir(paths.history(slug));
  const savedAt = new Date().toISOString();
  const id = savedAt.replace(/[:.]/g, '-');
  writeJsonAtomic(path.join(dir, `${id}.json`), {savedAt, label, project});
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  for (const f of files.slice(0, Math.max(0, files.length - MAX_SNAPSHOTS))) rmSync(path.join(dir, f), {force: true});
  return id;
};

const lastSnapshotTime = (slug: string) => {
  const dir = paths.history(slug);
  if (!existsSync(dir)) return 0;
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  return files.length ? statSync(path.join(dir, files[files.length - 1])).mtimeMs : 0;
};

export const restoreSnapshot = (slug: string, id: string) => {
  if (!/^[\w-]+$/.test(id)) throw new Error('Bad version id');
  const snap = readJson<Snapshot | null>(path.join(paths.history(slug), `${id}.json`), null);
  if (!snap) throw Object.assign(new Error('Version not found'), {status: 404});
  snapshot(slug, 'Before restoring an older version');
  saveProject(slug, upgradeProject(snap.project), {quiet: false});
  return loadProject(slug);
};

// ---------- save / create ----------

export const saveProject = (slug: string, project: Project, {quiet = false} = {}) => {
  assertSlug(slug);
  const clean = upgradeProject(project);
  const before = existsSync(paths.project(slug)) ? readFileSync(paths.project(slug), 'utf8') : '';
  const next = JSON.stringify(clean, null, 2) + '\n';
  if (before === next) return clean;
  if (before && Date.now() - lastSnapshotTime(slug) > AUTO_SNAPSHOT_MS) {
    snapshot(slug, 'Autosave', upgradeProject(JSON.parse(before)));
  }
  writeJsonAtomic(paths.project(slug), clean);
  if (!quiet) emit('project', {slug});
  return clean;
};

export const slugify = (title: string, language?: string) => {
  const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
    || (language === 'bn' ? 'bangla-video' : language === 'hi' ? 'hindi-video' : 'video');
  let slug = base;
  for (let i = 2; existsSync(paths.video(slug)) || slug === 'kit-showcase'; i++) slug = `${base}-${i}`;
  return slug;
};

export const createProject = (project: Project) => {
  const slug = slugify(project.title, project.language);
  ensureDir(paths.video(slug));
  if (!project.scenes.length && project.kind !== 'talking') project.scenes.push(project.kind === 'story' ? newScene('st-shot', '', {}) : newScene('title', undefined, {title: project.title, subtitle: ''}));
  writeJsonAtomic(paths.project(slug), upgradeProject(project));
  emit('projects', {});
  return slug;
};

export const duplicateProject = (slug: string) => {
  const project = loadProject(slug);
  if (isCustom(project)) throw new Error('Videos with hand-coded scenes cannot be duplicated here yet');
  const copy = createProject({...project, title: `${project.title} (copy)`});
  // A talking video needs its recording: copy it and point the copy at it.
  const media = path.join(paths.video(slug), 'media');
  if (project.kind === 'talking' && existsSync(media)) {
    cpSync(media, path.join(paths.video(copy), 'media'), {recursive: true});
    const fresh = loadProject(copy);
    if (fresh.source) fresh.source.file = fresh.source.file.replace(`videos/${slug}/`, `videos/${copy}/`);
    writeJsonAtomic(paths.project(copy), fresh);
  }
  return copy;
};

/** Move a video to videos/.trash, never delete for good. */
export const trashProject = (slug: string) => {
  assertSlug(slug);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = ensureDir(path.join(paths.trash(), `${slug}-${stamp}`));
  renameSync(paths.video(slug), path.join(dest, 'video'));
  // Voice files and other media can be made again; remove them so a new video with this name starts clean.
  rmSync(paths.media(slug), {recursive: true, force: true});
  if (existsSync(paths.code(slug))) {
    cpSync(paths.code(slug), path.join(dest, 'code'), {recursive: true});
    rmSync(paths.code(slug), {recursive: true, force: true});
  }
  emit('projects', {});
};

// ---------- summaries ----------

const fileInfo = (file: string) => (existsSync(file) ? statSync(file) : null);

export const exportsOf = (slug: string) => {
  const dir = paths.out(slug);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.(mp4|srt|txt|jpg|png)$/.test(f))
    .map((name) => {
      const s = statSync(path.join(dir, name));
      return {name, url: `/out/${slug}/${encodeURIComponent(name)}?v=${Math.round(s.mtimeMs)}`, size: s.size, modified: s.mtime.toISOString()};
    })
    .sort((a, b) => b.modified.localeCompare(a.modified));
};

export type Status = 'script' | 'voice' | 'ready' | 'draft' | 'final';

export const summary = (slug: string) => {
  const project = loadProject(slug);
  const built = loadTimings(slug);
  const timings = resolveTimings(project, built);
  const talking = project.kind === 'talking';
  const voiced = talking ? project.scenes.length : project.scenes.filter((s) => built[s.id]?.key === voiceKey(s, project)).length;
  const projectTime = fileInfo(paths.project(slug))?.mtimeMs ?? 0;
  const final = fileInfo(path.join(paths.out(slug), `${slug}.mp4`));
  const draft = fileInfo(path.join(paths.out(slug), `${slug}-draft.mp4`));
  const thumb = fileInfo(path.join(paths.out(slug), 'thumbnail.jpg'));
  let status: Status = voiced === 0 ? 'script' : voiced < project.scenes.length ? 'voice' : 'ready';
  if (talking && !project.source) status = 'script';
  if (status === 'ready' && draft && draft.mtimeMs >= projectTime) status = 'draft';
  if (status !== 'script' && status !== 'voice' && final && final.mtimeMs >= projectTime) status = 'final';
  return {
    slug,
    title: project.title,
    scenes: project.scenes.length,
    voiced,
    approved: project.scenes.filter((s) => s.approved).length,
    seconds: totalFrames(project, timings) / FPS,
    custom: isCustom(project),
    updated: new Date(projectTime).toISOString(),
    status,
    thumbnail: thumb ? `/out/${slug}/thumbnail.jpg?v=${Math.round(thumb.mtimeMs)}` : null,
    theme: project.theme,
    kind: project.kind ?? 'animated',
    language: project.language ?? 'en',
  };
};

export const listProjects = () =>
  listSlugs()
    .map((slug) => {
      try {
        return summary(slug);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => b!.updated.localeCompare(a!.updated));

/** src/generated/registry.ts imports every hand-coded video's scenes. */
export const writeRegistry = () => {
  const dir = p('src', 'videos');
  const slugs = existsSync(dir)
    ? readdirSync(dir, {withFileTypes: true}).filter((d) => d.isDirectory() && existsSync(path.join(dir, d.name, 'index.tsx'))).map((d) => d.name)
    : [];
  const lines = [
    '// Generated by the app (server/store.ts). Do not edit.',
    "import type {SceneMap} from '../kit/types';",
    ...slugs.map((s, i) => `import {scenes as s${i}} from '../videos/${s}';`),
    '',
    'export const customScenes: Record<string, SceneMap> = {',
    ...slugs.map((s, i) => `  '${s}': s${i},`),
    '};',
    '',
  ];
  const file = p('src', 'generated', 'registry.ts');
  const text = lines.join('\n');
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
    ensureDir(path.dirname(file));
    writeFileSync(file, text);
  }
};
