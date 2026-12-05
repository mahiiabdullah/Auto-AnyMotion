// Story overlays drawn in screen space: captions, speech bubbles with a name tag, taped time/place labels, stamps.
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Word} from '../project/types.ts';

export const STORY_FONT = '"Anek Bangla", "Noto Sans Bengali", "Noto Sans Devanagari", Nunito, sans-serif';

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');

/** True when a word is one of the keywords (or part of a keyword phrase). */
export const isKeyword = (word: string, keywords: string[]) => {
  const w = norm(word);
  if (!w) return false;
  return keywords.some((k) => k.split(/\s+/).map(norm).filter(Boolean).includes(w));
};

/** Group spoken words into short caption lines: split at sentence ends, commas when long, or a character limit. */
export const captionChunks = (words: Word[], maxChars: number) => {
  const chunks: Word[][] = [];
  let cur: Word[] = [];
  const len = (ws: Word[]) => ws.reduce((n, w) => n + w.text.length + 1, 0);
  for (const w of words) {
    if (cur.length && len([...cur, w]) > maxChars) {
      chunks.push(cur);
      cur = [];
    }
    cur.push(w);
    if (/[.!?।|]$/.test(w.text) || (/[,;:]$/.test(w.text) && len(cur) > maxChars * 0.55)) {
      chunks.push(cur);
      cur = [];
    }
  }
  if (cur.length) chunks.push(cur);
  return chunks;
};

/**
 * Captions. 'box': bold text on a dark rounded box; the word being spoken is lit, keywords use the accent color.
 * 'plain': small white subtitle text with a soft shadow (documentary and horror look).
 */
