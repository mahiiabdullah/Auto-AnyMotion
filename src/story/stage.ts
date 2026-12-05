// Story stage math: world units, where characters stand, and what each camera shot shows. Pure.
import type {PuppetLook} from '../project/types.ts';

/**
 * World units: the floor line is y = 0, up is negative (SVG style). An adult is 520 units tall.
 * Sets are drawn from x = -1700 to 1700 and y = -1600 to 1100, so every crop stays filled.
 */
export const ADULT = 520;
export const SET_HALF = 1700;

export const heightOf = (body: PuppetLook['body']) =>
  ({man: 1, woman: 0.95, oldman: 0.96, oldwoman: 0.9, boy: 0.7, girl: 0.68}[body] * ADULT);

export type View = {cx: number; cy: number; viewH: number};

export type Person = {who: string; x: number; height: number; sitting?: boolean; lying?: boolean; y?: number};

/** Spread characters across the set when the scene leaves their places at 0. Returns world x for each. */
export const placePeople = (xs: number[], vertical: boolean) => {
  const n = xs.length;
  const gap = vertical ? 300 : 430;
  const auto = xs.every((x) => !x);
  return xs.map((x, i) => (auto ? (i - (n - 1) / 2) * gap : Math.max(-1, Math.min(1, x)) * (vertical ? 400 : 760)));
};

/**
 * The view a shot asks for. `aspect` = width / height of the video.
 * wide: everyone, feet included; medium: waist up; close: head and shoulders; extreme: the eyes.
 */
export const frameShot = (shot: string, people: Person[], focus: Person | undefined, aspect: number): View => {
  const vertical = aspect < 1;
  const tallest = Math.max(ADULT * 0.7, ...people.map((p) => (p.lying ? 160 : p.sitting ? p.height * 0.75 : p.height)));
  if (shot === 'wide' || !focus) {
    // A lying body is long: count from head to feet.
    const los = people.length ? people.map((p) => p.x - (p.lying ? p.height * 0.55 : 0)) : [0];
    const his = people.length ? people.map((p) => p.x + (p.lying ? p.height * 0.55 : 0)) : [0];
    const spread = Math.max(...his) - Math.min(...los) + 380;
    const mid = (Math.max(...his) + Math.min(...los)) / 2;
    // Room for the people, never tighter than a comfortable full-body framing.
    const needW = Math.max(spread * 1.1, vertical ? 700 : 1500);
    const needH = tallest * (vertical ? 1.75 : 1.65);
    const viewH = Math.max(needH, needW / aspect);
    // Floor line at 82% of the frame height (vertical: 76%, leaving room for captions below the feet).
    const floorAt = vertical ? 0.74 : 0.84;
    return {cx: mid, cy: -viewH * (floorAt - 0.5), viewH};
  }
  // Lying: the head rests on the left end of the body, just above the bed (or floor).
  const headCenter = focus.lying ? (focus.y ?? -40) - 80 : -(focus.sitting ? focus.height * 0.75 : focus.height) + focus.height * 0.11;
  if (focus.lying) focus = {...focus, x: focus.x - focus.height * 0.42};
  if (shot === 'medium') {
    const viewH = vertical ? focus.height * 1.25 : focus.height * 0.92;
    // Two-shot: when everyone fits in a slightly wider medium frame, keep them all in.
    const upright = people.filter((p) => !p.lying);
    if (!vertical && upright.length > 1) {
      const xs = upright.map((p) => p.x);
      const spread = Math.max(...xs) - Math.min(...xs) + 300;
      if (spread <= viewH * aspect * 1.6) {
        const h = Math.max(viewH, spread / aspect);
        return {cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: headCenter + h * 0.3, viewH: h};
      }
    }
    return {cx: focus.x, cy: headCenter + viewH * (vertical ? 0.2 : 0.3), viewH};
  }
  if (shot === 'close') {
    const viewH = vertical ? focus.height * 0.78 : focus.height * 0.5;
    return {cx: focus.x, cy: headCenter + viewH * (vertical ? 0.12 : 0.16), viewH};
  }
  const viewH = vertical ? focus.height * 0.34 : focus.height * 0.22;
  return {cx: focus.x, cy: headCenter - focus.height * 0.015, viewH};
};

/** A tiny deterministic noise in [-1, 1]. */
export const noise = (seed: number) => {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

/** Smooth noise over time (frames), for hand-held drift and shakes. */
export const drift = (t: number, seed: number) => {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return noise(i + seed * 17.3) * (1 - u) + noise(i + 1 + seed * 17.3) * u;
};

/** The camera move applied over a scene: returns the view at progress p (0..1) and frame f. */
export const moveView = (base: View, move: string, p: number, frame: number, aspect: number, punchAt: number | null): View => {
  const e = p * p * (3 - 2 * p);
  let {cx, cy, viewH} = base;
  if (move === 'push') viewH *= 1 - 0.1 * e;
  if (move === 'pull') viewH *= 0.9 + 0.1 * e;
  if (move === 'pan-left' || move === 'pan-right') cx += (move === 'pan-left' ? 1 : -1) * (0.5 - e) * viewH * aspect * 0.12;
  if (move === 'orbit') cx += Math.sin(e * Math.PI - Math.PI / 2) * viewH * aspect * 0.05;
  if (move === 'punch' && punchAt !== null && frame >= punchAt) {
    const k = Math.min(1, (frame - punchAt) / 5);
    viewH *= 1 - 0.22 * (k * k * (3 - 2 * k));
  }
  if (move === 'shake') {
    const amp = viewH * 0.012;
    cx += drift(frame / 2.2, 1) * amp;
    cy += drift(frame / 2.2, 2) * amp;
  } else {
    // A breath of hand-held drift so no shot is perfectly frozen.
    cx += drift(frame / 40, 3) * viewH * 0.0035;
    cy += drift(frame / 40, 4) * viewH * 0.0035;
  }
  return {cx, cy, viewH};
};

/** SVG transform that maps the world view onto a W x H frame. */
export const viewTransform = (v: View, W: number, H: number) => {
  const s = H / v.viewH;
  return {s, transform: `translate(${W / 2 - v.cx * s} ${H / 2 - v.cy * s}) scale(${s})`};
};
