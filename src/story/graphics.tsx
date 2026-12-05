// Story graphics: phone screens, object close-ups, hook text, episode and end cards, and documentary graphics
// (map, chart, timeline, quote, big number, two sides). Each works in wide (16:9) and vertical (9:16) frames.
import {geoArea, geoCentroid, geoNaturalEarth1, geoPath} from 'd3-geo';
import type {Feature, FeatureCollection, Geometry} from 'geojson';
import {useMemo, type ReactNode} from 'react';
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {feature} from 'topojson-client';
import world from 'world-atlas/countries-50m.json';
import {useProps, useScene, useSteps} from '../kit/scene';
import type {CastMember} from '../project/types.ts';
import {storyOf} from './options.ts';
import {Puppet, shade} from './Puppet';
import {FlatSet, type Time} from './sets';
import {gradeFilter, TimeTint} from './fx';
import {frameShot} from './stage.ts';
import {castFor} from './Shot';
import {STORY_FONT, Stamp, TapeLabel, isKeyword} from './ui';

// ---------- shared ----------

const useLook = () => {
  const {project} = useScene();
  const story = storyOf(project ?? {});
  const {width, height} = useVideoConfig();
  const dark = ['horror', 'mystery', 'war', 'politics', 'economy'].includes(story.genre);
  return {story, vertical: height > width, width, height, dark, accent: story.accent, cast: project?.cast};
};

const usePopAt = (at: number, damping = 13) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return frame < at ? 0 : spring({frame: frame - at, fps, config: {damping, mass: 0.6}});
};

const ease = (frame: number, from: number, len: number) =>
  interpolate(frame, [from, from + len], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});

/**
 * A blurred, dimmed set behind a graphic, or a paper/dark texture. `paper`: the graphic can sit on light paper
 * (it draws dark text there); graphics with white text always get the dark texture.
 */
export const Backdrop = ({set, time, grade, dim = 0.45, paper = false}: {set: string; time: Time; grade: string; dim?: number; paper?: boolean}) => {
  const frame = useCurrentFrame();
  const look = useLook();
  const {width, height} = look;
  const dark = look.dark || !paper;
  if (!set || set === 'none') {
    return (
      <AbsoluteFill style={{background: dark ? 'radial-gradient(ellipse at 50% 35%, #2A2622, #0E0C0B 80%)' : 'radial-gradient(ellipse at 50% 35%, #FBF5E8, #E6DAC2 85%)'}}>
        <svg width={width} height={height} style={{opacity: dark ? 0.12 : 0.18}}>
          {Array.from({length: 40}, (_, i) => (
            <line key={i} x1={0} y1={(i * height) / 40} x2={width} y2={(i * height) / 40 + 6} stroke={dark ? '#FFF' : '#B8A88A'} strokeWidth={1} />
          ))}
        </svg>
      </AbsoluteFill>
    );
  }
  const view = frameShot('wide', [], undefined, width / height);
  const s = height / view.viewH;
  const k = 1 + frame * 0.0006;
  return (
    <AbsoluteFill style={{filter: `${gradeFilter(grade, frame)} blur(9px)`.replace('none ', ''), transform: `scale(${1.08 * k})`}}>
      <svg width={width} height={height}>
        <g transform={`translate(${width / 2 - view.cx * s} ${height / 2 - view.cy * s}) scale(${s})`}><FlatSet set={set} time={time} frame={frame} /></g>
      </svg>
      <TimeTint time={time} grade={grade} lit={false} set={set} />
      <AbsoluteFill style={{background: `rgba(10,10,14,${dim})`}} />
    </AbsoluteFill>
  );
};

/** Text that may contain keywords lit in the accent color. */
const Lit = ({text, keywords, accent, base}: {text: string; keywords: string[]; accent: string; base: string}) => (
  <>{text.split(/(\s+)/).map((w, i) => <span key={i} style={{color: isKeyword(w, keywords) ? accent : base}}>{w}</span>)}</>
);

const initial = (name: string) => [...(name.trim() || '?')][0];

// ---------- phone ----------

type PhoneProps = {screen: string; name: string; lines: {from: string; text: string; meta: string}[]; note: string; keywords: string[];
  set: string; time: Time; grade: string; label: string};

const Avatar = ({name, size, ring}: {name: string; size: number; ring?: string}) => (
  <div style={{width: size, height: size, borderRadius: '50%', background: '#E8B54A', display: 'flex', alignItems: 'center', justifyContent: 'center',
    font: `800 ${size * 0.5}px ${STORY_FONT}`, color: '#3A2A10', border: ring ? `4px solid ${ring}` : 'none', flexShrink: 0}}>{initial(name)}</div>
);

