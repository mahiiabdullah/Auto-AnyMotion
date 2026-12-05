import {existsSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const p = (...parts: string[]) => path.join(ROOT, ...parts);

export const PYTHON = process.platform === 'win32' ? p('.venv', 'Scripts', 'python.exe') : p('.venv', 'bin', 'python');
export const BANGLA_PYTHON = process.platform === 'win32' ? p('.venv-bangla', 'Scripts', 'python.exe') : p('.venv-bangla', 'bin', 'python');
export const F5_PYTHON = process.platform === 'win32' ? p('.venv-f5', 'Scripts', 'python.exe') : p('.venv-f5', 'bin', 'python');
export const CHATTERBOX_PYTHON = process.platform === 'win32' ? p('.venv-chatterbox', 'Scripts', 'python.exe') : p('.venv-chatterbox', 'bin', 'python');
export const INDIC_PYTHON = process.platform === 'win32' ? p('.venv-indic', 'Scripts', 'python.exe') : p('.venv-indic', 'bin', 'python');
export const STATE_DIR = p('.studio');

export const paths = {
  video: (slug: string) => p('videos', slug),
  project: (slug: string) => p('videos', slug, 'project.json'),
  history: (slug: string) => p('videos', slug, '.history'),
  code: (slug: string) => p('src', 'videos', slug),
  media: (slug: string) => p('public', 'videos', slug),
  timings: (slug: string) => p('public', 'videos', slug, 'timings.json'),
  data: (slug: string) => p('public', 'videos', slug, 'data.json'),
  out: (slug: string) => p('out', slug),
  /** The original talking video (kept with the project), and the copy the renderer reads. */
  sourceOriginal: (slug: string, ext: string) => p('videos', slug, 'media', `source${ext}`),
  sourcePublic: (slug: string, ext: string) => p('public', 'videos', slug, `source${ext}`),
  trash: () => p('videos', '.trash'),
  library: (kind: 'images' | 'music') => p('public', 'library', kind),
};

export const isSlug = (slug: string) => /^[a-z0-9][a-z0-9-]{0,60}$/.test(slug) && slug !== 'kit-showcase';

export const ensureDir = (dir: string) => {
  if (!existsSync(dir)) mkdirSync(dir, {recursive: true});
  return dir;
};

/** Forward slashes, relative to the public folder: what staticFile() expects. */
export const publicPath = (file: string) => path.relative(p('public'), file).split(path.sep).join('/');

/** True when `file` is inside the project folder (blocks ../ tricks). */
export const insideRoot = (file: string) => {
  const rel = path.relative(ROOT, path.resolve(ROOT, file));
  return !rel.startsWith('..') && !path.isAbsolute(rel);
};
