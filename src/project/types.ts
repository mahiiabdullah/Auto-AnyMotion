// The saved project format (videos/<slug>/project.json). Shared by the app, the server and the renderer.

export type Mood = 'idle' | 'happy' | 'think' | 'wow' | 'point';
export type HostMood = 'auto' | Mood;
export type HostSide = 'auto' | 'left' | 'right' | 'hidden';
export type Character = 'human' | 'robot';
export type ThemeName = 'midnight' | 'daylight' | 'chalkboard' | 'sunset';
export type Language = 'en' | 'bn' | 'hi';
/**
 * 'animated': narrated by a voice with a cartoon host. 'talking': built on a video of a real person talking.
 * 'story': a cartoon story or documentary with a cast of characters, sets and moods (vertical or wide).
 */
export type VideoKind = 'animated' | 'talking' | 'story';

/** Frame shape: wide for YouTube, vertical for Shorts, Reels and TikTok. */
export type Aspect = '16:9' | '9:16';

/** 'flat': 2D cartoon people in drawn sets. 'marker': marker-drawn stick people inside 3D toon sets. */
export type StoryLook = 'flat' | 'marker';

export type Genre = 'drama' | 'horror' | 'mystery' | 'comedy' | 'history' | 'war' | 'politics' | 'economy' | 'philosophy' | 'science' | 'biography';

/** How a story character looks. Every part is drawn in code, so a character looks the same in every shot. */
export type PuppetLook = {
  body: 'man' | 'woman' | 'boy' | 'girl' | 'oldman' | 'oldwoman';
  skin: string;
  hair: 'short' | 'side' | 'spiky' | 'curly' | 'long' | 'bun' | 'braid' | 'bald' | 'none';
  hairColor: string;
  head: 'none' | 'tupi' | 'hijab' | 'scarf' | 'ghomta' | 'cap' | 'turban' | 'helmet' | 'crown' | 'tophat' | 'beret' | 'laurel';
  headColor: string;
  outfit: 'shirt' | 'tshirt' | 'panjabi' | 'lungi' | 'saree' | 'salwar' | 'suit' | 'uniform' | 'robe' | 'dress' | 'toga' | 'vest' | 'coat';
  /** Main cloth color, lower cloth color (pants, lungi, saree body) and a trim color (borders, orna, tie). */
  top: string;
  bottom: string;
  trim: string;
  pattern: 'none' | 'check' | 'dots' | 'stripes' | 'flowers';
  beard: 'none' | 'stubble' | 'short' | 'long';
  mustache: boolean;
  glasses: boolean;
  /** Smile lines and forehead lines, for older faces. */
  wrinkles: boolean;
};

export type CastMember = {
  /** Short id used by scenes, e.g. "amma". */
  id: string;
  /** Shown on speech bubbles and name tags. */
  name: string;
  /** Who they are, for the AI and the editor (e.g. "the narrator's mother"). */
  role: string;
  /** Voice for this character's lines; empty = the narrator's voice. */
  voice: string;
  look: PuppetLook;
};

export type StoryStyle = {
  look: StoryLook;
  genre: Genre;
  /** 'box': bold captions on a dark box with the spoken word lit. 'plain': small subtitle text. 'off': none. */
  captions: 'box' | 'plain' | 'off';
  /** Film grain and a soft vignette. */
  grain: boolean;
  /** Series name on title and end cards. */
  series: string;
  /** Accent color for labels, bubbles and highlights. */
  accent: string;
};

/** Text for uploading, written with the story. */
export type Publish = {titles: string[]; description: string; hashtags: string[]; thumbText: string};

/** Where the speaker appears in a talking-video beat. */
export type Layout = 'full' | 'right' | 'left' | 'circle' | 'split' | 'hidden';

/** Design styles for talking videos: colors, card style and moving background. */
export type DesignPreset = 'clean' | 'midnight' | 'neon' | 'paper' | 'gradient' | 'blueprint';

