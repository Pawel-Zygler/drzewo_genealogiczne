import { describe, expect, it } from 'vitest';
import { familySurname, searchRelatives } from './personSearch';
import type { Person } from './treeOps';

const r = (id: string) => ({ id, type: 'blood' }) as unknown as Person['parents'][number];
const P = (id: string, label: string, gender: 'male' | 'female', extra: Partial<Person> = {}) =>
  ({ id, label, gender, branch: 'other', parents: [], children: [], spouses: [], siblings: [], ...extra }) as unknown as Person;

// Older entries keep only a first name; the surname comes from the father.
const tree = (): Person[] => [
  P('franciszek', 'Franciszek Wiewióra', 'male', { children: [r('marian'), r('henryk')] }),
  P('marian', 'Marian', 'male', { parents: [r('franciszek')], siblings: [r('henryk')] }),
  P('henryk', 'Henryk (Heniek)', 'male', { parents: [r('franciszek'), r('zona')], siblings: [r('marian')] }),
  P('zona', 'Żona', 'female', { children: [r('henryk')] }),
  P('helena', 'Helena', 'female', { firstName: 'Helena', lastName: 'Wiewióra' } as Partial<Person>),
  P('anna', 'Anna Kowalska', 'female', { maidenName: 'Nowak' } as Partial<Person>),
];

describe('searchRelatives', () => {
  it('finds people saved with a bare first name by the surname of their father', () => {
    const nodes = tree();
    expect(familySurname(nodes[1], nodes)).toEqual({ surname: 'Wiewióra', inherited: true });
    const hits = searchRelatives(nodes, 'helena', 'child', 'Wiewióra');
    const marian = hits.find(h => h.person.id === 'marian')!;
    expect(marian.surnameHint).toBe('Wiewióra');
    expect(marian.blocked).toBeUndefined();
  });

  it('ignores Polish letters and matches first name plus surname', () => {
    const hits = searchRelatives(tree(), 'helena', 'child', 'marian wiewiora');
    expect(hits.map(h => h.person.id)).toEqual(['marian']);
  });

  it('uses the saved surname field and the maiden name', () => {
    expect(searchRelatives(tree(), 'anna', 'sibling', 'wiewiora').map(h => h.person.id)).toContain('helena');
    expect(searchRelatives(tree(), 'helena', 'sibling', 'nowak').map(h => h.person.id)).toEqual(['anna']);
  });

  it('shows people who cannot be linked last, with the reason, instead of hiding them', () => {
    const hits = searchRelatives(tree(), 'helena', 'child', 'wiewiora');
    expect(hits[hits.length - 1].person.id).toBe('henryk');
    expect(hits[hits.length - 1].blocked).toBe('To dziecko ma już dwoje rodziców.');
    // With nothing typed, only people who can be linked are offered.
    expect(searchRelatives(tree(), 'helena', 'child', '').some(h => h.person.id === 'henryk')).toBe(false);
  });
});
