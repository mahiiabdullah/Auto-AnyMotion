import {colors, fonts} from './theme';

export type Beam = {
  from: number;
  to: number;
  width: number;
  color?: string;
  /** 0..1, how much of the line is drawn. */
  progress?: number;
  opacity?: number;
};

/**
 * A row of word chips with curved links above them ("attention beams").
 * `y` is the top of the chips in screen pixels. The row is centered.
 */
export const Sentence = ({words, y, size = 52, highlight = {}, dim = [], beams = [], appear = 1, centerX = 960,
  labels, labelOpacity = 1}: {
  words: string[];
  centerX?: number;
  /** Small text under each chip. */
  labels?: string[];
  labelOpacity?: number;
  y: number;
  size?: number;
  highlight?: Record<number, string>;
  dim?: number[];
  beams?: Beam[];
  appear?: number;
}) => {
  const pad = size * 0.35;
  const gap = size * 0.34;
  const height = size * 1.7;
  // Monospace font, so every chip width is known without measuring.
  const widths = words.map((w) => w.length * size * 0.6 + pad * 2);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  const lefts = widths.map((_, i) => centerX - total / 2 + widths.slice(0, i).reduce((a, b) => a + b, 0) + gap * i);
  const center = (i: number) => lefts[i] + widths[i] / 2;
  const path = ({from, to}: Beam) => {
    const a = center(from);
    const b = center(to);
    const base = y - 8;
    if (from === to) return `M ${a - 28} ${base} C ${a - 110} ${base - 150}, ${a + 110} ${base - 150}, ${a + 28} ${base}`;
    const lift = 70 + Math.abs(b - a) * 0.28;
    return `M ${a} ${base} C ${a} ${base - lift}, ${b} ${base - lift}, ${b} ${base}`;
  };
  return (
    <div style={{position: 'absolute', inset: 0, opacity: Math.min(1, appear)}}>
      <div data-box style={{position: 'absolute', left: lefts[0] - 10, width: total + 20, top: y - 10, height: height + 20}} />
      <svg width={1920} height={1080} style={{position: 'absolute'}}>
        {beams.map((beam, i) =>
          (beam.progress ?? 1) > 0.001 ? (
            <path key={i} d={path(beam)} fill="none" stroke={beam.color ?? colors.yellow} strokeWidth={beam.width}
              strokeLinecap="round" opacity={beam.opacity ?? 0.9} pathLength={1}
              strokeDasharray="1 1" strokeDashoffset={1 - Math.min(1, beam.progress ?? 1)} />
          ) : null,
        )}
      </svg>
      {words.map((word, i) => (
        <div key={i} style={{position: 'absolute', left: lefts[i], top: y, width: widths[i], height, boxSizing: 'border-box',
          display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 18,
          font: `800 ${size}px ${fonts.mono}`, background: highlight[i] ?? colors.panel,
          color: highlight[i] ? colors.outline : colors.ink, border: `4px solid ${highlight[i] ?? colors.off}`,
          boxShadow: `0 8px 0 ${colors.outline}`, opacity: dim.includes(i) ? 0.28 : 1,
          transform: `translateY(${(1 - Math.min(1, Math.max(0, appear * 1.6 - i * 0.07))) * 40}px)`}}>
          {word}
        </div>
      ))}
      {labels?.map((label, i) => (
        <div key={`l${i}`} style={{position: 'absolute', left: lefts[i], top: y + height + 16, width: widths[i],
          textAlign: 'center', font: `800 ${Math.max(22, size * 0.55)}px ${fonts.mono}`, color: colors.yellow,
          opacity: labelOpacity}}>
          {label}
        </div>
      ))}
    </div>
  );
};