/** The look of a talking video. Every option is editable in Video settings. */
export type TalkStyle = {
  look: 'light' | 'dark';
  accent: string;
  background: 'dots' | 'grid' | 'plain' | 'glow';
  /** Small label at the top left, e.g. "AGENTIC CODING / INTRO". Empty hides it. */
  tag: string;
  /** Library image shown in a corner, or null. */
  logo: string | null;
  logoCorner: 'top-right' | 'bottom-right' | 'top-left';
  frame: {radius: number; border: number; shadow: boolean};
  captions: {on: boolean; style: 'box' | 'outline' | 'highlight'; position: 'bottom' | 'top'; size: number};
  /** Seconds the speaker takes to move between layouts. */
  transition: number;
  /** Cut pauses longer than this many seconds (0 = keep every pause). */
  cutPauses: number;
  /** Slow zoom on full-screen beats. */
  breathe: boolean;
  /** Use the cleaned-up voice (noise removed, even volume, -16 LUFS). */
  cleanVoice: boolean;
  /** Punch-in zoom cuts between sentences on full-screen beats. */
  jumpZooms: boolean;
  /** Key terms (English words, names, numbers) pop up on screen as they are said. */
  keywordPops: boolean;
  /** Thin progress bar along the top. */
  progressBar: boolean;
  /** Design style; `look` and `background` are kept for older videos. */
  preset?: DesignPreset;
  /** Background shifts colors from beat to beat. */
  varyBackground?: boolean;
};

/** Where the speaker's face is at time t (fractions of the frame). */
export type FacePoint = {t: number; x: number; y: number; h: number};

/** One spoken word in the source video, in seconds. */
export type SourceWord = {text: string; start: number; end: number};

export type Source = {
  /** Path inside public/, e.g. videos/<slug>/source.mp4 */
  file: string;
  name: string;
  duration: number;
  width: number;
  height: number;
  words: SourceWord[];
  /** Sentences from the transcriber, in seconds. */
  segments: {start: number; end: number; text: string}[];
  /** Face positions, for automatic framing. */
  faces?: FacePoint[];
  /** Path inside public/ of the cleaned-up voice track. */
  cleanAudio?: string | null;
  /** Silences in the voice [start, end] in seconds: where speech really stops and starts. */
  pauses?: [number, number][];
};

export type ProjectScene = {
  id: string;
  /** A template id from src/templates/specs.ts, or 'custom' for a hand-coded scene. */
  template: string;
  /** Spoken text. `|` marks a reveal point; `{{name}}` is a named cue (custom scenes). */
  narration: string;
  props: Record<string, unknown>;
  host: {side: HostSide; mood: HostMood};
  /** Seconds of silence after the speech. */
  tail: number;
  chapter?: string;
  notes?: string;
  approved?: boolean;
  /** Custom scenes only: Manim class in videos/<slug>/math.py drawn under this scene. */
  manim?: string;
  /** Talking videos: the part of the source video this beat plays, in seconds. */
  clip?: {start: number; end: number};
  /** Talking videos: seconds the beat stays after its clip ends (the last frame holds, no voice), e.g. for an end screen. */
  hold?: number;
  /** Talking videos: where the speaker is. */
  layout?: Layout;
  /** Talking videos: speaker zoom (1 = fit) and the point to keep in view (0..1). */
  camera?: {zoom: number; x: number; y: number; push: boolean; auto?: boolean};
  /** Story videos: the cast id who says this scene's narration (their voice is used). Empty = the narrator. */
  speaker?: string;
};

export type Project = {
  version: 1;
  title: string;
  voice: string;
  speed: number;
  character: Character;
  theme: ThemeName;
  captions: boolean;
  sfx: boolean;
  music: {track: string | null; volume: number};
  scenes: ProjectScene[];
  language?: Language;
  kind?: VideoKind;
  /** Talking videos only. */
  source?: Source;
  style?: TalkStyle;
  /** Notes for the AI: topic, audience, words to stress. */
  context?: string;
  /** Story videos only. */
  aspect?: Aspect;
  cast?: CastMember[];
  story?: StoryStyle;
  publish?: Publish;
};

export type Word = {text: string; start: number; end: number};

/** Timing of one scene, in frames from the start of the scene. */
export type SceneTiming = {
  /** Hash of everything that affects the voice. Stale when it no longer matches. */
  key: string;
  durationInFrames: number;
  audio: string | null;
  cues: Record<string, number>;
  words: Word[];
  mouth: number[];
  manim?: string | null;
  /** True when guessed from the text because the voice is not built yet. */
  estimated?: boolean;
};

export type Timings = Record<string, SceneTiming>;

/** Everything the video component needs. */
export type VideoProps = {
  slug: string;
  project: Project;
  timings: Timings;
  /** Output of videos/<slug>/data.py, for custom scenes. */
  data: unknown;
};
