import type { Person, RelKind } from './treeOps';

// Relatives of one person, grouped the way the "Wokół osoby" view shows them,
// and the shortest chain of relations between two people.

export type Family = {
  parents: Person[];
  spouses: Person[];
  siblings: Person[];
  children: Person[];
};

const pick = (byId: Map<string, Person>, ids: Iterable<string>) =>
  [...new Set(ids)].map(id => byId.get(id)).filter((p): p is Person => !!p);

/** Siblings listed explicitly plus everyone who shares a parent. */
export function siblingIds(p: Person, byId: Map<string, Person>): string[] {
  const ids = new Set(p.siblings.map(r => r.id));
  for (const par of p.parents) byId.get(par.id)?.children.forEach(c => ids.add(c.id));
  ids.delete(p.id);
  return [...ids];
}

export function familyOf(p: Person, byId: Map<string, Person>): Family {
  return {
    parents: pick(byId, p.parents.map(r => r.id)),
    spouses: pick(byId, p.spouses.map(r => r.id)),
    siblings: pick(byId, siblingIds(p, byId)),
    children: pick(byId, p.children.map(r => r.id)),
  };
}

export type KinStep = { person: Person; kind: RelKind };

/**
 * Shortest chain of relations from `fromId` to `toId` (breadth-first). Each
 * step says what the next person is to the previous one. [] when the two are
 * the same person, null when they are not connected.
 */
export function kinPath(byId: Map<string, Person>, fromId: string, toId: string): KinStep[] | null {
  if (!byId.has(fromId) || !byId.has(toId)) return null;
  if (fromId === toId) return [];
  const prev = new Map<string, { from: string; kind: RelKind }>([[fromId, { from: '', kind: 'parent' }]]);
  let frontier = [fromId];
  while (frontier.length) {
    const next: string[] = [];
    for (const id of frontier) {
      const p = byId.get(id)!;
      // Blood relations first, so a chain prefers "matka" over "żona ojca".
      const edges: [string, RelKind][] = [
        ...p.parents.map(r => [r.id, 'parent'] as [string, RelKind]),
        ...p.children.map(r => [r.id, 'child'] as [string, RelKind]),
        ...siblingIds(p, byId).map(s => [s, 'sibling'] as [string, RelKind]),
        ...p.spouses.map(r => [r.id, 'spouse'] as [string, RelKind]),
      ];
      for (const [nid, kind] of edges) {
        if (prev.has(nid) || !byId.has(nid)) continue;
        prev.set(nid, { from: id, kind });
        if (nid === toId) {
          const steps: KinStep[] = [];
          for (let cur = toId; cur !== fromId; cur = prev.get(cur)!.from) {
            steps.unshift({ person: byId.get(cur)!, kind: prev.get(cur)!.kind });
          }
          return steps;
        }
        next.push(nid);
      }
    }
    frontier = next;
  }
  return null;
}

const WORDS: Record<RelKind, [male: string, female: string, unknown: string]> = {
  parent: ['ojciec', 'matka', 'rodzic'],
  child: ['syn', 'córka', 'dziecko'],
  spouse: ['mąż', 'żona', 'małżonek'],
  sibling: ['brat', 'siostra', 'rodzeństwo'],
};

/** "matka", "syn", ... for the person reached by this step. */
export function kinWord(kind: RelKind, gender?: string): string {
  const w = WORDS[kind];
  return gender === 'male' ? w[0] : gender === 'female' ? w[1] : w[2];
}

/** The person the tree is told from: the one marked "(Ty)", else Paweł. */
export function viewerId(nodes: Person[]): string | null {
  return (nodes.find(n => /\(Ty\)/.test(n.label)) || nodes.find(n => n.id === 'pawel') || nodes[0])?.id ?? null;
}
