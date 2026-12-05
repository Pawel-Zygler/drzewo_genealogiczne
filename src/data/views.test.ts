import { describe, expect, it } from 'vitest';
import { seed } from './store';
import { founders, layoutDescendants } from './descendants';
import { defaultPedigreeRoot, pedigreeRows, pedigreeSlots } from './pedigree';

describe('descendant chart (version 2)', () => {
  const nodes = seed();

  it('shows every person exactly once across all families', () => {
    const ids = layoutDescendants(nodes, 'all').nodes.map(n => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids)).toEqual(new Set(nodes.map(n => n.id)));
  });

  it('starts with the biggest founding family', () => {
    expect(founders(nodes)[0].id).toBe('walenty');
  });

  it('draws one heart per couple', () => {
    const l = layoutDescendants(nodes, 'franciszek');
    expect(l.hearts.length).toBeGreaterThanOrEqual(3); // three wives
  });
});

describe('pedigree chart (version 3)', () => {
  const nodes = seed();

  it('numbers father as 2n and mother as 2n+1', () => {
    const s = pedigreeSlots(nodes, 'tosia', 4);
    expect(s[1]).toBe('tosia');
    expect(s[2]).toBe('pawel');
    expect(s[3]).toBe('gosia');
    expect(s[6]).toBe('jacek');
    expect(s[7]).toBe('hania');
  });

  it('defaults to a child of "Ty" when Ty has no parents entered', () => {
    expect(['tosia', 'janek']).toContain(defaultPedigreeRoot(nodes));
  });

  it('defaults to "Ty" once Ty has parents', () => {
    const withParents = nodes.map(n =>
      n.id === 'pawel' ? { ...n, parents: [{ id: 'jacek', type: 'blood' as const }] } : n,
    );
    expect(defaultPedigreeRoot(withParents)).toBe('pawel');
  });

  it('collapses unknown branches into single placeholder rows', () => {
    const s = pedigreeSlots(nodes, 'tosia', 3);
    const { rows, count } = pedigreeRows(s, 3);
    expect(count).toBe(4); // 4, 5 (unknown parents of Paweł), 6, 7
    expect(rows.get(1)).toBe((rows.get(2)! + rows.get(3)!) / 2);
  });
});

describe('layoutDescendants: a child of someone who married in', () => {
  const b = (...ids: string[]) => ids.map(id => ({ id, type: 'blood' as const }));
  const m = (...ids: string[]) => ids.map(id => ({ id, type: 'married' as const }));
  const base = { branch: 'other', parents: [], children: [], spouses: [], siblings: [] };
  const people = [
    { ...base, id: 'st', label: 'Stefan', gender: 'male', spouses: m('sa'), children: b('anna') },
    { ...base, id: 'sa', label: 'Stefania', gender: 'female', spouses: m('st'), children: b('anna') },
    { ...base, id: 'anna', label: 'Anna', gender: 'female', parents: b('st', 'sa'), spouses: m('jan') },
    { ...base, id: 'jan', label: 'Jan', gender: 'male', spouses: m('anna'), children: b('test') },
    { ...base, id: 'test', label: 'Test', gender: 'female', parents: b('jan') },
  ] as unknown as Parameters<typeof layoutDescendants>[0];

  it('is drawn in the family chart, one row below that parent, with a line', () => {
    const out = layoutDescendants(people, 'all');
    expect(out.titles.map(t => t.text)).not.toContain('Pozostali');
    const jan = out.nodes.find(n => n.id === 'jan')!;
    const test = out.nodes.find(n => n.id === 'test')!;
    expect(out.nodes.filter(n => n.id === 'test')).toHaveLength(1);
    expect(test.y).toBeGreaterThan(jan.y);
    expect(out.lines.some(d => d.startsWith(`M ${jan.x} `))).toBe(true);
  });
});
