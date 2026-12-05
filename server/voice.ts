// Talks to the Python voice workers, which keep their models loaded:
//  - python/voice_worker.py (Kokoro voices, Whisper speech recognition, video probing) in .venv
//  - python/indic_worker.py (Bengali and Hindi Indic Parler voices) in .venv-indic, optional
//  - python/bangla_worker.py (Bangladeshi VITS and Piper voices) in .venv-bangla, optional
//  - python/banglabox_worker.py (BanglaBox actor voices that act emotions) in .venv-chatterbox, optional
//  - python/f5_worker.py (the same voices read by IndicF5_Bangladeshi, Bangladeshi accent) in .venv-f5, optional
import {spawn, type ChildProcessWithoutNullStreams} from 'node:child_process';
import {createWriteStream, existsSync, readFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {engineOf, type Voice} from '../src/project/catalog.ts';
import {BANGLA_PYTHON, CHATTERBOX_PYTHON, F5_PYTHON, INDIC_PYTHON, PYTHON, STATE_DIR, ensureDir, p} from './paths.ts';
import {loadSettings} from './settings.ts';

type Pending = {resolve: (v: any) => void; reject: (e: Error) => void; onLog?: (line: string) => void};

const hubDir = () => process.env.HF_HUB_CACHE ?? path.join(process.env.HF_HOME ?? path.join(os.homedir(), '.cache', 'huggingface'), 'hub');

/** Work offline when the usual models are downloaded (faster start). Missing ones are fetched on demand by the worker. */
const modelsCached = () =>
  existsSync(path.join(hubDir(), 'models--hexgrad--Kokoro-82M')) && existsSync(path.join(hubDir(), 'models--Systran--faster-whisper-base.en'));

export const indicInstalled = () => existsSync(INDIC_PYTHON);
export const indicModelCached = () => existsSync(path.join(hubDir(), 'models--ai4bharat--indic-parler-tts'));
export const banglaInstalled = () => existsSync(BANGLA_PYTHON);
/** A login made with `hf auth login` (the libraries use it automatically when no token is set in Settings). */
export const cliLogin = () => existsSync(path.join(process.env.HF_HOME ?? path.join(os.homedir(), '.cache', 'huggingface'), 'token'));
/** BanglaBox voices: the environment, the voice bank (scripts/voicebank.py) and the model. */
export const banglaboxInstalled = () => existsSync(CHATTERBOX_PYTHON) && existsSync(p('models', 'voicebank', 'voices.json'));
/** F5 voices: the environment and the voice bank (the model downloads on first use). */
export const f5Installed = () => existsSync(F5_PYTHON) && existsSync(p('models', 'voicebank', 'voices.json'));
const f5Cached = () => existsSync(path.join(hubDir(), 'models--actorcritic--IndicF5_Bangladeshi'));
/** Which engine reads the actor voices and your own voices: F5 when installed (most natural accent), else BanglaBox. */
export const actorEngine = (): 'f5' | 'bb' | false => (f5Installed() ? 'f5' : banglaboxInstalled() ? 'bb' : false);

/** Your own voices (scripts/myvoice.py), next to the actors. Ids f5:bn:my-<key> (or bb:bn:my-<key> without F5). */
export const myVoices = (): Voice[] => {
  const file = p('models', 'myvoices', 'voices.json');
  if (!existsSync(file)) return [];
  try {
    const list = JSON.parse(readFileSync(file, 'utf8')).voices as {id: string; name: string; gender: 'male' | 'female'}[];
    const f5 = f5Installed();
    return list.map((v) => ({id: f5 ? v.id.replace(/^bb:/, 'f5:') : v.id, name: v.name, gender: v.gender, accent: 'My voice', lang: 'bn',
      engine: f5 ? 'f5' : 'banglabox'}));
  } catch {
    return [];
  }
};
const banglaboxCached = () => existsSync(path.join(hubDir(), 'models--Banglabox--chatterbox-bangla-tts'));
const banglaModelCached = () => existsSync(path.join(hubDir(), 'models--EMTIAZZ--bangladeshi-bangla-tts-vits'));

class Worker {
  child: ChildProcessWithoutNullStreams | null = null;
  ready: Promise<void> | null = null;
  nextId = 1;
  pending = new Map<number, Pending>();
  /** The request being worked on, which receives progress lines from stderr. */
  current: number | null = null;

  name: string;
  python: () => string;
  script: string;
  env: () => Record<string, string>;

  constructor(name: string, python: () => string, script: string, env: () => Record<string, string>) {
    this.name = name;
    this.python = python;
    this.script = script;
    this.env = env;
  }

  start() {
    ensureDir(STATE_DIR);
    const log = createWriteStream(path.join(STATE_DIR, `${this.name}.log`), {flags: 'w'});
    const proc = spawn(this.python(), ['-u', this.script], {
      cwd: p('python'),
      env: {...process.env, PYTHONUTF8: '1', HF_HUB_DISABLE_SYMLINKS_WARNING: '1', TOKENIZERS_PARALLELISM: 'false', ...this.env()},
      windowsHide: true,
    });
    this.child = proc;
    let errBuffer = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      log.write(chunk);
      errBuffer += chunk.toString('utf8');
      let nl: number;
      while ((nl = errBuffer.indexOf('\n')) >= 0) {
        const line = errBuffer.slice(0, nl).trim();
        errBuffer = errBuffer.slice(nl + 1);
        const job = this.current === null ? undefined : this.pending.get(this.current);
        if (line && job?.onLog) job.onLog(line);
      }
    });
    let buffer = '';
    this.ready = new Promise((resolve, reject) => {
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
          const job = this.pending.get(msg.id);
          if (!job) continue;
          this.pending.delete(msg.id);
          this.current = this.pending.size ? Math.min(...this.pending.keys()) : null;
          if (msg.ok) job.resolve(msg.result);
          else job.reject(new Error(msg.error));
        }
      });
      proc.on('error', (e) => reject(e));
      proc.on('exit', (code) => {
        const error = new Error(`Voice engine stopped (code ${code}). See .studio/${this.name}.log`);
        reject(error);
        for (const job of this.pending.values()) job.reject(error);
        this.pending.clear();
        if (this.child === proc) {
          this.child = null;
          this.ready = null;
        }
      });
    });
    this.ready.catch(() => {});
  }

  async call<T>(request: Record<string, unknown>, onLog?: (line: string) => void): Promise<T> {
    if (!this.child) this.start();
    await this.ready;
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {resolve, reject, onLog});
      if (this.current === null) this.current = id;
      this.child!.stdin.write(JSON.stringify({...request, id}) + '\n');
    });
  }

  stop() {
    if (!this.child) return;
    const proc = this.child;
    this.child = null;
    this.ready = null;
    proc.stdin.end();
    setTimeout(() => {
      if (proc.exitCode === null) proc.kill();
    }, 1500).unref();
  }
}

