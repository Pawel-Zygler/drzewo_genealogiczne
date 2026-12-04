import { distanceKm, hasPoint, project, type RouteStep, type XY } from './places';

// The animated trip across the map: a dot travels from place to place while the
// "camera" keeps the current stretch of road in view, then pulls back to show it all.

/** What the map shows: centre and width/height in map units (degrees of longitude). */
export type Box = { cx: number; cy: number; w: number; h: number };

export type Point = XY & { step: RouteStep; index: number };

type Phase = { from: number; to: number; kind: 'intro' | 'travel' | 'rest' | 'outro'; leg: number };

export type Journey = {
  points: Point[];
  overview: Box;
  phases: Phase[];
  /** Seconds. */
  duration: number;
};

const MIN_SPAN = 0.9; // never zoom in closer than about 60 km across

export function boxAround(pts: XY[], pad = 0.3, min = MIN_SPAN): Box {
  const xs = pts.map(p => p.x);
  const ys = pts.map(p => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  return {
    cx: (Math.max(...xs) + Math.min(...xs)) / 2,
    cy: (Math.max(...ys) + Math.min(...ys)) / 2,
    w: Math.max(min, w * (1 + 2 * pad)),
    h: Math.max(min, h * (1 + 2 * pad)),
  };
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Every edge moves evenly, so a point inside both pictures (the dot) stays inside on the way. */
export const mixBox = (a: Box, b: Box, t: number): Box => ({
  cx: mix(a.cx, b.cx, t),
  cy: mix(a.cy, b.cy, t),
  w: mix(a.w, b.w, t),
  h: mix(a.h, b.h, t),
});

/** Longer roads take longer, but a flight abroad does not take forever. */
export const legSeconds = (km: number) => Math.min(3.4, 1.3 + Math.sqrt(km) / 12);

export function buildJourney(steps: RouteStep[]): Journey {
  const points: Point[] = steps
    .filter(s => hasPoint(s.place))
    .map((step, index) => ({ ...project(step.place.lon!, step.place.lat!), step, index }));
  const overview = points.length ? boxAround(points, 0.16, 1.4) : { cx: 19.4, cy: project(19.4, 52).y, w: 11, h: 11 };
  const phases: Phase[] = [];
  let t = 0;
  const add = (kind: Phase['kind'], leg: number, seconds: number) => {
    phases.push({ from: t, to: t + seconds, kind, leg });
    t += seconds;
  };
  if (points.length > 1) {
    add('intro', 0, 1.0);
    for (let i = 0; i < points.length - 1; i++) {
      add('travel', i, legSeconds(distanceKm(points[i].step.place, points[i + 1].step.place)));
      if (i === points.length - 2) add('outro', i, 1.8);
      // A longer pause when the picture has to widen or narrow a lot (leaving or entering Poland).
      else add('rest', i, sameBox(legBox({ points }, i), legBox({ points }, i + 1)) ? 0.7 : 1.7);
    }
  }
  return { points, overview, phases, duration: t };
}

export type Moment = {
  /** Where the dot is. */
  at: XY;
  box: Box;
  /** Index of the last place reached. */
  reached: number;
  /** Index of the place being travelled to, or null when standing still. */
  heading: number | null;
  done: boolean;
};

/** The whole of Poland, with a little air around it. */
export const POLAND: Box = (() => {
  const nw = project(13.6, 55.05);
  const se = project(24.65, 48.8);
  return { cx: (nw.x + se.x) / 2, cy: (nw.y + se.y) / 2, w: se.x - nw.x, h: se.y - nw.y };
})();

const inside = (p: XY, b: Box) => Math.abs(p.x - b.cx) <= b.w / 2 && Math.abs(p.y - b.cy) <= b.h / 2;

/**
 * What the camera shows on one stretch of road: the whole of Poland while the road stays in
 * Poland, and a wider picture (as much of Europe as it takes) once it leads abroad.
 */
const sameBox = (a: Box, b: Box) => a.cx === b.cx && a.cy === b.cy && a.w === b.w && a.h === b.h;

export function legBox(j: Pick<Journey, 'points'>, leg: number): Box {
  const a = j.points[leg];
  const b = j.points[leg + 1];
  if (inside(a, POLAND) && inside(b, POLAND)) return POLAND;
  return boxAround([a, b], 0.35);
}

/** The state of the trip `t` seconds after the start. */
export function momentAt(j: Journey, t: number): Moment {
  const pts = j.points;
  if (!pts.length) return { at: { x: j.overview.cx, y: j.overview.cy }, box: j.overview, reached: -1, heading: null, done: true };
  const last = pts.length - 1;
  if (pts.length === 1 || t >= j.duration) return { at: pts[last], box: j.overview, reached: last, heading: null, done: true };
  const time = Math.max(0, t);
  const ph = j.phases.find(p => time < p.to) || j.phases[j.phases.length - 1];
  const k = ease((time - ph.from) / (ph.to - ph.from));
  const a = pts[ph.leg];
  const b = pts[ph.leg + 1];
  switch (ph.kind) {
    case 'intro':
      // The trip opens on the first stretch (Poland, for a road that starts there) and waits a moment.
      return { at: a, box: legBox(j, 0), reached: 0, heading: null, done: false };
    case 'travel':
      return { at: { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) }, box: legBox(j, ph.leg), reached: ph.leg, heading: ph.leg + 1, done: false };
    case 'rest':
      return { at: b, box: mixBox(legBox(j, ph.leg), legBox(j, ph.leg + 1), k), reached: ph.leg + 1, heading: null, done: false };
    default:
      return { at: b, box: mixBox(legBox(j, ph.leg), j.overview, k), reached: last, heading: null, done: false };
  }
}

/** When the dot stands at place `index` (start of the trip for the first one). */
export function timeOfArrival(j: Journey, index: number): number {
  if (index <= 0) return 0;
  const ph = j.phases.find(p => p.kind === 'travel' && p.leg === index - 1);
  return ph ? ph.to : j.duration;
}

/** Fit a box into a screen of `w` x `h` pixels: pixels per map unit and the offset of map (0,0). */
export function fit(box: Box, w: number, h: number) {
  const k = Math.min(w / box.w, h / box.h);
  return { k, dx: w / 2 - box.cx * k, dy: h / 2 - box.cy * k };
}

const KIND_LABEL = { born: 'urodzenie', stop: 'przystanek', now: 'obecnie' } as const;
export const kindLabel = (kind: RouteStep['kind'], deceased?: boolean) => (kind === 'now' && deceased ? 'ostatnie miejsce' : KIND_LABEL[kind]);
