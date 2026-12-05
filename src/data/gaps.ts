import { parseDate } from './dates';
import { viewerId } from './kinship';
import { addRelation, updatePerson, type Person } from './treeOps';

// "Do uzupełnienia": gaps and slips in the tree that are worth fixing, each with
// the change that fixes it. A fix is only ever a suggestion: the panel asks first,
// and nothing here runs by itself.

export type GapKind = 'link' | 'name' | 'date' | 'order';

export type Gap = {
  key: string;
  kind: GapKind;
  /** One sentence, shown as is. */
  text: string;
  /** People the gap is about (the first one is opened by "Pokaż"). */
  people: string[];
  /** Label of the fix button, when the gap can be fixed in one step. */
  fixLabel?: string;
  fix?: (nodes: Person[]) => Person[];
};

export const KIND_LABEL: Record<GapKind, string> = {
  link: 'połączenie',
  name: 'nazwa',
  date: 'data',
  order: 'porządek',
};

const PLACEHOLDER = /\bczy\s+co[sś]\b|\?|\bN\.\s?N\.|\bnieznan/iu;
const MAIDEN_IN_LABEL = /\s*\bz\s*(?:d\.|domu)\s+([\p{Lu}][\p{L}-]+)/u;
const YEAR_IN_ROLE = /\bur\.\s*(\d{4})\b[,;]?\s*/u;

