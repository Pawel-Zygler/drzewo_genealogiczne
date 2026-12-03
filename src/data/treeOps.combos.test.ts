import { describe, expect, it } from 'vitest';
import { addPerson, addRelation, canLink, deletePerson, removeRelation, sanitize, updatePerson, type RelKind } from './treeOps';
import { seed } from './store';
import { expectConsistent, expectLaysOut, get, ids, people, relate } from '../test/family';

// Every way a relative can be added, removed or edited from the person panel,
// on small families where the expected result is easy to check by hand.

const KINDS: RelKind[] = ['parent', 'spouse', 'child', 'sibling'];
const inverse: Record<RelKind, 'parents' | 'spouses' | 'children' | 'siblings'> = {
  parent: 'children',
  child: 'parents',
  spouse: 'spouses',
  sibling: 'siblings',
};
const list: Record<RelKind, 'parents' | 'spouses' | 'children' | 'siblings'> = {
  parent: 'parents',
  child: 'children',
  spouse: 'spouses',
  sibling: 'siblings',
};

describe('adding a relative of each kind', () => {
  for (const kind of KINDS) {
    it(`new person as ${kind} of someone alone`, () => {
      const { nodes, id } = addPerson(people({ ala: 'female' }), { label: 'Nowy Krewny', gender: 'male' }, { to: 'ala', kind });
      expect(id).toBe('nowy_krewny');
      expect(ids(get(nodes, 'ala')[list[kind]])).toEqual([id]);
      expect(ids(get(nodes, id)[inverse[kind]])).toEqual(['ala']);
      expect(get(nodes, id).branch).toBe('other');
      expectConsistent(nodes);
      expectLaysOut(nodes);
    });

    it(`existing person as ${kind}`, () => {
      const ns = relate(people({ ala: 'female', bob: 'male' }), ['ala', 'bob', kind]);
      expect(ids(get(ns, 'ala')[list[kind]])).toEqual(['bob']);
      expect(ids(get(ns, 'bob')[inverse[kind]])).toEqual(['ala']);
      expectConsistent(ns);
      expectLaysOut(ns);
    });

    it(`then removing that ${kind} leaves both people unlinked`, () => {
      const ns = removeRelation(relate(people({ ala: 'female', bob: 'male' }), ['ala', 'bob', kind]), 'ala', 'bob');
      for (const id of ['ala', 'bob']) {
        const p = get(ns, id);
        expect([...p.parents, ...p.children, ...p.spouses, ...p.siblings]).toEqual([]);
      }
    });
  }

  it('new relatives inherit the branch of the person they are added to', () => {
    const { nodes, id } = addPerson(seed(), { label: 'Prawnuczka', gender: 'female' }, { to: 'tosia', kind: 'child' });
    expect(get(nodes, id).branch).toBe(get(nodes, 'tosia').branch);
  });

  it('a person added on their own has no relations and the "other" branch', () => {
    const { nodes, id } = addPerson(seed(), { label: '  Jan Nowak ', gender: 'male', role: '', born: '1950' });
    const p = get(nodes, id);
    expect(p).toMatchObject({ label: 'Jan Nowak', born: '1950', branch: 'other' });
    expect(p.role).toBeUndefined();
    expect([...p.parents, ...p.children, ...p.spouses, ...p.siblings]).toEqual([]);
  });
});

