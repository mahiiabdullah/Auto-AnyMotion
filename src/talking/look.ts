// Colors, design styles and geometry for talking videos. Pure, so the editor can use them too.
import type {DesignPreset, Layout, TalkStyle} from '../project/types.ts';

export type Look = {
  bg: string;
  /** Card background. */
  panel: string;
  ink: string;
  muted: string;
  /** Card border color. */
  line: string;
  accent: string;
  /** Accent at low strength, for tinted backgrounds. */
  soft: string;
  shadow: string;
  /** Card border width (px). */
  border: number;
  /** True for dark designs (captions and patterns adapt). */
  dark: boolean;
  preset: DesignPreset;
};

const hexToRgb = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x7c5cff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const alpha = (hex: string, a: number) => `rgba(${hexToRgb(hex).join(', ')}, ${a})`;

/** The design styles offered in Video settings. Each has its own colors, card style and moving background. */
export const PRESETS: {id: DesignPreset; name: string; help: string; accent: string; swatch: string[]}[] = [
  {id: 'clean', name: 'Clean', help: 'Light, calm dots. Fits everything.', accent: '#7C5CFF', swatch: ['#F5F6FA', '#FFFFFF', '#7C5CFF']},
  {id: 'midnight', name: 'Midnight', help: 'Dark with soft moving light, glassy cards.', accent: '#8B7CFF', swatch: ['#0B1020', '#1A2140', '#8B7CFF']},
  {id: 'neon', name: 'Neon', help: 'Black with a moving neon grid. Bold tech look.', accent: '#22D3EE', swatch: ['#06060C', '#22D3EE', '#F472B6']},
  {id: 'paper', name: 'Paper', help: 'Warm paper, bold outlines and hard shadows.', accent: '#E2622D', swatch: ['#FBF6EC', '#2B2A28', '#E2622D']},
  {id: 'gradient', name: 'Gradient', help: 'Bright moving color blobs, white cards.', accent: '#6D5BFF', swatch: ['#FFE4F1', '#E0E7FF', '#6D5BFF']},
  {id: 'blueprint', name: 'Blueprint', help: 'Engineer blue with a drawing grid.', accent: '#7DD3FC', swatch: ['#0E2A47', '#16395F', '#7DD3FC']},
];

export const presetOf = (style: TalkStyle): DesignPreset =>
  style.preset ?? (style.look === 'dark' ? 'midnight' : 'clean');

export const lookOf = (style: TalkStyle): Look => {
  const preset = presetOf(style);
  const accent = /^#[0-9a-f]{6}$/i.test(style.accent) ? style.accent : PRESETS.find((p) => p.id === preset)!.accent;
  const base = {accent, soft: alpha(accent, 0.12), preset, border: 2};
  switch (preset) {
    case 'midnight':
      return {...base, bg: '#0B1020', panel: 'rgba(30, 38, 72, 0.78)', ink: '#F2F4FF', muted: '#A3ABCF', line: 'rgba(255,255,255,0.12)',
        soft: alpha(accent, 0.2), shadow: '0 20px 60px rgba(0, 0, 0, 0.5)', dark: true};
    case 'neon':
      return {...base, bg: '#06060C', panel: 'rgba(14, 14, 28, 0.92)', ink: '#F5F7FF', muted: '#9CA3C7', line: alpha(accent, 0.55),
        soft: alpha(accent, 0.16), shadow: `0 0 30px ${alpha(accent, 0.25)}`, dark: true};
    case 'paper':
      return {...base, bg: '#FBF6EC', panel: '#FFFDF8', ink: '#2B2A28', muted: '#6E6A62', line: '#2B2A28', border: 3,
        soft: alpha(accent, 0.14), shadow: '7px 7px 0 #2B2A28', dark: false};
    case 'gradient':
      return {...base, bg: '#F4F0FF', panel: 'rgba(255, 255, 255, 0.9)', ink: '#151432', muted: '#5F5C86', line: 'rgba(255,255,255,0.95)',
        shadow: '0 20px 50px rgba(60, 40, 140, 0.18)', dark: false};
    case 'blueprint':
      return {...base, bg: '#0E2A47', panel: 'rgba(18, 54, 89, 0.92)', ink: '#EAF6FF', muted: '#9CC3E4', line: 'rgba(234,246,255,0.55)',
        soft: alpha(accent, 0.16), shadow: '0 14px 40px rgba(0, 10, 30, 0.45)', dark: true};
    default:
      return style.look === 'dark' && !style.preset
        ? {...base, bg: '#0B0D17', panel: '#161A2B', ink: '#F3F4F8', muted: '#9AA1B8', line: '#2A2F48', soft: alpha(accent, 0.16),
          shadow: '0 18px 50px rgba(0, 0, 0, 0.45)', dark: true}
        : {...base, bg: '#F5F6FA', panel: '#FFFFFF', ink: '#121527', muted: '#646B85', line: '#E3E6EF', soft: alpha(accent, 0.1),
          shadow: '0 18px 50px rgba(20, 24, 60, 0.12)', dark: false};
  }
};

