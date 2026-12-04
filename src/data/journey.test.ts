import { describe, expect, it } from 'vitest';
import { POLAND, buildJourney, fit, legSeconds, momentAt, timeOfArrival } from './journey';
import { routeOf } from './places';
import { seed } from './store';

const pawel = () => routeOf(seed().find(n => n.id === 'pawel')!);

describe('the trip across the map', () => {
  const j = buildJourney(pawel());

  it('starts at the birth place and ends at the current home', () => {
    expect(j.points).toHaveLength(7);
    expect(momentAt(j, 0)).toMatchObject({ reached: 0, heading: null, done: false });
    const end = momentAt(j, j.duration);
    expect(end).toMatchObject({ reached: 6, heading: null, done: true });
    expect(end.at).toMatchObject({ x: j.points[6].x, y: j.points[6].y });
    expect(j.points[6].step.place.name).toBe('Opacz');
  });

  it('visits every place in order and never goes back in time', () => {
    const seen: number[] = [];
    for (let t = 0; t <= j.duration; t += 0.05) seen.push(momentAt(j, t).reached);
    expect([...new Set(seen)]).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('stands on a place at its arrival time', () => {
    for (let i = 1; i < j.points.length; i++) {
      const m = momentAt(j, timeOfArrival(j, i));
      expect(m.reached).toBe(i);
      expect(m.at.x).toBeCloseTo(j.points[i].x, 6);
    }
  });

  it('keeps the dot inside the picture all the way, also on the flight to London', () => {
    for (let t = 0; t <= j.duration; t += 0.05) {
      const m = momentAt(j, t);
      expect(Math.abs(m.at.x - m.box.cx)).toBeLessThanOrEqual(m.box.w / 2 + 1e-9);
      expect(Math.abs(m.at.y - m.box.cy)).toBeLessThanOrEqual(m.box.h / 2 + 1e-9);
    }
  });

  it('shows the whole road at the end, London included', () => {
    const { box } = momentAt(j, j.duration);
    const london = j.points[4];
    expect(london.step.place.name).toBe('Londyn');
    expect(Math.abs(london.x - box.cx)).toBeLessThan(box.w / 2);
  });

  it('opens on the whole of Poland and stays there while the road is in Poland', () => {
    expect(momentAt(j, 0).box).toEqual(POLAND);
    // Lipowiec → Szczytno → Olsztyn → Warszawa: all in Poland.
    for (let t = 0; t < timeOfArrival(j, 3); t += 0.05) expect(momentAt(j, t).box).toEqual(POLAND);
    for (const p of j.points.filter(p => p.step.place.name !== 'Londyn')) {
      expect(Math.abs(p.x - POLAND.cx)).toBeLessThan(POLAND.w / 2);
      expect(Math.abs(p.y - POLAND.cy)).toBeLessThan(POLAND.h / 2);
    }
  });

  it('widens smoothly to Europe for the trip to London and comes back to Poland after it', () => {
    const widths: number[] = [];
    for (let t = timeOfArrival(j, 3); t <= timeOfArrival(j, 4); t += 0.05) widths.push(momentAt(j, t).box.w);
    expect(Math.max(...widths)).toBeGreaterThan(POLAND.w * 2);
    // No jump: the picture grows a little at a time.
    for (let i = 1; i < widths.length; i++) expect(Math.abs(widths[i] - widths[i - 1])).toBeLessThan(POLAND.w * 0.2);
    // Warszawa → Opacz is in Poland again (before the final pull-back to the whole road).
    const lastLeg = timeOfArrival(j, 6) - 0.3;
    expect(momentAt(j, lastLeg).box).toEqual(POLAND);
  });

  it('takes a reasonable time', () => {
    expect(j.duration).toBeGreaterThan(8);
    expect(j.duration).toBeLessThan(30);
    expect(legSeconds(10)).toBeLessThan(legSeconds(1500));
    expect(legSeconds(20000)).toBeLessThanOrEqual(3.4);
  });
});

describe('edge cases', () => {
  it('one place: no trip, the dot simply stands there', () => {
    const j = buildJourney([{ kind: 'now', place: { name: 'Olsztyn', lat: 53.78, lon: 20.48 } }]);
    expect(j.duration).toBe(0);
    expect(momentAt(j, 0)).toMatchObject({ reached: 0, done: true });
  });

  it('no places on the map: shows Poland', () => {
    const j = buildJourney([{ kind: 'born', place: { name: 'Gdzieś' } }]);
    expect(j.points).toHaveLength(0);
    expect(momentAt(j, 5).done).toBe(true);
    expect(j.overview.cx).toBeGreaterThan(14);
    expect(j.overview.cx).toBeLessThan(24);
  });

  it('skips places without a point but keeps the order of the rest', () => {
    const j = buildJourney([
      { kind: 'born', place: { name: 'A', lat: 50, lon: 20 } },
      { kind: 'stop', place: { name: 'nieznane' } },
      { kind: 'now', place: { name: 'B', lat: 52, lon: 21 } },
    ]);
    expect(j.points.map(p => p.step.place.name)).toEqual(['A', 'B']);
  });

  it('fit() centres the box on the screen', () => {
    const f = fit({ cx: 10, cy: 5, w: 20, h: 10 }, 400, 400);
    expect(f.k).toBe(20);
    expect(10 * f.k + f.dx).toBe(200);
    expect(5 * f.k + f.dy).toBe(200);
  });
});
