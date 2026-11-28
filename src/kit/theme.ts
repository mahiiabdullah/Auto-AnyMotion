import type {ThemeName} from '../project/types.ts';

const midnight = {
  bgTop: '#1B1F4B',
  bgBottom: '#0B0D21',
  floor: '#252A63',
  ink: '#F4F7FF',
  dim: '#8D93C7',
  outline: '#03040B',
  blue: '#4CC9F0',
  yellow: '#FFD166',
  pink: '#F72585',
  green: '#80ED99',
  purple: '#9D7BFF',
  off: '#3B4180',
  panel: 'rgba(14, 17, 44, 0.92)',
};

export type Palette = typeof midnight;

const PALETTES: Record<ThemeName, Palette> = {
  midnight,
  daylight: {
    bgTop: '#FFFFFF', bgBottom: '#D6E0F5', floor: '#C2CDE8', ink: '#17193A', dim: '#5B6190', outline: '#17193A',
    blue: '#2B8FE4', yellow: '#F5A81C', pink: '#E5466F', green: '#2DB56F', purple: '#7B5CF0', off: '#B7C2E2',
    panel: 'rgba(255, 255, 255, 0.95)',
  },
  chalkboard: {
    bgTop: '#2C4E44', bgBottom: '#12231E', floor: '#30574B', ink: '#F2F5EE', dim: '#9DB8AC', outline: '#08120F',
    blue: '#7FD6F0', yellow: '#FFE08A', pink: '#FF8FA3', green: '#B4F08C', purple: '#C3A6FF', off: '#3E6458',
    panel: 'rgba(16, 34, 29, 0.92)',
  },
  sunset: {
    bgTop: '#3D2050', bgBottom: '#160C22', floor: '#4A2B5E', ink: '#FFF4EC', dim: '#C79FC0', outline: '#0E0716',
    blue: '#64C8FF', yellow: '#FFD36E', pink: '#FF5C8A', green: '#7EF0B0', purple: '#B18CFF', off: '#5A3A70',
    panel: 'rgba(30, 14, 40, 0.92)',
  },
};

/** The active palette. Mutated by applyTheme so every kit part follows the project's theme. */
export const colors: Palette = {...midnight};

export const applyTheme = (name: ThemeName | undefined) => {
  Object.assign(colors, PALETTES[name ?? 'midnight'] ?? midnight);
};

export const ACCENTS = () => [colors.blue, colors.pink, colors.yellow, colors.green, colors.purple];

export const fonts = {
  body: 'Nunito, "Noto Sans Bengali", "Noto Sans Devanagari", sans-serif',
  mono: '"JetBrains Mono", "Noto Sans Bengali", "Noto Sans Devanagari", monospace',
};
