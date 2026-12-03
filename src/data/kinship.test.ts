import { describe, expect, it } from 'vitest';
import { seed } from './store';
import { familyOf, kinPath, kinWord, viewerId } from './kinship';

describe('kinship (version 4)', () => {
  const nodes = seed();
  const byId = new Map(nodes.map(n => [n.id, n]));

  it('starts from the person marked as "Ty"', () => {
    expect(viewerId(nodes)).toBe('pawel');
  });

  it('groups the relatives of one person', () => {
    const f = familyOf(byId.get('gosia')!, byId);
    expect(f.spouses.map(p => p.id)).toEqual(['pawel']);
    expect(f.siblings.map(p => p.id)).toContain('marcin');
    expect(f.children.map(p => p.id).sort()).toEqual(['janek', 'tosia']);
  });

  it('finds the chain of relations through a marriage', () => {
    const path = kinPath(byId, 'pawel', 'hania')!;
    expect(path.map(s => s.person.id)).toEqual(['gosia', 'hania']);
    expect(path.map(s => kinWord(s.kind, s.person.gender))).toEqual(['żona', 'matka']);
  });

  it('returns an empty chain for the same person', () => {
    expect(kinPath(byId, 'pawel', 'pawel')).toEqual([]);
  });
});
