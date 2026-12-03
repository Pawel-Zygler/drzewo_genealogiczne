import { expect } from 'vitest';
import calcTree from 'relatives-tree';
import { addRelation, type Person, type RelKind } from '../data/treeOps';

// Small hand-made families for tests: easier to reason about than the full seed.

export type Spec = Record<string, 'male' | 'female'>;

/** People with no relations, keyed by id (the label is the id with a capital letter). */
export function people(spec: Spec): Person[] {
  return Object.entries(spec).map(([id, gender]) => ({
    id,
    label: id[0].toUpperCase() + id.slice(1),
    gender: gender as Person['gender'],
    branch: 'other',
    parents: [],
    children: [],
    spouses: [],
    siblings: [],
  }));
}

/** Apply relations in order, the same way the person panel does. [person, other, what other is to person]. */
export function relate(nodes: Person[], ...links: [string, string, RelKind, string?][]): Person[] {
  return links.reduce((ns, [a, b, kind, co]) => {
    const next = addRelation(ns, a, b, kind, co);
    if (next === ns) throw new Error(`could not link ${a} → ${b} as ${kind}`);
    return next;
  }, nodes);
}

export const get = (ns: Person[], id: string) => {
  const p = ns.find(n => n.id === id);
  if (!p) throw new Error(`no person ${id}`);
  return p;
};

export const ids = (list: readonly { id: string }[]) => list.map(r => r.id).sort();

/** Every relation is listed on both sides and points at someone who exists. */
export function expectConsistent(ns: Person[]) {
  const map = new Map(ns.map(n => [n.id, n]));
  for (const n of ns) {
    for (const p of n.parents) expect(ids(map.get(p.id)!.children), `${p.id} should list ${n.id} as child`).toContain(n.id);
    for (const c of n.children) expect(ids(map.get(c.id)!.parents), `${c.id} should list ${n.id} as parent`).toContain(n.id);
    for (const s of n.spouses) expect(ids(map.get(s.id)!.spouses), `${s.id} should list ${n.id} as spouse`).toContain(n.id);
    for (const s of n.siblings) expect(ids(map.get(s.id)!.siblings), `${s.id} should list ${n.id} as sibling`).toContain(n.id);
    expect(n.parents.length, `${n.id} has too many parents`).toBeLessThanOrEqual(2);
    const all = [...n.parents, ...n.children, ...n.spouses, ...n.siblings].map(r => r.id);
    expect(all, `${n.id} is linked to itself`).not.toContain(n.id);
    expect(new Set(all).size, `${n.id} has duplicate links`).toBe(all.length);
  }
}

/** Version 1 lays the tree out with relatives-tree; it must not crash for anyone. */
export function expectLaysOut(ns: Person[]) {
  for (const n of ns) expect(() => calcTree(ns, { rootId: n.id }), `layout from ${n.id}`).not.toThrow();
}
