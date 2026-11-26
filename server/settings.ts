import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {DEFAULT_SETTINGS} from '../src/project/catalog.ts';
import type {Character, ThemeName} from '../src/project/types.ts';
import {STATE_DIR, ensureDir} from './paths.ts';

export type AiProvider = 'auto' | 'gemini' | 'local' | 'off';

export type Settings = {
  ai: {
    provider: AiProvider;
    geminiKey: string;
    geminiModel: string;
    ollamaUrl: string;
    ollamaModel: string;
  };
  defaults: {voice: string; character: Character; theme: ThemeName};
  render: {concurrency: number; crf: number};
};

const FILE = path.join(STATE_DIR, 'settings.json');

const DEFAULTS: Settings = {
  ai: {provider: 'auto', geminiKey: '', geminiModel: '', ollamaUrl: 'http://127.0.0.1:11434', ollamaModel: ''},
  defaults: {...DEFAULT_SETTINGS},
  render: {concurrency: 4, crf: 18},
};

export const loadSettings = (): Settings => {
  if (!existsSync(FILE)) return structuredClone(DEFAULTS);
  try {
    const raw = JSON.parse(readFileSync(FILE, 'utf8'));
    return {
      ai: {...DEFAULTS.ai, ...raw.ai},
      defaults: {...DEFAULTS.defaults, ...raw.defaults},
      render: {...DEFAULTS.render, ...raw.render},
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
  ai: {...s.ai, geminiKey: '', hasGeminiKey: Boolean(s.ai.geminiKey), geminiKeyHint: s.ai.geminiKey ? `…${s.ai.geminiKey.slice(-4)}` : ''},
});

/** Apply changes from the window. An empty key means "keep the current key". */
export const updateSettings = (patch: any) => {
  const current = loadSettings();
  const next: Settings = {
    ai: {...current.ai, ...(patch.ai ?? {})},
    defaults: {...current.defaults, ...(patch.defaults ?? {})},
    render: {...current.render, ...(patch.render ?? {})},
  };
  if (patch.ai && (patch.ai.geminiKey === '' || patch.ai.geminiKey === undefined)) next.ai.geminiKey = current.ai.geminiKey;
  if (patch.ai?.clearGeminiKey) next.ai.geminiKey = '';
  delete (next.ai as any).clearGeminiKey;
  delete (next.ai as any).hasGeminiKey;
  delete (next.ai as any).geminiKeyHint;
  next.render.concurrency = Math.max(1, Math.min(12, Math.round(Number(next.render.concurrency) || 4)));
  next.render.crf = Math.max(14, Math.min(30, Math.round(Number(next.render.crf) || 18)));
  saveSettings(next);
  return next;
};
