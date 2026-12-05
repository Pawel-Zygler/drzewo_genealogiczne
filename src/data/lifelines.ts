import { parseDate } from './dates';
import type { Person } from './treeOps';

// Data for "Oś życia": each person as a line from birth to death on one axis of years,
// with the events of Polish history behind them.

export type Lifeline = {
  person: Person;
  from: number;
  /** Last year of the line: death, this year for the living, or a guess when unknown. */
  to: number;
  /** The birth year was read from the description ("ur. 1916"), not from the date field. */
  fromGuess: boolean;
  /** Death is unknown although the person is marked deceased (or would be very old): the line fades out. */
  openEnd: boolean;
  died?: number;
};

export type HistoryEvent = { from: number; to: number; label: string; short: string };

export const HISTORY: HistoryEvent[] = [
  { from: 1914, to: 1918, label: 'I wojna światowa', short: 'I wojna' },
  { from: 1918, to: 1918, label: 'Odzyskanie niepodległości', short: '1918' },
  { from: 1939, to: 1945, label: 'II wojna światowa', short: 'II wojna' },
  { from: 1944, to: 1944, label: 'Powstanie Warszawskie', short: 'Powstanie' },
  { from: 1981, to: 1983, label: 'Stan wojenny', short: 'stan wojenny' },
  { from: 1989, to: 1989, label: 'Wybory 4 czerwca', short: '1989' },
  { from: 2004, to: 2004, label: 'Polska w Unii Europejskiej', short: 'UE' },
];

const yearOf = (raw?: string) => {
  const p = parseDate(raw);
  if (p) return Number(p.value.slice(0, 4));
  const m = raw?.match(/\b(1[5-9]\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : null;
};

const MAX_AGE = 95;

export function lifelines(nodes: Person[], now = new Date().getFullYear()): { lines: Lifeline[]; undated: Person[] } {
  const lines: Lifeline[] = [];
  const undated: Person[] = [];
  for (const p of nodes) {
    let from = yearOf(p.born);
    let fromGuess = false;
    if (from === null) {
      const m = (p.role || '').match(/\bur\.\s*(\d{4})\b/);
      if (m) {
        from = Number(m[1]);
        fromGuess = true;
      }
    }
    const died = yearOf(p.died) ?? undefined;
    if (from === null) {
      undated.push(p);
      continue;
    }
    const gone = p.deceased || died !== undefined;
    let to = died ?? (gone ? Math.min(now, from + 70) : now);
    let openEnd = gone && died === undefined;
    if (!gone && now - from > MAX_AGE) {
      to = from + MAX_AGE;
      openEnd = true;
    }
    lines.push({ person: p, from, to: Math.max(to, from), fromGuess, openEnd, died });
  }
  lines.sort((a, b) => a.from - b.from || a.person.label.localeCompare(b.person.label, 'pl'));
  undated.sort((a, b) => a.label.localeCompare(b.label, 'pl'));
  return { lines, undated };
}

/** Age in a given year, or null when the person was not alive then (as far as the line knows). */
export function ageIn(line: Lifeline, year: number): number | null {
  if (year < line.from || year > line.to) return null;
  return year - line.from;
}

/** Axis from a round decade before the first birth to just after now. */
export function axisRange(lines: Lifeline[], now = new Date().getFullYear()): [number, number] {
  const first = lines.length ? Math.min(...lines.map(l => l.from)) : now - 100;
  return [Math.floor((Math.min(first, now - 60) - 5) / 10) * 10, now + 2];
}