const kokoro = new Worker('voice', () => PYTHON, 'voice_worker.py', (): Record<string, string> => (modelsCached() ? {HF_HUB_OFFLINE: '1'} : {}));
const indic = new Worker('indic-voice', () => INDIC_PYTHON, 'indic_worker.py', () => {
  const token = loadSettings().voice.hfToken;
  return {...(token ? {HF_TOKEN: token} : {}), ...(indicModelCached() ? {HF_HUB_OFFLINE: '1'} : {})};
});

const bangla = new Worker('bangla-voice', () => BANGLA_PYTHON, 'bangla_worker.py',
  (): Record<string, string> => (banglaModelCached() ? {HF_HUB_OFFLINE: '1'} : {}));

const banglabox = new Worker('banglabox-voice', () => CHATTERBOX_PYTHON, 'banglabox_worker.py',
  (): Record<string, string> => (banglaboxCached() ? {HF_HUB_OFFLINE: '1'} : {}));

const f5 = new Worker('f5-voice', () => F5_PYTHON, 'f5_worker.py',
  (): Record<string, string> => (f5Cached() ? {HF_HUB_OFFLINE: '1'} : {}));

const engineFor = (voiceId: string) => {
  const engine = engineOf(voiceId);
  if (engine === 'kokoro') return kokoro;
  if (engine === 'f5') {
    if (!f5Installed()) throw new Error('The F5 Bangladeshi voices are not installed yet. Run scripts\\setup-f5.ps1 once.');
    return f5;
  }
  if (engine === 'banglabox') {
    if (!banglaboxInstalled()) throw new Error('The BanglaBox voices are not installed yet. Run scripts\\setup-banglabox.ps1 once.');
    return banglabox;
  }
  if (engine === 'bangla') {
    if (!banglaInstalled()) throw new Error('The Bangladeshi voice is not installed yet. Run scripts\\setup-indic.ps1 once (see Settings).');
    return bangla;
  }
  if (!indicInstalled()) {
    throw new Error('Bengali/Hindi voices are not installed yet. Run scripts\\setup-indic.ps1 once (see Settings), or pick a Kokoro Hindi voice.');
  }
  if (!loadSettings().voice.hfToken && !indicModelCached() && !cliLogin()) {
    throw new Error('Add your Hugging Face token in Settings to download the Bengali/Hindi voice model.');
  }
  return indic;
};

