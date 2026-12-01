import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {DEFAULT_SETTINGS} from '../src/project/catalog.ts';
import type {Character, ThemeName} from '../src/project/types.ts';
import {STATE_DIR, ensureDir} from './paths.ts';

export type AiProvider = 'auto' | 'puku' | 'gemini' | 'local' | 'off';

export type Settings = {
  ai: {
    provider: AiProvider;
    geminiKey: string;
    geminiModel: string;
    ollamaUrl: string;
    ollamaModel: string;
    /** Puku AI (puku.sh): Anthropic-compatible API, key sent as x-api-key. Never sent to the window. */
    pukuKey: string;
    pukuModel: string;
  };
  defaults: {voice: string; character: Character; theme: ThemeName};
  render: {concurrency: number; crf: number};
  voice: {
    /** Hugging Face Read token, for the gated Bengali/Hindi voice model. Never sent to the window. */
    hfToken: string;
    /** Whisper model for talking videos: 'large-v3-turbo' (accurate), 'medium', 'small' (fast). */
    speechModel: string;
  };
};

const FILE = path.join(STATE_DIR, 'settings.json');

const DEFAULTS: Settings = {
  ai: {provider: 'auto', geminiKey: '', geminiModel: '', ollamaUrl: 'http://127.0.0.1:11434', ollamaModel: '', pukuKey: '', pukuModel: 'puku-ai-2.8'},
  defaults: {...DEFAULT_SETTINGS},
  render: {concurrency: 4, crf: 18},
  voice: {hfToken: '', speechModel: 'large-v3-turbo'},
};

export const SPEECH_MODELS = ['large-v3-turbo', 'medium', 'small'];

export const loadSettings = (): Settings => {
  if (!existsSync(FILE)) return structuredClone(DEFAULTS);
  try {
    const raw = JSON.parse(readFileSync(FILE, 'utf8'));
    return {
      ai: {...DEFAULTS.ai, ...raw.ai},
      defaults: {...DEFAULTS.defaults, ...raw.defaults},
      render: {...DEFAULTS.render, ...raw.render},
      voice: {...DEFAULTS.voice, ...raw.voice},
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
};

export const saveSettings = (next: Settings) => {
  ensureDir(STATE_DIR);
  writeFileSync(FILE, JSON.stringify(next, null, 2));
};

/** Settings safe to send to the window: the API key is never sent back. */
export const publicSettings = (s: Settings) => ({
  ...s,
  ai: {...s.ai, geminiKey: '', hasGeminiKey: Boolean(s.ai.geminiKey), geminiKeyHint: s.ai.geminiKey ? `…${s.ai.geminiKey.slice(-4)}` : '',
    pukuKey: '', hasPukuKey: Boolean(s.ai.pukuKey), pukuKeyHint: s.ai.pukuKey ? `…${s.ai.pukuKey.slice(-4)}` : ''},
  voice: {...s.voice, hfToken: '', hasHfToken: Boolean(s.voice.hfToken), hfTokenHint: s.voice.hfToken ? `…${s.voice.hfToken.slice(-4)}` : ''},
});

/** Apply changes from the window. An empty key means "keep the current key". */
export const updateSettings = (patch: any) => {
  const current = loadSettings();
  const next: Settings = {
    ai: {...current.ai, ...(patch.ai ?? {})},
    defaults: {...current.defaults, ...(patch.defaults ?? {})},
    render: {...current.render, ...(patch.render ?? {})},
    voice: {...current.voice, ...(patch.voice ?? {})},
  };
  if (!patch.voice?.hfToken) next.voice.hfToken = current.voice.hfToken;
  if (patch.voice?.clearHfToken) next.voice.hfToken = '';
  next.voice.hfToken = String(next.voice.hfToken ?? '').trim();
  if (!SPEECH_MODELS.includes(next.voice.speechModel)) next.voice.speechModel = DEFAULTS.voice.speechModel;
  next.voice = {hfToken: next.voice.hfToken, speechModel: next.voice.speechModel};
  if (patch.ai && (patch.ai.geminiKey === '' || patch.ai.geminiKey === undefined)) next.ai.geminiKey = current.ai.geminiKey;
  if (patch.ai?.clearGeminiKey) next.ai.geminiKey = '';
  if (patch.ai && !patch.ai.pukuKey) next.ai.pukuKey = current.ai.pukuKey;
  if (patch.ai?.clearPukuKey) next.ai.pukuKey = '';
  next.ai.pukuKey = String(next.ai.pukuKey ?? '').trim();
  delete (next.ai as any).clearPukuKey;
  delete (next.ai as any).hasPukuKey;
  delete (next.ai as any).pukuKeyHint;
  delete (next.ai as any).clearGeminiKey;
  delete (next.ai as any).hasGeminiKey;
  delete (next.ai as any).geminiKeyHint;
  next.render.concurrency = Math.max(1, Math.min(12, Math.round(Number(next.render.concurrency) || 4)));
  next.render.crf = Math.max(14, Math.min(30, Math.round(Number(next.render.crf) || 18)));
  saveSettings(next);
  return next;
};
