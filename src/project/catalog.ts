// Voices, themes and defaults offered in the app.
import type {Character, Language, Project, ProjectScene, TalkStyle, ThemeName} from './types.ts';
import {templateById} from '../templates/specs.ts';
import {fixLook, storyOf} from '../story/options.ts';

/**
 * engine 'kokoro': built in, fast. engine 'indic': AI4Bharat Indic Parler-TTS (Bengali and Hindi).
 * engine 'bangla': a Bangladeshi Bengali VITS voice. Both extra engines install with scripts/setup-indic.ps1.
 * engine 'banglabox': Bangladeshi actors' voices that act emotions (BanglaBox Chatterbox + SUBESCO voice bank),
 * installed with scripts/setup-banglabox.ps1. Slow on CPU (about 10x real time).
 * engine 'f5': the same voice bank (and your own voices) read by IndicF5_Bangladeshi, which copies the speaker's rhythm
 * and accent too; final vowels are written out so it speaks Bangladeshi Bengali. Installed with scripts/setup-f5.ps1.
 * Slowest (about 15x real time) and the most natural Bangladeshi accent.
 */
export type Engine = 'kokoro' | 'indic' | 'bangla' | 'banglabox' | 'f5';
export type Voice = {id: string; name: string; gender: 'male' | 'female' | 'unknown'; accent: string; lang: Language; engine: Engine};

export const LANGUAGES: {id: Language; name: string; native: string}[] = [
  {id: 'en', name: 'English', native: 'English'},
  {id: 'bn', name: 'Bengali', native: 'বাংলা'},
  {id: 'hi', name: 'Hindi', native: 'हिन्दी'},
];

export const languageName = (id: Language | undefined) => LANGUAGES.find((l) => l.id === (id ?? 'en'))!.name;

const v = (id: string, gender: Voice['gender']): Voice => ({
  id,
  name: id.slice(3, 4).toUpperCase() + id.slice(4),
  gender,
  accent: id.startsWith('a') ? 'American' : id.startsWith('b') ? 'British' : 'Hindi (fast)',
  lang: id.startsWith('h') ? 'hi' : 'en',
  engine: 'kokoro',
});

const indic = (lang: 'bn' | 'hi', name: string, gender: Voice['gender']): Voice =>
  ({id: `indic:${lang}:${name}`, name, gender, accent: lang === 'bn' ? 'Bengali (India)' : 'Hindi', lang, engine: 'indic'});

export const engineOf = (id: string): Engine =>
  id.startsWith('indic:') ? 'indic' : id.startsWith('f5:') ? 'f5' : id.startsWith('bb:') ? 'banglabox' : id.startsWith('bd:') || id.startsWith('piper:') ? 'bangla' : 'kokoro';

// BanglaBox voices: the 20 SUBESCO actors (CC BY 4.0), numbered by pitch, deepest first (scripts/voicebank.py).
const BB_MALE = ['Rafiq', 'Kamal', 'Shafiq', 'Habib', 'Jamil', 'Tanvir', 'Sabbir', 'Nayeem', 'Rakib', 'Shuvo'];
const BB_FEMALE = ['Rokeya', 'Nasrin', 'Shirin', 'Farzana', 'Sumaiya', 'Tania', 'Nusrat', 'Mitu', 'Priya', 'Tisha'];
const bb = (gender: 'male' | 'female', n: number): Voice => ({
  id: `bb:bn:${gender[0]}${n + 1}`, name: (gender === 'male' ? BB_MALE : BB_FEMALE)[n], gender, accent: 'Bangladeshi actor', lang: 'bn', engine: 'banglabox',
});
const f5 = (gender: 'male' | 'female', n: number): Voice => ({
  ...bb(gender, n), id: `f5:bn:${gender[0]}${n + 1}`, accent: 'Bangladeshi accent', engine: 'f5',
});
export const isIndicVoice = (id: string) => engineOf(id) === 'indic';

