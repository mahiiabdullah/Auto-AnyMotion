// Flat motion graphics drawn beside a real speaker. Each one draws on a 1000x720 design canvas
// (or a 1060x250 lower-third card when `compact`), which TalkingVideo scales into the free area.
import {createContext, useContext, type FC, type ReactNode} from 'react';
import * as Lucide from 'lucide-react';
import {Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {useProps, useSteps} from '../kit/scene';
import {fonts} from '../kit/theme';
import {parseLines} from '../templates/specs.ts';
import type {Look} from './look.ts';

export const DESIGN = {w: 1000, h: 720};
export const COMPACT = {w: 1060, h: 250};

export const TalkLook = createContext<{look: Look; compact: boolean}>({look: null as unknown as Look, compact: false});
const useLook = () => useContext(TalkLook);

type Props = Record<string, any>;

type F = {frame: number; fps: number};
const useF = (): F => ({frame: useCurrentFrame(), fps: useVideoConfig().fps});

/** 0 -> 1 with a soft bounce, starting at `at` (frames into the beat). Plain functions, safe inside loops. */
const pop = (f: F, at: number, damping = 14) => spring({frame: f.frame - at, fps: f.fps, config: {damping, mass: 0.6}});

const ease = (f: F, at: number, duration = 14) =>
  interpolate(f.frame, [at, at + duration], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

/** Frame where step i shows; things without a step appear right away. */
const stepAt = (steps: number[], i: number) => steps[i] ?? 4;

const pascal = (name: string) => String(name ?? '').trim().replace(/(^|[-_\s]+)(\w)/g, (_m, _s, c: string) => c.toUpperCase());

export const TalkIcon = ({name, size, color}: {name: string; size: number; color: string}) => {
  const icons = Lucide as unknown as Record<string, FC<{size?: number; color?: string; strokeWidth?: number}>>;
  const Found = icons[pascal(name)] ?? icons[`${pascal(name)}Icon`] ?? icons.Sparkles;
  return <Found size={size} color={color} strokeWidth={2.2} />;
};

/** Text with *starred* words in the accent color. */
const Marked = ({text, color}: {text: string; color: string}) => (
  <>
    {String(text ?? '').split(/(\*[^*]+\*)/g).map((part, i) =>
      part.startsWith('*') && part.endsWith('*') && part.length > 2
        ? <span key={i} style={{color}}>{part.slice(1, -1)}</span>
        : <span key={i}>{part}</span>)}
  </>
);

const Heading = ({text, size = 54}: {text: string; size?: number}) => {
  const {look} = useLook();
  const F = useF();
  const t = ease(F, 2, 14);
  if (!text) return null;
  return (
    <div style={{font: `900 ${size}px ${fonts.body}`, color: look.ink, lineHeight: 1.15, marginBottom: 34, opacity: t,
      transform: `translateY(${(1 - t) * 18}px)`}}>
      <Marked text={text} color={look.accent} />
      <div style={{width: 90 * t, height: 7, borderRadius: 4, background: look.accent, marginTop: 16}} />
    </div>
  );
};

const Card = ({children, style}: {children: ReactNode; style?: React.CSSProperties}) => {
  const {look} = useLook();
  return (
    <div style={{background: look.panel, border: `${look.border}px solid ${look.line}`, borderRadius: 26, boxShadow: look.shadow, ...style}}>
      {children}
    </div>
  );
};

const Page = ({children, center}: {children: ReactNode; center?: boolean}) => (
  <div style={{width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: center ? 'center' : 'center'}}>
    {children}
  </div>
);

// ---------- graphics ----------

const Headline = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look, compact} = useLook();
  const t = pop(F, 3);
  const sub = ease(F, stepAt(steps, 0));
  if (compact) {
    return (
      <Card style={{width: '100%', height: '100%', padding: '34px 44px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
        justifyContent: 'center', borderLeft: `14px solid ${look.accent}`, transform: `translateX(${(1 - t) * -60}px)`, opacity: Math.min(1, t * 1.4)}}>
        {p.kicker ? <div style={{font: `800 26px ${fonts.mono}`, color: look.accent, letterSpacing: 2, textTransform: 'uppercase'}}>{p.kicker}</div> : null}
        <div style={{font: `900 64px ${fonts.body}`, color: look.ink, lineHeight: 1.1}}><Marked text={p.title} color={look.accent} /></div>
        {p.subtitle ? <div style={{font: `600 32px ${fonts.body}`, color: look.muted, marginTop: 6, opacity: sub}}>{p.subtitle}</div> : null}
      </Card>
    );
  }
  return (
    <Page>
      {p.kicker ? (
        <div style={{alignSelf: 'flex-start', font: `800 28px ${fonts.mono}`, color: look.accent, background: look.soft, borderRadius: 999,
          padding: '10px 26px', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 30, opacity: t}}>{p.kicker}</div>
      ) : null}
      <div style={{font: `900 96px ${fonts.body}`, color: look.ink, lineHeight: 1.08, transform: `translateY(${(1 - t) * 40}px)`, opacity: Math.min(1, t * 1.3)}}>
        <Marked text={p.title} color={look.accent} />
      </div>
      {p.subtitle ? (
        <div style={{font: `600 44px ${fonts.body}`, color: look.muted, marginTop: 34, opacity: sub, transform: `translateY(${(1 - sub) * 20}px)`}}>{p.subtitle}</div>
      ) : null}
    </Page>
  );
};