export type Box = {x: number; y: number; w: number; h: number; r: number};

/** Where the speaker sits for each layout (1920x1080 canvas). */
export const speakerBox = (layout: Layout, radius: number): Box => {
  switch (layout) {
    case 'full': return {x: 0, y: 0, w: 1920, h: 1080, r: 0};
    case 'right': return {x: 1190, y: 150, w: 650, h: 760, r: radius};
    case 'left': return {x: 80, y: 150, w: 650, h: 760, r: radius};
    case 'split': return {x: 80, y: 150, w: 860, h: 760, r: radius};
    case 'circle': return {x: 1550, y: 600, w: 290, h: 290, r: 145};
    case 'hidden': return {x: 1695, y: 745, w: 0, h: 0, r: 0};
  }
};

/**
 * Where the graphic may draw for each layout. In 'full' it is a card beside the speaker's face:
 * `side` says which side of the screen is free ('left' when the face is framed on the right).
 */
export const contentBox = (layout: Layout, side: 'left' | 'right' = 'left'): Omit<Box, 'r'> => {
  switch (layout) {
    case 'full': return side === 'left' ? {x: 80, y: 520, w: 840, h: 330} : {x: 1000, y: 520, w: 840, h: 330};
    case 'right': return {x: 90, y: 150, w: 1040, h: 760};
    case 'left': return {x: 790, y: 150, w: 1040, h: 760};
    case 'split': return {x: 990, y: 150, w: 850, h: 760};
    case 'circle': return {x: 90, y: 150, w: 1400, h: 760};
    case 'hidden': return {x: 90, y: 150, w: 1740, h: 760};
  }
};

/** Graphics that fit the card of a full-screen beat. */
export const FITS_FULL = new Set(['tv-none', 'tv-headline', 'tv-stat', 'tv-chips', 'tv-quote', 'tv-name', 'tv-emoji']);

export const LAYOUTS: {id: Layout; name: string; icon: string; help: string}[] = [
  {id: 'full', name: 'Full screen', icon: 'Maximize', help: 'Speaker fills the screen. Headline, big number, keywords and quote show as a card beside the face.'},
  {id: 'right', name: 'Card right', icon: 'PanelRight', help: 'Speaker in a card on the right, graphic on the left.'},
  {id: 'left', name: 'Card left', icon: 'PanelLeft', help: 'Speaker in a card on the left, graphic on the right.'},
  {id: 'split', name: 'Split', icon: 'Columns2', help: 'Speaker and graphic share the screen.'},
  {id: 'circle', name: 'Corner circle', icon: 'CircleUser', help: 'Speaker small in a circle; the graphic gets most of the screen.'},
  {id: 'hidden', name: 'Graphic only', icon: 'EyeOff', help: 'Speaker hidden (voice keeps playing); graphic fills the screen.'},
];
