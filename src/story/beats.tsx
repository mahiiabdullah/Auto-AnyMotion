// Beats: small visual events on any story scene, each pinned to a word of the narration and shown when that word
// is spoken. Labels (neutral, gold, a red danger tag), drawn symbols (stars, crosses, hourglass, scale, flag...),
// a word slam, a counter, and things that talk to the viewer: a poll, a quiz with a countdown, "think" and a
// comment box. Beats stay until the scene ends, so a shot builds up like a whiteboard.
import type {ReactNode} from 'react';
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Word} from '../project/types.ts';
import {STORY_FONT} from './ui';

export {BEAT_KINDS} from './options.ts';

export type Beat = {at: string; kind: string; text: string; x: number; y: number};

const LABELS = ['pill', 'gold', 'danger'] as const;
const ICONS = ['star', 'cross', 'question', 'check', 'heart', 'hourglass', 'scale', 'document', 'folder', 'ribbon', 'flag', 'target', 'tent',
  'house', 'money', 'clock', 'fire', 'warning', 'idea', 'lock', 'rifle', 'crown', 'book', 'pin', 'truck', 'digger', 'barrier'] as const;
/** Vehicles and road things sit still (no floating). */
const GROUNDED = ['truck', 'digger', 'barrier'];


const isLabel = (k: string) => (LABELS as readonly string[]).includes(k);
const isIcon = (k: string) => (ICONS as readonly string[]).includes(k);

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const BN = '০১২৩৪৫৬৭৮৯';
const HI = '०१२३४५६७८९';
const toAscii = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d))).replace(/[०-९]/g, (d) => String(HI.indexOf(d)));

/** The first number in a text (Bengali and Hindi digits too), or null. */
export const numberIn = (text: string) => {
  const m = /\d+(?:\.\d+)?/.exec(toAscii(text).replace(/,/g, ''));
  return m ? Number(m[0]) : null;
};

/** Write n with the digits the text uses. */
const digitsLike = (n: number, text: string) => {
  const s = String(n);
  if (/[০-৯]/.test(text)) return s.replace(/\d/g, (d) => BN[Number(d)]);
  if (/[०-९]/.test(text)) return s.replace(/\d/g, (d) => HI[Number(d)]);
  return s;
};

type Lang = 'bn' | 'hi' | 'en';
const langOf = (text: string): Lang => (/[ঀ-৿]/.test(text) ? 'bn' : /[ऀ-ॿ]/.test(text) ? 'hi' : 'en');
const UI: Record<Lang, {comment: string; think: string; answer: string; letters: string[]; tellUs: string; follow: string; following: string}> = {
  bn: {comment: 'কমেন্ট', think: 'ভাবুন', answer: 'উত্তর', letters: ['ক', 'খ', 'গ', 'ঘ'], tellUs: 'কমেন্টে জানান', follow: 'ফলো করুন', following: 'ফলো করা হয়েছে'},
  hi: {comment: 'कमेंट', think: 'सोचिए', answer: 'जवाब', letters: ['क', 'ख', 'ग', 'घ'], tellUs: 'कमेंट में बताइए', follow: 'फ़ॉलो करें', following: 'फ़ॉलो किया'},
  en: {comment: 'Comment', think: 'Think', answer: 'Answer', letters: ['A', 'B', 'C', 'D'], tellUs: 'Tell us in the comments', follow: 'Follow', following: 'Following'},
};

/**
 * The frame each beat appears at. `at` names a word of the narration (the first one after the previous beat's word);
 * beats without a word, or with one that is not said, follow the previous beat after 12 frames.
 */
export const beatFrames = (beats: Beat[], words: Word[], duration: number) => {
  const said = words.map((w) => norm(w.text));
  let from = 0;
  let last = 4;
  return beats.map((b) => {
    const want = String(b.at ?? '').split(/\s+/).map(norm).find(Boolean);
    const matches = (i: number) => !!want && !!said[i] && (said[i] === want || said[i].startsWith(want) || (want.startsWith(said[i]) && said[i].length >= 3));
    let j = -1;
    for (let i = from; i < said.length && j < 0; i++) if (matches(i)) j = i;
    for (let i = 0; i < from && j < 0; i++) if (matches(i)) j = i;
    const frame = j >= 0 ? Math.max(0, words[j].start - 2) : last + 12;
    if (j >= 0) from = j;
    last = Math.min(frame, Math.max(0, duration - 10));
    return last;
  });
};

/** Sound effects for beats (names in public/sfx or public/sfx/story). */
export const beatEffects = (beats: Beat[], frames: number[]) => beats.flatMap((b, i) => {
  const at = frames[i];
  switch (b.kind) {
    case 'danger': return [{name: 'stamp', at, volume: 0.32}];
    case 'cross': return [{name: 'impact', at, volume: 0.22}];
    case 'big': return [{name: 'riser', at: Math.max(0, at - 14), volume: 0.2}, {name: 'impact', at, volume: 0.42}];
    case 'star': case 'check': case 'heart': return [{name: 'ding', at, volume: 0.18}];
    case 'comment': return [{name: 'typing', at: at + 6, volume: 0.18}, {name: 'notify', at: at + 40, volume: 0.3}];
    case 'quiz': return [{name: 'pop', at, volume: 0.2}, {name: 'ding', at: at + QUIZ_REVEAL, volume: 0.3}];
    case 'raise': return [{name: 'riser', at, volume: 0.22}, {name: 'ding', at: at + RAISE_FRAMES, volume: 0.24}];
    case 'candles': return Array.from({length: countOf(b.text, 4)}, (_, i) => ({name: 'pop', at: at + i * CANDLE_GAP, volume: 0.1}));
    case 'follow': return [{name: 'pop', at, volume: 0.18}, {name: 'pop', at: at + FOLLOW_TAP, volume: 0.26}, {name: 'notify', at: at + FOLLOW_TAP + 4, volume: 0.26}];
    case 'truck': return [{name: 'whoosh', at, volume: 0.18}];
    default: return [{name: 'pop', at, volume: isLabel(b.kind) ? 0.16 : 0.2}];
  }
});

const QUIZ_REVEAL = 18 + 90;
const RAISE_FRAMES = 70;
const CANDLE_GAP = 10;
const FOLLOW_TAP = 30;
/** How many things a beat shows: the number in its text, kept to 1..12. */
const countOf = (text: string, fallback: number) => Math.max(1, Math.min(12, Math.round(numberIn(text) ?? fallback)));
const MINT = '#6EE7B7';
const GOLD = '#F5C542';
const RED = '#FF4D5E';
const INK = '#0E1712';

// ---------- layout ----------

type Placed = {b: Beat; at: number; x: number; y: number; w: number; h: number};

const labelWidth = (text: string, size: number) => Math.max(size * 2.2, [...text].length * size * 0.56 + size * 1.3);

