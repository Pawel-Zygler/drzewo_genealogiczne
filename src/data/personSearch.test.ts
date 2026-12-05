import { describe, expect, it } from 'vitest';
import { familySurname, quickPerson, searchRelatives } from './personSearch';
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

describe('quickPerson', () => {
  it('adds the family surname to a bare first name and guesses the gender', () => {
    expect(quickPerson('Marian', 'Wiewióra', 'child', { gender: 'female' } as Person)).toEqual({
      label: 'Marian Wiewióra', firstName: 'Marian', lastName: 'Wiewióra', gender: 'male',
    });
    expect(quickPerson('Zofia', 'Wiewióra', 'child', { gender: 'female' } as Person)!.gender).toBe('female');
    expect(quickPerson('Kuba', '', 'child', { gender: 'male' } as Person)!.gender).toBe('male');
  });

  it('takes the last typed word as the surname', () => {
    expect(quickPerson('Anna Maria Nowak', 'Wiewióra', 'child', { gender: 'male' } as Person)).toMatchObject({
      firstName: 'Anna Maria', lastName: 'Nowak', label: 'Anna Maria Nowak', gender: 'female',
    });
  });

  it('a spouse gets the other gender, whatever the name', () => {
    expect(quickPerson('Jan', '', 'spouse', { gender: 'female' } as Person)!.gender).toBe('male');
    expect(quickPerson('Kuba', '', 'spouse', { gender: 'male' } as Person)!.gender).toBe('female');
    expect(quickPerson('  ', '', 'child', { gender: 'male' } as Person)).toBeNull();
    // Typing only the family surname is a search; there is no new name to offer.
    expect(quickPerson('wiewiora', 'Wiewióra', 'child', { gender: 'male' } as Person)).toBeNull();
  });
});
