// Command-line access to the same pipeline the app uses.
// node server/cli.ts <list|prepare|stills|draft|render|check|thumbnail> [slug]
import {listProjects} from './store.ts';
import {checkPronunciation, prepare, renderStills, renderThumbnail, renderVideo} from './pipeline.ts';
import type {JobContext} from './jobs.ts';
import {voice} from './voice.ts';

const [command, slug] = process.argv.slice(2);

const ctx = (): JobContext => {
  let last = '';
  return {
    signal: new AbortController().signal,
    progress: (f, m) => {
      const line = `${String(Math.round(f * 100)).padStart(3)}%  ${m ?? ''}`;
      if (line !== last) console.log(line);
      last = line;
    },
  };
};

const commands: Record<string, () => Promise<unknown>> = {
  list: async () => console.table(listProjects().map((p) => ({slug: p!.slug, title: p!.title, scenes: p!.scenes, seconds: Math.round(p!.seconds), status: p!.status}))),
  prepare: () => prepare(slug, ctx()),
  stills: async () => console.log((await renderStills(slug, ctx())).stills.length, 'stills in out/' + slug + '/stills'),
  draft: async () => console.log(await renderVideo(slug, 'draft', ctx())),
  render: async () => console.log(await renderVideo(slug, 'final', ctx())),
  check: async () => console.log(JSON.stringify(await checkPronunciation(slug, ctx()), null, 1)),
  thumbnail: async () => console.log(await renderThumbnail(slug)),
};

if (!commands[command] || (command !== 'list' && !slug)) {
  console.error('Usage: npm run cli -- <list|prepare|stills|draft|render|check|thumbnail> <slug>');
  process.exit(1);
}

try {
  await commands[command]();
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  voice.stop();
}