describe('family combinations', () => {
  it('a couple with two children: both children get both parents and are siblings', () => {
    let ns = relate(people({ tata: 'male', mama: 'female' }), ['tata', 'mama', 'spouse']);
    ns = addPerson(ns, { label: 'Ola', gender: 'female' }, { to: 'tata', kind: 'child', coParentId: 'mama' }).nodes;
    ns = addPerson(ns, { label: 'Kuba', gender: 'male' }, { to: 'mama', kind: 'child', coParentId: 'tata' }).nodes;
    expect(ids(get(ns, 'ola').parents)).toEqual(['mama', 'tata']);
    expect(ids(get(ns, 'kuba').parents)).toEqual(['mama', 'tata']);
    expect(ids(get(ns, 'ola').siblings)).toEqual(['kuba']);
    expectConsistent(ns);
    expectLaysOut(ns);
  });

  it('a child with the second parent unknown has one parent', () => {
    let ns = relate(people({ tata: 'male', mama: 'female' }), ['tata', 'mama', 'spouse']);
    ns = addPerson(ns, { label: 'Ola', gender: 'female' }, { to: 'tata', kind: 'child' }).nodes;
    expect(ids(get(ns, 'ola').parents)).toEqual(['tata']);
    expect(get(ns, 'mama').children).toEqual([]);
    expectConsistent(ns);
  });

  it('a second marriage gives half-siblings: they share one parent', () => {
    let ns = relate(people({ jan: 'male', ewa: 'female', iza: 'female' }), ['jan', 'ewa', 'spouse'], ['jan', 'iza', 'spouse']);
    ns = addPerson(ns, { label: 'Adam', gender: 'male' }, { to: 'jan', kind: 'child', coParentId: 'ewa' }).nodes;
    ns = addPerson(ns, { label: 'Basia', gender: 'female' }, { to: 'jan', kind: 'child', coParentId: 'iza' }).nodes;
    expect(ids(get(ns, 'jan').spouses)).toEqual(['ewa', 'iza']);
    expect(ids(get(ns, 'adam').parents)).toEqual(['ewa', 'jan']);
    expect(ids(get(ns, 'basia').parents)).toEqual(['iza', 'jan']);
    expect(ids(get(ns, 'adam').siblings)).toEqual(['basia']);
    expect(get(ns, 'ewa').children.map(c => c.id)).toEqual(['adam']);
    expectConsistent(ns);
    expectLaysOut(ns);
  });

  it('a new sibling gets the same parents and becomes a sibling of all their children', () => {
    let ns = relate(people({ tata: 'male', mama: 'female', ola: 'female', kuba: 'male' }), ['tata', 'mama', 'spouse'], ['tata', 'ola', 'child', 'mama'], ['tata', 'kuba', 'child', 'mama']);
    const r = addPerson(ns, { label: 'Zosia', gender: 'female' }, { to: 'ola', kind: 'sibling' });
    ns = r.nodes;
    expect(ids(get(ns, r.id).parents)).toEqual(['mama', 'tata']);
    expect(ids(get(ns, r.id).siblings)).toEqual(['kuba', 'ola']);
    expect(ids(get(ns, 'kuba').siblings)).toEqual(['ola', r.id].sort());
    expectConsistent(ns);
    expectLaysOut(ns);
  });

  it('an existing sibling who already has parents keeps their own parents', () => {
    const ns = relate(people({ tata: 'male', ola: 'female', obcy: 'male', kuba: 'male' }), ['ola', 'tata', 'parent'], ['kuba', 'obcy', 'parent'], ['ola', 'kuba', 'sibling']);
    expect(ids(get(ns, 'kuba').parents)).toEqual(['obcy']);
    expect(ids(get(ns, 'ola').siblings)).toEqual(['kuba']);
    expectConsistent(ns);
  });

  it('a sibling of someone without parents is only a sibling', () => {
    const { nodes, id } = addPerson(people({ ola: 'female' }), { label: 'Brat', gender: 'male' }, { to: 'ola', kind: 'sibling' });
    expect(get(nodes, id).parents).toEqual([]);
    expect(ids(get(nodes, 'ola').siblings)).toEqual([id]);
  });

  it('adding a parent to one of several siblings links that parent to them only', () => {
    let ns = relate(people({ mama: 'female', ola: 'female', kuba: 'male' }), ['mama', 'ola', 'child'], ['mama', 'kuba', 'child']);
    ns = addPerson(ns, { label: 'Tata', gender: 'male' }, { to: 'ola', kind: 'parent' }).nodes;
    expect(ids(get(ns, 'ola').parents)).toEqual(['mama', 'tata']);
    expect(ids(get(ns, 'kuba').parents)).toEqual(['mama']);
    expect(ids(get(ns, 'kuba').siblings)).toEqual(['ola']);
    expectConsistent(ns);
    expectLaysOut(ns);
  });

  it('adding both parents one by one, then marrying them', () => {
    let ns = people({ ola: 'female' });
    const t = addPerson(ns, { label: 'Tata', gender: 'male' }, { to: 'ola', kind: 'parent' });
    const m = addPerson(t.nodes, { label: 'Mama', gender: 'female' }, { to: 'ola', kind: 'parent' });
    ns = relate(m.nodes, [t.id, m.id, 'spouse']);
    expect(ids(get(ns, 'ola').parents)).toEqual(['mama', 'tata']);
    expect(ids(get(ns, 'tata').spouses)).toEqual(['mama']);
    expectConsistent(ns);
    expectLaysOut(ns);
  });

  it('linking an existing child picks up the chosen co-parent', () => {
    const ns = relate(people({ tata: 'male', mama: 'female', ola: 'female' }), ['tata', 'mama', 'spouse'], ['tata', 'ola', 'child', 'mama']);
    expect(ids(get(ns, 'ola').parents)).toEqual(['mama', 'tata']);
    expectConsistent(ns);
  });

  it('an adopted child who already has two parents keeps them when linked to a third adult', () => {
    const base = relate(people({ a: 'male', b: 'female', c: 'female', ola: 'female' }), ['ola', 'a', 'parent'], ['ola', 'b', 'parent']);
    expect(canLink(base, 'c', 'ola', 'child')).toBe('To dziecko ma już dwoje rodziców.');
    expect(addRelation(base, 'c', 'ola', 'child')).toBe(base);
  });

  it('a co-parent that would be a third parent is skipped, the child is still linked', () => {
    const ns = relate(people({ a: 'male', b: 'female', c: 'female', ola: 'female' }), ['ola', 'b', 'parent'], ['a', 'c', 'spouse'], ['a', 'ola', 'child', 'b']);
    expect(ids(get(ns, 'ola').parents)).toEqual(['a', 'b']);
    expectConsistent(ns);
  });

  it('three generations: grandchild is reachable and the layout works from everyone', () => {
    let ns = people({ dziadek: 'male', babcia: 'female' });
    ns = relate(ns, ['dziadek', 'babcia', 'spouse']);
    const syn = addPerson(ns, { label: 'Syn', gender: 'male' }, { to: 'dziadek', kind: 'child', coParentId: 'babcia' });
    const synowa = addPerson(syn.nodes, { label: 'Synowa', gender: 'female' }, { to: syn.id, kind: 'spouse' });
    const wnuk = addPerson(synowa.nodes, { label: 'Wnuk', gender: 'male' }, { to: syn.id, kind: 'child', coParentId: synowa.id });
    ns = wnuk.nodes;
    expect(ids(get(ns, wnuk.id).parents)).toEqual([syn.id, synowa.id].sort());
    expect(canLink(ns, 'dziadek', wnuk.id, 'parent')).toBe('Potomek nie może być rodzicem swojego przodka.');
    expect(canLink(ns, wnuk.id, 'dziadek', 'child')).toBe('Przodek nie może być dzieckiem swojego potomka.');
    expectConsistent(ns);
    expectLaysOut(ns);
  });
});

