// Voices, themes and defaults offered in the app.
import type {Character, Project, ProjectScene, ThemeName} from './types.ts';
import {templateById} from '../templates/specs.ts';

export type Voice = {id: string; name: string; gender: 'male' | 'female'; accent: 'American' | 'British'};

const v = (id: string, gender: Voice['gender']): Voice => ({
  id,
  name: id.slice(3, 4).toUpperCase() + id.slice(4),
  gender,
  accent: id.startsWith('a') ? 'American' : 'British',
});

export const VOICES: Voice[] = [
  ...['am_michael', 'am_fenrir', 'am_puck', 'am_echo', 'am_eric', 'am_liam', 'am_onyx', 'am_adam'].map((id) => v(id, 'male')),
  ...['bm_george', 'bm_fable', 'bm_lewis', 'bm_daniel'].map((id) => v(id, 'male')),
  ...['af_heart', 'af_bella', 'af_nicole', 'af_sarah', 'af_nova', 'af_sky', 'af_aoede', 'af_kore', 'af_alloy', 'af_jessica', 'af_river']
    .map((id) => v(id, 'female')),
  ...['bf_emma', 'bf_isabella', 'bf_alice', 'bf_lily'].map((id) => v(id, 'female')),
];

export const THEMES: {id: ThemeName; name: string; swatch: string[]}[] = [
  {id: 'midnight', name: 'Midnight', swatch: ['#1B1F4B', '#4CC9F0', '#F72585', '#FFD166']},
  {id: 'daylight', name: 'Daylight', swatch: ['#EEF2FB', '#2B7BE4', '#E5466F', '#F2A71B']},
  {id: 'chalkboard', name: 'Chalkboard', swatch: ['#1F3A33', '#8FE3C4', '#FF8FA3', '#FFE08A']},
  {id: 'sunset', name: 'Sunset', swatch: ['#2A1838', '#FF9E64', '#FF5C8A', '#FFD36E']},
];

export const DEFAULT_SETTINGS: {voice: string; character: Character; theme: ThemeName} = {voice: 'am_michael', character: 'human', theme: 'midnight'};

let counter = 0;
export const newSceneId = () => `s${Date.now().toString(36)}${(counter++).toString(36)}`;

export const newScene = (template: string, narration?: string, props?: Record<string, unknown>): ProjectScene => {
  const spec = templateById(template);
  return {
    id: newSceneId(),
    template: spec.id,
    narration: narration ?? spec.narration,
    props: {...spec.defaults, ...props},
    host: {side: 'auto', mood: 'auto'},
    tail: 0.5,
  };
};

export const newProject = (title: string, defaults = DEFAULT_SETTINGS): Project => ({
  version: 1,
  title,
  voice: defaults.voice,
  speed: 1,
  character: defaults.character,
  theme: defaults.theme,
  captions: true,
  sfx: true,
  music: {track: null, volume: 0.12},
  scenes: [],
});

/** Fill missing fields in a project loaded from disk. */
export const upgradeProject = (raw: Partial<Project> & {scenes?: Partial<ProjectScene>[]}): Project => {
  const base = newProject(raw.title ?? 'Untitled');
  return {
    ...base,
    ...raw,
    version: 1,
    music: {...base.music, ...(raw.music ?? {})},
    scenes: (raw.scenes ?? []).map((s) => ({
      id: s.id ?? newSceneId(),
      template: s.template ?? 'talk',
      narration: s.narration ?? '',
      props: s.props ?? {},
      host: {side: s.host?.side ?? 'auto', mood: s.host?.mood ?? 'auto'},
      tail: typeof s.tail === 'number' ? s.tail : 0.5,
      ...(s.chapter ? {chapter: s.chapter} : {}),
      ...(s.notes ? {notes: s.notes} : {}),
      ...(s.approved ? {approved: true} : {}),
      ...(s.manim ? {manim: s.manim} : {}),
    })),
  };
};
