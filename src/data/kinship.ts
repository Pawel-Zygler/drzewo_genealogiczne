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

/** Men before women, otherwise the listed order (stable). */
export function menFirst<T extends { gender?: unknown }>(people: T[]): T[] {
  const rank = (x: T) => (String(x.gender) === 'male' ? 0 : String(x.gender) === 'female' ? 1 : 0.5);
  return people.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map(e => e.x);
}

export function familyOf(p: Person, byId: Map<string, Person>): Family {
  return {
    // Father first, so the parents stand as a couple everywhere else: man left, wife right.
    parents: menFirst(pick(byId, p.parents.map(r => r.id))),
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

/**
 * Shortest chain through a common ancestor: up through parents (or across to a sibling), then down
 * through children, never via a marriage. Null when the two are not related by blood.
 */
export function bloodPath(byId: Map<string, Person>, fromId: string, toId: string): KinStep[] | null {
  if (!byId.has(fromId) || !byId.has(toId)) return null;
  if (fromId === toId) return [];
  type State = { id: string; down: boolean };
  const key = (st: State) => `${st.id}:${st.down ? 1 : 0}`;
  const prev = new Map<string, { from: string; kind: RelKind; st: State }>();
  const start: State = { id: fromId, down: false };
  prev.set(key(start), { from: '', kind: 'parent', st: start });
  let frontier = [start];
  while (frontier.length) {
    const next: State[] = [];
    for (const st of frontier) {
      const p = byId.get(st.id)!;
      const edges: [string, RelKind, boolean][] = [
        ...(st.down ? [] : p.parents.map(r => [r.id, 'parent', false] as [string, RelKind, boolean])),
        ...(st.down ? [] : siblingIds(p, byId).map(id => [id, 'sibling', true] as [string, RelKind, boolean])),
        ...p.children.map(r => [r.id, 'child', true] as [string, RelKind, boolean]),
      ];
      for (const [nid, kind, down] of edges) {
        const ns: State = { id: nid, down };
        if (!byId.has(nid) || prev.has(key(ns))) continue;
        prev.set(key(ns), { from: key(st), kind, st: ns });
        if (nid === toId) {
          const steps: KinStep[] = [];
          for (let k = key(ns); k !== key(start); k = prev.get(k)!.from) {
            const e = prev.get(k)!;
            steps.unshift({ person: byId.get(e.st.id)!, kind: e.kind });
          }
          return steps;
        }
        next.push(ns);
      }
    }
    frontier = next;
  }
  return null;
}

const g3 = (gender: string | undefined, m: string, f: string, u = `${m}/${f}`) => (gender === 'male' ? m : gender === 'female' ? f : u);
const pra = (n: number) => 'pra'.repeat(Math.max(0, n));

/**
 * What the last person of the chain is to the first one, in plain Polish ("babcia", "kuzyn",
 * "brat pradziadka", "teść"). Null when the chain is too unusual for one word.
 */
export function relationName(path: KinStep[] | null, nodes: Map<string, Person>): string | null {
  if (!path) return null;
  if (path.length === 0) return 'ta sama osoba';
  const last = path[path.length - 1].person;
  const g = last.gender;

  // In-laws: one marriage at the start or the end of a short chain.
  const kinds = path.map(s => s.kind);
  const k = kinds.join(' ');
  if (k === 'spouse') return g3(g, 'mąż', 'żona', 'małżonek');
  if (k === 'spouse parent') return g3(g, 'teść', 'teściowa');
  if (k === 'child spouse') return g3(g, 'zięć', 'synowa');
  if (k === 'spouse sibling' || k === 'sibling spouse') return g3(g, 'szwagier', 'szwagierka');
  if (k === 'parent spouse') return g3(g, 'ojczym', 'macocha');
  if (k === 'spouse child') return g3(g, 'pasierb', 'pasierbica');
  if (kinds.includes('spouse')) return null;

  // Blood: count steps up to the common ancestor and down from it.
  let up = 0;
  let down = 0;
  for (const kind of kinds) {
    if (kind === 'parent') {
      if (down) return null; // up again after going down: not a single line
      up++;
    } else if (kind === 'child') down++;
    else {
      if (down) return null;
      up++;
      down++;
    }
  }
  if (down === 0) {
    if (up === 1) return g3(g, 'ojciec', 'matka', 'rodzic');
    return pra(up - 2) + g3(g, 'dziadek', 'babcia');
  }
  if (up === 0) {
    if (down === 1) return g3(g, 'syn', 'córka', 'dziecko');
    return pra(down - 2) + g3(g, 'wnuk', 'wnuczka');
  }
  if (up === 1 && down === 1) return g3(g, 'brat', 'siostra', 'rodzeństwo');
  if (up === 2 && down === 1) return g3(g, 'wujek', 'ciocia');
  if (up === 2 && down === 2) return g3(g, 'kuzyn', 'kuzynka');
  if (down === 1 && up >= 3) {
    // Sibling of a grandparent: "brat pradziadka", "siostra babci".
    const ancestor = path[up - 2]?.person;
    const anc = ancestor?.gender === 'female' ? `${pra(up - 3)}babci` : `${pra(up - 3)}dziadka`;
    return `${g3(g, 'brat', 'siostra', 'rodzeństwo')} ${anc}`;
  }
  if (up === 1 && down >= 2) {
    const sib = path[0].person;
    if (down === 2) return sib.gender === 'female' ? g3(g, 'siostrzeniec', 'siostrzenica') : g3(g, 'bratanek', 'bratanica');
    return `${pra(down - 3)}wnuk ${sib.gender === 'female' ? 'siostry' : 'brata'}`.replace('wnuk', g3(g, 'wnuk', 'wnuczka'));
  }
  if (up >= 2 && down >= 2) {
    const degree = Math.min(up, down) - 1;
    const extra = Math.abs(up - down);
    const base = `${g3(g, 'kuzyn', 'kuzynka')} ${degree === 1 ? '' : `${degree}. stopnia`}`.trim();
    // More steps up than down: the other person sits higher in the tree.
    const gens = extra === 1 ? 'pokolenie' : extra < 5 ? 'pokolenia' : 'pokoleń';
    return extra ? `${base}, ${extra} ${gens} ${up > down ? 'wyżej' : 'niżej'}` : base;
  }
  void nodes;
  return null;
}