const CallButton = ({color, rot = 0, size}: {color: string; rot?: number; size: number}) => (
  <div style={{width: size, height: size, borderRadius: '50%', background: color, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
    <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" style={{transform: `rotate(${rot}deg)`}}>
      <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z" fill="#FFF" />
    </svg>
  </div>
);

const PhoneScreen = ({p, steps, frame, accent, cast}: {p: PhoneProps; steps: number[]; frame: number; accent: string; cast?: CastMember[]}) => {
  const shown = (i: number) => frame >= (steps[i] ?? 0);
  const rows = p.lines;
  const font = (w: number, s: number) => `${w} ${s}px ${STORY_FONT}`;
  switch (p.screen) {
    case 'call-in': case 'call': case 'call-end': {
      const ringing = p.screen === 'call-in';
      const secs = Math.floor(frame / 30);
      const timer = p.screen === 'call-end' ? rows[0]?.meta || '00:41' : `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      return (
        <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #1F2A44, #0E1424)', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 120}}>
          <div style={{position: 'relative'}}>
            {ringing ? [0, 1].map((i) => {
              const t = ((frame + i * 15) % 30) / 30;
              return <div key={i} style={{position: 'absolute', left: '50%', top: '50%', width: 180, height: 180, marginLeft: -90, marginTop: -90, borderRadius: '50%',
                border: `3px solid ${accent}`, transform: `scale(${1 + t * 0.9})`, opacity: 1 - t}} />;
            }) : null}
            <Avatar name={p.name} size={180} />
          </div>
          <div style={{font: font(800, 64), color: '#FFF', marginTop: 40}}>{p.name}</div>
          <div style={{font: font(600, 40), color: p.screen === 'call-end' ? '#FF6B6B' : '#A9B6D0', marginTop: 10}}>{ringing ? (rows[0]?.text ?? '') : timer}</div>
          {p.screen === 'call-end' && rows[0]?.text ? <div style={{font: font(600, 34), color: '#FF6B6B'}}>{rows[0].text}</div> : null}
          <div style={{position: 'absolute', bottom: 120, left: 0, right: 0, display: 'flex', justifyContent: ringing ? 'space-around' : 'center'}}>
            <CallButton color="#E5484D" rot={135} size={130} />
            {ringing ? <CallButton color="#30A46C" size={130} /> : null}
          </div>
        </div>
      );
    }
    case 'call-log':
      return (
        <div style={{position: 'absolute', inset: 0, background: '#F7F7F5', padding: '90px 36px'}}>
          <div style={{font: font(800, 52), color: '#1C1C1C', marginBottom: 26}}>{p.name}</div>
          {rows.map((r, i) => (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 22, padding: '20px 10px', borderBottom: '2px solid #E2E0DA',
              opacity: shown(i) ? 1 : 0.0, transform: `translateX(${shown(i) ? 0 : 40}px)`, background: shown(i) && i === rows.length - 1 ? 'rgba(245,184,46,0.18)' : 'none'}}>
              <Avatar name={r.text} size={78} />
              <div style={{flex: 1}}>
                <div style={{font: font(700, 40), color: '#1C1C1C'}}>{r.text}</div>
                <div style={{font: font(500, 30), color: r.from === 'me' ? '#30A46C' : '#E5484D'}}>{r.from === 'me' ? '↗' : '↙'} {r.meta}</div>
              </div>
            </div>
          ))}
        </div>
      );
    case 'chat':
      return (
        <div style={{position: 'absolute', inset: 0, background: '#ECE5DA'}}>
          <div style={{background: '#1F6E5A', padding: '80px 30px 26px', display: 'flex', alignItems: 'center', gap: 20}}>
            <Avatar name={p.name} size={84} />
            <div><div style={{font: font(800, 44), color: '#FFF'}}>{p.name}</div><div style={{font: font(600, 30), color: '#BDE8D4'}}>online</div></div>
          </div>
          <div style={{padding: '30px 26px', display: 'flex', flexDirection: 'column', gap: 18}}>
            {rows.map((r, i) => shown(i) ? (
              <div key={i} style={{alignSelf: r.from === 'me' ? 'flex-end' : 'flex-start', maxWidth: '78%', background: r.from === 'me' ? '#D6F5C4' : '#FFF', borderRadius: 22,
                padding: '16px 22px 12px', font: font(600, 38), color: '#1C1C1C', boxShadow: '0 2px 4px rgba(0,0,0,0.12)', transform: `scale(${Math.min(1, 0.8 + (frame - steps[i]) * 0.05)})`}}>
                {r.text}
                <div style={{font: font(500, 24), color: '#7A8A80', textAlign: 'right'}}>{r.meta}</div>
              </div>
            ) : null)}
          </div>
        </div>
      );
    case 'gallery':
      return (
        <div style={{position: 'absolute', inset: 0, background: '#FFF', padding: '90px 18px 20px'}}>
          <div style={{font: font(800, 50), color: '#1C1C1C', margin: '0 12px 20px'}}>{p.name}</div>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8}}>
            {Array.from({length: 15}, (_, i) => {
              const hit = rows.findIndex((_, k) => k === i % Math.max(1, rows.length)) >= 0 && i < rows.length && shown(i);
              return (
                <div key={i} style={{height: 150, background: ['#CFE3EE', '#E9DCC6', '#D6E8CF', '#EAD3DA', '#DCD6EC'][i % 5], position: 'relative', outline: hit ? `5px solid ${accent}` : 'none'}}>
                  <div style={{position: 'absolute', left: 14, right: 14, top: 18, height: 24, background: '#1F6E5A', opacity: 0.8, borderRadius: 4}} />
                  <div style={{position: 'absolute', left: 14, top: 54, width: '55%', height: 14, background: '#888', opacity: 0.5}} />
                  {hit ? <div style={{position: 'absolute', left: 6, bottom: 6, right: 6, font: font(700, 24), color: '#FFF', background: 'rgba(0,0,0,0.6)', padding: '2px 6px', borderRadius: 4}}>{rows[i].text}</div> : null}
                </div>
              );
            })}
          </div>
        </div>
      );
    case 'payment':
      return (
        <div style={{position: 'absolute', inset: 0, background: '#F4FBF6', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 150}}>
          <div style={{width: 170, height: 170, borderRadius: '50%', background: '#30A46C', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${Math.min(1, frame / 10)})`}}>
            <svg width={100} height={100} viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#FFF" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <div style={{font: font(800, 52), color: '#1C1C1C', marginTop: 40}}>{p.name}</div>
          <div style={{font: font(800, 96), color: '#1F6E5A', marginTop: 20}}>{rows[0]?.meta ?? ''}</div>
          {rows.slice(rows[0]?.meta ? 0 : 0).map((r, i) => (
            <div key={i} style={{display: 'flex', justifyContent: 'space-between', width: '82%', font: font(600, 34), color: '#4A5A50', marginTop: 14}}>
              <span>{r.text}</span><span>{i === 0 ? '' : r.meta}</span>
            </div>
          ))}
        </div>
      );
    case 'video-call': {
      const member = cast?.find((c) => c.name === p.name || c.id === p.name) ?? castFor(cast, '', 0);
      return (
        <div style={{position: 'absolute', inset: 0, background: '#24303E', overflow: 'hidden'}}>
          <svg width="100%" height="100%" viewBox="-130 -560 260 560" preserveAspectRatio="xMidYMid slice">
            <rect x={-400} y={-900} width={800} height={1200} fill="#B9C4CF" />
            <Puppet look={member.look} style="flat" expression="happy" action="idle" talk={Math.abs(Math.sin(frame / 4)) * 0.5} facing={0} frame={frame} seed={3} id="vc" />
          </svg>
          <div style={{position: 'absolute', top: 70, left: 0, right: 0, textAlign: 'center', font: font(800, 46), color: '#FFF', textShadow: '0 2px 6px #000'}}>{p.name}</div>
          <div style={{position: 'absolute', bottom: 60, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}><CallButton color="#E5484D" rot={135} size={110} /></div>
        </div>
      );
    }
    case 'news':
      return (
        <div style={{position: 'absolute', inset: 0, background: '#FFF', padding: '90px 30px'}}>
          <div style={{background: '#D7263D', color: '#FFF', font: font(800, 34), padding: '6px 14px', display: 'inline-block', borderRadius: 6}}>BREAKING</div>
          <div style={{font: font(800, 54), color: '#1C1C1C', marginTop: 20, lineHeight: 1.2}}>{p.name}</div>
          <div style={{height: 300, background: 'linear-gradient(135deg, #8AA6BE, #C9D6E0)', borderRadius: 12, margin: '24px 0'}} />
          {rows.map((r, i) => <div key={i} style={{font: font(500, 34), color: '#3A3A3A', marginBottom: 12}}>{r.text}</div>)}
        </div>
      );
    case 'social':
      return (
        <div style={{position: 'absolute', inset: 0, background: '#F0F2F5', padding: '90px 20px'}}>
          <div style={{background: '#FFF', borderRadius: 18, padding: 26}}>
            <div style={{display: 'flex', gap: 18, alignItems: 'center'}}><Avatar name={p.name} size={80} /><div style={{font: font(800, 40)}}>{p.name}</div></div>
            <div style={{font: font(600, 40), color: '#1C1C1C', margin: '20px 0'}}>{rows[0]?.text}</div>
            <div style={{font: font(600, 30), color: '#65676B'}}>👍 ❤️ {rows[0]?.meta}</div>
          </div>
          {rows.slice(1).map((r, i) => shown(i + 1) ? (
            <div key={i} style={{display: 'flex', gap: 14, marginTop: 18}}>
              <Avatar name={r.text} size={60} />
              <div style={{background: '#FFF', borderRadius: 18, padding: '12px 18px', font: font(600, 32), color: '#1C1C1C'}}>{r.text}<div style={{font: font(500, 24), color: '#65676B'}}>{r.meta}</div></div>
            </div>
          ) : null)}
        </div>
      );
    default: {
      // Notification on a lock screen.
      return (
        <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(160deg, #3A4A7A, #1A2238)', padding: '120px 30px'}}>
          <div style={{font: font(500, 140), color: '#FFF', textAlign: 'center'}}>{rows[0]?.meta || '02:00'}</div>
          {rows.map((r, i) => (
            <div key={i} style={{background: 'rgba(255,255,255,0.85)', borderRadius: 24, padding: '18px 22px', marginTop: 22, display: 'flex', gap: 16, alignItems: 'center',
              opacity: ease(frame, 6 + i * 8, 8)}}>
              <Avatar name={p.name} size={64} /><div><div style={{font: font(800, 32)}}>{p.name}</div><div style={{font: font(600, 32), color: '#333'}}>{r.text}</div></div>
            </div>
          ))}
        </div>
      );
    }
  }
};

export const StoryPhone = () => {
  const p = useProps<PhoneProps>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {vertical, width, height, accent, cast} = useLook();
  const enter = usePopAt(0, 15);
  const listSteps = ['chat', 'call-log', 'social', 'gallery'].includes(p.screen) ? p.lines.length : 0;
  const noteAt = p.note ? steps[listSteps] ?? 40 : null;
  const pw = vertical ? 720 : 560;
  const ph = pw * 2.05;
  const scale = vertical ? 1 : (height * 1.02) / ph;
  const buzz = p.screen === 'call-in' ? Math.sin(frame * 2.2) * (frame % 30 < 14 ? 4 : 0) : 0;
  const skin = cast?.[0]?.look.skin ?? '#C98E64';
  const sleeve = cast?.[0]?.look.top ?? '#24507A';
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} paper />
      <div style={{position: 'absolute', left: width / 2 - pw / 2, top: vertical ? height * 0.2 : height * 0.04, width: pw, height: ph,
        transform: `translate(${buzz}px, ${(1 - enter) * 500}px) rotate(${(1 - enter) * 8 - 2}deg) scale(${scale})`, transformOrigin: '50% 0%'}}>
        {/* The hand behind the phone. */}
        <svg width={pw * 1.6} height={ph * 1.4} style={{position: 'absolute', left: -pw * 0.3, top: ph * 0.45, overflow: 'visible'}}>
          <path d={`M${pw * 0.42},${ph * 0.95} Q${pw * 0.3},${ph * 0.55} ${pw * 0.36},${ph * 0.3} L${pw * 0.5},${ph * 0.22} Q${pw * 0.9},${ph * 0.3} ${pw * 1.05},${ph * 0.95} Z`}
            fill={sleeve} stroke="#2E211B" strokeWidth={6} />
          <path d={`M${pw * 0.36},${ph * 0.32} Q${pw * 0.2},${ph * 0.12} ${pw * 0.28},${-ph * 0.02} Q${pw * 0.34},${-ph * 0.06} ${pw * 0.42},${ph * 0.04} L${pw * 0.62},${ph * 0.22} Z`}
            fill={skin} stroke="#2E211B" strokeWidth={6} />
          {[0, 1, 2, 3].map((i) => (
            <ellipse key={i} cx={pw * 1.29} cy={-ph * 0.36 + i * ph * 0.1} rx={pw * 0.1} ry={pw * 0.075} fill={skin} stroke="#2E211B" strokeWidth={5} />
          ))}
        </svg>
        <div style={{position: 'absolute', inset: 0, background: '#14161C', borderRadius: 70, boxShadow: '0 30px 60px rgba(0,0,0,0.45)', padding: 20}}>
          <div style={{position: 'relative', width: '100%', height: '100%', borderRadius: 52, overflow: 'hidden', background: '#000'}}>
            <PhoneScreen p={p} steps={steps} frame={frame} accent={accent} cast={cast} />
            <div style={{position: 'absolute', top: 18, left: '50%', width: 150, height: 40, marginLeft: -75, borderRadius: 20, background: '#000'}} />
          </div>
        </div>
        {/* Thumb over the phone's edge. */}
        <svg width={200} height={260} style={{position: 'absolute', left: -60, top: ph * 0.58, overflow: 'visible'}}>
          <path d="M20,250 Q10,120 60,40 Q90,0 120,30 Q130,60 100,110 Q80,170 110,250 Z" fill={skin} stroke="#2E211B" strokeWidth={6} />
        </svg>
      </div>
      <TapeLabel text={p.label} />
      {noteAt !== null ? <Stamp text={p.note} at={noteAt} y={vertical ? 0.62 : 0.68} /> : null}
    </AbsoluteFill>
  );
};