describe('links that are refused', () => {
  const ns = relate(people({ a: 'male', b: 'female', c: 'male' }), ['a', 'b', 'spouse']);

  it('nobody can be their own relative', () => {
    for (const k of KINDS) expect(canLink(ns, 'a', 'a', k)).toBe('Nie można połączyć osoby z samą sobą.');
  });

  it('two people can only be linked once', () => {
    for (const k of KINDS) expect(canLink(ns, 'a', 'b', k)).toBe('Te osoby są już ze sobą powiązane.');
  });

  it('unknown people are refused', () => {
    expect(canLink(ns, 'a', 'nikt', 'child')).toBe('Nie znaleziono osoby.');
  });

  it('a third parent is refused', () => {
    const two = relate(ns, ['c', 'a', 'parent'], ['c', 'b', 'parent']);
    const { nodes, id } = addPerson(two, { label: 'X', gender: 'male' });
    expect(canLink(nodes, 'c', id, 'parent')).toBe('Ta osoba ma już dwoje rodziców.');
  });

  it('a person with two parents cannot get a third through a new relative either', () => {
    const two = relate(ns, ['c', 'a', 'parent'], ['c', 'b', 'parent']);
    const before = two.length;
    expect(() => addPerson(two, { label: 'X', gender: 'male' }, { to: 'c', kind: 'parent' })).toThrow();
    expect(two).toHaveLength(before);
  });
});