const IconCards = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look} = useLook();
  const items: {icon: string; text: string}[] = p.items ?? [];
  const cols = items.length > 4 ? 3 : 2;
  return (
    <Page>
      <Heading text={p.heading} />
      <div style={{display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 26}}>
        {items.map((item, i) => {
          const t = pop(F, stepAt(steps, i));
          return (
            <Card key={i} style={{padding: cols === 3 ? '28px 24px' : '34px 30px', display: 'flex', alignItems: 'center', gap: 22,
              transform: `scale(${0.85 + 0.15 * t}) translateY(${(1 - t) * 30}px)`, opacity: Math.min(1, t * 1.5)}}>
              <div style={{width: 84, height: 84, borderRadius: 22, background: look.soft, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
                <TalkIcon name={item.icon} size={46} color={look.accent} />
              </div>
              <div style={{font: `800 ${cols === 3 ? 30 : 36}px ${fonts.body}`, color: look.ink, lineHeight: 1.2}}>{item.text}</div>
            </Card>
          );
        })}
      </div>
    </Page>
  );
};

const List = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look} = useLook();
  const items: string[] = p.items ?? [];
  const size = items.length > 5 ? 36 : 44;
  return (
    <Page>
      <Heading text={p.heading} />
      <div style={{display: 'flex', flexDirection: 'column', gap: items.length > 5 ? 16 : 24}}>
        {items.map((item, i) => {
          const t = pop(F, stepAt(steps, i), 16);
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 26, opacity: Math.min(1, t * 1.5), transform: `translateX(${(1 - t) * -50}px)`}}>
              <div style={{width: size * 1.45, height: size * 1.45, borderRadius: 999, background: look.accent, color: '#fff', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center', font: `900 ${size * 0.7}px ${fonts.body}`}}>
                {p.marker === 'check' ? <TalkIcon name="Check" size={size * 0.8} color="#fff" /> : p.marker === 'dot' ? '' : i + 1}
              </div>
              <div style={{font: `800 ${size}px ${fonts.body}`, color: look.ink, lineHeight: 1.2}}>{item}</div>
            </div>
          );
        })}
      </div>
    </Page>
  );
};

