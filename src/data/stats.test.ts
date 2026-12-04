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