/** Screen positions: given ones (fractions, or percent above 1), else labels stack at the top, icons share a row. */
const place = (beats: Beat[], frames: number[], width: number, height: number, u: number): Placed[] => {
  const vertical = height > width;
  const frac = (v: number) => (v > 1 ? v / 100 : v);
  const autoIcons = beats.filter((b) => isIcon(b.kind) && b.kind !== 'cross' && b.kind !== 'star' && !b.x && !b.y);
  const iconX = (k: number) => (autoIcons.length === 1 ? 0.5 : autoIcons.length <= 3 ? 0.25 + (0.5 * k) / (autoIcons.length - 1) : 0.14 + (0.72 * k) / (autoIcons.length - 1));
  const centered = beats.some((b) => ['big', 'count', 'think', 'poll', 'quiz'].includes(b.kind) && !b.x && !b.y);
  const iconRow = vertical ? (centered ? 0.53 : 0.4) : centered ? 0.62 : 0.42;
  let labels = 0;
  let icons = 0;
  const out: Placed[] = [];
  beats.forEach((b, i) => {
    const size = labelSize(b.kind, u, vertical);
    let x = 0.5;
    let y = 0.4;
    let w = 140 * u;
    let h = 140 * u;
    if (isLabel(b.kind)) {
      w = labelWidth(b.text, size);
      h = size * 1.7;
      x = 0.5;
      y = (vertical ? 0.17 : 0.15) + labels++ * (vertical ? 0.052 : 0.09);
    } else if (b.kind === 'star') {
      y = vertical ? 0.13 : 0.14;
      w = 300 * u;
    } else if (b.kind === 'cross') {
      const prev = out[out.length - 1];
      if (prev) ({x, y} = {x: prev.x / width, y: prev.y / height});
      w = h = prev ? Math.min(Math.max(prev.h * 1.3, 90 * u), 170 * u) : 130 * u;
    } else if (isIcon(b.kind)) {
      x = iconX(icons++);
      y = iconRow;
    } else if (b.kind === 'count') {
      y = vertical ? 0.3 : 0.32;
    } else if (b.kind === 'raise') {
      y = vertical ? 0.07 : 0.1;
      w = 300 * u;
      h = 560 * u;
    } else if (b.kind === 'candles') {
      y = vertical ? 0.14 : 0.16;
      w = 520 * u;
    } else if (b.kind === 'follow') {
      y = vertical ? 0.84 : 0.8;
    } else if (b.kind === 'comment') {
      y = vertical ? 0.56 : 0.62;
    } else if (b.kind === 'poll' || b.kind === 'quiz') {
      y = vertical ? 0.4 : 0.45;
    }
    if (b.x || b.y) {
      x = b.x ? frac(b.x) : x;
      y = b.y ? frac(b.y) : y;
    }
    out.push({b, at: frames[i], x: x * width, y: y * height, w, h});
  });
  return out;
};

const labelSize = (kind: string, u: number, vertical: boolean) => (kind === 'gold' ? 36 : kind === 'danger' ? 38 : 31) * u * (vertical ? 1 : 0.92);

// ---------- pieces ----------

const pop = (frame: number, at: number, fps: number, damping = 12) =>
  frame < at ? 0 : spring({frame: frame - at, fps, config: {damping, mass: 0.55}});

const Label = ({p, frame, fps, u, vertical}: {p: Placed; frame: number; fps: number; u: number; vertical: boolean}) => {
  const k = pop(frame, p.at, fps);
  const size = labelSize(p.b.kind, u, vertical);
  const danger = p.b.kind === 'danger';
  const gold = p.b.kind === 'gold';
  const color = danger ? RED : gold ? GOLD : MINT;
  const shake = danger ? Math.sin((frame - p.at) * 1.7) * 6 * Math.max(0, 1 - (frame - p.at) / 10) : 0;
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, transform: `translate(-50%, -50%) translateX(${shake}px) rotate(${danger ? -4 : 0}deg) scale(${0.6 + 0.4 * k})`,
      opacity: Math.min(1, k * 1.6), whiteSpace: 'nowrap', font: `700 ${size}px ${STORY_FONT}`, color: danger ? RED : gold ? '#1B1405' : '#EFFFF8',
      background: danger ? 'rgba(40,6,10,0.82)' : gold ? `linear-gradient(180deg, #FFE08A, ${GOLD})` : 'rgba(10,30,22,0.82)',
      border: `${danger ? 3 : 2}px solid ${color}`, borderRadius: danger ? 10 : 999, padding: `${size * 0.16}px ${size * 0.62}px ${size * 0.24}px`,
      boxShadow: `0 0 ${danger ? 22 : 14}px ${color}${danger ? '99' : '55'}, 0 6px 18px rgba(0,0,0,0.45)`,
      textShadow: danger ? `0 0 10px ${RED}` : 'none'}}>
      {p.b.text}
    </div>
  );
};

/** Draws a stroke from 0 to 1 (for crosses and ticks). */
const draw = (frame: number, at: number, len = 8) => interpolate(frame, [at, at + len], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});

const Star = ({size, glow = 1}: {size: number; glow?: number}) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{filter: `drop-shadow(0 0 ${8 * glow}px ${GOLD}) drop-shadow(0 0 ${3 * glow}px #FFF3C4)`}}>
    <polygon points="50,6 62,38 96,38 68,59 79,92 50,72 21,92 32,59 4,38 38,38" fill={GOLD} stroke="#9C7A1C" strokeWidth={3} strokeLinejoin="round" />
    <polygon points="50,18 58,40 50,36" fill="#FFF3C4" opacity={0.7} />
  </svg>
);