// ---------- object close-up ----------

type ObjectProps = {object: string; title: string; lines: string[]; note: string; hands: boolean; keywords: string[]; set: string; time: Time; grade: string};

const Paper = ({w, h, children, tint = '#F7F1E1', rot = 0}: {w: number; h: number; children?: ReactNode; tint?: string; rot?: number}) => (
  <div style={{width: w, height: h, background: tint, boxShadow: '0 20px 40px rgba(0,0,0,0.35)', transform: `rotate(${rot}deg)`, position: 'relative', padding: w * 0.08,
    backgroundImage: 'repeating-linear-gradient(180deg, transparent 0, transparent 52px, rgba(120,140,170,0.25) 52px, rgba(120,140,170,0.25) 54px)'}}>{children}</div>
);

const ObjectArt = ({p, steps, frame, size, accent, cast}: {p: ObjectProps; steps: number[]; frame: number; size: number; accent: string; cast?: CastMember[]}) => {
  const line = (t: string, i: number, style: React.CSSProperties = {}) => (
    <div key={i} style={{font: `600 ${size * 0.055}px ${STORY_FONT}`, color: '#2A2A40', opacity: ease(frame, steps[i] ?? 0, 8), lineHeight: 1.6, ...style}}>
      <Lit text={t} keywords={p.keywords} accent="#C0392B" base="#2A2A40" />
    </div>
  );
  const w = size;
  switch (p.object) {
    case 'letter': case 'book':
      return (
        <Paper w={w} h={w * (p.object === 'book' ? 0.7 : 1.15)} rot={-1.5} tint={p.object === 'book' ? '#F3E6C8' : '#F7F1E1'}>
          <div style={{font: `700 ${w * 0.07}px ${STORY_FONT}`, color: '#1F2A55', marginBottom: w * 0.03}}>{p.title}</div>
          {p.lines.map((t, i) => line(t, i, {color: '#1F2A55'}))}
        </Paper>
      );
    case 'document': case 'scroll':
      return (
        <Paper w={w} h={w * 1.2} tint={p.object === 'scroll' ? '#EAD8AE' : '#FBF8F0'}>
          <div style={{borderBottom: '4px double #6A5A3A', font: `800 ${w * 0.07}px ${STORY_FONT}`, color: '#3A2A10', textAlign: 'center', paddingBottom: 10, marginBottom: 20}}>{p.title}</div>
          {p.lines.map((t, i) => line(t, i))}
          <div style={{position: 'absolute', right: w * 0.1, bottom: w * 0.1, width: w * 0.2, height: w * 0.2, borderRadius: '50%', border: '5px solid rgba(160,30,40,0.7)'}} />
          <svg width={w * 0.35} height={w * 0.12} style={{position: 'absolute', left: w * 0.1, bottom: w * 0.1}}><path d={`M5,${w * 0.08} q${w * 0.05},-${w * 0.08} ${w * 0.08},0 t${w * 0.08},0 t${w * 0.1},-${w * 0.03}`} stroke="#1F2A55" strokeWidth={4} fill="none" /></svg>
        </Paper>
      );
    case 'photo': {
      const people = (cast ?? []).slice(0, 4);
      return (
        <div style={{padding: w * 0.05, background: '#6A4A2E', boxShadow: '0 20px 40px rgba(0,0,0,0.4)', border: '6px solid #3A2614'}}>
          <div style={{width: w * 0.9, height: w * 0.65, background: '#F2EAD8', padding: w * 0.03}}>
            <svg width="100%" height="100%" viewBox={`-${180 * Math.max(2, people.length)} -620 ${360 * Math.max(2, people.length)} 640`} preserveAspectRatio="xMidYMax slice" style={{background: '#CFE0EA', filter: 'sepia(0.35)'}}>
              <rect x={-2000} y={-60} width={4000} height={200} fill="#A8B88A" />
              {people.map((m, i) => (
                <g key={m.id} transform={`translate(${(i - (people.length - 1) / 2) * 260} 0)`}>
                  <Puppet look={m.look} style="flat" expression="happy" action="idle" talk={0} facing={0} frame={40} seed={i} id={`ph${i}`} />
                </g>
              ))}
            </svg>
          </div>
          {p.title ? <div style={{textAlign: 'center', font: `700 ${w * 0.05}px ${STORY_FONT}`, color: '#F2EAD8', marginTop: 10}}>{p.title}</div> : null}
        </div>
      );
    }
    case 'money': case 'banknote':
      return (
        <div style={{position: 'relative', width: w, height: w * 0.62}}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{position: 'absolute', inset: 0, transform: `rotate(${(i - 1) * 5}deg) translate(${i * 8}px, ${-i * 8}px)`, borderRadius: 10,
              background: p.object === 'money' ? 'linear-gradient(135deg, #7A5A9A, #5A8A6A)' : 'linear-gradient(135deg, #9AB87A, #D8C47A)', border: '5px solid #3A3A2A',
              boxShadow: '0 10px 24px rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
              <div style={{position: 'absolute', inset: 14, border: '3px dashed rgba(255,255,255,0.5)', borderRadius: 6}} />
              <div style={{width: w * 0.22, height: w * 0.22, borderRadius: '50%', background: 'rgba(255,255,255,0.25)', position: 'absolute', left: w * 0.08}} />
              <div style={{font: `800 ${Math.min(w * 0.11, (w * 1.35) / Math.max(1, [...p.title].length))}px ${STORY_FONT}`, color: '#FFF', textShadow: '0 3px 0 rgba(0,0,0,0.3)', marginLeft: w * 0.15, whiteSpace: 'nowrap'}}>{p.title}</div>
            </div>
          ))}
        </div>
      );
    case 'receipt': case 'ticket':
      return (
        <div style={{width: w * 0.8, background: '#FFF', padding: w * 0.06, boxShadow: '0 20px 40px rgba(0,0,0,0.35)', clipPath: 'polygon(0 0, 100% 0, 100% 96%, 95% 100%, 90% 96%, 85% 100%, 80% 96%, 75% 100%, 70% 96%, 65% 100%, 60% 96%, 55% 100%, 50% 96%, 45% 100%, 40% 96%, 35% 100%, 30% 96%, 25% 100%, 20% 96%, 15% 100%, 10% 96%, 5% 100%, 0 96%)'}}>
          <div style={{font: `800 ${w * 0.065}px ${STORY_FONT}`, color: '#1F6E5A', borderBottom: '3px dashed #BBB', paddingBottom: 12, marginBottom: 14}}>✔ {p.title}</div>
          {p.lines.map((t, i) => line(t, i, {borderBottom: '2px dotted #DDD'}))}
        </div>
      );
    case 'newspaper':
      return (
        <Paper w={w * 1.05} h={w * 1.1} tint="#EDE8DC">
          <div style={{font: `800 ${w * 0.04}px ${STORY_FONT}`, textAlign: 'center', borderBottom: '4px solid #222', letterSpacing: 4}}>THE DAILY</div>
          <div style={{font: `800 ${w * 0.075}px ${STORY_FONT}`, color: '#111', margin: '16px 0', lineHeight: 1.15}}>{p.title}</div>
          <div style={{display: 'flex', gap: 16}}>
            <div style={{flex: 1}}>{p.lines.map((t, i) => line(t, i, {color: '#333', fontSize: w * 0.04}))}</div>
            <div style={{width: '40%', height: w * 0.35, background: 'linear-gradient(135deg, #888, #BBB)', filter: 'grayscale(1)'}} />
          </div>
        </Paper>
      );
    case 'calendar':
      return (
        <div style={{width: w * 0.8, background: '#FBF8F0', boxShadow: '0 20px 40px rgba(0,0,0,0.35)'}}>
          <div style={{background: '#C8423B', color: '#FFF', font: `800 ${w * 0.07}px ${STORY_FONT}`, textAlign: 'center', padding: 14}}>{p.title}</div>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, padding: 16}}>
            {Array.from({length: 35}, (_, i) => (
              <div key={i} style={{height: w * 0.07, font: `600 ${w * 0.04}px ${STORY_FONT}`, color: '#444', textAlign: 'center', position: 'relative'}}>
                {i < 31 ? i + 1 : ''}
                {String(i + 1) === (p.lines[0] ?? '').replace(/\D/g, '') ? <div style={{position: 'absolute', inset: -4, border: '5px solid #D7263D', borderRadius: '50%', opacity: ease(frame, steps[0] ?? 10, 8)}} /> : null}
              </div>
            ))}
          </div>
        </div>
      );
    case 'clock': {
      const [h, m] = (p.title.match(/(\d{1,2})[:.](\d{2})/)?.slice(1) ?? ['2', '00']).map(Number);
      const r = w * 0.4;
      return (
        <svg width={w} height={w} viewBox={`${-w / 2} ${-w / 2} ${w} ${w}`}>
          <circle r={r + 24} fill="#7A4E30" stroke="#3A2414" strokeWidth={6} /><circle r={r} fill="#FBF6E8" />
          {Array.from({length: 12}, (_, i) => <rect key={i} x={-4} y={-r + 10} width={8} height={24} fill="#444" transform={`rotate(${i * 30})`} />)}
          <line y2={-r * 0.5} stroke="#222" strokeWidth={14} strokeLinecap="round" transform={`rotate(${(h % 12) * 30 + m * 0.5})`} />
          <line y2={-r * 0.8} stroke="#222" strokeWidth={9} strokeLinecap="round" transform={`rotate(${m * 6 + frame * 0.1})`} />
          <line y2={-r * 0.85} stroke="#C8423B" strokeWidth={4} transform={`rotate(${Math.floor(frame / 30) * 6})`} />
          <circle r={12} fill="#222" />
        </svg>
      );
    }
    case 'envelope':
      return (
        <div style={{width: w, height: w * 0.62, background: '#EEDDB8', position: 'relative', boxShadow: '0 20px 40px rgba(0,0,0,0.35)', border: '3px solid #B89A60'}}>
          <svg width="100%" height="100%" viewBox="0 0 100 62" preserveAspectRatio="none" style={{position: 'absolute'}}><path d="M0,0 L50,34 L100,0" fill="none" stroke="#B89A60" strokeWidth={1} /></svg>
          <div style={{position: 'absolute', right: 20, top: 20, width: w * 0.14, height: w * 0.17, background: '#C8423B', border: '4px dashed #FFF'}} />
          <div style={{position: 'absolute', left: w * 0.3, top: w * 0.32}}>{[p.title, ...p.lines].map((t, i) => line(t, i - 1, {fontSize: w * 0.05}))}</div>
        </div>
      );
    case 'medicine':
      return (
        <div style={{width: w, height: w * 0.45, background: 'linear-gradient(135deg, #D8DEE4, #B8C2CC)', borderRadius: 16, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 16, padding: 28, boxShadow: '0 20px 40px rgba(0,0,0,0.35)'}}>
          {Array.from({length: 10}, (_, i) => <div key={i} style={{borderRadius: 40, background: i < 3 ? 'transparent' : '#F2F2F2', border: '3px solid #9AA4AE', boxShadow: i < 3 ? 'inset 0 0 0 3px #8A94A0' : 'none'}} />)}
        </div>
      );
    default: {
      // Simple iconic objects drawn in SVG.
      const icon: Record<string, ReactNode> = {
        key: <g stroke="#7A5A1A" strokeWidth={8} fill="#E3B23C"><circle cx={-60} cy={0} r={60} /><circle cx={-60} cy={0} r={22} fill="#0000" /><rect x={-4} y={-14} width={180} height={28} rx={8} /><rect x={140} y={10} width={18} height={40} /><rect x={110} y={10} width={18} height={30} /></g>,
        bowl: <g><ellipse cx={0} cy={-40} rx={200} ry={50} fill="#C99A2E" stroke="#6A4A10" strokeWidth={8} /><path d="M-200,-40 Q-180,120 0,130 Q180,120 200,-40 Z" fill="#E3B23C" stroke="#6A4A10" strokeWidth={8} /><text x={0} y={70} textAnchor="middle" fontSize={80} fontFamily={STORY_FONT} fontWeight={800} fill="#8A6A1A">{p.title}</text>
          {[0, 1, 2].map((i) => <path key={i} d={`M${-60 + i * 60},-80 q-20,-40 0,-80 q20,-40 0,-80`} stroke="#FFF" strokeWidth={6} fill="none" opacity={0.5 * (0.6 + Math.sin(frame / 10 + i) * 0.4)} />)}</g>,
        ring: <g><rect x={-170} y={-20} width={340} height={170} rx={20} fill="#7A1F2F" stroke="#3A0E14" strokeWidth={8} /><circle cx={0} cy={-40} r={90} fill="none" stroke="#E3B23C" strokeWidth={24} /><path d="M-30,-150 L0,-190 L30,-150 L0,-120 Z" fill="#BFE8FF" stroke="#5A8AA8" strokeWidth={5} /></g>,
        coin: <g><circle r={190} fill="#E3B23C" stroke="#8A6A1A" strokeWidth={12} /><circle r={150} fill="none" stroke="#B88A1A" strokeWidth={6} /><text y={40} textAnchor="middle" fontSize={130} fontFamily={STORY_FONT} fontWeight={800} fill="#8A6A1A">{p.title || '1'}</text></g>,
        passport: <g><rect x={-170} y={-240} width={340} height={480} rx={18} fill="#1F5A3A" stroke="#0E2A1A" strokeWidth={8} /><circle cx={0} cy={-40} r={80} fill="none" stroke="#E3C06A" strokeWidth={8} /><text y={140} textAnchor="middle" fontSize={44} fontFamily={STORY_FONT} fontWeight={800} fill="#E3C06A">{p.title || 'PASSPORT'}</text></g>,
        lantern: <g><rect x={-90} y={-240} width={180} height={40} rx={10} fill="#3A3A3A" /><path d="M-110,-200 Q-140,0 -90,160 L90,160 Q140,0 110,-200 Z" fill={`rgba(255,200,90,${0.75 + Math.sin(frame / 3) * 0.08})`} stroke="#3A3A3A" strokeWidth={10} /><ellipse cy={20} rx={26} ry={60} fill="#FFF3C0" /><rect x={-130} y={160} width={260} height={40} rx={10} fill="#3A3A3A" /></g>,
        medal: <g><path d="M-90,-260 L-30,-60 L30,-60 L90,-260 Z" fill="#2F5DA8" stroke="#1A2A50" strokeWidth={6} /><circle cy={40} r={120} fill="#E3B23C" stroke="#8A6A1A" strokeWidth={10} /><path d="M0,-20 l20,40 l44,6 l-32,30 l8,44 l-40,-22 l-40,22 l8,-44 l-32,-30 l44,-6 Z" fill="#FFF3C0" /></g>,
        gift: <g><rect x={-170} y={-100} width={340} height={260} fill="#D7263D" stroke="#7A0E1A" strokeWidth={8} /><rect x={-190} y={-160} width={380} height={70} fill="#E8434F" stroke="#7A0E1A" strokeWidth={8} /><rect x={-24} y={-160} width={48} height={320} fill="#F5B82E" /><path d="M0,-160 Q-110,-260 -90,-170 Z M0,-160 Q110,-260 90,-170 Z" fill="#F5B82E" stroke="#8A6A1A" strokeWidth={5} /></g>,
        crown: <g><path d="M-200,100 L-220,-120 L-110,-10 L0,-170 L110,-10 L220,-120 L200,100 Z" fill="#E3B23C" stroke="#8A6A1A" strokeWidth={10} strokeLinejoin="round" />{[-110, 0, 110].map((x, i) => <circle key={x} cx={x} cy={40} r={24} fill={['#D7263D', '#2F7FD0', '#D7263D'][i]} />)}</g>,
        sword: <g transform="rotate(-35)"><rect x={-18} y={-300} width={36} height={420} fill="#D8DEE4" stroke="#5A6470" strokeWidth={6} /><path d="M-18,-300 L0,-350 L18,-300 Z" fill="#D8DEE4" stroke="#5A6470" strokeWidth={6} /><rect x={-90} y={120} width={180} height={30} rx={10} fill="#8A6A1A" /><rect x={-16} y={150} width={32} height={110} fill="#5A3A1A" /></g>,
        globe: <g><circle r={200} fill="#4A8AC8" stroke="#1A3A5A" strokeWidth={8} /><path d="M-120,-120 q60,-30 90,20 q40,10 20,60 q-60,30 -110,-10 Z M40,40 q60,-20 110,20 q-10,70 -60,90 q-50,-20 -50,-110 Z" fill="#6AB05A" /><ellipse rx={200} ry={70} fill="none" stroke="#FFF" strokeWidth={3} opacity={0.4} /></g>,
      };
      return <svg width={w} height={w * 0.9} viewBox="-300 -280 600 540">{icon[p.object] ?? icon.coin}</svg>;
    }
  }
  void accent;
};

