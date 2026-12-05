// Where a person was born, where they lived along the way and where they live now.
// A place is a name the family typed plus, when it could be found, a point on the map.

export type Place = { name: string; lat?: number; lon?: number };

export type PlaceFields = {
  birthPlace?: Place;
  /** Places lived in between, in order. */
  stops?: Place[];
  /** Where the person lives now (or lived last). */
  residence?: Place;
  /** Where the person died. Not part of the route on the map. */
  deathPlace?: Place;
};

export type RouteStep = { place: Place; kind: 'born' | 'stop' | 'now' };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const hasPoint = (p: Place | undefined): p is Place & { lat: number; lon: number } =>
  !!p && isNum(p.lat) && isNum(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

/** A tidy copy without empty keys (the stores do not accept `undefined`), or undefined for an empty place. */
export function cleanPlace(p: Place | undefined | null): Place | undefined {
  const name = (p?.name || '').trim();
  if (!name) return undefined;
  return hasPoint(p!) ? { name, lat: round(p!.lat), lon: round(p!.lon) } : { name };
}

export function cleanStops(list: (Place | undefined)[] | undefined): Place[] | undefined {
  const out = (list || []).map(cleanPlace).filter((p): p is Place => !!p);
  return out.length ? out : undefined;
}

const round = (v: number) => Math.round(v * 1e4) / 1e4;

/** The person's places in order: birth, stops, current home. */
export function routeOf(p: PlaceFields): RouteStep[] {
  const steps: RouteStep[] = [];
  const born = cleanPlace(p.birthPlace);
  if (born) steps.push({ place: born, kind: 'born' });
  (cleanStops(p.stops) || []).forEach(place => steps.push({ place, kind: 'stop' }));
  const now = cleanPlace(p.residence);
  if (now) steps.push({ place: now, kind: 'now' });
  return steps;
}

export const hasRoute = (p: PlaceFields) => routeOf(p).some(s => hasPoint(s.place));

/** "Lipowiec → Szczytno → Opacz" */
export const routeText = (p: PlaceFields) => routeOf(p).map(s => s.place.name).join(' → ');

// ---- Map geometry: x = longitude, y = Mercator latitude in degrees (north is up = smaller y) ----

export type XY = { x: number; y: number };

export function project(lon: number, lat: number): XY {
  const clamped = Math.max(-85, Math.min(85, lat));
  return { x: lon, y: -(Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360)) * 180) / Math.PI };
}

