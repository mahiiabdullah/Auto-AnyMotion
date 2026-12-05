import type {Project, Timings} from '../../src/project/types';

export type Summary = {
  slug: string; title: string; scenes: number; voiced: number; approved: number; seconds: number; custom: boolean;
  updated: string; status: 'script' | 'voice' | 'ready' | 'draft' | 'final'; thumbnail: string | null; theme: string;
  kind: 'animated' | 'talking' | 'story'; language: 'en' | 'bn' | 'hi';
};

export type Job = {
  id: string; lane: string; type: string; slug: string | null; title: string;
  status: 'queued' | 'running' | 'done' | 'failed' | 'canceled'; progress: number; message: string;
  result: any; error: string | null; created: string; started: string | null; finished: string | null;
};

export type ExportFile = {name: string; url: string; size: number; modified: string};
export type Still = {sceneId: string; frame: number; url: string};
export type CheckReport = {checked: string; scenes: {sceneId: string; issues: {expected: string; heard: string; frame: number}[]}[]};

export type ProjectPayload = {
  slug: string; project: Project; timings: Timings; data: unknown; summary: Summary;
  exports: ExportFile[]; stills: Still[]; check: CheckReport | null;
};

export type Settings = {
  ai: {provider: 'auto' | 'puku' | 'gemini' | 'local' | 'off'; geminiKey: string; geminiModel: string; ollamaUrl: string; ollamaModel: string;
    hasGeminiKey: boolean; geminiKeyHint: string; pukuKey: string; pukuModel: string; hasPukuKey: boolean; pukuKeyHint: string};
  defaults: {voice: string; character: 'human' | 'robot'; theme: Project['theme']};
  render: {concurrency: number; crf: number};
  voice: {hfToken: string; speechModel: string; hasHfToken: boolean; hfTokenHint: string};
};

export type AiStatus = {
  provider: string; active: 'puku' | 'gemini' | 'local' | null;
  puku: {configured: boolean; model: string; models: string[]};
  gemini: {configured: boolean; model: string};
  local: {running: boolean; models: {name: string; gb: number}[]; model: string | null};
};

export type LibraryFile = {name: string; path: string; builtin: boolean; size: number};

const request = async <T>(method: string, url: string, body?: unknown): Promise<T> => {
  const res = await fetch(`/api${url}`, {
    method,
    headers: body instanceof FormData || body === undefined ? undefined : {'content-type': 'application/json'},
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.error ?? `${res.status} ${res.statusText}`);
  return data as T;
};

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body: unknown = {}) => request<T>('POST', url, body),
  put: <T>(url: string, body: unknown) => request<T>('PUT', url, body),
  del: <T>(url: string) => request<T>('DELETE', url),
  upload: <T>(url: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<T>('POST', url, form);
  },
};

type Handler = (event: string, data: any) => void;
const handlers = new Set<Handler>();
let source: EventSource | null = null;

/** Live updates from the server (job progress, changes). Reconnects by itself. */
export const onServerEvent = (handler: Handler) => {
  handlers.add(handler);
  if (!source) {
    source = new EventSource('/api/events');
    for (const name of ['job', 'project', 'projects', 'timings', 'hello']) {
      source.addEventListener(name, (e) => {
        const data = JSON.parse((e as MessageEvent).data || '{}');
        for (const h of handlers) h(name, data);
      });
    }
  }
  return () => handlers.delete(handler);
};

export const formatSeconds = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export const timeAgo = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
};
