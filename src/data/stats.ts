import type { Person } from './treeOps';

// Numbers for the header: who is in the tree and how far back it goes.

const FAMILY_NAMES: Record<string, string> = {
  zygler: 'Zyglerów',
  siudzinski: 'Siudzińskich',
  franciszek: 'Wiewiórów',
  leon: 'Wiewiórów',
  dominik: 'Dominików',
};

export type TreeStats = {
  people: number;
  deceased: number;
  /** People who have at least one parent in the tree, and the couples (or single parents) they belong to. */
  children: number;
  families: number;
  generations: number;
  /** The couple at the top of the longest line: the oldest ancestors on record. */
  ancestors: Person[];
  families_named: string[];
  oldest?: { person: Person; year: number };
  youngest?: { person: Person; year: number };
  dated: number;
};

const year = (s?: string) => {
  const m = s?.match(/\d{4}/);
  return m ? Number(m[0]) : null;
};

/** Longest parent → child line, counted in people, and the person it starts with. */
function longestLine(nodes: Person[]): { length: number; top?: Person } {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const memo = new Map<string, number>();
  const depth = (id: string, seen: Set<string>): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (seen.has(id)) return 0; // broken data with a cycle: stop instead of looping
    seen.add(id);
    const kids = byId.get(id)?.children.filter(c => byId.has(c.id)) || [];
    const d = 1 + Math.max(0, ...kids.map(c => depth(c.id, seen)));
    seen.delete(id);
    memo.set(id, d);
    return d;
  };
  let best: { length: number; top?: Person } = { length: 0 };
  for (const n of nodes) {
    const d = depth(n.id, new Set());
    if (d > best.length) best = { length: d, top: n };
  }
  return best;
}

export function treeStats(nodes: Person[]): TreeStats {
  const ids = new Set(nodes.map(n => n.id));
  const byId = new Map(nodes.map(n => [n.id, n]));
  const line = longestLine(nodes);
  const withParents = nodes.filter(n => n.parents.some(p => ids.has(p.id)));
  const parentSets = new Set(withParents.map(n => n.parents.map(p => p.id).filter(id => ids.has(id)).sort().join('+')));

  const named: string[] = [];
  const order = ['zygler', 'siudzinski', 'franciszek', 'leon', 'dominik'];
  for (const b of order) {
    const name = FAMILY_NAMES[b];
    if (nodes.some(n => n.branch === b) && !named.includes(name)) named.push(name);
  }

  const dated = nodes.map(n => ({ person: n, year: year(n.born) })).filter((x): x is { person: Person; year: number } => x.year !== null);
  dated.sort((a, b) => a.year - b.year);

  return {
    people: nodes.length,
    deceased: nodes.filter(n => n.deceased || !!n.died).length,
    children: withParents.length,
    families: parentSets.size,
    generations: line.length,
    ancestors: line.top ? [line.top, ...line.top.spouses.map(r => byId.get(r.id)).filter((p): p is Person => !!p)] : [],
    families_named: named,
    oldest: dated[0],
    youngest: dated.length > 1 ? dated[dated.length - 1] : undefined,
    dated: dated.length,
  };
}

/** "Zyglerów, Siudzińskich i Dominików" */
export function joinPl(words: string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} i ${words[words.length - 1]}`;
}

/** Polish plural: 1 osoba, 2 osoby, 5 osób. */
export function plural(n: number, one: string, few: string, many: string): string {
  const d = n % 10, t = n % 100;
  if (n === 1) return one;
  if (d >= 2 && d <= 4 && (t < 12 || t > 14)) return few;
  return many;
}

/** How far back the family chronicle goes, for the header: "Kronika od 1786 r. · 10 pokoleń". Null for an empty tree. */
export function chronicleReach(s: TreeStats): { text: string; title: string } | null {
  if (!s.people || !s.generations) return null;
  const gens = `${s.generations} ${plural(s.generations, 'pokolenie', 'pokolenia', 'pokoleń')}`;
  const text = s.oldest ? `Kronika od ${s.oldest.year} r. · ${gens}` : `Kronika: ${gens}`;
  const parts: string[] = [];
  if (s.ancestors.length) parts.push(`Najstarsi przodkowie: ${joinPl(s.ancestors.map(p => p.label))}`);
  if (s.oldest) parts.push(`najwcześniejsza data: ${s.oldest.person.label}, ur. ${s.oldest.year}`);
  return { text, title: parts.join('; ') + '.' };
}