const Flow = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look} = useLook();
  const items: {icon: string; text: string}[] = p.items ?? [];
  const n = Math.max(1, items.length);
  const gap = 56;
  const w = (DESIGN.w - gap * (n - 1)) / n;
  return (
    <Page>
      <Heading text={p.heading} />
      <div style={{display: 'flex', alignItems: 'stretch', gap}}>
        {items.map((item, i) => {
          const t = pop(F, stepAt(steps, i));
          const arrow = i > 0 ? ease(F, stepAt(steps, i) - 6, 12) : 0;
          return (
            <div key={i} style={{position: 'relative', width: w}}>
              {i > 0 ? (
                <svg width={gap} height={40} style={{position: 'absolute', left: -gap, top: '50%', marginTop: -20, overflow: 'visible'}}>
                  <line x1={8} y1={20} x2={8 + (gap - 22) * arrow} y2={20} stroke={look.accent} strokeWidth={5} strokeLinecap="round" />
                  {arrow > 0.9 ? <path d={`M ${gap - 22} 10 L ${gap - 8} 20 L ${gap - 22} 30`} fill="none" stroke={look.accent} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" /> : null}
                </svg>
              ) : null}
              <Card style={{height: '100%', boxSizing: 'border-box', padding: '34px 18px', display: 'flex', flexDirection: 'column', alignItems: 'center',
                gap: 20, textAlign: 'center', transform: `scale(${0.8 + 0.2 * t})`, opacity: Math.min(1, t * 1.5)}}>
                <div style={{width: 96, height: 96, borderRadius: 26, background: look.soft, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                  <TalkIcon name={item.icon} size={52} color={look.accent} />
                </div>
                <div style={{font: `800 ${n > 3 ? 28 : 34}px ${fonts.body}`, color: look.ink, lineHeight: 1.2}}>{item.text}</div>
              </Card>
            </div>
          );
        })}
      </div>
    </Page>
  );
};

const Compare = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look} = useLook();
  const column = (title: string, items: string[], at: number, strong: boolean) => {
    const t = pop(F, at);
    return (
      <Card style={{flex: 1, padding: '34px 34px', border: `3px solid ${strong ? look.accent : look.line}`, opacity: Math.min(1, t * 1.5),
        transform: `translateY(${(1 - t) * 40}px)`}}>
        <div style={{font: `900 44px ${fonts.body}`, color: strong ? look.accent : look.ink, marginBottom: 22}}>{title}</div>
        {items.map((item, i) => (
          <div key={i} style={{display: 'flex', gap: 16, alignItems: 'flex-start', font: `700 34px ${fonts.body}`, color: look.ink, marginTop: 16, lineHeight: 1.25}}>
            <div style={{marginTop: 4, flexShrink: 0}}><TalkIcon name={strong ? 'CircleCheck' : 'Circle'} size={32} color={strong ? look.accent : look.muted} /></div>
            {item}
          </div>
        ))}
      </Card>
    );
  };
  return (
    <Page>
      <Heading text={p.heading} />
      <div style={{display: 'flex', gap: 30}}>
        {column(p.leftTitle, p.leftItems ?? [], stepAt(steps, 0), false)}
        {column(p.rightTitle, p.rightItems ?? [], stepAt(steps, 1), true)}
      </div>
    </Page>
  );
};

const Stat = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look, compact} = useLook();
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [4, 40], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: (x) => 1 - (1 - x) ** 3});
  const decimals = Math.max(0, Math.min(3, Number(p.decimals) || 0));
  const value = (Number(p.value) || 0) * progress;
  const shown = value.toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
  const label = ease(F, stepAt(steps, 0));
  const t = pop(F, 2);
  if (compact) {
    return (
      <Card style={{width: '100%', height: '100%', boxSizing: 'border-box', padding: '20px 44px', display: 'flex', alignItems: 'center', gap: 34,
        borderLeft: `14px solid ${look.accent}`, opacity: Math.min(1, t * 1.4)}}>
        <div style={{font: `900 130px ${fonts.body}`, color: look.accent, lineHeight: 1}}>{p.prefix}{shown}{p.suffix}</div>
        <div style={{font: `800 40px ${fonts.body}`, color: look.ink, opacity: label, lineHeight: 1.2}}>{p.label}</div>
      </Card>
    );
  }
  return (
    <Page>
      <div style={{textAlign: 'center', transform: `scale(${0.8 + 0.2 * t})`}}>
        <div style={{font: `900 250px ${fonts.body}`, color: look.accent, lineHeight: 1}}>{p.prefix}{shown}{p.suffix}</div>
        <div style={{font: `800 56px ${fonts.body}`, color: look.ink, marginTop: 20, opacity: label, transform: `translateY(${(1 - label) * 20}px)`}}>{p.label}</div>
      </div>
    </Page>
  );
};

const QuoteCard = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look, compact} = useLook();
  const t = ease(F, 3, 18);
  const author = ease(F, stepAt(steps, 0));
  return (
    <Page>
      <Card style={{padding: compact ? '26px 44px' : '60px 64px', height: compact ? '100%' : undefined, boxSizing: 'border-box',
        display: 'flex', flexDirection: 'column', justifyContent: 'center', borderLeft: `14px solid ${look.accent}`, opacity: t,
        transform: `translateY(${(1 - t) * 30}px)`}}>
        {!compact ? <div style={{font: `900 150px ${fonts.body}`, color: look.accent, lineHeight: 0.6, height: 70}}>“</div> : null}
        <div style={{font: `800 ${compact ? 44 : 60}px ${fonts.body}`, color: look.ink, lineHeight: 1.25}}><Marked text={p.text} color={look.accent} /></div>
        {p.author ? <div style={{font: `700 ${compact ? 28 : 36}px ${fonts.body}`, color: look.muted, marginTop: compact ? 8 : 28, opacity: author}}>— {p.author}</div> : null}
      </Card>
    </Page>
  );
};

