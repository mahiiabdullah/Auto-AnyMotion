import {create} from 'zustand';
import {upgradeProject} from '../../src/project/catalog';
import {staleIds} from './narration';
import type {Project, Timings} from '../../src/project/types';
import {api, onServerEvent, type AiStatus, type CheckReport, type ExportFile, type Job, type ProjectPayload, type Settings, type Still, type Summary} from './api';

// ---------- toasts ----------

export type Toast = {id: number; kind: 'info' | 'success' | 'error'; text: string; action?: {label: string; run: () => void}};

type ToastState = {toasts: Toast[]; push: (t: Omit<Toast, 'id'>) => void; dismiss: (id: number) => void};
let toastId = 1;
export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    const id = toastId++;
    set({toasts: [...get().toasts.slice(-3), {...t, id}]});
    setTimeout(() => get().dismiss(id), t.kind === 'error' ? 9000 : 4500);
  },
  dismiss: (id) => set({toasts: get().toasts.filter((t) => t.id !== id)}),
}));
export const toast = (text: string, kind: Toast['kind'] = 'info', action?: Toast['action']) => useToasts.getState().push({text, kind, action});

// ---------- app-wide ----------

type AppState = {
  projects: Summary[] | null;
  jobs: Record<string, Job>;
  settings: Settings | null;
  ai: AiStatus | null;
  loadProjects: () => Promise<void>;
  loadSettings: () => Promise<void>;
  saveSettings: (patch: unknown) => Promise<void>;
  loadAi: () => Promise<void>;
};

export const useApp = create<AppState>((set) => ({
  projects: null,
  jobs: {},
  settings: null,
  ai: null,
  loadProjects: async () => set({projects: await api.get<Summary[]>('/projects')}),
  loadSettings: async () => set({settings: await api.get<Settings>('/settings')}),
  saveSettings: async (patch) => {
    set({settings: await api.put<Settings>('/settings', patch)});
    set({ai: await api.get<AiStatus>('/ai/status')});
  },
  loadAi: async () => set({ai: await api.get<AiStatus>('/ai/status')}),
}));

/** Wait for a job to finish; resolves with its result, rejects on failure. */
export const waitForJob = (id: string) =>
  new Promise<any>((resolve, reject) => {
    const check = () => {
      const job = useApp.getState().jobs[id];
      if (!job) return false;
      if (job.status === 'done') resolve(job.result);
      else if (job.status === 'failed') reject(new Error(job.error ?? 'Failed'));
      else if (job.status === 'canceled') reject(new Error('Canceled'));
      else return false;
      return true;
    };
    if (check()) return;
    const off = useApp.subscribe(() => {
      if (check()) off();
    });
  });

export const startJob = async (url: string, body: unknown = {}) => {
  const {job} = await api.post<{job: Job}>(url, body);
  // Live updates may already have newer news about this job; never overwrite them with this older copy.
  useApp.setState((s) => (s.jobs[job.id] ? s : {jobs: {...s.jobs, [job.id]: job}}));
  return job;
};

// ---------- editor ----------

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

type EditorState = {
  slug: string | null;
  project: Project | null;
  built: Timings;
  data: unknown;
  summary: Summary | null;
  exports: ExportFile[];
  stills: Still[];
  check: CheckReport | null;
  selected: string | null;
  past: Project[];
  future: Project[];
  saveState: SaveState;
  autoVoice: boolean;
  open: (slug: string) => Promise<void>;
  close: () => void;
  refresh: () => Promise<void>;
  /** Change the project. Edits with the same `group` within 1.2 s become one undo step. */
  update: (change: (p: Project) => Project, group?: string) => void;
  undo: () => void;
  redo: () => void;
  select: (id: string | null) => void;
  setAutoVoice: (on: boolean) => void;
};

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let voiceTimer: ReturnType<typeof setTimeout> | null = null;
let lastGroup = '';
let lastGroupTime = 0;

const save = async () => {
  const {slug, project} = useEditor.getState();
  if (!slug || !project) return;
  useEditor.setState({saveState: 'saving'});
  try {
    const {summary} = await api.put<{summary: Summary}>(`/projects/${slug}`, {project});
    if (useEditor.getState().project === project) useEditor.setState({saveState: 'saved', summary});
    else useEditor.setState({summary});
    scheduleVoice();
  } catch (error) {
    useEditor.setState({saveState: 'error'});
    toast(`Could not save: ${(error as Error).message}`, 'error');
  }
};

