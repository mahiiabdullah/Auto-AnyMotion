// A talking video: the speaker's own video and voice, with layouts and flat graphics timed to their words.
// Editing touches: face-centred framing, jump-zoom cuts, keyword pops, sound effects, music that dips under speech.
import {useMemo} from 'react';
import {AbsoluteFill, Audio, Easing, Freeze, Img, OffthreadVideo, Sequence, Series, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {DEFAULT_STYLE} from '../project/catalog.ts';
import {FPS, beatFrameOf, clipPieces, holdFrames, pieceFrames, resolveTimings, sceneStarts, stepFrames, totalFrames} from '../project/timing.ts';
import type {FacePoint, Layout, Project, ProjectScene, SceneTiming, TalkStyle, Timings, VideoProps} from '../project/types.ts';
import {useFonts} from '../kit/fonts';
import {SceneContext, type SceneContextValue} from '../kit/scene';
import {fonts} from '../kit/theme';
import type {SceneInfo} from '../kit/types';
import {normalizeProps, templateById} from '../templates/specs.ts';
import {COMPACT, DESIGN, TALK_COMPONENTS, TalkIcon, TalkLook} from './graphics';
import {TALK_COMPONENTS_2} from './graphics2';

const COMPONENTS = {...TALK_COMPONENTS, ...TALK_COMPONENTS_2};
import {FITS_FULL, alpha, contentBox, lookOf, speakerBox, type Box, type Look} from './look.ts';

const layoutOf = (scene: ProjectScene | undefined): Layout => scene?.layout ?? 'right';

/** Animations start this many frames before their word, so they are fully visible as the word is said. */
const LEAD_IN = 3;

/** Layout moves finish as the beat's first word starts (beats begin inside the silence before it). */
const moveFrames = (timing: SceneTiming, style: TalkStyle) =>
  Math.max(8, Math.min(Math.round(style.transition * FPS), (timing.words[0]?.start ?? 0) + 2));

/** One frame of a design style's background. Everything moves slowly with the frame number. */
const PresetLayer = ({look, frame}: {look: Look; frame: number}) => {
  const drift = (speed: number, size: number, phase = 0) => Math.sin(frame / speed + phase) * size;
  const blob = (x: number, y: number, r: number, color: string) =>
    `radial-gradient(circle at ${x}% ${y}%, ${color}, transparent ${r}%)`;
  switch (look.preset) {
    case 'midnight':
      return (
        <AbsoluteFill style={{background: [
          blob(18 + drift(140, 6), 22 + drift(170, 5, 1), 42, alpha(look.accent, 0.28)),
          blob(85 + drift(160, 5, 2), 80 + drift(130, 6), 45, 'rgba(56, 189, 248, 0.18)'),
          blob(60 + drift(190, 8, 3), 45 + drift(150, 5, 2), 35, 'rgba(236, 72, 153, 0.10)'),
        ].join(', ')}} />
      );
    case 'neon':
      return (
        <>
          <AbsoluteFill style={{background: `${blob(50, 0, 55, alpha(look.accent, 0.22))}, ${blob(50, 100, 50, 'rgba(244, 114, 182, 0.14)')}`}} />
          <div style={{position: 'absolute', left: -600, right: -600, top: 560, height: 900, transformOrigin: '50% 0%',
            transform: 'perspective(700px) rotateX(62deg)', opacity: 0.55,
            backgroundImage: `linear-gradient(${alpha(look.accent, 0.7)} 2px, transparent 2px), linear-gradient(90deg, ${alpha(look.accent, 0.7)} 2px, transparent 2px)`,
            backgroundSize: '80px 80px', backgroundPosition: `0 ${(frame * 1.2) % 80}px`,
            maskImage: 'linear-gradient(to bottom, transparent, black 40%)', WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 40%)'}} />
        </>
      );
    case 'paper':
      return (
        <>
          <AbsoluteFill style={{backgroundImage: 'radial-gradient(rgba(43,42,40,0.07) 1.2px, transparent 1.6px)', backgroundSize: '6px 6px'}} />
          <div style={{position: 'absolute', width: 520, height: 520, borderRadius: 260, background: alpha(look.accent, 0.14),
            left: 1500 + drift(200, 30), top: -160 + drift(170, 25)}} />
          <div style={{position: 'absolute', width: 300, height: 300, borderRadius: 40, border: `6px solid ${alpha('#2B2A28', 0.12)}`,
            left: -80 + drift(220, 20, 1), top: 820 + drift(180, 20), transform: `rotate(${12 + drift(300, 6)}deg)`}} />
        </>
      );
    case 'gradient':
      return (
        <AbsoluteFill style={{background: [
          blob(15 + drift(120, 8), 20 + drift(150, 8, 1), 45, alpha(look.accent, 0.45)),
          blob(85 + drift(140, 7, 1), 25 + drift(110, 8, 2), 40, 'rgba(255, 143, 200, 0.55)'),
          blob(70 + drift(160, 9, 2), 90 + drift(130, 6), 45, 'rgba(255, 196, 107, 0.5)'),
          blob(20 + drift(170, 8, 3), 85 + drift(140, 7, 1), 40, 'rgba(110, 231, 249, 0.45)'),
        ].join(', ')}} />
      );
    case 'blueprint':
      return (
        <>
          <AbsoluteFill style={{backgroundImage: 'linear-gradient(rgba(234,246,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(234,246,255,0.08) 1px, transparent 1px)',
            backgroundSize: '24px 24px'}} />
          <AbsoluteFill style={{backgroundImage: 'linear-gradient(rgba(234,246,255,0.16) 2px, transparent 2px), linear-gradient(90deg, rgba(234,246,255,0.16) 2px, transparent 2px)',
            backgroundSize: '120px 120px', backgroundPosition: `${(frame * 0.3) % 120}px ${(frame * 0.2) % 120}px`}} />
          <AbsoluteFill style={{background: blob(80 + drift(160, 6), 20 + drift(140, 5), 40, alpha(look.accent, 0.18))}} />
        </>
      );
    default: {
      const dot = look.dark ? 'rgba(255,255,255,0.07)' : 'rgba(20,24,60,0.09)';
      return (
        <>
          <AbsoluteFill style={{backgroundImage: `radial-gradient(${dot} 2.2px, transparent 2.6px)`, backgroundSize: '34px 34px'}} />
          <AbsoluteFill style={{background: `${blob(12 + drift(150, 4), 18 + drift(170, 4, 1), 38, alpha(look.accent, 0.14))},
            ${blob(92 + drift(160, 4, 2), 88 + drift(140, 4), 40, alpha(look.accent, 0.12))}`}} />
        </>
      );
    }
  }
};

/** The background: the design style's moving layer, shifting color gently from beat to beat when asked. */
const Backdrop = ({look, style, starts}: {look: Look; style: TalkStyle; starts: number[]}) => {
  const frame = useCurrentFrame();
  const vary = style.varyBackground !== false;
  const beat = Math.max(0, starts.filter((s) => frame >= s).length - 1);
  const hues = [0, 38, -32, 70];
  const hue = (i: number) => (vary ? hues[i % hues.length] : 0);
  const blend = vary && beat > 0 ? interpolate(frame - starts[beat], [0, 24], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
  return (
    <AbsoluteFill style={{background: look.bg}}>
      {blend < 1 ? <AbsoluteFill style={{filter: `hue-rotate(${hue(beat - 1)}deg)`}}><PresetLayer look={look} frame={frame} /></AbsoluteFill> : null}
      <AbsoluteFill style={{opacity: blend, filter: hue(beat) ? `hue-rotate(${hue(beat)}deg)` : undefined}}><PresetLayer look={look} frame={frame} /></AbsoluteFill>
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

/** The speaker's typical face position during a beat (median of the face track). */
const faceFor = (faces: FacePoint[] | undefined, clip: {start: number; end: number} | undefined): FacePoint => {
  const inside = (faces ?? []).filter((f) => clip && f.t >= clip.start - 0.5 && f.t <= clip.end + 0.5);
  if (!inside.length) return {t: 0, x: 0.5, y: 0.42, h: 0.35};
  const median = (k: 'x' | 'y' | 'h') => [...inside].sort((a, b) => a[k] - b[k])[Math.floor(inside.length / 2)][k];
  return {t: 0, x: median('x'), y: median('y'), h: median('h')};
};

/** How big the face should be in each layout, as a share of the frame height. */
const FACE_TARGET: Record<Layout, number> = {full: 0, right: 0.36, left: 0.36, split: 0.36, circle: 0.5, hidden: 0};

/** Sentence starts inside a beat, in beat frames (for jump-zoom cuts). */
const sentenceStarts = (scene: ProjectScene, project: Project, style: TalkStyle) => {
  const clip = scene.clip;
  if (!clip || !project.source) return [];
  const toFrame = beatFrameOf(clipPieces(scene, project.source, style.cutPauses));
  return project.source.segments.filter((s) => s.start > clip.start + 0.3 && s.start < clip.end - 0.3).map((s) => toFrame(s.start));
};

/** The speaker: their video, cut into pieces (pauses removed), framed on the face, inside a moving frame. */
const Speaker = ({scene, project, prev, timing, look, style, cardSide}: {
  scene: ProjectScene; project: Project; prev: ProjectScene | undefined; timing: SceneTiming; look: Look; style: TalkStyle;
  /** Full-screen beats with a card: the side the card uses, so the face is framed on the other side. */
  cardSide: 'left' | 'right' | null;
}) => {
  const frame = useCurrentFrame();
  const source = project.source!;
  const layout = layoutOf(scene);
  const target = speakerBox(layout, style.frame.radius);
  const from = prev ? speakerBox(layoutOf(prev), style.frame.radius) : target;
  const move = moveFrames(timing, style);
  const t = interpolate(frame, [0, move], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const box = mix(from, target, t);
  const cam = scene.camera ?? {zoom: 1, x: 0.5, y: 0.4, push: false, auto: true};
  const auto = !scene.camera || scene.camera.auto;
  const face = faceFor(source.faces, scene.clip);
  const fx = auto ? face.x : cam.x;
  const fy = auto ? face.y : cam.y;
  const sw = source.width || 1920;
  const sh = source.height || 1080;
  const cover = Math.max(box.w / sw, box.h / sh) || 1;
  // Auto zoom makes the face a pleasant size in small frames; manual zoom wins when the user sets it.
  const autoZoom = FACE_TARGET[layout] ? Math.min(2.2, Math.max(1, (FACE_TARGET[layout] * box.h) / (face.h * sh * cover))) : 1;
  const push = cam.push || (layout === 'full' && style.breathe);
  const sentences = useMemo(() => (layout === 'full' && style.jumpZooms ? sentenceStarts(scene, project, style) : []), [scene, project, style, layout]);
  const jump = sentences.filter((s) => frame >= s - 2).length % 2 === 1 ? 1.14 : 1;
  // Each cut where a pause was removed changes the framing a little, so the jump looks like an edit, not a glitch.
  const cutPieces = clipPieces(scene, source, style.cutPauses);
  let pieceIndex = 0;
  for (let at = 0, k = 0; k < cutPieces.length; at += pieceFrames(cutPieces[k]), k++) if (frame >= at) pieceIndex = k;
  const cutZoom = style.cutPauses && layout === 'full' && pieceIndex % 2 === 1 ? 1.05 : 1;
  const zoom = (auto ? autoZoom : cam.zoom) * jump * cutZoom * (push ? interpolate(frame, [0, timing.durationInFrames], [1, 1.06]) : 1);
  // With a card on a full-screen beat, zoom in a little so the face can move to the other third of the screen.
  const scale = cover * (cardSide ? Math.max(zoom, 1.3) : zoom);
  const w = sw * scale;
  const h = sh * scale;
  // Put the face at the centre (a little above it, for headroom), never showing an empty edge.
  const faceAt = cardSide === 'left' ? 0.68 : cardSide === 'right' ? 0.32 : 0.5;
  const left = Math.min(0, Math.max(box.w - w, box.w * faceAt - fx * w));
  const top = Math.min(0, Math.max(box.h - h, box.h * 0.45 - fy * h));
  const pieces = clipPieces(scene, source, style.cutPauses);
  const hold = holdFrames(scene);
  const last = pieces[pieces.length - 1];
  const framed = box.r > 0 || layout !== 'full';
  return (
    <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, borderRadius: box.r, overflow: 'hidden',
      background: '#000', boxShadow: framed && style.frame.shadow ? look.shadow : undefined,
      outline: framed && style.frame.border ? `${style.frame.border}px solid ${look.panel}` : undefined}}>
      <Series>
        {pieces.map((piece, i) => (
          <Series.Sequence key={i} durationInFrames={pieceFrames(piece)}>
            <OffthreadVideo src={staticFile(source.file)} muted startFrom={Math.round(piece.from * FPS)}
              style={{position: 'absolute', left, top, width: w, height: h, maxWidth: 'none'}} />
          </Series.Sequence>
        ))}
        {hold && last ? (
          // After the clip: its last frame stays while the beat holds.
          <Series.Sequence durationInFrames={hold}>
            <Freeze frame={0}>
              <OffthreadVideo src={staticFile(source.file)} muted startFrom={Math.max(0, Math.round(last.to * FPS) - 1)}
                style={{position: 'absolute', left, top, width: w, height: h, maxWidth: 'none'}} />
            </Freeze>
          </Series.Sequence>
        ) : null}
      </Series>
    </div>
  );
};

/** The video's last frames fade to black, so it ends instead of stopping. */
const EndFade = () => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const opacity = interpolate(frame, [durationInFrames - 20, durationInFrames - 1], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return opacity > 0 ? <AbsoluteFill style={{background: '#000', opacity}} /> : null;
};

/** The speaker's voice (cleaned up when available): the same pieces, so cuts stay in sync. */
const Voice = ({scene, project, style}: {scene: ProjectScene; project: Project; style: TalkStyle}) => {
  const src = style.cleanVoice && project.source!.cleanAudio ? project.source!.cleanAudio : project.source!.file;
  return (
    <Series>
      {clipPieces(scene, project.source, style.cutPauses).map((piece, i) => {
        const length = pieceFrames(piece);
        // A 1.5-frame fade at each edge removes clicks where a pause was cut out.
        return (
          <Series.Sequence key={i} durationInFrames={length}>
            <Audio src={staticFile(src)} startFrom={Math.round(piece.from * FPS)}
              volume={(f) => Math.max(0, Math.min(1, (f + 0.5) / 1.5, (length - f) / 1.5))} />
          </Series.Sequence>
        );
      })}
    </Series>
  );
};

const Graphic = ({scene, prev, timing, look, style, side}: {scene: ProjectScene; prev: ProjectScene | undefined; timing: SceneTiming; look: Look; style: TalkStyle;
  side: 'left' | 'right'}) => {
  const frame = useCurrentFrame();
  const layout = layoutOf(scene);
  const Component = COMPONENTS[scene.template];
  if (!Component || scene.template === 'tv-none' || (layout === 'full' && !FITS_FULL.has(scene.template))) return null;
  const area = contentBox(layout, side);
  const compact = layout === 'full';
  const design = compact ? COMPACT : DESIGN;
  const scale = Math.min(area.w / design.w, area.h / design.h);
  const moving = prev && layoutOf(prev) !== layout ? Math.round(moveFrames(timing, style) * 0.6) : 0;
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

const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'is', 'it', 'so', 'for', 'with', 'by', 'be', 'we', 'you', 'i',
  'this', 'that', 'are', 'was', 'can', 'do', 'if', 'as', 'but', 'not', 'my', 'your', 'our', 'they', 'he', 'she', 'just', 'very', 'start', 'stop']);

/** Key terms worth popping up: English words in Bengali/Hindi speech; names, numbers and code in English speech. */
const keywordPops = (timing: SceneTiming, project: Project) => {
  const english = (project.language ?? 'en') === 'en';
  const words = timing.words;
  const pops: {text: string; at: number}[] = [];
  for (let i = 0; i < words.length; i++) {
    const raw = words[i].text.replace(/[.,!?।;:]+$/, '');
    const clean = raw.toLowerCase();
    const latin = /^[A-Za-z][A-Za-z0-9+#.'-]*$/.test(raw);
    const special = /\d|\+|#/.test(raw);
    const proper = english && /^[A-Z]/.test(raw) && i > 0 && !/[.!?]$/.test(words[i - 1].text) && raw.length > 2;
    const pick = english ? special || proper : (latin || special) && raw.length > 1 && !STOP.has(clean);
    if (!pick) continue;
    // Join neighbouring English words into one phrase ("logical thinking").
    let text = raw;
    let j = i;
    while (!english && j + 1 < words.length && /^[A-Za-z][A-Za-z0-9+#'-]*[,.]?$/.test(words[j + 1].text) && text.split(' ').length < 3) {
      j++;
      text += ` ${words[j].text.replace(/[.,!?;:]+$/, '')}`;
      if (/[,.]$/.test(words[j].text)) break;
    }
    if (!pops.length || words[i].start - pops[pops.length - 1].at > 40) pops.push({text, at: Math.max(0, words[i].start - LEAD_IN)});
    i = j;
  }
  return pops;
};

const KeywordPop = ({text, at, side, look}: {text: string; at: number; side: number; look: Look}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const life = 54;
  if (frame < at || frame > at + life) return null;
  const pop = spring({frame: frame - at, fps, config: {damping: 11, mass: 0.6}});
  const out = interpolate(frame, [at + life - 8, at + life], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <div style={{position: 'absolute', top: 250 + (side % 2) * 90, ...(side % 2 ? {left: 170} : {right: 170}),
      transform: `scale(${pop}) rotate(${side % 2 ? -3 : 3}deg)`, opacity: out, display: 'flex', alignItems: 'center', gap: 14,
      background: look.accent, color: '#fff', borderRadius: 22, padding: '16px 30px', font: `900 54px ${fonts.body}`,
      boxShadow: `0 16px 40px ${alpha(look.accent, 0.45)}`, border: '4px solid #fff'}}>
      <TalkIcon name="Sparkles" size={40} color="#fff" />{text}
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
  // 'highlight' and 'box' sit on a dark box (readable on any background, also for Bengali); 'outline' has no box.
  const outline = style.captions.style === 'outline';
  const box = !outline;
  const chip = style.captions.style === 'highlight';
  return (
    <div data-box="captions" style={{position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center',
      ...(style.captions.position === 'top' ? {top: 120} : {bottom: 58})}}>
      <div style={{maxWidth: 1500, textAlign: 'center', font: `900 ${size}px ${fonts.body}`, lineHeight: 1.3, padding: box ? '12px 28px' : 0,
        borderRadius: 18, background: box ? 'rgba(10, 12, 24, 0.82)' : undefined}}>
        {line.words.map((w, i) => {
          const now = frame >= w.start && frame < (line.words[i + 1]?.start ?? w.end + 6);
          return (
            <span key={i}>
              <span style={{color: '#FFFFFF', borderRadius: 10, padding: '0 8px', margin: '0 -8px',
                background: chip && now ? look.accent : 'transparent',
                WebkitTextStroke: outline ? `${Math.round(size / 12)}px #0A0C18` : undefined, paintOrder: 'stroke fill',
                textShadow: outline ? '0 4px 14px rgba(0,0,0,0.35)' : undefined}}>{w.text}</span>{' '}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/** Background music that dips while the speaker talks. */
const Music = ({project, timings}: {project: Project; timings: Timings}) => {
  const track = project.music.track;
  const total = totalFrames(project, timings);
  const speaking = useMemo(() => {
    const on = new Uint8Array(total + 1);
    const starts = sceneStarts(project, timings);
    for (const s of project.scenes) for (const w of timings[s.id]?.words ?? []) {
      for (let f = Math.max(0, starts[s.id] + w.start - 6); f <= Math.min(total, starts[s.id] + w.end + 6); f++) on[f] = 1;
    }
    return on;
  }, [project, timings, total]);
  if (!track) return null;
  return (
    <Audio src={staticFile(track)} loop volume={(at) => {
      const f = Math.round(at);
      let sum = 0;
      for (let k = -8; k <= 8; k++) sum += speaking[Math.max(0, Math.min(total, f + k))];
      const duck = 1 - 0.65 * (sum / 17);
      return Math.max(0, project.music.volume * duck * Math.min(1, f / 30, (total - f) / 60));
    }} />
  );
};

const Sounds = ({steps, appear, layoutChange}: {steps: number[]; appear: number | null; layoutChange: boolean}) => (
  <>
    {layoutChange ? <Sequence from={0} layout="none"><Audio src={staticFile('sfx/whoosh.wav')} volume={0.12} /></Sequence> : null}
    {appear !== null ? <Sequence from={appear} layout="none"><Audio src={staticFile('sfx/pop.wav')} volume={0.1} /></Sequence> : null}
    {steps.map((s, i) => <Sequence key={i} from={s} layout="none"><Audio src={staticFile('sfx/pop.wav')} volume={0.1} /></Sequence>)}
  </>
);

const ProgressBar = ({total, look}: {total: number; look: Look}) => {
  const frame = useCurrentFrame();
  return (
    <div style={{position: 'absolute', left: 0, top: 0, height: 7, width: `${(100 * frame) / Math.max(1, total - 1)}%`, background: look.accent,
      boxShadow: `0 0 12px ${alpha(look.accent, 0.6)}`}} />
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
  const total = totalFrames(project, resolved);
  const starts = sceneStarts(project, resolved);
  return (
    <AbsoluteFill>
      <Backdrop look={look} style={style} starts={project.scenes.map((s) => starts[s.id])} />
      <Music project={project} timings={resolved} />
      <Series>
        {project.scenes.map((scene, index) => {
          const timing = resolved[scene.id];
          const prev = project.scenes[index - 1];
          const layout = layoutOf(scene);
          const props = normalizeProps(scene.template, scene.props);
          const steps = stepFrames(timing, templateById(scene.template).steps(props)).map((f) => Math.max(0, f - LEAD_IN));
          const info: SceneInfo = {id: scene.id, ...timing, manim: null};
          const value: SceneContextValue = {scene: info, data: null, spec: scene, project, props, steps};
          const showsGraphic = scene.template !== 'tv-none' && (layout !== 'full' || FITS_FULL.has(scene.template));
          const pops = style.keywordPops && !showsGraphic ? keywordPops(timing, project) : [];
          // The card goes on the side away from the face; the face is framed on the other third.
          const side: 'left' | 'right' = faceFor(project.source!.faces, scene.clip).x >= 0.45 ? 'left' : 'right';
          const cardSide = layout === 'full' && showsGraphic ? side : null;
          return (
            <Series.Sequence key={scene.id} durationInFrames={timing.durationInFrames} name={scene.chapter || `Beat ${index + 1}`}>
              <SceneContext.Provider value={value}>
                <Voice scene={scene} project={project} style={style} />
                {project.sfx ? <Sounds steps={showsGraphic ? steps : []} appear={showsGraphic ? 4 : null}
                  layoutChange={Boolean(prev) && layoutOf(prev) !== layout} /> : null}
                <Speaker scene={scene} project={project} prev={prev} timing={timing} look={look} style={style} cardSide={cardSide} />
                <Graphic scene={scene} prev={prev} timing={timing} look={look} style={style} side={side} />
                {pops.map((p, i) => <KeywordPop key={i} text={p.text} at={p.at} side={i} look={look} />)}
                <Captions timing={timing} look={look} style={style} />
              </SceneContext.Provider>
            </Series.Sequence>
          );
        })}
      </Series>
      {style.progressBar ? <ProgressBar total={total} look={look} /> : null}
      {style.tag ? <Tag text={style.tag} look={look} /> : null}
      {style.logo ? <Logo src={style.logo} corner={style.logoCorner} /> : null}
      <EndFade />
    </AbsoluteFill>
  );
};
