// The "st-shot" scene: characters in a set, framed by a camera shot and move, with mood, weather, light and overlays.
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {useProps, useScene, useSteps} from '../kit/scene';
import type {CastMember, PuppetLook} from '../project/types.ts';
import {fixLook, PRESETS, storyOf} from './options.ts';
import {Puppet, type Action, type Expression} from './Puppet';
import {FlatSet, OUTDOOR, type Time} from './sets';
import {Dust, Fog, Light, Rain, TimeTint, gradeFilter, Lightning} from './fx';
import {frameShot, heightOf, moveView, placePeople, viewTransform, type Person} from './stage.ts';
import {Bubble, Stamp, TapeLabel} from './ui';
import {World3D, projector, cameraFor} from './world3d';

export type ShotProps = {
  set: string; time: Time; weather: string; grade: string; light: string; shot: string; angle: string; move: string; focus: string;
  people: {who: string; x: number; expression: Expression; action: Action; facing: 'front' | 'left' | 'right'}[];
  bubble: string; bubbleBy: string; label: string; stamp: string; keywords: string[]; sound: string;
};

/** The cast member for an id, or a stand-in so a scene never breaks. */
export const castFor = (cast: CastMember[] | undefined, id: string, index: number): CastMember => {
  const found = cast?.find((c) => c.id === id);
  if (found) return {...found, look: fixLook(found.look)};
  if (cast?.length && !id) return {...cast[index % cast.length], look: fixLook(cast[index % cast.length].look)};
  const preset = PRESETS[(index * 5 + 6) % PRESETS.length];
  return {id: id || `extra${index}`, name: id || '', role: '', voice: '', look: preset.look};
};

/** A woven cane stool (mora) under a sitting character. */
const Mora = ({x}: {x: number}) => (
  <g transform={`translate(${x} 0)`}>
    <path d="M-92,-6 L-74,-110 L74,-110 L92,-6 Z" fill="#C79A55" stroke="#6E4E24" strokeWidth={3} />
    <path d="M-86,-60 Q0,-40 86,-60 M-80,-90 Q0,-72 80,-90" stroke="#8E6A30" strokeWidth={3} fill="none" />
    <ellipse cx={0} cy={-112} rx={84} ry={14} fill="#B8873E" stroke="#6E4E24" strokeWidth={3} />
  </g>
);

/** Beds in each set (left edge, width, mattress top), matching sets.tsx. Lying characters go onto them in order. */
type BedSpot = {left: number; width: number; top: number; z?: number};
const BEDS: Record<string, BedSpot[]> = {
  room: [{left: -1400, width: 620, top: -236}],
  hospital: [{left: -1250, width: 760, top: -260}],
  dorm: [{left: -1500, width: 620, top: -200}, {left: 700, width: 620, top: -200}],
};
/** The same beds in the 3D marker world (world3d.tsx), in world units with their depth in metres. */
const BEDS_3D: Record<string, BedSpot[]> = {
  room: [{left: -1484, width: 765, top: -245, z: -3}],
  hospital: [{left: -1285, width: 734, top: -214, z: -2.8}],
  dorm: [{left: -1377, width: 673, top: -222, z: -3.3}, {left: 704, width: 673, top: -222, z: -3.3}],
};

export type Placed = {member: CastMember; look: PuppetLook; x: number; finalX: number; height: number; expression: Expression; action: Action;
  facing: number; walking: number | null; sitting: boolean; lying: boolean; y: number; z: number; index: number};

