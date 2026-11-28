// A talking video: the speaker's own video and voice, with layouts and flat graphics timed to their words.
import {useMemo} from 'react';
import {AbsoluteFill, Audio, Easing, Img, OffthreadVideo, Series, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {DEFAULT_STYLE} from '../project/catalog.ts';
import {FPS, clipPieces, pieceFrames, resolveTimings, stepFrames} from '../project/timing.ts';
import type {Layout, Project, ProjectScene, SceneTiming, TalkStyle, VideoProps} from '../project/types.ts';
import {useFonts} from '../kit/fonts';
import {SceneContext, type SceneContextValue} from '../kit/scene';
import {fonts} from '../kit/theme';
import type {SceneInfo} from '../kit/types';
import {normalizeProps, templateById} from '../templates/specs.ts';
import {COMPACT, DESIGN, TALK_COMPONENTS, TalkLook} from './graphics';
import {FITS_FULL, alpha, contentBox, lookOf, speakerBox, type Box, type Look} from './look.ts';

const layoutOf = (scene: ProjectScene | undefined): Layout => scene?.layout ?? 'right';

const Backdrop = ({look, style}: {look: Look; style: TalkStyle}) => {
  const dot = style.look === 'dark' ? 'rgba(255,255,255,0.07)' : 'rgba(20,24,60,0.09)';
  const pattern = style.background === 'dots'
    ? {backgroundImage: `radial-gradient(${dot} 2.2px, transparent 2.6px)`, backgroundSize: '34px 34px'}
    : style.background === 'grid'
      ? {backgroundImage: `linear-gradient(${dot} 1.5px, transparent 1.5px), linear-gradient(90deg, ${dot} 1.5px, transparent 1.5px)`, backgroundSize: '64px 64px'}
      : {};
  return (
    <AbsoluteFill style={{background: look.bg}}>
      <AbsoluteFill style={pattern} />
      {style.background === 'glow' || style.background === 'dots' ? (
        <AbsoluteFill style={{background: `radial-gradient(circle at 12% 18%, ${alpha(look.accent, 0.14)}, transparent 38%),
          radial-gradient(circle at 92% 88%, ${alpha(look.accent, 0.12)}, transparent 40%)`}} />
      ) : null}
    </AbsoluteFill>
  );
};

const Tag = ({text, look}: {text: string; look: Look}) => {
  const [first, ...rest] = text.split('/');
  return (
    <div style={{position: 'absolute', left: 80, top: 52, display: 'flex', alignItems: 'center', gap: 14, background: look.panel,
      border: `2px solid ${look.line}`, borderRadius: 999, padding: '10px 24px', font: `800 22px ${fonts.mono}`, letterSpacing: 2.5,
      textTransform: 'uppercase', color: look.muted, boxShadow: look.shadow}}>
      <div style={{width: 12, height: 12, borderRadius: 6, background: look.accent}} />
      <span>{first.trim()}</span>
      {rest.length ? <span style={{color: look.accent}}>/ {rest.join('/').trim()}</span> : null}
    </div>
  );
};

const Logo = ({src, corner}: {src: string; corner: TalkStyle['logoCorner']}) => (
  <Img src={staticFile(src)} style={{position: 'absolute', height: 84, maxWidth: 260, objectFit: 'contain',
    ...(corner === 'top-left' ? {left: 70, top: 44} : corner === 'top-right' ? {right: 70, top: 44} : {right: 70, bottom: 56})}} />
);

const mix = (a: Box, b: Box, t: number): Box => ({
  x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t, r: a.r + (b.r - a.r) * t,
});

/** The speaker: their video, cut into pieces (pauses removed), inside a moving frame. */
const Speaker = ({scene, project, prev, timing, look, style}: {
  scene: ProjectScene; project: Project; prev: ProjectScene | undefined; timing: SceneTiming; look: Look; style: TalkStyle;
}) => {
  const frame = useCurrentFrame();
  const source = project.source!;
  const layout = layoutOf(scene);
  const target = speakerBox(layout, style.frame.radius);
  const from = prev ? speakerBox(layoutOf(prev), style.frame.radius) : target;
  const move = Math.max(1, Math.round(style.transition * FPS));
  const t = interpolate(frame, [0, move], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const box = mix(from, target, t);
  const cam = scene.camera ?? {zoom: 1, x: 0.5, y: 0.4, push: false};
  const push = cam.push || (layout === 'full' && style.breathe);
  const zoom = cam.zoom * (push ? interpolate(frame, [0, timing.durationInFrames], [1, 1.07]) : 1);
  const pieces = clipPieces(scene, source, style.cutPauses);
  const framed = box.r > 0 || layout !== 'full';
  return (
    <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, borderRadius: box.r, overflow: 'hidden',
      background: '#000', boxShadow: framed && style.frame.shadow ? look.shadow : undefined,
      outline: framed && style.frame.border ? `${style.frame.border}px solid ${look.panel}` : undefined}}>
      <Series>
        {pieces.map((piece, i) => (
          <Series.Sequence key={i} durationInFrames={pieceFrames(piece)}>
            <OffthreadVideo src={staticFile(source.file)} muted startFrom={Math.round(piece.from * FPS)}
              style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${cam.x * 100}% ${cam.y * 100}%`,
                transform: `scale(${zoom})`, transformOrigin: `${cam.x * 100}% ${cam.y * 100}%`}} />
          </Series.Sequence>
        ))}
      </Series>
    </div>
  );
};

/** The speaker's voice: the same pieces, so cuts stay in sync. */
const Voice = ({scene, project, style}: {scene: ProjectScene; project: Project; style: TalkStyle}) => (
  <Series>
    {clipPieces(scene, project.source, style.cutPauses).map((piece, i) => (
      <Series.Sequence key={i} durationInFrames={pieceFrames(piece)}>
        <Audio src={staticFile(project.source!.file)} startFrom={Math.round(piece.from * FPS)} />
      </Series.Sequence>
    ))}
  </Series>
);

const Graphic = ({scene, prev, timing, look, style}: {scene: ProjectScene; prev: ProjectScene | undefined; timing: SceneTiming; look: Look; style: TalkStyle}) => {
  const frame = useCurrentFrame();
  const layout = layoutOf(scene);
  const Component = TALK_COMPONENTS[scene.template];
  if (!Component || scene.template === 'tv-none' || (layout === 'full' && !FITS_FULL.has(scene.template))) return null;
  const area = contentBox(layout);
  const compact = layout === 'full';
  const design = compact ? COMPACT : DESIGN;
  const scale = Math.min(area.w / design.w, area.h / design.h);
  const moving = prev && layoutOf(prev) !== layout ? Math.round(style.transition * FPS * 0.5) : 0;
  const fadeIn = interpolate(frame, [moving, moving + 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const fadeOut = interpolate(frame, [timing.durationInFrames - 7, timing.durationInFrames - 1], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <div style={{position: 'absolute', left: area.x + (area.w - design.w * scale) / 2, top: area.y + (area.h - design.h * scale) / 2,
      width: design.w, height: design.h, transform: `scale(${scale})`, transformOrigin: '0 0', opacity: Math.min(fadeIn, fadeOut)}}>
      <TalkLook.Provider value={{look, compact}}>
        <Component />
      </TalkLook.Provider>
    </div>
  );
};

/** Captions from the speaker's words, a short phrase at a time. */
const Captions = ({timing, look, style}: {timing: SceneTiming; look: Look; style: TalkStyle}) => {
  const frame = useCurrentFrame();
  const words = timing.words;
  const lines = useMemo(() => {
    const out: {from: number; to: number; words: typeof words}[] = [];
    let cur: typeof words = [];
    let chars = 0;
    for (const w of words) {
      if (cur.length && (chars + w.text.length > 38 || /[.!?।]$/.test(cur[cur.length - 1].text))) {
        out.push({from: cur[0].start, to: cur[cur.length - 1].end, words: cur});
        cur = [];
        chars = 0;
      }
      cur.push(w);
      chars += w.text.length + 1;
    }
    if (cur.length) out.push({from: cur[0].start, to: cur[cur.length - 1].end, words: cur});
    return out;
  }, [words]);
  const line = lines.find((l, i) => frame >= l.from - 3 && frame < (lines[i + 1]?.from ?? l.to + 18) - 3);
  if (!line || !style.captions.on) return null;
  const size = style.captions.size;
  const box = style.captions.style === 'box';
  const outline = style.captions.style === 'outline';
  return (
    <div data-box="captions" style={{position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center',
      ...(style.captions.position === 'top' ? {top: 120} : {bottom: 58})}}>
      <div style={{maxWidth: 1500, textAlign: 'center', font: `900 ${size}px ${fonts.body}`, lineHeight: 1.3, padding: box ? '12px 28px' : 0,
        borderRadius: 18, background: box ? 'rgba(10, 12, 24, 0.82)' : undefined}}>
        {line.words.map((w, i) => {
          const now = frame >= w.start && frame < (line.words[i + 1]?.start ?? w.end + 6);
          const color = style.captions.style === 'highlight' && now ? look.accent : '#FFFFFF';
          return (
            <span key={i} style={{color, WebkitTextStroke: outline || !box ? `${Math.round(size / 9)}px #0A0C18` : undefined,
              paintOrder: 'stroke fill', textShadow: box ? undefined : '0 4px 14px rgba(0,0,0,0.35)'}}>
              {w.text}{' '}
            </span>
          );
        })}
      </div>
    </div>
  );
};

