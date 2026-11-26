// Talks to python/voice_worker.py, which keeps the voice (and speech checker) models loaded.
import {spawn, type ChildProcessWithoutNullStreams} from 'node:child_process';
import {createWriteStream, existsSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {PYTHON, STATE_DIR, ensureDir, p} from './paths.ts';

type Pending = {resolve: (v: any) => void; reject: (e: Error) => void};

let child: ChildProcessWithoutNullStreams | null = null;
let ready: Promise<void> | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

/** Work offline when the voice and speech-checker models are already downloaded (faster start, no network needed). */
const modelsCached = () => {
  const hub = process.env.HF_HUB_CACHE ?? path.join(process.env.HF_HOME ?? path.join(os.homedir(), '.cache', 'huggingface'), 'hub');
  return existsSync(path.join(hub, 'models--hexgrad--Kokoro-82M')) && existsSync(path.join(hub, 'models--Systran--faster-whisper-base.en'));
};

const start = () => {
  ensureDir(STATE_DIR);
  const log = createWriteStream(path.join(STATE_DIR, 'voice.log'), {flags: 'w'});
  child = spawn(PYTHON, ['-u', 'voice_worker.py'], {
    cwd: p('python'),
    env: {...process.env, PYTHONUTF8: '1', HF_HUB_DISABLE_SYMLINKS_WARNING: '1', TOKENIZERS_PARALLELISM: 'false',
      ...(modelsCached() ? {HF_HUB_OFFLINE: '1'} : {})},
    windowsHide: true,
  });
  const proc = child;
  child.stderr.pipe(log);
  let buffer = '';
  ready = new Promise((resolve, reject) => {
    proc.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      let nl: number;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        let msg: any;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (msg.ready) {
          resolve();
          continue;
        }
        const job = pending.get(msg.id);
        if (!job) continue;
        pending.delete(msg.id);
        if (msg.ok) job.resolve(msg.result);
        else job.reject(new Error(msg.error));
      }
    });
    proc.on('exit', (code) => {
      reject(new Error(`Voice engine stopped (code ${code}). See .studio/voice.log`));
      for (const job of pending.values()) job.reject(new Error(`Voice engine stopped (code ${code}). See .studio/voice.log`));
      pending.clear();
      if (child === proc) {
        child = null;
        ready = null;
      }
    });
  });
  ready.catch(() => {});
};

const call = async <T>(request: Record<string, unknown>): Promise<T> => {
  if (!child) start();
  await ready;
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {resolve, reject});
    child!.stdin.write(JSON.stringify({...request, id}) + '\n');
  });
};

export type BuiltScene = {durationInFrames: number; cues: Record<string, number>; words: {text: string; start: number; end: number}[]; mouth: number[]};

export const voice = {
  warm: () => call<{pong: boolean}>({cmd: 'ping'}),
  scene: (args: {narration: string; voice: string; speed: number; tail: number; fps: number; out: string}) =>
    call<BuiltScene>({cmd: 'scene', ...args}),
  preview: (args: {text: string; voice: string; speed: number; out: string}) => call<{seconds: number}>({cmd: 'preview', ...args}),
  transcribe: (file: string) => call<{words: {text: string; start: number; end: number; p: number}[]}>({cmd: 'transcribe', path: file}),
  stop: () => {
    if (!child) return;
    const proc = child;
    child = null;
    ready = null;
    proc.stdin.end();
    setTimeout(() => {
      if (proc.exitCode === null) proc.kill();
    }, 1500).unref();
  },
  get running() {
    return Boolean(child);
  },
};
