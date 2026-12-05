import { describe, expect, it } from 'vitest';
import { ageIn, axisRange, lifelines } from './lifelines';
import type { Person } from './treeOps';

const p = (x: Partial<Person> & { id: string }) => ({ parents: [], children: [], spouses: [], siblings: [], label: x.id, ...x }) as Person;

describe('Oś życia', () => {
  const nodes = [
    p({ id: 'marian', born: '1928' }),
    p({ id: 'bolek', born: '1925', died: '1944', deceased: true }),
    p({ id: 'anka', role: 'ur. 1916, III żona Franka' }),
    p({ id: 'hania', born: '1960', deceased: true }),
    p({ id: 'tosia', born: '2024-07-10' }),
    p({ id: 'testowa' }),
  ];
  const { lines, undated } = lifelines(nodes, 2026);

  it('reads dates, years in the description and leaves out people without a year', () => {
    expect(lines.map(l => l.person.id)).toEqual(['anka', 'bolek', 'marian', 'hania', 'tosia']);
    expect(lines[0]).toMatchObject({ from: 1916, fromGuess: true });
    expect(lines.find(l => l.person.id === 'bolek')).toMatchObject({ to: 1944, openEnd: false });
    expect(lines.find(l => l.person.id === 'hania')).toMatchObject({ openEnd: true });
    expect(lines.find(l => l.person.id === 'tosia')).toMatchObject({ from: 2024, to: 2026 });
    expect(undated.map(u => u.id)).toEqual(['testowa']);
  });

  it('says how old someone was in a given year', () => {
    const marian = lines.find(l => l.person.id === 'marian')!;
    expect(ageIn(marian, 1944)).toBe(16);
    expect(ageIn(lines.find(l => l.person.id === 'tosia')!, 1944)).toBeNull();
    expect(axisRange(lines, 2026)).toEqual([1910, 2028]);
  });
});
