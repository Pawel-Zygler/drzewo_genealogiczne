import { surnameOf } from './names';
import { canLink, type Person, type RelKind } from './treeOps';

// Search used by "Dodaj dziecko / rodzica / …": find people already in the tree.

export const fold = (t: string) => t.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');

/**
 * The family surname of a person: their own, or — for older entries saved as a bare
 * first name ("Marian") — the surname inherited from the father's line.
 */
export function familySurname(p: Person, nodes: Person[]): { surname: string; inherited: boolean } {
  const own = surnameOf(p).trim();
  if (own) return { surname: own, inherited: false };
  const byId = new Map(nodes.map(n => [n.id, n]));
  const seen = new Set([p.id]);
  let cur: Person | undefined = p;
  for (let depth = 0; cur && depth < 6; depth++) {
    const parents: Person[] = cur.parents.map(r => byId.get(r.id)).filter((x): x is Person => !!x && !seen.has(x.id));
    const father: Person | undefined = parents.find(x => x.gender === 'male');
    if (!father) break;
    seen.add(father.id);
    const s = surnameOf(father).trim();
    if (s) return { surname: s, inherited: true };
    cur = father;
  }
  return { surname: '', inherited: false };
}

export interface SearchHit {
  person: Person;
  /** Inherited surname to show next to a bare first name, e.g. "Wiewióra" for "Marian". */
  surnameHint?: string;
  /** Why this person cannot be linked here; such hits are shown greyed out. */
  blocked?: string;
}

/** People who match `query`, those who can be linked first; name matches before description matches. */
export function searchRelatives(nodes: Person[], personId: string, kind: RelKind, query: string): SearchHit[] {
  const q = fold(query.trim());
  const hits = nodes
    .filter(n => n.id !== personId)
    .map(n => {
      const fam = familySurname(n, nodes);
      const blocked = canLink(nodes, personId, n.id, kind) ?? undefined;
      const names = fold([n.label, n.firstName, n.lastName, n.maidenName, fam.surname].filter(Boolean).join(' '));
      const rank = !q ? 0 : names.includes(q) || q.split(/\s+/).every(w => names.includes(w)) ? 0 : fold(n.role || '').includes(q) ? 1 : -1;
      return { hit: { person: n, surnameHint: fam.inherited ? fam.surname : undefined, blocked } as SearchHit, rank };
    })
    .filter(x => x.rank >= 0)
    // With an empty query only the people who can be linked are listed.
    .filter(x => q || !x.hit.blocked);
  hits.sort(
    (a, b) =>
      Number(!!a.hit.blocked) - Number(!!b.hit.blocked) ||
      a.rank - b.rank ||
      a.hit.person.label.localeCompare(b.hit.person.label, 'pl'),
  );
  return hits.map(x => x.hit);
}

/** Polish first names ending in "-a" are almost always women's; the few exceptions are men's. */
const MALE_A = new Set(['kuba', 'barnaba', 'bonawentura', 'kosma', 'jarema', 'boryna', 'sasza', 'misza', 'kostia', 'nikita']);
export function guessGender(firstName: string): 'male' | 'female' {
  const w = fold(firstName.trim().split(/\s+/)[0] || '');
  return w.endsWith('a') && !MALE_A.has(w) ? 'female' : 'male';
}

export interface QuickPerson {
  label: string;
  firstName: string;
  lastName: string;
  gender: 'male' | 'female';
}

/**
 * The new person offered when nobody in the tree matches what was typed, like the quick
 * "add child / add spouse" of MyHeritage or FamilySearch: name and surname now, details later.
 * One word is a first name and gets the suggested family surname; with more words the last one is the surname.
 */
export function quickPerson(query: string, suggested: string, kind: RelKind, person: Pick<Person, 'gender'>): QuickPerson | null {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  // Only the family surname typed (a search, not a name): nothing to add yet.
  if (words.length === 1 && suggested.trim() && fold(words[0]) === fold(suggested.trim())) return null;
  const firstName = words.length > 1 ? words.slice(0, -1).join(' ') : words[0];
  const lastName = words.length > 1 ? words[words.length - 1] : suggested.trim();
  const gender =
    kind === 'spouse' && (person.gender === 'male' || person.gender === 'female')
      ? person.gender === 'male' ? 'female' : 'male'
      : guessGender(firstName);
  return { label: [firstName, lastName].filter(Boolean).join(' '), firstName, lastName, gender };
}

const WORD: Record<RelKind, { male: string; female: string }> = {
  parent: { male: 'ojciec', female: 'matka' },
  spouse: { male: 'mąż', female: 'żona' },
  child: { male: 'syn', female: 'córka' },
  sibling: { male: 'brat', female: 'siostra' },
};
export const relationWord = (kind: RelKind, gender: 'male' | 'female') => WORD[kind][gender];