const Chips = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look, compact} = useLook();
  const items: string[] = p.items ?? [];
  return (
    <Page>
      {!compact ? <Heading text={p.heading} /> : null}
      <div style={{display: 'flex', flexWrap: 'wrap', gap: compact ? 16 : 24, alignContent: compact ? 'center' : undefined, height: compact ? '100%' : undefined}}>
        {items.map((item, i) => {
          const t = pop(F, stepAt(steps, i), 11);
          return (
            <div key={i} style={{font: `800 ${compact ? 40 : 50}px ${fonts.body}`, color: i % 2 ? look.ink : '#fff', background: i % 2 ? look.panel : look.accent,
              border: `3px solid ${look.accent}`, borderRadius: 999, padding: compact ? '12px 34px' : '18px 44px', boxShadow: look.shadow,
              transform: `scale(${t})`, opacity: Math.min(1, t * 2)}}>{item}</div>
          );
        })}
      </div>
    </Page>
  );
};

const CodeCard = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look} = useLook();
  const lines = String(p.code ?? '').split('\n');
  const marked = new Set(p.highlight ? parseLines(p.highlight) : []);
  const mark = ease(F, stepAt(steps, 0));
  const t = ease(F, 3, 16);
  const size = lines.length > 14 ? 26 : 32;
  return (
    <Page>
      <div style={{background: '#101426', borderRadius: 26, overflow: 'hidden', boxShadow: look.shadow, opacity: t, transform: `translateY(${(1 - t) * 30}px)`}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 12, padding: '18px 26px', background: '#1A1F36'}}>
          {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => <div key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}
          <div style={{font: `700 24px ${fonts.mono}`, color: '#9AA1B8', marginLeft: 14}}>{p.title}</div>
        </div>
        <div style={{padding: '24px 0'}}>
          {lines.map((line, i) => (
            <div key={i} style={{display: 'flex', font: `500 ${size}px ${fonts.mono}`, lineHeight: 1.55, color: '#E6E9F5', whiteSpace: 'pre',
              background: marked.has(i + 1) ? alphaBg(look.accent, 0.28 * mark) : 'transparent',
              opacity: marked.size && !marked.has(i + 1) ? 1 - 0.45 * mark : 1}}>
              <span style={{width: 70, textAlign: 'right', paddingRight: 24, color: '#5D6485', flexShrink: 0}}>{i + 1}</span>{line || ' '}
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
};

const alphaBg = (hex: string, a: number) => {
  const n = parseInt(hex.replace('#', ''), 16) || 0;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

const Picture = () => {
  const p = useProps<Props>();
  const F = useF();
  const steps = useSteps();
  const {look} = useLook();
  const t = pop(F, 3);
  const caption = ease(F, stepAt(steps, 0));
  return (
    <Page>
      <Card style={{padding: 20, opacity: Math.min(1, t * 1.4), transform: `scale(${0.9 + 0.1 * t})`}}>
        {p.src ? <Img src={staticFile(p.src)} style={{width: '100%', maxHeight: 560, objectFit: 'contain', borderRadius: 16, display: 'block'}} />
          : <div style={{height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 34px ${fonts.body}`, color: look.muted}}>Choose an image</div>}
        {p.caption ? <div style={{font: `800 36px ${fonts.body}`, color: look.ink, textAlign: 'center', padding: '20px 10px 6px', opacity: caption}}>{p.caption}</div> : null}
      </Card>
    </Page>
  );
};

export const TALK_COMPONENTS: Record<string, FC> = {
  'tv-none': () => null,
  'tv-headline': Headline,
  'tv-cards': IconCards,
  'tv-list': List,
  'tv-flow': Flow,
  'tv-compare': Compare,
  'tv-stat': Stat,
  'tv-quote': QuoteCard,
  'tv-chips': Chips,
  'tv-code': CodeCard,
  'tv-image': Picture,
};