/** One drawn symbol in a 100x100 box. `t` = frames since it appeared (for small motions). */
const Icon = ({kind, t, lang}: {kind: string; t: number; lang: Lang}): ReactNode => {
  const line = {stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const};
  switch (kind) {
    case 'question':
      return <text x="50" y="80" textAnchor="middle" style={{font: `900 92px ${STORY_FONT}`}} fill={GOLD} stroke="#7A5B0E" strokeWidth={2.5}>?</text>;
    case 'check':
      return <><circle cx="50" cy="50" r="42" fill="#2FBF71" {...line} /><path d="M30 52 L45 66 L72 36" fill="none" stroke="#fff" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={70} strokeDashoffset={70 * (1 - Math.min(1, t / 8))} /></>;
    case 'heart':
      return <path d="M50 86 C18 64 8 46 14 30 C20 14 42 12 50 30 C58 12 80 14 86 30 C92 46 82 64 50 86 Z" fill="#5EE08A" {...line}
        transform={`translate(50 50) scale(${1 + 0.05 * Math.sin(t / 5)}) translate(-50 -50)`} />;
    case 'hourglass': {
      const run = Math.min(1, t / 75);
      return <>
        <rect x="18" y="8" width="64" height="9" rx="3" fill="#8B5E34" {...line} /><rect x="18" y="83" width="64" height="9" rx="3" fill="#8B5E34" {...line} />
        <path d="M26 17 C26 40 44 44 44 50 C44 56 26 60 26 83 L74 83 C74 60 56 56 56 50 C56 44 74 40 74 17 Z" fill="rgba(230,240,255,0.18)" {...line} />
        <path d={`M${30 + 14 * run} ${20 + 26 * run} L${70 - 14 * run} ${20 + 26 * run} L52 47 L48 47 Z`} fill={GOLD} opacity={1 - run * 0.9} />
        <path d={`M29 80 Q50 ${80 - 26 * run} 71 80 Z`} fill={GOLD} />
        {run < 1 ? <line x1="50" y1="50" x2="50" y2="78" stroke={GOLD} strokeWidth={2} /> : null}
      </>;
    }
    case 'scale': {
      const tilt = interpolate(t, [0, 30], [0, -9], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
      return <>
        <rect x="47" y="22" width="6" height="64" fill={GOLD} {...line} /><rect x="30" y="86" width="40" height="7" rx="3" fill="#8B5E34" {...line} />
        <g transform={`rotate(${tilt} 50 24)`}>
          <rect x="10" y="21" width="80" height="5" rx="2" fill={GOLD} {...line} />
          <path d="M14 26 L4 52 M14 26 L24 52 M86 26 L76 52 M86 26 L96 52" stroke="#C9A43A" strokeWidth={1.6} />
          <path d="M2 52 Q14 62 26 52 Z" fill={GOLD} {...line} /><path d="M74 52 Q86 62 98 52 Z" fill={GOLD} {...line} />
        </g>
        <circle cx="50" cy="20" r="4.5" fill={GOLD} {...line} />
      </>;
    }
    case 'document':
      return <>
        <path d="M22 8 L64 8 L80 24 L80 92 L22 92 Z" fill="#F3ECDC" {...line} /><path d="M64 8 L64 24 L80 24" fill="#D8CCB0" {...line} />
        {[34, 44, 54, 64, 74].map((y, i) => <line key={y} x1="31" y1={y} x2={i === 4 ? 56 : 71} y2={y} stroke="#9A927F" strokeWidth={3} strokeLinecap="round" />)}
      </>;
    case 'folder':
      return <>
        <path d="M8 26 L36 26 L42 18 L92 18 L92 86 L8 86 Z" fill="#9C7B4A" {...line} />
        <rect x="16" y="30" width="68" height="44" rx="2" fill="#F3ECDC" {...line} />
        {[40, 49, 58].map((y) => <line key={y} x1="24" y1={y} x2="72" y2={y} stroke="#9A927F" strokeWidth={3} strokeLinecap="round" />)}
        <path d="M8 44 L92 44 L92 86 L8 86 Z" fill="#B8925A" {...line} />
      </>;
    case 'ribbon':
      return <path d="M50 40 C36 20 38 6 50 6 C62 6 64 20 50 40 L76 92 L64 92 L50 62 L36 92 L24 92 Z M50 40 C46 34 44 26 44 20 C44 14 56 14 56 20 C56 26 54 34 50 40"
        fill="#16191D" stroke="#E8E8E8" strokeWidth={3} strokeLinejoin="round" fillRule="evenodd" />;
    case 'flag': {
      const wave = (k: number) => Math.sin(t / 6 + k) * 3;
      return <>
        <rect x="14" y="6" width="5" height="90" rx="2" fill="#D9D9D9" {...line} /><circle cx="16.5" cy="6" r="4.5" fill={GOLD} {...line} />
        <path d={`M19 12 Q42 ${8 + wave(0)} 60 ${12 + wave(1)} T94 ${12 + wave(2)} L94 ${58 + wave(2)} Q74 ${54 + wave(1)} 60 ${58 + wave(1)} T19 58 Z`} fill="#006A4E" {...line} />
        <circle cx="52" cy={35 + wave(1) * 0.6} r="13" fill="#F42A41" />
      </>;
    }
    case 'target': {
      const spin = t * 1.5;
      return <g transform={`rotate(${spin} 50 50)`}>
        <circle cx="50" cy="50" r="38" fill="none" stroke={RED} strokeWidth={5} /><circle cx="50" cy="50" r="20" fill="none" stroke={RED} strokeWidth={4} />
        <circle cx="50" cy="50" r="5" fill={RED} />
        {[0, 90, 180, 270].map((a) => <line key={a} x1="50" y1="2" x2="50" y2="22" stroke={RED} strokeWidth={5} transform={`rotate(${a} 50 50)`} />)}
      </g>;
    }
    case 'tent':
      return <><path d="M6 84 L50 14 L94 84 Z" fill="#3B4A3F" {...line} /><path d="M50 14 L38 84 L62 84 Z" fill="#1E2822" {...line} /><line x1="2" y1="86" x2="98" y2="86" {...line} /></>;
    case 'house':
      return <>
        <path d="M8 46 L50 12 L92 46 Z" fill="#C9A35B" {...line} /><rect x="18" y="46" width="64" height="32" fill="#E2C48A" {...line} />
        <rect x="42" y="56" width="16" height="22" fill="#6B4A2A" {...line} /><rect x="24" y="54" width="12" height="10" fill={GOLD} {...line} />
        {[22, 50, 78].map((x) => <line key={x} x1={x} y1="78" x2={x} y2="94" {...line} />)}
      </>;
    case 'money':
      return <>
        <rect x="6" y="26" width="88" height="48" rx="5" fill="#7BC47F" {...line} transform="rotate(-6 50 50)" />
        <rect x="10" y="22" width="88" height="48" rx="5" fill="#9ADB8F" {...line} />
        <circle cx="54" cy="46" r="15" fill="#C9EFC0" {...line} />
        <text x="54" y="55" textAnchor="middle" style={{font: `800 26px ${STORY_FONT}`}} fill="#2F6B33">{lang === 'bn' ? '৳' : lang === 'hi' ? '₹' : '$'}</text>
      </>;
    case 'clock': {
      const a = t * 6;
      return <>
        <circle cx="50" cy="50" r="42" fill="#F3ECDC" {...line} />
        {Array.from({length: 12}, (_, i) => <line key={i} x1="50" y1="12" x2="50" y2={i % 3 ? 16 : 20} stroke={INK} strokeWidth={3} transform={`rotate(${i * 30} 50 50)`} />)}
        <line x1="50" y1="50" x2="50" y2="28" stroke={INK} strokeWidth={5} strokeLinecap="round" transform={`rotate(${a / 12} 50 50)`} />
        <line x1="50" y1="50" x2="50" y2="18" stroke={RED} strokeWidth={3} strokeLinecap="round" transform={`rotate(${a} 50 50)`} />
        <circle cx="50" cy="50" r="4" fill={INK} />
      </>;
    }
    case 'fire': {
      const f = Math.sin(t / 2.5) * 3;
      return <>
        <path d={`M50 94 C22 94 14 70 24 52 C30 42 30 30 28 20 C42 28 46 40 46 48 C52 36 58 24 56 6 C76 22 88 44 84 66 C82 84 68 94 50 94 Z`} fill="#FF7A1A" {...line}
          transform={`translate(0 ${-f * 0.3}) `} />
        <path d={`M50 92 C36 92 32 80 38 70 C42 64 44 58 44 52 C52 58 54 64 54 70 C58 64 60 58 60 52 C70 62 72 74 68 82 C64 90 58 92 50 92 Z`} fill="#FFD23F"
          transform={`translate(${f * 0.4} 0)`} />
      </>;
    }
    case 'warning':
      return <><path d="M50 8 L94 88 L6 88 Z" fill={GOLD} {...line} /><rect x="45" y="34" width="10" height="30" rx="4" fill={INK} /><circle cx="50" cy="75" r="6" fill={INK} /></>;
    case 'idea': {
      const g = 0.6 + 0.4 * Math.abs(Math.sin(t / 8));
      return <>
        {Array.from({length: 7}, (_, i) => <line key={i} x1="50" y1="2" x2="50" y2="10" stroke={GOLD} strokeWidth={4} strokeLinecap="round" opacity={g} transform={`rotate(${-90 + i * 30} 50 40)`} />)}
        <path d="M50 14 C30 14 20 30 24 44 C27 54 36 58 36 70 L64 70 C64 58 73 54 76 44 C80 30 70 14 50 14 Z" fill="#FFE68A" {...line} />
        <rect x="37" y="70" width="26" height="8" fill="#B9BDC4" {...line} /><rect x="39" y="78" width="22" height="8" rx="3" fill="#8E939B" {...line} />
      </>;
    }
    case 'lock':
      return <><path d="M30 46 L30 32 C30 8 70 8 70 32 L70 46" fill="none" stroke="#B9BDC4" strokeWidth={9} />
        <rect x="18" y="44" width="64" height="48" rx="8" fill={GOLD} {...line} /><circle cx="50" cy="64" r="7" fill={INK} /><rect x="47" y="66" width="6" height="14" fill={INK} /></>;
    case 'rifle':
      return <g transform="rotate(-18 50 50)">
        <path d="M4 50 L62 50 L62 44 L96 44 L96 50 L84 50 L84 54 L62 54 L58 66 L46 66 L50 54 L34 54 L24 70 L6 70 L12 56 L4 56 Z" fill="#2A2F2B" {...line} strokeWidth={2.5} />
        <rect x="64" y="38" width="12" height="6" fill="#2A2F2B" {...line} strokeWidth={2} />
      </g>;
    case 'crown':
      return <><path d="M10 76 L16 28 L34 52 L50 20 L66 52 L84 28 L90 76 Z" fill={GOLD} {...line} /><rect x="10" y="76" width="80" height="12" rx="3" fill="#D9A520" {...line} />
        {[16, 50, 84].map((x, i) => <circle key={x} cx={x} cy={i === 1 ? 18 : 26} r="5" fill={RED} {...line} strokeWidth={2} />)}</>;
    case 'book':
      return <><path d="M50 24 C38 16 20 16 6 22 L6 84 C20 78 38 78 50 86 Z" fill="#F3ECDC" {...line} /><path d="M50 24 C62 16 80 16 94 22 L94 84 C80 78 62 78 50 86 Z" fill="#E8DDC4" {...line} />
        {[36, 46, 56].map((y) => <line key={y} x1="14" y1={y} x2="40" y2={y - 3} stroke="#9A927F" strokeWidth={2.5} />)}
        {[36, 46, 56].map((y) => <line key={-y} x1="60" y1={y - 3} x2="86" y2={y} stroke="#9A927F" strokeWidth={2.5} />)}</>;
    case 'truck': {
      const lamp = 0.55 + 0.1 * Math.sin(t / 3);
      return <>
        <path d="M86 58 L150 44 L150 80 L86 70 Z" fill="#FFF3B0" opacity={lamp * 0.35} />
        <rect x="-26" y="34" width="72" height="38" rx="4" fill="#56633E" {...line} />
        <path d="M-26 34 Q10 22 46 34" fill="#6B7A4C" {...line} />
        {[-14, 2, 18, 34].map((x) => <line key={x} x1={x} y1="38" x2={x} y2="68" stroke="#3F4A2C" strokeWidth={2} />)}
        <path d="M48 46 L72 46 L86 60 L86 76 L48 76 Z" fill="#6B7A4C" {...line} />
        <path d="M54 50 L70 50 L80 60 L54 60 Z" fill="#BFE3F2" {...line} strokeWidth={2.5} />
        <rect x="80" y="62" width="7" height="5" fill="#FFE68A" />
        <rect x="-28" y="70" width="116" height="7" fill="#2A2F2B" {...line} strokeWidth={2.5} />
        {[-12, 12, 66].map((x) => <g key={x}><circle cx={x} cy="82" r="11" fill="#1E2320" {...line} /><circle cx={x} cy="82" r="4" fill="#9AA39A" /></g>)}
      </>;
    }
    case 'digger': {
      const lift = Math.sin(t / 10) * 10;
      return <>
        <rect x="-8" y="74" width="64" height="16" rx="8" fill="#2A2F2B" {...line} />
        {[2, 16, 30, 44].map((x) => <circle key={x} cx={x} cy="82" r="4" fill="#6C736C" />)}
        <rect x="-4" y="50" width="52" height="24" rx="3" fill={GOLD} {...line} />
        <path d="M4 50 L4 26 L30 26 L36 50 Z" fill={GOLD} {...line} />
        <path d="M9 31 L27 31 L31 47 L9 47 Z" fill="#BFE3F2" {...line} strokeWidth={2.5} />
        <g transform={`rotate(${-lift} 44 54)`}>
          <path d="M40 52 L84 16 L90 22 L48 60 Z" fill="#E0A82A" {...line} />
          <g transform={`rotate(${lift * 1.6} 87 19)`}>
            <path d="M84 16 L104 54 L97 58 L80 22 Z" fill="#E0A82A" {...line} />
            <path d="M96 52 L116 58 L110 74 L92 66 Z" fill="#8C6A2A" {...line} />
          </g>
        </g>
      </>;
    }
    case 'barrier':
      return <>
        <rect x="6" y="40" width="8" height="52" fill="#3A3F3A" {...line} />
        <g transform={`rotate(${Math.max(0, 14 - t)} 10 46)`}>
          <rect x="6" y="38" width="98" height="14" fill="#FFFFFF" {...line} />
          {[0, 1, 2, 3].map((i) => <path key={i} d={`M${16 + i * 24} 38 L${28 + i * 24} 38 L${22 + i * 24} 52 L${10 + i * 24} 52 Z`} fill={RED} />)}
        </g>
      </>;
    case 'pin':
      return <><ellipse cx="50" cy="92" rx="14" ry="4" fill="rgba(0,0,0,0.4)" />
        <path d="M50 92 C34 66 18 54 18 36 C18 18 32 6 50 6 C68 6 82 18 82 36 C82 54 66 66 50 92 Z" fill={RED} {...line} /><circle cx="50" cy="36" r="12" fill="#FFFFFF" /></>;
    default:
      return null;
  }
};

const IconBeat = ({p, frame, fps, u, lang}: {p: Placed; frame: number; fps: number; u: number; lang: Lang}) => {
  const k = pop(frame, p.at, fps, 10);
  const t = frame - p.at;
  const size = (p.b.kind === 'pin' ? 120 : 170) * u;
  const bob = GROUNDED.includes(p.b.kind) ? 0 : Math.sin(t / 18) * 4 * u;
  // The truck drives in from the left edge instead of popping up.
  const drive = p.b.kind === 'truck' ? -(1 - interpolate(t, [0, 26], [0, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)})) * (p.x + size) : 0;
  const caption = p.b.text.trim();
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, transform: `translate(-50%, -50%) translate(${drive}px, ${bob}px) scale(${p.b.kind === 'truck' ? 1 : k})`, display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
      <svg width={size} height={size} viewBox="0 0 100 100" overflow="visible"
        style={{filter: ['question', 'idea', 'crown', 'star', 'scale'].includes(p.b.kind) ? `drop-shadow(0 0 ${14 * u}px ${GOLD}88)` : `drop-shadow(0 6px ${8 * u}px rgba(0,0,0,0.5))`}}>
        <Icon kind={p.b.kind} t={t} lang={lang} />
      </svg>
      {caption ? (
        <div style={{marginTop: 10 * u, opacity: interpolate(t, [6, 12], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}), whiteSpace: 'nowrap',
          font: `700 ${31 * u}px ${STORY_FONT}`, color: '#EFFFF8', background: 'rgba(10,30,22,0.82)', border: `2px solid ${MINT}`, borderRadius: 999, padding: `${3 * u}px ${18 * u}px ${7 * u}px`}}>
          {caption}
        </div>
      ) : null}
    </div>
  );
};