export const StoryObject = () => {
  const p = useProps<ObjectProps>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {vertical, width, height, accent, cast} = useLook();
  const enter = usePopAt(0, 16);
  const size = vertical ? width * 0.78 : height * 0.62;
  const noteAt = p.note ? steps[p.lines.length] ?? 40 : null;
  const skin = cast?.[0]?.look.skin ?? '#C98E64';
  const sleeve = cast?.[0]?.look.top ?? '#4F7CB0';
  const zoom = 1 + frame * 0.0007;
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.55} paper />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', transform: `translateY(${(1 - enter) * 300}px) scale(${zoom})`, opacity: Math.min(1, enter * 1.5)}}>
        <div style={{position: 'relative', marginTop: vertical ? -height * 0.08 : 0}}>
          <ObjectArt p={p} steps={steps} frame={frame} size={size} accent={accent} cast={cast} />
          {p.hands ? [-1, 1].map((s) => (
            <svg key={s} width={260} height={420} style={{position: 'absolute', top: '42%', [s < 0 ? 'left' : 'right']: -205, transform: s > 0 ? 'scaleX(-1)' : undefined, overflow: 'visible'}}>
              <path d="M0,420 L40,160 Q60,120 110,110 L150,130 L120,420 Z" fill={sleeve} stroke="#2E211B" strokeWidth={6} />
              <path d="M70,130 Q100,40 160,20 Q200,10 210,40 Q215,70 180,80 L200,90 Q230,100 220,130 Q210,150 180,145 Q200,170 180,190 Q150,200 120,180 Z" fill={skin} stroke="#2E211B" strokeWidth={6} />
            </svg>
          )) : null}
        </div>
      </AbsoluteFill>
      {noteAt !== null ? <Stamp text={p.note} at={noteAt} y={vertical ? 0.7 : 0.75} /> : null}
    </AbsoluteFill>
  );
};