describe('removing relations', () => {
  const family = () =>
    relate(
      people({ tata: 'male', mama: 'female', ola: 'female', kuba: 'male' }),
      ['tata', 'mama', 'spouse'],
      ['tata', 'ola', 'child', 'mama'],
      ['tata', 'kuba', 'child', 'mama'],
    );

  it('divorce removes only the marriage, children keep both parents', () => {
    const ns = removeRelation(family(), 'tata', 'mama');
    expect(get(ns, 'tata').spouses).toEqual([]);
    expect(ids(get(ns, 'ola').parents)).toEqual(['mama', 'tata']);
    expectConsistent(ns);
  });

  it('unlinking a parent from the child side and the parent side does the same', () => {
    const a = removeRelation(family(), 'ola', 'tata');
    const b = removeRelation(family(), 'tata', 'ola');
    expect(a).toEqual(b);
    expect(ids(get(a, 'ola').parents)).toEqual(['mama']);
    expect(ids(get(a, 'tata').children)).toEqual(['kuba']);
    expectConsistent(a);
  });

  it('a child unlinked from both parents is no longer a sibling of their children', () => {
    let ns = removeRelation(family(), 'ola', 'tata');
    ns = removeRelation(ns, 'ola', 'mama');
    expect(get(ns, 'ola').siblings).toEqual([]);
    expect(get(ns, 'kuba').siblings).toEqual([]);
    expectConsistent(ns);
  });

  it('half-siblings stay siblings while they still share a parent', () => {
    const ns = removeRelation(family(), 'ola', 'tata');
    expect(ids(get(ns, 'ola').siblings)).toEqual(['kuba']);
  });

  it('a child linked to the wrong family by mistake can be detached completely', () => {
    let ns = family();
    const r = addPerson(ns, { label: 'Pomylony', gender: 'male' }, { to: 'tata', kind: 'child', coParentId: 'mama' });
    ns = removeRelation(removeRelation(r.nodes, r.id, 'tata'), r.id, 'mama');
    const p = get(ns, r.id);
    expect([...p.parents, ...p.siblings]).toEqual([]);
    expect(ids(get(ns, 'ola').siblings)).toEqual(['kuba']);
    expectConsistent(ns);
  });

  it('removing a link that does not exist changes nothing', () => {
    const ns = family();
    expect(removeRelation(ns, 'ola', 'nikt')).toEqual(ns);
  });
});

describe('deleting people', () => {
  it('deleting a parent keeps the children siblings', () => {
    const ns = deletePerson(
      relate(people({ tata: 'male', ola: 'female', kuba: 'male' }), ['tata', 'ola', 'child'], ['tata', 'kuba', 'child']),
      'tata',
    );
    expect(ns.map(n => n.id)).toEqual(['ola', 'kuba']);
    expect(get(ns, 'ola').parents).toEqual([]);
    expect(ids(get(ns, 'ola').siblings)).toEqual(['kuba']);
    expectConsistent(ns);
  });

  it('deleting anyone from the real tree leaves no dangling links and a working layout', () => {
    const all = seed();
    for (const p of all) {
      const ns = deletePerson(all, p.id);
      expect(ns).toHaveLength(all.length - 1);
      expect(sanitize(ns)).toEqual(ns);
    }
  });

  it('deleting the last person leaves an empty tree', () => {
    expect(deletePerson(people({ ala: 'female' }), 'ala')).toEqual([]);
  });
});

describe('editing a profile', () => {
  it('saves every field and removes the ones that were cleared', () => {
    let ns = updatePerson(people({ ala: 'female' }), 'ala', {
      label: 'Alicja Nowak',
      role: 'Babcia',
      born: '1920',
      died: '1999',
      deceased: true,
      notes: 'Lubiła ogród.',
      gender: 'female',
    });
    expect(get(ns, 'ala')).toMatchObject({ label: 'Alicja Nowak', role: 'Babcia', born: '1920', died: '1999', deceased: true, notes: 'Lubiła ogród.' });
    ns = updatePerson(ns, 'ala', { role: '', died: '', deceased: undefined, notes: '' });
    const p = get(ns, 'ala');
    expect(p.role).toBeUndefined();
    expect(p.died).toBeUndefined();
    expect(p.deceased).toBeUndefined();
    expect(p.notes).toBeUndefined();
    expect(p.born).toBe('1920');
  });

  it('changing gender keeps the relations', () => {
    const ns = updatePerson(relate(people({ ala: 'female', bob: 'male' }), ['ala', 'bob', 'spouse']), 'ala', { gender: 'male' });
    expect(get(ns, 'ala').gender).toBe('male');
    expect(ids(get(ns, 'ala').spouses)).toEqual(['bob']);
  });

  it('does not change other people or the id', () => {
    const before = people({ ala: 'female', bob: 'male' });
    const ns = updatePerson(before, 'ala', { label: 'Inna' });
    expect(get(ns, 'ala').id).toBe('ala');
    expect(get(ns, 'bob')).toBe(before[1]);
  });
});

describe('every operation leaves the input untouched', () => {
  it('is immutable', () => {
    const ns = relate(people({ a: 'male', b: 'female', c: 'male' }), ['a', 'b', 'spouse'], ['a', 'c', 'child', 'b']);
    const copy = JSON.parse(JSON.stringify(ns));
    addPerson(ns, { label: 'D', gender: 'male' }, { to: 'c', kind: 'sibling' });
    addRelation(ns, 'c', 'a', 'spouse');
    removeRelation(ns, 'a', 'c');
    deletePerson(ns, 'b');
    updatePerson(ns, 'a', { label: 'Z' });
    expect(ns).toEqual(copy);
  });
});