export const VOICES: Voice[] = [
  ...['am_michael', 'am_fenrir', 'am_puck', 'am_echo', 'am_eric', 'am_liam', 'am_onyx', 'am_adam'].map((id) => v(id, 'male')),
  ...['bm_george', 'bm_fable', 'bm_lewis', 'bm_daniel'].map((id) => v(id, 'male')),
  ...['af_heart', 'af_bella', 'af_nicole', 'af_sarah', 'af_nova', 'af_sky', 'af_aoede', 'af_kore', 'af_alloy', 'af_jessica', 'af_river']
    .map((id) => v(id, 'female')),
  ...['bf_emma', 'bf_isabella', 'bf_alice', 'bf_lily'].map((id) => v(id, 'female')),
  ...BB_MALE.map((_, n) => f5('male', n)),
  ...BB_FEMALE.map((_, n) => f5('female', n)),
  ...BB_MALE.map((_, n) => bb('male', n)),
  ...BB_FEMALE.map((_, n) => bb('female', n)),
  // Bangladeshi Bengali: EMTIAZZ/bangladeshi-bangla-tts-vits (Apache 2.0), trained for Bangladeshi pronunciation.
  {id: 'bd:bn:Dhaka', name: 'Dhaka', gender: 'female', accent: 'Bangladeshi', lang: 'bn', engine: 'bangla'},
  // Piper bn_BD (MIT model, Google's Bangladeshi recordings, OpenSLR 37): the 8 Bangladeshi speakers that pronounced
  // our test text best (speaker 15 "rm" is CMU's Indian Bengali, so it is left out). Karnaphuli first: the most
  // natural pitch movement with good pronunciation. Named after rivers; the model does not say who is male or female.
  ...([[5, 'Karnaphuli'], [10, 'Meghna'], [2, 'Jamuna'], [1, 'Teesta'], [8, 'Surma'], [0, 'Rupsha'], [3, 'Madhumati'], [6, 'Padma']] as const)
    .map(([n, name]): Voice => ({id: `piper:bn:${n}`, name, gender: 'unknown', accent: 'Bangladeshi', lang: 'bn', engine: 'bangla'})),
  // Bengali and Hindi voices recommended on the Indic Parler-TTS model card.
  indic('bn', 'Arjun', 'male'), indic('bn', 'Tapan', 'male'), indic('bn', 'Arnav', 'male'),
  indic('bn', 'Aditi', 'female'), indic('bn', 'Rashmi', 'female'), indic('bn', 'Riya', 'female'),
  indic('hi', 'Rohit', 'male'), indic('hi', 'Aman', 'male'), indic('hi', 'Divya', 'female'), indic('hi', 'Rani', 'female'),
  // Kokoro's Hindi voices: no extra install, faster, a little less natural.
  ...['hm_omega', 'hm_psi'].map((id) => v(id, 'male')),
  ...['hf_alpha', 'hf_beta'].map((id) => v(id, 'female')),
];

export const voiceById = (id: string) => VOICES.find((x) => x.id === id);

/** The voice a new video in this language starts with. */
export const DEFAULT_VOICE: Record<Language, string> = {en: 'am_michael', bn: 'piper:bn:5', hi: 'indic:hi:Rohit'};
/** New Bengali videos use this actor voice when the BanglaBox voices are installed (much more natural, but slow). */
export const BANGLABOX_NARRATOR = 'bb:bn:m5';
/** New Bengali videos use this one when the F5 engine is installed (the most natural Bangladeshi accent). */
export const F5_NARRATOR = 'f5:bn:m5';

export const voiceLanguage = (id: string): Language => voiceById(id)?.lang ?? (/:bn:/.test(id) ? 'bn' : /:hi:/.test(id) ? 'hi' : 'en');

export const DEFAULT_STYLE: TalkStyle = {
  look: 'light',
  accent: '#7C5CFF',
  background: 'dots',
  tag: '',
  logo: null,
  logoCorner: 'bottom-right',
  frame: {radius: 28, border: 0, shadow: true},
  captions: {on: true, style: 'highlight', position: 'bottom', size: 44},
  transition: 0.6,
  cutPauses: 0,
  breathe: true,
  cleanVoice: true,
  jumpZooms: true,
  keywordPops: true,
  progressBar: false,
  preset: 'clean',
  varyBackground: true,
};

export const ACCENT_COLORS = ['#7C5CFF', '#E5484D', '#2B8FE4', '#12A594', '#F5A81C', '#E5466F', '#111827'];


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
    language: raw.language ?? 'en',
    kind: raw.kind ?? 'animated',
    ...(raw.kind === 'talking' ? {
      style: {...DEFAULT_STYLE, ...(raw.style ?? {}), frame: {...DEFAULT_STYLE.frame, ...(raw.style?.frame ?? {})},
        // Videos from before design styles: a dark look becomes Midnight.
        preset: raw.style?.preset ?? (raw.style?.look === 'dark' ? 'midnight' : 'clean'),
        captions: {...DEFAULT_STYLE.captions, ...(raw.style?.captions ?? {})}},
    } : {}),
    ...(raw.kind === 'story' ? {
      aspect: raw.aspect === '9:16' ? '9:16' : '16:9',
      story: storyOf(raw),
      cast: (raw.cast ?? []).map((c, i) => ({id: String(c.id || `c${i + 1}`), name: String(c.name ?? ''), role: String(c.role ?? ''),
        voice: String(c.voice ?? ''), look: fixLook(c.look)})),
    } : {}),
    scenes: (raw.scenes ?? []).map((s) => ({
      id: s.id ?? newSceneId(),
      template: s.template ?? (raw.kind === 'story' ? 'st-shot' : 'talk'),
      narration: s.narration ?? '',
      props: s.props ?? {},
      host: {side: s.host?.side ?? 'auto', mood: s.host?.mood ?? 'auto'},
      tail: typeof s.tail === 'number' ? s.tail : 0.5,
      ...(s.chapter ? {chapter: s.chapter} : {}),
      ...(s.notes ? {notes: s.notes} : {}),
      ...(s.approved ? {approved: true} : {}),
      ...(s.manim ? {manim: s.manim} : {}),
      ...(s.clip ? {clip: {start: Number(s.clip.start) || 0, end: Number(s.clip.end) || 0}} : {}),
      ...(s.layout ? {layout: s.layout} : {}),
      ...(Number(s.hold) > 0 ? {hold: Math.min(10, Number(s.hold))} : {}),
      ...(s.speaker ? {speaker: String(s.speaker)} : {}),
      ...(s.camera ? {camera: {zoom: s.camera.zoom ?? 1, x: s.camera.x ?? 0.5, y: s.camera.y ?? 0.4, push: Boolean(s.camera.push),
        auto: s.camera.auto ?? false}} : {}),
    })),
  };
};