export const flushSave = async () => {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
    await save();
  }
};

/** Re-voice changed scenes shortly after typing stops, so the preview has the real voice. */
const scheduleVoice = () => {
  if (voiceTimer) clearTimeout(voiceTimer);
  voiceTimer = setTimeout(async () => {
    const {slug, project, built, autoVoice} = useEditor.getState();
    if (!slug || !project || !autoVoice) return;
    const busy = Object.values(useApp.getState().jobs).some((j) => j.slug === slug && j.type === 'voice' && (j.status === 'queued' || j.status === 'running'));
    if (busy) return scheduleVoice();
    if (staleIds(project, built).length) await startJob(`/projects/${slug}/voice`).catch(() => {});
  }, 2500);
};

export const useEditor = create<EditorState>((set, get) => ({
  slug: null,
  project: null,
  built: {},
  data: null,
  summary: null,
  exports: [],
  stills: [],
  check: null,
  selected: null,
  past: [],
  future: [],
  saveState: 'saved',
  autoVoice: localStorage.getItem('autoVoice') !== 'off',
  open: async (slug) => {
    set({slug, project: null, past: [], future: [], selected: null, saveState: 'saved'});
    const payload = await api.get<ProjectPayload>(`/projects/${slug}`);
    if (get().slug !== slug) return;
    set({...pick(payload), project: upgradeProject(payload.project), selected: payload.project.scenes[0]?.id ?? null});
    scheduleVoice();
  },
  close: () => {
    void flushSave();
    set({slug: null, project: null});
  },
  refresh: async () => {
    const slug = get().slug;
    if (!slug) return;
    const payload = await api.get<ProjectPayload>(`/projects/${slug}`);
    if (get().slug === slug) set(pick(payload));
  },
  update: (change, group) => {
    const current = get().project;
    if (!current) return;
    const next = change(structuredClone(current));
    const now = Date.now();
    const merge = group && group === lastGroup && now - lastGroupTime < 1200;
    lastGroup = group ?? '';
    lastGroupTime = now;
    set({
      project: next,
      past: merge ? get().past : [...get().past.slice(-99), current],
      future: [],
      saveState: 'unsaved',
    });
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 700);
  },
  undo: () => {
    const {past, project, future} = get();
    if (!past.length || !project) return;
    lastGroup = '';
    set({project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], saveState: 'unsaved'});
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  },
  redo: () => {
    const {past, project, future} = get();
    if (!future.length || !project) return;
    lastGroup = '';
    set({project: future[0], past: [...past, project], future: future.slice(1), saveState: 'unsaved'});
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  },
  select: (id) => set({selected: id}),
  setAutoVoice: (on) => {
    localStorage.setItem('autoVoice', on ? 'on' : 'off');
    set({autoVoice: on});
    if (on) scheduleVoice();
  },
}));

const pick = (p: ProjectPayload) => ({
  built: p.timings ?? {}, data: p.data, summary: p.summary, exports: p.exports, stills: p.stills, check: p.check,
});

// ---------- live updates ----------

let refreshTimer: ReturnType<typeof setTimeout> | null = null;
const refreshSoon = () => {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => void useEditor.getState().refresh(), 250);
};

onServerEvent((event, data) => {
  if (event === 'job') {
    const job = data as Job;
    const before = useApp.getState().jobs[job.id];
    useApp.setState((s) => ({jobs: {...s.jobs, [job.id]: job}}));
    const finished = before?.status !== job.status && ['done', 'failed', 'canceled'].includes(job.status);
    if (finished) {
      if (job.slug && job.slug === useEditor.getState().slug) refreshSoon();
      if (job.status === 'failed') toast(`${job.title} failed: ${job.error}`, 'error');
      else if (job.status === 'done' && job.lane === 'render') toast(`${job.title} finished`, 'success');
      void useApp.getState().loadProjects().catch(() => {});
    }
  }
  if (event === 'timings' && data.slug === useEditor.getState().slug) refreshSoon();
  if (event === 'projects' || event === 'project') void useApp.getState().loadProjects().catch(() => {});
  if (event === 'hello') {
    void api.get<Job[]>('/jobs').then((jobs) => useApp.setState({jobs: Object.fromEntries(jobs.map((j) => [j.id, j]))}));
  }
});

window.addEventListener('beforeunload', () => {
  void flushSave();
});
