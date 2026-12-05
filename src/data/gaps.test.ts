import { describe, expect, it } from 'vitest';
import { findGaps } from './gaps';
import type { Person } from './treeOps';

type P = Partial<Person> & { id: string };
const r = (id: string) => ({ id, type: 'blood' as const });
const m = (id: string) => ({ id, type: 'married' as const });
const tree = (ps: P[]): Person[] =>
  ps.map(p => ({ parents: [], children: [], spouses: [], siblings: [], label: p.id, gender: 'male', ...p }) as Person);

describe('Do uzupełnienia', () => {
  it('suggests the spouse of a lone parent as the other parent, and the fix links them', () => {
    const ns = tree([
      { id: 'zofia', gender: 'female' as any, label: 'Zofia', spouses: [m('marian')], children: [r('hania'), r('tomek')] },
      { id: 'marian', label: 'Marian', spouses: [m('zofia')] },
      { id: 'hania', gender: 'female' as any, label: 'Hanna', parents: [r('zofia')], siblings: [r('tomek')] },
      { id: 'tomek', label: 'Tomek', parents: [r('zofia')], siblings: [r('hania')] },
      { id: 'pawel', label: 'Paweł', parents: [r('marian')] },
    ]);
    const g = findGaps(ns).find(x => x.key === 'co:zofia+marian')!;
    expect(g.text).toBe('Hanna i Tomek mają wpisaną tylko matkę: Zofia. Czy jej mąż, Marian, to też ich ojciec?');
    const after = g.fix!(ns);
    expect(after.find(n => n.id === 'hania')!.parents.map(p => p.id).sort()).toEqual(['marian', 'zofia']);
    expect(after.find(n => n.id === 'marian')!.children.map(c => c.id).sort()).toEqual(['hania', 'tomek']);
    expect(findGaps(after).some(x => x.key === 'co:zofia+marian')).toBe(false);
  });

  it('moves † from the name to the deceased box', () => {
    const ns = tree([{ id: 'pawel', label: 'Paweł' }, { id: 't', label: 'Teresa †', firstName: 'Teresa †', spouses: [m('pawel')] }]);
    ns[0].spouses = [m('t')];
    const g = findGaps(ns).find(x => x.key === 'dagger')!;
    const t = g.fix!(ns).find(n => n.id === 't')!;
    expect(t.label).toBe('Teresa');
    expect(t.firstName).toBe('Teresa');
    expect(t.deceased).toBe(true);
  });

  it('moves "z d." into the maiden name and "ur. 1916" into the birth date', () => {
    const ns = tree([
      { id: 'pawel', label: 'Paweł', spouses: [m('k')] },
      { id: 'k', gender: 'female' as any, label: 'Krystyna z d. Dembińska', role: 'ur. 1916, III żona', spouses: [m('pawel')] },
    ]);
    const gaps = findGaps(ns);
    let after = gaps.find(x => x.key === 'maiden:k')!.fix!(ns);
    after = gaps.find(x => x.key === 'born:k')!.fix!(after);
    const k = after.find(n => n.id === 'k')!;
    expect(k.label).toBe('Krystyna');
    expect(k.maidenName).toBe('Dembińska');
    expect(k.born).toBe('1916');
    expect(k.role).toBe('III żona');
  });

  it('flags Ty without parents, notes instead of names, twins in name and lone test entries', () => {
    const ns = tree([
      { id: 'pawel', label: 'Paweł', children: [r('a')] },
      { id: 'a', label: 'Marzena', parents: [r('pawel')] },
      { id: 'b', label: 'Marzena', siblings: [r('c')] },
      { id: 'c', label: 'anka czy cos', siblings: [r('b')] },
      { id: 'testowa', label: 'Testowa' },
    ]);
    const keys = findGaps(ns).map(g => g.key);
    expect(keys).toEqual(expect.arrayContaining(['me:pawel', 'placeholder:c', 'same:Marzena', 'alone:testowa']));
    expect(findGaps(ns).find(g => g.key === 'alone:testowa')!.fix).toBeUndefined();
  });
});