const CrossBeat = ({p, frame}: {p: Placed; frame: number}) => {
  const a = draw(frame, p.at, 6);
  const b = draw(frame, p.at + 4, 6);
  const s = p.w;
  return (
    <svg width={s} height={s} viewBox="0 0 100 100" style={{position: 'absolute', left: p.x - s / 2, top: p.y - s / 2, filter: `drop-shadow(0 0 10px ${RED})`, overflow: 'visible'}}>
      <line x1="14" y1="14" x2={14 + 72 * a} y2={14 + 72 * a} stroke={RED} strokeWidth={11} strokeLinecap="round" opacity={a > 0 ? 1 : 0} />
      <line x1="86" y1="14" x2={86 - 72 * b} y2={14 + 72 * b} stroke={RED} strokeWidth={11} strokeLinecap="round" opacity={b > 0 ? 1 : 0} />
    </svg>
  );
};

const StarsBeat = ({p, frame, fps, u}: {p: Placed; frame: number; fps: number; u: number}) => {
  const n = Math.max(1, Math.min(12, Math.round(numberIn(p.b.text) ?? 1)));
  const words = p.b.text.replace(/[\d০-৯०-९]+/g, '').trim() ? p.b.text.trim() : '';
  const gap = Math.min(78 * u, (p.w * 2.4) / n);
  const size = Math.min(62 * u, gap * 0.85);
  return (
    <>
      {Array.from({length: n}, (_, i) => {
        const at = p.at + i * 4;
        const k = frame < at ? 0 : spring({frame: frame - at, fps, config: {damping: 14, mass: 0.7}});
        const x = p.x + (i - (n - 1) / 2) * gap;
        const arc = -Math.cos(((i + 0.5) / n - 0.5) * Math.PI) * 18 * u;
        const twinkle = 0.85 + 0.15 * Math.sin((frame - at) / 9 + i);
        return (
          <div key={i} style={{position: 'absolute', left: x - size / 2, top: p.y + arc - size / 2 + (1 - k) * 160 * u, opacity: Math.min(1, k * 1.5),
            transform: `scale(${(0.4 + 0.6 * k) * twinkle})`}}>
            <Star size={size} glow={1 + (1 - k)} />
          </div>
        );
      })}
      {words ? (
        <div style={{position: 'absolute', left: p.x, top: p.y + size * 0.9, transform: 'translateX(-50%)', whiteSpace: 'nowrap',
          opacity: interpolate(frame - p.at, [n * 4, n * 4 + 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
          font: `700 ${29 * u}px ${STORY_FONT}`, color: '#FFF6D6', background: 'rgba(30,24,6,0.8)', border: `2px solid ${GOLD}`, borderRadius: 999, padding: `${3 * u}px ${18 * u}px ${6 * u}px`}}>
          {words}
        </div>
      ) : null}
    </>
  );
};

const BigBeat = ({p, frame, fps, u, width}: {p: Placed; frame: number; fps: number; u: number; width: number}) => {
  const [main, sub] = p.b.text.split('|').map((s) => s.trim());
  const t = frame - p.at;
  const k = frame < p.at ? 0 : spring({frame: t, fps, config: {damping: 9, mass: 0.5}});
  const scale = 1.7 - 0.7 * k;
  const size = Math.min(110 * u, (width * 0.8) / Math.max(3, [...main].length * 0.6));
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, transform: 'translate(-50%, -50%)', opacity: Math.min(1, k * 2)}}>
      <svg width={900 * u} height={900 * u} viewBox="-50 -50 100 100" style={{position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', opacity: 0.55}}>
        {Array.from({length: 22}, (_, i) => (
          <line key={i} x1="0" y1={-9} x2="0" y2={-48} stroke={GOLD} strokeWidth={0.35 + (i % 3) * 0.2} opacity={0.4 + 0.4 * ((i * 7) % 5) / 5}
            transform={`rotate(${i * (360 / 22) + t * 0.4})`} />
        ))}
      </svg>
      <div style={{position: 'relative', transform: `scale(${scale}) rotate(-3deg)`, font: `900 ${size}px ${STORY_FONT}`, color: GOLD, whiteSpace: 'nowrap',
        padding: `${size * 0.08}px ${size * 0.3}px ${size * 0.16}px`, border: `${5 * u}px solid ${GOLD}`, borderRadius: 14 * u, background: 'rgba(16,14,6,0.88)',
        textShadow: `0 0 ${18 * u}px ${GOLD}aa`, boxShadow: `0 0 ${40 * u}px ${GOLD}66`}}>
        {main}
      </div>
      {sub ? (
        <div style={{position: 'absolute', left: '50%', top: '100%', marginTop: 26 * u, transform: `translateX(-50%) scale(${interpolate(t, [10, 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})})`,
          whiteSpace: 'nowrap', font: `800 ${34 * u}px ${STORY_FONT}`, color: '#1B1405', background: GOLD, borderRadius: 999, padding: `${4 * u}px ${20 * u}px ${8 * u}px`}}>
          {sub}
        </div>
      ) : null}
    </div>
  );
};

const CountBeat = ({p, frame, fps, u}: {p: Placed; frame: number; fps: number; u: number}) => {
  const n = numberIn(p.b.text) ?? 0;
  const t = frame - p.at;
  const shown = Math.round(n * interpolate(t, [0, 24], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)}));
  const digits = p.b.text.match(/[\d০-৯०-९][\d০-৯०-९,.]*/)?.[0] ?? '';
  const rest = p.b.text.replace(digits, '').trim();
  const k = pop(frame, p.at, fps);
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, transform: `translate(-50%, -50%) scale(${0.6 + 0.4 * k})`, opacity: Math.min(1, k * 2), textAlign: 'center'}}>
      <div style={{font: `900 ${150 * u}px ${STORY_FONT}`, color: GOLD, lineHeight: 1, textShadow: `0 0 ${24 * u}px ${GOLD}88`}}>{digitsLike(shown, p.b.text)}</div>
      {rest ? <div style={{font: `700 ${40 * u}px ${STORY_FONT}`, color: '#FFFFFF', marginTop: 6 * u, whiteSpace: 'nowrap'}}>{rest}</div> : null}
    </div>
  );
};

