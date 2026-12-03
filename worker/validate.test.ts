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
});

describe('checkPhoto', () => {
  it('accepts small image data URLs only', () => {
    expect(checkPhoto('data:image/jpeg;base64,AAAA')).toBeNull();
    expect(checkPhoto('javascript:alert(1)')).not.toBeNull();
    expect(checkPhoto('data:image/svg+xml;base64,AAAA')).not.toBeNull();
    expect(checkPhoto('data:image/png;base64,' + 'A'.repeat(300_000))).toMatch(/duże/);
  });
});
