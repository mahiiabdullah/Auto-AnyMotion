// More flat motion graphics for talking videos (same 1000x720 design canvas as graphics.tsx).
import {useContext, type FC} from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {useProps, useSteps} from '../kit/scene';
import {fonts} from '../kit/theme';
import {TalkIcon, TalkLook} from './graphics';
import {alpha} from './look.ts';

type Props = Record<string, any>;
type F = {frame: number; fps: number};
const useF = (): F => ({frame: useCurrentFrame(), fps: useVideoConfig().fps});
const pop = (f: F, at: number, damping = 14) => spring({frame: f.frame - at, fps: f.fps, config: {damping, mass: 0.6}});
const ease = (f: F, at: number, duration = 14) =>
  interpolate(f.frame, [at, at + duration], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
const stepAt = (steps: number[], i: number) => steps[i] ?? 4;
const useLook = () => useContext(TalkLook);

const Heading = ({text, f}: {text: string; f: F}) => {
  const {look} = useLook();
  const t = ease(f, 2);
  if (!text) return null;
  return (
    <div style={{font: `900 54px ${fonts.body}`, color: look.ink, marginBottom: 34, opacity: t, transform: `translateY(${(1 - t) * 18}px)`}}>
      {text}
      <div style={{width: 90 * t, height: 7, borderRadius: 4, background: look.accent, marginTop: 16}} />
    </div>
  );
};

const Page = ({children}: {children: React.ReactNode}) => (
  <div style={{width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center'}}>{children}</div>
);

const Terminal = () => {
  const p = useProps<Props>();
  const steps = useSteps();
  const f = useF();
  const {look} = useLook();
  const lines: string[] = p.lines ?? [];
  let command = -1;
  // Each command types out at its reveal step; its output appears when typing finishes.
  const shown = lines.map((line) => {
    if (line.startsWith('$ ')) {
      command++;
      const at = stepAt(steps, command);
      const text = line.slice(2);
      const typed = Math.max(0, Math.min(text.length, Math.floor((f.frame - at) * 1.6)));
      return {kind: 'cmd' as const, text: text.slice(0, typed), visible: f.frame >= at, done: typed >= text.length, end: at + Math.ceil(text.length / 1.6)};
    }
    return {kind: 'out' as const, text: line, visible: false, done: true, end: 0};
  });
  let lastEnd = 4;
  for (const s of shown) {
    if (s.kind === 'cmd') lastEnd = s.end;
    else s.visible = f.frame >= lastEnd + 4;
  }
  const t = ease(f, 2, 12);
  const blink = Math.floor(f.frame / 15) % 2 === 0;
  return (
    <Page>
      <div style={{background: '#0E1222', borderRadius: 26, overflow: 'hidden', boxShadow: look.shadow, opacity: t, transform: `translateY(${(1 - t) * 30}px)`}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 12, padding: '18px 26px', background: '#1A1F36'}}>
          {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => <div key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}
          <div style={{font: `700 24px ${fonts.mono}`, color: '#9AA1B8', marginLeft: 14}}>{p.title}</div>
        </div>
        <div style={{padding: '26px 34px', minHeight: 360}}>
          {shown.filter((s) => s.visible).map((s, i, all) => (
            <div key={i} style={{font: `600 32px ${fonts.mono}`, lineHeight: 1.6, whiteSpace: 'pre-wrap', color: s.kind === 'cmd' ? '#E6E9F5' : '#8F98B8'}}>
              {s.kind === 'cmd' ? <span style={{color: look.accent}}>$ </span> : null}{s.text}
              {i === all.length - 1 && blink ? <span style={{background: '#E6E9F5', marginLeft: 4}}>&nbsp;</span> : null}
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
};

const Checklist = () => {
  const p = useProps<Props>();
  const steps = useSteps();
  const f = useF();
  const {look} = useLook();
  const items: string[] = p.items ?? [];
  return (
    <Page>
      <Heading text={p.heading} f={f} />
      {items.map((item, i) => {
        const appear = ease(f, 4 + i * 4, 10);
        const tick = ease(f, stepAt(steps, i), 10);
        const bounce = pop(f, stepAt(steps, i), 10);
        return (
          <div key={i} style={{display: 'flex', alignItems: 'center', gap: 26, marginBottom: 24, opacity: appear}}>
            <div style={{width: 64, height: 64, borderRadius: 18, border: `4px solid ${tick > 0 ? look.accent : look.line}`, flexShrink: 0,
              background: tick > 0 ? look.accent : look.panel, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${0.85 + 0.15 * bounce})`}}>
              <svg width={40} height={40} viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5" fill="none" stroke="#fff" strokeWidth={3.4} strokeLinecap="round"
                strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - tick} /></svg>
            </div>
            <div style={{font: `800 44px ${fonts.body}`, color: tick > 0.5 ? look.muted : look.ink, textDecoration: tick > 0.5 ? 'line-through' : 'none',
              textDecorationThickness: 4, textDecorationColor: alpha(look.accent, 0.7)}}>{item}</div>
          </div>
        );
      })}
    </Page>
  );
};

const Timeline = () => {
  const p = useProps<Props>();
  const steps = useSteps();
  const f = useF();
  const {look} = useLook();
  const items: {label: string; text: string}[] = p.items ?? [];
  const n = Math.max(1, items.length);
  const last = stepAt(steps, n - 1);
  const line = interpolate(f.frame, [4, last + 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <Page>
      <Heading text={p.heading} f={f} />
      <div style={{position: 'relative', height: 330}}>
        <div style={{position: 'absolute', left: 40, right: 40, top: 150, height: 8, borderRadius: 4, background: look.line}} />
        <div style={{position: 'absolute', left: 40, top: 150, height: 8, borderRadius: 4, background: look.accent, width: `calc((100% - 80px) * ${line})`}} />
        {items.map((item, i) => {
          const x = n === 1 ? 50 : 4 + (92 * i) / (n - 1);
          const t = pop(f, stepAt(steps, i), 12);
          return (
            <div key={i} style={{position: 'absolute', left: `${x}%`, top: 0, width: 240, marginLeft: -120, textAlign: 'center', opacity: Math.min(1, t * 1.5)}}>
              <div style={{font: `900 40px ${fonts.body}`, color: look.accent, height: 110, display: 'flex', alignItems: 'flex-end', justifyContent: 'center'}}>{item.label}</div>
              <div style={{width: 40, height: 40, borderRadius: 20, background: look.panel, border: `8px solid ${look.accent}`, margin: '16px auto', transform: `scale(${t})`}} />
              <div style={{font: `800 30px ${fonts.body}`, color: look.ink, lineHeight: 1.25}}>{item.text}</div>
            </div>
          );
        })}
      </div>
    </Page>
  );
};

const Bars = () => {
  const p = useProps<Props>();
  const steps = useSteps();
  const f = useF();
  const {look} = useLook();
  const items: {label: string; value: number}[] = p.items ?? [];
  const max = Math.max(1, ...items.map((x) => Math.abs(Number(x.value) || 0)));
  return (
    <Page>
      <Heading text={p.heading} f={f} />
      {items.map((item, i) => {
        const g = ease(f, stepAt(steps, i), 24);
        const value = (Number(item.value) || 0) * g;
        return (
          <div key={i} style={{display: 'flex', alignItems: 'center', gap: 24, marginBottom: 26, opacity: Math.min(1, g * 3 + 0.25)}}>
            <div style={{width: 260, font: `800 34px ${fonts.body}`, color: look.ink, textAlign: 'right'}}>{item.label}</div>
            <div style={{flex: 1, height: 64, background: look.soft, borderRadius: 16, position: 'relative'}}>
              <div style={{height: '100%', width: `${(100 * Math.abs(value)) / max}%`, borderRadius: 16,
                background: i === items.length - 1 ? look.accent : alpha(look.accent, 0.55)}} />
            </div>
            <div style={{width: 170, font: `900 40px ${fonts.body}`, color: look.ink}}>
              {Math.round(value).toLocaleString('en-US')}{p.suffix}
            </div>
          </div>
        );
      })}
    </Page>
  );
};

const Browser = () => {
  const p = useProps<Props>();
  const steps = useSteps();
  const f = useF();
  const {look} = useLook();
  const t = ease(f, 2, 14);
  const items: string[] = p.items ?? [];
  return (
    <Page>
      <div style={{background: look.panel, borderRadius: 24, overflow: 'hidden', boxShadow: look.shadow, border: `${look.border}px solid ${look.line}`,
        opacity: t, transform: `translateY(${(1 - t) * 30}px)`}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 16, padding: '16px 22px', background: look.soft}}>
          {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => <div key={c} style={{width: 16, height: 16, borderRadius: 8, background: c}} />)}
          <div style={{flex: 1, display: 'flex', alignItems: 'center', gap: 12, background: look.panel, borderRadius: 999, padding: '10px 22px',
            font: `700 24px ${fonts.mono}`, color: look.muted}}>
            <TalkIcon name="Lock" size={22} color={look.muted} />{p.url}
          </div>
        </div>
        <div style={{padding: '40px 48px', minHeight: 330}}>
          <div style={{font: `900 58px ${fonts.body}`, color: look.ink, marginBottom: 26}}>{p.title}</div>
          {items.map((item, i) => {
            const a = pop(f, stepAt(steps, i), 14);
            return (
              <div key={i} style={{display: 'flex', alignItems: 'center', gap: 18, marginBottom: 18, opacity: Math.min(1, a * 1.5), transform: `translateX(${(1 - a) * -40}px)`}}>
                <div style={{width: 16, height: 16, borderRadius: 8, background: look.accent}} />
                <div style={{font: `700 36px ${fonts.body}`, color: look.ink}}>{item}</div>
              </div>
            );
          })}
        </div>
      </div>
    </Page>
  );
};

const StepTracker = () => {
  const p = useProps<Props>();
  const steps = useSteps();
  const f = useF();
  const {look} = useLook();
  const items: string[] = p.items ?? [];
  const n = Math.max(1, items.length);
  const reached = steps.filter((s) => f.frame >= s).length;
  const progress = n === 1 ? 1 : interpolate(f.frame, steps.length ? [steps[0], steps[steps.length - 1]] : [0, 1], [0, 1],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <Page>
      <Heading text={p.heading} f={f} />
      <div style={{position: 'relative', display: 'flex', justifyContent: 'space-between'}}>
        <div style={{position: 'absolute', left: 50, right: 50, top: 46, height: 10, borderRadius: 5, background: look.line}} />
        <div style={{position: 'absolute', left: 50, top: 46, height: 10, borderRadius: 5, background: look.accent, width: `calc((100% - 100px) * ${progress})`}} />
        {items.map((item, i) => {
          const on = i < reached;
          const t = pop(f, stepAt(steps, i), 11);
          return (
            <div key={i} style={{position: 'relative', width: 100 + 760 / n, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
              <div style={{width: 102, height: 102, borderRadius: 51, background: on ? look.accent : look.panel, border: `6px solid ${on ? look.accent : look.line}`,
                color: on ? '#fff' : look.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `900 44px ${fonts.body}`,
                transform: `scale(${on ? 0.9 + 0.1 * t : 0.9})`, boxShadow: on ? `0 10px 30px ${alpha(look.accent, 0.4)}` : undefined}}>{i + 1}</div>
              <div style={{font: `800 30px ${fonts.body}`, color: on ? look.ink : look.muted, marginTop: 20, lineHeight: 1.2}}>{item}</div>
            </div>
          );
        })}
      </div>
    </Page>
  );
};

const Reaction = () => {
  const p = useProps<Props>();
  const f = useF();
  const {look, compact} = useLook();
  const t = pop(f, 3, 8);
  const wobble = Math.sin(f.frame / 6) * 4 * Math.max(0, 1 - (f.frame - 3) / 40);
  if (compact) {
    return (
      <div style={{width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 34, background: look.panel, borderRadius: 30,
        padding: '0 46px', boxSizing: 'border-box', boxShadow: look.shadow, borderLeft: `14px solid ${look.accent}`, opacity: Math.min(1, t * 1.5)}}>
        <div style={{transform: `scale(${t}) rotate(${wobble}deg)`}}><TalkIcon name={p.icon} size={140} color={look.accent} /></div>
        <div style={{font: `900 62px ${fonts.body}`, color: look.ink}}>{p.label}</div>
      </div>
    );
  }
  return (
    <Page>
      <div style={{textAlign: 'center'}}>
        <div style={{display: 'inline-flex', width: 330, height: 330, borderRadius: 165, background: look.soft, alignItems: 'center', justifyContent: 'center',
          transform: `scale(${t}) rotate(${wobble}deg)`}}>
          <TalkIcon name={p.icon} size={200} color={look.accent} />
        </div>
        <div style={{font: `900 72px ${fonts.body}`, color: look.ink, marginTop: 40, opacity: ease(f, 10)}}>{p.label}</div>
      </div>
    </Page>
  );
};

const NameTag = () => {
  const p = useProps<Props>();
  const f = useF();
  const {look} = useLook();
  const slide = ease(f, 2, 16);
  const role = ease(f, 12, 14);
  return (
    <div style={{width: '100%', height: '100%', display: 'flex', alignItems: 'center'}}>
      <div style={{display: 'flex', alignItems: 'stretch', transform: `translateX(${(1 - slide) * -120}px)`, opacity: slide, boxShadow: look.shadow, borderRadius: 20, overflow: 'hidden'}}>
        <div style={{width: 18, background: look.accent}} />
        <div style={{background: look.panel, padding: '26px 46px'}}>
          <div style={{font: `900 64px ${fonts.body}`, color: look.ink, lineHeight: 1.1}}>{p.name}</div>
          <div style={{font: `700 34px ${fonts.body}`, color: look.accent, marginTop: 6, opacity: role}}>{p.role}</div>
        </div>
      </div>
    </div>
  );
};

const Versus = () => {
  const p = useProps<Props>();
  const steps = useSteps();
  const f = useF();
  const {look} = useLook();
  const side = (icon: string, title: string, note: string, at: number, dir: number, strong: boolean) => {
    const t = pop(f, at, 13);
    return (
      <div style={{flex: 1, background: look.panel, borderRadius: 30, padding: '46px 30px', textAlign: 'center', boxShadow: look.shadow,
        border: `4px solid ${strong ? look.accent : look.line}`, opacity: Math.min(1, t * 1.5), transform: `translateX(${(1 - t) * dir * 80}px)`}}>
        <div style={{display: 'inline-flex', width: 150, height: 150, borderRadius: 40, background: look.soft, alignItems: 'center', justifyContent: 'center'}}>
          <TalkIcon name={icon} size={86} color={look.accent} />
        </div>
        <div style={{font: `900 46px ${fonts.body}`, color: look.ink, marginTop: 26}}>{title}</div>
        <div style={{font: `700 30px ${fonts.body}`, color: look.muted, marginTop: 10}}>{note}</div>
      </div>
    );
  };
  const vs = pop(f, stepAt(steps, 1), 8);
  return (
    <Page>
      <div style={{display: 'flex', alignItems: 'center', gap: 30}}>
        {side(p.leftIcon, p.leftTitle, p.leftNote, stepAt(steps, 0), -1, false)}
        <div style={{width: 110, height: 110, borderRadius: 55, background: look.accent, color: '#fff', display: 'flex', alignItems: 'center',
          justifyContent: 'center', font: `900 44px ${fonts.body}`, flexShrink: 0, transform: `scale(${vs}) rotate(${(1 - vs) * 90}deg)`,
          boxShadow: `0 12px 30px ${alpha(look.accent, 0.45)}`}}>VS</div>
        {side(p.rightIcon, p.rightTitle, p.rightNote, stepAt(steps, 1), 1, true)}
      </div>
    </Page>
  );
};

const EndCard = () => {
  const p = useProps<Props>();
  const steps = useSteps();
  const f = useF();
  const {look} = useLook();
  const t = pop(f, 3, 12);
  const press = stepAt(steps, 0);
  const down = interpolate(f.frame, [press, press + 4, press + 10], [1, 0.9, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const pressed = f.frame >= press + 4;
  const ring = Math.sin((f.frame - press) / 2.5) * 18 * Math.max(0, 1 - (f.frame - press - 6) / 30) * (f.frame > press + 6 ? 1 : 0);
  return (
    <Page>
      <div style={{textAlign: 'center', opacity: Math.min(1, t * 1.5), transform: `scale(${0.9 + 0.1 * t})`}}>
        <div style={{font: `900 84px ${fonts.body}`, color: look.ink, lineHeight: 1.1}}>{p.title}</div>
        <div style={{font: `700 40px ${fonts.body}`, color: look.muted, marginTop: 18}}>{p.subtitle}</div>
        <div style={{display: 'inline-flex', alignItems: 'center', gap: 26, marginTop: 56}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 16, padding: '26px 60px', borderRadius: 999, font: `900 50px ${fonts.body}`,
            background: pressed ? look.line : '#E5484D', color: pressed ? look.ink : '#fff', transform: `scale(${down})`,
            boxShadow: pressed ? 'none' : '0 14px 34px rgba(229,72,77,0.45)'}}>
            <TalkIcon name={pressed ? 'Check' : 'Play'} size={44} color={pressed ? look.ink : '#fff'} />{pressed ? 'Subscribed' : p.button}
          </div>
          <div style={{width: 110, height: 110, borderRadius: 55, background: look.soft, display: 'flex', alignItems: 'center', justifyContent: 'center',
            transform: `rotate(${ring}deg)`}}>
            <TalkIcon name="BellRing" size={60} color={look.accent} />
          </div>
        </div>
      </div>
    </Page>
  );
};

export const TALK_COMPONENTS_2: Record<string, FC> = {
  'tv-terminal': Terminal,
  'tv-checklist': Checklist,
  'tv-timeline': Timeline,
  'tv-bars': Bars,
  'tv-browser': Browser,
  'tv-steps': StepTracker,
  'tv-emoji': Reaction,
  'tv-name': NameTag,
  'tv-versus': Versus,
  'tv-endcard': EndCard,
};