const NoSource = () => (
  <AbsoluteFill style={{background: '#F5F6FA', alignItems: 'center', justifyContent: 'center', font: `800 44px ${fonts.body}`, color: '#646B85'}}>
    The talking video is still being prepared…
  </AbsoluteFill>
);

export const TalkingVideo = ({project, timings}: VideoProps) => {
  const ready = useFonts();
  const resolved = useMemo(() => resolveTimings(project, timings ?? {}), [project, timings]);
  const style = {...DEFAULT_STYLE, ...project.style};
  const look = lookOf(style);
  if (!ready) return null;
  if (!project.source || !project.scenes.length) return <NoSource />;
  return (
    <AbsoluteFill>
      <Backdrop look={look} style={style} />
      <Series>
        {project.scenes.map((scene, index) => {
          const timing = resolved[scene.id];
          const prev = project.scenes[index - 1];
          const props = normalizeProps(scene.template, scene.props);
          const steps = stepFrames(timing, templateById(scene.template).steps(props));
          const info: SceneInfo = {id: scene.id, ...timing, manim: null};
          const value: SceneContextValue = {scene: info, data: null, spec: scene, project, props, steps};
          return (
            <Series.Sequence key={scene.id} durationInFrames={timing.durationInFrames} name={scene.chapter || `Beat ${index + 1}`}>
              <SceneContext.Provider value={value}>
                <Voice scene={scene} project={project} style={style} />
                <Speaker scene={scene} project={project} prev={prev} timing={timing} look={look} style={style} />
                <Graphic scene={scene} prev={prev} timing={timing} look={look} style={style} />
                <Captions timing={timing} look={look} style={style} />
              </SceneContext.Provider>
            </Series.Sequence>
          );
        })}
      </Series>
      {style.tag ? <Tag text={style.tag} look={look} /> : null}
      {style.logo ? <Logo src={style.logo} corner={style.logoCorner} /> : null}
    </AbsoluteFill>
  );
};
