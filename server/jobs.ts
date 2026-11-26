// A small job queue with progress, cancel and live updates to the window.
import {emit} from './events.ts';

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'canceled';
export type Lane = 'work' | 'render';

export type Job = {
  id: string;
  lane: Lane;
  type: string;
  slug: string | null;
  title: string;
  status: JobStatus;
  progress: number;
  message: string;
  result: unknown;
  error: string | null;
  created: string;
  started: string | null;
  finished: string | null;
};

export type JobContext = {
  progress: (fraction: number, message?: string) => void;
  signal: AbortSignal;
};

type Entry = {job: Job; run: (ctx: JobContext) => Promise<unknown>; controller: AbortController};

const jobs = new Map<string, Entry>();
const queues: Record<Lane, Entry[]> = {work: [], render: []};
const busy: Record<Lane, boolean> = {work: false, render: false};
let counter = 0;

const publish = (job: Job) => emit('job', job);

export const listJobs = () =>
  [...jobs.values()].map((e) => e.job).sort((a, b) => b.created.localeCompare(a.created)).slice(0, 60);

export const getJob = (id: string) => jobs.get(id)?.job ?? null;

export const activeJobs = () => [...jobs.values()].filter((e) => e.job.status === 'running' || e.job.status === 'queued').map((e) => e.job);

export class Canceled extends Error {
  constructor() {
    super('Canceled');
  }
}

const pump = async (lane: Lane) => {
  if (busy[lane]) return;
  const entry = queues[lane].shift();
  if (!entry) return;
  busy[lane] = true;
  const {job} = entry;
  job.status = 'running';
  job.started = new Date().toISOString();
  publish(job);
  let lastSent = 0;
  const ctx: JobContext = {
    signal: entry.controller.signal,
    progress: (fraction, message) => {
      job.progress = Math.max(0, Math.min(1, fraction));
      if (message !== undefined) job.message = message;
      const now = Date.now();
      if (now - lastSent > 200) {
        lastSent = now;
        publish(job);
      }
    },
  };
  try {
    job.result = await entry.run(ctx);
    job.status = entry.controller.signal.aborted ? 'canceled' : 'done';
    job.progress = 1;
  } catch (error) {
    const aborted = entry.controller.signal.aborted || error instanceof Canceled;
    job.status = aborted ? 'canceled' : 'failed';
    job.error = aborted ? null : (error as Error).message ?? String(error);
    if (!aborted) console.error(`[job ${job.type}]`, error);
  } finally {
    job.finished = new Date().toISOString();
    busy[lane] = false;
    publish(job);
    trim();
    void pump(lane);
  }
};

const trim = () => {
  const done = [...jobs.values()].filter((e) => e.job.finished).sort((a, b) => b.job.created.localeCompare(a.job.created));
  for (const e of done.slice(80)) jobs.delete(e.job.id);
};

export const enqueue = (options: {lane: Lane; type: string; slug: string | null; title: string}, run: Entry['run']) => {
  const job: Job = {
    id: `j${Date.now().toString(36)}${(counter++).toString(36)}`,
    ...options,
    status: 'queued',
    progress: 0,
    message: 'Waiting…',
    result: null,
    error: null,
    created: new Date().toISOString(),
    started: null,
    finished: null,
  };
  const entry: Entry = {job, run, controller: new AbortController()};
  jobs.set(job.id, entry);
  queues[options.lane].push(entry);
  publish(job);
  void pump(options.lane);
  return job;
};

export const cancelJob = (id: string) => {
  const entry = jobs.get(id);
  if (!entry) return false;
  if (entry.job.status === 'queued') {
    queues[entry.job.lane] = queues[entry.job.lane].filter((e) => e !== entry);
    entry.job.status = 'canceled';
    entry.job.finished = new Date().toISOString();
    publish(entry.job);
    return true;
  }
  if (entry.job.status === 'running') {
    entry.controller.abort();
    entry.job.message = 'Stopping…';
    publish(entry.job);
    return true;
  }
  return false;
};

export const cancelAll = () => {
  for (const job of activeJobs()) cancelJob(job.id);
};