/** Where everyone is at this frame: walking moves x, lying lifts onto a bed. */
export const placeCast = (p: ShotProps, cast: CastMember[] | undefined, frame: number, duration: number, vertical: boolean, viewW: number, set: string, marker = false): Placed[] => {
  const rows = p.people.length ? p.people : [];
  const xs = placePeople(rows.map((r) => r.x), vertical);
  return rows.map((row, i) => {
    const member = castFor(cast, row.who, i);
    const look = member.look;
    const target = xs[i];
    const off = viewW / 2 + 320;
    let x = target;
    let walking: number | null = null;
    let facing = row.facing === 'left' ? -1 : row.facing === 'right' ? 1 : 0;
    const a = row.action;
    if (a === 'walk-in') {
      const from = target <= 0 ? target - off : target + off;
      const k = Math.min(1, frame / 45);
      x = from + (target - from) * (1 - (1 - k) * (1 - k));
      if (k < 1) {
        walking = frame;
        facing = target > from ? 1 : -1;
      }
    } else if (a === 'walk-out') {
      const start = Math.round(duration * 0.35);
      const to = target <= 0 ? target - off : target + off;
      const k = Math.max(0, Math.min(1, (frame - start) / 50));
      x = target + (to - target) * k * k;
      if (k > 0 && k < 1) {
        walking = frame;
        facing = to > target ? 1 : -1;
      }
    } else if (a === 'walk' || a === 'run') {
      const dir = row.facing === 'left' ? -1 : 1;
      const span = a === 'run' ? 900 : 420;
      x = target + dir * (-span / 2 + (span * frame) / Math.max(1, duration));
      walking = frame;
      facing = dir;
    }
    const lying = a === 'lie';
    const height = heightOf(look.body);
    let y = 0;
    let z = 0;
    let finalX = target;
    if (lying) {
      // The body lies centred on x, head to the left; put the head on the pillow of a free bed.
      const nth = rows.slice(0, i).filter((r) => r.action === 'lie').length;
      const bed = (marker ? BEDS_3D : BEDS)[set]?.[nth];
      if (bed) {
        x = finalX = bed.left + 90 + 260 * (height / 520);
        y = bed.top;
        z = bed.z ?? 0;
      } else y = -40;
    }
    return {member, look, x, finalX, height, expression: row.expression, action: a, facing, walking,
      sitting: a === 'sit', lying, y, z, index: i};
  });
};

