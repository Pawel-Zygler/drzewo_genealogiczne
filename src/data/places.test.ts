import { describe, expect, it, vi } from 'vitest';
import { cleanPlace, cleanStops, distanceKm, findPlaces, hasRoute, hitDetail, locate, project, routeOf, routeText } from './places';
import { seed } from './store';
import { updatePerson } from './treeOps';

const answer = (rows: unknown[]) => vi.fn(async () => ({ ok: true, json: async () => rows })) as unknown as typeof fetch;
const offline = vi.fn(async () => {
  throw new Error('offline');
}) as unknown as typeof fetch;

describe('places of a person', () => {
  it('lists birth, stops and the current home in order', () => {
    const p = { birthPlace: { name: 'Lipowiec' }, stops: [{ name: 'Szczytno' }, { name: ' ' }, { name: 'Olsztyn' }], residence: { name: 'Opacz' } };
    expect(routeOf(p).map(s => `${s.kind}:${s.place.name}`)).toEqual(['born:Lipowiec', 'stop:Szczytno', 'stop:Olsztyn', 'now:Opacz']);
    expect(routeText(p)).toBe('Lipowiec → Szczytno → Olsztyn → Opacz');
  });

  it('has a road to draw only when a place has a point on the map', () => {
    expect(hasRoute({ birthPlace: { name: 'Gdzieś' } })).toBe(false);
    expect(hasRoute({ residence: { name: 'Olsztyn', lat: 53.78, lon: 20.48 } })).toBe(true);
    expect(hasRoute({})).toBe(false);
  });

  it('drops empty names and broken coordinates', () => {
    expect(cleanPlace({ name: '  ' })).toBeUndefined();
    expect(cleanPlace({ name: ' Olsztyn ', lat: 53.778412345, lon: 20.48 })).toEqual({ name: 'Olsztyn', lat: 53.7784, lon: 20.48 });
    expect(cleanPlace({ name: 'X', lat: 120, lon: 20 })).toEqual({ name: 'X' });
    expect(cleanPlace({ name: 'X', lat: 50 })).toEqual({ name: 'X' });
    expect(cleanStops([undefined, { name: '' }])).toBeUndefined();
  });

  it('the example in the seed: Paweł from Lipowiec through London to Opacz', () => {
    const pawel = seed().find(n => n.id === 'pawel')!;
    expect(routeText(pawel)).toBe('Lipowiec → Szczytno → Olsztyn → Warszawa → Londyn → Warszawa → Opacz');
    expect(routeOf(pawel).every(s => s.place.lat !== undefined)).toBe(true);
  });

  it('clearing the places in the form removes them from the person', () => {
    const next = updatePerson(seed(), 'pawel', { birthPlace: undefined, stops: undefined, residence: undefined });
    const pawel = next.find(n => n.id === 'pawel')!;
    expect('birthPlace' in pawel || 'stops' in pawel || 'residence' in pawel).toBe(false);
  });
});

describe('map geometry', () => {
  it('measures Warsaw to London at about 1450 km', () => {
    const km = distanceKm({ name: 'W', lat: 52.2297, lon: 21.0122 }, { name: 'L', lat: 51.5074, lon: -0.1278 });
    expect(km).toBeGreaterThan(1400);
    expect(km).toBeLessThan(1500);
  });

  it('puts north above south and west left of east', () => {
    const olsztyn = project(20.48, 53.78);
    const london = project(-0.13, 51.51);
    expect(olsztyn.y).toBeLessThan(london.y);
    expect(london.x).toBeLessThan(olsztyn.x);
  });
});

describe('finding a place by name', () => {
  const row = (name: string, lat: number, lon: number, address: Record<string, string>) => ({ name, lat: String(lat), lon: String(lon), address });

  it('puts Polish places first and describes them by gmina, powiat and województwo', async () => {
    const fetcher = answer([
      row('Lipovec', 49.2, 18.7, { country: 'Słowacja', country_code: 'sk' }),
      row('Lipowiec', 53.4686, 21.1283, { municipality: 'gmina Szczytno', county: 'powiat szczycieński', state: 'województwo warmińsko-mazurskie', country: 'Polska', country_code: 'pl' }),
    ]);
    const hits = await findPlaces('Lipowiec test 1', fetcher);
    expect(hits[0]).toMatchObject({ name: 'Lipowiec', lat: 53.4686, detail: 'gmina Szczytno, powiat szczycieński, woj. warmińsko-mazurskie' });
    expect(hits[1].detail).toBe('Słowacja');
  });

  it('asks once per name', async () => {
    const fetcher = answer([]);
    await findPlaces('Tylko Raz', fetcher);
    await findPlaces('tylko raz ', fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('knows big towns without a connection, also abroad', async () => {
    expect((await findPlaces('londyn', offline))[0]).toMatchObject({ name: 'Londyn', detail: 'Wielka Brytania' });
    expect(await findPlaces('Nieznana Wieś', offline)).toEqual([]);
  });

  it('does not list a built-in town twice', async () => {
    const hits = await findPlaces('Olsztyn', answer([row('Olsztyn', 53.7767, 20.4776, { country_code: 'pl' }), row('Olsztyn', 50.75, 19.27, { county: 'powiat częstochowski', country_code: 'pl' })]));
    expect(hits.map(h => h.detail)).toEqual(['Polska', 'powiat częstochowski']);
  });

  it('falls back to the start of the full name when there is no address', () => {
    expect(hitDetail({ lat: '1', lon: '1', display_name: 'A, B, C, D, E' })).toBe('B, C, D');
  });

  it('locate() fills in missing points and keeps the ones already chosen', async () => {
    const fetcher = answer([row('Opacz-Kolonia', 52.1778, 20.8947, { country_code: 'pl' })]);
    const out = await locate({ birthPlace: { name: 'Olsztyn', lat: 1, lon: 2 }, stops: [{ name: 'Opacz locate' }], residence: { name: '' } }, fetcher);
    expect(out.birthPlace).toEqual({ name: 'Olsztyn', lat: 1, lon: 2 });
    expect(out.stops).toEqual([{ name: 'Opacz locate', lat: 52.1778, lon: 20.8947 }]);
    expect(out.residence).toBeUndefined();
  });
});