/** A card that talks to the viewer: poll and quiz. */
const Card = ({p, frame, fps, u, width, children}: {p: Placed; frame: number; fps: number; u: number; width: number; children: ReactNode}) => {
  const k = pop(frame, p.at, fps, 13);
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, width: Math.min(width * 0.84, 860 * u), transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * k})`, opacity: Math.min(1, k * 1.6),
      background: 'rgba(8,20,15,0.9)', border: `2px solid ${MINT}66`, borderRadius: 26 * u, padding: `${26 * u}px ${30 * u}px`, boxShadow: '0 18px 50px rgba(0,0,0,0.55)'}}>
      {children}
    </div>
  );
};

const Option = ({letter, text, u, state, at, frame}: {letter: string; text: string; u: number; state: 'idle' | 'right' | 'wrong'; at: number; frame: number}) => {
  const k = interpolate(frame, [at, at + 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const color = state === 'right' ? '#2FBF71' : MINT;
  return (
    <div style={{display: 'flex', alignItems: 'center', gap: 18 * u, marginTop: 14 * u, opacity: k * (state === 'wrong' ? 0.35 : 1), transform: `translateX(${(1 - k) * 40}px)`,
      background: state === 'right' ? 'rgba(47,191,113,0.22)' : 'rgba(255,255,255,0.06)', border: `2px solid ${state === 'right' ? color : 'rgba(255,255,255,0.16)'}`,
      borderRadius: 16 * u, padding: `${12 * u}px ${18 * u}px`}}>
      <div style={{width: 52 * u, height: 52 * u, borderRadius: 999, background: state === 'right' ? color : 'rgba(110,231,183,0.16)', color: state === 'right' ? '#062014' : MINT,
        display: 'flex', alignItems: 'center', justifyContent: 'center', font: `800 ${30 * u}px ${STORY_FONT}`, flexShrink: 0}}>{state === 'right' ? '✓' : letter}</div>
      <div style={{font: `700 ${36 * u}px ${STORY_FONT}`, color: '#FFFFFF', lineHeight: 1.2}}>{text}</div>
    </div>
  );
};

const Question = ({text, u}: {text: string; u: number}) => (
  <div style={{font: `800 ${40 * u}px ${STORY_FONT}`, color: GOLD, lineHeight: 1.25, marginBottom: 6 * u}}>{text}</div>
);

const PollBeat = (props: {p: Placed; frame: number; fps: number; u: number; width: number; lang: Lang}) => {
  const {p, frame, u, lang} = props;
  const [question, ...options] = p.b.text.split('|').map((s) => s.trim()).filter(Boolean);
  const ui = UI[lang];
  const pulse = 1 + 0.04 * Math.sin((frame - p.at) / 5);
  return (
    <Card {...props}>
      <Question text={question ?? ''} u={u} />
      {options.slice(0, 4).map((o, i) => <Option key={i} letter={ui.letters[i]} text={o} u={u} state="idle" at={p.at + 8 + i * 6} frame={frame} />)}
      <div style={{marginTop: 20 * u, display: 'flex', justifyContent: 'center'}}>
        <div style={{transform: `scale(${pulse})`, font: `800 ${30 * u}px ${STORY_FONT}`, color: '#1B1405', background: GOLD, borderRadius: 999, padding: `${6 * u}px ${24 * u}px ${9 * u}px`,
          opacity: interpolate(frame, [p.at + 20, p.at + 28], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}}>
          {ui.tellUs}: {options.slice(0, 4).map((_, i) => ui.letters[i]).join(' / ')}
        </div>
      </div>
    </Card>
  );
};

/** A ring that drains over `len` frames with the seconds left in it. */
const Countdown = ({start, len, frame, u, lang}: {start: number; len: number; frame: number; u: number; lang: Lang}) => {
  const left = Math.max(0, Math.min(1, 1 - (frame - start) / len));
  const secs = Math.max(1, Math.ceil(left * (len / 30)));
  const r = 40;
  return (
    <svg width={96 * u} height={96 * u} viewBox="0 0 100 100">
      <circle cx="50" cy="50" r={r} fill="rgba(0,0,0,0.4)" stroke="rgba(255,255,255,0.18)" strokeWidth={8} />
      <circle cx="50" cy="50" r={r} fill="none" stroke={GOLD} strokeWidth={8} strokeLinecap="round" strokeDasharray={2 * Math.PI * r}
        strokeDashoffset={2 * Math.PI * r * (1 - left)} transform="rotate(-90 50 50)" />
      <text x="50" y="62" textAnchor="middle" style={{font: `900 36px ${STORY_FONT}`}} fill="#FFFFFF">{digitsLike(secs, lang === 'bn' ? '০' : lang === 'hi' ? '०' : '0')}</text>
    </svg>
  );
};

const QuizBeat = (props: {p: Placed; frame: number; fps: number; u: number; width: number; lang: Lang; duration: number}) => {
  const {p, frame, u, lang, duration} = props;
  const [question, ...raw] = p.b.text.split('|').map((s) => s.trim()).filter(Boolean);
  const options = raw.slice(0, 4).map((o) => ({text: o.replace(/^\*/, '').trim(), right: o.startsWith('*')}));
  const shown = p.at + 8 + options.length * 6;
  const reveal = Math.min(p.at + QUIZ_REVEAL, duration - 14);
  const counting = frame >= shown && frame < reveal;
  return (
    <Card {...props}>
      <div style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 * u}}>
        <Question text={question ?? ''} u={u} />
        <div style={{opacity: counting ? 1 : 0}}><Countdown start={shown} len={Math.max(20, reveal - shown)} frame={frame} u={u} lang={lang} /></div>
      </div>
      {options.map((o, i) => (
        <Option key={i} letter={UI[lang].letters[i]} text={o.text} u={u} at={p.at + 8 + i * 6} frame={frame}
          state={frame < reveal ? 'idle' : o.right ? 'right' : 'wrong'} />
      ))}
    </Card>
  );
};

const ThinkBeat = ({p, frame, fps, u, lang, duration}: {p: Placed; frame: number; fps: number; u: number; lang: Lang; duration: number}) => {
  const k = pop(frame, p.at, fps);
  const len = Math.max(30, Math.min(90, duration - p.at - 10));
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, transform: `translate(-50%, -50%) scale(${0.7 + 0.3 * k})`, opacity: Math.min(1, k * 1.6),
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 * u}}>
      <div style={{position: 'relative'}}>
        <div style={{transform: `scale(${1.9})`}}><Countdown start={p.at + 6} len={len} frame={frame} u={u} lang={lang} /></div>
      </div>
      <div style={{marginTop: 40 * u, font: `800 ${44 * u}px ${STORY_FONT}`, color: '#FFFFFF', textAlign: 'center', maxWidth: 820 * u, lineHeight: 1.25,
        textShadow: '0 3px 10px rgba(0,0,0,0.8)'}}>{p.b.text}</div>
      <div style={{font: `800 ${28 * u}px ${STORY_FONT}`, color: '#1B1405', background: GOLD, borderRadius: 999, padding: `${4 * u}px ${18 * u}px ${7 * u}px`}}>{UI[lang].think}…</div>
    </div>
  );
};

const CommentBeat = ({p, frame, fps, u, width, lang}: {p: Placed; frame: number; fps: number; u: number; width: number; lang: Lang}) => {
  const k = pop(frame, p.at, fps, 13);
  const chars = [...p.b.text];
  const typed = chars.slice(0, Math.max(0, Math.floor((frame - p.at - 6) / 2.2))).join('');
  const done = typed.length >= p.b.text.length;
  const doneAt = p.at + 6 + chars.length * 2.2;
  const heart = frame < doneAt + 4 ? 0 : spring({frame: frame - doneAt - 4, fps, config: {damping: 8, mass: 0.5}});
  const caret = !done && Math.floor(frame / 8) % 2 === 0;
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, width: Math.min(width * 0.8, 760 * u), transform: `translate(-50%, -50%) translateY(${(1 - k) * 40}px)`, opacity: Math.min(1, k * 1.6)}}>
      <div style={{display: 'inline-block', font: `800 ${24 * u}px ${STORY_FONT}`, color: '#1B1405', background: GOLD, borderRadius: `${10 * u}px ${10 * u}px 0 0`, padding: `${2 * u}px ${14 * u}px ${4 * u}px`}}>
        {UI[lang].comment}
      </div>
      <div style={{display: 'flex', alignItems: 'center', gap: 18 * u, background: 'rgba(10,16,14,0.92)', border: '2px solid rgba(255,255,255,0.14)',
        borderRadius: `0 ${18 * u}px ${18 * u}px ${18 * u}px`, padding: `${18 * u}px ${22 * u}px`}}>
        <svg width={56 * u} height={56 * u} viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#2D3A34" /><circle cx="50" cy="40" r="16" fill="#9FB3A8" /><path d="M20 84 C24 62 76 62 80 84 Z" fill="#9FB3A8" /></svg>
        <div style={{flex: 1, font: `700 ${38 * u}px ${STORY_FONT}`, color: '#FFFFFF', minHeight: 46 * u}}>
          {typed}<span style={{opacity: caret ? 1 : 0, color: GOLD}}>|</span>
        </div>
        <svg width={52 * u} height={52 * u} viewBox="0 0 100 100" style={{transform: `scale(${0.5 + 0.7 * heart})`, opacity: Math.min(1, heart * 2)}}>
          <path d="M50 86 C18 64 8 46 14 30 C20 14 42 12 50 30 C58 12 80 14 86 30 C92 46 82 64 50 86 Z" fill="#5EE08A" />
        </svg>
      </div>
    </div>
  );
};

/** A flag hoisted up a tall pole (x, y = the pole's top), with light behind it once it reaches the top. */
const RaiseBeat = ({p, frame, fps, u, height}: {p: Placed; frame: number; fps: number; u: number; height: number}) => {
  const t = frame - p.at;
  const pole = Math.min(p.h, height * 0.3);
  const grow = interpolate(t, [0, 14], [0, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const up = interpolate(t, [10, 10 + RAISE_FRAMES], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.sin)});
  const glow = interpolate(t, [RAISE_FRAMES - 10, RAISE_FRAMES + 20], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const fw = 170 * u;
  const fh = fw * 0.6;
  const top = pole * (1 - grow);
  const flagY = top + 10 * u + (pole - fh - 30 * u) * (1 - up);
  const wave = (k: number) => Math.sin(t / 5 + k) * 6 * (0.4 + 0.6 * up);
  const caption = p.b.text.trim();
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, width: 0, height: 0}}>
      <svg width={900 * u} height={900 * u} viewBox="-450 -450 900 900" style={{position: 'absolute', left: 15 * u + fw / 2 - 450 * u, top: 10 * u + fh / 2 - 450 * u, opacity: glow * 0.9}}>
        <defs><radialGradient id="raise-sun"><stop offset="0" stopColor="#FFE9A8" stopOpacity="0.85" /><stop offset="0.35" stopColor="#FFC85A" stopOpacity="0.35" /><stop offset="1" stopColor="#FFC85A" stopOpacity="0" /></radialGradient></defs>
        <g transform={`rotate(${t * 0.25})`} opacity={0.45}>
          {Array.from({length: 14}, (_, i) => <path key={i} d="M0 0 L-26 -440 L26 -440 Z" fill="#FFE2A0" opacity={0.35} transform={`rotate(${(i * 360) / 14})`} />)}
        </g>
        <circle r="300" fill="url(#raise-sun)" />
      </svg>
      <svg width={fw + 40 * u} height={pole + 20 * u} viewBox={`0 0 ${fw + 40 * u} ${pole + 20 * u}`} style={{position: 'absolute', left: -10 * u, top: 0, overflow: 'visible',
        filter: `drop-shadow(0 6px ${10 * u}px rgba(0,0,0,0.5))`}}>
        <rect x={6 * u} y={top} width={9 * u} height={pole - top} rx={4 * u} fill="#E6E6E6" stroke={INK} strokeWidth={2.5 * u} />
        <circle cx={10.5 * u} cy={top} r={9 * u} fill={GOLD} stroke={INK} strokeWidth={2.5 * u} opacity={grow} />
        {grow > 0.9 ? (
          <g transform={`translate(${15 * u} ${flagY})`}>
            <path d={`M0 0 Q${fw * 0.35} ${wave(0)} ${fw * 0.6} ${wave(1)} T${fw} ${wave(2)} L${fw} ${fh + wave(2)} Q${fw * 0.7} ${fh + wave(1)} ${fw * 0.5} ${fh + wave(1)} T0 ${fh} Z`}
              fill="#006A4E" stroke={INK} strokeWidth={2.5 * u} strokeLinejoin="round" />
            <circle cx={fw * 0.45} cy={fh / 2 + wave(1) * 0.6} r={fh * 0.3} fill="#F42A41" />
          </g>
        ) : null}
      </svg>
      {caption ? (
        <div style={{position: 'absolute', left: 10 * u, top: pole + 26 * u, transform: `translateX(-50%) scale(${pop(frame, p.at + 10 + RAISE_FRAMES, fps, 11)})`, whiteSpace: 'nowrap',
          font: `800 ${34 * u}px ${STORY_FONT}`, color: '#1B1405', background: GOLD, borderRadius: 999, padding: `${4 * u}px ${22 * u}px ${8 * u}px`, boxShadow: `0 0 ${24 * u}px ${GOLD}88`}}>
          {caption}
        </div>
      ) : null}
    </div>
  );
};

/** Memorial candles (text = how many) lit one after another, flames flickering; any words become a caption. */
const CandlesBeat = ({p, frame, fps, u}: {p: Placed; frame: number; fps: number; u: number}) => {
  const n = countOf(p.b.text, 4);
  const words = p.b.text.replace(/[\d০-৯०-९]+/g, '').trim() ? p.b.text.trim() : '';
  const gap = Math.min(110 * u, (p.w * 1.6) / n);
  const cw = gap * 0.42;
  const ch = cw * 2.1;
  return (
    <>
      {Array.from({length: n}, (_, i) => {
        const at = p.at + i * CANDLE_GAP;
        const k = pop(frame, p.at + i * 3, fps, 12);
        const lit = frame < at + 6 ? 0 : spring({frame: frame - at - 6, fps, config: {damping: 10, mass: 0.5}});
        const flick = 1 + 0.08 * Math.sin(frame / 2.3 + i * 1.7) + 0.05 * Math.sin(frame / 3.7 + i);
        const sway = Math.sin(frame / 4.1 + i * 2) * 3;
        const x = p.x + (i - (n - 1) / 2) * gap;
        return (
          <svg key={i} width={cw * 3} height={ch * 2} viewBox="-60 -110 120 160" style={{position: 'absolute', left: x - cw * 1.5, top: p.y - ch, overflow: 'visible',
            transform: `scale(${k})`, transformOrigin: '50% 75%'}}>
            <ellipse cx="0" cy="-58" rx={34 * lit} ry={44 * lit} fill="#FFC85A" opacity={0.22 * flick} />
            <rect x="-14" y="-30" width="28" height="74" rx="4" fill="#F4EEDC" stroke={INK} strokeWidth="2.5" />
            <path d="M-14 -24 Q-6 -18 0 -26 Q6 -18 14 -24" fill="none" stroke="#D9CFB4" strokeWidth="3" />
            <line x1="0" y1="-30" x2="0" y2="-40" stroke={INK} strokeWidth="2.5" />
            <g transform={`translate(0 -42) rotate(${sway}) scale(${lit * flick})`}>
              <path d="M0 -36 C12 -18 12 -4 0 0 C-12 -4 -12 -18 0 -36 Z" fill="#FFB52E" />
              <path d="M0 -20 C6 -10 6 -3 0 0 C-6 -3 -6 -10 0 -20 Z" fill="#FFF3C4" />
            </g>
          </svg>
        );
      })}
      {words ? (
        <div style={{position: 'absolute', left: p.x, top: p.y + ch * 0.95, transform: 'translateX(-50%)', whiteSpace: 'nowrap',
          opacity: interpolate(frame - p.at, [n * CANDLE_GAP, n * CANDLE_GAP + 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
          font: `700 ${30 * u}px ${STORY_FONT}`, color: '#FFF6D6', background: 'rgba(30,24,6,0.8)', border: `2px solid ${GOLD}`, borderRadius: 999, padding: `${3 * u}px ${18 * u}px ${6 * u}px`}}>
          {words}
        </div>
      ) : null}
    </>
  );
};

/** A follow button that a hand taps; the text (series or channel name) sits above it. */
const FollowBeat = ({p, frame, fps, u, lang}: {p: Placed; frame: number; fps: number; u: number; lang: Lang}) => {
  const k = pop(frame, p.at, fps, 12);
  const t = frame - p.at;
  const press = interpolate(t, [FOLLOW_TAP - 4, FOLLOW_TAP, FOLLOW_TAP + 5], [1, 0.9, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const done = t >= FOLLOW_TAP;
  const hand = interpolate(t, [8, FOLLOW_TAP - 2, FOLLOW_TAP + 18, FOLLOW_TAP + 30], [1, 0, 0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const ring = done ? Math.sin((t - FOLLOW_TAP) / 1.6) * 16 * Math.max(0, 1 - (t - FOLLOW_TAP) / 24) : 0;
  const name = p.b.text.trim();
  return (
    <div style={{position: 'absolute', left: p.x, top: p.y, transform: `translate(-50%, -50%) scale(${k})`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 * u}}>
      {name ? <div style={{font: `800 ${36 * u}px ${STORY_FONT}`, color: '#FFF', textShadow: '0 3px 10px rgba(0,0,0,0.7)', whiteSpace: 'nowrap'}}>{name}</div> : null}
      <div style={{position: 'relative', display: 'flex', alignItems: 'center', gap: 16 * u, transform: `scale(${press})`, whiteSpace: 'nowrap',
        background: done ? 'rgba(40,44,42,0.95)' : '#E5484D', color: '#FFF', borderRadius: 999, padding: `${14 * u}px ${34 * u}px ${18 * u}px`,
        font: `800 ${42 * u}px ${STORY_FONT}`, border: done ? '2px solid rgba(255,255,255,0.25)' : '2px solid #FF8A8F', boxShadow: done ? 'none' : '0 10px 30px rgba(229,72,77,0.5)'}}>
        <svg width={44 * u} height={44 * u} viewBox="0 0 24 24" style={{transform: `rotate(${ring}deg)`}}>
          <path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6z M9.5 19a2.5 2.5 0 0 0 5 0z" fill="#FFF" />
        </svg>
        {done ? UI[lang].following : UI[lang].follow}
        {done ? <svg width={38 * u} height={38 * u} viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5" fill="none" stroke={MINT} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
        <svg width={110 * u} height={110 * u} viewBox="0 0 100 100" style={{position: 'absolute', right: -40 * u, top: 24 * u, transform: `translate(${hand * 160 * u}px, ${hand * 200 * u}px)`, opacity: 1 - hand * 0.6}}>
          <path d="M40 10 C46 10 48 14 48 18 L48 44 L70 47 C80 49 84 55 82 64 L76 88 C75 92 71 95 67 95 L44 95 C40 95 37 93 35 90 L20 66 C17 61 19 56 24 55 C28 54 31 56 33 59 L34 61 L34 18 C34 13 36 10 40 10 Z"
            fill="#FFFFFF" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
};

/** All beats of a scene, drawn over the shot and under the captions. */
export const Beats = ({beats, words, duration}: {beats: Beat[]; words: Word[]; duration: number}) => {
  const frame = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  if (!beats.length) return null;
  const vertical = height > width;
  const u = vertical ? width / 1080 : height / 1080;
  const frames = beatFrames(beats, words, duration);
  const placed = place(beats, frames, width, height, u);
  const lang = langOf(beats.map((b) => b.text).join(' ') + words.map((w) => w.text).join(' '));
  return (
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
      {placed.map((p, i) => {
        if (frame < p.at) return null;
        const common = {p, frame, fps, u};
        if (isLabel(p.b.kind)) return <Label key={i} {...common} vertical={vertical} />;
        if (p.b.kind === 'cross') return <CrossBeat key={i} p={p} frame={frame} />;
        if (p.b.kind === 'star') return <StarsBeat key={i} {...common} />;
        if (isIcon(p.b.kind)) return <IconBeat key={i} {...common} lang={lang} />;
        switch (p.b.kind) {
          case 'big': return <BigBeat key={i} {...common} width={width} />;
          case 'count': return <CountBeat key={i} {...common} />;
          case 'poll': return <PollBeat key={i} {...common} width={width} lang={lang} />;
          case 'quiz': return <QuizBeat key={i} {...common} width={width} lang={lang} duration={duration} />;
          case 'think': return <ThinkBeat key={i} {...common} lang={lang} duration={duration} />;
          case 'comment': return <CommentBeat key={i} {...common} width={width} lang={lang} />;
          case 'raise': return <RaiseBeat key={i} {...common} height={height} />;
          case 'candles': return <CandlesBeat key={i} {...common} />;
          case 'follow': return <FollowBeat key={i} {...common} lang={lang} />;
          default: return null;
        }
      })}
    </div>
  );
};
