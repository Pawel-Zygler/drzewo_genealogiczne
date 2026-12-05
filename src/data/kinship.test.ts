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

import { bloodPath, relationName } from './kinship';
import type { Person as P } from './treeOps';

describe('relationName', () => {
  const r = (id: string) => ({ id, type: 'blood' as const });
  const m = (id: string) => ({ id, type: 'married' as const });
  const mk = (ps: Partial<P>[]) => new Map(ps.map(p => [p.id!, { parents: [], children: [], spouses: [], siblings: [], label: p.id!, gender: 'male', ...p } as P]));
  // franek -> (bolek, marian); marian + zofia -> hania -> gosia -> tosia
  const byId = mk([
    { id: 'franek', children: [r('bolek'), r('marian')] },
    { id: 'bolek', parents: [r('franek')], siblings: [r('marian')] },
    { id: 'marian', parents: [r('franek')], siblings: [r('bolek')], spouses: [m('zofia')], children: [r('hania')] },
    { id: 'zofia', gender: 'female' as any, spouses: [m('marian')], children: [r('hania')] },
    { id: 'hania', gender: 'female' as any, parents: [r('marian'), r('zofia')], children: [r('gosia')] },
    { id: 'gosia', gender: 'female' as any, parents: [r('hania')], children: [r('tosia')], spouses: [m('pawel')] },
    { id: 'pawel', spouses: [m('gosia')], children: [r('tosia')] },
    { id: 'tosia', gender: 'female' as any, parents: [r('gosia'), r('pawel')] },
  ]);
  const name = (a: string, b: string) => relationName(kinPath(byId, a, b), byId);
  it('names straight lines, siblings of ancestors and in-laws', () => {
    expect(name('tosia', 'zofia')).toBe('prababcia');
    expect(name('tosia', 'franek')).toBe('praprapradziadek'.slice(3)); // prapradziadek
    expect(name('zofia', 'tosia')).toBe('prawnuczka');
    expect(name('tosia', 'bolek')).toBe('brat pradziadka');
    expect(name('pawel', 'hania')).toBe('teściowa');
    expect(name('hania', 'pawel')).toBe('zięć');
  });
  it('blood path skips marriages', () => {
    expect(bloodPath(byId, 'pawel', 'zofia')).toBeNull();
    expect(bloodPath(byId, 'tosia', 'bolek')!.map(s => s.kind)).toEqual(['parent', 'parent', 'parent', 'sibling']);
  });
});

describe('relationName: cousins', () => {
  const r = (id: string) => ({ id, type: 'blood' as const });
  const mk = (ps: Partial<P>[]) => new Map(ps.map(p => [p.id!, { parents: [], children: [], spouses: [], siblings: [], label: p.id!, gender: 'male', ...p } as P]));
  // top -> a, b (siblings); a -> a1 -> a2 -> a3; b -> b1
  const byId = mk([
    { id: 'top', children: [r('a'), r('b')] },
    { id: 'a', parents: [r('top')], children: [r('a1')] },
    { id: 'b', parents: [r('top')], children: [r('b1')] },
    { id: 'a1', parents: [r('a')], children: [r('a2')] },
    { id: 'b1', parents: [r('b')], children: [r('b2')] },
    { id: 'b2', parents: [r('b1')] },
    { id: 'a2', parents: [r('a1')], children: [r('a3')] },
    { id: 'a3', parents: [r('a2')] },
  ]);
  it('says which side is higher', () => {
    expect(relationName(bloodPath(byId, 'a1', 'b1'), byId)).toBe('kuzyn');
    expect(relationName(bloodPath(byId, 'a3', 'b1'), byId)).toBe('kuzyn, 2 pokolenia wyżej');
    expect(relationName(bloodPath(byId, 'b1', 'a3'), byId)).toBe('kuzyn, 2 pokolenia niżej');
  });
});