export const StoryShot = () => {
  const p = useProps<ShotProps>();
  const {scene, spec, project} = useScene();
  const steps = useSteps();
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const story = storyOf(project ?? {});
  const vertical = height > width;
  const aspect = width / height;
  const marker = story.look === 'marker';
  // In vertical close shots the face fills the middle, so stamps go up by the hair.
  const tight = p.shot === 'close' || p.shot === 'extreme';
  const bubbleAt = p.bubble ? steps[0] ?? 12 : null;
  const stampAt = p.stamp ? steps[p.bubble ? 1 : 0] ?? 30 : null;
  // Who moves their lips: the scene's speaker, or the bubble's owner while it shows.
  const talker = spec?.speaker || (p.bubble && bubbleAt !== null && frame >= bubbleAt ? p.bubbleBy : '');
  const mouth = scene.mouth[frame] ?? 0;

  const baseFor = (people: Placed[]) => {
    const asPeople: Person[] = people.map((q) => ({who: q.member.id, x: q.finalX, height: q.height, sitting: q.sitting, lying: q.lying, y: q.y}));
    const focusId = p.focus || talker || people[0]?.member.id;
    const focus = asPeople.find((q) => q.who === focusId) ?? asPeople[0];
    return frameShot(p.shot, asPeople, focus, aspect);
  };
  const first = placeCast(p, project?.cast, 0, scene.durationInFrames, vertical, 1600, p.set, marker);
  const base = baseFor(first);
  const view = moveView(base, p.move, frame / Math.max(1, scene.durationInFrames - 1), frame, aspect, p.move === 'punch' ? steps[0] ?? null : null);
  const people = placeCast(p, project?.cast, frame, scene.durationInFrames, vertical, view.viewH * aspect, p.set, marker);
  const {s, transform} = viewTransform(view, width, height);
  const talkerX = people.find((q) => q.member.id === talker)?.x;

  const drawPerson = (q: Placed, toScreen?: (x: number, y: number, z: number) => {x: number; y: number; scale: number}) => {
    const talk = q.member.id === talker ? mouth : 0;
    // Characters glance toward whoever is talking.
    const facing = q.facing !== 0 || talkerX === undefined || q.member.id === talker ? q.facing : Math.sign(talkerX - q.x) * 0.6;
    const puppet = (
      <Puppet look={q.look} style={marker ? 'marker' : 'flat'} expression={q.expression} action={q.action} talk={talk} facing={facing}
        frame={frame} seed={q.index + 1} walking={q.walking} id={`${scene.id}-${q.index}`} />
    );
    const scale = q.height / 520;
    if (toScreen) {
      const at = toScreen(q.x / 306, -q.y / 306, q.z);
      return <g key={q.index} transform={`translate(${at.x} ${at.y}) scale(${at.scale * scale})`}>{q.sitting ? <Mora x={0} /> : null}{puppet}</g>;
    }
    return (
      <g key={q.index} transform={`translate(${q.x} ${q.y}) scale(${scale})`}>
        {q.sitting ? <Mora x={0} /> : null}
        {puppet}
      </g>
    );
  };

  // Screen position of the bubble owner's head, for the bubble's tail.
  const owner = people.find((q) => q.member.id === (p.bubbleBy || talker)) ?? people[0];
  let tail = {x: width / 2, y: height * 0.35};
  let project3d: ReturnType<typeof projector> | null = null;
  if (marker) {
    const cam = cameraFor(view, p.angle, p.move, frame / Math.max(1, scene.durationInFrames - 1), aspect);
    project3d = projector(cam, width, height);
    if (owner) {
      const head = owner.lying
        ? project3d((owner.x - owner.height * 0.45) / 306, (-owner.y + 70) / 306, owner.z)
        : project3d(owner.x / 306, (-owner.y + owner.height * (owner.sitting ? 0.7 : 0.94)) / 306, owner.z);
      tail = {x: head.x, y: head.y};
    }
  } else if (owner) {
    const headY = owner.lying ? owner.y - 70 : owner.y - owner.height * (owner.sitting ? 0.72 : 0.94);
    const headX = owner.lying ? owner.x - owner.height * 0.45 : owner.x;
    tail = {x: (headX - view.cx) * s + width / 2, y: (headY - view.cy) * s + height / 2};
  }

  const night = p.time === 'night';
  const lit = ['lamp', 'candle', 'tv', 'fire'].includes(p.light);
  const outdoor = OUTDOOR.has(p.set);
  return (
    <AbsoluteFill style={{background: '#111'}}>
      <AbsoluteFill style={{filter: gradeFilter(p.grade, frame)}}>
        {marker && project3d ? (
          <>
            <World3D set={p.set} time={p.time} view={view} angle={p.angle} move={p.move} progress={frame / Math.max(1, scene.durationInFrames - 1)} />
            <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
              {[...people].sort((a, b) => a.y - b.y).map((q) => drawPerson(q, project3d!))}
            </svg>
          </>
        ) : (
          <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
            <g transform={transform}>
              <FlatSet set={p.set} time={p.time} frame={frame} />
              {people.map((q) => drawPerson(q))}
            </g>
          </svg>
        )}
        <TimeTint time={p.time} grade={p.grade} lit={lit || marker} set={p.set} />
        {p.weather === 'rain' && (outdoor || true) ? <Rain frame={frame} /> : null}
        {p.weather === 'storm' ? <><Rain frame={frame} heavy /><Lightning frame={frame} /></> : null}
        {p.weather === 'fog' ? <Fog frame={frame} /> : null}
        {p.weather === 'dust' ? <Dust frame={frame} /> : null}
        {p.light !== 'none' ? <Light kind={p.light} frame={frame} /> : null}
        {night && !lit && p.light === 'none' && p.set !== 'hills' ? <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, transparent 40%, rgba(0,0,10,0.55) 100%)'}} /> : null}
      </AbsoluteFill>
      <TapeLabel text={p.label} />
      {p.bubble && bubbleAt !== null ? (
        <Bubble text={p.bubble} name={castFor(project?.cast, p.bubbleBy, 0).name} at={bubbleAt} tailX={tail.x} tailY={tail.y} keywords={p.keywords} accent={story.accent} />
      ) : null}
      {p.stamp && stampAt !== null ? <Stamp text={p.stamp} at={stampAt} y={vertical ? (tight ? 0.12 : 0.6) : 0.2} x={vertical ? (tight ? 0.6 : 0.5) : 0.76} /> : null}
    </AbsoluteFill>
  );
};
