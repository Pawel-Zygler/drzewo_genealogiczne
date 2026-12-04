import { describe, expect, it } from 'vitest';
import { joinName, splitName, suggestSurname } from './names';
import type { Person } from './treeOps';

const P = (id: string, label: string, gender: 'male' | 'female', extra: Partial<Person> = {}) =>
  ({ id, label, gender, branch: 'other', parents: [], children: [], spouses: [], siblings: [], ...extra }) as unknown as Person;

describe('names', () => {
  it('splits only a plain first name and surname', () => {
    expect(splitName({ label: 'Anna Kowalska' })).toEqual({ first: 'Anna', last: 'Kowalska' });
    expect(splitName({ label: 'Paweł (Ty)' })).toEqual({ first: 'Paweł (Ty)', last: '' });
    expect(splitName({ label: 'Krystyna z d. Dembińska' })).toEqual({ first: 'Krystyna z d. Dembińska', last: '' });
    expect(splitName({ label: 'x', firstName: 'Jan', lastName: 'Nowak' })).toEqual({ first: 'Jan', last: 'Nowak' });
    expect(joinName(' Jan ', 'Nowak')).toBe('Jan Nowak');
    expect(joinName('Jan', '')).toBe('Jan');
  });

  it('finds a surname behind nicknames and notes', async () => {
    const { surnameOf } = await import('./names');
    expect(surnameOf({ label: 'Jan Kowalski (Ty)' })).toBe('Kowalski');
    expect(surnameOf({ label: 'Hanna (Hania) †' })).toBe('');
    expect(surnameOf({ label: 'Krystyna z d. Dembińska' })).toBe('Dembińska');
    expect(surnameOf({ label: 'N.N. Ojciec F. i L.' })).toBe('');
  });

  it('suggests the surname of the relative', () => {
    const jan = P('jan', 'Jan Kowalski', 'male', { spouses: [{ id: 'anna', type: 'married' } as any] });
    const anna = P('anna', 'Anna Nowak', 'female');
    const nodes = [jan, anna];
    expect(suggestSurname(jan, 'child', nodes)).toBe('Kowalski');
    expect(suggestSurname(anna, 'child', nodes, 'jan')).toBe('Kowalski');
    expect(suggestSurname(jan, 'sibling', nodes)).toBe('Kowalski');
    expect(suggestSurname(jan, 'spouse', nodes)).toBe('Kowalski');
    expect(suggestSurname(anna, 'spouse', nodes)).toBe('');
  });
});
