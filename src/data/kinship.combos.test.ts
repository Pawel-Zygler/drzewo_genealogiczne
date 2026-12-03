import { describe, expect, it } from 'vitest';
import { familyOf, kinPath, kinWord, siblingIds, viewerId } from './kinship';
import { lifeSpan } from './useTree';
import { addPerson, type Person } from './treeOps';
import { people, relate } from '../test/family';

const index = (ns: Person[]) => new Map(ns.map(n => [n.id, n]));
const names = (ps: Person[]) => ps.map(p => p.id).sort();

// One family with a second marriage, a half-sibling and a grandchild.
function family() {
  let ns = people({ jan: 'male', ewa: 'female', iza: 'female', adam: 'male', basia: 'female', celina: 'female', obcy: 'male' });
  ns = relate(
    ns,
    ['jan', 'ewa', 'spouse'],
    ['jan', 'iza', 'spouse'],
    ['jan', 'adam', 'child', 'ewa'],
    ['jan', 'basia', 'child', 'iza'],
    ['ewa', 'celina', 'child'],
  );
  return addPerson(ns, { label: 'Wnuczka', gender: 'female' }, { to: 'adam', kind: 'child' }).nodes;
}

describe('familyOf: who stands around the person', () => {
  const byId = index(family());

  it('groups parents, spouses, siblings and children', () => {
    const f = familyOf(byId.get('jan')!, byId);
    expect(names(f.parents)).toEqual([]);
    expect(names(f.spouses)).toEqual(['ewa', 'iza']);
    expect(names(f.children)).toEqual(['adam', 'basia']);
    expect(f.siblings).toEqual([]);
  });

  it('counts half-siblings from either parent', () => {
    expect(names(familyOf(byId.get('adam')!, byId).siblings)).toEqual(['basia', 'celina']);
    expect(names(familyOf(byId.get('basia')!, byId).siblings)).toEqual(['adam']);
    expect(names(familyOf(byId.get('celina')!, byId).siblings)).toEqual(['adam']);
  });

  it('shows siblings who share a parent even when the sibling link is missing', () => {
    const ns = relate(people({ mama: 'female', ola: 'female', kuba: 'male' }), ['mama', 'ola', 'child']);
    // Kuba is mama's child, but nobody listed him as Ola's sibling.
    const kuba = ns.find(n => n.id === 'kuba')! as any;
    const mama = ns.find(n => n.id === 'mama')! as any;
    mama.children = [...mama.children, { id: 'kuba', type: 'blood' }];
    kuba.parents = [{ id: 'mama', type: 'blood' }];
    expect(siblingIds(ns.find(n => n.id === 'ola')!, index(ns))).toEqual(['kuba']);
  });

  it('a person alone has nobody around', () => {
    const byId = index(people({ ala: 'female' }));
    const f = familyOf(byId.get('ala')!, byId);
    expect([...f.parents, ...f.spouses, ...f.siblings, ...f.children]).toEqual([]);
  });

  it('skips links to people that no longer exist', () => {
    const ns = relate(people({ ala: 'female', bob: 'male' }), ['ala', 'bob', 'spouse']);
    const byId = index(ns.filter(n => n.id !== 'bob'));
    expect(familyOf(byId.get('ala')!, byId).spouses).toEqual([]);
  });
});

describe('kinPath: how two people are related', () => {
  const byId = index(family());
  const words = (from: string, to: string) => kinPath(byId, from, to)?.map(s => kinWord(s.kind, s.person.gender));

  it('parent, child, spouse and sibling in one step', () => {
    expect(words('adam', 'jan')).toEqual(['ojciec']);
    expect(words('adam', 'ewa')).toEqual(['matka']);
    expect(words('jan', 'basia')).toEqual(['córka']);
    expect(words('ewa', 'jan')).toEqual(['mąż']);
    expect(words('adam', 'basia')).toEqual(['siostra']);
  });

  it('prefers blood relations over marriage', () => {
    expect(words('adam', 'iza')).toEqual(['ojciec', 'żona']);
    expect(words('wnuczka', 'jan')).toEqual(['ojciec', 'ojciec']);
  });

  it('returns null for people who are not connected', () => {
    expect(kinPath(byId, 'jan', 'obcy')).toBeNull();
    expect(kinPath(byId, 'jan', 'nikt')).toBeNull();
  });

  it('is empty for the same person', () => {
    expect(kinPath(byId, 'iza', 'iza')).toEqual([]);
  });
});

describe('kinWord and viewerId', () => {
  it('names each relation for men, women and unknown gender', () => {
    expect(['parent', 'child', 'spouse', 'sibling'].map(k => kinWord(k as any, 'male'))).toEqual(['ojciec', 'syn', 'mąż', 'brat']);
    expect(['parent', 'child', 'spouse', 'sibling'].map(k => kinWord(k as any, 'female'))).toEqual(['matka', 'córka', 'żona', 'siostra']);
    expect(['parent', 'child', 'spouse', 'sibling'].map(k => kinWord(k as any))).toEqual(['rodzic', 'dziecko', 'małżonek', 'rodzeństwo']);
  });

  it('starts from "(Ty)", then pawel, then the first person, then nobody', () => {
    const ns = people({ ala: 'female', pawel: 'male' });
    expect(viewerId(ns)).toBe('pawel');
    ns[0].label = 'Ala (Ty)';
    expect(viewerId(ns)).toBe('ala');
    expect(viewerId(people({ zoe: 'female' }))).toBe('zoe');
    expect(viewerId([])).toBeNull();
  });
});

describe('lifeSpan', () => {
  it('formats the dates shown under a name', () => {
    expect(lifeSpan({ born: '1916', died: '1990' })).toBe('1916 – 1990');
    expect(lifeSpan({ born: '1916' })).toBe('ur. 1916');
    expect(lifeSpan({ died: '1990' })).toBe('† 1990');
    expect(lifeSpan({})).toBe('');
  });
});