// ---------- hook text, episode card, end card ----------

export const StoryHeadline = () => {
  const p = useProps<{text: string; highlight: string; small: string; set: string; time: Time; grade: string}>();
  const frame = useCurrentFrame();
  const {vertical, accent, dark} = useLook();
  const words = p.text.split(/\s+/).filter(Boolean);
  const hl = p.highlight.split(/\s+/).map((w) => w.toLowerCase());
  const size = vertical ? 96 : 104;
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.62} paper />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', padding: vertical ? '0 70px' : '0 200px', flexDirection: 'column'}}>
        {p.small ? <div style={{font: `700 ${size * 0.42}px ${STORY_FONT}`, color: accent, marginBottom: 24, opacity: ease(frame, 2, 10), letterSpacing: 2}}>{p.small}</div> : null}
        <div style={{font: `800 ${size}px ${STORY_FONT}`, lineHeight: 1.18, textAlign: 'center', color: p.set === 'none' && !dark ? '#1C1C1C' : '#FFF'}}>
          {words.map((w, i) => {
            const at = 4 + i * 3;
            const k = ease(frame, at, 7);
            const lit = hl.includes(w.toLowerCase());
            return (
              <span key={i} style={{display: 'inline-block', marginRight: '0.25em', opacity: k, transform: `translateY(${(1 - k) * 30}px)`,
                color: lit ? accent : undefined, textShadow: lit ? `0 0 30px ${accent}66` : '0 4px 18px rgba(0,0,0,0.5)'}}>{w}</span>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const StoryTitle = () => {
  const p = useProps<{episode: string; title: string; set: string; time: Time; grade: string}>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {story, vertical, accent} = useLook();
  const horror = story.genre === 'horror' || story.genre === 'mystery';
  const at = steps[0] ?? 10;
  const k = ease(frame, at, 14);
  const flick = horror && noiseFlicker(frame) ? 0.4 : 1;
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.7} />
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, transparent 30%, rgba(0,0,0,0.7) 100%)'}} />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 18}}>
        {story.series ? <div style={{font: `700 ${vertical ? 46 : 40}px ${STORY_FONT}`, color: accent, letterSpacing: 3, opacity: ease(frame, 0, 12)}}>{story.series}</div> : null}
        <div style={{display: 'flex', alignItems: 'center', gap: 24, opacity: ease(frame, 4, 12)}}>
          <div style={{width: 8, height: vertical ? 120 : 110, background: accent}} />
          <div style={{font: `800 ${vertical ? 120 : 130}px ${STORY_FONT}`, color: '#FFF'}}>{p.episode}</div>
        </div>
        <div style={{font: `700 ${vertical ? 64 : 70}px ${STORY_FONT}`, color: horror ? '#E8434F' : '#FFF', opacity: k * flick, transform: `translateY(${(1 - k) * 24}px)`,
          textAlign: 'center', padding: '0 80px', textShadow: horror ? '0 0 24px rgba(232,67,79,0.6)' : '0 4px 16px rgba(0,0,0,0.6)'}}>{p.title}</div>
        <div style={{width: interpolate(k, [0, 1], [0, vertical ? 500 : 700]), height: 4, background: accent, marginTop: 10}} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const noiseFlicker = (frame: number) => {
  const s = Math.sin(Math.floor(frame / 2) * 12.9898) * 43758.5453;
  return s - Math.floor(s) > 0.9;
};

export const StoryEnd = () => {
  const p = useProps<{title: string; lines: string[]; question: string; set: string; time: Time; grade: string}>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {story, vertical, accent} = useLook();
  const qAt = steps[p.lines.length] ?? 60;
  const q = usePopAt(qAt);
  const size = vertical ? 1 : 0.9;
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.72} />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', flexDirection: 'column', padding: vertical ? '0 70px' : '0 260px', textAlign: 'center'}}>
        {story.series ? <div style={{font: `700 ${44 * size}px ${STORY_FONT}`, color: accent, opacity: ease(frame, 0, 10)}}>{story.series}</div> : null}
        <div style={{font: `800 ${84 * size}px ${STORY_FONT}`, color: '#FFF', marginTop: 10, opacity: ease(frame, 4, 12), lineHeight: 1.2}}>{p.title}</div>
        <div style={{width: interpolate(ease(frame, 8, 16), [0, 1], [0, 360]), height: 4, background: accent, margin: '26px 0'}} />
        {p.lines.map((t, i) => (
          <div key={i} style={{font: `600 ${52 * size}px ${STORY_FONT}`, color: '#E8E2D6', lineHeight: 1.4, opacity: ease(frame, steps[i] ?? 20 + i * 20, 10),
            transform: `translateY(${(1 - ease(frame, steps[i] ?? 20 + i * 20, 10)) * 16}px)`}}>{t}</div>
        ))}
        {p.question ? (
          <div style={{marginTop: 44, background: accent, color: '#1C1C1C', borderRadius: 22, padding: '18px 34px', font: `800 ${50 * size}px ${STORY_FONT}`,
            transform: `scale(${q})`, display: 'flex', alignItems: 'center', gap: 18, boxShadow: '0 12px 30px rgba(0,0,0,0.4)'}}>
            <svg width={56} height={56} viewBox="0 0 24 24"><path d="M4 4h16v12H8l-4 4z" fill="#1C1C1C" /></svg>
            {p.question}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- documentary: map ----------

const SIDE_COLORS: Record<string, string> = {b: '#E5484D', c: '#30A46C', n: '#8A8F98'};
const sideColor = (side: string, accent: string) => (side === 'a' ? accent : SIDE_COLORS[side] ?? accent);

const COUNTRIES = feature(world as any, (world as any).objects.countries) as unknown as FeatureCollection<Geometry, {name: string}>;
const ALIASES: Record<string, string> = {
  usa: 'United States of America', us: 'United States of America', 'united states': 'United States of America', america: 'United States of America',
  uk: 'United Kingdom', britain: 'United Kingdom', 'great britain': 'United Kingdom', england: 'United Kingdom', russia: 'Russia', 'soviet union': 'Russia', ussr: 'Russia',
  'south korea': 'South Korea', 'north korea': 'North Korea', korea: 'South Korea', 'czech republic': 'Czechia', congo: 'Dem. Rep. Congo', drc: 'Dem. Rep. Congo',
  'ivory coast': "Côte d'Ivoire", uae: 'United Arab Emirates', 'east pakistan': 'Bangladesh', burma: 'Myanmar', persia: 'Iran', holland: 'Netherlands',
  palestine: 'Palestine', 'west bank': 'Palestine', gaza: 'Palestine', bosnia: 'Bosnia and Herz.', 'south sudan': 'S. Sudan', 'central african republic': 'Central African Rep.',
  'dominican republic': 'Dominican Rep.', 'saudi': 'Saudi Arabia', 'ksa': 'Saudi Arabia', turkey: 'Turkey', türkiye: 'Turkey', 'turkiye': 'Turkey',
};

/** A country's largest piece of land (drops far islands), for fitting the view and placing labels and arrows. */
const mainland = (f: Feature): Feature => {
  if (f.geometry?.type !== 'MultiPolygon') return f;
  const polys = f.geometry.coordinates.map((c) => ({type: 'Polygon' as const, coordinates: c}));
  const best = polys.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
  return {...f, geometry: best};
};
const centerOf = (f: Feature) => geoCentroid(mainland(f));

export const findCountry = (name: string) => {
  const key = name.trim().toLowerCase();
  if (!key) return null;
  const target = (ALIASES[key] ?? name).toLowerCase();
  return COUNTRIES.features.find((f) => f.properties.name.toLowerCase() === target)
    ?? COUNTRIES.features.find((f) => f.properties.name.toLowerCase().startsWith(target))
    ?? COUNTRIES.features.find((f) => target.length > 3 && f.properties.name.toLowerCase().includes(target)) ?? null;
};

const REGION_BOX: Record<string, [[number, number], [number, number]]> = {
  world: [[-170, -58], [180, 80]], asia: [[25, -10], [150, 60]], 'south-asia': [[60, 5], [100, 37]], 'middle-east': [[25, 12], [63, 42]],
  europe: [[-12, 35], [45, 70]], africa: [[-20, -36], [55, 38]], americas: [[-170, -56], [-30, 72]], 'east-asia': [[95, 15], [150, 52]],
};

export const StoryMap = () => {
  const p = useProps<{title: string; region: string; countries: {name: string; side: string; label: string}[]; arrows: {from: string; to: string; label: string; side: string}[]}>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {width, height, vertical, accent, dark} = useLook();
  const top = vertical ? 340 : 150;
  const bottom = vertical ? 420 : 150;
  const picked = p.countries.map((c) => ({...c, f: findCountry(c.name)}));
  const {path, proj} = useMemo(() => {
    const projection = geoNaturalEarth1();
    const box = p.region !== 'auto' ? REGION_BOX[p.region] : null;
    const fit: Feature[] = box
      ? [{type: 'Feature', properties: {}, geometry: {type: 'MultiPoint', coordinates: [box[0], box[1], [box[0][0], box[1][1]], [box[1][0], box[0][1]]]}}]
      : [...picked.filter((c) => c.f).map((c) => c.f as Feature), ...p.arrows.flatMap((a) => [findCountry(a.from), findCountry(a.to)]).filter(Boolean) as Feature[]].map(mainland);
    const target = fit.length ? {type: 'FeatureCollection', features: fit} as FeatureCollection : ({type: 'Sphere'} as any);
    projection.fitExtent([[70, top + 20], [width - 70, height - bottom]], target);
    if (!box && fit.length) {
      // Leave room around the countries: zoom out a little.
      projection.scale(projection.scale() * (fit.length === 1 ? 0.45 : 0.72)).translate(projection.translate());
      const c = geoCentroid({type: 'FeatureCollection', features: fit} as any);
      const [cx, cy] = projection(c)!;
      const [tx, ty] = projection.translate();
      projection.translate([tx + width / 2 - cx, ty + (top + height - bottom) / 2 - cy]);
    }
    return {path: geoPath(projection), proj: projection};
  }, [p.region, JSON.stringify(p.countries), JSON.stringify(p.arrows), width, height]);
  const zoom = 1 + frame * 0.0005;
  const land = dark ? '#2C3442' : '#E3D7BC';
  const sea = dark ? '#121823' : '#BFD6DF';
  return (
    <AbsoluteFill style={{background: sea}}>
      <svg width={width} height={height} style={{transform: `scale(${zoom})`}}>
        <defs>
          <pattern id="grid" width={60} height={60} patternUnits="userSpaceOnUse"><path d="M60,0 L0,0 L0,60" fill="none" stroke={dark ? '#1E2735' : '#AFC8D2'} strokeWidth={1.5} /></pattern>
        </defs>
        <rect width={width} height={height} fill="url(#grid)" />
        {COUNTRIES.features.map((f, i) => <path key={i} d={path(f) ?? ''} fill={land} stroke={dark ? '#41495A' : '#B9AA8A'} strokeWidth={1} />)}
        {picked.map((c, i) => {
          if (!c.f) return null;
          const at = steps[i] ?? 10 + i * 12;
          const k = ease(frame, at, 10);
          const pulse = frame > at + 10 ? 0.85 + Math.sin((frame - at) / 8) * 0.15 : k;
          const color = sideColor(c.side, accent);
          return <path key={`h${i}`} d={path(c.f) ?? ''} fill={color} fillOpacity={0.85 * pulse} stroke="#FFF" strokeWidth={2.5 * k} />;
        })}
        {p.arrows.map((a, i) => {
          const fa = findCountry(a.from);
          const fb = findCountry(a.to);
          if (!fa || !fb) return null;
          const A = proj(centerOf(fa))!;
          const B = proj(centerOf(fb))!;
          const at = steps[picked.length + i] ?? 30 + i * 15;
          const k = ease(frame, at, 22);
          const mx = (A[0] + B[0]) / 2;
          const my = Math.min(A[1], B[1]) - Math.hypot(B[0] - A[0], B[1] - A[1]) * 0.3;
          const len = Math.hypot(B[0] - A[0], B[1] - A[1]) * 1.25;
          const color = sideColor(a.side || 'b', accent);
          const angle = Math.atan2(B[1] - my, B[0] - mx) * (180 / Math.PI);
          // Label beside the middle of the arc: to the right of steep arrows (halfway down, clear of the start label), above flat ones.
          const qx = 0.25 * A[0] + 0.5 * mx + 0.25 * B[0];
          const qy = 0.25 * A[1] + 0.5 * my + 0.25 * B[1];
          const steep = Math.abs(B[1] - A[1]) > Math.abs(B[0] - A[0]);
          return (
            <g key={`a${i}`}>
              <path d={`M${A[0]},${A[1]} Q${mx},${my} ${B[0]},${B[1]}`} fill="none" stroke={color} strokeWidth={9} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - k)} />
              {k > 0.95 ? <path d="M0,0 L-30,-16 L-30,16 Z" fill={color} transform={`translate(${B[0]} ${B[1]}) rotate(${angle})`} /> : null}
              {a.label && k > 0.5 ? <text x={steep ? Math.max(qx, (A[0] + B[0]) / 2) + 40 : qx} y={steep ? (A[1] + B[1]) / 2 + 12 : qy - 30} textAnchor={steep ? 'start' : 'middle'} fontSize={vertical ? 40 : 36} fontFamily={STORY_FONT} fontWeight={800} fill="#FFF" stroke="#000" strokeWidth={6} paintOrder="stroke" opacity={ease(frame, at + 10, 8)}>{a.label}</text> : null}
            </g>
          );
        })}
        {picked.map((c, i) => {
          if (!c.f || !c.label) return null;
          const at = steps[i] ?? 10 + i * 12;
          const [x, y] = proj(centerOf(c.f))!;
          const k = ease(frame, at + 4, 8);
          return (
            <g key={`l${i}`} opacity={k} transform={`translate(${x} ${y - 10 * k})`}>
              <text textAnchor="middle" fontSize={vertical ? 44 : 38} fontFamily={STORY_FONT} fontWeight={800} fill="#FFF" stroke="#111" strokeWidth={7} paintOrder="stroke">{c.label}</text>
            </g>
          );
        })}
      </svg>
      {p.title ? <div style={{position: 'absolute', top: vertical ? 220 : 50, left: 0, right: 0, textAlign: 'center', font: `800 ${vertical ? 64 : 58}px ${STORY_FONT}`, color: dark ? '#FFF' : '#1C1C1C', opacity: ease(frame, 0, 10)}}>{p.title}</div> : null}
    </AbsoluteFill>
  );
};

// ---------- documentary: chart ----------

const CURRENCY = /^[$৳€£₹¥₽]$/;
export const formatValue = (v: number, unit: string, decimals?: number) => {
  const d = decimals ?? (Math.abs(v) < 10 && v % 1 ? 1 : 0);
  const n = v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
  const u = unit.trim();
  if (!u) return n;
  if (CURRENCY.test(u)) return `${u}${n}`;
  return u === '%' ? `${n}%` : `${n} ${u}`;
};

export const StoryChart = () => {
  const p = useProps<{title: string; kind: 'line' | 'bars'; unit: string; points: {label: string; value: number}[]; note: string; set: string; time: Time; grade: string}>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {width, height, vertical, accent} = useLook();
  const pts = p.points.length ? p.points : [{label: '', value: 0}];
  const max = Math.max(...pts.map((x) => x.value), 0) * 1.15 || 1;
  const min = Math.min(0, ...pts.map((x) => x.value));
  const left = vertical ? 90 : 220;
  const right = width - (vertical ? 70 : 220);
  const top = vertical ? 480 : 230;
  const bottom = vertical ? height - 640 : height - 190;
  const X = (i: number) => left + ((right - left) * (pts.length === 1 ? 0.5 : i / (pts.length - 1)));
  const Y = (v: number) => bottom - ((v - min) / (max - min)) * (bottom - top);
  const noteAt = p.note ? steps[p.kind === 'bars' ? pts.length : 1] ?? 60 : null;
  const draw = p.kind === 'line' ? ease(frame, steps[0] ?? 8, Math.max(20, (steps[1] ?? 70) - (steps[0] ?? 8))) : 1;
  const linePath = pts.map((x, i) => `${i ? 'L' : 'M'}${X(i)},${Y(x.value)}`).join(' ');
  const totalLen = pts.reduce((n, x, i) => (i ? n + Math.hypot(X(i) - X(i - 1), Y(x.value) - Y(pts[i - 1].value)) : 0), 0);
  const bw = Math.min(160, ((right - left) / pts.length) * 0.6);
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.75} />
      <div style={{position: 'absolute', top: vertical ? 300 : 70, left: 0, right: 0, textAlign: 'center', font: `800 ${vertical ? 66 : 62}px ${STORY_FONT}`, color: '#FFF', opacity: ease(frame, 0, 10)}}>{p.title}</div>
      <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => <line key={t} x1={left} x2={right} y1={top + (bottom - top) * t} y2={top + (bottom - top) * t} stroke="rgba(255,255,255,0.14)" strokeWidth={2} />)}
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="rgba(255,255,255,0.5)" strokeWidth={3} />
        {p.kind === 'line' ? (
          <g>
            <path d={`${linePath} L${X(pts.length - 1)},${bottom} L${X(0)},${bottom} Z`} fill={accent} opacity={0.15 * draw} />
            <path d={linePath} fill="none" stroke={accent} strokeWidth={10} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={totalLen} strokeDashoffset={totalLen * (1 - draw)} />
            {pts.map((x, i) => {
              const k = ease(draw * (pts.length - 1), i - 0.2, 0.4);
              return (
                <g key={i} opacity={k}>
                  <circle cx={X(i)} cy={Y(x.value)} r={14} fill="#FFF" stroke={accent} strokeWidth={6} />
                  <text x={X(i)} y={Y(x.value) - 34} textAnchor="middle" fontSize={vertical ? 40 : 38} fontFamily={STORY_FONT} fontWeight={800} fill="#FFF">{formatValue(x.value, p.unit)}</text>
                </g>
              );
            })}
          </g>
        ) : pts.map((x, i) => {
          const k = ease(frame, steps[i] ?? 10 + i * 10, 14);
          const h = (bottom - Y(x.value)) * k;
          return (
            <g key={i}>
              <rect x={X(i) - bw / 2} y={bottom - h} width={bw} height={h} rx={10} fill={i === pts.length - 1 ? accent : shade(accent, -0.25)} />
              <text x={X(i)} y={bottom - h - 20} textAnchor="middle" fontSize={vertical ? 40 : 38} fontFamily={STORY_FONT} fontWeight={800} fill="#FFF" opacity={k}>{formatValue(x.value * k, p.unit)}</text>
            </g>
          );
        })}
        {pts.map((x, i) => <text key={`l${i}`} x={X(i)} y={bottom + 50} textAnchor="middle" fontSize={vertical ? 34 : 32} fontFamily={STORY_FONT} fontWeight={600} fill="#D8D2C6">{x.label}</text>)}
      </svg>
      {noteAt !== null ? <Stamp text={p.note} at={noteAt} x={vertical ? 0.5 : 0.3} y={vertical ? 0.75 : 0.3} /> : null}
    </AbsoluteFill>
  );
};