const noDagger = (s?: string) => (s ? s.replace(/\s*†\s*/g, ' ').replace(/\s+/g, ' ').trim() : s);
const listPl = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} i ${names[names.length - 1]}`);
const parentWord = (p: Person) => (p.gender === 'female' ? 'matka' : p.gender === 'male' ? 'ojciec' : 'rodzic');
const spouseWord = (p: Person) => (p.gender === 'female' ? 'żona' : p.gender === 'male' ? 'mąż' : 'współmałżonek');

export function findGaps(nodes: Person[]): Gap[] {
  const map = new Map(nodes.map(n => [n.id, n]));
  const name = (id: string) => map.get(id)?.label ?? id;
  const gaps: Gap[] = [];

  // 1. A child with one parent whose only spouse is not yet the other parent.
  const coParent = new Map<string, { parent: string; spouse: string; kids: string[] }>();
  for (const n of nodes) {
    if (n.parents.length !== 1) continue;
    const parent = map.get(n.parents[0].id);
    if (!parent || parent.spouses.length !== 1) continue;
    const spouse = map.get(parent.spouses[0].id);
    if (!spouse || spouse.id === n.id || n.spouses.some(s => s.id === spouse.id)) continue;
    const key = `${parent.id}+${spouse.id}`;
    const g = coParent.get(key) || { parent: parent.id, spouse: spouse.id, kids: [] };
    g.kids.push(n.id);
    coParent.set(key, g);
  }
  for (const [key, g] of coParent) {
    const parent = map.get(g.parent)!;
    const spouse = map.get(g.spouse)!;
    const kids = g.kids.map(name);
    const only = parent.gender === 'female' ? 'tylko matkę' : parent.gender === 'male' ? 'tylko ojca' : 'jednego rodzica';
    const her = parent.gender === 'female' ? 'jej' : 'jego';
    const kid = map.get(g.kids[0])!;
    const whose = kids.length > 1 ? 'ich' : kid.gender === 'female' ? 'jej' : 'jego';
    gaps.push({
      key: `co:${key}`,
      kind: 'link',
      text: `${listPl(kids)} ${kids.length > 1 ? 'mają' : 'ma'} wpisan${parent.gender === 'female' ? 'ą' : 'ego'} ${only}: ${parent.label}. Czy ${her} ${spouseWord(spouse)}, ${spouse.label}, to też ${whose} ${parentWord(spouse)}?`,
      people: g.kids,
      fixLabel: 'Tak, połącz',
      fix: ns => g.kids.reduce((acc, kid) => addRelation(acc, kid, spouse.id, 'parent'), ns),
    });
  }

  // 2. "Ty" without parents: a whole side of the family is missing.
  const me = viewerId(nodes);
  const mine = me ? map.get(me) : undefined;
  if (mine && mine.parents.length === 0 && nodes.length > 1) {
    gaps.push({
      key: `me:${mine.id}`,
      kind: 'link',
      text: `${mine.label} nie ma wpisanych rodziców, więc ta strona rodziny jest pusta w Rodowodzie i w Wachlarzu.`,
      people: [mine.id],
    });
  }

  // 3. A † typed into the name instead of the "zmarł/a" box.
  const daggers = nodes.filter(n => /†/.test(n.label));
  if (daggers.length) {
    gaps.push({
      key: 'dagger',
      kind: 'name',
      text: `${daggers.length === 1 ? '1 osoba ma' : `${daggers.length} osoby mają`} znak † wpisany w imię: ${listPl(daggers.map(d => d.label))}. Krzyżyk pokazuje się sam, gdy zaznaczone jest „zmarł/a”.`,
      people: daggers.map(d => d.id),
      fixLabel: daggers.length === 1 ? 'Popraw' : 'Popraw wszystkie',
      fix: ns =>
        daggers.reduce(
          (acc, d) =>
            updatePerson(acc, d.id, {
              label: noDagger(d.label)!,
              firstName: noDagger(d.firstName),
              lastName: noDagger(d.lastName),
              deceased: true,
            }),
          ns,
        ),
    });
  }

  // 4. "z d. Nazwisko" written into the name instead of the maiden-name field.
  for (const n of nodes) {
    const m = n.label.match(MAIDEN_IN_LABEL);
    if (!m || n.maidenName) continue;
    const label = n.label.replace(MAIDEN_IN_LABEL, '').trim();
    gaps.push({
      key: `maiden:${n.id}`,
      kind: 'name',
      text: `${n.label}: nazwisko panieńskie jest wpisane w imię. Przenieść „${m[1]}” do pola „Nazwisko panieńskie”?`,
      people: [n.id],
      fixLabel: 'Przenieś',
      fix: ns =>
        updatePerson(ns, n.id, {
          label,
          maidenName: m[1],
          lastName: n.lastName ? n.lastName.replace(MAIDEN_IN_LABEL, '').trim() : n.lastName,
          gender: n.gender || ('female' as Person['gender']),
        }),
    });
  }

  // 5. A birth year kept in the description ("ur. 1916, ...") instead of the date.
  for (const n of nodes) {
    const m = (n.role || '').match(YEAR_IN_ROLE);
    if (!m || n.born) continue;
    const role = (n.role || '').replace(YEAR_IN_ROLE, '').trim();
    gaps.push({
      key: `born:${n.id}`,
      kind: 'date',
      text: `${n.label}: rok urodzenia ${m[1]} jest w opisie, a nie w dacie urodzenia.`,
      people: [n.id],
      fixLabel: 'Przenieś do daty',
      fix: ns => updatePerson(ns, n.id, { born: m[1], role }),
    });
  }

  // 6. Dates the app cannot read (free text from before the date pickers).
  for (const n of nodes) {
    for (const field of ['born', 'died'] as const) {
      const v = n[field];
      if (v && !parseDate(v)) {
        gaps.push({
          key: `${field}:${n.id}`,
          kind: 'date',
          text: `${n.label}: ${field === 'born' ? 'data urodzenia' : 'data śmierci'} „${v}” jest zapisana tekstem, którego aplikacja nie rozumie.`,
          people: [n.id],
        });
      }
    }
  }

  // 7. Notes or guesses written in place of a name.
  for (const n of nodes) {
    if (PLACEHOLDER.test(n.label)) {
      gaps.push({
        key: `placeholder:${n.id}`,
        kind: 'name',
        text: `„${n.label}”: to wygląda na notatkę zamiast imienia. Jeśli imię jest niepewne, można je wpisać, a wątpliwość dodać w notatkach.`,
        people: [n.id],
      });
    }
  }

  // 8. The same name twice: easy to mix up in lists.
  const byLabel = new Map<string, string[]>();
  nodes.forEach(n => byLabel.set(n.label, [...(byLabel.get(n.label) || []), n.id]));
  for (const [label, ids] of byLabel) {
    if (ids.length < 2) continue;
    gaps.push({
      key: `same:${label}`,
      kind: 'name',
      text: `${ids.length} osoby nazywają się „${label}”. Pełne nazwisko albo przydomek pomoże je odróżnić.`,
      people: ids,
    });
  }

  // 9. People with no relation at all (often a test entry).
  for (const n of nodes) {
    if (nodes.length > 1 && !n.parents.length && !n.children.length && !n.spouses.length && !n.siblings.length) {
      gaps.push({
        key: `alone:${n.id}`,
        kind: 'order',
        text: `${n.label} nie jest z nikim połączon${n.gender === 'female' ? 'a' : n.gender === 'male' ? 'y' : 'y/a'}. Dopisz krewnego albo usuń, jeśli to wpis próbny.`,
        people: [n.id],
      });
    }
  }

  return gaps;
}

/** People without a birth date, for the summary line under the list. */
export function undated(nodes: Person[]): Person[] {
  return nodes.filter(n => !n.born).sort((a, b) => a.label.localeCompare(b.label, 'pl'));
}
