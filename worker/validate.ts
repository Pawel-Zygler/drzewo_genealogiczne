// Input checks for the Worker API. Kept free of Cloudflare types so vitest can run them.

export const ID_RE = /^[A-Za-z0-9_\-.:]{1,80}$/;
const MAX_PERSON_BYTES = 20_000;
const MAX_PHOTO_BYTES = 300_000;
const REL_LISTS = ['parents', 'children', 'spouses', 'siblings'] as const;

const MAX_STOPS = 40;
const inRange = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;

/** A place: a short name and, optionally, both coordinates. */
function isPlace(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  if (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 120) return false;
  if (o.lat === undefined && o.lon === undefined) return true;
  return inRange(o.lat, 90) && inRange(o.lon, 180);
}

/** null when `p` looks like a Person the app can store, otherwise a message in Polish. */
export function checkPerson(p: unknown): string | null {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'Niepoprawne dane osoby.';
  const o = p as Record<string, unknown>;
  if (typeof o.id !== 'string' || !ID_RE.test(o.id)) return 'Niepoprawny identyfikator osoby.';
  if (typeof o.label !== 'string' || !o.label.trim()) return 'Osoba musi mieć imię.';
  for (const k of REL_LISTS) {
    const list = o[k];
    if (!Array.isArray(list)) return `Brak listy ${k}.`;
    if (!list.every(r => r && typeof r === 'object' && typeof r.id === 'string' && ID_RE.test(r.id))) {
      return `Niepoprawne powiązanie w ${k}.`;
    }
  }
  for (const k of ['birthPlace', 'residence', 'deathPlace'] as const) {
    if (o[k] !== undefined && !isPlace(o[k])) return 'Niepoprawne miejsce.';
  }
  if (o.stops !== undefined && !(Array.isArray(o.stops) && o.stops.length <= MAX_STOPS && o.stops.every(isPlace))) {
    return 'Niepoprawna lista przystanków.';
  }
  if (o.burial !== undefined && !(typeof o.burial === 'string' && o.burial.length <= 200)) return 'Niepoprawne miejsce pochówku.';
  if (o.marriages !== undefined) {
    const ok =
      Array.isArray(o.marriages) &&
      o.marriages.length <= 10 &&
      o.marriages.every(m => {
        if (!m || typeof m !== 'object' || Array.isArray(m)) return false;
        const r = m as Record<string, unknown>;
        if (typeof r.spouseId !== 'string' || !ID_RE.test(r.spouseId)) return false;
        if (r.date !== undefined && !(typeof r.date === 'string' && r.date.length <= 40)) return false;
        return r.place === undefined || (typeof r.place === 'string' && r.place.length <= 120);
      });
    if (!ok) return 'Niepoprawne dane ślubu.';
  }
  if (JSON.stringify(p).length > MAX_PERSON_BYTES) return 'Za dużo tekstu przy jednej osobie.';
  return null;
}

/** null when `data` is a small image data URL, otherwise a message in Polish. */
export function checkPhoto(data: unknown): string | null {
  if (typeof data !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data)) {
    return 'Niepoprawne zdjęcie.';
  }
  if (data.length > MAX_PHOTO_BYTES) return 'Zdjęcie jest za duże.';
  return null;
}
