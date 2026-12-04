import { describe, expect, it } from 'vitest';
import { addExamplePlaces, fixExamplePlaces } from './index';

// A tiny stand-in for D1: just enough for the one-time example of Paweł's places.
function fakeDb(pawel: Record<string, unknown> | null, done = false, fixed = false) {
  const state = { pawel, done, fixed, version: 1, history: 0 };
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => {
      if (sql.includes("'places_example_fix'")) return state.fixed ? { v: 1 } : null;
      if (sql.includes('places_example')) return state.done ? { v: 1 } : null;
      return state.pawel ? { data: JSON.stringify(state.pawel) } : null;
    },
    run() {
      if (sql.startsWith('UPDATE people')) state.pawel = JSON.parse(args[0] as string);
      else if (sql.startsWith('UPDATE meta')) state.version++;
      else if (sql.includes("'places_example_fix'")) state.fixed = true;
      else if (sql.includes('places_example')) state.done = true;
      else if (sql.includes('history')) state.history++;
    },
  });
  const db = { prepare: (sql: string) => stmt(sql), batch: async (list: { run(): void }[]) => list.forEach(s => s.run()) };
  return { db: db as unknown as D1Database, state };
}

const base = { id: 'pawel', label: 'Paweł (Ty)', role: 'edytowany opis' };

describe('addExamplePlaces', () => {
  it('adds the road from Lipowiec to Opacz once, keeping everything else about the person', async () => {
    const { db, state } = fakeDb(base);
    await addExamplePlaces(db);
    expect(state.pawel).toMatchObject({ role: 'edytowany opis', birthPlace: { name: 'Lipowiec' }, residence: { name: 'Opacz' } });
    expect((state.pawel!.stops as { name: string }[]).map(s => s.name)).toEqual(['Szczytno', 'Olsztyn', 'Warszawa', 'Londyn', 'Warszawa']);
    expect(state).toMatchObject({ done: true, version: 2, history: 1 });
  });

  it('never overwrites places already typed in, and never runs twice', async () => {
    const own = fakeDb({ ...base, residence: { name: 'Kraków' } });
    await addExamplePlaces(own.db);
    expect(own.state.pawel).toEqual({ ...base, residence: { name: 'Kraków' } });
    expect(own.state).toMatchObject({ done: true, version: 1 });

    const cleared = fakeDb(base, true, true); // the example was removed by hand later
    await addExamplePlaces(cleared.db);
    expect(cleared.state.pawel).toEqual(base);
  });

  it('does nothing when the person is gone', async () => {
    const { db, state } = fakeDb(null);
    await addExamplePlaces(db);
    expect(state).toMatchObject({ pawel: null, done: true, version: 1 });
  });
});

describe('fixExamplePlaces', () => {
  const guessed = {
    ...base,
    birthPlace: { name: 'Lipowiec', lat: 53.4686, lon: 21.1283 },
    stops: [{ name: 'Szczytno', lat: 53.5626, lon: 20.9875 }],
    residence: { name: 'Opacz', lat: 52.1778, lon: 20.8947 },
  };

  it('moves the guessed Opacz and Lipowiec to the right points, once', async () => {
    const { db, state } = fakeDb(guessed, true);
    await addExamplePlaces(db); // the example is already there, so only the fix runs
    expect(state.pawel).toMatchObject({
      birthPlace: { name: 'Lipowiec', lat: 53.4632, lon: 21.1369 },
      residence: { name: 'Opacz', lat: 52.1044, lon: 21.1666 },
      stops: guessed.stops,
    });
    expect(state).toMatchObject({ fixed: true, version: 2, history: 1 });
    await fixExamplePlaces(db);
    expect(state.version).toBe(2);
  });

  it('leaves a place that was changed by hand', async () => {
    const edited = { ...guessed, residence: { name: 'Kraków', lat: 50.06, lon: 19.94 } };
    const { db, state } = fakeDb(edited, true);
    await fixExamplePlaces(db);
    expect(state.pawel).toMatchObject({ residence: edited.residence, birthPlace: { lat: 53.4632 } });
  });

  it('a fresh example needs no fix', async () => {
    const { db, state } = fakeDb(base);
    await addExamplePlaces(db);
    expect(state).toMatchObject({ done: true, fixed: true, version: 2 });
    expect(state.pawel).toMatchObject({ residence: { lat: 52.1044, lon: 21.1666 } });
  });
});
