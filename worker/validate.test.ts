import { describe, it, expect } from 'vitest';
import { checkPerson, checkPhoto } from './validate';
import seed from './seed.json';

const person = { id: 'ala', label: 'Ala', gender: 'female', parents: [], children: [], spouses: [], siblings: [] };

describe('checkPerson', () => {
  it('accepts every person carried over from the shared tree', () => {
    expect(seed.people).toHaveLength(47);
    for (const p of seed.people) expect(checkPerson(p)).toBeNull();
  });
  it('rejects bad ids, missing names and broken relations', () => {
    expect(checkPerson({ ...person, id: 'a b' })).toMatch(/identyfikator/);
    expect(checkPerson({ ...person, label: ' ' })).toMatch(/imię/);
    expect(checkPerson({ ...person, parents: [{ id: '<x>' }] })).toMatch(/powiązanie/);
    expect(checkPerson({ ...person, children: undefined })).toMatch(/children/);
    expect(checkPerson({ ...person, notes: 'x'.repeat(30000) })).toMatch(/tekstu/);
    expect(checkPerson(null)).not.toBeNull();
  });
  it('accepts places with or without a point on the map and rejects broken ones', () => {
    const olsztyn = { name: 'Olsztyn', lat: 53.78, lon: 20.48 };
    expect(checkPerson({ ...person, birthPlace: { name: 'Gdzieś na Mazurach' }, stops: [olsztyn, { name: 'Londyn', lat: 51.5, lon: -0.13 }], residence: olsztyn })).toBeNull();
    expect(checkPerson({ ...person, birthPlace: 'Olsztyn' })).toMatch(/miejsce/);
    expect(checkPerson({ ...person, residence: { name: '' } })).toMatch(/miejsce/);
    expect(checkPerson({ ...person, residence: { name: 'X', lat: 123, lon: 20 } })).toMatch(/miejsce/);
    expect(checkPerson({ ...person, residence: { name: 'X', lat: 50 } })).toMatch(/miejsce/);
    expect(checkPerson({ ...person, stops: olsztyn })).toMatch(/przystanków/);
    expect(checkPerson({ ...person, stops: Array(41).fill(olsztyn) })).toMatch(/przystanków/);
  });
  it('accepts a death place, burial and weddings, and rejects broken ones', () => {
    const ok = { ...person, deathPlace: { name: 'Opacz' }, burial: 'Cmentarz w Skolimowie', marriages: [{ spouseId: 'jan', date: '1832-07-21', place: 'Czernidła' }] };
    expect(checkPerson(ok)).toBeNull();
    expect(checkPerson({ ...person, deathPlace: 'Opacz' })).toMatch(/miejsce/);
    expect(checkPerson({ ...person, burial: 7 })).toMatch(/pochówku/);
    expect(checkPerson({ ...person, marriages: [{ spouseId: '<x>' }] })).toMatch(/ślubu/);
    expect(checkPerson({ ...person, marriages: [{ spouseId: 'jan', place: 12 }] })).toMatch(/ślubu/);
    expect(checkPerson({ ...person, marriages: {} })).toMatch(/ślubu/);
  });
});

describe('checkPhoto', () => {
  it('accepts small image data URLs only', () => {
    expect(checkPhoto('data:image/jpeg;base64,AAAA')).toBeNull();
    expect(checkPhoto('javascript:alert(1)')).not.toBeNull();
    expect(checkPhoto('data:image/svg+xml;base64,AAAA')).not.toBeNull();
    expect(checkPhoto('data:image/png;base64,' + 'A'.repeat(300_000))).toMatch(/duże/);
  });
});