export type BuiltScene = {durationInFrames: number; cues: Record<string, number>; words: {text: string; start: number; end: number}[]; mouth: number[]};
export type Transcript = {words: {text: string; start: number; end: number; p: number}[]; segments: {start: number; end: number; text: string}[]; duration: number};

export const voice = {
  warm: () => kokoro.call<{pong: boolean}>({cmd: 'ping'}),
  scene: (args: {narration: string; voice: string; emotion?: string; speed: number; tail: number; fps: number; out: string}, onLog?: (line: string) => void) =>
    engineFor(args.voice).call<BuiltScene>({cmd: 'scene', ...args}, onLog),
  preview: (args: {text: string; voice: string; emotion?: string; speed: number; out: string}) =>
    engineFor(args.voice).call<{seconds: number}>({cmd: 'preview', ...args}),
  /** Speech to text with word times. `model` 'base.en' (quick English check) or a multilingual Whisper model. */
  transcribe: (file: string, options: {model?: string; language?: string; prompt?: string} = {}, onProgress?: (done: number, total: number) => void) =>
    kokoro.call<Transcript>({cmd: 'transcribe', path: file, ...options}, (line) => {
      const m = /^progress ([\d.]+) ([\d.]+)/.exec(line);
      if (m && onProgress) onProgress(Number(m[1]), Number(m[2]));
    }),
  /** Where the speaker's face is, about once a second. */
  faces: (file: string) => kokoro.call<{faces: {t: number; x: number; y: number; h: number}[]}>({cmd: 'faces', path: file, step: 1}),
  /** Silences in the voice, [start, end] in seconds. */
  pauses: (file: string) => kokoro.call<{pauses: [number, number][]}>({cmd: 'pauses', path: file}),
  /** Noise removed, even volume, -16 LUFS, written as a WAV. */
  enhance: (file: string, out: string) => kokoro.call<{seconds: number}>({cmd: 'enhance', path: file, out}),
  probe: (file: string) => kokoro.call<{duration: number; width: number; height: number; codec: string; audio: boolean}>({cmd: 'probe', path: file}),
  stop: () => {
    kokoro.stop();
    indic.stop();
    bangla.stop();
    banglabox.stop();
    f5.stop();
  },
  get running() {
    return Boolean(kokoro.child || indic.child || bangla.child || banglabox.child || f5.child);
  },
};