export const StoryCaptions = ({words, keywords, style, accent}: {words: Word[]; keywords: string[]; style: 'box' | 'plain'; accent: string}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const vertical = height > width;
  const maxChars = style === 'plain' ? (vertical ? 34 : 64) : vertical ? 26 : 40;
  const chunks = captionChunks(words, maxChars);
  const active = chunks.find((c, i) => frame >= c[0].start - 2 && frame <= (chunks[i + 1]?.[0].start ?? c[c.length - 1].end + 12) - 2);
  if (!active) return null;
  const since = frame - active[0].start + 2;
  const enter = interpolate(since, [0, 5], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  if (style === 'plain') {
    return (
      <div style={{position: 'absolute', left: 0, right: 0, bottom: vertical ? 300 : 46, display: 'flex', justifyContent: 'center', padding: '0 80px', opacity: enter}}>
        <div style={{font: `600 ${vertical ? 44 : 34}px ${STORY_FONT}`, color: '#FFFFFF', textAlign: 'center', lineHeight: 1.35,
          textShadow: '0 2px 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
          {active.map((w, i) => <span key={i} style={{color: isKeyword(w.text, keywords) ? accent : '#FFFFFF'}}>{w.text} </span>)}
        </div>
      </div>
    );
  }
  const size = vertical ? 58 : 50;
  return (
    <div style={{position: 'absolute', left: 0, right: 0, ...(vertical ? {top: height * 0.7} : {bottom: 54}), display: 'flex', justifyContent: 'center',
      transform: `translateY(${(1 - enter) * 14}px)`, opacity: enter}}>
      <div style={{maxWidth: vertical ? width - 120 : width * 0.72, background: 'rgba(18,18,22,0.86)', borderRadius: 18, padding: vertical ? '14px 26px 18px' : '10px 26px 14px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.35)', font: `700 ${size}px ${STORY_FONT}`, lineHeight: 1.28, textAlign: 'center', color: '#FFFFFF'}}>
        {active.map((w, i) => {
          const now = frame >= w.start && frame <= w.end + 3;
          const key = isKeyword(w.text, keywords);
          return (
            <span key={i} style={{color: key ? accent : '#FFFFFF', display: 'inline-block', transform: now ? 'scale(1.07)' : 'none', textShadow: now ? `0 0 14px ${key ? accent : 'rgba(255,255,255,0.5)'}` : 'none',
              marginRight: '0.24em'}}>{w.text}</span>
          );
        })}
      </div>
    </div>
  );
};

/** A speech bubble with the speaker's name on a tag, its tail pointing at (tailX, tailY) in screen pixels. */
export const Bubble = ({text, name, at, tailX, tailY, keywords, accent}: {
  text: string; name: string; at: number; tailX: number; tailY: number; keywords: string[]; accent: string;
}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  if (frame < at) return null;
  const pop = spring({frame: frame - at, fps, config: {damping: 13, mass: 0.6}});
  const vertical = height > width;
  const size = vertical ? 46 : 40;
  const bw = Math.min(vertical ? width - 120 : 760, Math.max(360, text.length * size * 0.42 + 80));
  const lines = Math.ceil((text.length * size * 0.5) / (bw - 60));
  const bh = lines * size * 1.3 + 44;
  // Above the speaker's head when there is room, otherwise at the top of the frame.
  let x = Math.max(40, Math.min(width - bw - 40, tailX - bw / 2));
  let y = tailY - bh - 70;
  if (y < (vertical ? 200 : 60)) y = vertical ? 200 : 60;
  const tailTop = y + bh;
  const tx = Math.max(x + 40, Math.min(x + bw - 40, tailX));
  const words = text.split(/\s+/);
  return (
    <div style={{position: 'absolute', left: x, top: y, width: bw, transform: `scale(${0.6 + 0.4 * pop})`, transformOrigin: `${tx - x}px ${bh}px`, opacity: Math.min(1, pop * 1.4)}}>
      <svg style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}} width={bw} height={bh}>
        <path d={`M${tx - x - 22},${bh - 4} L${Math.max(-x + 20, Math.min(tailX - x, bw + 200))},${Math.min(tailY - y - 30, tailTop - y + 60)} L${tx - x + 18},${bh - 4} Z`}
          fill="#FFFFFF" stroke="#1C1C1C" strokeWidth={3} strokeLinejoin="round" />
      </svg>
      <div style={{position: 'relative', background: '#FFFFFF', border: '3px solid #1C1C1C', borderRadius: 22, padding: '20px 26px 18px', minHeight: bh - 44,
        font: `700 ${size}px ${STORY_FONT}`, color: '#1C1C1C', lineHeight: 1.28, boxShadow: '0 10px 24px rgba(0,0,0,0.25)'}}>
        {words.map((w, i) => <span key={i} style={{color: isKeyword(w, keywords) ? '#D7263D' : '#1C1C1C'}}>{w} </span>)}
      </div>
      {name ? (
        <div style={{position: 'absolute', left: 18, top: -20, background: accent, color: '#1C1C1C', font: `800 ${size * 0.55}px ${STORY_FONT}`,
          padding: '3px 12px 4px', borderRadius: 8, border: '2.5px solid #1C1C1C'}}>{name}</div>
      ) : null}
    </div>
  );
};

/** A paper strip taped at the top: "Two years later · Dhaka", with a clock icon. */
export const TapeLabel = ({text, at = 4}: {text: string; at?: number}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  if (!text || frame < at) return null;
  const k = spring({frame: frame - at, fps, config: {damping: 15}});
  const vertical = height > width;
  const size = vertical ? 44 : 38;
  return (
    <div style={{position: 'absolute', left: vertical ? 50 : 60, top: vertical ? 230 : 56, transform: `translateX(${(1 - k) * -500}px) rotate(-2.2deg)`,
      background: '#F5EEDB', padding: '12px 26px 12px 18px', display: 'flex', alignItems: 'center', gap: 14, boxShadow: '0 6px 16px rgba(0,0,0,0.28)',
      font: `700 ${size}px ${STORY_FONT}`, color: '#2A2420', clipPath: 'polygon(0 6%, 3% 0, 97% 4%, 100% 0, 99% 94%, 96% 100%, 2% 96%, 0 100%)'}}>
      <svg width={size} height={size} viewBox="0 0 40 40">
        <circle cx={20} cy={20} r={16} fill="none" stroke="#2A2420" strokeWidth={3.5} />
        <path d="M20,10 L20,20 L27,24" stroke="#2A2420" strokeWidth={3.5} fill="none" strokeLinecap="round" />
      </svg>
      <span>{text}</span>
      <div style={{position: 'absolute', left: -14, top: -10, width: 64, height: 26, background: 'rgba(240,226,180,0.75)', transform: 'rotate(-28deg)'}} />
    </div>
  );
};

/** A red rubber stamp that slams in at `at`. */
export const Stamp = ({text, at, x = 0.5, y = 0.36}: {text: string; at: number; x?: number; y?: number}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  if (!text || frame < at) return null;
  const t = frame - at;
  const k = interpolate(t, [0, 5], [0, 1], {extrapolateRight: 'clamp'});
  const scale = interpolate(k, [0, 1], [2.2, 1]);
  const shake = t < 9 ? Math.sin(t * 2.8) * (9 - t) * 0.6 : 0;
  const vertical = height > width;
  const size = vertical ? 56 : 54;
  return (
    <div style={{position: 'absolute', left: width * x, top: height * y, transform: `translate(-50%, -50%) translate(${shake}px, ${shake * 0.6}px) rotate(-7deg) scale(${scale})`,
      opacity: k, border: '6px solid #D7263D', borderRadius: 14, padding: '8px 26px 10px', color: '#D7263D', font: `800 ${size}px ${STORY_FONT}`,
      background: 'rgba(255,248,240,0.92)', boxShadow: '0 8px 20px rgba(0,0,0,0.25)', whiteSpace: 'nowrap'}}>
      <div style={{position: 'absolute', inset: 5, border: '2.5px solid #D7263D', borderRadius: 9}} />
      {text}
    </div>
  );
};
