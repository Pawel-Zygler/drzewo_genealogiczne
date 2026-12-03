// Input checks for the Worker API. Kept free of Cloudflare types so vitest can run them.

export const ID_RE = /^[A-Za-z0-9_\-.:]{1,80}$/;
const MAX_PERSON_BYTES = 20_000;
const MAX_PHOTO_BYTES = 300_000;
const REL_LISTS = ['parents', 'children', 'spouses', 'siblings'] as const;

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
