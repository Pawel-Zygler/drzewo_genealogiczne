import type { Person, RelKind } from './treeOps';

// A person's name is kept as `label` (shown everywhere) plus, once edited with the
// split form, `firstName` and `lastName`. Older entries only have `label`.

export function joinName(first: string, last: string): string {
  return [first.trim(), last.trim()].filter(Boolean).join(' ');
}

/** First name and surname of a person: the saved fields, or a careful guess from the label. */
export function splitName(p: Pick<Person, 'label'> & { firstName?: string; lastName?: string }): { first: string; last: string } {
  if (p.firstName !== undefined || p.lastName !== undefined) return { first: p.firstName || '', last: p.lastName || '' };
  const label = (p.label || '').trim();
  // Only split a plain "Imię Nazwisko"; anything with nicknames, notes or initials stays whole in the first-name field.
  const m = label.match(/^([\p{L}-]+)\s+([\p{L}-]+)$/u);
  return m ? { first: m[1], last: m[2] } : { first: label, last: '' };
}

/** A surname for suggestions: the saved one, or the last word once nicknames and notes are left out. */
export function surnameOf(p: Pick<Person, 'label'> & { lastName?: string }): string {
  if (p.lastName !== undefined) return p.lastName;
  const words = (p.label || '').replace(/\([^)]*\)/g, ' ').replace(/†/g, ' ').trim().split(/\s+/).filter(Boolean);
  const last = words.length > 1 ? words[words.length - 1] : '';
  return /^[\p{Lu}][\p{L}-]+$/u.test(last) ? last : '';
}

/** The surname to offer when adding a new relative of `person`; empty when there is no good guess. */
export function suggestSurname(person: Person, kind: RelKind, nodes: Person[], coParentId?: string): string {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const surname = (p?: Person) => (p ? surnameOf(p) : '');
  if (kind === 'child') {
    // Children usually take the father's surname.
    const other = coParentId ? byId.get(coParentId) : undefined;
    if (person.gender !== 'male' && other?.gender === 'male' && surname(other)) return surname(other);
    return surname(person);
  }
  if (kind === 'sibling' || kind === 'parent') return surname(person);
  // A wife often takes her husband's surname; a husband's own surname is unknown.
  if (kind === 'spouse') return person.gender === 'male' ? surname(person) : '';
  return '';
}

/** "z d. Nowak" for a woman with a saved maiden name, else empty. Shown under the name on every card. */
export function maidenLine(p: { gender?: string; maidenName?: string }): string {
  return p.gender === 'female' && p.maidenName?.trim() ? `z d. ${p.maidenName.trim()}` : '';
}

/** Name for pick lists: two people with the same name get their description (or a parent) added, e.g. "Marzena (Żona Marcina)". */
export function pickLabel(p: Person, nodes: Person[]): string {
  if (nodes.filter(n => n.label === p.label).length < 2) return p.label;
  const parent = nodes.find(n => n.id === p.parents[0]?.id);
  const hint = p.role || (parent ? `dziecko: ${parent.label}` : p.born || '');
  return hint ? `${p.label} (${hint})` : p.label;
}