export function distanceKm(a: Place, b: Place): number {
  if (!hasPoint(a) || !hasPoint(b)) return 0;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// ---- Finding a place by name ----

export type PlaceHit = { name: string; lat: number; lon: number; detail: string };

/** Big towns known without asking anyone; also drawn on the map for orientation. `size` 1 = shown first. */
export const TOWNS: (PlaceHit & { size: 1 | 2 | 3 })[] = (
  [
    ['Warszawa', 52.2297, 21.0122, 'Polska', 1],
    ['Kraków', 50.0647, 19.945, 'Polska', 1],
    ['Gdańsk', 54.352, 18.6466, 'Polska', 1],
    ['Wrocław', 51.1079, 17.0385, 'Polska', 1],
    ['Poznań', 52.4064, 16.9252, 'Polska', 1],
    ['Łódź', 51.7592, 19.456, 'Polska', 2],
    ['Szczecin', 53.4285, 14.5528, 'Polska', 2],
    ['Lublin', 51.2465, 22.5684, 'Polska', 2],
    ['Białystok', 53.1325, 23.1688, 'Polska', 2],
    ['Katowice', 50.2649, 19.0238, 'Polska', 2],
    ['Olsztyn', 53.7784, 20.4801, 'Polska', 2],
    ['Bydgoszcz', 53.1235, 18.0084, 'Polska', 2],
    ['Rzeszów', 50.0412, 21.9991, 'Polska', 2],
    ['Toruń', 53.0138, 18.5984, 'Polska', 3],
    ['Kielce', 50.8661, 20.6286, 'Polska', 3],
    ['Gdynia', 54.5189, 18.5305, 'Polska', 3],
    ['Opole', 50.6751, 17.9213, 'Polska', 3],
    ['Zielona Góra', 51.9356, 15.5062, 'Polska', 3],
    ['Gorzów Wielkopolski', 52.7368, 15.2288, 'Polska', 3],
    ['Radom', 51.4027, 21.1471, 'Polska', 3],
    ['Częstochowa', 50.8118, 19.1203, 'Polska', 3],
    ['Płock', 52.5463, 19.7065, 'Polska', 3],
    ['Elbląg', 54.1522, 19.4088, 'Polska', 3],
    ['Ełk', 53.8281, 22.3647, 'Polska', 3],
    ['Szczytno', 53.5626, 20.9875, 'Polska', 3],
    ['Ostrołęka', 53.0862, 21.5757, 'Polska', 3],
    ['Koszalin', 54.1943, 16.1722, 'Polska', 3],
    ['Londyn', 51.5074, -0.1278, 'Wielka Brytania', 1],
    ['Berlin', 52.52, 13.405, 'Niemcy', 1],
    ['Paryż', 48.8566, 2.3522, 'Francja', 1],
    ['Praga', 50.0755, 14.4378, 'Czechy', 1],
    ['Wiedeń', 48.2082, 16.3738, 'Austria', 1],
    ['Wilno', 54.6872, 25.2797, 'Litwa', 1],
    ['Kijów', 50.4501, 30.5234, 'Ukraina', 1],
    ['Lwów', 49.8397, 24.0297, 'Ukraina', 2],
    ['Mińsk', 53.9006, 27.559, 'Białoruś', 1],
    ['Bruksela', 50.8503, 4.3517, 'Belgia', 1],
    ['Amsterdam', 52.3676, 4.9041, 'Holandia', 1],
    ['Kopenhaga', 55.6761, 12.5683, 'Dania', 1],
    ['Sztokholm', 59.3293, 18.0686, 'Szwecja', 1],
    ['Oslo', 59.9139, 10.7522, 'Norwegia', 1],
    ['Dublin', 53.3498, -6.2603, 'Irlandia', 1],
    ['Edynburg', 55.9533, -3.1883, 'Wielka Brytania', 2],
    ['Manchester', 53.4808, -2.2426, 'Wielka Brytania', 2],
    ['Hamburg', 53.5511, 9.9937, 'Niemcy', 2],
    ['Monachium', 48.1351, 11.582, 'Niemcy', 2],
    ['Rzym', 41.9028, 12.4964, 'Włochy', 1],
    ['Madryt', 40.4168, -3.7038, 'Hiszpania', 1],
    ['Budapeszt', 47.4979, 19.0402, 'Węgry', 1],
    ['Bratysława', 48.1486, 17.1077, 'Słowacja', 2],
    ['Ryga', 56.9496, 24.1052, 'Łotwa', 1],
    ['Nowy Jork', 40.7128, -74.006, 'Stany Zjednoczone', 1],
    ['Chicago', 41.8781, -87.6298, 'Stany Zjednoczone', 1],
  ] as [string, number, number, string, 1 | 2 | 3][]
).map(([name, lat, lon, detail, size]) => ({ name, lat, lon, detail, size }));

export const fold = (t: string) => t.trim().toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');

type NominatimRow = {
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string>;
};

/** "gmina Szczytno, powiat szczycieński, woj. warmińsko-mazurskie" (plus the country when it is not Poland). */
export function hitDetail(row: NominatimRow): string {
  const a = row.address || {};
  const parts = [a.municipality, a.county, a.state].filter(Boolean);
  if (a.country && a.country_code !== 'pl') parts.push(a.country);
  const text = [...new Set(parts)].join(', ').replace(/województwo /g, 'woj. ');
  return text || (row.display_name || '').split(', ').slice(1, 4).join(', ');
}

const cache = new Map<string, Promise<PlaceHit[]>>();

/**
 * Places with this name: the built-in big towns first, then OpenStreetMap's search (Nominatim),
 * Polish places before foreign ones. Never throws: without a connection only the built-in towns answer.
 * Asked once per name, when a field is left or the form saved (not on every keystroke).
 */
export function findPlaces(query: string, fetcher: typeof fetch = fetch): Promise<PlaceHit[]> {
  const q = fold(query);
  if (q.length < 2) return Promise.resolve([]);
  const known = cache.get(q);
  if (known) return known;
  const local = TOWNS.filter(t => fold(t.name) === q).map(({ size, ...hit }) => hit);
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&addressdetails=1&accept-language=pl&featureType=settlement&q=${encodeURIComponent(query.trim())}`;
  const found = fetcher(url)
    .then(r => (r.ok ? (r.json() as Promise<NominatimRow[]>) : []))
    .then(rows => {
      const remote = rows
        .map(row => ({ row, hit: { name: row.name || query.trim(), lat: Number(row.lat), lon: Number(row.lon), detail: hitDetail(row) } }))
        .filter(x => hasPoint(x.hit))
        .sort((a, b) => Number(b.row.address?.country_code === 'pl') - Number(a.row.address?.country_code === 'pl'))
        .map(x => x.hit)
        // The built-in town and the same town from the search are one place.
        .filter(h => !local.some(l => distanceKm(l, h) < 15));
      return [...local, ...remote];
    })
    .catch(() => {
      cache.delete(q); // try again next time
      return local;
    });
  cache.set(q, found);
  return found;
}

/** Fill in the map point of every named place that has none yet (first match wins). */
export async function locate<T extends PlaceFields>(fields: T, fetcher: typeof fetch = fetch): Promise<T> {
  const fix = async (p: Place | undefined) => {
    const c = cleanPlace(p);
    if (!c || hasPoint(c)) return c;
    const [hit] = await findPlaces(c.name, fetcher);
    return hit ? { name: c.name, lat: round(hit.lat), lon: round(hit.lon) } : c;
  };
  const stops = await Promise.all((fields.stops || []).map(fix));
  const out = { ...fields, birthPlace: await fix(fields.birthPlace), stops: cleanStops(stops), residence: await fix(fields.residence) };
  if ('deathPlace' in fields) out.deathPlace = await fix(fields.deathPlace);
  return out;
}