// ---------- documentary: timeline, quote, stat, compare ----------

export const StoryTimeline = () => {
  const p = useProps<{title: string; events: {date: string; text: string}[]; set: string; time: Time; grade: string}>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {width, height, vertical, accent} = useLook();
  const n = Math.max(1, p.events.length);
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.75} />
      <div style={{position: 'absolute', top: vertical ? 280 : 80, left: 0, right: 0, textAlign: 'center', font: `800 ${vertical ? 66 : 62}px ${STORY_FONT}`, color: '#FFF'}}>{p.title}</div>
      {vertical ? (
        <div style={{position: 'absolute', left: 150, top: 460, bottom: 700, width: 8, background: 'rgba(255,255,255,0.25)'}} />
      ) : (
        <div style={{position: 'absolute', left: 160, right: 160, top: height * 0.52, height: 8, background: 'rgba(255,255,255,0.25)'}} />
      )}
      {p.events.map((e, i) => {
        const at = steps[i] ?? 10 + i * 20;
        const k = usePopAtFrame(frame, at);
        const pos = vertical
          ? {left: 120, top: 460 + ((height - 1160) * i) / Math.max(1, n - 1 || 1) - 30}
          : {left: 160 + ((width - 320) * (i + 0.5)) / n - 30, top: height * 0.52 - 26};
        return (
          <div key={i} style={{position: 'absolute', ...pos, display: 'flex', flexDirection: vertical ? 'row' : 'column', alignItems: vertical ? 'center' : 'center', gap: 20,
            transform: `scale(${0.6 + 0.4 * k})`, opacity: k, transformOrigin: '30px 30px', width: vertical ? width - 200 : 60}}>
            <div style={{width: 60, height: 60, borderRadius: '50%', background: accent, border: '6px solid #FFF', flexShrink: 0}} />
            <div style={{...(vertical ? {} : {position: 'absolute', top: i % 2 ? 80 : -190, width: (width - 320) / n - 20, left: 30 - ((width - 320) / n - 20) / 2}), textAlign: vertical ? 'left' : 'center'}}>
              <div style={{font: `800 ${vertical ? 56 : 54}px ${STORY_FONT}`, color: accent}}>{e.date}</div>
              <div style={{font: `600 ${vertical ? 42 : 36}px ${STORY_FONT}`, color: '#FFF', lineHeight: 1.25}}>{e.text}</div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const usePopAtFrame = (frame: number, at: number) => (frame < at ? 0 : spring({frame: frame - at, fps: 30, config: {damping: 13, mass: 0.6}}));

const Portrait = ({member, frame, size, expression = 'neutral', talk = 0}: {member: CastMember; frame: number; size: number; expression?: 'neutral' | 'happy' | 'determined' | 'thinking'; talk?: number}) => (
  <svg width={size} height={size * 1.25} viewBox="-150 -560 300 375" style={{overflow: 'hidden', borderRadius: size * 0.08}}>
    <Puppet look={member.look} style="flat" expression={expression} action="idle" talk={talk} facing={0} frame={frame} seed={7} id={`pt-${member.id}`} />
  </svg>
);

export const StoryQuote = () => {
  const p = useProps<{quote: string; author: string; detail: string; who: string; set: string; time: Time; grade: string}>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {vertical, accent, cast, story} = useLook();
  const member = castFor(cast, p.who, 0);
  const at = steps[0] ?? 40;
  const words = p.quote.split(/\s+/);
  const style = story.look === 'marker' ? 'marker' : 'flat';
  void style;
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.7} />
      <AbsoluteFill style={{flexDirection: vertical ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: vertical ? 40 : 80, padding: vertical ? '200px 70px' : '0 140px'}}>
        {p.who || cast?.length ? <div style={{transform: `translateY(${(1 - ease(frame, 0, 14)) * 60}px)`, opacity: ease(frame, 0, 14)}}><Portrait member={member} frame={frame} size={vertical ? 420 : 460} expression="thinking" /></div> : null}
        <div style={{maxWidth: vertical ? '100%' : 1000}}>
          <div style={{font: `800 ${vertical ? 200 : 220}px Georgia, serif`, color: accent, lineHeight: 0.6, height: vertical ? 90 : 110}}>“</div>
          <div style={{font: `700 ${vertical ? 64 : 66}px ${STORY_FONT}`, color: '#FFF', lineHeight: 1.3}}>
            {words.map((w, i) => <span key={i} style={{opacity: ease(frame, 6 + i * 2, 6)}}>{w} </span>)}
          </div>
          <div style={{marginTop: 30, opacity: ease(frame, at, 10), transform: `translateX(${(1 - ease(frame, at, 10)) * -30}px)`}}>
            <div style={{font: `800 ${vertical ? 50 : 48}px ${STORY_FONT}`, color: accent}}>— {p.author}</div>
            {p.detail ? <div style={{font: `600 ${vertical ? 38 : 36}px ${STORY_FONT}`, color: '#CFC8BA'}}>{p.detail}</div> : null}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const StoryStat = () => {
  const p = useProps<{value: number; prefix: string; suffix: string; decimals: number; label: string; sub: string; set: string; time: Time; grade: string}>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {vertical, accent} = useLook();
  const at = steps[0] ?? 10;
  const k = interpolate(frame, [at, at + 40], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.exp)});
  const value = (p.value * k).toLocaleString('en-US', {minimumFractionDigits: p.decimals, maximumFractionDigits: p.decimals});
  const pop = usePopAtFrame(frame, at + 40);
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.75} />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', flexDirection: 'column', padding: '0 60px', textAlign: 'center'}}>
        <div style={{font: `800 ${vertical ? 170 : 210}px ${STORY_FONT}`, color: accent, lineHeight: 1, transform: `scale(${1 + pop * 0.04 - (frame > at + 46 ? 0.04 : 0)})`, textShadow: `0 0 60px ${accent}55`}}>
          {p.prefix}{value}{p.suffix}
        </div>
        <div style={{font: `800 ${vertical ? 60 : 64}px ${STORY_FONT}`, color: '#FFF', marginTop: 20, opacity: ease(frame, 4, 10)}}>{p.label}</div>
        {p.sub ? <div style={{font: `600 ${vertical ? 44 : 44}px ${STORY_FONT}`, color: '#CFC8BA', marginTop: 14, opacity: ease(frame, at + 30, 12)}}>{p.sub}</div> : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const StoryCompare = () => {
  const p = useProps<{title: string; leftWho: string; leftTitle: string; leftItems: string[]; rightWho: string; rightTitle: string; rightItems: string[]; set: string; time: Time; grade: string}>();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {vertical, accent, cast, width} = useLook();
  const sides = [
    {who: p.leftWho, title: p.leftTitle, items: p.leftItems, at: steps[0] ?? 10, color: accent, i: 0},
    {who: p.rightWho, title: p.rightTitle, items: p.rightItems, at: steps[1] ?? 50, color: '#E5484D', i: 1},
  ];
  return (
    <AbsoluteFill>
      <Backdrop set={p.set} time={p.time} grade={p.grade} dim={0.75} />
      <div style={{position: 'absolute', top: vertical ? 250 : 50, left: 0, right: 0, textAlign: 'center', font: `800 ${vertical ? 64 : 60}px ${STORY_FONT}`, color: '#FFF'}}>{p.title}</div>
      <AbsoluteFill style={{flexDirection: vertical ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: vertical ? 30 : 60, paddingTop: vertical ? 220 : 120}}>
        {sides.map((s) => {
          const k = usePopAtFrame(frame, s.at);
          const member = castFor(cast, s.who, s.i);
          return (
            <div key={s.i} style={{width: vertical ? width - 140 : 720, background: 'rgba(20,20,26,0.82)', border: `5px solid ${s.color}`, borderRadius: 30, padding: 26,
              display: 'flex', flexDirection: vertical ? 'row' : 'column', alignItems: 'center', gap: 20, transform: `scale(${0.7 + 0.3 * k})`, opacity: k}}>
              {s.who || cast?.length ? <Portrait member={member} frame={frame} size={vertical ? 200 : 260} expression={s.i ? 'determined' : 'happy'} /> : null}
              <div style={{flex: 1, textAlign: vertical ? 'left' : 'center'}}>
                <div style={{font: `800 ${vertical ? 54 : 56}px ${STORY_FONT}`, color: s.color}}>{s.title}</div>
                {s.items.map((t, j) => <div key={j} style={{font: `600 ${vertical ? 38 : 40}px ${STORY_FONT}`, color: '#F2EEE6', lineHeight: 1.4}}>• {t}</div>)}
              </div>
            </div>
          );
        })}
      </AbsoluteFill>
      <div style={{position: 'absolute', left: '50%', top: vertical ? '56%' : '58%', transform: `translate(-50%, -50%) scale(${usePopAtFrame(frame, sides[1].at)})`,
        width: 130, height: 130, borderRadius: '50%', background: '#FFF', color: '#1C1C1C', font: `800 56px ${STORY_FONT}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 10px 30px rgba(0,0,0,0.5)'}}>VS</div>
    </AbsoluteFill>
  );
};
