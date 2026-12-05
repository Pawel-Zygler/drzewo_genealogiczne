import { describe, expect, it } from 'vitest';
import { seed } from './store';
import { joinPl, plural, treeStats } from './stats';

describe('header statistics', () => {
  const s = treeStats(seed());

  it('counts people, generations and children', () => {
    expect(s.people).toBe(seed().length);
    expect(s.generations).toBeGreaterThanOrEqual(5);
    expect(s.children).toBeGreaterThan(0);
    expect(s.families).toBeGreaterThan(0);
    expect(s.families).toBeLessThanOrEqual(s.children);
  });

  it('names the family lines once each', () => {
    expect(s.families_named[0]).toBe('Zyglerów');
    expect(new Set(s.families_named).size).toBe(s.families_named.length);
  });

  it('names the oldest ancestors at the top of the longest line', () => {
    expect(s.ancestors.map(p => p.id)).toContain('walenty');
  });

  it('finds the oldest recorded birth year', () => {
    if (s.oldest && s.youngest) expect(s.oldest.year).toBeLessThanOrEqual(s.youngest.year);
  });

  it('handles an empty tree', () => {
    expect(treeStats([])).toMatchObject({ people: 0, generations: 0, children: 0 });
  });

  it('writes Polish lists and plurals', () => {
    expect(joinPl(['A', 'B', 'C'])).toBe('A, B i C');
    expect([1, 2, 5, 12, 22].map(n => plural(n, 'osoba', 'osoby', 'osób'))).toEqual(['osoba', 'osoby', 'osób', 'osób', 'osoby']);
  });
});

describe('chronicle reach in the header', () => {
  it('names the oldest year and the generations, from the data', async () => {
    const { chronicleReach } = await import('./stats');
    const s = treeStats(seed());
    const r = chronicleReach(s)!;
    expect(r.text).toContain(`${s.generations} pokole`);
    if (s.oldest) expect(r.text).toContain(`od ${s.oldest.year} r.`);
    expect(r.title).toContain('Najstarsi przodkowie');
  });

  it('uses Polish plurals and stays quiet for an empty tree', async () => {
    const { chronicleReach } = await import('./stats');
    expect(chronicleReach(treeStats([]))).toBeNull();
    const base = treeStats(seed());
    expect(chronicleReach({ ...base, generations: 3 })!.text).toContain('3 pokolenia');
    expect(chronicleReach({ ...base, generations: 10 })!.text).toContain('10 pokoleń');
    expect(chronicleReach({ ...base, oldest: undefined })!.text).toMatch(/^Kronika: /);
  });
});
