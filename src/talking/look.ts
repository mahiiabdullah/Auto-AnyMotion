// Colors and geometry for talking videos. Pure, so the editor can use them too.
import type {Layout, TalkStyle} from '../project/types.ts';

export type Look = {
  bg: string;
  panel: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  /** Accent at low strength, for tinted backgrounds. */
  soft: string;
  shadow: string;
};

const hexToRgb = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x7c5cff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const alpha = (hex: string, a: number) => `rgba(${hexToRgb(hex).join(', ')}, ${a})`;

export const lookOf = (style: TalkStyle): Look => {
  const accent = /^#[0-9a-f]{6}$/i.test(style.accent) ? style.accent : '#7C5CFF';
  return style.look === 'dark'
    ? {bg: '#0B0D17', panel: '#161A2B', ink: '#F3F4F8', muted: '#9AA1B8', line: '#2A2F48', accent, soft: alpha(accent, 0.16),
      shadow: '0 18px 50px rgba(0, 0, 0, 0.45)'}
    : {bg: '#F5F6FA', panel: '#FFFFFF', ink: '#121527', muted: '#646B85', line: '#E3E6EF', accent, soft: alpha(accent, 0.1),
      shadow: '0 18px 50px rgba(20, 24, 60, 0.12)'};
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

/** Where the graphic may draw for each layout. In 'full' it is a lower-third card. */
export const contentBox = (layout: Layout): Omit<Box, 'r'> => {
  switch (layout) {
    case 'full': return {x: 90, y: 640, w: 1060, h: 250};
    case 'right': return {x: 90, y: 150, w: 1040, h: 760};
    case 'left': return {x: 790, y: 150, w: 1040, h: 760};
    case 'split': return {x: 990, y: 150, w: 850, h: 760};
    case 'circle': return {x: 90, y: 150, w: 1400, h: 760};
    case 'hidden': return {x: 90, y: 150, w: 1740, h: 760};
  }
};

/** Graphics that fit the small lower-third card of a full-screen beat. */
export const FITS_FULL = new Set(['tv-none', 'tv-headline', 'tv-stat', 'tv-chips', 'tv-quote']);

export const LAYOUTS: {id: Layout; name: string; icon: string; help: string}[] = [
  {id: 'full', name: 'Full screen', icon: 'Maximize', help: 'Speaker fills the screen. Headline, big number, keywords and quote show as a lower third.'},
  {id: 'right', name: 'Card right', icon: 'PanelRight', help: 'Speaker in a card on the right, graphic on the left.'},
  {id: 'left', name: 'Card left', icon: 'PanelLeft', help: 'Speaker in a card on the left, graphic on the right.'},
  {id: 'split', name: 'Split', icon: 'Columns2', help: 'Speaker and graphic share the screen.'},
  {id: 'circle', name: 'Corner circle', icon: 'CircleUser', help: 'Speaker small in a circle; the graphic gets most of the screen.'},
  {id: 'hidden', name: 'Graphic only', icon: 'EyeOff', help: 'Speaker hidden (voice keeps playing); graphic fills the screen.'},
];
