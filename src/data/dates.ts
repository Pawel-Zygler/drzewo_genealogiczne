// Birth and death dates are stored as text: "1936" when only the year is known,
// "1936-05-12" (ISO) for a full date. Older entries may hold free text, which is kept as it is.

const MONTHS = [
  ['styczeń', 'stycznia'], ['luty', 'lutego'], ['marzec', 'marca'], ['kwiecień', 'kwietnia'],
  ['maj', 'maja'], ['czerwiec', 'czerwca'], ['lipiec', 'lipca'], ['sierpień', 'sierpnia'],
  ['wrzesień', 'września'], ['październik', 'października'], ['listopad', 'listopada'], ['grudzień', 'grudnia'],
];

export type ParsedDate = { kind: 'year'; value: string } | { kind: 'date'; value: string };

const pad = (n: number) => String(n).padStart(2, '0');

function validDay(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function iso(y: number, m: number, d: number): ParsedDate | null {
  return validDay(y, m, d) ? { kind: 'date', value: `${y}-${pad(m)}-${pad(d)}` } : null;
}

/** Read a stored value as a year or a full date; null for free text that is neither. */
export function parseDate(raw?: string): ParsedDate | null {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return null;
  let m = s.match(/^(\d{4})$/);
  if (m) return { kind: 'year', value: m[1] };
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(\d{4})(\s*r\.?)?$/);
  if (m) {
    const month = MONTHS.findIndex(names => names.includes(m![2]));
    if (month >= 0) return iso(+m[3], month + 1, +m[1]);
  }
  return null;
}

/** For display: "12 maja 1936", "1936", or the old text unchanged. */
export function formatDate(raw?: string): string {
  if (!raw) return '';
  const p = parseDate(raw);
  if (!p) return raw;
  if (p.kind === 'year') return p.value;
  const [y, mo, d] = p.value.split('-').map(Number);
  return `${d} ${MONTHS[mo - 1][1]} ${y}`;
}
